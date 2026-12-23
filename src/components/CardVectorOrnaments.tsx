import React, { useId } from 'react';
import { SiswaMutasiTingkat } from '../types';

export interface StudentCardTheme {
  tingkat: SiswaMutasiTingkat;
  label: string;
  colorName: string;
  accentHex: string;
  accentDarkHex: string;
  accentSoftHex: string;
  bgGradient: string;
  backBgGradient: string;
  borderColor: string;
  headerTextColor: string;
  subTextColor: string;
  bodyTextColor: string;
  mutedTextColor: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  photoRingColor: string;
  dividerColor: string;
  swatchClass: string;
  ornamentPrimary: string;
  ornamentSecondary: string;
  ornamentHighlight: string;
}

export const STUDENT_CARD_THEMES: Record<SiswaMutasiTingkat, StudentCardTheme> = {
  X: {
    tingkat: 'X',
    label: 'Kelas X',
    colorName: 'Hijau Soft',
    accentHex: '#10b981',
    accentDarkHex: '#065f46',
    accentSoftHex: '#d1fae5',
    bgGradient: 'linear-gradient(135deg, #f3fcf6 0%, #dcfce7 52%, #e6f9f0 100%)',
    backBgGradient: 'linear-gradient(155deg, #f0fdf4 0%, #d9f9e6 55%, #ecfdf5 100%)',
    borderColor: '#6ee7b7',
    headerTextColor: '#064e3b',
    subTextColor: '#047857',
    bodyTextColor: '#064e3b',
    mutedTextColor: '#166534',
    badgeBg: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
    badgeText: '#ffffff',
    badgeBorder: '#a7f3d0',
    photoRingColor: '#34d399',
    dividerColor: 'rgba(5, 150, 105, 0.22)',
    swatchClass: 'bg-emerald-300 border-emerald-500',
    ornamentPrimary: '#10b981',
    ornamentSecondary: '#34d399',
    ornamentHighlight: '#059669'
  },
  XI: {
    tingkat: 'XI',
    label: 'Kelas XI',
    colorName: 'Kuning Soft',
    accentHex: '#eab308',
    accentDarkHex: '#854d0e',
    accentSoftHex: '#fef08a',
    bgGradient: 'linear-gradient(135deg, #fefdf0 0%, #fef3c7 52%, #fef9c3 100%)',
    backBgGradient: 'linear-gradient(155deg, #fffdf2 0%, #fef08a 40%, #fefce8 100%)',
    borderColor: '#fcd34d',
    headerTextColor: '#713f12',
    subTextColor: '#a16207',
    bodyTextColor: '#713f12',
    mutedTextColor: '#854d0e',
    badgeBg: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
    badgeText: '#ffffff',
    badgeBorder: '#fde68a',
    photoRingColor: '#f59e0b',
    dividerColor: 'rgba(180, 83, 9, 0.22)',
    swatchClass: 'bg-amber-200 border-amber-500',
    ornamentPrimary: '#eab308',
    ornamentSecondary: '#fbbf24',
    ornamentHighlight: '#b45309'
  },
  XII: {
    tingkat: 'XII',
    label: 'Kelas XII',
    colorName: 'Merah Soft',
    accentHex: '#f43f5e',
    accentDarkHex: '#881337',
    accentSoftHex: '#fecdd3',
    bgGradient: 'linear-gradient(135deg, #fff5f6 0%, #ffe4e6 52%, #fce7f3 100%)',
    backBgGradient: 'linear-gradient(155deg, #fff1f2 0%, #fecdd3 48%, #fff5f5 100%)',
    borderColor: '#fda4af',
    headerTextColor: '#881337',
    subTextColor: '#be123c',
    bodyTextColor: '#881337',
    mutedTextColor: '#9f1239',
    badgeBg: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)',
    badgeText: '#ffffff',
    badgeBorder: '#fecdd3',
    photoRingColor: '#fb7185',
    dividerColor: 'rgba(190, 18, 60, 0.22)',
    swatchClass: 'bg-rose-200 border-rose-500',
    ornamentPrimary: '#f43f5e',
    ornamentSecondary: '#fb7185',
    ornamentHighlight: '#be123c'
  }
};

