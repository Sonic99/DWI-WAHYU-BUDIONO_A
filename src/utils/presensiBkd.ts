import * as XLSX from 'xlsx';
import {
  DailyPresensiRecord,
  EmployeeMonthlyPresensiSummary,
  Guru,
  PresensiBuktiIzinItem,
  PresensiConfig,
  PresensiEmployeeItem,
  PresensiHolidayItem,
  PresensiStatusType,
  SchoolProfile,
  Tendik
} from '../types';

export const NAMA_BULAN_ID = [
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

export const NAMA_HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const STATUS_PRESENSI_META: Record<
  PresensiStatusType,
  {
    code: string;
    label: string;
    shortDesc: string;
    cellBg: string;
    cellText: string;
    badgeBg: string;
    badgeBorder: string;
  }
> = {
  HADIR: {
    code: 'V',
    label: 'Hadir Tepat Waktu',
    shortDesc: 'Masuk & pulang sesuai ketentuan BKD',
    cellBg: 'bg-emerald-50/75',
    cellText: 'text-emerald-900',
    badgeBg: 'bg-emerald-600 text-white',
    badgeBorder: 'border-emerald-300'
  },
  TERLAMBAT: {
    code: 'T',
    label: 'Terlambat Masuk',
    shortDesc: 'Hadir melewati batas jam masuk kerja',
    cellBg: 'bg-amber-50/85',
    cellText: 'text-amber-900',
    badgeBg: 'bg-amber-500 text-white',
    badgeBorder: 'border-amber-300'
  },
  SAKIT: {
    code: 'S',
    label: 'Sakit (SKD / Surat Dokter)',
    shortDesc: 'Tidak masuk dengan keterangan sakit resmi',
    cellBg: 'bg-sky-50',
    cellText: 'text-sky-900',
    badgeBg: 'bg-sky-600 text-white',
    badgeBorder: 'border-sky-300'
  },
  IZIN: {
    code: 'I',
    label: 'Izin Kepentingan Sah',
    shortDesc: 'Tidak masuk dengan surat izin resmi atasan',
    cellBg: 'bg-indigo-50',
    cellText: 'text-indigo-900',
    badgeBg: 'bg-indigo-600 text-white',
    badgeBorder: 'border-indigo-300'
  },
  CUTI: {
    code: 'C',
    label: 'Cuti Tahunan / Besar / Melahirkan',
    shortDesc: 'Cuti kepegawaian sesuai SK cuti resmi',
    cellBg: 'bg-purple-50',
    cellText: 'text-purple-900',
    badgeBg: 'bg-purple-600 text-white',
    badgeBorder: 'border-purple-300'
  },
  ALPA: {
    code: 'A',
    label: 'Tanpa Keterangan (TK / Alpa)',
    shortDesc: 'Mangkir tanpa keterangan sah (potongan TPP)',
    cellBg: 'bg-rose-50',
    cellText: 'text-rose-900',
    badgeBg: 'bg-rose-600 text-white',
    badgeBorder: 'border-rose-300'
  },
  LIBUR: {
    code: 'L',
    label: 'Libur Nasional / Akhir Pekan',
    shortDesc: 'Sabtu, Minggu, atau Hari Libur Nasional/Sekolah',
    cellBg: 'bg-slate-100',
    cellText: 'text-slate-500',
    badgeBg: 'bg-slate-400 text-white',
    badgeBorder: 'border-slate-300'
  },
  DL_PENUH: {
    code: 'DL',
    label: 'Dinas Luar Penuh',
    shortDesc: 'Melaksanakan tugas kedinasan di luar sekolah sehari penuh',
    cellBg: 'bg-teal-50',
    cellText: 'text-teal-900',
    badgeBg: 'bg-teal-600 text-white',
    badgeBorder: 'border-teal-300'
  },
  DL_MASUK: {
    code: 'DLM',
    label: 'Dinas Luar (Pagi / Masuk)',
    shortDesc: 'Tugas luar di pagi hari, kembali melakukan presensi pulang',
    cellBg: 'bg-cyan-50',
    cellText: 'text-cyan-900',
    badgeBg: 'bg-cyan-600 text-white',
    badgeBorder: 'border-cyan-300'
  },
  DL_PULANG: {
    code: 'DLP',
    label: 'Dinas Luar (Siang / Pulang)',
    shortDesc: 'Presensi datang di sekolah, lanjut tugas luar hingga pulang',
    cellBg: 'bg-cyan-50',
    cellText: 'text-cyan-900',
    badgeBg: 'bg-cyan-700 text-white',
    badgeBorder: 'border-cyan-300'
  },
  LUPA_ABSEN: {
    code: 'LA',
    label: 'Lupa Absen (Dengan SPTJM)',
    shortDesc: 'Lupa rekam wajah/finger, dilengkapi bukti SPTJM atasan',
    cellBg: 'bg-orange-50',
    cellText: 'text-orange-900',
    badgeBg: 'bg-orange-600 text-white',
    badgeBorder: 'border-orange-300'
  }
};

export const normalizePresensiStatus = (rawStatus: unknown): PresensiStatusType => {
  if (typeof rawStatus === 'string') {
    const trimmed = rawStatus.trim().toUpperCase();
    if (trimmed in STATUS_PRESENSI_META) {
      return trimmed as PresensiStatusType;
    }
    if (trimmed === 'V' || trimmed === 'Y' || trimmed === 'H') return 'HADIR';
    if (trimmed === 'T' || trimmed === 'TELAT') return 'TERLAMBAT';
    if (trimmed === 'S') return 'SAKIT';
    if (trimmed === 'I') return 'IZIN';
    if (trimmed === 'C' || trimmed === 'CT') return 'CUTI';
    if (trimmed === 'A' || trimmed === 'X' || trimmed === 'TK' || trimmed === 'ALPHA') return 'ALPA';
    if (trimmed === 'L') return 'LIBUR';
    if (trimmed === 'DL' || trimmed === 'DLDK' || trimmed === 'DLLK') return 'DL_PENUH';
    if (trimmed === 'DLM') return 'DL_MASUK';
    if (trimmed === 'DLP') return 'DL_PULANG';
    if (trimmed === 'LA' || trimmed === 'TAD' || trimmed === 'TAP') return 'LUPA_ABSEN';
  }
  return 'HADIR';
};

export const resolvePresensiStatusMeta = (rawStatus: unknown) => {
  const normalized = normalizePresensiStatus(rawStatus);
  return STATUS_PRESENSI_META[normalized] || STATUS_PRESENSI_META.HADIR;
};

export const DEFAULT_HOLIDAYS_2026: PresensiHolidayItem[] = [
  // SKB 3 Menteri RI — Hari Libur Nasional & Cuti Bersama Tahun 2026
  { id: 'hol-2026-01', date: '2026-01-01', name: 'Tahun Baru 2026 Masehi', type: 'NASIONAL' },
  { id: 'hol-2026-02', date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW', type: 'NASIONAL' },
  { id: 'hol-2026-cb-01', date: '2026-02-16', name: 'Cuti Bersama Tahun Baru Imlek 2577 Kongzili', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-03', date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili', type: 'NASIONAL' },
  { id: 'hol-2026-cb-02', date: '2026-03-18', name: 'Cuti Bersama Hari Suci Nyepi (Tahun Baru Saka 1948)', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-04', date: '2026-03-19', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)', type: 'NASIONAL' },
  { id: 'hol-2026-cb-03', date: '2026-03-20', name: 'Cuti Bersama Idulfitri 1447 H', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-05', date: '2026-03-21', name: 'Hari Raya Idulfitri 1447 H (Hari ke-1)', type: 'NASIONAL' },
  { id: 'hol-2026-05b', date: '2026-03-22', name: 'Hari Raya Idulfitri 1447 H (Hari ke-2)', type: 'NASIONAL' },
  { id: 'hol-2026-06', date: '2026-03-23', name: 'Cuti Bersama Idulfitri 1447 H', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-cb-04', date: '2026-03-24', name: 'Cuti Bersama Idulfitri 1447 H', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-07', date: '2026-04-03', name: 'Wafat Yesus Kristus', type: 'NASIONAL' },
  { id: 'hol-2026-07b', date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)', type: 'NASIONAL' },
  { id: 'hol-2026-08', date: '2026-05-01', name: 'Hari Buruh Internasional', type: 'NASIONAL' },
  { id: 'hol-2026-09', date: '2026-05-14', name: 'Kenaikan Yesus Kristus', type: 'NASIONAL' },
  { id: 'hol-2026-cb-05', date: '2026-05-15', name: 'Cuti Bersama Kenaikan Yesus Kristus', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-10', date: '2026-05-27', name: 'Hari Raya Iduladha 1447 H', type: 'NASIONAL' },
  { id: 'hol-2026-cb-06', date: '2026-05-28', name: 'Cuti Bersama Iduladha 1447 H', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-10b', date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE', type: 'NASIONAL' },
  { id: 'hol-2026-11', date: '2026-06-01', name: 'Hari Lahir Pancasila', type: 'NASIONAL' },
  { id: 'hol-2026-12', date: '2026-06-16', name: '1 Muharam Tahun Baru Islam 1448 H', type: 'NASIONAL' },
  { id: 'hol-2026-13', date: '2026-08-17', name: 'Proklamasi Kemerdekaan RI ke-81', type: 'NASIONAL' },
  { id: 'hol-2026-14', date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW', type: 'NASIONAL' },
  { id: 'hol-2026-15', date: '2026-11-10', name: 'Kegiatan Evaluasi GTK / Hari Pahlawan (Institusional)', type: 'INSTITUSIONAL' },
  { id: 'hol-2026-cb-07', date: '2026-12-24', name: 'Cuti Bersama Kelahiran Yesus Kristus (Natal)', type: 'CUTI_BERSAMA' },
  { id: 'hol-2026-16', date: '2026-12-25', name: 'Kelahiran Yesus Kristus (Natal)', type: 'NASIONAL' }
];

export const getHolidayTypeLabel = (type?: PresensiHolidayItem['type']): string => {
  if (type === 'CUTI_BERSAMA') return 'Cuti Bersama';
  if (type === 'INSTITUSIONAL') return 'Libur Institusional';
  return 'Libur Nasional';
};

export const getHolidayTypeShortLabel = (type?: PresensiHolidayItem['type']): string => {
  if (type === 'CUTI_BERSAMA') return 'CB';
  if (type === 'INSTITUSIONAL') return 'LI';
  return 'LN';
};

export const formatHolidayKeterangan = (hol: PresensiHolidayItem): string =>
  `${getHolidayTypeLabel(hol.type)}: ${hol.name || 'Hari Libur'}`;

export const findHolidayByDate = (
  holidays: PresensiHolidayItem[] | undefined,
  isoDate: string
): PresensiHolidayItem | undefined => {
  if (!isoDate || !Array.isArray(holidays)) return undefined;
  return holidays.find(h => h && typeof h.date === 'string' && h.date === isoDate);
};

/**
 * Menggabungkan hari libur nasional & cuti bersama resmi SKB 3 Menteri 2026
 * tanpa menghapus hari libur institusional kustom milik sekolah.
 */
export const mergeOfficialHolidays2026 = (
  existing: PresensiHolidayItem[]
): { merged: PresensiHolidayItem[]; addedCount: number; updatedCount: number } => {
  const officialMap = new Map<string, PresensiHolidayItem>();
  DEFAULT_HOLIDAYS_2026.forEach(h => {
    if (h.type === 'NASIONAL' || h.type === 'CUTI_BERSAMA') {
      officialMap.set(h.date, { ...h });
    }
  });

  const byDate = new Map<string, PresensiHolidayItem>();
  let updatedCount = 0;

  (Array.isArray(existing) ? existing : []).forEach(raw => {
    if (!raw || typeof raw.date !== 'string' || !raw.date.trim()) return;
    const d = raw.date.trim();
    const official = officialMap.get(d);
    if (official) {
      const normalizedType: PresensiHolidayItem['type'] =
        /cuti\s+bersama/i.test(raw.name || '') ? 'CUTI_BERSAMA' : raw.type;
      if (raw.type !== official.type || raw.name !== official.name) {
        // Keep institutional override if user explicitly changed a date to INSTITUSIONAL
        if (raw.type === 'INSTITUSIONAL') {
          byDate.set(d, { ...raw, date: d });
        } else {
          byDate.set(d, { ...official, id: raw.id || official.id });
          if (normalizedType !== official.type || raw.type !== official.type || raw.name !== official.name) {
            updatedCount++;
          }
        }
      } else {
        byDate.set(d, { ...raw, date: d, type: normalizedType });
      }
    } else {
      const normalizedType: PresensiHolidayItem['type'] =
        raw.type === 'NASIONAL' && /cuti\s+bersama/i.test(raw.name || '')
          ? 'CUTI_BERSAMA'
          : raw.type === 'CUTI_BERSAMA' || raw.type === 'INSTITUSIONAL'
            ? raw.type
            : 'NASIONAL';
      if (normalizedType !== raw.type) updatedCount++;
      byDate.set(d, { ...raw, date: d, type: normalizedType });
    }
  });

  let addedCount = 0;
  officialMap.forEach((off, d) => {
    if (!byDate.has(d)) {
      byDate.set(d, { ...off });
      addedCount++;
    }
  });

  const merged = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  return { merged, addedCount, updatedCount };
};

export interface MonthHolidayStats {
  year: number;
  month: number;
  monthPrefix: string;
  totalHariBulan: number;
  akhirPekan: number;
  liburNasional: number;
  cutiBersama: number;
  liburInstitusional: number;
  liburHariKerja: number; // Senin–Jumat yang bertepatan dengan libur/cuti bersama
  totalHariLiburKalender: number;
  hariKerjaEfektif: number;
  items: PresensiHolidayItem[];
}

export const getMonthHolidayStats = (
  holidays: PresensiHolidayItem[] | undefined,
  year: number,
  month1To12: number
): MonthHolidayStats => {
  const safeYear =
    Number.isFinite(Number(year)) && Number(year) >= 1970 && Number(year) <= 2100
      ? Math.trunc(Number(year))
      : 2026;
  const safeMonth = Number.isFinite(Number(month1To12))
    ? Math.min(12, Math.max(1, Math.trunc(Number(month1To12))))
    : 12;
  const monthPrefix = `${safeYear}-${String(safeMonth).padStart(2, '0')}-`;
  const totalHariBulan = getDaysInMonth(safeYear, safeMonth);
  const items = (Array.isArray(holidays) ? holidays : [])
    .filter(h => h && typeof h.date === 'string' && h.date.startsWith(monthPrefix))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const holidayMap = new Map<string, PresensiHolidayItem>();
  items.forEach(h => holidayMap.set(h.date, h));

  let akhirPekan = 0;
  let liburHariKerja = 0;
  let liburNasional = 0;
  let cutiBersama = 0;
  let liburInstitusional = 0;

  items.forEach(h => {
    if (h.type === 'CUTI_BERSAMA') cutiBersama++;
    else if (h.type === 'INSTITUSIONAL') liburInstitusional++;
    else liburNasional++;
  });

  for (let day = 1; day <= totalHariBulan; day++) {
    const iso = formatDateIso(safeYear, safeMonth, day);
    const dow = getDayOfWeekFromIso(iso);
    const isWeekend = dow === 0 || dow === 6;
    if (isWeekend) {
      akhirPekan++;
    } else if (holidayMap.has(iso)) {
      liburHariKerja++;
    }
  }

  const hariKerjaEfektif = Math.max(0, totalHariBulan - akhirPekan - liburHariKerja);
  return {
    year: safeYear,
    month: safeMonth,
    monthPrefix,
    totalHariBulan,
    akhirPekan,
    liburNasional,
    cutiBersama,
    liburInstitusional,
    liburHariKerja,
    totalHariLiburKalender: items.length,
    hariKerjaEfektif,
    items
  };
};

export const normalizePresensiAtasanJabatan = (
  rawJabatan?: string,
  schoolName?: string
): string => {
  const cleanSchool =
    (schoolName || 'SMA NEGERI 9 SURABAYA')
      .replace(/^(?:DINAS PENDIDIKAN\s*[-–·]?\s*)?CABANG DINAS PENDIDIKAN[^-–]*[-–]\s*SURABAYA\s*/i, '')
      .trim() || 'SMA NEGERI 9 SURABAYA';
  const defaultTitle = /^kepala\s+sekolah\b/i.test(cleanSchool)
    ? cleanSchool
    : `Kepala Sekolah ${cleanSchool}`;
  const raw = (rawJabatan || '').trim();
  if (
    !raw ||
    /cabang\s*dinas|wilayah\s*sidoarjo/i.test(raw) ||
    /^kepala\s+(?:sma\s+negeri\s+9\s+surabaya|sman\s+9\s+surabaya)$/i.test(raw) ||
    raw.toLowerCase() === `kepala ${cleanSchool.toLowerCase()}`
  ) {
    return defaultTitle;
  }
  return raw;
};

export const buildDefaultPresensiConfig = (profile: SchoolProfile): PresensiConfig => ({
  namaInstansi: 'PEMERINTAH PROVINSI JAWA TIMUR · DINAS PENDIDIKAN',
  namaSubUnit: profile.namaSekolah || 'SMA NEGERI 9 SURABAYA',
  kodeUnitKerja: profile.npsn || '20532185',
  zonaWaktu: 'WIB',
  defaultJamMasuk: '06:45',
  defaultJamPulang: '15:15',
  defaultJamPulangJumat: '11:30',
  toleransiKeterlambatanMenit: 0,
  potonganTppPerMenitPersen: 0.05,
  potonganAlpaPersen: 3,
  tarifMakanHarian: 37000,
  kotaTandaTangan: profile.kota || 'Surabaya',
  tanggalPengesahanIso: '',
  ttdAtasanNama: profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.',
  ttdAtasanNip: profile.nipKepalaSekolah || '197203251997032003',
  ttdAtasanJabatan: normalizePresensiAtasanJabatan(undefined, profile.namaSekolah),
  ttdOperatorNama: profile.kepalaTU || 'DWI WAHYU BUDIONO, S.Sos.',
  ttdOperatorNip: profile.nipKepalaTU || '198009092014121003',
  holidays: DEFAULT_HOLIDAYS_2026.map(h => ({ ...h }))
});

export const formatDateIso = (year: number, month1To12: number, day: number): string => {
  const y = Number.isFinite(Number(year)) ? Math.trunc(Number(year)) : 2026;
  const m = Number.isFinite(Number(month1To12)) ? Math.min(12, Math.max(1, Math.trunc(Number(month1To12)))) : 1;
  const d = Number.isFinite(Number(day)) ? Math.min(31, Math.max(1, Math.trunc(Number(day)))) : 1;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

export const getDaysInMonth = (year: number, month1To12: number): number => {
  const y = Number.isFinite(Number(year)) && Number(year) >= 1970 && Number(year) <= 2100 ? Math.trunc(Number(year)) : 2026;
  const m = Number.isFinite(Number(month1To12)) ? Math.min(12, Math.max(1, Math.trunc(Number(month1To12)))) : 11;
  const d = new Date(y, m, 0).getDate();
  return Number.isFinite(d) && d >= 28 && d <= 31 ? d : 30;
};

export const isValidIsoDateKey = (dateStr: unknown): dateStr is string => {
  if (typeof dateStr !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const m = Number(dateStr.slice(5, 7));
  const d = Number(dateStr.slice(8, 10));
  return m >= 1 && m <= 12 && d >= 1 && d <= 31;
};

export const formatTanggalIndonesiaFromIso = (isoDate?: string): string => {
  if (typeof isoDate !== 'string') return '';
  const trimmed = isoDate.trim();
  if (!isValidIsoDateKey(trimmed)) return '';
  const year = Number(trimmed.slice(0, 4));
  const month1To12 = Number(trimmed.slice(5, 7));
  const day = Number(trimmed.slice(8, 10));
  const monthName = NAMA_BULAN_ID[month1To12 - 1];
  if (!monthName) return '';
  return `${day} ${monthName} ${year}`;
};

export const resolvePresensiSignatureDateLabel = (
  config: Pick<PresensiConfig, 'kotaTandaTangan' | 'tanggalPengesahanIso'>,
  daysCount: number,
  bulanLabel: string,
  selectedYear: number
): string => {
  const kota = (config.kotaTandaTangan || 'Surabaya').trim() || 'Surabaya';
  const customDateLabel = formatTanggalIndonesiaFromIso(config.tanggalPengesahanIso);
  const datePart = customDateLabel || `${daysCount} ${bulanLabel} ${selectedYear}`;
  return `${kota}, ${datePart}`;
};

export const normalizeTime24Wib = (raw: unknown, fallback = '06:45'): string => {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toUpperCase();
  if (!clean) return fallback;

  const amPmMatch = clean.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(AM|PM)$/);
  if (amPmMatch) {
    let h = Number(amPmMatch[1]);
    const m = Number(amPmMatch[2]);
    const meridiem = amPmMatch[3];
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (meridiem === 'AM') {
        h = h === 12 ? 0 : h;
      } else {
        h = h === 12 ? 12 : h + 12;
      }
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  const match24 = clean.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (!match24) return fallback;
  const h = Number(match24[1]);
  const m = Number(match24[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const parseTimeToMinutes = (timeStr?: unknown): number | null => {
  if (typeof timeStr !== 'string' || !timeStr) return null;
  const normalized = normalizeTime24Wib(timeStr, '');
  if (!normalized) return null;
  const h = Number(normalized.slice(0, 2));
  const m = Number(normalized.slice(3, 5));
  return h * 60 + m;
};

export const isZeroTimeValue = (timeStr?: unknown): boolean => {
  if (typeof timeStr !== 'string') return false;
  const clean = timeStr.trim();
  return clean === '00:00' || clean === '0:00' || clean === '00.00' || clean === '0.00';
};

export const evaluateLatenessStatus = (
  jamDatang: unknown,
  defaultJamMasuk = '06:45',
  toleransiMenit = 0
): { isLate: boolean; rawMinutesLate: number; netMinutesLate: number } => {
  if (isZeroTimeValue(jamDatang)) {
    return { isLate: false, rawMinutesLate: 0, netMinutesLate: 0 };
  }
  const actual = parseTimeToMinutes(jamDatang);
  const target = parseTimeToMinutes(defaultJamMasuk) ?? 6 * 60 + 45;
  if (actual === null) return { isLate: false, rawMinutesLate: 0, netMinutesLate: 0 };
  const tol = Number.isFinite(Number(toleransiMenit)) ? Math.max(0, Number(toleransiMenit)) : 0;
  const rawMinutesLate = Math.max(0, actual - target);
  const netMinutesLate = Math.max(0, rawMinutesLate - tol);
  return {
    isLate: netMinutesLate > 0,
    rawMinutesLate,
    netMinutesLate
  };
};

const DAY_OF_WEEK_CACHE = new Map<string, number>();

export const getDayOfWeekFromIso = (dateStr: string): number => {
  if (!isValidIsoDateKey(dateStr)) return 1;
  const cached = DAY_OF_WEEK_CACHE.get(dateStr);
  if (cached !== undefined) return cached;
  const d = new Date(`${dateStr}T00:00:00`);
  const dow = isNaN(d.getTime()) ? 1 : d.getDay();
  if (DAY_OF_WEEK_CACHE.size > 4000) {
    DAY_OF_WEEK_CACHE.clear();
  }
  DAY_OF_WEEK_CACHE.set(dateStr, dow);
  return dow;
};

export const evaluateEarlyLeaveMinutes = (
  jamPulang: unknown,
  dateStr: string,
  config?: PresensiConfig
): number => {
  if (isZeroTimeValue(jamPulang)) return 0;
  const actual = parseTimeToMinutes(jamPulang);
  if (actual === null) return 0;
  const isFriday = getDayOfWeekFromIso(dateStr) === 5;
  const targetStr = isFriday ? config?.defaultJamPulangJumat : config?.defaultJamPulang;
  const target = parseTimeToMinutes(targetStr) ?? (isFriday ? 11 * 60 + 30 : 15 * 60 + 15);
  return Math.max(0, target - actual);
};

export const getDefaultJamDinasForDate = (
  dateStr: string,
  config?: Partial<PresensiConfig>
): { jamDatang: string; jamPulang: string; isJumat: boolean } => {
  const isJumat = getDayOfWeekFromIso(dateStr) === 5;
  const jamDatang = normalizeTime24Wib(config?.defaultJamMasuk, '06:45');
  const jamPulang = normalizeTime24Wib(
    isJumat ? config?.defaultJamPulangJumat : config?.defaultJamPulang,
    isJumat ? '11:30' : '15:15'
  );
  return { jamDatang, jamPulang, isJumat };
};

const normalizeStatusKepegawaian = (
  raw?: string
): PresensiEmployeeItem['statusKepegawaian'] => {
  const up = (raw || '').toUpperCase();
  if (up.includes('PPPK') && (up.includes('PW') || up.includes('PARUH'))) return 'PPPK PW';
  if (up.includes('PPPK')) return 'PPPK';
  if (up.includes('PNS') || up.includes('ASN')) return 'PNS';
  if (up.includes('GTT')) return 'GTT';
  if (up.includes('PTT')) return 'PTT';
  return 'Honorer';
};

const formatDisplayGtkName = (nama: string, gelar?: string): string => {
  const cleanName = (nama || '').trim();
  const cleanGelar = (gelar || '').trim();
  if (!cleanGelar) return cleanName;
  if (cleanName.toLowerCase().includes(cleanGelar.toLowerCase().replace(/[.,]/g, ''))) {
    return cleanName;
  }
  return `${cleanName}, ${cleanGelar}`;
};

const inferDefaultTpp = (status: PresensiEmployeeItem['statusKepegawaian'], jabatan: string): number => {
  const jabLow = (jabatan || '').toLowerCase();
  if (jabLow.includes('kepala sekolah')) return 7500000;
  if (jabLow.includes('waka') || jabLow.includes('koordinator tu')) return 4800000;
  if (status === 'PNS') return 4200000;
  if (status === 'PPPK') return 3400000;
  if (status === 'PPPK PW') return 2500000;
  return 1500000;
};

export const normalizeEmployeeNameKey = (nama?: string): string =>
  (nama || '')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeEmployeeNipKey = (nip?: string): string => {
  const clean = (nip || '').replace(/^'+|\s+/g, '').trim();
  return clean && clean !== '-' && clean.length >= 6 ? clean : '';
};

export const deduplicatePresensiEmployees = (
  list: PresensiEmployeeItem[],
  preferLatest = false
): {
  employees: PresensiEmployeeItem[];
  idAliasMap: Record<string, string>;
  removedCount: number;
} => {
  const result: PresensiEmployeeItem[] = [];
  const keyToIndex = new Map<string, number>();
  const idAliasMap: Record<string, string> = {};
  let removedCount = 0;

  const mergeEmployeeRecords = (
    base: PresensiEmployeeItem,
    incoming: PresensiEmployeeItem
  ): PresensiEmployeeItem => {
    const first = preferLatest ? incoming : base;
    const second = preferLatest ? base : incoming;
    const baseNip = normalizeEmployeeNipKey(first.nip);
    const altNip = normalizeEmployeeNipKey(second.nip);
    return {
      ...second,
      ...first,
      id: base.id, // Always preserve canonical first ID so existing maps keep stable anchor
      nip: baseNip ? first.nip : altNip ? second.nip : first.nip || second.nip || '-',
      pangkatGolongan:
        first.pangkatGolongan && first.pangkatGolongan !== '-'
          ? first.pangkatGolongan
          : second.pangkatGolongan || '-',
      jabatan: first.jabatan || second.jabatan,
      tppNominal: first.tppNominal || second.tppNominal,
      sourceType:
        base.sourceType === 'guru' || base.sourceType === 'tendik'
          ? base.sourceType
          : incoming.sourceType,
      sourceId: base.sourceId || incoming.sourceId
    };
  };

  for (const rawItem of Array.isArray(list) ? list : []) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const namaStr = String(rawItem.nama ?? '').trim();
    if (!namaStr) continue;
    const item: PresensiEmployeeItem = {
      ...rawItem,
      id: String(rawItem.id || `pres-emp-${result.length + 1}`),
      nama: namaStr,
      nip: String(rawItem.nip ?? '-').trim() || '-',
      jabatan: String(rawItem.jabatan ?? '').trim() || 'Pegawai',
      kategori: rawItem.kategori === 'Karyawan / Tendik' ? 'Karyawan / Tendik' : 'Guru',
      statusKepegawaian: rawItem.statusKepegawaian || 'PNS',
      pangkatGolongan: String(rawItem.pangkatGolongan ?? '-').trim() || '-',
      jamKerja: String(rawItem.jamKerja ?? '5 HK (06:45 - 15:15)'),
      tppNominal: Number.isFinite(Number(rawItem.tppNominal)) ? Number(rawItem.tppNominal) : 0
    };
    const idKey = item.id ? `id::${item.id.trim()}` : '';
    const nipKey = normalizeEmployeeNipKey(item.nip)
      ? `nip::${normalizeEmployeeNipKey(item.nip)}`
      : '';
    const nameKey = normalizeEmployeeNameKey(item.nama)
      ? `name::${normalizeEmployeeNameKey(item.nama)}`
      : '';

    const existingIdx =
      (idKey && keyToIndex.has(idKey) ? keyToIndex.get(idKey) : undefined) ??
      (nipKey && keyToIndex.has(nipKey) ? keyToIndex.get(nipKey) : undefined) ??
      (nameKey && keyToIndex.has(nameKey) ? keyToIndex.get(nameKey) : undefined);

    if (existingIdx !== undefined) {
      const canonical = result[existingIdx];
      const merged = mergeEmployeeRecords(canonical, item);
      result[existingIdx] = merged;
      if (item.id && item.id !== merged.id) {
        idAliasMap[item.id] = merged.id;
      }
      if (idKey) keyToIndex.set(idKey, existingIdx);
      if (nipKey) keyToIndex.set(nipKey, existingIdx);
      if (nameKey) keyToIndex.set(nameKey, existingIdx);
      removedCount++;
    } else {
      const idx = result.length;
      const cloned = { ...item };
      result.push(cloned);
      if (idKey) keyToIndex.set(idKey, idx);
      if (nipKey) keyToIndex.set(nipKey, idx);
      if (nameKey) keyToIndex.set(nameKey, idx);
    }
  }

  return { employees: result, idAliasMap, removedCount };
};

export const remapAttendanceMapByEmployeeAliases = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  idAliasMap: Record<string, string>
): Record<string, Record<string, DailyPresensiRecord>> => {
  if (!idAliasMap || Object.keys(idAliasMap).length === 0) return currentMap;
  const next: Record<string, Record<string, DailyPresensiRecord>> = {};
  Object.entries(currentMap || {}).forEach(([empId, recs]) => {
    const targetId = idAliasMap[empId] || empId;
    next[targetId] = {
      ...(next[targetId] || {}),
      ...(recs || {})
    };
  });
  return next;
};

export const buildEmployeesFromGtkMaster = (
  guruList: Guru[],
  tendikList: Tendik[]
): PresensiEmployeeItem[] => {
  const items: PresensiEmployeeItem[] = [];

  (Array.isArray(guruList) ? guruList : [])
    .filter(g => Boolean(g && typeof g === 'object' && g.nama && (!g.statusAktif || g.statusAktif === 'Aktif')))
    .forEach(g => {
      const status = normalizeStatusKepegawaian(g.statusKepegawaian || g.status);
      const jab = g.jabatan || (g.mapel ? `Guru ${g.mapel}` : 'Guru Mata Pelajaran');
      items.push({
        id: `pres-g-${g.id}`,
        nip: g.nip && g.nip !== '-' ? String(g.nip) : '-',
        nama: formatDisplayGtkName(String(g.nama), g.gelar ? String(g.gelar) : undefined),
        jabatan: jab,
        kategori: 'Guru',
        statusKepegawaian: status,
        pangkatGolongan: g.pangkatGolongan || '-',
        jamKerja: '5 HK (06:45 - 15:15)',
        tppNominal: inferDefaultTpp(status, jab),
        sourceType: 'guru',
        sourceId: g.id
      });
    });

  (Array.isArray(tendikList) ? tendikList : [])
    .filter(t => Boolean(t && typeof t === 'object' && t.nama && (!t.statusAktif || t.statusAktif === 'Aktif')))
    .forEach(t => {
      const status = normalizeStatusKepegawaian(t.statusKepegawaian || t.status);
      const jab = t.jabatan || t.tugasUtama || 'Staf Tata Usaha';
      items.push({
        id: `pres-t-${t.id}`,
        nip: t.nip && t.nip !== '-' ? String(t.nip) : '-',
        nama: formatDisplayGtkName(String(t.nama), t.gelar ? String(t.gelar) : undefined),
        jabatan: jab,
        kategori: 'Karyawan / Tendik',
        statusKepegawaian: status,
        pangkatGolongan: t.pangkatGolongan || '-',
        jamKerja: '5 HK (06:45 - 15:15)',
        tppNominal: inferDefaultTpp(status, jab),
        sourceType: 'tendik',
        sourceId: t.id
      });
    });

  return deduplicatePresensiEmployees(items).employees;
};

export const syncEmployeesFromGtkDatabase = (
  existing: PresensiEmployeeItem[],
  guruList: Guru[],
  tendikList: Tendik[]
): PresensiEmployeeItem[] => {
  const fromMaster = buildEmployeesFromGtkMaster(guruList, tendikList);
  const existingBySource = new Map<string, PresensiEmployeeItem>();
  existing.forEach(e => {
    if (e.sourceId) existingBySource.set(`${e.sourceType || 'manual'}::${e.sourceId}`, e);
    existingBySource.set(`id::${e.id}`, e);
    const nipKey = normalizeEmployeeNipKey(e.nip);
    if (nipKey) existingBySource.set(`nip::${nipKey}`, e);
    const nameKey = normalizeEmployeeNameKey(e.nama);
    if (nameKey) existingBySource.set(`name::${nameKey}`, e);
  });

  const merged: PresensiEmployeeItem[] = fromMaster.map(m => {
    const nipKey = normalizeEmployeeNipKey(m.nip);
    const nameKey = normalizeEmployeeNameKey(m.nama);
    const match =
      existingBySource.get(`${m.sourceType}::${m.sourceId}`) ||
      existingBySource.get(`id::${m.id}`) ||
      (nipKey ? existingBySource.get(`nip::${nipKey}`) : undefined) ||
      (nameKey ? existingBySource.get(`name::${nameKey}`) : undefined);
    if (match) {
      return {
        ...match,
        nama: m.nama,
        nip: m.nip,
        jabatan: m.jabatan,
        kategori: m.kategori,
        statusKepegawaian: m.statusKepegawaian,
        pangkatGolongan: m.pangkatGolongan,
        sourceType: m.sourceType,
        sourceId: m.sourceId
      };
    }
    return m;
  });

  existing.forEach(e => {
    if (e.sourceType === 'manual') {
      merged.push(e);
    }
  });

  return deduplicatePresensiEmployees(merged).employees;
};

export const sanitizeHolidaysInAttendanceMap = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  holidays: PresensiHolidayItem[],
  employeeList: PresensiEmployeeItem[],
  config?: PresensiConfig,
  overwriteExisting = false
): Record<string, Record<string, DailyPresensiRecord>> => {
  const newMap: Record<string, Record<string, DailyPresensiRecord>> = { ...(currentMap || {}) };
  const holidayDateMap = new Map<string, PresensiHolidayItem>();
  (Array.isArray(holidays) ? holidays : []).forEach(h => {
    if (h && typeof h === 'object' && isValidIsoDateKey(h.date)) {
      holidayDateMap.set(h.date, h);
    }
  });

  const defJamMasuk = typeof config?.defaultJamMasuk === 'string' && config.defaultJamMasuk ? config.defaultJamMasuk : '06:45';
  const toleransi = Number.isFinite(Number(config?.toleransiKeterlambatanMenit))
    ? Number(config?.toleransiKeterlambatanMenit)
    : 0;

  for (const emp of Array.isArray(employeeList) ? employeeList : []) {
    if (!emp || !emp.id) continue;
    const existingEntries = newMap[emp.id];
    if (!existingEntries || typeof existingEntries !== 'object' || Object.keys(existingEntries).length === 0) {
      continue;
    }
    const empRecords: Record<string, DailyPresensiRecord> = { ...existingEntries };

    holidayDateMap.forEach((hol, dStr) => {
      const existing = empRecords[dStr];
      if (!existing || typeof existing !== 'object') return;
      const existingStatus = normalizePresensiStatus(existing.status);
      const existingKet = typeof existing.keterangan === 'string' ? existing.keterangan : undefined;
      if (
        (overwriteExisting || existingStatus === 'LIBUR') &&
        existingStatus !== 'DL_PENUH' &&
        !existing.hasBukti
      ) {
        empRecords[dStr] = {
          ...existing,
          date: dStr,
          status: 'LIBUR',
          jamDatang: undefined,
          jamPulang: undefined,
          menitTerlambat: 0,
          menitPulangAwal: 0,
          keterangan:
            existingKet && (existingKet.startsWith('Libur') || existingKet.startsWith('Cuti Bersama'))
              ? existingKet
              : formatHolidayKeterangan(hol)
        };
      }
    });

    Object.keys(empRecords).forEach(dStr => {
      if (!isValidIsoDateKey(dStr)) {
        delete empRecords[dStr];
        return;
      }
      const rec = empRecords[dStr];
      if (!rec || typeof rec !== 'object') {
        delete empRecords[dStr];
        return;
      }

      const normStatus = normalizePresensiStatus(rec.status);
      const safeKet = typeof rec.keterangan === 'string' ? rec.keterangan : undefined;
      const safeJamDatang = typeof rec.jamDatang === 'string' && rec.jamDatang.trim() ? rec.jamDatang.trim() : undefined;
      const safeJamPulang = typeof rec.jamPulang === 'string' && rec.jamPulang.trim() ? rec.jamPulang.trim() : undefined;

      const dayOfWeek = getDayOfWeekFromIso(dStr);
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

      if (
        isWeekend &&
        (overwriteExisting || normStatus === 'LIBUR') &&
        !rec.hasBukti &&
        normStatus !== 'DL_PENUH'
      ) {
        empRecords[dStr] = {
          ...rec,
          date: dStr,
          status: 'LIBUR',
          jamDatang: undefined,
          jamPulang: undefined,
          menitTerlambat: 0,
          menitPulangAwal: 0,
          keterangan: 'Libur Akhir Pekan'
        };
        return;
      }

      if (
        safeKet &&
        safeKet.includes('Lupa absen datang dan/atau pulang (V)') &&
        !rec.hasBukti
      ) {
        empRecords[dStr] = {
          ...rec,
          status: normStatus,
          jamDatang: safeJamDatang,
          jamPulang: safeJamPulang,
          keterangan: ''
        };
      }

      if (normStatus === 'LUPA_ABSEN') {
        const cleanDatang =
          safeJamDatang && !isZeroTimeValue(safeJamDatang) ? safeJamDatang : '00:00';
        const cleanPulang =
          safeJamPulang && !isZeroTimeValue(safeJamPulang) ? safeJamPulang : '00:00';
        empRecords[dStr] = {
          ...empRecords[dStr],
          date: dStr,
          status: 'LUPA_ABSEN',
          jamDatang: cleanDatang,
          jamPulang: cleanPulang,
          menitTerlambat: 0,
          menitPulangAwal: 0,
          keterangan: safeKet
        };
      } else if ((normStatus === 'HADIR' || normStatus === 'TERLAMBAT') && safeJamDatang && !isZeroTimeValue(safeJamDatang)) {
        const evalRes = evaluateLatenessStatus(safeJamDatang, defJamMasuk, toleransi);
        const earlyMins =
          safeJamPulang && !isZeroTimeValue(safeJamPulang)
            ? evaluateEarlyLeaveMinutes(safeJamPulang, dStr, config)
            : 0;
        empRecords[dStr] = {
          ...empRecords[dStr],
          date: dStr,
          jamDatang: safeJamDatang,
          jamPulang: safeJamPulang,
          keterangan: safeKet,
          status: evalRes.isLate ? 'TERLAMBAT' : 'HADIR',
          menitTerlambat: evalRes.isLate ? evalRes.netMinutesLate : 0,
          menitPulangAwal: earlyMins
        };
      } else {
        const noPenaltyStatus =
          normStatus === 'LIBUR' ||
          normStatus === 'ALPA' ||
          normStatus === 'SAKIT' ||
          normStatus === 'IZIN' ||
          normStatus === 'CUTI';
        empRecords[dStr] = {
          ...empRecords[dStr],
          date: dStr,
          jamDatang: noPenaltyStatus ? undefined : safeJamDatang,
          jamPulang: noPenaltyStatus ? undefined : safeJamPulang,
          keterangan: safeKet,
          status: normStatus,
          menitTerlambat:
            noPenaltyStatus || normStatus === 'HADIR'
              ? 0
              : Number.isFinite(Number(rec.menitTerlambat))
              ? Math.max(0, Number(rec.menitTerlambat))
              : 0,
          menitPulangAwal:
            noPenaltyStatus || isZeroTimeValue(safeJamPulang)
              ? 0
              : Number.isFinite(Number(rec.menitPulangAwal))
              ? Math.max(0, Number(rec.menitPulangAwal))
              : 0
        };
      }
    });

    newMap[emp.id] = empRecords;
  }

  return newMap;
};

export interface HolidayReconcileParams {
  currentMap: Record<string, Record<string, DailyPresensiRecord>>;
  prevHolidays: PresensiHolidayItem[];
  nextHolidays: PresensiHolidayItem[];
  employees: PresensiEmployeeItem[];
  config: PresensiConfig;
  activeYear?: number;
  activeMonth?: number;
}

export interface HolidayReconcileResult {
  map: Record<string, Record<string, DailyPresensiRecord>>;
  convertedCount: number;
  holidayMarkedCount: number;
  removedDates: string[];
  addedOrUpdatedDates: string[];
}

export const reconcileHolidayChangesInAttendanceMap = ({
  currentMap,
  prevHolidays,
  nextHolidays,
  employees,
  config,
  activeYear,
  activeMonth
}: HolidayReconcileParams): HolidayReconcileResult => {
  const prevHolidayMap = new Map<string, PresensiHolidayItem>();
  (Array.isArray(prevHolidays) ? prevHolidays : []).forEach(h => {
    if (h && typeof h === 'object' && isValidIsoDateKey(h.date)) {
      prevHolidayMap.set(h.date, h);
    }
  });

  const nextHolidayMap = new Map<string, PresensiHolidayItem>();
  (Array.isArray(nextHolidays) ? nextHolidays : []).forEach(h => {
    if (h && typeof h === 'object' && isValidIsoDateKey(h.date)) {
      nextHolidayMap.set(h.date, h);
    }
  });

  const removedDates: string[] = [];
  prevHolidayMap.forEach((_hol, dStr) => {
    if (!nextHolidayMap.has(dStr)) {
      const dow = getDayOfWeekFromIso(dStr);
      if (dow !== 0 && dow !== 6) {
        removedDates.push(dStr);
      }
    }
  });

  const addedOrUpdatedDates: string[] = [];
  nextHolidayMap.forEach((nextHol, dStr) => {
    const prevHol = prevHolidayMap.get(dStr);
    if (!prevHol || prevHol.name !== nextHol.name || prevHol.type !== nextHol.type) {
      addedOrUpdatedDates.push(dStr);
    }
  });

  if (removedDates.length === 0 && addedOrUpdatedDates.length === 0) {
    return {
      map: currentMap || {},
      convertedCount: 0,
      holidayMarkedCount: 0,
      removedDates,
      addedOrUpdatedDates
    };
  }

  const nextMap: Record<string, Record<string, DailyPresensiRecord>> = { ...(currentMap || {}) };
  const activeMonthPrefix =
    activeYear && activeMonth
      ? `${Math.trunc(activeYear)}-${String(Math.trunc(activeMonth)).padStart(2, '0')}-`
      : null;

  let convertedCount = 0;
  let holidayMarkedCount = 0;

  for (const emp of Array.isArray(employees) ? employees : []) {
    if (!emp || !emp.id) continue;
    const baseRecs = nextMap[emp.id] && typeof nextMap[emp.id] === 'object' ? nextMap[emp.id] : {};
    const empRecs: Record<string, DailyPresensiRecord> = { ...baseRecs };
    const existingKeys = Object.keys(empRecs);
    const hasMonthPrefix = (prefix: string) => existingKeys.some(k => k.startsWith(prefix));
    let empModified = false;

    for (const dStr of removedDates) {
      const monthPrefix = dStr.slice(0, 8);
      const isInActiveMonth = activeMonthPrefix ? dStr.startsWith(activeMonthPrefix) : false;
      const existing = empRecs[dStr];
      if (!existing && !hasMonthPrefix(monthPrefix) && !isInActiveMonth) {
        continue;
      }
      const existingStatus = existing ? normalizePresensiStatus(existing.status) : undefined;
      if ((!existing || existingStatus === 'LIBUR') && !existing?.hasBukti) {
        const duty = getDefaultJamDinasForDate(dStr, config);
        empRecs[dStr] = {
          date: dStr,
          status: 'HADIR',
          jamDatang: duty.jamDatang,
          jamPulang: duty.jamPulang,
          polaKerja: emp.jamKerja,
          menitTerlambat: 0,
          menitPulangAwal: 0,
          keterangan: 'Hadir sesuai jam dinas (Hari libur dihapus/disesuaikan)'
        };
        empModified = true;
        convertedCount++;
      }
    }

    for (const dStr of addedOrUpdatedDates) {
      const hol = nextHolidayMap.get(dStr);
      if (!hol) continue;
      const monthPrefix = dStr.slice(0, 8);
      const isInActiveMonth = activeMonthPrefix ? dStr.startsWith(activeMonthPrefix) : false;
      const existing = empRecs[dStr];
      if (!existing && !hasMonthPrefix(monthPrefix) && !isInActiveMonth) {
        continue;
      }
      const existingStatus = existing ? normalizePresensiStatus(existing.status) : undefined;
      if (existing?.hasBukti || existingStatus === 'DL_PENUH') {
        continue;
      }
      empRecs[dStr] = {
        ...(existing || {}),
        date: dStr,
        status: 'LIBUR',
        jamDatang: undefined,
        jamPulang: undefined,
        menitTerlambat: 0,
        menitPulangAwal: 0,
        keterangan: formatHolidayKeterangan(hol)
      };
      empModified = true;
      holidayMarkedCount++;
    }

    if (empModified) {
      nextMap[emp.id] = empRecs;
    }
  }

  return {
    map: nextMap,
    convertedCount,
    holidayMarkedCount,
    removedDates,
    addedOrUpdatedDates
  };
};

const LEGACY_DUMMY_NOTES = new Set([
  'Surat Tugas Dinas Luar / MGMP / Rapat Dinas',
  'Izin keperluan keluarga resmi',
  'Surat Keterangan Dokter'
]);

/**
 * Menghapus record dummy hasil generator otomatis (tanpa menghapus data hasil impor Excel/input manual/bukti izin).
 */
export const purgeSeededDummyAttendanceRecords = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  employees: PresensiEmployeeItem[]
): Record<string, Record<string, DailyPresensiRecord>> => {
  const nextMap: Record<string, Record<string, DailyPresensiRecord>> = {};
  const maxEmpIdx = Math.max(employees.length + 10, 120);

  Object.entries(currentMap || {}).forEach(([empId, empRecs]) => {
    if (!empRecs || typeof empRecs !== 'object') return;
    // Group records by YYYY-MM so we only wipe months that clearly match the synthetic seeder
    const byMonth = new Map<string, [string, DailyPresensiRecord][]>();
    Object.entries(empRecs).forEach(([dateStr, rec]) => {
      if (!rec) return;
      const ym = dateStr.slice(0, 7);
      const list = byMonth.get(ym) || [];
      list.push([dateStr, rec]);
      byMonth.set(ym, list);
    });

    const keptRecs: Record<string, DailyPresensiRecord> = {};
    byMonth.forEach(entries => {
      const weekdayEntries = entries.filter(([, rec]) => rec.status !== 'LIBUR');
      if (weekdayEntries.length === 0) {
        // Pure LIBUR-only month shell left by old sanitizer — drop so month starts clean
        return;
      }

      // Check if this month block was produced by the legacy deterministic dummy seeder
      const hasLegacyDummyNote = weekdayEntries.some(
        ([, rec]) => rec.keterangan && LEGACY_DUMMY_NOTES.has(rec.keterangan)
      );
      const allDummyShape = weekdayEntries.every(([, rec]) => {
        if (rec.hasBukti) return false;
        if (rec.keterangan && LEGACY_DUMMY_NOTES.has(rec.keterangan)) return true;
        if (rec.keterangan) return false; // Excel-imported DLDK/S/I/C/LA always have keterangan
        if ((rec.status === 'HADIR' || rec.status === 'TERLAMBAT') && rec.jamDatang && rec.jamPulang) {
          return true;
        }
        return false;
      });

      let matchesFormula = false;
      if (allDummyShape && weekdayEntries.length >= 10) {
        for (let empIdx = 0; empIdx < maxEmpIdx; empIdx++) {
          let matchHits = 0;
          for (const [dateStr, rec] of weekdayEntries) {
            const day = Number(dateStr.slice(8, 10));
            const seed = (empIdx * 17 + day * 11) % 41;
            const isFriday = getDayOfWeekFromIso(dateStr) === 5;
            const outBaseH = isFriday ? 11 : 15;
            const outBaseM = isFriday ? 32 + (seed % 18) : 16 + (seed % 24);
            const expectedPulang = `${String(outBaseH).padStart(2, '0')}:${String(outBaseM).padStart(2, '0')}`;
            if (seed === 13 && day >= 5 && day <= 22 && rec.status === 'DL_PENUH') {
              matchHits++;
            } else if (seed === 29 && day >= 8 && day <= 19 && rec.status === 'IZIN') {
              matchHits++;
            } else if (seed === 37 && day >= 10 && day <= 20 && rec.status === 'SAKIT') {
              matchHits++;
            } else if ((seed === 3 || seed === 21) && rec.jamPulang === expectedPulang) {
              matchHits++;
            } else if (
              rec.status === 'HADIR' &&
              rec.jamDatang === `06:${String(18 + (seed % 25)).padStart(2, '0')}` &&
              rec.jamPulang === expectedPulang
            ) {
              matchHits++;
            }
          }
          if (matchHits >= Math.ceil(weekdayEntries.length * 0.8)) {
            matchesFormula = true;
            break;
          }
        }
      }

      if (matchesFormula || (hasLegacyDummyNote && allDummyShape)) {
        // Skip synthetic dummy month completely
        return;
      }

      entries.forEach(([dateStr, rec]) => {
        keptRecs[dateStr] = rec;
      });
    });

    if (Object.keys(keptRecs).length > 0) {
      nextMap[empId] = keptRecs;
    }
  });

  return nextMap;
};

export const purgeSeededDummyAttendanceWithReport = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  employees: PresensiEmployeeItem[]
): { map: Record<string, Record<string, DailyPresensiRecord>>; removedCount: number } => {
  let beforeCount = 0;
  Object.values(currentMap || {}).forEach(recs => {
    if (recs && typeof recs === 'object') {
      beforeCount += Object.keys(recs).length;
    }
  });
  const nextMap = purgeSeededDummyAttendanceRecords(currentMap, employees);
  let afterCount = 0;
  Object.values(nextMap).forEach(recs => {
    afterCount += Object.keys(recs).length;
  });
  return { map: nextMap, removedCount: Math.max(0, beforeCount - afterCount) };
};

/**
 * Membersihkan peta presensi dari record error, tanggal invalid, tipe kolom non-string,
 * data dummy sisa, dan ID pegawai yatim (orphan) agar halaman ringan & bebas galat.
 */
export const sanitizeAndCleanAttendanceMap = (
  rawMap: unknown,
  validEmployees?: PresensiEmployeeItem[],
  removeSeededDummy = true
): {
  map: Record<string, Record<string, DailyPresensiRecord>>;
  removedEntries: number;
} => {
  if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) {
    return { map: {}, removedEntries: 0 };
  }
  const allowedIds =
    Array.isArray(validEmployees) && validEmployees.length > 0
      ? new Set(validEmployees.filter(e => e && e.id).map(e => e.id))
      : null;

  const clean: Record<string, Record<string, DailyPresensiRecord>> = {};
  let removedEntries = 0;

  Object.entries(rawMap as Record<string, unknown>).forEach(([empId, empRecs]) => {
    if (!empId || !empRecs || typeof empRecs !== 'object' || Array.isArray(empRecs)) {
      removedEntries++;
      return;
    }
    if (allowedIds && !allowedIds.has(empId)) {
      removedEntries += Object.keys(empRecs as Record<string, unknown>).length || 1;
      return;
    }

    const cleanRecs: Record<string, DailyPresensiRecord> = {};
    Object.entries(empRecs as Record<string, unknown>).forEach(([dStr, rawRec]) => {
      if (!isValidIsoDateKey(dStr) || !rawRec || typeof rawRec !== 'object' || Array.isArray(rawRec)) {
        removedEntries++;
        return;
      }
      const r = rawRec as Record<string, unknown>;
      const status = normalizePresensiStatus(r.status);
      const isLupaAbsen = status === 'LUPA_ABSEN';
      const isNonWorking =
        status === 'LIBUR' ||
        status === 'ALPA' ||
        status === 'SAKIT' ||
        status === 'IZIN' ||
        status === 'CUTI';
      const rawJamDatang =
        typeof r.jamDatang === 'string' && r.jamDatang.trim()
          ? r.jamDatang.trim().slice(0, 10)
          : undefined;
      const rawJamPulang =
        typeof r.jamPulang === 'string' && r.jamPulang.trim()
          ? r.jamPulang.trim().slice(0, 10)
          : undefined;
      const jamDatang = isNonWorking
        ? undefined
        : isLupaAbsen
        ? rawJamDatang || '00:00'
        : rawJamDatang;
      const jamPulang = isNonWorking
        ? undefined
        : isLupaAbsen
        ? rawJamPulang || '00:00'
        : rawJamPulang;
      const keterangan =
        typeof r.keterangan === 'string' && r.keterangan.trim()
          ? r.keterangan.trim().slice(0, 200)
          : undefined;

      cleanRecs[dStr] = {
        date: dStr,
        status,
        jamDatang,
        jamPulang,
        polaKerja: typeof r.polaKerja === 'string' ? r.polaKerja : undefined,
        menitTerlambat:
          isLupaAbsen || isNonWorking
            ? 0
            : Number.isFinite(Number(r.menitTerlambat))
            ? Math.max(0, Number(r.menitTerlambat))
            : 0,
        menitPulangAwal:
          isLupaAbsen || isNonWorking || isZeroTimeValue(jamPulang)
            ? 0
            : Number.isFinite(Number(r.menitPulangAwal))
            ? Math.max(0, Number(r.menitPulangAwal))
            : 0,
        hasBukti: Boolean(r.hasBukti),
        kategoriBukti: typeof r.kategoriBukti === 'string' ? r.kategoriBukti : undefined,
        keterangan
      };
    });

    if (Object.keys(cleanRecs).length > 0) {
      clean[empId] = cleanRecs;
    }
  });

  if (removeSeededDummy) {
    const purged = purgeSeededDummyAttendanceRecords(clean, validEmployees || []);
    return { map: purged, removedEntries };
  }

  return { map: clean, removedEntries };
};

/**
 * Dummy auto-seeding telah dinonaktifkan: data kehadiran hanya berasal dari impor Excel BKD,
 * repositori arsip, atau input manual pengguna agar tidak ada data dummy/timpa.
 */
export const seedAttendanceMonthForEmployees = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  _employees: PresensiEmployeeItem[],
  _config: PresensiConfig,
  _year: number,
  _month1To12: number
): Record<string, Record<string, DailyPresensiRecord>> => {
  return currentMap || {};
};

export const buildNormalizedDailyRecord = ({
  dateStr,
  status,
  jamDatang,
  jamPulang,
  keterangan,
  polaKerja,
  hasBukti,
  kategoriBukti,
  config
}: {
  dateStr: string;
  status: PresensiStatusType;
  jamDatang?: string;
  jamPulang?: string;
  keterangan?: string;
  polaKerja?: string;
  hasBukti?: boolean;
  kategoriBukti?: string;
  config: PresensiConfig;
}): DailyPresensiRecord => {
  const normalizedStatus = normalizePresensiStatus(status);
  const isLupaAbsen = normalizedStatus === 'LUPA_ABSEN';
  const noTimes =
    normalizedStatus === 'LIBUR' ||
    normalizedStatus === 'ALPA' ||
    normalizedStatus === 'SAKIT' ||
    normalizedStatus === 'IZIN' ||
    normalizedStatus === 'CUTI';
  const cleanKet =
    typeof keterangan === 'string' && keterangan.trim() ? keterangan.trim() : undefined;

  const cleanDatang =
    typeof jamDatang === 'string' && jamDatang.trim()
      ? isZeroTimeValue(jamDatang)
        ? '00:00'
        : normalizeTime24Wib(jamDatang, jamDatang.trim())
      : undefined;
  const cleanPulang =
    typeof jamPulang === 'string' && jamPulang.trim()
      ? isZeroTimeValue(jamPulang)
        ? '00:00'
        : normalizeTime24Wib(jamPulang, jamPulang.trim())
      : undefined;

  if (isLupaAbsen) {
    const finalDatang = cleanDatang && !isZeroTimeValue(cleanDatang) ? cleanDatang : '00:00';
    const finalPulang = cleanPulang && !isZeroTimeValue(cleanPulang) ? cleanPulang : '00:00';
    const hasValidDatang = !isZeroTimeValue(finalDatang);
    const hasValidPulang = !isZeroTimeValue(finalPulang);
    const isAutoLabel =
      !cleanKet ||
      /^(LA\s+Lupa Absen|TAD\s+Tidak Absen Datang|TAP\s+Tidak Absen Pulang)/i.test(cleanKet);
    const resolvedKet = isAutoLabel
      ? !hasValidDatang && hasValidPulang
        ? 'TAD Tidak Absen Datang (Lupa Absen Masuk)'
        : hasValidDatang && !hasValidPulang
        ? 'TAP Tidak Absen Pulang (Lupa Absen Pulang)'
        : !hasValidDatang && !hasValidPulang
        ? 'LA Lupa Absen (00:00 - 00:00)'
        : cleanKet || 'LA Lupa Absen'
      : cleanKet;
    return {
      date: dateStr,
      status: 'LUPA_ABSEN',
      jamDatang: finalDatang,
      jamPulang: finalPulang,
      ...(polaKerja ? { polaKerja } : {}),
      menitTerlambat: 0,
      menitPulangAwal: 0,
      keterangan: resolvedKet,
      ...(hasBukti ? { hasBukti, kategoriBukti } : {})
    };
  }

  if (noTimes) {
    return {
      date: dateStr,
      status: normalizedStatus,
      jamDatang: undefined,
      jamPulang: undefined,
      ...(polaKerja ? { polaKerja } : {}),
      menitTerlambat: 0,
      menitPulangAwal: 0,
      keterangan: cleanKet,
      ...(hasBukti ? { hasBukti, kategoriBukti } : {})
    };
  }

  if (normalizedStatus === 'HADIR' || normalizedStatus === 'TERLAMBAT') {
    const hasValidDatang = Boolean(cleanDatang && !isZeroTimeValue(cleanDatang));
    const evalLate = hasValidDatang
      ? evaluateLatenessStatus(
          cleanDatang,
          config.defaultJamMasuk,
          config.toleransiKeterlambatanMenit
        )
      : {
          isLate: normalizedStatus === 'TERLAMBAT',
          rawMinutesLate: 0,
          netMinutesLate: 0
        };

    const finalStatus: PresensiStatusType = hasValidDatang
      ? evalLate.isLate
        ? 'TERLAMBAT'
        : 'HADIR'
      : normalizedStatus;

    const earlyMins =
      cleanPulang && !isZeroTimeValue(cleanPulang)
        ? evaluateEarlyLeaveMinutes(cleanPulang, dateStr, config)
        : 0;

    return {
      date: dateStr,
      status: finalStatus,
      jamDatang: cleanDatang,
      jamPulang: cleanPulang,
      ...(polaKerja ? { polaKerja } : {}),
      menitTerlambat: finalStatus === 'TERLAMBAT' ? evalLate.netMinutesLate : 0,
      menitPulangAwal: earlyMins,
      keterangan: cleanKet,
      ...(hasBukti ? { hasBukti, kategoriBukti } : {})
    };
  }

  const dlEarlyMins =
    (normalizedStatus === 'DL_MASUK' || normalizedStatus === 'DL_PULANG') &&
    cleanPulang &&
    !isZeroTimeValue(cleanPulang)
      ? evaluateEarlyLeaveMinutes(cleanPulang, dateStr, config)
      : 0;

  return {
    date: dateStr,
    status: normalizedStatus,
    jamDatang: cleanDatang,
    jamPulang: cleanPulang,
    ...(polaKerja ? { polaKerja } : {}),
    menitTerlambat: 0,
    menitPulangAwal: dlEarlyMins,
    keterangan: cleanKet,
    ...(hasBukti ? { hasBukti, kategoriBukti } : {})
  };
};

export const recalculateEmployeeRecordsWithConfig = (
  empRecords: Record<string, DailyPresensiRecord> | undefined,
  config: PresensiConfig,
  fallbackPolaKerja?: string
): Record<string, DailyPresensiRecord> => {
  const nextRecs: Record<string, DailyPresensiRecord> = {};
  if (!empRecords || typeof empRecords !== 'object') return nextRecs;
  Object.entries(empRecords).forEach(([dateStr, rec]) => {
    if (!rec || typeof rec !== 'object') return;
    nextRecs[dateStr] = buildNormalizedDailyRecord({
      dateStr: rec.date || dateStr,
      status: rec.status,
      jamDatang: rec.jamDatang,
      jamPulang: rec.jamPulang,
      keterangan: rec.keterangan,
      polaKerja: rec.polaKerja || fallbackPolaKerja,
      hasBukti: rec.hasBukti,
      kategoriBukti: rec.kategoriBukti,
      config
    });
  });
  return nextRecs;
};

export const recalculateAttendanceMapWithConfig = (
  currentMap: Record<string, Record<string, DailyPresensiRecord>>,
  config: PresensiConfig
): Record<string, Record<string, DailyPresensiRecord>> => {
  const nextMap: Record<string, Record<string, DailyPresensiRecord>> = {};
  Object.entries(currentMap || {}).forEach(([empId, recs]) => {
    nextMap[empId] = recalculateEmployeeRecordsWithConfig(recs, config);
  });
  return nextMap;
};

/**
 * Menentukan apakah catatan `LUPA_ABSEN` hanya melupakan salah satu sisi absen
 * (memiliki jam datang ATAU jam pulang, atau kode keterangan TAD/TAP/lupa datang/pulang)
 * sehingga pelanggarannya dihitung setengah hari (0.5).
 * Jika kedua jam datang & pulang kosong (00:00) tanpa keterangan TAD/TAP, dihitung 1 hari penuh.
 */
export type LupaAbsenSubType = 'TAD' | 'TAP' | 'KEDUANYA';

export const getLupaAbsenSubType = (rec?: {
  jamDatang?: string;
  jamPulang?: string;
  keterangan?: string;
}): LupaAbsenSubType => {
  if (!rec) return 'KEDUANYA';
  const hasDatang = Boolean(rec.jamDatang && !isZeroTimeValue(rec.jamDatang));
  const hasPulang = Boolean(rec.jamPulang && !isZeroTimeValue(rec.jamPulang));
  if (!hasDatang && hasPulang) return 'TAD';
  if (hasDatang && !hasPulang) return 'TAP';
  const ketUpper = (rec.keterangan || '').toUpperCase();
  if (/^\s*TAD\b|TIDAK\s*ABSEN\s*DATANG|LUPA\s*(ABSEN\s*)?(DATANG|MASUK)/i.test(ketUpper)) {
    return 'TAD';
  }
  if (/^\s*TAP\b|TIDAK\s*ABSEN\s*PULANG|LUPA\s*(ABSEN\s*)?PULANG/i.test(ketUpper)) {
    return 'TAP';
  }
  return 'KEDUANYA';
};

export const isHalfDayLupaAbsenRecord = (rec?: DailyPresensiRecord): boolean => {
  if (!rec) return false;
  const hasDatang = Boolean(rec.jamDatang && !isZeroTimeValue(rec.jamDatang));
  const hasPulang = Boolean(rec.jamPulang && !isZeroTimeValue(rec.jamPulang));
  if (hasDatang || hasPulang) return true;
  return getLupaAbsenSubType(rec) !== 'KEDUANYA';
};

/**
 * Menormalkan keterangan Izin / Tidak Masuk Dengan Keterangan / Force Majeur
 * agar pengelompokan "dalam keterangan yang sama" konsisten (mis. "Force Majeur" vs "Force Majeure",
 * atau kode BKD "I Tidak Masuk Kerja Dengan Keterangan").
 */
export const normalizeIzinReasonKey = (rec?: {
  keterangan?: string;
  kategoriBukti?: string;
}): string => {
  const raw = (rec?.keterangan || rec?.kategoriBukti || '').trim();
  if (!raw) return 'tidak masuk kerja dengan keterangan';
  const cleaned = raw
    .toLowerCase()
    .replace(/^\s*i\s*[-–:]?\s+(?=[a-z])/i, '')
    .replace(/force\s*majeure?/g, 'force majeur')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:]+$/g, '')
    .trim();
  return cleaned || 'tidak masuk kerja dengan keterangan';
};

export const calculateEmployeeMonthlySummary = (
  employee: PresensiEmployeeItem,
  empRecords: Record<string, DailyPresensiRecord> | undefined,
  config: PresensiConfig,
  year: number,
  month1To12: number
): EmployeeMonthlyPresensiSummary => {
  const safeYear = Number.isFinite(Number(year)) && Number(year) >= 1970 && Number(year) <= 2100 ? Math.trunc(Number(year)) : 2026;
  const safeMonth = Number.isFinite(Number(month1To12)) ? Math.min(12, Math.max(1, Math.trunc(Number(month1To12)))) : 11;
  const days = getDaysInMonth(safeYear, safeMonth);
  const holidaySet = new Set(
    (Array.isArray(config?.holidays) ? config.holidays : [])
      .filter(h => h && typeof h.date === 'string')
      .map(h => h.date)
  );
  const safeRecords = empRecords && typeof empRecords === 'object' ? empRecords : undefined;

  let hariKerjaEfektif = 0;
  let hadirTepat = 0;
  let terlambatHari = 0;
  let totalMenitTerlambat = 0;
  let pulangAwalHari = 0;
  let totalMenitPulangAwal = 0;
  let sakit = 0;
  let izin = 0;
  let cuti = 0;
  let alpaMurni = 0;
  let dinasLuar = 0;
  let lupaAbsen = 0;
  let lupaAbsenSetengahHari = 0;
  let lupaAbsenPelanggaranHari = 0;
  let libur = 0;
  const izinGroups = new Map<string, { label: string; count: number }>();

  for (let day = 1; day <= days; day++) {
    const dateStr = formatDateIso(safeYear, safeMonth, day);
    const dow = getDayOfWeekFromIso(dateStr);
    const isWeekend = dow === 0 || dow === 6;
    const isHol = holidaySet.has(dateStr);
    const rawRec = safeRecords?.[dateStr];
    const rec = rawRec && typeof rawRec === 'object' ? rawRec : undefined;
    const st = rec ? normalizePresensiStatus(rec.status) : undefined;

    if (st === 'LIBUR' || ((isWeekend || isHol) && !rec)) {
      libur++;
      continue;
    }

    hariKerjaEfektif++;
    if (!rec || !st) {
      // Hari kerja belum memiliki data presensi — tidak diisi status Hadir dummy
      continue;
    }
    if (st === 'HADIR') hadirTepat++;
    else if (st === 'TERLAMBAT') {
      terlambatHari++;
      totalMenitTerlambat += Number.isFinite(Number(rec.menitTerlambat)) ? Math.max(0, Number(rec.menitTerlambat)) : 0;
    } else if (st === 'SAKIT') sakit++;
    else if (st === 'IZIN') {
      izin++;
      const reasonKey = normalizeIzinReasonKey(rec);
      const displayLabel =
        (rec.keterangan || rec.kategoriBukti || '').trim() ||
        'Tidak Masuk Kerja Dengan Keterangan';
      const existingGroup = izinGroups.get(reasonKey);
      if (existingGroup) {
        existingGroup.count += 1;
      } else {
        izinGroups.set(reasonKey, { label: displayLabel, count: 1 });
      }
    } else if (st === 'CUTI') cuti++;
    else if (st === 'ALPA') alpaMurni++;
    else if (st === 'DL_PENUH' || st === 'DL_MASUK' || st === 'DL_PULANG') dinasLuar++;
    else if (st === 'LUPA_ABSEN') {
      lupaAbsen++;
      if (isHalfDayLupaAbsenRecord(rec)) {
        lupaAbsenSetengahHari++;
        lupaAbsenPelanggaranHari += 0.5;
      } else {
        lupaAbsenPelanggaranHari += 1;
      }
    }

    // Dinas Luar (DL_PENUH/DL_MASUK/DL_PULANG) dihitung setara masuk tanpa penalti pulang awal
    const canCountEarlyLeave = st === 'HADIR' || st === 'TERLAMBAT';
    if (
      canCountEarlyLeave &&
      !isZeroTimeValue(rec.jamPulang) &&
      rec.menitPulangAwal &&
      Number.isFinite(Number(rec.menitPulangAwal)) &&
      Number(rec.menitPulangAwal) > 0
    ) {
      pulangAwalHari++;
      totalMenitPulangAwal += Number(rec.menitPulangAwal);
    }
  }

  // Aturan Force Majeur / Tidak Masuk Dengan Keterangan (IZIN):
  // Jika dalam 1 bulan muncul 3 kali dengan keterangan yang sama -> 1 kali dihitung Alpa.
  // Jika kurang dari 3 kali dalam keterangan yang sama -> tidak dihitung sebagai pelanggaran/alpa.
  let izinAlpaKonversi = 0;
  const izinAlpaDetail: { keterangan: string; jumlah: number; alpaKonversi: number }[] = [];
  izinGroups.forEach(group => {
    const alpaKonv = Math.floor(group.count / 3);
    if (alpaKonv > 0) {
      izinAlpaKonversi += alpaKonv;
      izinAlpaDetail.push({
        keterangan: group.label,
        jumlah: group.count,
        alpaKonversi: alpaKonv
      });
    }
  });
  const alpa = alpaMurni + izinAlpaKonversi;
  const izinDiakui = Math.max(0, izin - izinAlpaKonversi);

  const lupaAbsenHadirSetara = Math.max(0, lupaAbsen - lupaAbsenPelanggaranHari);
  // Cuti dan Dinas Luar (penuh / setengah hari) dinilai setara masuk/hadir dalam seluruh analisa kehadiran & predikat.
  // Izin / Force Majeur yang tidak mencapai 3x keterangan sama tidak dihitung pelanggaran (hanya kelipatan 3 yang menjadi 1 Alpa).
  // Lupa absen yang memiliki salah satu absen (masuk atau pulang) dihitung pelanggaran 0,5 hari (setara 0,5 hadir).
  const totalHadirSah =
    hadirTepat + terlambatHari + dinasLuar + cuti + izinDiakui + lupaAbsenHadirSetara;
  const persentaseHadir =
    hariKerjaEfektif > 0 ? Math.min(100, Math.round((totalHadirSah / hariKerjaEfektif) * 1000) / 10) : 0;

  // Aturan Pelanggaran Serius:
  // Jika dalam 1 bulan terdapat >= 3 Alpa (termasuk hasil konversi 3x Izin/Force Majeur ket. sama),
  // maka dihitung sebagai Pelanggaran Serius (penalti skor -15 per kelipatan 3 Alpa, maks -40, dan skor akhir maks 59,9).
  const pelanggaranSeriusKelipatan = Math.floor(alpa / 3);
  const pelanggaranSerius = pelanggaranSeriusKelipatan >= 1;
  const skorPenaltiAlpaSerius = pelanggaranSerius
    ? Math.min(40, pelanggaranSeriusKelipatan * 15)
    : 0;
  const skorDisiplinAkhir = pelanggaranSerius
    ? Math.max(0, Math.min(59.9, Math.round((persentaseHadir - skorPenaltiAlpaSerius) * 10) / 10))
    : persentaseHadir;

  const ratePerMenit = Number.isFinite(Number(config?.potonganTppPerMenitPersen))
    ? Math.max(0, Number(config?.potonganTppPerMenitPersen))
    : 0.05;
  const rateAlpa = Number.isFinite(Number(config?.potonganAlpaPersen))
    ? Math.max(0, Number(config?.potonganAlpaPersen))
    : 3;
  const tarifMakan = Number.isFinite(Number(config?.tarifMakanHarian))
    ? Math.max(0, Number(config?.tarifMakanHarian))
    : 37000;

  const totalMenitPelanggaran = totalMenitTerlambat + totalMenitPulangAwal;
  const rawPotongan =
    totalMenitPelanggaran * ratePerMenit + (alpa + lupaAbsenPelanggaranHari) * rateAlpa;
  const potonganPersen = Number.isFinite(rawPotongan)
    ? Math.min(100, Math.round(rawPotongan * 100) / 100)
    : 0;
  const tppNominal = Number.isFinite(Number(employee?.tppNominal)) ? Number(employee.tppNominal) : 0;
  const potonganNominalRp = Math.round((tppNominal * potonganPersen) / 100);
  const uangMakanRp = (hadirTepat + terlambatHari + dinasLuar) * tarifMakan;

  return {
    employee,
    hariKerjaEfektif,
    hadirTepat,
    terlambatHari,
    totalMenitTerlambat,
    pulangAwalHari,
    totalMenitPulangAwal,
    sakit,
    izin,
    izinAlpaKonversi,
    izinAlpaDetail,
    cuti,
    alpa,
    dinasLuar,
    lupaAbsen,
    lupaAbsenSetengahHari,
    lupaAbsenPelanggaranHari,
    libur,
    persentaseHadir,
    pelanggaranSerius,
    pelanggaranSeriusKelipatan,
    skorPenaltiAlpaSerius,
    skorDisiplinAkhir,
    potonganPersen,
    potonganNominalRp,
    uangMakanRp
  };
};

export interface PresensiPredicateInfo {
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  label: string;
  shortLabel: string;
  title: string;
  description: string;
  recommendation: string;
  colorHex: string;
  softBgHex: string;
  borderHex: string;
  badgeClass: string;
}

export const PRESENSI_PREDICATE_SCALE: {
  grade: PresensiPredicateInfo['grade'];
  label: string;
  rule: string;
}[] = [
  { grade: 'A', label: 'Sangat Baik', rule: 'Kehadiran ≥ 98% (DL & Cuti = Masuk)' },
  { grade: 'B', label: 'Baik', rule: 'Kehadiran 92% – 97,9%' },
  { grade: 'C', label: 'Cukup', rule: 'Kehadiran 85% – 91,9%' },
  { grade: 'D', label: 'Kurang', rule: 'Kehadiran 75% – 84,9%' },
  { grade: 'E', label: 'Pembinaan Khusus', rule: 'Kehadiran < 75% atau ≥ 3 Alpa/bln (Pelanggaran Serius)' }
];

export const evaluateAttendancePredicate = (
  summary: EmployeeMonthlyPresensiSummary
): PresensiPredicateInfo => {
  const isGuru = summary?.employee?.kategori === 'Guru';
  const roleLabel = isGuru ? 'Guru' : 'Tenaga Kependidikan';
  const pct = Number.isFinite(summary?.persentaseHadir) ? summary.persentaseHadir : 0;
  const alpa = Number.isFinite(summary?.alpa) ? summary.alpa : 0;
  const lateMins = Number.isFinite(summary?.totalMenitTerlambat) ? summary.totalMenitTerlambat : 0;
  const lateDays = Number.isFinite(summary?.terlambatHari) ? summary.terlambatHari : 0;
  const lupaAbsen = Number.isFinite(summary?.lupaAbsen) ? summary.lupaAbsen : 0;
  const lupaSetengah = Number.isFinite(summary?.lupaAbsenSetengahHari)
    ? Number(summary.lupaAbsenSetengahHari)
    : 0;
  const lupaPelanggaran = Number.isFinite(summary?.lupaAbsenPelanggaranHari)
    ? Number(summary.lupaAbsenPelanggaranHari)
    : lupaAbsen;
  const cuti = Number.isFinite(summary?.cuti) ? summary.cuti : 0;
  const dinasLuar = Number.isFinite(summary?.dinasLuar) ? summary.dinasLuar : 0;
  const recordedCount =
    (summary?.hadirTepat || 0) +
    lateDays +
    dinasLuar +
    lupaAbsen +
    (summary?.sakit || 0) +
    (summary?.izin || 0) +
    cuti +
    alpa;

  if (recordedCount === 0) {
    return {
      grade: 'C',
      label: 'Belum Ada Data',
      shortLabel: 'Menunggu Data',
      title: 'Belum Ada Log Kehadiran Periode Ini',
      description: `Belum terdapat catatan presensi harian yang diimpor atau diinput untuk ${roleLabel} ini pada periode terpilih.`,
      recommendation:
        'Unggah file Excel Log Presensi BKD atau catat presensi harian agar analisa kedisiplinan dapat dihitung secara presisi.',
      colorHex: '#475569',
      softBgHex: '#f8fafc',
      borderHex: '#cbd5e1',
      badgeClass: 'bg-slate-50 text-slate-700 border-slate-300'
    };
  }

  const dlNote = dinasLuar > 0 ? `, ${dinasLuar} hari dinas luar (setara masuk)` : '';
  const cutiNote = cuti > 0 ? `, ${cuti} hari cuti (setara masuk)` : '';
  const lupaNote =
    lupaAbsen > 0
      ? `, ${lupaAbsen} kejadian lupa absen (pelanggaran ${lupaPelanggaran} hari${
          lupaSetengah > 0
            ? `, ${lupaSetengah} setengah hari karena ada absen masuk/pulang`
            : ''
        })`
      : '';
  const izin = Number.isFinite(summary?.izin) ? summary.izin : 0;
  const izinAlpaKonv = Number.isFinite(summary?.izinAlpaKonversi)
    ? Number(summary.izinAlpaKonversi)
    : 0;
  const izinNote =
    izin > 0 && izinAlpaKonv === 0
      ? `, ${izin} hari izin/force majeur (<3× ket. sama, tidak dihitung alpa)`
      : '';
  const alpaNote =
    alpa > 0
      ? izinAlpaKonv > 0
        ? `, ${alpa} hari alpa (termasuk ${izinAlpaKonv} dari ≥3× izin/force majeur keterangan sama)`
        : `, ${alpa} hari alpa`
      : '';

  const pelanggaranSerius = Boolean(summary?.pelanggaranSerius || alpa >= 3);
  const penaltiSerius = Number.isFinite(summary?.skorPenaltiAlpaSerius)
    ? Number(summary.skorPenaltiAlpaSerius)
    : pelanggaranSerius
    ? Math.min(40, Math.floor(alpa / 3) * 15)
    : 0;
  const skorAkhir = Number.isFinite(summary?.skorDisiplinAkhir)
    ? Number(summary.skorDisiplinAkhir)
    : pelanggaranSerius
    ? Math.max(0, Math.min(59.9, Math.round((pct - penaltiSerius) * 10) / 10))
    : pct;

  // Eskalasi wajib: >= 3 Alpa dalam 1 bulan = Pelanggaran Serius (Predikat otomatis E, skor dipotong & dibatasi maks 59,9)
  if (pelanggaranSerius) {
    return {
      grade: 'E',
      label: 'Pelanggaran Serius',
      shortLabel: 'Pelanggaran Serius (E)',
      title: `Pelanggaran Serius — ${alpa} Hari Alpa dalam 1 Bulan`,
      description: `TERCATAT PELANGGARAN SERIUS: ${roleLabel} memiliki ${alpa} hari Alpa dalam 1 bulan (batas ≥3 Alpa${
        izinAlpaKonv > 0 ? `, termasuk ${izinAlpaKonv} dari konversi ≥3× izin/force majeur keterangan sama` : ''
      }). Persentase hadir ${pct}%${dlNote}${cutiNote}${lupaNote}${izinNote}; skor disiplin dihitung ulang menjadi ${skorAkhir} (penalti -${penaltiSerius} poin, batas maks. 59,9) dan predikat otomatis diturunkan ke E (Pelanggaran Serius).`,
      recommendation:
        'Laksanakan pemanggilan resmi Kepala Sekolah, terbitkan Berita Acara Pemeriksaan & Teguran Tertulis sesuai PP 94/2021, serta lakukan pemantauan disiplin ketat bulan berikutnya.',
      colorHex: '#9f1239',
      softBgHex: '#fff1f2',
      borderHex: '#fda4af',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-400'
    };
  }

  // Predikat reguler berdasarkan persentase kehadiran (Hadir + Telat + Dinas Luar + Cuti + Izin <3x + 0,5 Lupa Absen setengah hari)
  if (pct < 75) {
    return {
      grade: 'E',
      label: 'Pembinaan Khusus',
      shortLabel: 'Pembinaan (E)',
      title: isGuru
        ? 'Perlu Pembinaan Khusus Kehadiran Mengajar'
        : 'Perlu Pembinaan Khusus Disiplin Operasional',
      description: `${roleLabel} memiliki tingkat kehadiran efektif ${pct}% (${summary.hadirTepat} hari hadir tepat waktu${dlNote}${cutiNote}${lupaNote}${izinNote}${alpaNote}). Persentase di bawah 75% memerlukan pemanggilan dan pembinaan tertulis atasan langsung.`,
      recommendation:
        'Lakukan klarifikasi resmi, buat berita acara pembinaan, dan pantau presensi harian secara intensif pada bulan berikutnya.',
      colorHex: '#9f1239',
      softBgHex: '#fff1f2',
      borderHex: '#fecdd3',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-300'
    };
  }

  if (pct < 85) {
    return {
      grade: 'D',
      label: 'Kurang',
      shortLabel: 'Kurang (D)',
      title: isGuru
        ? 'Disiplin Kehadiran Mengajar Kurang Optimal'
        : 'Disiplin Layanan Administrasi Kurang Optimal',
      description: `Capaian kehadiran efektif tercatat ${pct}% (${summary.hadirTepat} hadir tepat waktu, ${lateDays} hari terlambat${dlNote}${cutiNote}${lupaNote}${izinNote}${alpaNote}). Diperlukan peningkatan persentase kehadiran agar mencapai standar minimal sekolah.`,
      recommendation:
        'Berikan teguran lisan/peringatan ringan serta pastikan kelengkapan bukti dinas luar, cuti, izin, atau SPTJM.',
      colorHex: '#b45309',
      softBgHex: '#fffbeb',
      borderHex: '#fde68a',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300'
    };
  }

  if (pct < 92) {
    return {
      grade: 'C',
      label: 'Cukup',
      shortLabel: 'Cukup (C)',
      title: isGuru
        ? 'Kinerja Kehadiran Guru Cukup Baik'
        : 'Kinerja Kehadiran Tendik Cukup Baik',
      description: `Kehadiran efektif sebesar ${pct}% (${summary.hadirTepat} hadir tepat waktu, ${lateDays} kali terlambat / ${lateMins} menit${dlNote}${cutiNote}${lupaNote}${izinNote}${alpaNote}). Secara umum tugas kedinasan berjalan, namun persentase kehadiran masih dapat ditingkatkan.`,
      recommendation:
        'Tingkatkan persentase kehadiran efektif menuju ≥92% (Baik) atau ≥98% (Sangat Baik).',
      colorHex: '#0369a1',
      softBgHex: '#f0f9ff',
      borderHex: '#bae6fd',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-300'
    };
  }

  if (pct >= 98) {
    return {
      grade: 'A',
      label: 'Sangat Baik',
      shortLabel: 'Sangat Baik (A)',
      title: isGuru
        ? 'Disiplin Mengajar & Kehadiran Prima'
        : 'Disiplin Layanan Tata Usaha & Kehadiran Prima',
      description: `${roleLabel} mencapai persentase kehadiran efektif ${pct}% (${summary.hadirTepat} hari hadir tepat waktu${dlNote}${cutiNote}${
        lateDays > 0 ? `, ${lateDays} hari terlambat / ${lateMins} menit` : ''
      }${lupaNote}${izinNote}${alpaNote}).`,
      recommendation:
        'Pertahankan prestasi persentase kehadiran prima sebagai teladan budaya kerja di lingkungan SMA Negeri 9 Surabaya.',
      colorHex: '#065f46',
      softBgHex: '#ecfdf5',
      borderHex: '#a7f3d0',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300'
    };
  }

  return {
    grade: 'B',
    label: 'Baik',
    shortLabel: 'Baik (B)',
    title: isGuru
      ? 'Memenuhi Standar Kehadiran Baik BKD'
      : 'Memenuhi Standar Kehadiran Baik Tendik',
    description: `${roleLabel} memenuhi target kehadiran dengan capaian ${pct}% (${summary.hadirTepat} hari hadir tepat waktu${dlNote}${cutiNote}${
      lateDays > 0 ? `, ${lateDays} hari terlambat / ${lateMins} menit` : ''
    }${lupaNote}${izinNote}${alpaNote}).`,
    recommendation:
      lupaAbsen > 0
        ? 'Pastikan seluruh catatan lupa absen dilengkapi SPTJM dan tingkatkan kepatuhan rekam wajah datang & pulang.'
        : 'Pertahankan konsistensi kehadiran agar capaian meningkat ke predikat Sangat Baik (≥98%).',
    colorHex: '#0f766e',
    softBgHex: '#f0fdfa',
    borderHex: '#99f6e4',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300'
  };
};

const resolveShiftHari = (jamKerja?: string): 5 | 6 =>
  (jamKerja || '').includes('6') ? 6 : 5;

const formatBkdUnitKerja = (config: PresensiConfig): string => {
  const kode = (config.kodeUnitKerja || '10531100209').trim();
  const unit = (config.namaSubUnit || 'SMAN 9 SURABAYA').toUpperCase();
  if (unit.includes('DINAS PENDIDIKAN')) return `${kode}-${unit}`;
  return `${kode}-DINAS PENDIDIKAN - CABANG DINAS PENDIDIKAN WILAYAH SIDOARJO - ${unit}`;
};

const formatBkdJenisPegawai = (status: PresensiEmployeeItem['statusKepegawaian']): string =>
  status === 'PPPK PW' ? 'PPPK PWT' : status;

export const formatBkdDailyLogCell = (
  rec: DailyPresensiRecord | undefined,
  shiftHari: 5 | 6,
  isOffDayDefault: boolean
): string => {
  if (!rec) return '';
  const st: PresensiStatusType = rec.status || (isOffDayDefault ? 'LIBUR' : 'HADIR');
  const shiftPrefix = `SEKOLAH ${shiftHari} HARI_DINDIK`;

  if (st === 'LIBUR') return '';
  if (st === 'ALPA') return 'X';
  if (st === 'IZIN') return 'I Tidak Masuk Kerja Dengan Keterangan';
  if (st === 'SAKIT') return 'S Tidak Masuk Kerja Karena Sakit';
  if (st === 'CUTI') return 'C Cuti Pegawai';

  if (st === 'DL_PENUH') {
    const k = rec.keterangan?.trim();
    if (k && /^(DLDK|DLLK|KTL|KFM)/i.test(k)) return k;
    return 'DLDK-P Perjalanan Dinas Dalam Kota';
  }
  if (st === 'DL_MASUK') {
    const k = rec.keterangan?.trim();
    if (k && /^(DLDK|DLLK|KFM)/i.test(k)) return k;
    return 'DLDK-S Perjalanan Dinas Dalam Kota Setengah Hari';
  }
  if (st === 'DL_PULANG') {
    const k = rec.keterangan?.trim();
    if (k && /^(DLDK|DLLK|KFM)/i.test(k)) return k;
    return 'DLLK-S Perjalanan Dinas Luar Kota Setengah Hari';
  }

  if (st === 'LUPA_ABSEN') {
    if (rec.keterangan?.trim()) {
      return rec.keterangan.trim();
    }
    const sub = getLupaAbsenSubType(rec);
    const d = rec.jamDatang && !isZeroTimeValue(rec.jamDatang) ? rec.jamDatang : '00:00';
    const p = rec.jamPulang && !isZeroTimeValue(rec.jamPulang) ? rec.jamPulang : '00:00';
    if (sub === 'TAD') return `TAD Tidak Absen Datang pulang : ${p}`;
    if (sub === 'TAP') return `TAP Tidak Absen Pulang datang : ${d}`;
    return 'LA Lupa Absen (00:00 - 00:00)';
  }

  const datang = rec.jamDatang || '';
  const pulang = rec.jamPulang || '';
  const code = st === 'TERLAMBAT' ? 'T' : 'Y';
  if (!datang && !pulang) return code;
  return `${code} ${shiftPrefix} datang : ${datang || '-'} ${shiftPrefix} pulang : ${pulang || '-'}`;
};

const buildBkdExcelRowForEmployee = (
  emp: PresensiEmployeeItem,
  idx: number,
  empRecords: Record<string, DailyPresensiRecord> | undefined,
  summary: EmployeeMonthlyPresensiSummary,
  config: PresensiConfig,
  year: number,
  month1To12: number,
  overrideCells?: Record<number, string>
): Record<string, string | number> => {
  const days = getDaysInMonth(year, month1To12);
  const yy = String(year).slice(-2);
  const shiftHari = resolveShiftHari(emp.jamKerja);
  const holidaySet = new Set((config.holidays || []).map(h => h.date));

  const row: Record<string, string | number> = {
    No: idx + 1,
    Nip: emp.nip && emp.nip !== '-' ? `'${emp.nip.replace(/^'+/, '')}` : '-',
    Nama: emp.nama,
    Jenis: formatBkdJenisPegawai(emp.statusKepegawaian),
    'Unit Kerja': formatBkdUnitKerja(config),
    'Jenis Shift': shiftHari
  };

  let totalOfficeMinutes = 0;
  let totalTad = 0;
  let totalTap = 0;

  for (let day = 1; day <= days; day++) {
    const dateStr = formatDateIso(year, month1To12, day);
    const dow = getDayOfWeekFromIso(dateStr);
    const isOff = dow === 0 || dow === 6 || holidaySet.has(dateStr);
    const rec = empRecords?.[dateStr];
    const header = `${day}/${month1To12}/${yy}`;

    if (overrideCells && overrideCells[day] !== undefined) {
      row[header] = overrideCells[day];
    } else {
      row[header] = formatBkdDailyLogCell(rec, shiftHari, isOff);
    }

    if (rec) {
      const st = rec.status;
      if (st === 'LUPA_ABSEN') {
        const ketUpper = (rec.keterangan || '').toUpperCase();
        if (/^\s*TAP\b|TIDAK\s*ABSEN\s*PULANG/i.test(ketUpper)) {
          totalTap++;
        } else if (/^\s*TAD\b|TIDAK\s*ABSEN\s*DATANG/i.test(ketUpper)) {
          totalTad++;
        } else if (
          rec.jamDatang &&
          !isZeroTimeValue(rec.jamDatang) &&
          (!rec.jamPulang || isZeroTimeValue(rec.jamPulang))
        ) {
          totalTap++;
        } else if (
          (!rec.jamDatang || isZeroTimeValue(rec.jamDatang)) &&
          rec.jamPulang &&
          !isZeroTimeValue(rec.jamPulang)
        ) {
          totalTad++;
        }
      }
      if (
        st !== 'LIBUR' &&
        st !== 'ALPA' &&
        st !== 'SAKIT' &&
        st !== 'IZIN' &&
        st !== 'CUTI' &&
        st !== 'LUPA_ABSEN'
      ) {
        const mIn = parseTimeToMinutes(rec.jamDatang);
        const mOut = parseTimeToMinutes(rec.jamPulang);
        if (mIn !== null && mOut !== null && mIn > 0 && mOut > mIn) {
          totalOfficeMinutes += mOut - mIn;
        } else if (st === 'HADIR' || st === 'TERLAMBAT' || st === 'DL_PENUH') {
          totalOfficeMinutes += 8 * 60;
        }
      }
    }
  }

  const toleransiGanti = Math.min(
    summary.totalMenitTerlambat,
    summary.terlambatHari * (config.toleransiKeterlambatanMenit || 0)
  );
  const netTerlambat = Math.max(0, summary.totalMenitTerlambat - toleransiGanti);
  const tpp = emp.tppNominal || 0;
  const potTad = Math.round(totalTad * tpp * 0.007);
  const potTap = Math.round(totalTap * tpp * 0.007);
  const potAlpha = Math.round(summary.alpa * tpp * ((config.potonganAlpaPersen || 2) / 100));
  const potMenitRp = Math.round(netTerlambat * tpp * ((config.potonganTppPerMenitPersen || 0.05) / 100));
  const potPulangAwal = Math.round(
    summary.totalMenitPulangAwal * tpp * ((config.potonganTppPerMenitPersen || 0.05) / 100)
  );
  const totalPotongan = potMenitRp + potPulangAwal + potTad + potTap + potAlpha;

  row['Total Di Kantor (Jam)'] = Math.round(totalOfficeMinutes / 60);
  row['Total Terlambat (Menit)'] = Number(summary.totalMenitTerlambat.toFixed(2));
  row['Toleransi Ganti (Menit)'] = Number(toleransiGanti.toFixed(2));
  row['Total Terlambat - Toleransi (Menit)'] = Number(netTerlambat.toFixed(2));
  row['Potongan/Menit (Rp)'] = potMenitRp;
  row['Potongan Keterlambatan / Pulang Awal (Rp)'] = potMenitRp + potPulangAwal;
  row['Total TAD'] = totalTad;
  row['Total TAP'] = totalTap;
  row['Total Alpha'] = summary.alpa;
  row['Potongan TAD (0.7%)'] = potTad;
  row['Potongan TAP (0.7%)'] = potTap;
  row['Potongan Alpha (2%)'] = potAlpha;
  row['Potongan Senam'] = 0;
  row['Total Potongan'] = totalPotongan || summary.potonganNominalRp;

  return row;
};

export const exportPresensiToExcel = (
  employees: PresensiEmployeeItem[],
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>,
  config: PresensiConfig,
  year: number,
  month1To12: number,
  buktiList: PresensiBuktiIzinItem[] = []
): void => {
  const days = getDaysInMonth(year, month1To12);
  const summaries = employees.map(emp =>
    calculateEmployeeMonthlySummary(emp, attendanceMap[emp.id], config, year, month1To12)
  );

  // Sheet 1: Format persis E-Presensi BKD Pemprov Jatim (report-pegawai-log)
  const bkdLogRows = summaries.map((s, idx) =>
    buildBkdExcelRowForEmployee(
      s.employee,
      idx,
      attendanceMap[s.employee.id],
      s,
      config,
      year,
      month1To12
    )
  );

  const monthHolidayStats = getMonthHolidayStats(config.holidays, year, month1To12);

  // Sheet 2: Rekapitulasi & Predikat Kehadiran Bulanan
  const rekapRows = summaries.map((s, idx) => {
    const pred = evaluateAttendancePredicate(s);
    return {
      No: idx + 1,
      NIP: s.employee.nip,
      Nama: s.employee.nama,
      Kategori: s.employee.kategori,
      Status: s.employee.statusKepegawaian,
      Jabatan: s.employee.jabatan,
      'Hari Kerja Efektif': s.hariKerjaEfektif,
      'Libur Nasional (Bln)': monthHolidayStats.liburNasional,
      'Cuti Bersama (Bln)': monthHolidayStats.cutiBersama,
      'Total Libur (Akh. Pekan+Tgl Merah)': s.libur,
      'Hadir Tepat (V)': s.hadirTepat,
      'Terlambat (T)': s.terlambatHari,
      'Menit Terlambat': s.totalMenitTerlambat,
      'Sakit (S)': s.sakit,
      'Izin (I)': s.izin,
      'Cuti (C)': s.cuti,
      'Alpa (A/X)': s.alpa,
      'Dinas Luar (DL)': s.dinasLuar,
      'Lupa Absen (LA)': s.lupaAbsen,
      '% Kehadiran': `${s.persentaseHadir}%`,
      'Predikat Bulanan': pred.shortLabel,
      'Keterangan Predikat': pred.title,
      'Potongan TPP (%)': `${s.potonganPersen}%`,
      'Potongan TPP (Rp)': s.potonganNominalRp
    };
  });

  const wb = XLSX.utils.book_new();
  const wsBkdLog = XLSX.utils.json_to_sheet(bkdLogRows);
  wsBkdLog['!cols'] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 34 },
    { wch: 11 },
    { wch: 54 },
    { wch: 11 },
    ...Array.from({ length: days }, () => ({ wch: 52 })),
    { wch: 18 },
    { wch: 20 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 32 },
    { wch: 10 },
    { wch: 10 },
    { wch: 11 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 }
  ];
  XLSX.utils.book_append_sheet(wb, wsBkdLog, 'Log Presensi BKD');

  const wsRekap = XLSX.utils.json_to_sheet(rekapRows);
  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap & Predikat');

  if (buktiList.length > 0) {
    const buktiRows = buktiList.map((b, idx) => ({
      No: idx + 1,
      NIP: b.nip,
      Nama: b.nama,
      Kategori: b.kategoriIjin,
      'Tanggal Mulai': b.tanggalMulai,
      'Tanggal Selesai': b.tanggalSelesai,
      'Nomor Surat / SPTJM': b.nomorSurat,
      Keterangan: b.keterangan
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buktiRows), 'Bukti Izin & SPTJM');
  }

  const holidaySummaryRows = [
    {
      Kategori: 'Ringkasan Hari Kerja Bulan Berjalan',
      Tanggal: `${NAMA_BULAN_ID[month1To12 - 1] || month1To12} ${year}`,
      Hari: '-',
      Keterangan: `Total Hari: ${monthHolidayStats.totalHariBulan} | Akhir Pekan: ${monthHolidayStats.akhirPekan} | Libur Nasional: ${monthHolidayStats.liburNasional} | Cuti Bersama: ${monthHolidayStats.cutiBersama} | Libur Institusional: ${monthHolidayStats.liburInstitusional} | Hari Kerja Efektif: ${monthHolidayStats.hariKerjaEfektif}`
    },
    ...monthHolidayStats.items.map(h => {
      const dow = getDayOfWeekFromIso(h.date);
      const isWeekend = dow === 0 || dow === 6;
      return {
        Kategori: getHolidayTypeLabel(h.type),
        Tanggal: h.date,
        Hari: NAMA_HARI_SINGKAT[dow] || '-',
        Keterangan: `${h.name}${isWeekend ? ' (Bertepatan Akhir Pekan)' : ' (Memotong Hari Kerja Efektif)'}`
      };
    })
  ];
  const wsLibur = XLSX.utils.json_to_sheet(holidaySummaryRows);
  wsLibur['!cols'] = [{ wch: 30 }, { wch: 18 }, { wch: 8 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsLibur, 'Libur & Cuti Bersama');

  const bulanSlug = (NAMA_BULAN_ID[month1To12 - 1] || String(month1To12)).replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Report_Log_Presensi_BKD_${bulanSlug}_${year}.xlsx`);
};

export const exportPresensiToCSV = (
  employees: PresensiEmployeeItem[],
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>,
  config: PresensiConfig,
  year: number,
  month1To12: number
): void => {
  const days = getDaysInMonth(year, month1To12);
  const yy = String(year).slice(-2);
  const holidaySet = new Set((config.holidays || []).map(h => h.date));
  const headers = [
    'No',
    'Nip',
    'Nama',
    'Jenis',
    'Unit Kerja',
    'Jenis Shift',
    ...Array.from({ length: days }, (_, i) => `${i + 1}/${month1To12}/${yy}`),
    'Total Di Kantor (Jam)',
    'Total Terlambat (Menit)',
    'Total Alpha',
    'Persentase Hadir',
    'Predikat'
  ];

  const rows = employees.map((emp, idx) => {
    const s = calculateEmployeeMonthlySummary(emp, attendanceMap[emp.id], config, year, month1To12);
    const pred = evaluateAttendancePredicate(s);
    const shiftHari = resolveShiftHari(emp.jamKerja);
    const dayCols = Array.from({ length: days }, (_, i) => {
      const dateStr = formatDateIso(year, month1To12, i + 1);
      const dow = getDayOfWeekFromIso(dateStr);
      const isOff = dow === 0 || dow === 6 || holidaySet.has(dateStr);
      return formatBkdDailyLogCell(attendanceMap[emp.id]?.[dateStr], shiftHari, isOff);
    });
    return [
      idx + 1,
      emp.nip && emp.nip !== '-' ? `'${emp.nip}` : '-',
      emp.nama,
      formatBkdJenisPegawai(emp.statusKepegawaian),
      formatBkdUnitKerja(config),
      shiftHari,
      ...dayCols,
      s.hadirTepat * 8,
      s.totalMenitTerlambat,
      s.alpa,
      `${s.persentaseHadir}%`,
      pred.shortLabel
    ]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const bulanSlug = (NAMA_BULAN_ID[month1To12 - 1] || String(month1To12)).replace(/\s+/g, '_');
  a.download = `Report_Log_Presensi_BKD_${bulanSlug}_${year}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

export const downloadPresensiExcelTemplate = (
  employees: PresensiEmployeeItem[],
  year: number,
  month1To12: number,
  config?: PresensiConfig
): void => {
  const safeConfig: PresensiConfig = config || {
    namaInstansi: 'PEMERINTAH PROVINSI JAWA TIMUR · DINAS PENDIDIKAN',
    namaSubUnit: 'SMA NEGERI 9 SURABAYA',
    kodeUnitKerja: '10531100209',
    zonaWaktu: 'WIB',
    defaultJamMasuk: '06:45',
    defaultJamPulang: '15:15',
    defaultJamPulangJumat: '11:30',
    toleransiKeterlambatanMenit: 0,
    potonganTppPerMenitPersen: 0.05,
    potonganAlpaPersen: 2,
    tarifMakanHarian: 37000,
    kotaTandaTangan: 'Surabaya',
    ttdAtasanNama: 'TRI KURNIAWATI, M.Pd.',
    ttdAtasanNip: '197203251997032003',
    ttdAtasanJabatan: 'Kepala Sekolah SMA Negeri 9 Surabaya',
    ttdOperatorNama: 'DWI WAHYU BUDIONO, S.Sos.',
    ttdOperatorNip: '198009092014121003',
    holidays: DEFAULT_HOLIDAYS_2026
  };

  const days = getDaysInMonth(year, month1To12);
  const targetList = employees.length > 0 ? employees : [];
  const sampleRows = targetList.map((emp, idx) => {
    const sum = calculateEmployeeMonthlySummary(emp, undefined, safeConfig, year, month1To12);
    const shiftHari = resolveShiftHari(emp.jamKerja);
    const overrides: Record<number, string> = {};
    for (let d = 1; d <= days; d++) {
      const dateStr = formatDateIso(year, month1To12, d);
      const dow = getDayOfWeekFromIso(dateStr);
      if (dow === 0 || dow === 6) {
        overrides[d] = '';
      } else {
        overrides[d] = `Y SEKOLAH ${shiftHari} HARI_DINDIK datang : 06:35 SEKOLAH ${shiftHari} HARI_DINDIK pulang : 15:20`;
      }
    }
    return buildBkdExcelRowForEmployee(
      emp,
      idx,
      undefined,
      sum,
      safeConfig,
      year,
      month1To12,
      overrides
    );
  });

  const panduanRows = [
    {
      Kode: 'Y SEKOLAH 5 HARI_DINDIK datang : HH:MM SEKOLAH 5 HARI_DINDIK pulang : HH:MM',
      Keterangan: 'Hadir tepat waktu lengkap datang & pulang'
    },
    {
      Kode: 'T SEKOLAH 5 HARI_DINDIK datang : HH:MM SEKOLAH 5 HARI_DINDIK pulang : HH:MM',
      Keterangan: 'Terlambat masuk (otomatis menghitung menit keterlambatan)'
    },
    {
      Kode: 'TAP SEKOLAH 5 HARI_DINDIK datang : HH:MM',
      Keterangan: 'Tidak Absen Pulang (TAP)'
    },
    {
      Kode: 'TAD SEKOLAH 5 HARI_DINDIK pulang : HH:MM',
      Keterangan: 'Tidak Absen Datang (TAD)'
    },
    {
      Kode: 'LA Lupa Absen',
      Keterangan: 'Lupa Absen dengan SPTJM'
    },
    {
      Kode: 'DLDK-P Perjalanan Dinas Dalam Kota / DLLK Perjalanan Dinas Luar Kota Penuh / KTL Tugas Lapangan',
      Keterangan: 'Dinas Luar Penuh'
    },
    {
      Kode: 'DLDK-S / DLLK-S / KFM-S Setengah Hari',
      Keterangan: 'Dinas Luar / Force Majeur Setengah Hari'
    },
    {
      Kode: 'I Tidak Masuk Kerja Dengan Keterangan',
      Keterangan: 'Izin Resmi'
    },
    {
      Kode: 'S Tidak Masuk Kerja Karena Sakit',
      Keterangan: 'Sakit (Surat Dokter)'
    },
    {
      Kode: 'C Cuti Pegawai',
      Keterangan: 'Cuti Tahunan / Besar / Melahirkan'
    },
    {
      Kode: 'X',
      Keterangan: 'Tanpa Keterangan (Alpha)'
    },
    {
      Kode: '(Kosong)',
      Keterangan: 'Akhir pekan / Hari Libur'
    }
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Log_BKD');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(panduanRows), 'Panduan_Kode_BKD');
  const bulanSlug = (NAMA_BULAN_ID[month1To12 - 1] || String(month1To12)).replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Template_Log_Presensi_BKD_${bulanSlug}_${year}.xlsx`);
};

