import React from 'react';
import { Award, Star, Trophy, Sparkles } from 'lucide-react';
import { SchoolProfile } from '../types';
import {
  AwardRecipientType,
  FlyerAspect,
  FlyerPattern,
  FlyerThemeConfig,
  formatTanggalIndo,
  getInitials
} from '../utils/penghargaanHelpers';
import { PemprovJatimLogo, Sman9SurabayaLogoSvg } from './OfficialStamps';
import { resolveDirectImageUrl } from './ExamCardBarcode';

interface FlyerCanvasProps {
  profile: SchoolProfile;
  theme: FlyerThemeConfig;
  aspect: FlyerAspect;
  recipientType: AwardRecipientType;
  nama: string;
  identitasLabel: string;
  identitasValue: string;
  jabatanAtauKelas: string;
  fotoUrl?: string;
  predikat: string;
  judulPrestasi: string;
  bidang?: string;
  tingkat: string;
  tanggalIso: string;
  headline: string;
  subheadline: string;
  quote: string;
  showPemprovLogo?: boolean;
  className?: string;
}

const isValidHex = (val?: string, fallback = '#0F172A'): string =>
  val && /^#[0-9A-Fa-f]{6}$/.test(val.trim()) ? val.trim() : fallback;

const PatternOverlay: React.FC<{ pattern: FlyerPattern; accentHex: string; uid: string }> = ({
  pattern,
  accentHex,
  uid
}) => {
  if (pattern === 'laurel_gold') {
    return (
      <svg
        viewBox="0 0 400 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`glow-${uid}`} cx="50%" cy="38%" r="52%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.24" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="500" fill={`url(#glow-${uid})`} />
        <rect x="14" y="14" width="372" height="472" rx="18" fill="none" stroke={accentHex} strokeWidth="1.2" opacity="0.5" />
        <rect x="21" y="21" width="358" height="458" rx="14" fill="none" stroke={accentHex} strokeWidth="0.6" strokeDasharray="4 4" opacity="0.4" />
        <circle cx="200" cy="185" r="142" fill="none" stroke={accentHex} strokeWidth="0.7" opacity="0.16" />
        <circle cx="200" cy="185" r="168" fill="none" stroke={accentHex} strokeWidth="0.6" strokeDasharray="3 5" opacity="0.16" />
        <path d="M14 54 L54 14 M386 54 L346 14 M14 446 L54 486 M386 446 L346 486" stroke={accentHex} strokeWidth="1.4" opacity="0.45" />
      </svg>
    );
  }

  if (pattern === 'geometric_burst') {
    return (
      <svg
        viewBox="0 0 400 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <g opacity="0.14" stroke={accentHex} fill="none" strokeWidth="1">
          <polygon points="360,-20 430,110 260,150" fill={accentHex} fillOpacity="0.12" />
          <polygon points="-40,420 110,360 150,530" fill={accentHex} fillOpacity="0.1" />
          <circle cx="355" cy="95" r="78" />
          <circle cx="355" cy="95" r="108" strokeDasharray="6 6" />
          <circle cx="52" cy="430" r="88" />
          <line x1="0" y1="125" x2="120" y2="0" />
          <line x1="280" y1="500" x2="400" y2="380" />
        </g>
      </svg>
    );
  }

  if (pattern === 'batik_modern') {
    return (
      <svg
        viewBox="0 0 400 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`kawung-${uid}`} width="48" height="48" patternUnits="userSpaceOnUse">
            <circle cx="12" cy="12" r="10" fill="none" stroke={accentHex} strokeWidth="0.7" opacity="0.2" />
            <circle cx="36" cy="12" r="10" fill="none" stroke={accentHex} strokeWidth="0.7" opacity="0.2" />
            <circle cx="12" cy="36" r="10" fill="none" stroke={accentHex} strokeWidth="0.7" opacity="0.2" />
            <circle cx="36" cy="36" r="10" fill="none" stroke={accentHex} strokeWidth="0.7" opacity="0.2" />
            <circle cx="24" cy="24" r="3" fill={accentHex} opacity="0.18" />
          </pattern>
        </defs>
        <rect width="400" height="500" fill={`url(#kawung-${uid})`} />
        <rect x="16" y="16" width="368" height="468" rx="16" fill="none" stroke={accentHex} strokeWidth="1.4" opacity="0.55" />
      </svg>
    );
  }

  if (pattern === 'aurora_mesh') {
    return (
      <svg
        viewBox="0 0 400 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`aur1-${uid}`} cx="18%" cy="15%" r="55%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.32" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`aur2-${uid}`} cx="88%" cy="78%" r="52%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="500" fill={`url(#aur1-${uid})`} />
        <rect width="400" height="500" fill={`url(#aur2-${uid})`} />
        <path d="M-20,390 Q120,330 230,380 T420,340" fill="none" stroke={accentHex} strokeWidth="0.9" opacity="0.24" />
        <path d="M-20,412 Q130,352 245,402 T420,362" fill="none" stroke={accentHex} strokeWidth="0.6" opacity="0.18" />
      </svg>
    );
  }

  if (pattern === 'ribbon_classic') {
    return (
      <svg
        viewBox="0 0 400 500"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <polygon points="0,0 135,0 0,135" fill={accentHex} opacity="0.14" />
        <polygon points="400,500 265,500 400,365" fill={accentHex} opacity="0.14" />
        <rect x="14" y="14" width="372" height="472" rx="12" fill="none" stroke={accentHex} strokeWidth="1.5" opacity="0.5" />
        <rect x="20" y="20" width="360" height="460" rx="9" fill="none" stroke={accentHex} strokeWidth="0.6" opacity="0.35" />
      </svg>
    );
  }

  // minimal_arch
  return (
    <svg
      viewBox="0 0 400 500"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <path
        d="M32,482 L32,145 A168,125 0 0,1 368,145 L368,482 Z"
        fill="none"
        stroke={accentHex}
        strokeWidth="1.2"
        opacity="0.3"
      />
      <circle cx="200" cy="40" r="2.8" fill={accentHex} opacity="0.45" />
      <line x1="120" y1="40" x2="188" y2="40" stroke={accentHex} strokeWidth="0.9" opacity="0.35" />
      <line x1="212" y1="40" x2="280" y2="40" stroke={accentHex} strokeWidth="0.9" opacity="0.35" />
    </svg>
  );
};