/**
 * Rich, crisp inline vector ornaments for Student ID cards (CR80 landscape 342x216 viewBox).
 * Distinct motif per grade:
 * - X (Hijau Soft): Botanical waves, curved leaf arcs, soft diamond sprouts.
 * - XI (Kuning Soft): Sunburst celestial rays, concentric golden halos, geometric compass arcs.
 * - XII (Merah Soft): Flowing silk ribbons, laurel/chevron achievement motif, guilloche curves.
 */
export const StudentCardVectorBackdrop: React.FC<{
  tingkat: SiswaMutasiTingkat;
  side?: 'front' | 'back';
}> = ({ tingkat, side = 'front' }) => {
  const uid = useId().replace(/:/g, '');
  const t = STUDENT_CARD_THEMES[tingkat];

  if (tingkat === 'X') {
    return (
      <svg
        viewBox="0 0 342 216"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`wx-top-${uid}`} x1="0" y1="0" x2="1" y2="0.6">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#10b981" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id={`wx-bot-${uid}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#047857" stopOpacity="0.20" />
            <stop offset="65%" stopColor="#34d399" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Soft organic top ribbon wave */}
        <path
          d={
            side === 'front'
              ? 'M0,0 L342,0 L342,58 C272,38 214,76 132,54 C76,39 36,62 0,48 Z'
              : 'M0,0 L342,0 L342,40 C268,60 198,26 112,48 C62,60 28,38 0,46 Z'
          }
          fill={`url(#wx-top-${uid})`}
        />
        <path
          d={
            side === 'front'
              ? 'M0,48 C40,64 80,40 138,56 C214,77 274,38 342,58'
              : 'M0,46 C34,36 66,62 118,47 C198,25 268,58 342,40'
          }
          fill="none"
          stroke={t.ornamentHighlight}
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />

        {/* Flowing bottom hill wave */}
        <path
          d="M0,188 C68,168 134,202 214,180 C268,166 306,184 342,168 L342,216 L0,216 Z"
          fill={`url(#wx-bot-${uid})`}
        />
        <path
          d="M0,196 C78,176 154,208 232,186 C276,174 312,190 342,178"
          fill="none"
          stroke={t.ornamentPrimary}
          strokeOpacity="0.26"
          strokeWidth="0.9"
          strokeDasharray="4 3"
        />

        {/* Botanical leaf cluster ornament on bottom right */}
        <g opacity="0.22" transform={side === 'front' ? 'translate(262, 108)' : 'translate(256, 98)'}>
          <path d="M40,78 C40,34 62,12 78,4 C74,32 60,64 40,78 Z" fill="#059669" />
          <path d="M40,78 C22,52 10,36 2,16 C22,22 36,44 40,78 Z" fill="#10b981" />
          <path d="M40,78 C54,58 68,48 80,44 C70,62 56,74 40,78 Z" fill="#047857" />
          <path d="M40,78 Q56,42 74,10" fill="none" stroke="#ecfdf5" strokeWidth="1" />
          <path d="M40,78 Q22,46 6,20" fill="none" stroke="#ecfdf5" strokeWidth="0.9" />
        </g>

        {/* Subtle geometric leaf rings */}
        <circle cx="305" cy="30" r="38" fill="none" stroke="#059669" strokeOpacity="0.14" strokeWidth="0.9" />
        <circle cx="305" cy="30" r="50" fill="none" stroke="#10b981" strokeOpacity="0.1" strokeWidth="0.8" />
        <circle cx="28" cy="186" r="28" fill="none" stroke="#059669" strokeOpacity="0.12" strokeWidth="0.9" />

        {/* Delicate floating diamond accents */}
        <polygon points="242,72 246,77 242,82 238,77" fill="#059669" fillOpacity="0.18" />
        <polygon points="256,88 259,92 256,96 253,92" fill="#10b981" fillOpacity="0.22" />
        <polygon points="22,96 25,100 22,104 19,100" fill="#059669" fillOpacity="0.14" />

        {/* Inner hairline corner brackets */}
        <path d="M8,22 L8,8 L22,8" fill="none" stroke="#047857" strokeOpacity="0.32" strokeWidth="1.2" />
        <path d="M320,8 L334,8 L334,22" fill="none" stroke="#047857" strokeOpacity="0.32" strokeWidth="1.2" />
        <path d="M8,194 L8,208 L22,208" fill="none" stroke="#047857" strokeOpacity="0.32" strokeWidth="1.2" />
        <path d="M320,208 L334,208 L334,194" fill="none" stroke="#047857" strokeOpacity="0.32" strokeWidth="1.2" />
      </svg>
    );
  }

  if (tingkat === 'XI') {
    return (
      <svg
        viewBox="0 0 342 216"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`wx-xi-top-${uid}`} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#eab308" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id={`wx-xi-bot-${uid}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" stopOpacity="0.18" />
            <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Celestial sunburst rays from top-right */}
        <g opacity="0.16" stroke="#b45309" strokeWidth="0.9" fill="none">
          <circle cx="312" cy="36" r="24" />
          <circle cx="312" cy="36" r="40" strokeDasharray="3 3" />
          <circle cx="312" cy="36" r="58" />
          <circle cx="312" cy="36" r="78" strokeOpacity="0.55" />
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = (i * Math.PI) / 6;
            const x1 = 312 + Math.cos(angle) * 26;
            const y1 = 36 + Math.sin(angle) * 26;
            const x2 = 312 + Math.cos(angle) * 74;
            const y2 = 36 + Math.sin(angle) * 74;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeOpacity={i % 2 === 0 ? 0.65 : 0.35} />;
          })}
        </g>

        {/* Warm architectural top swoop */}
        <path
          d={
            side === 'front'
              ? 'M0,0 L342,0 L342,46 C268,68 184,32 94,54 C46,66 18,54 0,48 Z'
              : 'M0,0 L342,0 L342,44 C248,26 168,62 82,42 C38,32 16,44 0,40 Z'
          }
          fill={`url(#wx-xi-top-${uid})`}
        />
        <path
          d={
            side === 'front'
              ? 'M0,48 C22,56 48,66 94,54 C184,32 268,68 342,46'
              : 'M0,40 C16,44 38,32 82,42 C168,62 248,26 342,44'
          }
          fill="none"
          stroke="#b45309"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />

        {/* Golden geometric bottom fold */}
        <path
          d="M0,180 C82,196 164,164 252,186 C292,196 320,182 342,172 L342,216 L0,216 Z"
          fill={`url(#wx-xi-bot-${uid})`}
        />
        <path
          d="M0,192 C74,206 156,174 246,194 C288,203 318,190 342,182"
          fill="none"
          stroke="#d97706"
          strokeOpacity="0.28"
          strokeWidth="0.9"
        />

        {/* Subtle geometric hex/diamond lattice bottom-right */}
        <g opacity="0.20" stroke="#b45309" strokeWidth="0.9" fill="none" transform="translate(274,124)">
          <polygon points="24,0 44,12 44,34 24,46 4,34 4,12" />
          <polygon points="24,8 37,16 37,30 24,38 11,30 11,16" stroke="#d97706" />
          <circle cx="24" cy="23" r="4" fill="#d97706" fillOpacity="0.35" stroke="none" />
          <polygon points="52,22 66,30 66,46 52,54 38,46 38,30" />
        </g>

        {/* Starlight four-point sparkles */}
        <path d="M236,74 Q236,80 242,80 Q236,80 236,86 Q236,80 230,80 Q236,80 236,74 Z" fill="#b45309" fillOpacity="0.28" />
        <path d="M254,104 Q254,108 258,108 Q254,108 254,112 Q254,108 250,108 Q254,108 254,104 Z" fill="#d97706" fillOpacity="0.25" />
        <path d="M26,112 Q26,116 30,116 Q26,116 26,120 Q26,116 22,116 Q26,116 26,112 Z" fill="#b45309" fillOpacity="0.22" />

        {/* Inner hairline corner brackets */}
        <path d="M8,22 L8,8 L22,8" fill="none" stroke="#a16207" strokeOpacity="0.35" strokeWidth="1.2" />
        <path d="M320,8 L334,8 L334,22" fill="none" stroke="#a16207" strokeOpacity="0.35" strokeWidth="1.2" />
        <path d="M8,194 L8,208 L22,208" fill="none" stroke="#a16207" strokeOpacity="0.35" strokeWidth="1.2" />
        <path d="M320,208 L334,208 L334,194" fill="none" stroke="#a16207" strokeOpacity="0.35" strokeWidth="1.2" />
      </svg>
    );
  }

  // Kelas XII — Merah Soft (flowing silk ribbons + chevron/laurel achievement vector)
  return (
    <svg
      viewBox="0 0 342 216"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`wx-xii-top-${uid}`} x1="0" y1="0" x2="1" y2="0.7">
          <stop offset="0%" stopColor="#e11d48" stopOpacity="0.24" />
          <stop offset="50%" stopColor="#fb7185" stopOpacity="0.11" />
          <stop offset="100%" stopColor="#be123c" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={`wx-xii-bot-${uid}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#9f1239" stopOpacity="0.20" />
          <stop offset="60%" stopColor="#fb7185" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#fda4af" stopOpacity="0.24" />
        </linearGradient>
      </defs>

      {/* Flowing silk header ribbon */}
      <path
        d={
          side === 'front'
            ? 'M0,0 L342,0 L342,54 C284,32 222,74 150,50 C88,30 42,60 0,46 Z'
            : 'M0,0 L342,0 L342,46 C272,62 192,26 118,46 C64,60 28,36 0,44 Z'
        }
        fill={`url(#wx-xii-top-${uid})`}
      />
      <path
        d={
          side === 'front'
            ? 'M0,46 C44,62 88,30 150,50 C222,74 284,32 342,54'
            : 'M0,44 C28,36 64,60 118,46 C192,26 272,62 342,46'
        }
        fill="none"
        stroke="#be123c"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />

      {/* Double guilloche wave curves sweeping diagonally across right side */}
      <g fill="none" stroke="#e11d48" strokeOpacity="0.14" strokeWidth="0.9">
        <path d="M180,216 C214,148 258,108 342,88" />
        <path d="M196,216 C228,154 270,118 342,100" />
        <path d="M212,216 C242,162 282,128 342,112" />
        <path d="M228,216 C256,170 294,138 342,124" />
      </g>

      {/* Bottom velvet rose wave */}
      <path
        d="M0,186 C76,162 152,202 232,178 C280,164 314,182 342,164 L342,216 L0,216 Z"
        fill={`url(#wx-xii-bot-${uid})`}
      />

      {/* Graduation chevron / laurel flourish bottom-right */}
      <g opacity="0.22" stroke="#9f1239" fill="none" transform="translate(270,122)">
        <path d="M8,46 L30,28 L52,46" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M14,56 L30,42 L46,56" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="30" cy="18" r="10" strokeWidth="1.1" />
        <path d="M25,18 L30,13 L35,18 L30,23 Z" fill="#be123c" fillOpacity="0.45" stroke="none" />
      </g>

      {/* Soft geometric diamond accents */}
      <polygon points="246,74 250,79 246,84 242,79" fill="#be123c" fillOpacity="0.18" />
      <polygon points="262,92 265,96 262,100 259,96" fill="#e11d48" fillOpacity="0.20" />
      <circle cx="30" cy="182" r="24" fill="none" stroke="#be123c" strokeOpacity="0.12" strokeWidth="0.9" />

      {/* Inner hairline corner brackets */}
      <path d="M8,22 L8,8 L22,8" fill="none" stroke="#9f1239" strokeOpacity="0.34" strokeWidth="1.2" />
      <path d="M320,8 L334,8 L334,22" fill="none" stroke="#9f1239" strokeOpacity="0.34" strokeWidth="1.2" />
      <path d="M8,194 L8,208 L22,208" fill="none" stroke="#9f1239" strokeOpacity="0.34" strokeWidth="1.2" />
      <path d="M320,208 L334,208 L334,194" fill="none" stroke="#9f1239" strokeOpacity="0.34" strokeWidth="1.2" />
    </svg>
  );
};