interface ParsedDateColHeader {
  key: string;
  colIndex: number;
  day: number;
  month: number;
  year: number;
  dateStr: string;
  isOff: boolean;
}

const MONTH_NAME_TOKEN_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  agt: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  nop: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12
};

const extractMonthYearFromTitleText = (
  text: string
): { month?: number; year?: number } => {
  const lower = text.toLowerCase();
  const yearMatch = lower.match(/\b(20\d{2})\b/);
  const foundYear = yearMatch ? Number(yearMatch[1]) : undefined;
  let foundMonth: number | undefined;
  for (const [token, mNum] of Object.entries(MONTH_NAME_TOKEN_MAP)) {
    const re = new RegExp(`\\b${token}\\b`, 'i');
    if (re.test(lower)) {
      foundMonth = mNum;
      break;
    }
  }
  if (!foundMonth) {
    const slashPeriod = lower.match(/\b(0?[1-9]|1[0-2])[\/\-](20\d{2})\b/);
    if (slashPeriod) {
      foundMonth = Number(slashPeriod[1]);
    }
  }
  return { month: foundMonth, year: foundYear };
};

const parseBkdDateHeaderKey = (
  rawCellVal: unknown,
  colIndex: number,
  fallbackYear: number,
  fallbackMonth: number
): Omit<ParsedDateColHeader, 'dateStr' | 'isOff'> | null => {
  if (rawCellVal instanceof Date && !isNaN(rawCellVal.getTime())) {
    return {
      key: rawCellVal.toISOString().slice(0, 10),
      colIndex,
      day: rawCellVal.getDate(),
      month: rawCellVal.getMonth() + 1,
      year: rawCellVal.getFullYear()
    };
  }

  const headerKey = String(rawCellVal ?? '').trim();
  if (!headerKey) return null;

  // Match d/m/yy or dd/mm/yyyy or d-m-yy
  const slashMatch = headerKey.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 2000) {
      return { key: headerKey, colIndex, day, month, year };
    }
  }

  // Match 01 Okt 2026 / 1-Nov-26 / 01 Oct 2026
  const namedMatch = headerKey.match(/^(\d{1,2})[\s\-\/]+([a-zA-Z]{3,10})(?:[\s\-\/]+(\d{2,4}))?$/);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const month = MONTH_NAME_TOKEN_MAP[namedMatch[2].toLowerCase()];
    let year = namedMatch[3] ? Number(namedMatch[3]) : fallbackYear;
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month && year >= 2000) {
      return { key: headerKey, colIndex, day, month, year };
    }
  }

  // Match ISO YYYY-MM-DD
  const isoMatch = headerKey.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return { key: headerKey, colIndex, day, month, year };
    }
  }

  // Match Excel serial date numbers (e.g. 46296 or 46296.0 = Oct 2026)
  const numericVal =
    typeof rawCellVal === 'number'
      ? rawCellVal
      : /^\d{5}(?:\.\d+)?$/.test(headerKey)
      ? Number(headerKey)
      : NaN;
  if (!isNaN(numericVal)) {
    const serial = Math.floor(numericVal);
    if (serial >= 40000 && serial <= 65000) {
      const parsed = XLSX.SSF.parse_date_code(serial);
      if (parsed && parsed.d >= 1 && parsed.m >= 1 && parsed.y >= 2000) {
        return { key: headerKey, colIndex, day: parsed.d, month: parsed.m, year: parsed.y };
      }
    }
  }

  // Fallback Tgl_01 / Tanggal 1 / simple numeric 1..31
  const tglMatch = headerKey.match(/^(?:(?:tgl|tanggal)[_\s-]*)?(\d{1,2})$/i);
  if (tglMatch) {
    const day = Number(tglMatch[1]);
    if (day >= 1 && day <= 31) {
      return { key: headerKey, colIndex, day, month: fallbackMonth, year: fallbackYear };
    }
  }

  return null;
};

