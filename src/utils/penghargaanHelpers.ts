import * as XLSX from 'xlsx';

export type AwardRecipientType = 'guru' | 'tendik' | 'siswa';

export type FlyerAspect = 'portrait_4_5' | 'story_9_16' | 'square_1_1';

export type FlyerPattern =
  | 'laurel_gold'
  | 'geometric_burst'
  | 'batik_modern'
  | 'aurora_mesh'
  | 'ribbon_classic'
  | 'minimal_arch';

export type FlyerLayout =
  | 'centered_gala'
  | 'split_hero'
  | 'editorial_frame'
  | 'card_badge';

export type FlyerFontStyle =
  | 'serif_royal'
  | 'modern_sans'
  | 'editorial_bold';

export interface FlyerThemeConfig {
  id: string;
  name: string;
  moodTag: string;
  isAiGenerated?: boolean;
  bgStartHex: string;
  bgEndHex: string;
  accentHex: string;
  textHex: string;
  subTextHex: string;
  badgeBgHex: string;
  badgeTextHex: string;
  pattern: FlyerPattern;
  layoutStyle: FlyerLayout;
  fontStyle: FlyerFontStyle;
  headline?: string;
  subheadline?: string;
  quote?: string;
  captionSosmed?: string;
}

export type PiagamThemeId = 'emas_klasik' | 'safir_eksklusif' | 'zamrud_prestasi' | 'marun_kehormatan';

export interface PiagamThemeConfig {
  id: PiagamThemeId;
  name: string;
  subtitle: string;
  bgHex: string;
  paperTintHex: string;
  borderPrimaryHex: string;
  borderAccentHex: string;
  titleHex: string;
  nameHex: string;
  sealHex: string;
  sealAccentHex: string;
}

export interface AwardRecord {
  id: string;
  createdAt: string;
  recipientType: AwardRecipientType;
  recipientId?: string;
  nama: string;
  identitasLabel: string; // NIP / NUPTK / NISN
  identitasValue: string;
  jabatanAtauKelas: string;
  fotoUrl?: string;
  predikat: string;
  judulPrestasi: string;
  bidang: string;
  tingkat: string;
  tanggalIso: string; // YYYY-MM-DD
  kota: string;
  nomorPiagam: string;
  redaksiDasar: string;
  flyerHeadline: string;
  flyerSubheadline: string;
  flyerQuote: string;
  captionSosmed: string;
  flyerThemeId: string;
  flyerAspect: FlyerAspect;
  piagamThemeId: PiagamThemeId;
  showQrPiagam: boolean;
  showTtdStempel: boolean;
  showPemprovLogo: boolean;
  namaKepsekOverride?: string;
  nipKepsekOverride?: string;
}

export const PENGHARGAAN_RECORDS_KEY = 'sip_tu_penghargaan_records_v1';
export const PENGHARGAAN_AI_THEMES_KEY = 'sip_tu_penghargaan_ai_themes_v1';