/**
 * Futuristic holographic geometric mesh backdrop for Guru (Cyber Indigo/Cyan)
 * and Tendik (Obsidian Emerald/Teal) ID Cards.
 */
export const GtkFuturisticVectorBackdrop: React.FC<{
  variant: 'guru' | 'tendik';
}> = ({ variant }) => {
  const uid = useId().replace(/:/g, '');
  const isGuru = variant === 'guru';

  const primary = isGuru ? '#38bdf8' : '#2dd4bf';
  const secondary = isGuru ? '#818cf8' : '#34d399';
  const glowA = isGuru ? 'rgba(56,189,248,0.28)' : 'rgba(45,212,191,0.26)';
  const glowB = isGuru ? 'rgba(129,140,248,0.24)' : 'rgba(52,211,153,0.22)';

  return (
    <svg
      viewBox="0 0 380 236"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`fg-a-${uid}`} cx="88%" cy="14%" r="55%">
          <stop offset="0%" stopColor={glowA} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <radialGradient id={`fg-b-${uid}`} cx="12%" cy="92%" r="50%">
          <stop offset="0%" stopColor={glowB} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <linearGradient id={`fg-beam-${uid}`} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor={primary} stopOpacity="0" />
          <stop offset="50%" stopColor={primary} stopOpacity="0.48" />
          <stop offset="100%" stopColor={secondary} stopOpacity="0" />
        </linearGradient>
        <pattern
          id={`fg-grid-${uid}`}
          width="24"
          height="24"
          patternUnits="userSpaceOnUse"
        >
          {isGuru ? (
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke={primary}
              strokeOpacity="0.10"
              strokeWidth="0.6"
            />
          ) : (
            <>
              <circle cx="12" cy="12" r="0.9" fill={primary} fillOpacity="0.22" />
              <path
                d="M0,12 L24,12 M12,0 L12,24"
                stroke={secondary}
                strokeOpacity="0.06"
                strokeWidth="0.5"
              />
            </>
          )}
        </pattern>
      </defs>

      {/* Ambient futuristic glows */}
      <rect width="380" height="236" fill={`url(#fg-a-${uid})`} />
      <rect width="380" height="236" fill={`url(#fg-b-${uid})`} />
      <rect width="380" height="236" fill={`url(#fg-grid-${uid})`} />

      {/* Diagonal holographic sheen ribbon */}
      <polygon
        points="210,0 264,0 132,236 78,236"
        fill={`url(#fg-beam-${uid})`}
        opacity="0.18"
      />

      {/* Precision vector circuit traces */}
      <g fill="none" stroke={primary} strokeOpacity="0.28" strokeWidth="1">
        <path d="M238,0 L238,24 L268,54 L344,54" />
        <path d="M276,0 L276,18 L298,40 L380,40" stroke={secondary} strokeOpacity="0.26" />
        <path d="M0,192 L62,192 L84,214 L196,214" stroke={secondary} strokeOpacity="0.26" />
        <path d="M300,236 L300,204 L326,178 L380,178" />
      </g>
      <circle cx="344" cy="54" r="2.5" fill={primary} fillOpacity="0.7" />
      <circle cx="298" cy="40" r="2" fill={secondary} fillOpacity="0.65" />
      <circle cx="84" cy="214" r="2" fill={secondary} fillOpacity="0.65" />
      <circle cx="326" cy="178" r="2.5" fill={primary} fillOpacity="0.7" />

      {/* Floating hexagonal prism cluster top-right */}
      <g
        transform="translate(296, 62)"
        fill="none"
        stroke={primary}
        strokeOpacity="0.22"
        strokeWidth="0.9"
      >
        <polygon points="34,0 60,15 60,45 34,60 8,45 8,15" />
        <polygon points="34,10 51,20 51,40 34,50 17,40 17,20" stroke={secondary} />
        <polygon points="62,38 78,47 78,66 62,75 46,66 46,47" strokeOpacity="0.16" />
      </g>

      {/* Luminous bottom horizon line */}
      <line x1="0" y1="234" x2="380" y2="234" stroke={`url(#fg-beam-${uid})`} strokeWidth="2.5" />

      {/* Corner tech brackets */}
      <path d="M10,24 L10,10 L24,10" fill="none" stroke={primary} strokeOpacity="0.55" strokeWidth="1.4" />
      <path d="M356,10 L370,10 L370,24" fill="none" stroke={secondary} strokeOpacity="0.55" strokeWidth="1.4" />
      <path d="M10,212 L10,226 L24,226" fill="none" stroke={secondary} strokeOpacity="0.55" strokeWidth="1.4" />
      <path d="M356,226 L370,226 L370,212" fill="none" stroke={primary} strokeOpacity="0.55" strokeWidth="1.4" />
    </svg>
  );
};