const LUPA_ABSEN_REGEX =
  /\b(lupa\s*absen|lupa\s*finger|lupa\s*rekam|tidak\s*absen(?:\s*(?:datang|pulang))?|lupa\s*(?:datang|pulang)|sptjm\s*lupa)\b/i;

const parseBkdDailyCellText = (
  rawVal: string,
  dateStr: string,
  empJamKerja: string,
  config: PresensiConfig,
  isHolidayOrWeekend: boolean,
  rowKeteranganFallback?: string
): DailyPresensiRecord | null => {
  const text = rawVal.trim();
  if (!text) {
    if (isHolidayOrWeekend) {
      return {
        date: dateStr,
        status: 'LIBUR',
        keterangan: 'Libur Akhir Pekan / Resmi',
        menitTerlambat: 0,
        menitPulangAwal: 0
      };
    }
    return null;
  }

  // Extract times in Pemprov Jatim BKD format: "datang : 06:44 ... pulang : 16:11" OR "HH:MM - HH:MM"
  const datangMatch = text.match(/datang\s*:\s*(\d{1,2}[:.]\d{2})/i);
  const pulangMatch = text.match(/pulang\s*:\s*(\d{1,2}[:.]\d{2})/i);
  const rangeMatch = text.match(/(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})/);

  const rawDatang = datangMatch?.[1] || rangeMatch?.[1];
  const rawPulang = pulangMatch?.[1] || rangeMatch?.[2];
  const jamDatang = rawDatang ? normalizeTime24Wib(rawDatang.replace('.', ':'), '') || undefined : undefined;
  const jamPulang = rawPulang ? normalizeTime24Wib(rawPulang.replace('.', ':'), '') || undefined : undefined;

  const upper = text.toUpperCase();
  const firstToken = upper.split(/[\s([]+/)[0];

  let status: PresensiStatusType = 'HADIR';
  let keterangan: string | undefined;

  if (firstToken === 'L' || firstToken === 'LIBUR') {
    status = 'LIBUR';
  } else if (firstToken === 'X' || firstToken === 'A' || firstToken === 'TK' || firstToken === 'ALPA') {
    status = 'ALPA';
    keterangan = text.length > 2 ? text : 'Tanpa Keterangan (Alpha)';
  } else if (
    firstToken === 'TAP' ||
    firstToken === 'TAD' ||
    firstToken === 'LA' ||
    LUPA_ABSEN_REGEX.test(text)
  ) {
    status = 'LUPA_ABSEN';
    const isBareCode = /^(?:LA|TAP|TAD|LUPA\s*ABSEN)$/i.test(text);
    keterangan =
      isBareCode && rowKeteranganFallback?.trim()
        ? `${text} — ${rowKeteranganFallback.trim()}`
        : text;
  } else if (
    firstToken === 'DLDK-S' ||
    firstToken === 'DLLK-S' ||
    firstToken === 'KFM-S' ||
    firstToken === 'DLM'
  ) {
    status = 'DL_MASUK';
    keterangan = text;
  } else if (firstToken === 'DLP') {
    status = 'DL_PULANG';
    keterangan = text;
  } else if (
    firstToken === 'DLDK-P' ||
    firstToken === 'DLDK' ||
    firstToken === 'DLLK' ||
    firstToken === 'KTL' ||
    firstToken === 'KFM-P' ||
    firstToken === 'KFM' ||
    firstToken === 'DL'
  ) {
    status = 'DL_PENUH';
    keterangan = text;
  } else if (firstToken === 'I' || firstToken === 'IZIN') {
    status = 'IZIN';
    keterangan = text;
  } else if (firstToken === 'S' || firstToken === 'SAKIT') {
    status = 'SAKIT';
    keterangan = text;
  } else if (firstToken === 'C' || firstToken === 'CT' || firstToken === 'CUTI') {
    status = 'CUTI';
    keterangan = text;
  } else if (firstToken === 'T' || firstToken === 'TERLAMBAT') {
    status = 'TERLAMBAT';
  } else if (firstToken === 'Y' || firstToken === 'V' || firstToken === 'HADIR') {
    status = 'HADIR';
  } else if (isZeroTimeValue(jamDatang) && isZeroTimeValue(jamPulang)) {
    status = 'LUPA_ABSEN';
    keterangan = text || rowKeteranganFallback?.trim() || 'Lupa Absen';
  } else if (!jamDatang && !jamPulang && text.length >= 3) {
    // Jika sel berisi teks keterangan non-jam (bukan kode hadir/libur), catat sebagai keterangan sumber
    keterangan = text;
  }

  const isLupaAbsen = status === 'LUPA_ABSEN';
  const isNonWorking =
    status === 'LIBUR' ||
    status === 'ALPA' ||
    status === 'SAKIT' ||
    status === 'IZIN' ||
    status === 'CUTI';

  const evalLate =
    (status === 'HADIR' || status === 'TERLAMBAT') &&
    jamDatang &&
    !isZeroTimeValue(jamDatang)
      ? evaluateLatenessStatus(
          jamDatang,
          config.defaultJamMasuk,
          config.toleransiKeterlambatanMenit
        )
      : { isLate: false, netMinutesLate: 0 };

  const finalStatus: PresensiStatusType =
    (status === 'HADIR' || status === 'TERLAMBAT') &&
    jamDatang &&
    !isZeroTimeValue(jamDatang)
      ? evalLate.isLate
        ? 'TERLAMBAT'
        : 'HADIR'
      : status;

  return {
    date: dateStr,
    status: finalStatus,
    jamDatang: isLupaAbsen ? jamDatang || '00:00' : isNonWorking ? undefined : jamDatang,
    jamPulang: isLupaAbsen ? jamPulang || '00:00' : isNonWorking ? undefined : jamPulang,
    polaKerja: empJamKerja,
    menitTerlambat: isLupaAbsen || isNonWorking
      ? 0
      : finalStatus === 'TERLAMBAT'
      ? Math.max(1, evalLate.netMinutesLate || 5)
      : 0,
    menitPulangAwal:
      isLupaAbsen || isNonWorking || !jamPulang || isZeroTimeValue(jamPulang)
        ? 0
        : evaluateEarlyLeaveMinutes(jamPulang, dateStr, config),
    hasBukti:
      finalStatus === 'LUPA_ABSEN' &&
      (firstToken === 'LA' || /sptjm/i.test(text)),
    keterangan
  };
};

export const parseImportedPresensiExcel = async (
  file: File,
  existingEmployees: PresensiEmployeeItem[],
  config: PresensiConfig,
  year: number,
  month1To12: number,
  preloadedBuffer?: ArrayBuffer
): Promise<{
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  detectedYear?: number;
  detectedMonth?: number;
}> => {
  const buf = preloadedBuffer || (await file.arrayBuffer());
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) {
    return { employees: [], attendanceMap: {} };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: true
  });

  if (matrix.length === 0) {
    return { employees: [], attendanceMap: {} };
  }

  // Locate the true header row within the top 15 rows (supports BKD title/kop rows above table header)
  let headerRowIdx = 0;
  let hintYear: number | undefined;
  let hintMonth: number | undefined;

  const scanLimit = Math.min(matrix.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r] || [];
    const normalizedCells = row.map(c => String(c ?? '').trim().toLowerCase());
    const hasNama = normalizedCells.some(
      c => c === 'nama' || c === 'nama pegawai' || c === 'nama gtk' || c === 'nama lengkap'
    );
    const hasSecondary = normalizedCells.some(
      c =>
        c === 'nip' ||
        c === 'no' ||
        c === 'jenis' ||
        c === 'status' ||
        c === 'unit kerja' ||
        c === 'jenis shift'
    );
    if (hasNama && hasSecondary) {
      headerRowIdx = r;
      break;
    }
  }

  // Extract optional month/year hints from any banner rows above headerRowIdx or filename
  for (let r = 0; r < headerRowIdx; r++) {
    const lineText = (matrix[r] || []).map(c => String(c ?? '').trim()).join(' ');
    const hint = extractMonthYearFromTitleText(lineText);
    if (!hintYear && hint.year) hintYear = hint.year;
    if (!hintMonth && hint.month) hintMonth = hint.month;
  }
  if (!hintYear || !hintMonth) {
    const fileHint = extractMonthYearFromTitleText(file.name.replace(/[_-]+/g, ' '));
    if (!hintYear && fileHint.year) hintYear = fileHint.year;
    if (!hintMonth && fileHint.month) hintMonth = fileHint.month;
  }

  const fallbackYear = hintYear || year;
  const fallbackMonth = hintMonth || month1To12;

  const headerRow = matrix[headerRowIdx] || [];
  const holidaySet = new Set((config.holidays || []).map(h => h.date));
  const colIndexByName = new Map<string, number>();
  const parsedDateCols: ParsedDateColHeader[] = [];

  headerRow.forEach((rawCell, colIdx) => {
    const norm = String(rawCell ?? '').trim().toLowerCase();
    if (norm && !colIndexByName.has(norm)) {
      colIndexByName.set(norm, colIdx);
    }
    const parsedCol = parseBkdDateHeaderKey(rawCell, colIdx, fallbackYear, fallbackMonth);
    if (parsedCol) {
      const dateStr = formatDateIso(parsedCol.year, parsedCol.month, parsedCol.day);
      const dow = getDayOfWeekFromIso(dateStr);
      const isOff = dow === 0 || dow === 6 || holidaySet.has(dateStr);
      parsedDateCols.push({
        ...parsedCol,
        dateStr,
        isOff
      });
    }
  });

  const dataRows = matrix.slice(headerRowIdx + 1);
  if (dataRows.length === 0) {
    return { employees: [], attendanceMap: {} };
  }

  const findColIdx = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = colIndexByName.get(c);
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  const namaIdx = findColIdx(['nama', 'nama pegawai', 'nama gtk', 'nama lengkap']);
  const nipIdx = findColIdx(['nip', 'nip / nik', 'nuptk']);
  const jenisIdx = findColIdx(['jenis', 'status', 'status kepegawaian']);
  const shiftIdx = findColIdx(['jenis shift', 'shift']);
  const kategoriIdx = findColIdx(['kategori', 'kelompok']);
  const jabatanIdx = findColIdx(['jabatan', 'tugas']);
  const keteranganIdx = findColIdx(['keterangan', 'catatan', 'ket']);

  if (namaIdx < 0) {
    return { employees: [], attendanceMap: {} };
  }

  const detectedYear = parsedDateCols[0]?.year || hintYear;
  const detectedMonth = parsedDateCols[0]?.month || hintMonth;

  const existingByNip = new Map<string, PresensiEmployeeItem>();
  const existingByName = new Map<string, PresensiEmployeeItem>();
  existingEmployees.forEach(e => {
    const nipKey = normalizeEmployeeNipKey(e.nip);
    if (nipKey && !existingByNip.has(nipKey)) existingByNip.set(nipKey, e);
    const nameKey = normalizeEmployeeNameKey(e.nama);
    if (nameKey && !existingByName.has(nameKey)) existingByName.set(nameKey, e);
  });

  const importedEmployees: PresensiEmployeeItem[] = [];
  const importedMap: Record<string, Record<string, DailyPresensiRecord>> = {};
  const seenKeyToEmpIndex = new Map<string, number>();

  dataRows.forEach((rawRow, idx) => {
    const nama = String(rawRow[namaIdx] ?? '').trim();
    if (!nama) return;
    const lowerNama = nama.toLowerCase();
    if (
      lowerNama === 'nama' ||
      lowerNama === 'total' ||
      lowerNama === 'jumlah' ||
      lowerNama.startsWith('mengetahui') ||
      lowerNama.startsWith('kepala sekolah')
    ) {
      return;
    }

    const rawNip = nipIdx >= 0 ? String(rawRow[nipIdx] ?? '-').trim() : '-';
    const nip = rawNip.replace(/^'+/, '').trim() || '-';

    const nipKey = normalizeEmployeeNipKey(nip);
    const normName = normalizeEmployeeNameKey(nama);
    const matched =
      (nipKey ? existingByNip.get(nipKey) : undefined) ||
      (normName ? existingByName.get(normName) : undefined);

    const jenisStr = jenisIdx >= 0 ? String(rawRow[jenisIdx] ?? '').trim() : '';
    const shiftRaw = shiftIdx >= 0 ? Number(rawRow[shiftIdx] ?? 5) : 5;
    const shiftHari = shiftRaw === 6 ? 6 : 5;
    const defaultJamKerja = `${shiftHari} HK (${config.defaultJamMasuk} - ${config.defaultJamPulang})`;

    const kategoriRaw = kategoriIdx >= 0 ? String(rawRow[kategoriIdx] ?? '').toLowerCase() : '';
    const kategori: PresensiEmployeeItem['kategori'] =
      matched?.kategori ||
      (kategoriRaw.includes('tendik') ||
      kategoriRaw.includes('karyawan') ||
      kategoriRaw.includes('tu')
        ? 'Karyawan / Tendik'
        : 'Guru');

    const statusKepegawaian = jenisStr
      ? normalizeStatusKepegawaian(jenisStr)
      : matched?.statusKepegawaian || 'PNS';

    const jabatanCell = jabatanIdx >= 0 ? String(rawRow[jabatanIdx] ?? '').trim() : '';
    const jabatan =
      jabatanCell ||
      matched?.jabatan ||
      (kategori === 'Guru' ? 'Guru Mata Pelajaran' : 'Tenaga Kependidikan');

    const rowKeterangan =
      keteranganIdx >= 0 ? String(rawRow[keteranganIdx] ?? '').trim() : '';

    const candidateEmp: PresensiEmployeeItem = matched
      ? {
          ...matched,
          nama,
          nip,
          jabatan,
          kategori,
          statusKepegawaian,
          jamKerja: defaultJamKerja
        }
      : {
          id: `pres-imp-${Date.now()}-${idx}`,
          nip,
          nama,
          jabatan,
          kategori,
          statusKepegawaian,
          pangkatGolongan: '-',
          jamKerja: defaultJamKerja,
          tppNominal: inferDefaultTpp(statusKepegawaian, jabatan),
          sourceType: 'manual'
        };

    // Deduplicate against already parsed rows by id, nip, or normalized name
    const dupIdx =
      seenKeyToEmpIndex.get(`id::${candidateEmp.id}`) ??
      (nipKey ? seenKeyToEmpIndex.get(`nip::${nipKey}`) : undefined) ??
      (normName ? seenKeyToEmpIndex.get(`name::${normName}`) : undefined);

    let canonicalEmp = candidateEmp;
    if (dupIdx !== undefined) {
      canonicalEmp = {
        ...importedEmployees[dupIdx],
        ...candidateEmp,
        id: importedEmployees[dupIdx].id
      };
      importedEmployees[dupIdx] = canonicalEmp;
    } else {
      const newIdx = importedEmployees.length;
      importedEmployees.push(canonicalEmp);
      seenKeyToEmpIndex.set(`id::${canonicalEmp.id}`, newIdx);
      if (nipKey) seenKeyToEmpIndex.set(`nip::${nipKey}`, newIdx);
      if (normName) seenKeyToEmpIndex.set(`name::${normName}`, newIdx);
    }

    const empRecs: Record<string, DailyPresensiRecord> = {
      ...(importedMap[canonicalEmp.id] || {})
    };

    for (let c = 0; c < parsedDateCols.length; c++) {
      const col = parsedDateCols[c];
      const cellVal = String(rawRow[col.colIndex] ?? '').trim();
      const parsedRec = parseBkdDailyCellText(
        cellVal,
        col.dateStr,
        canonicalEmp.jamKerja,
        config,
        col.isOff,
        rowKeterangan
      );
      if (parsedRec) {
        empRecs[col.dateStr] = parsedRec;
      }
    }

    importedMap[canonicalEmp.id] = empRecs;
  });

  const deduped = deduplicatePresensiEmployees(importedEmployees, true);
  const remappedMap = remapAttendanceMapByEmployeeAliases(importedMap, deduped.idAliasMap);

  return {
    employees: deduped.employees,
    attendanceMap: remappedMap,
    detectedYear,
    detectedMonth
  };
};

