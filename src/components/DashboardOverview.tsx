import React, { useEffect, useMemo, useState } from 'react';
import {
  Inbox,
  Send,
  FileCheck2,
  AlertCircle,
  ArrowRight,
  Mail,
  Printer,
  CheckCircle2,
  FileText,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  Globe,
  Pause,
  Play,
  X
} from 'lucide-react';
import { SuratMasuk, SuratKeluar, User, SchoolProfile } from '../types';
import { PersuratanMonthlyChart } from './PersuratanMonthlyChart';

interface DashboardOverviewProps {
  suratMasuk: SuratMasuk[];
  suratKeluar: SuratKeluar[];
  currentUser: User;
  schoolProfile: SchoolProfile;
  onNavigate: (tab: string) => void;
  onOpenInputMasuk: () => void;
  onOpenInputKeluar: () => void;
  onTriggerEmailBackup: () => void;
  onOpenPrintDisposisi: (surat: SuratMasuk) => void;
}

interface RotatingWebLinkItem {
  id: string;
  badge: string;
  title: string;
  url: string;
  description: string;
  isExternal: boolean;
  internalTab?: string;
}

const APP_WEB_URL = 'https://s.id/sipsman9';
const STORAGE_DASH_WEB_TOOLBAR_KEY = 'sip_tu_dash_web_toolbar_open_v1';

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  suratMasuk,
  suratKeluar,
  currentUser,
  schoolProfile,
  onNavigate,
  onOpenInputMasuk,
  onOpenInputKeluar,
  onTriggerEmailBackup,
  onOpenPrintDisposisi
}) => {
  const [copiedWebUrl, setCopiedWebUrl] = useState(false);
  const [isWebToolbarOpen, setIsWebToolbarOpen] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_DASH_WEB_TOOLBAR_KEY);
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [isAutoRotating, setIsAutoRotating] = useState(true);

  const toggleWebToolbar = (next: boolean) => {
    setIsWebToolbarOpen(next);
    try {
      window.localStorage.setItem(STORAGE_DASH_WEB_TOOLBAR_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const rotatingLinks = useMemo<RotatingWebLinkItem[]>(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : APP_WEB_URL;
    const rawSchoolWeb = (schoolProfile.website || '').trim();
    const normalizedSchoolWeb = rawSchoolWeb
      .replace(/sman9surabaya\.sch\.id/gi, 'sman9sby.sch.id')
      .replace(/\/+$/, '');
    const officialSchoolWeb = normalizedSchoolWeb
      ? /^https?:\/\//i.test(normalizedSchoolWeb)
        ? `${normalizedSchoolWeb}/`
        : `https://${normalizedSchoolWeb}/`
      : 'https://sman9sby.sch.id/';

    return [
      {
        id: 'app-utama',
        badge: 'Web App Utama',
        title: 'Tautan Akses Resmi SIP-TU SMAN 9 Surabaya',
        url: APP_WEB_URL,
        description: 'Tautan ringkas aplikasi untuk Guru, Staf TU & Pimpinan (berbagi antar perangkat).',
        isExternal: true
      },
      {
        id: 'portal-sekolah',
        badge: 'Website Sekolah (Sidebar)',
        title: 'Laman Resmi SMA Negeri 9 Surabaya',
        url: officialSchoolWeb,
        description: 'Tautan resmi portal web SMA Negeri 9 Surabaya dari bilah menu samping.',
        isExternal: true
      },
      {
        id: 'presensi-realtime',
        badge: 'Presensi GPS & QR',
        title: 'Portal Presensi Realtime & Kartu Digital GTK/KS/Tendik',
        url: `${origin}/?portal=presensi-gtk`,
        description: 'Scan QR kartu digital Datang & Pulang berbasis lokasi GPS titik SMAN 9 Surabaya.',
        isExternal: true,
        internalTab: 'presensi-realtime'
      },
      {
        id: 'presensi-siswa',
        badge: 'Presensi Siswa QR',
        title: 'Portal Scan Presensi Kartu Pelajar Digital',
        url: `${origin}/?portal=presensi-siswa`,
        description: 'Pemindaian cepat kartu pelajar siswa terhubung ke log kehadiran realtime.',
        isExternal: true,
        internalTab: 'kartu-pelajar'
      },
      {
        id: 'izin-ujian',
        badge: 'Portal Ujian',
        title: 'Link Mandiri Form Surat Ijin Masuk Ujian',
        url: `${origin}/?view=izin-ujian`,
        description: 'Akses langsung panitia/pengawas ujian untuk cetak suket ijin masuk siswa.',
        isExternal: true,
        internalTab: 'izin-ujian'
      },
      {
        id: 'struktur-org',
        badge: 'Struktur Sekolah',
        title: 'Tautan Bagan Struktur Organisasi SMAN 9 Surabaya',
        url: `${origin}/?view=struktur-organisasi`,
        description: 'Bagan susunan pimpinan, komite, TU, guru & tendik siap tampil atau cetak.',
        isExternal: true,
        internalTab: 'struktur-organisasi'
      },
      {
        id: 'email-tu',
        badge: 'Surel TU (Sidebar)',
        title: 'Alamat Surel Resmi Tata Usaha SMAN 9 Surabaya',
        url: `mailto:${schoolProfile.email || 'smanixsurabaya@gmail.com'}`,
        description: `Korespondensi & cadangan data resmi ke ${schoolProfile.email || 'smanixsurabaya@gmail.com'}.`,
        isExternal: true
      }
    ];
  }, [schoolProfile.website, schoolProfile.email]);

  useEffect(() => {
    if (!isWebToolbarOpen || !isAutoRotating || rotatingLinks.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx(prev => (prev + 1) % rotatingLinks.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isWebToolbarOpen, isAutoRotating, rotatingLinks.length]);

  const safeIdx = activeSlideIdx % Math.max(1, rotatingLinks.length);
  const currentLink = rotatingLinks[safeIdx] || rotatingLinks[0];
  const displayUrl = currentLink.url.replace(/^mailto:/i, '');

  const butuhDisposisi = suratMasuk.filter(
    s => s.status === 'Baru' || s.status === 'Menunggu Disposisi'
  );
  const prosesDisposisi = suratMasuk.filter(
    s => s.status === 'Didisposisikan' || s.status === 'Dalam Proses'
  );
  const suratKeluarDraf = suratKeluar.filter(
    s => s.status === 'Draf' || s.status === 'Review KTU'
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-500 font-medium">
            Sistem Informasi Pengelolaan Persuratan Tata Usaha
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">
            Selamat Datang, {currentUser.name}
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            {currentUser.jabatan} {currentUser.nip ? `· NIP. ${currentUser.nip}` : ''} · SMA Negeri 9 Surabaya
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(currentUser.role === 'admin_tu' || currentUser.role === 'staf_agenda') && (
            <>
              <button
                onClick={onOpenInputMasuk}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Surat Masuk
              </button>
              <button
                onClick={onOpenInputKeluar}
                className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                + Surat Keluar
              </button>
            </>
          )}
          <button
            onClick={onTriggerEmailBackup}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span>Kirim Backup ke Email TU</span>
          </button>
          {!isWebToolbarOpen && (
            <button
              type="button"
              onClick={() => toggleWebToolbar(true)}
              className="px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Buka kembali toolbar alamat web bergilir"
            >
              <Globe className="w-3.5 h-3.5 text-blue-600" />
              <span>Buka Toolbar Web</span>
            </button>
          )}
        </div>
      </div>

      {/* Alamat Web & Akses Sistem Card — Mode Bergilir (1..N sampai akhir) + Close Toolbar */}
      {isWebToolbarOpen && (
        <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white rounded-xl p-4 md:p-5 shadow-sm border border-blue-900/80 space-y-3">
          {/* Top Bar: Badge + Index Counter + Controls + Close Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 pb-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                {currentLink.badge}
              </span>
              <span className="text-xs font-semibold text-slate-200 truncate">
                {currentLink.title}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                {safeIdx + 1} / {rotatingLinks.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsAutoRotating(v => !v)}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                title={isAutoRotating ? 'Jeda mode bergilir otomatis' : 'Lanjutkan mode bergilir otomatis'}
              >
                {isAutoRotating ? (
                  <>
                    <Pause className="w-3 h-3 text-amber-400" />
                    <span>Bergilir</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-emerald-400" />
                    <span>Jeda</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveSlideIdx(
                    prev => (prev - 1 + rotatingLinks.length) % rotatingLinks.length
                  )
                }
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                title="Alamat web sebelumnya"
                aria-label="Alamat web sebelumnya"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveSlideIdx(prev => (prev + 1) % rotatingLinks.length)
                }
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                title="Alamat web berikutnya"
                aria-label="Alamat web berikutnya"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleWebToolbar(false)}
                className="px-2 py-1 rounded bg-slate-800/90 hover:bg-rose-700 border border-slate-700 hover:border-rose-500 text-slate-300 hover:text-white text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                title="Tutup toolbar alamat web"
                aria-label="Tutup toolbar alamat web"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tutup</span>
              </button>
            </div>
          </div>

          {/* Active Link Body */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs md:text-sm text-blue-200 select-all">
                <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="bg-slate-950/80 px-2.5 py-1 rounded border border-blue-800/60 text-amber-300 break-all">
                  {displayUrl}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {currentLink.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(displayUrl).catch(() => {});
                  setCopiedWebUrl(true);
                  window.setTimeout(() => setCopiedWebUrl(false), 2200);
                }}
                className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
              >
                {copiedWebUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedWebUrl ? 'Tersalin!' : 'Salin Link'}</span>
              </button>
              {currentLink.internalTab && (
                <button
                  type="button"
                  onClick={() => onNavigate(currentLink.internalTab!)}
                  className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 text-white font-semibold text-xs rounded transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <span>Buka Menu</span>
                </button>
              )}
              <a
                href={currentLink.url}
                target={currentLink.url.startsWith('mailto:') ? undefined : '_blank'}
                rel="noreferrer"
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-medium text-xs rounded border border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Buka Laman</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Step Dots / Complete Rotating Track (1 .. akhir) */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {rotatingLinks.map((item, idx) => {
                const isCurrent = idx === safeIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSlideIdx(idx)}
                    title={`${idx + 1}. ${item.badge} — ${item.url}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      isCurrent
                        ? 'w-7 bg-amber-400'
                        : 'w-2.5 bg-slate-700 hover:bg-slate-500'
                    }`}
                    aria-label={`Pilih tautan ${idx + 1}: ${item.badge}`}
                  />
                );
              })}
            </div>
            <span className="text-[10px] text-slate-400 hidden sm:inline">
              Menampilkan {rotatingLinks.length} alamat web &amp; portal bergilir hingga akhir
            </span>
          </div>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Surat Masuk */}
        <div
          onClick={() => onNavigate('surat-masuk')}
          className="bg-white border border-slate-200 rounded-lg p-4 cursor-pointer hover:border-blue-400 transition-colors shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Surat Masuk Terdaftar</span>
            <Inbox className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {suratMasuk.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>{butuhDisposisi.length} butuh disposisi</span>
            <span>·</span>
            <span>{prosesDisposisi.length} proses</span>
          </div>
        </div>

        {/* Card 2: Surat Keluar */}
        <div
          onClick={() => onNavigate('surat-keluar')}
          className="bg-white border border-slate-200 rounded-lg p-4 cursor-pointer hover:border-amber-400 transition-colors shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Surat Keluar Resmi</span>
            <Send className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {suratKeluar.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>{suratKeluarDraf.length} proses review</span>
            <span>·</span>
            <span>{suratKeluar.filter(s => s.status === 'Sudah Dikirim').length} terkirim</span>
          </div>
        </div>

        {/* Card 3: Disposisi Aktif */}
        <div
          onClick={() => onNavigate('surat-masuk')}
          className="bg-white border border-slate-200 rounded-lg p-4 cursor-pointer hover:border-emerald-400 transition-colors shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Disposisi &amp; Tindak Lanjut</span>
            <FileCheck2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {suratMasuk.reduce((acc, s) => acc + s.disposisiList.length, 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <span>{suratMasuk.filter(s => s.status === 'Selesai').length} terselesaikan</span>
          </div>
        </div>

        {/* Card 4: Status Backup Database */}
        <div
          onClick={() => onNavigate('backup-restore')}
          className="bg-white border border-slate-200 rounded-lg p-4 cursor-pointer hover:border-purple-400 transition-colors shadow-xs"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Cadangan Database</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xs font-semibold text-emerald-700 mt-2 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Tersinkronisasi Aman</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {schoolProfile.lastBackupDate || 'Tercadangkan hari ini'}
          </div>
        </div>
      </div>

      {/* Monthly Correspondence Volume Chart (Recharts) */}
      <PersuratanMonthlyChart
        suratMasuk={suratMasuk}
        suratKeluar={suratKeluar}
        onNavigate={onNavigate}
      />

      {/* Main Two-Column Workflow Area */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Antrean Surat Masuk Butuh Tindakan */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Surat Masuk Menunggu Disposisi / Tindakan
                </h3>
              </div>
              <button
                onClick={() => onNavigate('surat-masuk')}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
              >
                Lihat Semua ({butuhDisposisi.length})
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {butuhDisposisi.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Semua surat masuk telah didisposisikan.
                </div>
              ) : (
                butuhDisposisi.slice(0, 4).map(surat => (
                  <div key={surat.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                        <span>{surat.nomorAgenda}</span>
                        <span>·</span>
                        <span>{surat.tanggalTerima}</span>
                        <span>·</span>
                        <span className="font-sans font-semibold text-amber-700">{surat.sifat}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {surat.perihal}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        Asal: {surat.pengirim}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onOpenPrintDisposisi(surat)}
                        title="Cetak Lembar Disposisi"
                        className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded border border-slate-200 transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Sifat surat penting/segera harus diproses dalam 1x24 jam</span>
            <button
              onClick={() => onNavigate('surat-masuk')}
              className="font-medium text-blue-600 hover:underline"
            >
              Buka Agenda Masuk
            </button>
          </div>
        </div>

        {/* Right Column: Surat Keluar & Progres Persetujuan */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Draf &amp; Pengesahan Surat Keluar SMANIX
                </h3>
              </div>
              <button
                onClick={() => onNavigate('surat-keluar')}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
              >
                Lihat Semua ({suratKeluar.length})
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 mt-2">
              {suratKeluar.slice(0, 4).map(surat => (
                <div key={surat.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span>{surat.nomorAgenda}</span>
                      <span>·</span>
                      <span>{surat.tanggalSurat}</span>
                      <span>·</span>
                      <span className="font-sans font-medium text-blue-800">{surat.status}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {surat.perihal}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      Tujuan: {surat.tujuan}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Nomor otomatis format kedinasan: 421.3/[No]/101.8.1.9/2026</span>
            <button
              onClick={() => onNavigate('surat-keluar')}
              className="font-medium text-blue-600 hover:underline"
            >
              Kelola Surat Keluar
            </button>
          </div>
        </div>
      </div>

      {/* Quick Info Bar for SMAN 9 Surabaya */}
      <div className="bg-slate-900 text-slate-300 rounded-lg p-4 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-amber-500 text-slate-950 font-bold flex items-center justify-center shrink-0">
            TU
          </div>
          <div>
            <div className="font-bold text-white">Sub Bagian Tata Usaha SMA Negeri 9 Surabaya</div>
            <div className="text-slate-400">
              {schoolProfile.alamat} · Telp: {schoolProfile.telepon} · Surel TU: {schoolProfile.email}
            </div>
            <div className="text-[11px] text-blue-300 flex items-center gap-2 mt-0.5 flex-wrap">
              <span>Laman Web:</span>
              <a
                href="https://sman9sby.sch.id/"
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-white"
              >
                https://sman9sby.sch.id/
              </a>
              <span>·</span>
              <span>Web App:</span>
              <a
                href={APP_WEB_URL}
                target="_blank"
                rel="noreferrer"
                className="text-amber-300 underline hover:text-white truncate max-w-xs"
              >
                {APP_WEB_URL}
              </a>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 text-right">
          <div className="text-[11px]">
            <p className="text-slate-400">Kepala Tata Usaha:</p>
            <p className="font-semibold text-white">{schoolProfile.kepalaTU}</p>
          </div>
          <div className="h-6 w-px bg-slate-700"></div>
          <div className="text-[11px]">
            <p className="text-slate-400">Kepala Sekolah:</p>
            <p className="font-semibold text-white">{schoolProfile.kepalaSekolah}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