/**
 * Exclusive Royal Obsidian & 24K Champagne Gold Guilloche Vector Backdrop
 * reserved exclusively for Kepala Sekolah (Principal) ID Card.
 */
export const KepalaSekolahExclusiveBackdrop: React.FC = () => {
  const uid = useId().replace(/:/g, '');

  return (
    <svg
      viewBox="0 0 400 250"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`ks-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="32%" stopColor="#d4af37" />
          <stop offset="68%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#fef08a" />
        </linearGradient>
        <radialGradient id={`ks-glow-${uid}`} cx="80%" cy="22%" r="60%">
          <stop offset="0%" stopColor="rgba(212,175,55,0.22)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
        <linearGradient id={`ks-sheen-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#d4af37" stopOpacity="0" />
          <stop offset="50%" stopColor="#fef08a" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#d4af37" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft champagne ambient spotlight */}
      <rect width="400" height="250" fill={`url(#ks-glow-${uid})`} />

      {/* Subtle diagonal velvet gold sheen */}
      <polygon points="180,0 260,0 110,250 30,250" fill={`url(#ks-sheen-${uid})`} />

      {/* Ornate guilloche rosette crest arcs on right side */}
      <g opacity="0.18" fill="none" stroke={`url(#ks-gold-${uid})`} strokeWidth="0.7" transform="translate(324, 128)">
        {Array.from({ length: 18 }).map((_, i) => (
          <ellipse
            key={i}
            cx="0"
            cy="0"
            rx="68"
            ry="22"
            transform={`rotate(${i * 10})`}
          />
        ))}
        <circle cx="0" cy="0" r="76" strokeWidth="1" strokeOpacity="0.6" />
        <circle cx="0" cy="0" r="84" strokeDasharray="3 3" strokeOpacity="0.5" />
      </g>

      {/* Double royal filigree border */}
      <rect
        x="7"
        y="7"
        width="386"
        height="236"
        rx="8"
        fill="none"
        stroke={`url(#ks-gold-${uid})`}
        strokeWidth="1.2"
        strokeOpacity="0.72"
      />
      <rect
        x="12"
        y="12"
        width="376"
        height="226"
        rx="5"
        fill="none"
        stroke={`url(#ks-gold-${uid})`}
        strokeWidth="0.6"
        strokeOpacity="0.45"
      />

      {/* Ornamental gold corner filigree flourishes */}
      <g stroke={`url(#ks-gold-${uid})`} fill="none" strokeWidth="1.4" opacity="0.9">
        <path d="M12,30 L12,12 L30,12" />
        <path d="M18,12 L12,18" strokeWidth="0.8" />
        <circle cx="15" cy="15" r="1.4" fill="#fde68a" stroke="none" />

        <path d="M370,12 L388,12 L388,30" />
        <path d="M382,12 L388,18" strokeWidth="0.8" />
        <circle cx="385" cy="15" r="1.4" fill="#fde68a" stroke="none" />

        <path d="M12,220 L12,238 L30,238" />
        <path d="M12,232 L18,238" strokeWidth="0.8" />
        <circle cx="15" cy="235" r="1.4" fill="#fde68a" stroke="none" />

        <path d="M370,238 L388,238 L388,220" />
        <path d="M388,232 L382,238" strokeWidth="0.8" />
        <circle cx="385" cy="235" r="1.4" fill="#fde68a" stroke="none" />
      </g>

      {/* Bottom gold ribbon bar */}
      <rect x="12" y="230" width="376" height="8" fill={`url(#ks-gold-${uid})`} fillOpacity="0.16" />
      <line x1="20" y1="229" x2="380" y2="229" stroke={`url(#ks-gold-${uid})`} strokeWidth="0.7" strokeOpacity="0.55" />
    </svg>
  );
};