// ============================================================================
// ANALISA KEPALA SEKOLAH (KS) BULANAN, PERINGKAT PEGAWAI & ACUAN NILAI SKP
// ============================================================================

export type SkpSikapRating =
  | 'Di Atas Ekspektasi'
  | 'Sesuai Ekspektasi'
  | 'Butuh Perbaikan'
  | 'Di Bawah Ekspektasi'
  | 'Belum Dinilai';

export type KsActionCategory =
  | 'Pertahankan & Apresiasi'
  | 'Pertahankan'
  | 'Tingkatkan Ketepatan Waktu'
  | 'Perlu Dinaikkan / Teguran Ringan'
  | 'Pembinaan Khusus KS'
  | 'Pelanggaran Serius / Pembinaan KS'
  | 'Lengkapi Data Presensi';

export interface SkpSikapReference {
  skpRating: SkpSikapRating;
  skorDisiplin: number;
  predikatKinerjaLabel: string;
  aspekPerilakuKerja: string;
  rekomendasiPenilaianKs: string;
  kategoriTindakan: KsActionCategory;
}

export interface RankedEmployeePresensiAnalysis {
  rank: number | null;
  hasRecordedData: boolean;
  recordedCount: number;
  summary: EmployeeMonthlyPresensiSummary;
  predicate: PresensiPredicateInfo;
  skpRef: SkpSikapReference;
  strengthPoints: string[];
  improvementPoints: string[];
}

