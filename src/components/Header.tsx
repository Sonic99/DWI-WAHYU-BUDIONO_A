import React, { useState, useRef, useEffect, useMemo } from 'react';
import { User, SchoolProfile, SuratMasuk, SuratKeluar } from '../types';
import { resolveDirectImageUrl } from './ExamCardBarcode';
import { 
  ShieldCheck, 
  Plus, 
  PanelLeftClose, 
  PanelLeftOpen, 
  Search, 
  X, 
  Inbox, 
  Send, 
  Printer, 
  FileCheck2, 
  ArrowRight,
  Command,
  FileText,
  Bell,
  Cloud,
  LogIn,
  LogOut,
  PanelTopOpen,
  Users,
  Clock,
  QrCode
} from 'lucide-react';
import type { RepositorySyncStatus } from '../services/repositorySyncService';

interface HeaderProps {
  currentTab: string;
  onNavigate: (tab: string) => void;
  currentUser: User;
  onOpenSwitchUser: () => void;
  onQuickAdd: () => void;
  profile: SchoolProfile;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  suratMasukList: SuratMasuk[];
  suratKeluarList: SuratKeluar[];
  onSelectLetter: (type: 'masuk' | 'keluar', surat: SuratMasuk | SuratKeluar, action?: 'view' | 'disposisi' | 'print') => void;
  repoStatus?: RepositorySyncStatus;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
  onOpenRepository?: () => void;
  onOpenCollaboration?: () => void;
  isSubToolbarOpen?: boolean;
  onToggleSubToolbar?: () => void;
  onOpenMyQrPass?: () => void;
  onLogoutApp?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onNavigate,
  currentUser,
  onOpenSwitchUser,
  onQuickAdd,
  profile,
  isSidebarOpen,
  onToggleSidebar,
  suratMasukList,
  suratKeluarList,
  onSelectLetter,
  repoStatus,
  onSignInGoogle,
  onSignOutGoogle,
  onOpenRepository,
  onOpenCollaboration,
  isSubToolbarOpen = true,
  onToggleSubToolbar,
  onOpenMyQrPass,
  onLogoutApp
}) => {
  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Incoming mail notification popover state
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  // Live 2-minute auto-save countdown ticker (UI-only, zero Firestore reads)
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nextSaveSec = repoStatus?.nextAutoSaveAtMs
    ? Math.max(0, Math.ceil((repoStatus.nextAutoSaveAtMs - nowTickMs) / 1000))
    : 120;
  const countdownText = `${String(Math.floor(nextSaveSec / 60)).padStart(2, '0')}:${String(
    nextSaveSec % 60
  ).padStart(2, '0')}`;

  const pendingSuratMasuk = useMemo(() => {
    return suratMasukList.filter(
      s => s.status === 'Baru' || s.status === 'Menunggu Disposisi'
    );
  }, [suratMasukList]);

  const baruCount = useMemo(
    () => pendingSuratMasuk.filter(s => s.status === 'Baru').length,
    [pendingSuratMasuk]
  );
  const menungguCount = useMemo(
    () => pendingSuratMasuk.filter(s => s.status === 'Menunggu Disposisi').length,
    [pendingSuratMasuk]
  );

  // Click outside listener to close search results & notification dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Global keyboard shortcut (Ctrl+K or Cmd+K or /) to focus global search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInputActive = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName);

      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsNotifOpen(false);
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      } else if (e.key === '/' && !isInputActive) {
        e.preventDefault();
        setIsNotifOpen(false);
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsNotifOpen(false);
        searchInputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Search results filtering
  const query = searchQuery.trim().toLowerCase();
  
  const matchedSuratMasuk = query.length > 0 ? suratMasukList.filter(s => 
    (s.nomorSurat || '').toLowerCase().includes(query) ||
    (s.perihal || '').toLowerCase().includes(query) ||
    (s.pengirim || '').toLowerCase().includes(query) ||
    (s.nomorAgenda || '').toLowerCase().includes(query) ||
    (s.ringkasan && s.ringkasan.toLowerCase().includes(query))
  ) : [];

  const matchedSuratKeluar = query.length > 0 ? suratKeluarList.filter(s => 
    (s.nomorSurat || '').toLowerCase().includes(query) ||
    (s.perihal || '').toLowerCase().includes(query) ||
    (s.tujuan || '').toLowerCase().includes(query) ||
    (s.nomorAgenda || '').toLowerCase().includes(query) ||
    (s.isiRingkas && s.isiRingkas.toLowerCase().includes(query))
  ) : [];

  const totalResults = matchedSuratMasuk.length + matchedSuratKeluar.length;

  const handleItemClick = (type: 'masuk' | 'keluar', surat: SuratMasuk | SuratKeluar, action: 'view' | 'disposisi' | 'print' = 'view') => {
    onSelectLetter(type, surat, action);
    setIsSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <header className="no-print print:hidden sticky top-0 z-40 flex items-center justify-between gap-3 md:gap-6 px-4 md:px-6 py-2.5 bg-gradient-to-r from-sky-900/95 via-blue-900/95 to-teal-900/95 border-b border-sky-300/25 text-white select-none shadow-[0_10px_28px_-10px_rgba(3,105,161,0.48),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-md">
      {/* Zone 1: Sidebar Toggle Button + Wordmark Brand */}
      <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
        <button
          onClick={onToggleSidebar}
          title={isSidebarOpen ? 'Sembunyikan menu samping (Geser Tutup)' : 'Tampilkan menu samping (Geser Buka)'}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 border border-slate-700 transition-all flex items-center justify-center group active:scale-95 shadow-xs"
          aria-label="Toggle Sidebar"
        >
          {isSidebarOpen ? (
            <PanelLeftClose className="w-4 h-4 md:w-5 md:h-5 transition-transform group-hover:-translate-x-0.5" />
          ) : (
            <PanelLeftOpen className="w-4 h-4 md:w-5 md:h-5 transition-transform group-hover:translate-x-0.5" />
          )}
        </button>

        {/* Wordmark Logo */}
        <div 
          onClick={() => onNavigate('dashboard')} 
          className="flex items-center gap-2 cursor-pointer group"
        >
          <img
            src={resolveDirectImageUrl(profile.sekolahLogoUrl) || '/logo-sman9.png'}
            alt={`Logo ${profile.namaSekolah}`}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith('/logo-sman9.png')) {
                img.src = '/logo-sman9.png';
              }
            }}
            className="w-7 h-7 md:w-8 md:h-8 rounded-md bg-white p-0.5 object-contain shadow-md shrink-0 group-hover:scale-105 transition-transform"
          />
          <div className="flex flex-col">
            <span className="text-xs md:text-sm font-bold tracking-tight text-white group-hover:text-amber-400 transition-colors">
              SIP-TU SMAN 9
            </span>
            <span className="text-[9px] md:text-[10px] text-slate-400 leading-none hidden sm:inline">
              Surabaya
            </span>
          </div>
        </div>
      </div>

      {/* Zone 2: Global Search Input with Categorized Results Dropdown */}
      <div ref={searchContainerRef} className="relative flex-1 max-w-lg mx-2 md:mx-4">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-3 text-slate-400 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            onFocus={() => setIsSearchOpen(true)}
            placeholder="Cari surat (no surat, perihal, pengirim, agenda)..."
            className="w-full pl-9 pr-16 py-1.5 bg-slate-800/90 hover:bg-slate-800 focus:bg-slate-950 text-white placeholder-slate-400 text-xs rounded-lg border border-slate-700 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400 transition-all"
          />

          <div className="absolute right-2.5 flex items-center gap-1">
            {searchQuery ? (
              <button
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="p-0.5 text-slate-400 hover:text-white rounded"
                title="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-mono text-slate-400 bg-slate-900/80 px-1.5 py-0.5 rounded border border-slate-700/60 pointer-events-none">
                <Command className="w-2.5 h-2.5" />K
              </span>
            )}
          </div>
        </div>

        {/* Search Results Dropdown */}
        {isSearchOpen && query.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl overflow-hidden z-50 text-xs">
            {/* Header info */}
            <div className="px-3.5 py-2 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span>
                Hasil pencarian untuk <strong className="text-white">"{searchQuery}"</strong>:
              </span>
              <span className="font-mono text-amber-400 font-semibold">
                {totalResults} surat ditemukan
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70">
              {totalResults === 0 ? (
                <div className="p-6 text-center text-slate-400 space-y-1">
                  <p className="font-medium text-slate-300">Tidak ada surat yang cocok</p>
                  <p className="text-[11px] text-slate-500">
                    Coba gunakan kata kunci nomor surat, nama instansi pengirim, perihal, atau nomor agenda.
                  </p>
                </div>
              ) : (
                <>
                  {/* Category 1: Surat Masuk */}
                  {matchedSuratMasuk.length > 0 && (
                    <div className="p-2 space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                        <Inbox className="w-3 h-3" />
                        <span>Surat Masuk ({matchedSuratMasuk.length})</span>
                      </div>

                      {matchedSuratMasuk.map((surat) => (
                        <div
                          key={surat.id}
                          className="p-2.5 rounded-md hover:bg-slate-800 transition-colors flex items-start justify-between gap-3 group"
                        >
                          <div 
                            onClick={() => handleItemClick('masuk', surat, 'view')}
                            className="flex-1 min-w-0 cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                              <span className="font-bold text-amber-400">{surat.nomorAgenda}</span>
                              <span>·</span>
                              <span>{surat.tanggalTerima}</span>
                              <span>·</span>
                              <span className="text-slate-300 font-sans">{surat.sifat}</span>
                            </div>
                            <div className="font-semibold text-white group-hover:text-amber-300 transition-colors truncate">
                              {surat.perihal}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                              <span className="text-slate-300">Pengirim: {surat.pengirim}</span>
                              <span>·</span>
                              <span className="font-mono text-slate-400">No: {surat.nomorSurat}</span>
                            </div>
                          </div>

                          {/* Quick Action buttons */}
                          <div className="flex items-center gap-1 shrink-0 pt-1">
                            <button
                              onClick={() => handleItemClick('masuk', surat, 'disposisi')}
                              title="Buka / Atur Disposisi"
                              className="px-2 py-1 text-[10px] font-medium text-blue-400 hover:text-white bg-blue-950/70 hover:bg-blue-600 rounded border border-blue-800/80 transition-colors flex items-center gap-1"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span className="hidden sm:inline">Disposisi</span>
                            </button>
                            <button
                              onClick={() => handleItemClick('masuk', surat, 'print')}
                              title="Cetak Lembar Disposisi"
                              className="p-1 text-slate-400 hover:text-white hover:bg-slate-700 rounded transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Category 2: Surat Keluar */}
                  {matchedSuratKeluar.length > 0 && (
                    <div className="p-2 space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                        <Send className="w-3 h-3" />
                        <span>Surat Keluar ({matchedSuratKeluar.length})</span>
                      </div>

                      {matchedSuratKeluar.map((surat) => (
                        <div
                          key={surat.id}
                          className="p-2.5 rounded-md hover:bg-slate-800 transition-colors flex items-start justify-between gap-3 group"
                        >
                          <div 
                            onClick={() => handleItemClick('keluar', surat, 'view')}
                            className="flex-1 min-w-0 cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                              <span className="font-bold text-amber-400">{surat.nomorAgenda}</span>
                              <span>·</span>
                              <span>{surat.tanggalSurat}</span>
                              <span>·</span>
                              <span className="text-emerald-400 font-sans font-medium">{surat.status}</span>
                            </div>
                            <div className="font-semibold text-white group-hover:text-amber-300 transition-colors truncate">
                              {surat.perihal}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                              <span className="text-slate-300">Tujuan: {surat.tujuan}</span>
                              <span>·</span>
                              <span className="font-mono text-slate-400">No: {surat.nomorSurat}</span>
                            </div>
                          </div>

                          {/* Quick Action buttons */}
                          <div className="flex items-center gap-1 shrink-0 pt-1">
                            <button
                              onClick={() => handleItemClick('keluar', surat, 'print')}
                              title="Cetak Surat Dinas Resmi"
                              className="px-2 py-1 text-[10px] font-medium text-amber-400 hover:text-slate-950 bg-amber-950/60 hover:bg-amber-400 rounded border border-amber-800/80 transition-colors flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" />
                              <span className="hidden sm:inline">Cetak</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer with hint */}
            <div className="px-3.5 py-1.5 bg-slate-950 border-t border-slate-800 text-[10px] text-slate-500 flex items-center justify-between">
              <span>Klik hasil untuk membuka detail surat</span>
              <span>Tekan <kbd className="font-mono bg-slate-800 px-1 py-0.2 rounded text-slate-300">ESC</kbd> untuk menutup</span>
            </div>
          </div>
        )}
      </div>

      {/* Zone 3: Navigation Links (Desktop) */}
      <nav className="hidden xl:flex items-center gap-5 text-xs font-medium text-slate-300 shrink-0">
        <button
          onClick={() => onNavigate('dashboard')}
          className={`hover:text-white transition-colors whitespace-nowrap pb-0.5 border-b-2 ${
            currentTab === 'dashboard' ? 'text-white border-amber-500 font-semibold' : 'border-transparent text-slate-300'
          }`}
        >
          Beranda
        </button>
        <button
          onClick={() => onNavigate('surat-masuk')}
          className={`hover:text-white transition-colors whitespace-nowrap pb-0.5 border-b-2 ${
            currentTab === 'surat-masuk' ? 'text-white border-amber-500 font-semibold' : 'border-transparent text-slate-300'
          }`}
        >
          Surat Masuk
        </button>
        <button
          onClick={() => onNavigate('surat-keluar')}
          className={`hover:text-white transition-colors whitespace-nowrap pb-0.5 border-b-2 ${
            currentTab === 'surat-keluar' ? 'text-white border-amber-500 font-semibold' : 'border-transparent text-slate-300'
          }`}
        >
          Surat Keluar
        </button>
        <button
          onClick={() => onNavigate('buku-agenda')}
          className={`hover:text-white transition-colors whitespace-nowrap pb-0.5 border-b-2 ${
            currentTab === 'buku-agenda' ? 'text-white border-amber-500 font-semibold' : 'border-transparent text-slate-300'
          }`}
        >
          Agenda
        </button>
        <button
          onClick={() => onNavigate('laporan-cetak')}
          className={`hover:text-white transition-colors whitespace-nowrap pb-0.5 border-b-2 ${
            currentTab === 'laporan-cetak' ? 'text-white border-amber-500 font-semibold' : 'border-transparent text-slate-300'
          }`}
        >
          Laporan
        </button>
      </nav>

      {/* Zone 4: Dynamic User Role & Primary Actions */}
      <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
        {/* Notification Bell for Surat Masuk ('Baru' / 'Menunggu Disposisi') */}
        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setIsNotifOpen(prev => !prev);
              setIsSearchOpen(false);
            }}
            aria-label={
              pendingSuratMasuk.length > 0
                ? `${pendingSuratMasuk.length} surat masuk berstatus Baru atau Menunggu Disposisi`
                : 'Notifikasi surat masuk'
            }
            title={
              pendingSuratMasuk.length > 0
                ? `${pendingSuratMasuk.length} surat masuk berstatus Baru / Menunggu Disposisi`
                : 'Tidak ada surat masuk menunggu tindak lanjut'
            }
            className={`relative flex items-center justify-center p-1.5 rounded-lg border transition-colors active:scale-95 ${
              pendingSuratMasuk.length > 0
                ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/60 text-amber-300'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <Bell className="w-4 h-4" />
            {pendingSuratMasuk.length > 0 && (
              <span className="-top-1.5 -right-1.5 absolute min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shadow-sm ring-2 ring-slate-900">
                {pendingSuratMasuk.length > 99 ? '99+' : pendingSuratMasuk.length}
              </span>
            )}
          </button>

          {/* Notification Popover Dropdown */}
          {isNotifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl overflow-hidden z-50 text-xs">
              <div className="px-3.5 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">Notifikasi Surat Masuk</div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {pendingSuratMasuk.length > 0
                      ? `${baruCount} Baru · ${menungguCount} Menunggu Disposisi`
                      : 'Semua surat masuk telah diproses'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNotifOpen(false)}
                  className="p-1 text-slate-400 hover:text-white rounded"
                  aria-label="Tutup notifikasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80">
                {pendingSuratMasuk.length === 0 ? (
                  <div className="p-6 text-center text-slate-400 space-y-1">
                    <Inbox className="w-6 h-6 text-slate-600 mx-auto mb-1" />
                    <p className="font-medium text-slate-300">Tidak ada antrean surat baru</p>
                    <p className="text-[11px] text-slate-500">
                      Surat masuk berstatus Baru atau Menunggu Disposisi akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  pendingSuratMasuk.map(surat => (
                    <div
                      key={surat.id}
                      className="p-3 hover:bg-slate-800/90 transition-colors flex items-start justify-between gap-2.5"
                    >
                      <div
                        onClick={() => {
                          onSelectLetter('masuk', surat, 'view');
                          setIsNotifOpen(false);
                        }}
                        className="flex-1 min-w-0 cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400">
                          <span className="font-bold text-amber-400">{surat.nomorAgenda}</span>
                          <span aria-hidden="true">·</span>
                          <span>{surat.tanggalTerima}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-sans font-semibold ${
                              surat.status === 'Baru' ? 'text-amber-300' : 'text-rose-400'
                            }`}
                          >
                            {surat.status}
                          </span>
                        </div>
                        <div className="font-semibold text-white truncate">
                          {surat.perihal}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Dari: {surat.pengirim}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectLetter('masuk', surat, 'disposisi');
                          setIsNotifOpen(false);
                        }}
                        className="px-2 py-1 text-[11px] font-semibold text-blue-300 hover:text-white bg-blue-950/70 hover:bg-blue-600 border border-blue-800/80 rounded shrink-0 flex items-center gap-1 transition-colors"
                        title="Tindak lanjuti disposisi"
                      >
                        <FileCheck2 className="w-3 h-3" />
                        <span>Disposisi</span>
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="px-3.5 py-2 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('surat-masuk');
                    setIsNotifOpen(false);
                  }}
                  className="w-full py-1.5 text-center font-semibold text-amber-400 hover:text-amber-300 flex items-center justify-center gap-1 transition-colors"
                >
                  <span>Buka Halaman Surat Masuk</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Cross-Device Google Cloud Sync Trigger */}
        {repoStatus?.cloudConnected ? (
          <div className="hidden lg:flex items-center gap-1">
            <button
              type="button"
              onClick={() => (onOpenRepository ? onOpenRepository() : onNavigate('backup-restore'))}
              title={`Tersinkronisasi dengan Google (${repoStatus.cloudUserEmail || ''}) — klik untuk buka Repositori Penyimpanan Data`}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-emerald-300 bg-emerald-950/60 hover:bg-emerald-900/70 rounded-lg border border-emerald-700/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="max-w-[115px] truncate">{repoStatus.cloudUserEmail || 'Cloud Aktif'}</span>
            </button>
            {onSignOutGoogle && (
              <button
                type="button"
                onClick={onSignOutGoogle}
                title="Keluar dari sinkronisasi akun Google"
                className="p-1.5 text-slate-400 hover:text-rose-300 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          onSignInGoogle && (
            <button
              type="button"
              onClick={onSignInGoogle}
              title="Masuk akun Google agar seluruh data aman saat pindah komputer atau HP"
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-sky-300 bg-sky-950/50 hover:bg-sky-900/70 rounded-lg border border-sky-700/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Masuk Google (PC/HP)</span>
            </button>
          )
        )}

        {/* Auto-Save Every 2 Minutes Status Pill */}
        {repoStatus && (
          <button
            type="button"
            onClick={() => onNavigate('tinjau-hapus-data')}
            title="Penyimpanan otomatis tanpa klik setiap 2 menit sekali. Klik untuk buka menu Tinjau & Hapus Data."
            className="hidden md:flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Clock className="w-3 h-3 text-emerald-600 shrink-0" />
            <span>
              {repoStatus.phase === 'saving' || repoStatus.phase === 'syncing_cloud'
                ? 'Menyimpan...'
                : repoStatus.hasUnsavedChanges
                ? `Auto ${countdownText}`
                : `Aman ${countdownText}`}
            </span>
          </button>
        )}

        {/* Multi-User Parallel Collaboration Pill */}
        {onOpenCollaboration && (
          <button
            type="button"
            onClick={onOpenCollaboration}
            title="Panel kolaborasi paralel 10+ pengguna (3-Way Merge anti-timpa)"
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg border border-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span className="hidden xl:inline">
              {repoStatus?.collaborationMode === 'workspace' ? 'Tim Bersama' : 'Tim Aktif'}
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono rounded bg-emerald-600 text-white">
              {repoStatus?.activeCollaborators?.length || (repoStatus?.cloudConnected ? 1 : 0)}
            </span>
          </button>
        )}

        {/* User Role Switcher Trigger */}
        <button
          onClick={onOpenSwitchUser}
          title="Klik untuk beralih hak akses / akun"
          className="flex items-center gap-1.5 md:gap-2 px-2.5 py-1 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0 shadow-xs"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="max-w-[85px] md:max-w-[120px] truncate">{currentUser.name}</span>
          <span className="text-[9px] md:text-[10px] text-amber-400 font-mono uppercase bg-slate-900 px-1 py-0.5 rounded">
            {currentUser.role === 'admin_tu' ? 'Admin TU' :
             currentUser.role === 'kepala_sekolah' ? 'Kepsek' :
             currentUser.role === 'staf_agenda' ? 'Agenda' :
             currentUser.role === 'wakasek' ? 'Wakasek' : 'Guru'}
          </span>
        </button>

        {/* Personal QR Login Pass Trigger */}
        {onOpenMyQrPass && (
          <button
            type="button"
            onClick={onOpenMyQrPass}
            title="Kode QR Masuk Saya (scan untuk masuk tanpa ketik email)"
            className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-sky-200 bg-slate-800 hover:bg-slate-700 hover:text-white rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="hidden lg:inline">QR Saya</span>
          </button>
        )}

        {/* Logout Application Session Trigger */}
        {onLogoutApp && (
          <button
            type="button"
            onClick={onLogoutApp}
            title="Keluar dari sesi login aplikasi"
            className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-rose-200 bg-slate-800 hover:bg-rose-900/70 hover:text-white rounded-lg border border-slate-700 hover:border-rose-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="hidden lg:inline">Keluar</span>
          </button>
        )}

        {/* Restore Sub-Toolbar button when toolbar is closed */}
        {onToggleSubToolbar && !isSubToolbarOpen && (
          <button
            type="button"
            onClick={onToggleSubToolbar}
            title="Tampilkan kembali bilah alat (Toolbar)"
            className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-cyan-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PanelTopOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Buka Toolbar</span>
          </button>
        )}

        {/* Primary CTA */}
        {(currentUser.role === 'admin_tu' || currentUser.role === 'staf_agenda') && (
          <button
            onClick={onQuickAdd}
            className="flex items-center gap-1 px-2.5 md:px-3 py-1 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Registrasi</span>
          </button>
        )}
      </div>
    </header>
  );
};
