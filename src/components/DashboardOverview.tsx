import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  HardDrive,
  Pause,
  Play,
  ScanLine,
  X
} from 'lucide-react';
import { SuratMasuk, SuratKeluar, User, SchoolProfile } from '../types';
import { PersuratanMonthlyChart } from './PersuratanMonthlyChart';
import gedungSman9Watermark from '../assets/images/gedung_sman9_surabaya_watermark_1798211563041.jpg';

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

interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  maxTilt?: number;
}

/**
 * Pointer-reactive 3D perspective card updating CSS variables directly via ref
 * for smooth 60fps feedback with zero React re-renders. Automatically respects
 * prefers-reduced-motion and skips coarse touch pointers.
 */
const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className = '',
  onClick,
  maxTilt = 4.5
}) => {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * (maxTilt * 2);
    const ry = (px - 0.5) * (maxTilt * 2);
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--ty', '-4px');
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '1');
  };

  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--ty', '0px');
    el.style.setProperty('--glare-opacity', '0');
  };

  return (
    <div
      ref={ref}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`card-3d tilt-card-3d ${className}`}
    >
      {children}
    </div>
  );
};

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
        id: 'scanner-dokumen-hd',
        badge: 'Scanner HD AI',
        title: 'Scanner Dokumen Dinas HD (Export PDF & Word .DOC)',
        url: `${origin}/?portal=scanner`,
        description: 'Foto atau unggah dokumen untuk luruskan perspektif 4 sudut, perapihan AI, lalu simpan HD ke PDF atau Word (.doc).',
        isExternal: true,
        internalTab: 'scanner-dokumen-hd'
      },
      {
        id: 'google-drive',
        badge: 'Google Drive',
        title: 'Penyimpanan Cloud & Cadangan Google Drive',
        url: 'https://drive.google.com/',
        description: 'Jelajahi berkas, unggah dokumen sekolah, buat folder, dan simpan cadangan SIP-TU langsung ke Google Drive.',
        isExternal: true,
        internalTab: 'google-drive'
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
    <div className="space-y-6 perspective-stage">
      {/* Architectural 3D Hero Welcome Banner — Gedung SMA Negeri 9 Surabaya */}
      <div className="hero-3d-frame rounded-2xl overflow-hidden bg-sky-900 text-white">
        <img
          src={gedungSman9Watermark}
          alt="Gedung SMA Negeri 9 Surabaya"
          referrerPolicy="no-referrer"
          className="no-print print:hidden absolute inset-0 w-full h-full object-cover object-center opacity-62 scale-[1.01]"
        />
        <div
          aria-hidden="true"
          className="no-print print:hidden absolute inset-0 bg-gradient-to-r from-sky-950/88 via-blue-900/74 to-teal-800/42"
        />
        <div
          aria-hidden="true"
          className="no-print print:hidden absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />

        <div className="relative z-10 p-6 md:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-wide text-sky-200">
              <span className="w-5 h-5 rounded-md bg-white/15 border border-white/20 flex items-center justify-center icon-tile-3d">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              </span>
              <span>Sistem Informasi Pengelolaan Persuratan Tata Usaha</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white drop-shadow-xs">
              Selamat Datang, {currentUser.name}
            </h1>
            <p className="text-xs text-slate-200/90">
              {currentUser.jabatan} {currentUser.nip ? `· NIP. ${currentUser.nip}` : ''} · SMA Negeri 9 Surabaya
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {(currentUser.role === 'admin_tu' || currentUser.role === 'staf_agenda') && (
              <>
                <button
                  onClick={onOpenInputMasuk}
                  className="btn-3d px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg border border-blue-400/50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + Surat Masuk
                </button>
                <button
                  onClick={onOpenInputKeluar}
                  className="btn-3d px-4 py-2 text-xs font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-lg border border-amber-200/80 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + Surat Keluar
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onNavigate('scanner-dokumen-hd')}
              className="btn-3d px-3.5 py-2 text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 border border-cyan-300/60 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Buka Scanner Dokumen HD (AI) untuk foto & konversi PDF / Word"
            >
              <ScanLine className="w-3.5 h-3.5 text-amber-200" />
              <span>Scanner Dokumen HD</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('google-drive')}
              className="btn-3d px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/50 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Buka Google Drive untuk mengelola berkas & cadangan sekolah"
            >
              <HardDrive className="w-3.5 h-3.5 text-amber-200" />
              <span>Google Drive</span>
            </button>
            <button
              onClick={onTriggerEmailBackup}
              className="btn-3d px-3.5 py-2 text-xs font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/25 backdrop-blur-sm rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 text-sky-300" />
              <span>Kirim Backup ke Email TU</span>
            </button>
            {!isWebToolbarOpen && (
              <button
                type="button"
                onClick={() => toggleWebToolbar(true)}
                className="btn-3d px-3.5 py-2 text-xs font-semibold text-sky-100 bg-blue-900/70 hover:bg-blue-800/80 border border-sky-400/40 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                title="Buka kembali toolbar alamat web bergilir"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-300" />
                <span>Buka Toolbar Web</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Alamat Web & Akses Sistem Card — Mode Bergilir (1..N sampai akhir) + Close Toolbar */}
      {isWebToolbarOpen && (
        <div className="card-3d-dark bg-gradient-to-r from-sky-900/95 via-blue-900/95 to-teal-900/95 backdrop-blur-md text-white rounded-2xl p-4 md:p-5 space-y-3">
          {/* Top Bar: Badge + Index Counter + Controls + Close Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-300/25 pb-2.5">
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

      {/* KPI Cards Strip — Interactive 3D Tilt Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 perspective-stage">
        {/* Card 1: Surat Masuk */}
        <TiltCard3D
          onClick={() => onNavigate('surat-masuk')}
          className="rounded-xl p-4 cursor-pointer hover:border-blue-400/70"
        >
          <div className="tilt-float-layer">
            <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
              <span>Surat Masuk Terdaftar</span>
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200/80 flex items-center justify-center icon-tile-3d">
                <Inbox className="w-4 h-4 text-blue-700" />
              </span>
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
        </TiltCard3D>

        {/* Card 2: Surat Keluar */}
        <TiltCard3D
          onClick={() => onNavigate('surat-keluar')}
          className="rounded-xl p-4 cursor-pointer hover:border-amber-400/70"
        >
          <div className="tilt-float-layer">
            <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
              <span>Surat Keluar Resmi</span>
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-50 to-amber-100 border border-amber-200/80 flex items-center justify-center icon-tile-3d">
                <Send className="w-4 h-4 text-amber-700" />
              </span>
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
        </TiltCard3D>

        {/* Card 3: Disposisi Aktif */}
        <TiltCard3D
          onClick={() => onNavigate('surat-masuk')}
          className="rounded-xl p-4 cursor-pointer hover:border-emerald-400/70"
        >
          <div className="tilt-float-layer">
            <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
              <span>Disposisi &amp; Tindak Lanjut</span>
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-50 to-emerald-100 border border-emerald-200/80 flex items-center justify-center icon-tile-3d">
                <FileCheck2 className="w-4 h-4 text-emerald-700" />
              </span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
              {suratMasuk.reduce((acc, s) => acc + s.disposisiList.length, 0)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
              <span>{suratMasuk.filter(s => s.status === 'Selesai').length} terselesaikan</span>
            </div>
          </div>
        </TiltCard3D>

        {/* Card 4: Status Backup Database */}
        <TiltCard3D
          onClick={() => onNavigate('backup-restore')}
          className="rounded-xl p-4 cursor-pointer hover:border-indigo-400/70"
        >
          <div className="tilt-float-layer">
            <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
              <span>Cadangan Database</span>
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-50 to-indigo-100 border border-indigo-200/80 flex items-center justify-center icon-tile-3d">
                <ShieldCheck className="w-4 h-4 text-indigo-700" />
              </span>
            </div>
            <div className="text-xs font-semibold text-emerald-700 mt-2.5 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Tersinkronisasi Aman</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1.5 truncate">
              {schoolProfile.lastBackupDate || 'Tercadangkan hari ini'}
            </div>
          </div>
        </TiltCard3D>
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
        <div className="card-3d rounded-xl p-5 flex flex-col justify-between">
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
        <div className="card-3d rounded-xl p-5 flex flex-col justify-between">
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
      <div className="card-3d-dark bg-gradient-to-r from-sky-900/95 via-blue-900/95 to-teal-900/95 backdrop-blur-md text-sky-100 rounded-2xl p-4 md:p-5 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-bold flex items-center justify-center shrink-0 icon-tile-3d border border-amber-100/90">
            TU
          </div>
          <div>
            <div className="font-bold text-white">Sub Bagian Tata Usaha SMA Negeri 9 Surabaya</div>
            <div className="text-sky-200/85">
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