export interface CategoryDisciplineBreakdown {
  kategori: 'Guru' | 'Karyawan / Tendik';
  totalCount: number;
  recordedCount: number;
  avgPersentaseHadir: number;
  avgSkorDisiplin: number;
  gradeACount: number;
  gradeBCount: number;
  gradeCCount: number;
  gradeDCount: number;
  gradeECount: number;
}

export interface PrincipalMonthlyAnalysisReport {
  periodeLabel: string;
  year: number;
  month: number;
  totalEmployees: number;
  recordedEmployeesCount: number;
  unrecordedEmployeesCount: number;
  avgPersentaseHadir: number;
  avgSkorDisiplin: number;
  onTimeRatioPct: number;
  totalHariKerjaEfektif: number;
  totalHadirTepat: number;
  totalTerlambatHari: number;
  totalMenitTerlambat: number;
  totalPulangAwalHari: number;
  totalMenitPulangAwal: number;
  totalAlpa: number;
  totalLupaAbsen: number;
  totalSakitIzinCuti: number;
  totalDinasLuar: number;
  totalPotonganTppRp: number;
  totalUangMakanRp: number;
  predicateDistribution: {
    grade: PresensiPredicateInfo['grade'] | 'UNRECORDED';
    label: string;
    count: number;
    pct: number;
  }[];
  skpDistribution: {
    rating: SkpSikapRating;
    count: number;
    pct: number;
  }[];
  guruStats: CategoryDisciplineBreakdown;
  tendikStats: CategoryDisciplineBreakdown;
  rankedEmployees: RankedEmployeePresensiAnalysis[];
  topPerformers: RankedEmployeePresensiAnalysis[];
  attentionRequired: RankedEmployeePresensiAnalysis[];
  dipertahankan: string[];
  ditingkatkan: string[];
  dinaikkan: string[];
  executiveSummaryNarrative: string;
}