export const DEFAULT_FLYER_THEMES: FlyerThemeConfig[] = [
  {
    id: 'royal-navy-gold',
    name: 'Royal Navy & Gold Gala',
    moodTag: 'Elegan Resmi',
    bgStartHex: '#0B1933',
    bgEndHex: '#182F59',
    accentHex: '#F5C451',
    textHex: '#FFFFFF',
    subTextHex: '#CBD5E1',
    badgeBgHex: '#F5C451',
    badgeTextHex: '#0B1933',
    pattern: 'laurel_gold',
    layoutStyle: 'centered_gala',
    fontStyle: 'serif_royal',
    headline: 'SELAMAT & APRESIASI',
    subheadline: 'Penghargaan Insan Berprestasi SMA Negeri 9 Surabaya',
    quote: 'Dedikasi tulus dan semangat berprestasi adalah cahaya inspirasi bagi seluruh warga sekolah.'
  },
  {
    id: 'zamrud-akademik',
    name: 'Zamrud Akademik Modern',
    moodTag: 'Segar & Modern',
    bgStartHex: '#064E3B',
    bgEndHex: '#0F766E',
    accentHex: '#FDE68A',
    textHex: '#FFFFFF',
    subTextHex: '#CCFBF1',
    badgeBgHex: '#FDE68A',
    badgeTextHex: '#064E3B',
    pattern: 'geometric_burst',
    layoutStyle: 'split_hero',
    fontStyle: 'modern_sans',
    headline: 'BANGGA & MENGINSPIRASI',
    subheadline: 'Capaian Terbaik Civitas Akademika SMANIX',
    quote: 'Terus bertumbuh, berkarya nyata, dan mengukir prestasi membanggakan untuk masa depan.'
  },
  {
    id: 'indigo-editorial',
    name: 'Indigo Prestige Editorial',
    moodTag: 'Kreatif Tajam',
    bgStartHex: '#1E1B4B',
    bgEndHex: '#4338CA',
    accentHex: '#38BDF8',
    textHex: '#FFFFFF',
    subTextHex: '#E0E7FF',
    badgeBgHex: '#38BDF8',
    badgeTextHex: '#0F172A',
    pattern: 'aurora_mesh',
    layoutStyle: 'editorial_frame',
    fontStyle: 'editorial_bold',
    headline: 'PRESTASI GEMILANG',
    subheadline: 'Karya & Teladan Terbaik SMA Negeri 9 Surabaya',
    quote: 'Langkah kecil yang konsisten akan selalu melahirkan pencapaian luar biasa.'
  },
  {
    id: 'batik-nusantara',
    name: 'Batik Nusantara Emas',
    moodTag: 'Budaya Jawa Timur',
    bgStartHex: '#3B1D0E',
    bgEndHex: '#6B3417',
    accentHex: '#FBBF24',
    textHex: '#FEF9EE',
    subTextHex: '#FDE68A',
    badgeBgHex: '#FBBF24',
    badgeTextHex: '#3B1D0E',
    pattern: 'batik_modern',
    layoutStyle: 'centered_gala',
    fontStyle: 'serif_royal',
    headline: 'SANJUNGAN & PENGHARGAAN',
    subheadline: 'Jer Basuki Mawa Beya • SMAN 9 Surabaya',
    quote: 'Setiap prestasi mulia lahir dari kerja keras, budi pekerti, dan pengabdian tanpa batas.'
  },
  {
    id: 'marun-kehormatan',
    name: 'Merah Marun Kehormatan',
    moodTag: 'Prestisius',
    bgStartHex: '#450A0A',
    bgEndHex: '#881337',
    accentHex: '#FCD34D',
    textHex: '#FFFFFF',
    subTextHex: '#FFE4E6',
    badgeBgHex: '#FCD34D',
    badgeTextHex: '#450A0A',
    pattern: 'ribbon_classic',
    layoutStyle: 'card_badge',
    fontStyle: 'serif_royal',
    headline: 'PENGHARGAAN TERBAIK',
    subheadline: 'Wujud Kebanggaan Keluarga Besar SMAN 9 Surabaya',
    quote: 'Integritas dan keunggulan adalah warisan terbaik bagi generasi penerus bangsa.'
  },
  {
    id: 'gading-minimalis',
    name: 'Gading Minimalis Bersih',
    moodTag: 'Ringan & Bersih',
    bgStartHex: '#FFFDF8',
    bgEndHex: '#F3ECE0',
    accentHex: '#B45309',
    textHex: '#1E293B',
    subTextHex: '#475569',
    badgeBgHex: '#1E3A8A',
    badgeTextHex: '#FFFFFF',
    pattern: 'minimal_arch',
    layoutStyle: 'editorial_frame',
    fontStyle: 'editorial_bold',
    headline: 'APRESIASI PRESTASI',
    subheadline: 'SMA Negeri 9 Surabaya • Unggul & Berkarakter',
    quote: 'Kualitas sejati terpancar dari ketekunan dalam berkarya dan rendah hati dalam berprestasi.'
  },
  {
    id: 'biru-inspiratif',
    name: 'Biru Langit Inspiratif',
    moodTag: 'Cerah Ramah',
    bgStartHex: '#0C4A6E',
    bgEndHex: '#0284C7',
    accentHex: '#FACC15',
    textHex: '#FFFFFF',
    subTextHex: '#E0F2FE',
    badgeBgHex: '#FACC15',
    badgeTextHex: '#0C4A6E',
    pattern: 'aurora_mesh',
    layoutStyle: 'card_badge',
    fontStyle: 'modern_sans',
    headline: 'BINTANG SMANIX',
    subheadline: 'Meneladani Semangat Juara & Inovasi',
    quote: 'Berani bermimpi besar dan mewujudkannya dengan tekad yang tak pernah padam.'
  },
  {
    id: 'obsidian-champion',
    name: 'Obsidian Champion Gold',
    moodTag: 'Dramatis Eksklusif',
    bgStartHex: '#09090B',
    bgEndHex: '#27272A',
    accentHex: '#EAB308',
    textHex: '#FAFAFA',
    subTextHex: '#D4D4D8',
    badgeBgHex: '#EAB308',
    badgeTextHex: '#09090B',
    pattern: 'geometric_burst',
    layoutStyle: 'centered_gala',
    fontStyle: 'editorial_bold',
    headline: 'THE BEST ACHIEVER',
    subheadline: 'Apresiasi Pencapaian Terbaik SMAN 9 Surabaya',
    quote: 'Keunggulan bukan kebetulan, melainkan hasil dari ketekunan dan passion yang konsisten.'
  }
];