/**
 * Miniature metallic smart chip SVG for futuristic GTK & executive Principal cards.
 */
export const SmartCardChipSvg: React.FC<{
  tone?: 'cyan' | 'emerald' | 'gold';
  className?: string;
}> = ({ tone = 'cyan', className = 'w-7 h-5' }) => {
  const palette =
    tone === 'gold'
      ? { bg1: '#fef08a', bg2: '#b45309', line: '#713f12' }
      : tone === 'emerald'
      ? { bg1: '#a7f3d0', bg2: '#0f766e', line: '#064e3b' }
      : { bg1: '#bae6fd', bg2: '#0284c7', line: '#0c4a6e' };

  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 36 26" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`chip-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.bg1} />
          <stop offset="100%" stopColor={palette.bg2} />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="24" rx="4" fill={`url(#chip-${uid})`} stroke={palette.line} strokeOpacity="0.45" strokeWidth="1" />
      <path
        d="M1,9 L11,9 M1,17 L11,17 M25,9 L35,9 M25,17 L35,17 M11,1 L11,25 M25,1 L25,25 M11,13 L25,13"
        stroke={palette.line}
        strokeOpacity="0.45"
        strokeWidth="0.9"
        fill="none"
      />
      <rect x="14" y="8" width="8" height="10" rx="1.5" fill="none" stroke={palette.line} strokeOpacity="0.4" strokeWidth="0.9" />
    </svg>
  );
};