const GRADE_RANK_WEIGHT: Record<PresensiPredicateInfo['grade'], number> = {
  A: 5,
  B: 4,
  C: 3,
  D: 2,
  E: 1
};

const countRecordedDaysInSummary = (s: EmployeeMonthlyPresensiSummary): number =>
  (s.hadirTepat || 0) +
  (s.terlambatHari || 0) +
  (s.dinasLuar || 0) +
  (s.lupaAbsen || 0) +
  (s.sakit || 0) +
  (s.izin || 0) +
  (s.cuti || 0) +
  (s.alpa || 0);

export const evaluateSkpSikapReference = (
  summary: EmployeeMonthlyPresensiSummary,
  predicate: PresensiPredicateInfo
): SkpSikapReference => {
  const recordedCount = countRecordedDaysInSummary(summary);
  if (recordedCount === 0) {
    return {
      skpRating: 'Belum Dinilai',
      skorDisiplin: 0,
      predikatKinerjaLabel: 'Menunggu Data',
      aspekPerilakuKerja: 'Belum tersedia log presensi bulanan untuk evaluasi sikap disiplin SKP.',
      rekomendasiPenilaianKs:
        'Lengkapi impor log presensi atau entri harian sebelum menetapkan pertimbangan SKP.',
      kategoriTindakan: 'Lengkapi Data Presensi'
    };
  }

  // Skor disiplin diselaraskan penuh dengan persentase kehadiran efektif;
  // jika terdapat >= 3 Alpa dalam 1 bulan (Pelanggaran Serius), gunakan skor akhir setelah penalti & batas maks. 59,9.
  const isPelanggaranSerius = Boolean(summary.pelanggaranSerius || summary.alpa >= 3);
  const fallbackPenalti = isPelanggaranSerius
    ? Math.min(40, Math.floor((summary.alpa || 0) / 3) * 15)
    : 0;
  const skorDisiplin = isPelanggaranSerius
    ? Number.isFinite(summary.skorDisiplinAkhir)
      ? Number(summary.skorDisiplinAkhir)
      : Math.max(
          0,
          Math.min(59.9, Math.round(((Number(summary.persentaseHadir) || 0) - fallbackPenalti) * 10) / 10)
        )
    : Math.max(0, Math.min(100, Math.round((Number(summary.persentaseHadir) || 0) * 10) / 10));

  if (isPelanggaranSerius) {
    return {
      skpRating: 'Di Bawah Ekspektasi',
      skorDisiplin,
      predikatKinerjaLabel: `Pelanggaran Serius · ${summary.alpa} Alpa/Bln`,
      aspekPerilakuKerja:
        `Tercatat Pelanggaran Serius (${summary.alpa} hari Alpa dalam 1 bulan). Skor disiplin dihitung ulang menjadi ${skorDisiplin} (penalti -${summary.skorPenaltiAlpaSerius ?? fallbackPenalti} poin, maks. 59,9).`,
      rekomendasiPenilaianKs:
        'Laksanakan pemanggilan resmi Kepala Sekolah, buat Berita Acara Pembinaan & Teguran Tertulis (PP 94/2021), serta turunkan acuan Perilaku Kerja SKP.',
      kategoriTindakan: 'Pelanggaran Serius / Pembinaan KS'
    };
  }

  if (predicate.grade === 'A') {
    return {
      skpRating: 'Di Atas Ekspektasi',
      skorDisiplin,
      predikatKinerjaLabel: 'Sangat Baik · Kehadiran ≥ 98%',
      aspekPerilakuKerja:
        'BerAKHLAK — Akuntabel & Komitmen Kehadiran Prima (DL & Cuti dihitung setara masuk).',
      rekomendasiPenilaianKs:
        'Layak memperoleh penilaian Perilaku Kerja Di Atas Ekspektasi & rekomendasi penghargaan keteladanan sekolah.',
      kategoriTindakan: 'Pertahankan & Apresiasi'
    };
  }

  if (predicate.grade === 'B') {
    return {
      skpRating: 'Sesuai Ekspektasi',
      skorDisiplin,
      predikatKinerjaLabel: 'Baik · Kehadiran 92–97,9%',
      aspekPerilakuKerja:
        'BerAKHLAK — Kepatuhan kehadiran & orientasi pelayanan berjalan sesuai ekspektasi pimpinan.',
      rekomendasiPenilaianKs:
        'Tetapkan acuan Perilaku Kerja SKP Sesuai Ekspektasi; dorong peningkatan kehadiran menuju predikat A (≥98%).',
      kategoriTindakan: 'Pertahankan'
    };
  }

  if (predicate.grade === 'C') {
    return {
      skpRating: 'Butuh Perbaikan',
      skorDisiplin,
      predikatKinerjaLabel: 'Cukup · Kehadiran 85–91,9%',
      aspekPerilakuKerja:
        'Persentase kehadiran perlu ditingkatkan agar selaras target kinerja unit kerja.',
      rekomendasiPenilaianKs:
        'Berikan umpan balik pembinaan berkala dalam dialog kinerja SKP agar naik ke kategori Baik (≥92%).',
      kategoriTindakan: 'Tingkatkan Ketepatan Waktu'
    };
  }

  if (predicate.grade === 'D') {
    return {
      skpRating: 'Butuh Perbaikan',
      skorDisiplin,
      predikatKinerjaLabel: 'Kurang · Kehadiran 75–84,9%',
      aspekPerilakuKerja:
        'Persentase kehadiran berada di bawah standar minimal pelayanan GTK (perlu perbaikan terukur).',
      rekomendasiPenilaianKs:
        'Sampaikan teguran lisan/tertulis terdokumentasi dan jadikan target pemulihan pada Rencana Aksi SKP bulan depan.',
      kategoriTindakan: 'Perlu Dinaikkan / Teguran Ringan'
    };
  }

  return {
    skpRating: 'Di Bawah Ekspektasi',
    skorDisiplin,
    predikatKinerjaLabel: 'Pembinaan Khusus · Kehadiran < 75%',
    aspekPerilakuKerja:
      'Persentase kehadiran di bawah 75% memengaruhi langsung nilai Sikap & Perilaku Kerja SKP.',
    rekomendasiPenilaianKs:
      'Laksanakan pemanggilan resmi Kepala Sekolah, buat Berita Acara Pembinaan Disiplin (PP 94/2021) & evaluasi langsung SKP.',
    kategoriTindakan: 'Pembinaan Khusus KS'
  };
};