export const FlyerCanvas: React.FC<FlyerCanvasProps> = ({
  profile,
  theme,
  aspect,
  recipientType,
  nama,
  identitasLabel,
  identitasValue,
  jabatanAtauKelas,
  fotoUrl,
  predikat,
  judulPrestasi,
  bidang,
  tingkat,
  tanggalIso,
  headline,
  subheadline,
  quote,
  showPemprovLogo = true,
  className = ''
}) => {
  const uid = React.useId().replace(/:/g, '');
  const resolvedPhoto = resolveDirectImageUrl(fotoUrl);
  const [photoFailed, setPhotoFailed] = React.useState(false);

  React.useEffect(() => {
    setPhotoFailed(false);
  }, [resolvedPhoto]);

  const bgStart = isValidHex(theme.bgStartHex, '#0B1933');
  const bgEnd = isValidHex(theme.bgEndHex, '#182F59');
  const accent = isValidHex(theme.accentHex, '#F5C451');
  const textColor = isValidHex(theme.textHex, '#FFFFFF');
  const subTextColor = isValidHex(theme.subTextHex, '#CBD5E1');
  const badgeBg = isValidHex(theme.badgeBgHex, '#F5C451');
  const badgeText = isValidHex(theme.badgeTextHex, '#0B1933');

  const aspectClass =
    aspect === 'story_9_16'
      ? 'aspect-[9/16] max-w-[340px]'
      : aspect === 'square_1_1'
        ? 'aspect-square max-w-[420px]'
        : 'aspect-[4/5] max-w-[400px]';

  const headingFontClass =
    theme.fontStyle === 'serif_royal'
      ? 'font-serif'
      : theme.fontStyle === 'editorial_bold'
        ? 'font-sans font-black tracking-tight'
        : 'font-sans font-extrabold';

  const kategoriLabel =
    recipientType === 'guru'
      ? 'PENDIDIK / GURU'
      : recipientType === 'tendik'
        ? 'TENAGA KEPENDIDIKAN'
        : 'SISWA BERPRESTASI';

  const displayName = (nama || '').trim() || 'Nama Penerima Penghargaan';
  const displayHeadline = (headline || theme.headline || 'SELAMAT & APRESIASI').trim();
  const displaySub = (subheadline || theme.subheadline || 'Penghargaan Terbaik SMA Negeri 9 Surabaya').trim();
  const displayQuote = (quote || theme.quote || '').trim();
  const displayDate = formatTanggalIndo(tanggalIso);

  const photoSizeClass =
    aspect === 'story_9_16'
      ? 'w-32 h-32'
      : aspect === 'square_1_1'
        ? 'w-24 h-24'
        : 'w-28 h-28';

  const renderPhotoBlock = (shape: 'circle' | 'arch' = 'circle', extraSize?: string) => (
    <div className="relative inline-flex flex-col items-center">
      <div
        className={`${extraSize || photoSizeClass} ${
          shape === 'arch' ? 'rounded-t-full rounded-b-2xl' : 'rounded-full'
        } overflow-hidden relative flex items-center justify-center shadow-2xl`}
        style={{
          border: `3.5px solid ${accent}`,
          background: `linear-gradient(145deg, ${bgEnd}, ${bgStart})`
        }}
      >
        {resolvedPhoto && !photoFailed ? (
          <img
            src={resolvedPhoto}
            alt={displayName}
            onError={() => setPhotoFailed(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <span
            className={`text-3xl ${headingFontClass} tracking-wide`}
            style={{ color: accent }}
          >
            {getInitials(displayName)}
          </span>
        )}
      </div>
      <div
        className="-mt-3 relative z-10 px-2.5 py-0.5 rounded-full flex items-center gap-1 text-[9px] font-black uppercase tracking-wider shadow-md"
        style={{ backgroundColor: badgeBg, color: badgeText }}
      >
        {recipientType === 'siswa' ? <Trophy className="w-2.5 h-2.5" /> : <Award className="w-2.5 h-2.5" />}
        <span>{kategoriLabel}</span>
      </div>
    </div>
  );

  const renderHeaderLogos = () => (
    <div className="relative z-10 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {showPemprovLogo && (
          <div className="w-7 h-7 rounded-md bg-white/95 p-0.5 flex items-center justify-center shadow-xs shrink-0">
            <PemprovJatimLogo customUrl={profile.pemprovLogoUrl} className="w-full h-full" />
          </div>
        )}
        <div className="w-7 h-7 rounded-md bg-white/95 p-0.5 flex items-center justify-center shadow-xs shrink-0">
          <Sman9SurabayaLogoSvg customUrl={profile.sekolahLogoUrl} className="w-full h-full" />
        </div>
        <div className="min-w-0 text-left leading-tight">
          <div
            className="text-[8.5px] font-bold uppercase tracking-[0.14em] truncate"
            style={{ color: accent }}
          >
            Dinas Pendidikan Prov. Jatim
          </div>
          <div
            className="text-[10.5px] font-extrabold uppercase tracking-wide truncate"
            style={{ color: textColor }}
          >
            {profile.namaSekolah || 'SMA NEGERI 9 SURABAYA'}
          </div>
        </div>
      </div>

      <span
        className="text-[8.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 border"
        style={{ borderColor: `${accent}88`, color: accent, backgroundColor: `${bgStart}66` }}
      >
        {tingkat || 'SMANIX'}
      </span>
    </div>
  );

  const renderFooter = () => (
    <div
      className="relative z-10 pt-2.5 border-t flex items-center justify-between gap-2 text-[8.5px]"
      style={{ borderColor: `${accent}44`, color: subTextColor }}
    >
      <span className="truncate font-medium">
        {displayDate} {bidang ? `• ${bidang}` : ''}
      </span>
      <span className="shrink-0 font-bold tracking-wide" style={{ color: accent }}>
        sman9sby.sch.id • s.id/sipsman9
      </span>
    </div>
  );

  return (
    <div
      className={`flyer-print-target relative w-full mx-auto overflow-hidden rounded-2xl shadow-xl flex flex-col justify-between p-5 ${aspectClass} ${className}`}
      style={{
        background: `linear-gradient(150deg, ${bgStart} 0%, ${bgEnd} 100%)`,
        color: textColor
      }}
    >
      <PatternOverlay pattern={theme.pattern} accentHex={accent} uid={uid} />

      {renderHeaderLogos()}

      {/* LAYOUT 1: CENTERED GALA */}
      {theme.layoutStyle === 'centered_gala' && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center py-3 gap-2">
          <div className="flex items-center gap-1.5" style={{ color: accent }}>
            <Star className="w-3 h-3 fill-current" />
            <span className="text-[9.5px] font-black uppercase tracking-[0.22em]">
              {displayHeadline}
            </span>
            <Star className="w-3 h-3 fill-current" />
          </div>

          <p className="text-[9.5px] max-w-[92%] leading-snug" style={{ color: subTextColor }}>
            {displaySub}
          </p>

          <div className="my-1.5">{renderPhotoBlock('circle')}</div>

          <div className="space-y-0.5 max-w-full px-1">
            <h2
              className={`${headingFontClass} text-[19px] sm:text-[21px] leading-tight break-words`}
              style={{ color: textColor }}
            >
              {displayName}
            </h2>
            <p className="text-[10.5px] font-semibold" style={{ color: accent }}>
              {jabatanAtauKelas || '-'}
            </p>
            {identitasValue && (
              <p className="text-[9px] font-mono opacity-85" style={{ color: subTextColor }}>
                {identitasLabel}: {identitasValue}
              </p>
            )}
          </div>

          <div
            className="w-full mt-1.5 px-3 py-2 rounded-xl border"
            style={{
              backgroundColor: `${accent}16`,
              borderColor: `${accent}55`
            }}
          >
            <div
              className="text-[10px] font-black uppercase tracking-wider"
              style={{ color: accent }}
            >
              {predikat || 'TERBAIK & BERPRESTASI'}
            </div>
            <div
              className="text-[11px] font-semibold leading-snug mt-0.5"
              style={{ color: textColor }}
            >
              {judulPrestasi || 'Dedikasi dan Prestasi Terbaik Tahun Ini'}
            </div>
          </div>

          {displayQuote && (
            <p
              className="text-[9px] italic leading-relaxed max-w-[92%] mt-0.5"
              style={{ color: subTextColor }}
            >
              &ldquo;{displayQuote}&rdquo;
            </p>
          )}
        </div>
      )}

      {/* LAYOUT 2: SPLIT HERO */}
      {theme.layoutStyle === 'split_hero' && (
        <div className="relative z-10 flex-1 flex flex-col justify-center gap-3 py-3">
          <div className="grid grid-cols-[1fr_auto] items-center gap-3">
            <div className="text-left space-y-1 min-w-0">
              <div
                className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.18em]"
                style={{ color: accent }}
              >
                <Sparkles className="w-3 h-3" />
                <span>{displayHeadline}</span>
              </div>
              <p className="text-[9.5px] leading-snug" style={{ color: subTextColor }}>
                {displaySub}
              </p>
              <div
                className="inline-block mt-1 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wide"
                style={{ backgroundColor: badgeBg, color: badgeText }}
              >
                {predikat || 'TERBAIK'}
              </div>
            </div>
            <div className="shrink-0">
              {renderPhotoBlock('arch', aspect === 'square_1_1' ? 'w-22 h-26' : 'w-24 h-30')}
            </div>
          </div>

          <div
            className="text-left p-3.5 rounded-2xl border space-y-1"
            style={{
              backgroundColor: 'rgba(255,255,255,0.08)',
              borderColor: `${accent}44`
            }}
          >
            <h2
              className={`${headingFontClass} text-[19px] leading-tight break-words`}
              style={{ color: textColor }}
            >
              {displayName}
            </h2>
            <p className="text-[10.5px] font-bold" style={{ color: accent }}>
              {jabatanAtauKelas || '-'}
            </p>
            {identitasValue && (
              <p className="text-[9px] font-mono opacity-85" style={{ color: subTextColor }}>
                {identitasLabel}: {identitasValue}
              </p>
            )}
            <div
              className="pt-1.5 mt-1.5 border-t text-[11px] font-semibold leading-snug"
              style={{ borderColor: `${accent}33`, color: textColor }}
            >
              {judulPrestasi || 'Dedikasi dan Prestasi Terbaik Tahun Ini'}
            </div>
          </div>

          {displayQuote && (
            <p
              className="text-[9px] italic leading-relaxed border-l-2 pl-2.5 text-left"
              style={{ borderColor: accent, color: subTextColor }}
            >
              {displayQuote}
            </p>
          )}
        </div>
      )}

      {/* LAYOUT 3: EDITORIAL FRAME */}
      {theme.layoutStyle === 'editorial_frame' && (
        <div className="relative z-10 flex-1 flex flex-col justify-between py-3 gap-2">
          <div className="text-center space-y-1">
            <h3
              className={`${headingFontClass} text-[20px] sm:text-[22px] uppercase tracking-wider leading-none`}
              style={{ color: accent }}
            >
              {displayHeadline}
            </h3>
            <p className="text-[9.5px]" style={{ color: subTextColor }}>
              {displaySub}
            </p>
          </div>

          <div className="flex flex-col items-center text-center gap-2">
            {renderPhotoBlock('arch', aspect === 'square_1_1' ? 'w-24 h-26' : 'w-28 h-32')}
            <div className="space-y-0.5 max-w-full">
              <h2
                className={`${headingFontClass} text-[19px] leading-tight break-words`}
                style={{ color: textColor }}
              >
                {displayName}
              </h2>
              <p className="text-[10px] font-semibold" style={{ color: subTextColor }}>
                {jabatanAtauKelas || '-'}
                {identitasValue ? ` • ${identitasLabel}: ${identitasValue}` : ''}
              </p>
            </div>
          </div>

          <div className="text-center space-y-1">
            <div className="flex items-center justify-center gap-2">
              <span className="h-px flex-1" style={{ backgroundColor: `${accent}55` }} />
              <span
                className="text-[9.5px] font-black uppercase tracking-[0.14em]"
                style={{ color: accent }}
              >
                {predikat || 'TERBAIK & BERPRESTASI'}
              </span>
              <span className="h-px flex-1" style={{ backgroundColor: `${accent}55` }} />
            </div>
            <p className="text-[11px] font-bold leading-snug" style={{ color: textColor }}>
              {judulPrestasi || 'Dedikasi dan Prestasi Terbaik Tahun Ini'}
            </p>
            {displayQuote && (
              <p className="text-[9px] italic leading-relaxed" style={{ color: subTextColor }}>
                &ldquo;{displayQuote}&rdquo;
              </p>
            )}
          </div>
        </div>
      )}

      {/* LAYOUT 4: CARD BADGE */}
      {theme.layoutStyle === 'card_badge' && (
        <div className="relative z-10 flex-1 flex flex-col justify-center py-2.5 gap-2">
          <div className="text-center">
            <span
              className="inline-block px-3 py-1 rounded-full text-[9.5px] font-black uppercase tracking-[0.18em] shadow-sm"
              style={{ backgroundColor: badgeBg, color: badgeText }}
            >
              {displayHeadline}
            </span>
          </div>

          <div
            className="rounded-2xl p-3.5 text-center space-y-2 border shadow-lg"
            style={{
              backgroundColor: 'rgba(255,255,255,0.09)',
              borderColor: `${accent}66`
            }}
          >
            <div className="flex justify-center">{renderPhotoBlock('circle')}</div>

            <div className="space-y-0.5">
              <h2
                className={`${headingFontClass} text-[19px] leading-tight break-words`}
                style={{ color: textColor }}
              >
                {displayName}
              </h2>
              <p className="text-[10px] font-bold" style={{ color: accent }}>
                {jabatanAtauKelas || '-'}
              </p>
              {identitasValue && (
                <p className="text-[8.5px] font-mono opacity-85" style={{ color: subTextColor }}>
                  {identitasLabel}: {identitasValue}
                </p>
              )}
            </div>

            <div
              className="pt-2 border-t space-y-0.5"
              style={{ borderColor: `${accent}44` }}
            >
              <div
                className="text-[9.5px] font-black uppercase tracking-wider"
                style={{ color: accent }}
              >
                {predikat || 'TERBAIK & BERPRESTASI'}
              </div>
              <div className="text-[11px] font-semibold leading-snug" style={{ color: textColor }}>
                {judulPrestasi || 'Dedikasi dan Prestasi Terbaik Tahun Ini'}
              </div>
            </div>
          </div>

          {displayQuote && (
            <p
              className="text-center text-[9px] italic leading-relaxed px-2"
              style={{ color: subTextColor }}
            >
              &ldquo;{displayQuote}&rdquo;
            </p>
          )}
        </div>
      )}

      {renderFooter()}
    </div>
  );
};
