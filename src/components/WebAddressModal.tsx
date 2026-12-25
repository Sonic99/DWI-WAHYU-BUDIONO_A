import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  Copy,
  Check,
  ExternalLink,
  X,
  QrCode,
  Share2,
  ShieldCheck,
  Laptop,
  School,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ArrowUp,
  ArrowDown,
  MapPin,
  Mail,
  List,
  Layers
} from 'lucide-react';
import { SchoolProfile } from '../types';

interface WebAddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: SchoolProfile;
}

interface WebLinkCardItem {
  key: string;
  badge: string;
  badgeClass: string;
  cardClass: string;
  borderClass: string;
  title: string;
  url: string;
  note?: string;
  subUrl?: string;
  icon: 'laptop' | 'shield' | 'school' | 'qr' | 'gps' | 'mail';
}

export const WebAddressModal: React.FC<WebAddressModalProps> = ({
  isOpen,
  onClose,
  profile
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'carousel'>('list');
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const sharedAppUrl = 'https://s.id/sipsman9';
  const serverHostingUrl =
    'https://ais-pre-2waqh2e3rspoyfl7sl2xcz-924155175107.asia-east1.run.app';
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : sharedAppUrl;
  const devAppUrl =
    'https://ais-dev-2waqh2e3rspoyfl7sl2xcz-924155175107.asia-east1.run.app';

  const officialSchoolWeb = useMemo(() => {
    const rawSchoolWeb = (profile.website || '').trim();
    const normalizedSchoolWeb = rawSchoolWeb
      .replace(/sman9surabaya\.sch\.id/gi, 'sman9sby.sch.id')
      .replace(/\/+$/, '');
    return normalizedSchoolWeb
      ? /^https?:\/\//i.test(normalizedSchoolWeb)
        ? `${normalizedSchoolWeb}/`
        : `https://${normalizedSchoolWeb}/`
      : 'https://sman9sby.sch.id/';
  }, [profile.website]);

  const linkItems = useMemo<WebLinkCardItem[]>(
    () => [
      {
        key: 'shared',
        badge: 'Utama',
        badgeClass: 'bg-blue-100 text-blue-800',
        cardClass: 'bg-blue-50/70',
        borderClass: 'border-blue-200',
        title: 'Alamat Web Aplikasi (Shared Link Pegawai / Guru)',
        url: sharedAppUrl,
        note: 'Tautan pendek resmi untuk seluruh guru & staf mengakses agenda persuratan dan lembar disposisi.',
        subUrl: `Alamat server langsung: ${serverHostingUrl}`,
        icon: 'laptop'
      },
      {
        key: 'portal',
        badge: 'Portal Sekolah',
        badgeClass: 'bg-emerald-100 text-emerald-800',
        cardClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
        title: 'Laman Web Resmi SMAN 9 Surabaya (Sidebar)',
        url: officialSchoolWeb,
        note: 'Website resmi SMA Negeri 9 Surabaya.',
        icon: 'school'
      },
      {
        key: 'presensi-gtk',
        badge: 'GPS & QR GTK',
        badgeClass: 'bg-cyan-100 text-cyan-900',
        cardClass: 'bg-cyan-50/60',
        borderClass: 'border-cyan-200',
        title: 'Portal Presensi Realtime & GPS (Guru, KS & Tendik)',
        url: `${currentOrigin}/?portal=presensi-gtk`,
        note: 'Scan QR kartu digital Datang & Pulang terhubung GPS titik SMAN 9 Surabaya.',
        icon: 'gps'
      },
      {
        key: 'presensi-siswa',
        badge: 'QR Siswa',
        badgeClass: 'bg-emerald-100 text-emerald-900',
        cardClass: 'bg-emerald-50/50',
        borderClass: 'border-emerald-200',
        title: 'Portal Scan Presensi Kartu Pelajar Siswa',
        url: `${currentOrigin}/?portal=presensi-siswa`,
        note: 'Pemindaian cepat QR Kartu Pelajar (Masuk & Pulang) berbasis GPS sekolah.',
        icon: 'qr'
      },
      {
        key: 'izin-ujian',
        badge: 'Ujian',
        badgeClass: 'bg-amber-200 text-amber-950',
        cardClass: 'bg-amber-50/70',
        borderClass: 'border-amber-200',
        title: 'Link Mandiri Form Surat Ijin Masuk Ujian (Pengawas/Panitia)',
        url: `${currentOrigin}/?view=izin-ujian`,
        note: 'Langsung membuka Form Input + Preview Cetak Bersebelahan serta cetak Blanko Kosong.',
        icon: 'qr'
      },
      {
        key: 'struktur-org',
        badge: 'Bagan',
        badgeClass: 'bg-slate-200 text-slate-800',
        cardClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
        title: 'Tautan Bagan Struktur Organisasi Sekolah',
        url: `${currentOrigin}/?view=struktur-organisasi`,
        icon: 'school'
      },
      {
        key: 'dev',
        badge: 'Dev',
        badgeClass: 'bg-slate-200 text-slate-700',
        cardClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
        title: 'Alamat Web Pengembangan (Development)',
        url: devAppUrl,
        icon: 'shield'
      },
      {
        key: 'email-tu',
        badge: 'Surel TU',
        badgeClass: 'bg-indigo-100 text-indigo-800',
        cardClass: 'bg-slate-50',
        borderClass: 'border-slate-200',
        title: 'Surel Resmi Tata Usaha SMAN 9 Surabaya (Sidebar)',
        url: `mailto:${profile.email || 'smanixsurabaya@gmail.com'}`,
        note: profile.email || 'smanixsurabaya@gmail.com',
        icon: 'mail'
      }
    ],
    [currentOrigin, officialSchoolWeb, profile.email]
  );

  useEffect(() => {
    if (!isOpen || viewMode !== 'carousel' || !autoRotate || linkItems.length <= 1) return;
    const t = window.setInterval(() => {
      setCarouselIdx(prev => (prev + 1) % linkItems.length);
    }, 4500);
    return () => window.clearInterval(t);
  }, [isOpen, viewMode, autoRotate, linkItems.length]);

  if (!isOpen) return null;

  const copyToClipboard = (text: string, key: string) => {
    const clean = text.replace(/^mailto:/i, '');
    navigator.clipboard?.writeText(clean).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2200);
  };

  const renderIcon = (kind: WebLinkCardItem['icon']) => {
    switch (kind) {
      case 'laptop':
        return <Laptop className="w-4 h-4 text-blue-600 shrink-0" />;
      case 'shield':
        return <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
      case 'qr':
        return <QrCode className="w-3.5 h-3.5 text-amber-700 shrink-0" />;
      case 'gps':
        return <MapPin className="w-3.5 h-3.5 text-cyan-700 shrink-0" />;
      case 'mail':
        return <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />;
      default:
        return <School className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    }
  };

  const renderCard = (item: WebLinkCardItem) => {
    const shownUrl = item.url.replace(/^mailto:/i, '');
    return (
      <div
        key={item.key}
        className={`p-3.5 rounded-lg border ${item.cardClass} ${item.borderClass} space-y-2`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 leading-snug">
            {renderIcon(item.icon)}
            <span>{item.title}</span>
          </div>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${item.badgeClass}`}
          >
            {item.badge}
          </span>
        </div>

        <div className="flex items-center gap-1.5 p-2 bg-white rounded border border-slate-200 font-mono text-[11px] text-slate-800">
          <span className="flex-1 select-all truncate">{shownUrl}</span>
          <button
            type="button"
            onClick={() => copyToClipboard(item.url, item.key)}
            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-sans font-semibold rounded text-[11px] flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            {copiedKey === item.key ? (
              <>
                <Check className="w-3 h-3" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Salin</span>
              </>
            )}
          </button>
          <a
            href={item.url}
            target={item.url.startsWith('mailto:') ? undefined : '_blank'}
            rel="noreferrer"
            className="p-1.5 text-blue-700 hover:bg-blue-50 rounded border border-slate-200 shrink-0"
            title="Buka di tab baru"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {(item.note || item.subUrl) && (
          <div className="text-[10.5px] text-slate-600 leading-snug space-y-0.5">
            {item.note && <p>{item.note}</p>}
            {item.subUrl && (
              <p className="text-[9.5px] text-slate-400 break-all">{item.subUrl}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  const safeIdx = carouselIdx % linkItems.length;
  const activeCarouselItem = linkItems[safeIdx];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden text-slate-800"
      >
        {/* Pinned Top Modal Header with Clear Close Button */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3.5 bg-slate-900 text-white border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Alamat Web &amp; Tautan Akses
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                SIP-TU SMA Negeri 9 Surabaya ({linkItems.length} tautan)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white rounded-lg border border-slate-700 hover:border-rose-500 transition-colors flex items-center gap-1 text-xs font-semibold shrink-0 cursor-pointer"
            aria-label="Tutup jendela alamat web"
          >
            <X className="w-4 h-4" />
            <span>Tutup</span>
          </button>
        </div>

        {/* Pinned Mode & Scroll Toolbar */}
        <div className="shrink-0 px-4 sm:px-5 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3 h-3" />
              <span>Gulir Semua</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('carousel')}
              className={`px-2.5 py-1 rounded-md font-bold flex items-center gap-1 cursor-pointer ${
                viewMode === 'carousel'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Mode Bergilir</span>
            </button>
          </div>

          {viewMode === 'list' ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
                }
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                title="Gulir ke paling atas"
              >
                <ArrowUp className="w-3 h-3" />
                <span>Atas</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  scrollBodyRef.current?.scrollTo({
                    top: scrollBodyRef.current.scrollHeight,
                    behavior: 'smooth'
                  })
                }
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                title="Gulir ke paling bawah"
              >
                <ArrowDown className="w-3 h-3" />
                <span>Bawah</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAutoRotate(v => !v)}
                className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
              >
                {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{autoRotate ? 'Jeda' : 'Putar'}</span>
              </button>
              <span className="font-mono font-bold text-slate-700 px-1.5">
                {safeIdx + 1}/{linkItems.length}
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Body (supports smooth top-to-bottom scrolling on mobile & desktop) */}
        <div
          ref={scrollBodyRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3.5 text-xs"
        >
          {viewMode === 'list' ? (
            <>
              <p className="text-slate-600 leading-relaxed">
                Gulir ke atas atau ke bawah untuk melihat seluruh tautan resmi aplikasi, portal sekolah, presensi GPS, dan link mandiri:
              </p>
              {linkItems.map(item => renderCard(item))}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCarouselIdx(prev => (prev - 1 + linkItems.length) % linkItems.length)
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                  Tautan {safeIdx + 1} dari {linkItems.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCarouselIdx(prev => (prev + 1) % linkItems.length)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {renderCard(activeCarouselItem)}

              <div className="flex items-center justify-center gap-1.5 pt-1 flex-wrap">
                {linkItems.map((it, i) => (
                  <button
                    key={it.key}
                    type="button"
                    onClick={() => setCarouselIdx(i)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      i === safeIdx ? 'w-7 bg-blue-600' : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                    }`}
                    title={`${i + 1}. ${it.title}`}
                    aria-label={`Tautan ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Mobile Support Note at Bottom */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-3">
            <Share2 className="w-5 h-5 text-blue-700 shrink-0" />
            <div className="text-[11px] text-slate-800">
              <span className="font-bold">Dukungan Akses Perangkat Mobile:</span>
              <p className="text-slate-600 mt-0.5">
                Seluruh alamat web &amp; portal QR dapat dibuka langsung di HP, tablet, atau laptop tanpa instalasi tambahan.
              </p>
            </div>
          </div>
        </div>

        {/* Pinned Bottom Footer with Always-Visible Close Button */}
        <div className="shrink-0 px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500 font-mono truncate">
            NPSN: {profile.npsn} · SMAN 9 Surabaya
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