const computeCategoryBreakdown = (
  kategori: 'Guru' | 'Karyawan / Tendik',
  items: RankedEmployeePresensiAnalysis[]
): CategoryDisciplineBreakdown => {
  const subset = items.filter(i => i.summary.employee.kategori === kategori);
  const recorded = subset.filter(i => i.hasRecordedData);
  const recLen = recorded.length;
  const avgPersentaseHadir =
    recLen > 0
      ? Math.round(
          (recorded.reduce((acc, i) => acc + i.summary.persentaseHadir, 0) / recLen) * 10
        ) / 10
      : 0;
  const avgSkorDisiplin =
    recLen > 0
      ? Math.round(
          (recorded.reduce((acc, i) => acc + i.skpRef.skorDisiplin, 0) / recLen) * 10
        ) / 10
      : 0;

  return {
    kategori,
    totalCount: subset.length,
    recordedCount: recLen,
    avgPersentaseHadir,
    avgSkorDisiplin,
    gradeACount: recorded.filter(i => i.predicate.grade === 'A').length,
    gradeBCount: recorded.filter(i => i.predicate.grade === 'B').length,
    gradeCCount: recorded.filter(i => i.predicate.grade === 'C').length,
    gradeDCount: recorded.filter(i => i.predicate.grade === 'D').length,
    gradeECount: recorded.filter(i => i.predicate.grade === 'E').length
  };
};