export const PIAGAM_THEMES: PiagamThemeConfig[] = [
  {
    id: 'emas_klasik',
    name: 'Emas Klasik',
    subtitle: 'Bingkai guiloche emas & biru tua',
    bgHex: '#FFFDF7',
    paperTintHex: '#FEF9EC',
    borderPrimaryHex: '#1E3A8A',
    borderAccentHex: '#B45309',
    titleHex: '#1E3A8A',
    nameHex: '#0F172A',
    sealHex: '#B45309',
    sealAccentHex: '#FDE68A'
  },
  {
    id: 'safir_eksklusif',
    name: 'Safir Eksklusif',
    subtitle: 'Nuansa biru royal & perak halus',
    bgHex: '#F8FBFF',
    paperTintHex: '#EFF6FF',
    borderPrimaryHex: '#0F2952',
    borderAccentHex: '#0284C7',
    titleHex: '#0F2952',
    nameHex: '#0F172A',
    sealHex: '#1D4ED8',
    sealAccentHex: '#BAE6FD'
  },
  {
    id: 'zamrud_prestasi',
    name: 'Zamrud Prestasi',
    subtitle: 'Hijau zamrud & ornamen keemasan',
    bgHex: '#F8FCF9',
    paperTintHex: '#ECFDF5',
    borderPrimaryHex: '#065F46',
    borderAccentHex: '#D97706',
    titleHex: '#065F46',
    nameHex: '#064E3B',
    sealHex: '#047857',
    sealAccentHex: '#FDE68A'
  },
  {
    id: 'marun_kehormatan',
    name: 'Marun Kehormatan',
    subtitle: 'Merah marun anggun & tinta emas',
    bgHex: '#FFFBFB',
    paperTintHex: '#FFF1F2',
    borderPrimaryHex: '#7F1D1D',
    borderAccentHex: '#B45309',
    titleHex: '#7F1D1D',
    nameHex: '#1C1917',
    sealHex: '#991B1B',
    sealAccentHex: '#FCD34D'
  }
];

export const PREDIKAT_PRESETS: Record<AwardRecipientType, string[]> = {
  guru: [
    'Guru Berprestasi Terbaik',
    'Guru Teladan & Inspiratif',
    'Pendidik Inovatif Pembelajaran',
    'Pembimbing Lomba Terbaik',
    'Guru Disiplin & Berdedikasi'
  ],
  tendik: [
    'Tenaga Kependidikan Terbaik',
    'Tendik Berprestasi & Inovatif',
    'Pelayanan Prima Tata Usaha',
    'Pegawai Teladan & Berdedikasi',
    'Pengelola Administrasi Terbaik'
  ],
  siswa: [
    'Siswa Berprestasi Terbaik',
    'Juara 1 / Medali Emas',
    'Bintang Akademik Terbaik',
    'Siswa Teladan & Berkarakter',
    'Duta Prestasi SMANIX'
  ]
};

export const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

export function formatTanggalIndo(isoDate?: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!year || monthIdx < 0 || monthIdx > 11 || !day) return isoDate;
  return `${day} ${BULAN_INDO[monthIdx]} ${year}`;
}

export function generateNomorPiagam(seq: number, type: AwardRecipientType, dateIso?: string): string {
  const year = (dateIso || new Date().toISOString().slice(0, 10)).slice(0, 4) || '2026';
  const kodeKat = type === 'guru' ? 'GR' : type === 'tendik' ? 'TK' : 'SW';
  const padded = String(Math.max(1, seq)).padStart(3, '0');
  return `421.3/${padded}/PGM-${kodeKat}/101.6.1.9/${year}`;
}

export function loadAwardRecords(): AwardRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENGHARGAAN_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAwardRecords(records: AwardRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENGHARGAAN_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

export function loadSavedAiFlyerThemes(): FlyerThemeConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENGHARGAAN_AI_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAiFlyerThemes(themes: FlyerThemeConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENGHARGAAN_AI_THEMES_KEY, JSON.stringify(themes.slice(0, 16)));
  } catch {
    // ignore quota errors
  }
}

export function getInitials(nama?: string): string {
  const parts = (nama || '')
    .trim()
    .replace(/^(Drs?|Dra|H|Hj|Ir|Prof)\.?\s+/gi, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'S9';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function exportPenghargaanExcel(records: AwardRecord[]): void {
  const rows = records.map((r, idx) => ({
    No: idx + 1,
    'Nomor Piagam': r.nomorPiagam,
    Kategori:
      r.recipientType === 'guru'
        ? 'Guru'
        : r.recipientType === 'tendik'
          ? 'Tendik'
          : 'Siswa',
    'Nama Penerima': r.nama,
    Identitas: `${r.identitasLabel}: ${r.identitasValue || '-'}`,
    'Jabatan / Kelas': r.jabatanAtauKelas,
    Predikat: r.predikat,
    'Judul Prestasi / Apresiasi': r.judulPrestasi,
    Bidang: r.bidang,
    Tingkat: r.tingkat,
    Tanggal: formatTanggalIndo(r.tanggalIso),
    Kota: r.kota
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 10 },
    { wch: 30 },
    { wch: 26 },
    { wch: 24 },
    { wch: 28 },
    { wch: 36 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Arsip Penghargaan');
  XLSX.writeFile(wb, `Arsip_Penghargaan_SMAN9_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