export const buildPrincipalMonthlyAttendanceAnalysis = ({
  employees,
  attendanceMap,
  config,
  year,
  month1To12,
  kategoriFilter = 'ALL'
}: {
  employees: PresensiEmployeeItem[];
  attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  config: PresensiConfig;
  year: number;
  month1To12: number;
  kategoriFilter?: 'ALL' | 'Guru' | 'Karyawan / Tendik';
}): PrincipalMonthlyAnalysisReport => {
  const bulanName = NAMA_BULAN_ID[month1To12 - 1] || String(month1To12);
  const periodeLabel = `${bulanName} ${year}`;
  const targetEmployees =
    kategoriFilter === 'ALL'
      ? employees
      : employees.filter(e => e.kategori === kategoriFilter);

  const rawItems: Omit<RankedEmployeePresensiAnalysis, 'rank'>[] = targetEmployees.map(emp => {
    const summary = calculateEmployeeMonthlySummary(
      emp,
      attendanceMap[emp.id],
      config,
      year,
      month1To12
    );
    const recordedCount = countRecordedDaysInSummary(summary);
    const hasRecordedData = recordedCount > 0;
    const predicate = evaluateAttendancePredicate(summary);
    const skpRef = evaluateSkpSikapReference(summary, predicate);

    const strengthPoints: string[] = [];
    const improvementPoints: string[] = [];

    if (!hasRecordedData) {
      improvementPoints.push('Belum memiliki data rekam presensi pada bulan terpilih.');
    } else {
      const setaraMasuk = summary.hadirTepat + summary.dinasLuar + summary.cuti;
      if (summary.alpa === 0) strengthPoints.push('0 hari tanpa keterangan (Alpa).');
      if (setaraMasuk > 0 && summary.terlambatHari === 0) {
        strengthPoints.push(
          summary.dinasLuar > 0 || summary.cuti > 0
            ? `Kehadiran efektif ${setaraMasuk} hari (Hadir ${summary.hadirTepat}${summary.dinasLuar > 0 ? ` + DL ${summary.dinasLuar}` : ''}${summary.cuti > 0 ? ` + Cuti ${summary.cuti}` : ''}) setara masuk.`
            : `Seluruh ${summary.hadirTepat} hari kehadiran masuk tepat waktu.`
        );
      } else if (
        setaraMasuk >= Math.max(1, Math.floor(summary.hariKerjaEfektif * 0.85))
      ) {
        strengthPoints.push(
          `Konsistensi hadir efektif (termasuk DL & cuti) ${setaraMasuk} dari ${summary.hariKerjaEfektif} hari efektif.`
        );
      }
      if (summary.totalMenitPulangAwal === 0 && summary.hadirTepat + summary.terlambatHari + summary.dinasLuar > 0) {
        strengthPoints.push('Tidak pernah pulang mendahului jam dinas.');
      }
      if (summary.dinasLuar > 0) {
        strengthPoints.push(`Melaksanakan ${summary.dinasLuar} hari Dinas Luar (dihitung setara masuk).`);
      }

      if (summary.pelanggaranSerius || summary.alpa >= 3) {
        const penalti = summary.skorPenaltiAlpaSerius ?? Math.min(40, Math.floor(summary.alpa / 3) * 15);
        improvementPoints.push(
          `PELANGGARAN SERIUS: ${summary.alpa} hari Alpa dalam 1 bulan (penalti skor -${penalti} poin, skor akhir ${summary.skorDisiplinAkhir ?? skpRef.skorDisiplin}, predikat E).`
        );
      } else if (summary.alpa > 0) {
        const konv = summary.izinAlpaKonversi || 0;
        improvementPoints.push(
          konv > 0
            ? `Turunkan ${summary.alpa} hari Alpa menjadi 0 hari (${konv} hari berasal dari konversi ≥3× izin/force majeur keterangan sama).`
            : `Turunkan ${summary.alpa} hari Alpa menjadi 0 hari.`
        );
      }
      if (summary.terlambatHari > 0) {
        improvementPoints.push(
          `Kurangi keterlambatan (${summary.terlambatHari} kali · akumulasi ${summary.totalMenitTerlambat} menit).`
        );
      }
      if (summary.totalMenitPulangAwal > 0) {
        improvementPoints.push(
          `Hindari pulang awal (${summary.pulangAwalHari} kali · ${summary.totalMenitPulangAwal} menit).`
        );
      }
      if (summary.lupaAbsen > 0) {
        const lupaPel = Number.isFinite(summary.lupaAbsenPelanggaranHari)
          ? Number(summary.lupaAbsenPelanggaranHari)
          : summary.lupaAbsen;
        improvementPoints.push(
          `Tingkatkan kedisiplinan rekam absen & lengkapi SPTJM (${summary.lupaAbsen} kali Lupa Absen · pelanggaran ${lupaPel} hari).`
        );
      }
      if (summary.persentaseHadir < 98 && summary.alpa === 0 && summary.terlambatHari === 0) {
        improvementPoints.push(
          `Naikkan capaian hadir efektif dari ${summary.persentaseHadir}% menuju target ≥98%.`
        );
      }
    }

    return {
      hasRecordedData,
      recordedCount,
      summary,
      predicate,
      skpRef,
      strengthPoints,
      improvementPoints
    };
  });

  // Sort strictly from Terbaik (Rank #1) -> Terburuk berdasarkan Predikat & Persentase Kehadiran, dengan data kosong di akhir
  rawItems.sort((a, b) => {
    if (a.hasRecordedData !== b.hasRecordedData) {
      return a.hasRecordedData ? -1 : 1;
    }
    if (!a.hasRecordedData && !b.hasRecordedData) {
      return a.summary.employee.nama.localeCompare(b.summary.employee.nama, 'id');
    }
    const gradeDiff = GRADE_RANK_WEIGHT[b.predicate.grade] - GRADE_RANK_WEIGHT[a.predicate.grade];
    if (gradeDiff !== 0) return gradeDiff;

    const seriousA = a.summary.pelanggaranSerius || a.summary.alpa >= 3 ? 1 : 0;
    const seriousB = b.summary.pelanggaranSerius || b.summary.alpa >= 3 ? 1 : 0;
    if (seriousA !== seriousB) return seriousA - seriousB;

    if (b.skpRef.skorDisiplin !== a.skpRef.skorDisiplin) {
      return b.skpRef.skorDisiplin - a.skpRef.skorDisiplin;
    }

    if (b.summary.persentaseHadir !== a.summary.persentaseHadir) {
      return b.summary.persentaseHadir - a.summary.persentaseHadir;
    }
    const setaraA = a.summary.hadirTepat + a.summary.dinasLuar + a.summary.cuti;
    const setaraB = b.summary.hadirTepat + b.summary.dinasLuar + b.summary.cuti;
    if (setaraB !== setaraA) return setaraB - setaraA;

    const pelA = a.summary.alpa + (a.summary.lupaAbsenPelanggaranHari ?? a.summary.lupaAbsen);
    const pelB = b.summary.alpa + (b.summary.lupaAbsenPelanggaranHari ?? b.summary.lupaAbsen);
    if (pelA !== pelB) return pelA - pelB;

    const penaltyA = a.summary.totalMenitTerlambat + a.summary.totalMenitPulangAwal;
    const penaltyB = b.summary.totalMenitTerlambat + b.summary.totalMenitPulangAwal;
    if (penaltyA !== penaltyB) return penaltyA - penaltyB;
    return a.summary.employee.nama.localeCompare(b.summary.employee.nama, 'id');
  });

  let runningRank = 0;
  const rankedEmployees: RankedEmployeePresensiAnalysis[] = rawItems.map(item => ({
    ...item,
    rank: item.hasRecordedData ? ++runningRank : null
  }));

  const recordedList = rankedEmployees.filter(i => i.hasRecordedData);
  const recordedEmployeesCount = recordedList.length;
  const unrecordedEmployeesCount = rankedEmployees.length - recordedEmployeesCount;

  const avgPersentaseHadir =
    recordedEmployeesCount > 0
      ? Math.round(
          (recordedList.reduce((acc, i) => acc + i.summary.persentaseHadir, 0) /
            recordedEmployeesCount) *
            10
        ) / 10
      : 0;

  const avgSkorDisiplin =
    recordedEmployeesCount > 0
      ? Math.round(
          (recordedList.reduce((acc, i) => acc + i.skpRef.skorDisiplin, 0) /
            recordedEmployeesCount) *
            10
        ) / 10
      : 0;

  const totalHariKerjaEfektif = recordedList.reduce((acc, i) => acc + i.summary.hariKerjaEfektif, 0);
  const totalHadirTepat = recordedList.reduce((acc, i) => acc + i.summary.hadirTepat, 0);
  const totalTerlambatHari = recordedList.reduce((acc, i) => acc + i.summary.terlambatHari, 0);
  const totalMenitTerlambat = recordedList.reduce((acc, i) => acc + i.summary.totalMenitTerlambat, 0);
  const totalPulangAwalHari = recordedList.reduce((acc, i) => acc + i.summary.pulangAwalHari, 0);
  const totalMenitPulangAwal = recordedList.reduce(
    (acc, i) => acc + i.summary.totalMenitPulangAwal,
    0
  );
  const totalAlpa = recordedList.reduce((acc, i) => acc + i.summary.alpa, 0);
  const totalLupaAbsen = recordedList.reduce((acc, i) => acc + i.summary.lupaAbsen, 0);
  const totalSakitIzinCuti = recordedList.reduce(
    (acc, i) => acc + i.summary.sakit + i.summary.izin + i.summary.cuti,
    0
  );
  const totalDinasLuar = recordedList.reduce((acc, i) => acc + i.summary.dinasLuar, 0);
  const totalPotonganTppRp = recordedList.reduce((acc, i) => acc + i.summary.potonganNominalRp, 0);
  const totalUangMakanRp = recordedList.reduce((acc, i) => acc + i.summary.uangMakanRp, 0);

  const onTimeRatioPct =
    totalHariKerjaEfektif > 0
      ? Math.round(((totalHadirTepat + totalDinasLuar) / totalHariKerjaEfektif) * 1000) / 10
      : 0;

  const denomPct = Math.max(1, rankedEmployees.length);
  const predicateDistribution: PrincipalMonthlyAnalysisReport['predicateDistribution'] = [
    ...PRESENSI_PREDICATE_SCALE.map(scale => {
      const count = recordedList.filter(i => i.predicate.grade === scale.grade).length;
      return {
        grade: scale.grade,
        label: scale.label,
        count,
        pct: Math.round((count / denomPct) * 1000) / 10
      };
    }),
    ...(unrecordedEmployeesCount > 0
      ? [
          {
            grade: 'UNRECORDED' as const,
            label: 'Belum Ada Data',
            count: unrecordedEmployeesCount,
            pct: Math.round((unrecordedEmployeesCount / denomPct) * 1000) / 10
          }
        ]
      : [])
  ];

  const skpLevels: SkpSikapRating[] = [
    'Di Atas Ekspektasi',
    'Sesuai Ekspektasi',
    'Butuh Perbaikan',
    'Di Bawah Ekspektasi',
    'Belum Dinilai'
  ];
  const skpDistribution = skpLevels
    .map(rating => {
      const count = rankedEmployees.filter(i => i.skpRef.skpRating === rating).length;
      return {
        rating,
        count,
        pct: Math.round((count / denomPct) * 1000) / 10
      };
    })
    .filter(item => item.rating !== 'Belum Dinilai' || item.count > 0);

  const guruStats = computeCategoryBreakdown('Guru', rankedEmployees);
  const tendikStats = computeCategoryBreakdown('Karyawan / Tendik', rankedEmployees);

  const topPerformers = recordedList.slice(0, 5);
  const attentionRequired = [...recordedList]
    .reverse()
    .filter(
      i =>
        i.summary.pelanggaranSerius ||
        i.predicate.grade === 'E' ||
        i.predicate.grade === 'D' ||
        i.predicate.grade === 'C' ||
        i.summary.alpa > 0 ||
        i.summary.totalMenitTerlambat >= 30 ||
        i.summary.lupaAbsen >= 2
    )
    .slice(0, 8);

  // Build data-driven 3 pillars for KS decision making
  const dipertahankan: string[] = [];
  const ditingkatkan: string[] = [];
  const dinaikkan: string[] = [];

  if (recordedEmployeesCount === 0) {
    dipertahankan.push(
      `Belum ada catatan log presensi aktif untuk periode ${periodeLabel}; daftar GTK (${rankedEmployees.length} orang) siap dievaluasi setelah data masuk.`
    );
    ditingkatkan.push(
      'Ketertiban pengumpulan/impor file Excel Log E-Presensi BKD di akhir bulan agar monitoring KS berjalan presisi.'
    );
    dinaikkan.push(
      'Cakupan pencatatan presensi bulanan dari 0% menuju 100% seluruh GTK aktif.'
    );
  } else {
    const gradeACount = recordedList.filter(i => i.predicate.grade === 'A').length;
    const gradeBCount = recordedList.filter(i => i.predicate.grade === 'B').length;
    const zeroAlpaCount = recordedList.filter(i => i.summary.alpa === 0).length;
    const zeroLateCount = recordedList.filter(
      i => i.summary.terlambatHari === 0 && i.summary.totalMenitPulangAwal === 0
    ).length;

    if (gradeACount > 0) {
      const topNames = recordedList
        .filter(i => i.predicate.grade === 'A')
        .slice(0, 3)
        .map(i => i.summary.employee.nama)
        .join(', ');
      dipertahankan.push(
        `Teladan Predikat Sangat Baik (A): ${gradeACount} dari ${recordedEmployeesCount} GTK (${Math.round(
          (gradeACount / recordedEmployeesCount) * 100
        )}%) mencapai kepatuhan prima (${topNames}${gradeACount > 3 ? ', dll.' : ''}) — acuan Perilaku SKP Di Atas Ekspektasi.`
      );
    } else if (gradeBCount > 0) {
      dipertahankan.push(
        `Stabilitas Standar BKD: ${gradeBCount} GTK telah memenuhi predikat Baik (B) tanpa hari Alpa.`
      );
    }

    dipertahankan.push(
      `Kedisiplinan Bebas Alpa: ${zeroAlpaCount} dari ${recordedEmployeesCount} GTK (${Math.round(
        (zeroAlpaCount / recordedEmployeesCount) * 100
      )}%) tercatat 0 hari Tanpa Keterangan sepanjang ${periodeLabel}.`
    );

    if (zeroLateCount > 0) {
      dipertahankan.push(
        `Ketepatan Jam Datang & Pulang: ${zeroLateCount} GTK menjaga catatan bersih (0 menit terlambat dan 0 menit pulang awal) dengan rasio tepat waktu sekolah ${onTimeRatioPct}%.`
      );
    }

    if (guruStats.recordedCount > 0 && tendikStats.recordedCount > 0) {
      const stronger =
        guruStats.avgPersentaseHadir >= tendikStats.avgPersentaseHadir ? guruStats : tendikStats;
      dipertahankan.push(
        `Performa Unit ${stronger.kategori} terjaga solid dengan rata-rata kehadiran ${stronger.avgPersentaseHadir}% (Skor Disiplin ${stronger.avgSkorDisiplin}/100).`
      );
    }

    // Hal yang perlu DITINGKATKAN
    const lateEmployees = recordedList.filter(i => i.summary.terlambatHari > 0);
    if (lateEmployees.length > 0) {
      const topLateNames = [...lateEmployees]
        .sort((a, b) => b.summary.totalMenitTerlambat - a.summary.totalMenitTerlambat)
        .slice(0, 3)
        .map(i => `${i.summary.employee.nama} (${i.summary.totalMenitTerlambat}m)`)
        .join(', ');
      ditingkatkan.push(
        `Ketepatan Jam Datang Pagi: ${lateEmployees.length} GTK tercatat terlambat (${totalTerlambatHari} kejadian · total ${totalMenitTerlambat} menit; fokus pembinaan: ${topLateNames}).`
      );
    } else {
      ditingkatkan.push(
        'Konsistensi datang sebelum batas toleransi pukul 06:45 WIB dipertahankan dan ditingkatkan menjadi budaya datang lebih awal pada hari Senin & upacara.'
      );
    }

    const earlyLeaveEmployees = recordedList.filter(i => i.summary.totalMenitPulangAwal > 0);
    if (earlyLeaveEmployees.length > 0) {
      ditingkatkan.push(
        `Kepatuhan Jam Pulang Kerja: ${earlyLeaveEmployees.length} GTK memiliki akumulasi ${totalMenitPulangAwal} menit pulang mendahului jadwal (${totalPulangAwalHari} hari) yang berpotensi memotong nilai kedisiplinan.`
      );
    }

    if (totalLupaAbsen > 0) {
      const laEmps = recordedList.filter(i => i.summary.lupaAbsen > 0).length;
      ditingkatkan.push(
        `Kedisiplinan Rekam Wajah/Finger: ${totalLupaAbsen} kejadian Lupa Absen (jam 00:00) pada ${laEmps} GTK — perlu ketertiban rekam datang/pulang dan kelengkapan berkas SPTJM.`
      );
    }

    const nearTopGrade = recordedList.filter(i => i.predicate.grade === 'B').length;
    if (nearTopGrade > 0) {
      ditingkatkan.push(
        `Konversi Predikat Baik (B) ke Sangat Baik (A): ${nearTopGrade} GTK hanya terpaut pengurangan menit keterlambatan atau ketepatan rekam presensi untuk menembus kategori Teladan SKP.`
      );
    }

    // Hal yang perlu DINAIKKAN
    if (avgPersentaseHadir < 98) {
      const gap = Math.round((98 - avgPersentaseHadir) * 10) / 10;
      dinaikkan.push(
        `Rata-rata Capaian Kehadiran Sekolah perlu dinaikkan sebesar +${gap} poin dari ${avgPersentaseHadir}% menuju standar prima ≥98%.`
      );
    } else {
      dinaikkan.push(
        `Pertahankan puncak capaian sekolah (${avgPersentaseHadir}%) dan naikkan persentase GTK berpredikat Sangat Baik (A) agar melampaui 75% dari total pegawai.`
      );
    }

    const gradeCDCount = recordedList.filter(
      i => i.predicate.grade === 'C' || i.predicate.grade === 'D'
    ).length;
    const gradeECount = recordedList.filter(i => i.predicate.grade === 'E').length;
    if (gradeECount > 0 || gradeCDCount > 0) {
      const urgentNames = recordedList
        .filter(i => i.predicate.grade === 'E' || i.predicate.grade === 'D')
        .slice(-3)
        .reverse()
        .map(i => `${i.summary.employee.nama} (${i.predicate.grade})`)
        .join(', ');
      dinaikkan.push(
        `Pemulihan Predikat Kinerja SKP: ${gradeECount} GTK berpredikat Pembinaan Khusus (E) dan ${gradeCDCount} GTK predikat C/D wajib dinaikkan minimal ke Baik (B)${
          urgentNames ? ` — prioritas: ${urgentNames}` : ''
        }.`
      );
    }

    if (totalAlpa > 0) {
      const alpaEmps = recordedList.filter(i => i.summary.alpa > 0);
      dinaikkan.push(
        `Target Zero Alpa (Tanpa Keterangan): Turunkan ${totalAlpa} hari Alpa pada ${alpaEmps.length} GTK menjadi 0 hari dengan memperketat verifikasi izin/sakit/dinas sebelum akhir bulan.`
      );
    }

    if (totalPotonganTppRp > 0) {
      dinaikkan.push(
        `Efisiensi Kesejahteraan/TPP: Tekan akumulasi potongan keterlambatan & Alpa (saat ini estimasi potongan Rp ${totalPotonganTppRp.toLocaleString(
          'id-ID'
        )}) menuju Rp 0 melalui perbaikan ketepatan waktu harian.`
      );
    }

    if (unrecordedEmployeesCount > 0) {
      dinaikkan.push(
        `Kelengkapan Data Pegawai: Masih terdapat ${unrecordedEmployeesCount} GTK tanpa catatan presensi periode ${periodeLabel} yang perlu dilengkapi datanya agar penilaian SKP menyeluruh.`
      );
    }
  }

  const bestSummary = rankedEmployees.find(r => r.hasRecordedData);
  const worstSummary = [...rankedEmployees].reverse().find(r => r.hasRecordedData);
  const executiveSummaryNarrative =
    recordedEmployeesCount === 0
      ? `Pada periode ${periodeLabel}, belum terdapat catatan log kehadiran yang terekam untuk ${rankedEmployees.length} GTK. Kepala Sekolah disarankan mengarahkan operator untuk mengimpor log E-Presensi BKD agar peringkat disiplin dan acuan nilai Perilaku Kerja SKP dapat ditetapkan secara objektif.`
      : `Berdasarkan rekapitulasi presensi ${periodeLabel} terhadap ${recordedEmployeesCount} GTK tercatat (dari total ${rankedEmployees.length} GTK), rata-rata tingkat kehadiran sekolah mencapai ${avgPersentaseHadir}% dengan Indeks Disiplin SKP sebesar ${avgSkorDisiplin}/100. Sebanyak ${
          recordedList.filter(i => i.skpRef.skpRating === 'Di Atas Ekspektasi').length
        } GTK berhak atas acuan Perilaku Kerja "Di Atas Ekspektasi" (Predikat A), ${
          recordedList.filter(i => i.skpRef.skpRating === 'Sesuai Ekspektasi').length
        } GTK "Sesuai Ekspektasi" (Predikat B), dan ${
          recordedList.filter(
            i =>
              i.skpRef.skpRating === 'Butuh Perbaikan' ||
              i.skpRef.skpRating === 'Di Bawah Ekspektasi'
          ).length
        } GTK memerlukan perbaikan atau pembinaan langsung Kepala Sekolah. Peringkat #1 Terbaik diraih oleh ${
          bestSummary?.summary.employee.nama || '-'
        } (${bestSummary?.summary.persentaseHadir ?? 0}% · Predikat ${bestSummary?.predicate.grade || '-'}), sedangkan perhatian pembinaan paling prioritas tertuju pada ${
          worstSummary?.summary.employee.nama || '-'
        } (${worstSummary?.summary.persentaseHadir ?? 0}% · Predikat ${worstSummary?.predicate.grade || '-'}).`;

  return {
    periodeLabel,
    year,
    month: month1To12,
    totalEmployees: rankedEmployees.length,
    recordedEmployeesCount,
    unrecordedEmployeesCount,
    avgPersentaseHadir,
    avgSkorDisiplin,
    onTimeRatioPct,
    totalHariKerjaEfektif,
    totalHadirTepat,
    totalTerlambatHari,
    totalMenitTerlambat,
    totalPulangAwalHari,
    totalMenitPulangAwal,
    totalAlpa,
    totalLupaAbsen,
    totalSakitIzinCuti,
    totalDinasLuar,
    totalPotonganTppRp,
    totalUangMakanRp,
    predicateDistribution,
    skpDistribution,
    guruStats,
    tendikStats,
    rankedEmployees,
    topPerformers,
    attentionRequired,
    dipertahankan,
    ditingkatkan,
    dinaikkan,
    executiveSummaryNarrative
  };
};

export const exportPresensiKsAnalysisToExcel = (
  report: PrincipalMonthlyAnalysisReport,
  config: PresensiConfig
): void => {
  const wb = XLSX.utils.book_new();

  const rankingRows = report.rankedEmployees.map((item, idx) => ({
    Peringkat: item.rank ?? 'Belum Ada Data',
    'Urut Tampil': idx + 1,
    NIP: item.summary.employee.nip,
    Nama: item.summary.employee.nama,
    Kategori: item.summary.employee.kategori,
    Status: item.summary.employee.statusKepegawaian,
    Jabatan: item.summary.employee.jabatan,
    'Hari Efektif': item.summary.hariKerjaEfektif,
    'Hadir Tepat (V)': item.summary.hadirTepat,
    'Terlambat (Hari)': item.summary.terlambatHari,
    'Terlambat (Menit)': item.summary.totalMenitTerlambat,
    'Pulang Awal (Menit)': item.summary.totalMenitPulangAwal,
    'Dinas Luar': item.summary.dinasLuar,
    'Lupa Absen': item.summary.lupaAbsen,
    'Sakit/Izin/Cuti': item.summary.sakit + item.summary.izin + item.summary.cuti,
    'Alpa (A)': item.summary.alpa,
    'Capaian (%)': `${item.summary.persentaseHadir}%`,
    'Predikat (A-E)': `${item.predicate.grade} - ${item.predicate.label}`,
    'Skor Disiplin SKP': item.skpRef.skorDisiplin,
    'Acuan Nilai Sikap / Perilaku SKP': item.skpRef.skpRating,
    'Tindak Lanjut KS': item.skpRef.kategoriTindakan,
    'Catatan Pembinaan / Apresiasi KS':
      item.improvementPoints.length > 0
        ? item.improvementPoints.join('; ')
        : item.strengthPoints.join('; ')
  }));

  const wsRank = XLSX.utils.json_to_sheet(rankingRows);
  XLSX.utils.book_append_sheet(wb, wsRank, 'Peringkat_&_Acuan_SKP');

  const strategyRows = [
    ...report.dipertahankan.map((txt, i) => ({
      Pilar: '1. PERLU DIPERTAHANKAN',
      No: i + 1,
      Uraian: txt
    })),
    ...report.ditingkatkan.map((txt, i) => ({
      Pilar: '2. PERLU DITINGKATKAN',
      No: i + 1,
      Uraian: txt
    })),
    ...report.dinaikkan.map((txt, i) => ({
      Pilar: '3. PERLU DINAIKKAN',
      No: i + 1,
      Uraian: txt
    }))
  ];
  const wsStrategy = XLSX.utils.json_to_sheet([
    {
      Pilar: 'RINGKASAN EKSEKUTIF KS',
      No: 0,
      Uraian: `${config.namaSubUnit} · Periode ${report.periodeLabel} · ${report.executiveSummaryNarrative}`
    },
    ...strategyRows
  ]);
  XLSX.utils.book_append_sheet(wb, wsStrategy, 'Rekomendasi_Strategis_KS');

  const slug = report.periodeLabel.replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Analisa_Kehadiran_KS_SKP_${slug}.xlsx`);
};

