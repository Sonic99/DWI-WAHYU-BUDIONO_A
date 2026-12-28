import * as XLSX from 'xlsx';
import { PresensiHolidayItem, Siswa } from '../types';
import {
  DEFAULT_HOLIDAYS_2026,
  formatDateIso,
  getDayOfWeekFromIso,
  getDaysInMonth,
  getHolidayTypeLabel,
  getMonthHolidayStats,
  mergeOfficialHolidays2026,
  NAMA_BULAN_ID,
  NAMA_HARI_SINGKAT
} from './presensiBkd';
import { getStoredPresensiSiswaQrLogs, PresensiSiswaQrRecord } from './kartuPelajarBridge';

export type PresensiSiswaStatus =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'SAKIT'
  | 'IZIN'
  | 'DISPENSASI'
  | 'ALPA'
  | 'LIBUR';

export type BkFollowUpStatus =
  | 'belum_ditangani'
  | 'konseling_bk'
  | 'panggilan_ortu'
  | 'home_visit'
  | 'surat_perjanjian'
  | 'selesai';

export type BkRiskLevel = 'AMAN' | 'PANTAU' | 'PERINGATAN' | 'KRITIS';

export interface DailyPresensiSiswaRecord {
  status: PresensiSiswaStatus;
  jamMasuk?: string;
  keterangan?: string;
  sumber?: 'manual' | 'scan_qr' | 'libur_otomatis';
  updatedAt?: string;
}

export interface BkFollowUpRecord {
  siswaId: string;
  monthKey: string; // YYYY-MM
  status: BkFollowUpStatus;
  catatanBk: string;
  tindakLanjutWali?: string;
  tanggalTindakLanjut?: string;
  petugasBk?: string;
  updatedAt: string;
}

export interface PresensiSiswaThresholds {
  alpaPantau: number; // default 1
  alpaSp1: number; // default 3 (Panggilan Ortu / SP1)
  alpaSp2: number; // default 5 (Konferensi Kasus / SP2)
  alpaSp3: number; // default 8 (Tindak Lanjut Berat / SP3)
  terlambatWarn: number; // default 3
  sakitHomeVisit: number; // default 4
  minKehadiranPct: number; // default 90
}

export interface PresensiSiswaConfig {
  holidays: PresensiHolidayItem[];
  thresholds: PresensiSiswaThresholds;
  jamMasukBatas: string;
  namaGuruBk: string;
  nipGuruBk: string;
  namaWakaKesiswaan: string;
  nipWakaKesiswaan: string;
  updatedAt: string;
}

export interface StudentMonthlySummary {
  siswa: Siswa;
  rombel: string;
  tingkat: string;
  totalHariBulan: number;
  hariEfektif: number;
  liburNasionalCount: number;
  cutiBersamaCount: number;
  hadir: number;
  terlambat: number;
  sakit: number;
  izin: number;
  dispensasi: number;
  alpa: number;
  belumDiisi: number;
  totalHadirEfektif: number; // HADIR + TERLAMBAT + DISPENSASI
  totalTidakHadir: number; // SAKIT + IZIN + ALPA
  persentaseHadir: number;
  riskLevel: BkRiskLevel;
  riskReasons: string[];
  rekomendasiBk: string;
}

export const STORAGE_KEYS_PRESENSI_SISWA = {
  MAP: 'sip_tu_presensi_siswa_map_v1',
  BK: 'sip_tu_presensi_siswa_bk_v1',
  CONFIG: 'sip_tu_presensi_siswa_cfg_v1'
};

export const STATUS_SISWA_META: Record<
  PresensiSiswaStatus,
  {
    code: string;
    label: string;
    shortLabel: string;
    cellBg: string;
    cellText: string;
    badgeCls: string;
  }
> = {
  HADIR: {
    code: 'H',
    label: 'Hadir Tepat Waktu',
    shortLabel: 'Hadir',
    cellBg: 'bg-emerald-50/90',
    cellText: 'text-emerald-800',
    badgeCls: 'bg-emerald-600 text-white'
  },
  TERLAMBAT: {
    code: 'T',
    label: 'Terlambat Masuk',
    shortLabel: 'Telat',
    cellBg: 'bg-amber-50',
    cellText: 'text-amber-800',
    badgeCls: 'bg-amber-500 text-white'
  },
  SAKIT: {
    code: 'S',
    label: 'Sakit (Surat Ortu/Dokter)',
    shortLabel: 'Sakit',
    cellBg: 'bg-sky-50',
    cellText: 'text-sky-800',
    badgeCls: 'bg-sky-600 text-white'
  },
  IZIN: {
    code: 'I',
    label: 'Izin Kepentingan Keluarga',
    shortLabel: 'Izin',
    cellBg: 'bg-indigo-50',
    cellText: 'text-indigo-800',
    badgeCls: 'bg-indigo-600 text-white'
  },
  DISPENSASI: {
    code: 'D',
    label: 'Dispensasi / Tugas Sekolah',
    shortLabel: 'Dispen',
    cellBg: 'bg-teal-50',
    cellText: 'text-teal-800',
    badgeCls: 'bg-teal-600 text-white'
  },
  ALPA: {
    code: 'A',
    label: 'Tanpa Keterangan (Alpa / TK)',
    shortLabel: 'Alpa',
    cellBg: 'bg-rose-100/90',
    cellText: 'text-rose-800',
    badgeCls: 'bg-rose-600 text-white'
  },
  LIBUR: {
    code: 'L',
    label: 'Libur Nasional / Cuti Bersama / Akhir Pekan',
    shortLabel: 'Libur',
    cellBg: 'bg-slate-100',
    cellText: 'text-slate-400',
    badgeCls: 'bg-slate-400 text-white'
  }
};

export const BK_FOLLOWUP_META: Record<
  BkFollowUpStatus,
  { label: string; badgeCls: string }
> = {
  belum_ditangani: {
    label: 'Belum Ditangani',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-300'
  },
  konseling_bk: {
    label: 'Konseling BK',
    badgeCls: 'bg-sky-50 text-sky-800 border-sky-300'
  },
  panggilan_ortu: {
    label: 'Panggilan Ortu',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-300'
  },
  home_visit: {
    label: 'Home Visit',
    badgeCls: 'bg-indigo-50 text-indigo-800 border-indigo-300'
  },
  surat_perjanjian: {
    label: 'Perjanjian / SP1–SP3',
    badgeCls: 'bg-rose-50 text-rose-800 border-rose-300'
  },
  selesai: {
    label: 'Selesai / Membaik',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-300'
  }
};

export const BK_RISK_META: Record<
  BkRiskLevel,
  { label: string; badgeCls: string; rowBg: string }
> = {
  AMAN: {
    label: 'Aman / Tertib',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    rowBg: ''
  },
  PANTAU: {
    label: 'Perlu Pantauan',
    badgeCls: 'bg-sky-50 text-sky-800 border-sky-300',
    rowBg: 'bg-sky-50/35'
  },
  PERINGATAN: {
    label: 'Peringatan BK (SP1)',
    badgeCls: 'bg-amber-50 text-amber-900 border-amber-300',
    rowBg: 'bg-amber-50/45'
  },
  KRITIS: {
    label: 'Kritis / Panggilan Ortu (SP2–SP3)',
    badgeCls: 'bg-rose-50 text-rose-900 border-rose-300',
    rowBg: 'bg-rose-50/55'
  }
};

export const DEFAULT_THRESHOLDS: PresensiSiswaThresholds = {
  alpaPantau: 1,
  alpaSp1: 3,
  alpaSp2: 5,
  alpaSp3: 8,
  terlambatWarn: 3,
  sakitHomeVisit: 4,
  minKehadiranPct: 90
};

export const buildDefaultPresensiSiswaConfig = (): PresensiSiswaConfig => ({
  holidays: DEFAULT_HOLIDAYS_2026.map(h => ({ ...h })),
  thresholds: { ...DEFAULT_THRESHOLDS },
  jamMasukBatas: '07:00',
  namaGuruBk: '',
  nipGuruBk: '',
  namaWakaKesiswaan: '',
  nipWakaKesiswaan: '',
  updatedAt: new Date().toISOString()
});

export type PresensiSiswaMap = Record<string, Record<string, DailyPresensiSiswaRecord>>;
export type PresensiSiswaBkMap = Record<string, BkFollowUpRecord>; // key: `${monthKey}__${siswaId}`

export const getBkKey = (monthKey: string, siswaId: string): string =>
  `${monthKey}__${siswaId}`;

export const getStoredPresensiSiswaConfig = (): PresensiSiswaConfig => {
  const base = buildDefaultPresensiSiswaConfig();
  if (typeof window === 'undefined') return base;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS_PRESENSI_SISWA.CONFIG);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PresensiSiswaConfig>;
    const mergedHolidays = Array.isArray(parsed.holidays) && parsed.holidays.length > 0
      ? mergeOfficialHolidays2026(parsed.holidays).merged
      : base.holidays;
    return {
      ...base,
      ...parsed,
      holidays: mergedHolidays,
      thresholds: {
        ...DEFAULT_THRESHOLDS,
        ...(parsed.thresholds || {})
      }
    };
  } catch {
    return base;
  }
};

export const saveStoredPresensiSiswaConfig = (cfg: PresensiSiswaConfig): void => {
  if (typeof window === 'undefined') return;
  try {
    const stamped: PresensiSiswaConfig = {
      ...cfg,
      updatedAt: new Date().toISOString()
    };
    window.localStorage.setItem(STORAGE_KEYS_PRESENSI_SISWA.CONFIG, JSON.stringify(stamped));
    window.dispatchEvent(new CustomEvent('sman9_presensi_siswa_updated'));
  } catch {
    // ignore storage quota errors
  }
};

export const getStoredPresensiSiswaMap = (): PresensiSiswaMap => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS_PRESENSI_SISWA.MAP);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PresensiSiswaMap) : {};
  } catch {
    return {};
  }
};

export const saveStoredPresensiSiswaMap = (map: PresensiSiswaMap): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS_PRESENSI_SISWA.MAP, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('sman9_presensi_siswa_updated'));
  } catch {
    // ignore storage quota errors
  }
};

export const getStoredPresensiSiswaBkMap = (): PresensiSiswaBkMap => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS_PRESENSI_SISWA.BK);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PresensiSiswaBkMap) : {};
  } catch {
    return {};
  }
};

export const saveStoredPresensiSiswaBkMap = (map: PresensiSiswaBkMap): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS_PRESENSI_SISWA.BK, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('sman9_presensi_siswa_updated'));
  } catch {
    // ignore storage quota errors
  }
};

export const cycleStudentStatus = (current?: PresensiSiswaStatus): PresensiSiswaStatus => {
  const order: PresensiSiswaStatus[] = [
    'HADIR',
    'TERLAMBAT',
    'SAKIT',
    'IZIN',
    'DISPENSASI',
    'ALPA'
  ];
  if (!current || current === 'LIBUR') return 'HADIR';
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
};

export const detectTingkatLabel = (kelasRaw?: string): string => {
  const k = (kelasRaw || '').trim().toUpperCase();
  if (k.startsWith('XII') || k.startsWith('12')) return 'XII';
  if (k.startsWith('XI') || k.startsWith('11')) return 'XI';
  return 'X';
};

export const evaluateBkRisk = (
  counts: {
    alpa: number;
    terlambat: number;
    sakit: number;
    izin: number;
    persentaseHadir: number;
    totalRecorded: number;
  },
  thresholds: PresensiSiswaThresholds
): { level: BkRiskLevel; reasons: string[]; rekomendasi: string } => {
  const reasons: string[] = [];
  let level: BkRiskLevel = 'AMAN';
  const rank: Record<BkRiskLevel, number> = {
    AMAN: 0,
    PANTAU: 1,
    PERINGATAN: 2,
    KRITIS: 3
  };
  const upgrade = (cur: BkRiskLevel, next: BkRiskLevel): BkRiskLevel =>
    rank[next] > rank[cur] ? next : cur;

  if (counts.alpa >= thresholds.alpaSp3) {
    level = upgrade(level, 'KRITIS');
    reasons.push(`Alpa ${counts.alpa} hari (≥ ${thresholds.alpaSp3}: batas SP3)`);
  } else if (counts.alpa >= thresholds.alpaSp2) {
    level = upgrade(level, 'KRITIS');
    reasons.push(`Alpa ${counts.alpa} hari (≥ ${thresholds.alpaSp2}: batas SP2)`);
  } else if (counts.alpa >= thresholds.alpaSp1) {
    level = upgrade(level, 'PERINGATAN');
    reasons.push(`Alpa ${counts.alpa} hari (≥ ${thresholds.alpaSp1}: batas SP1)`);
  } else if (counts.alpa >= thresholds.alpaPantau) {
    level = upgrade(level, 'PANTAU');
    reasons.push(`Alpa ${counts.alpa} hari`);
  }

  if (counts.terlambat >= thresholds.terlambatWarn * 2) {
    level = upgrade(level, 'PERINGATAN');
    reasons.push(`Terlambat berulang ${counts.terlambat}×`);
  } else if (counts.terlambat >= thresholds.terlambatWarn) {
    level = upgrade(level, 'PANTAU');
    reasons.push(`Terlambat ${counts.terlambat}× (≥ ${thresholds.terlambatWarn})`);
  }

  if (counts.sakit >= thresholds.sakitHomeVisit) {
    level = upgrade(level, 'PERINGATAN');
    reasons.push(`Sakit ${counts.sakit} hari (cek kesehatan / home visit)`);
  }

  if (counts.totalRecorded > 0 && counts.persentaseHadir < thresholds.minKehadiranPct) {
    level = upgrade(
      level,
      counts.persentaseHadir < thresholds.minKehadiranPct - 10 ? 'KRITIS' : 'PERINGATAN'
    );
    reasons.push(`Kehadiran ${counts.persentaseHadir.toFixed(1)}% (< ${thresholds.minKehadiranPct}%)`);
  }

  let rekomendasi = 'Pertahankan kedisiplinan dan kehadiran baik.';
  if (level === 'KRITIS') {
    rekomendasi =
      counts.alpa >= thresholds.alpaSp3
        ? 'Konferensi kasus bersama Kepala Sekolah, Waka Kesiswaan, Wali Kelas, & Orang Tua (SP3 / Surat Perjanjian).'
        : 'Pemanggilan orang tua/wali resmi, konseling mendalam BK, dan pertimbangan SP2 / Home Visit.';
  } else if (level === 'PERINGATAN') {
    rekomendasi =
      counts.sakit >= thresholds.sakitHomeVisit && counts.alpa < thresholds.alpaSp1
        ? 'Konfirmasi wali murid & jadwalkan Home Visit / koordinasi UKS terkait kondisi kesehatan siswa.'
        : 'Sesi konseling BK terjadwal, pemberitahuan ke orang tua, serta surat peringatan pembinaan (SP1).';
  } else if (level === 'PANTAU') {
    rekomendasi = 'Koordinasi ringan Wali Kelas & BK untuk mengetahui kendala kehadiran atau keterlambatan.';
  }

  return { level, reasons, rekomendasi };
};

export const calculateStudentMonthlySummary = (
  siswa: Siswa,
  monthMap: Record<string, DailyPresensiSiswaRecord> | undefined,
  year: number,
  month1To12: number,
  config: PresensiSiswaConfig
): StudentMonthlySummary => {
  const rombel = siswa.rombelSaatIni || siswa.kelas || '-';
  const tingkat = detectTingkatLabel(rombel);
  const holidayStats = getMonthHolidayStats(config.holidays, year, month1To12);
  const holidayByDate = new Map<string, PresensiHolidayItem>();
  holidayStats.items.forEach(h => holidayByDate.set(h.date, h));

  let hadir = 0;
  let terlambat = 0;
  let sakit = 0;
  let izin = 0;
  let dispensasi = 0;
  let alpa = 0;
  let belumDiisi = 0;

  for (let day = 1; day <= holidayStats.totalHariBulan; day++) {
    const iso = formatDateIso(year, month1To12, day);
    const dow = getDayOfWeekFromIso(iso);
    const isWeekend = dow === 0 || dow === 6;
    if (isWeekend || holidayByDate.has(iso)) continue;

    const rec = monthMap?.[iso];
    if (!rec) {
      belumDiisi++;
      continue;
    }
    switch (rec.status) {
      case 'HADIR':
        hadir++;
        break;
      case 'TERLAMBAT':
        terlambat++;
        break;
      case 'SAKIT':
        sakit++;
        break;
      case 'IZIN':
        izin++;
        break;
      case 'DISPENSASI':
        dispensasi++;
        break;
      case 'ALPA':
        alpa++;
        break;
      case 'LIBUR':
        break;
      default:
        belumDiisi++;
        break;
    }
  }

  const totalHadirEfektif = hadir + terlambat + dispensasi;
  const totalTidakHadir = sakit + izin + alpa;
  const totalRecorded = totalHadirEfektif + totalTidakHadir;
  const denom = totalRecorded > 0 ? totalRecorded : Math.max(1, holidayStats.hariKerjaEfektif);
  const persentaseHadir = totalRecorded > 0 ? (totalHadirEfektif / denom) * 100 : 100;

  const { level, reasons, rekomendasi } = evaluateBkRisk(
    { alpa, terlambat, sakit, izin, persentaseHadir, totalRecorded },
    config.thresholds
  );

  return {
    siswa,
    rombel,
    tingkat,
    totalHariBulan: holidayStats.totalHariBulan,
    hariEfektif: holidayStats.hariKerjaEfektif,
    liburNasionalCount: holidayStats.liburNasional,
    cutiBersamaCount: holidayStats.cutiBersama,
    hadir,
    terlambat,
    sakit,
    izin,
    dispensasi,
    alpa,
    belumDiisi,
    totalHadirEfektif,
    totalTidakHadir,
    persentaseHadir,
    riskLevel: level,
    riskReasons: reasons,
    rekomendasiBk: rekomendasi
  };
};

export const importQrLogsIntoStudentAttendance = (
  existingMap: PresensiSiswaMap,
  siswaList: Siswa[],
  year: number,
  month1To12: number,
  qrLogsOverride?: PresensiSiswaQrRecord[]
): { nextMap: PresensiSiswaMap; importedCount: number } => {
  const logs = qrLogsOverride || getStoredPresensiSiswaQrLogs();
  const prefix = `${year}-${String(month1To12).padStart(2, '0')}-`;
  const siswaById = new Set(siswaList.map(s => s.id));
  const siswaByNisn = new Map<string, string>();
  siswaList.forEach(s => {
    const clean = (s.nisn || '').trim();
    if (clean) siswaByNisn.set(clean, s.id);
  });

  const nextMap: PresensiSiswaMap = { ...existingMap };
  let importedCount = 0;

  logs.forEach(log => {
    if (!log || !log.tanggal || !log.tanggal.startsWith(prefix)) return;
    let targetId = log.siswaId;
    if (!siswaById.has(targetId) && log.nisn) {
      targetId = siswaByNisn.get(log.nisn.trim()) || '';
    }
    if (!targetId) return;

    const status: PresensiSiswaStatus = log.status === 'Terlambat' ? 'TERLAMBAT' : 'HADIR';
    const current = nextMap[targetId] ? { ...nextMap[targetId] } : {};
    const prevRec = current[log.tanggal];
    if (prevRec && prevRec.sumber === 'manual' && prevRec.status !== 'HADIR') {
      // Jangan menimpa catatan Sakit/Izin/Dispensasi manual yang sudah diisi guru/BK
      return;
    }
    current[log.tanggal] = {
      status,
      jamMasuk: log.jamMasukWib?.slice(0, 5),
      keterangan: log.catatan || `Scan QR ${log.jamMasukWib || ''}`.trim(),
      sumber: 'scan_qr',
      updatedAt: new Date().toISOString()
    };
    nextMap[targetId] = current;
    importedCount++;
  });

  return { nextMap, importedCount };
};

export const exportPresensiSiswaToExcel = (
  summaries: StudentMonthlySummary[],
  attendanceMap: PresensiSiswaMap,
  bkMap: PresensiSiswaBkMap,
  config: PresensiSiswaConfig,
  year: number,
  month1To12: number,
  schoolName: string
): void => {
  const daysCount = getDaysInMonth(year, month1To12);
  const monthKey = `${year}-${String(month1To12).padStart(2, '0')}`;
  const holidayStats = getMonthHolidayStats(config.holidays, year, month1To12);
  const holidayByDate = new Map<string, PresensiHolidayItem>();
  holidayStats.items.forEach(h => holidayByDate.set(h.date, h));

  // Sheet 1: Matriks Harian
  const matrixRows = summaries.map((sum, idx) => {
    const row: Record<string, string | number> = {
      No: idx + 1,
      Nama: sum.siswa.nama,
      NISN: sum.siswa.nisn || '-',
      Rombel: sum.rombel
    };
    for (let d = 1; d <= daysCount; d++) {
      const iso = formatDateIso(year, month1To12, d);
      const dow = getDayOfWeekFromIso(iso);
      const hol = holidayByDate.get(iso);
      const colLabel = `${d} ${NAMA_HARI_SINGKAT[dow]}`;
      if (dow === 0 || dow === 6) {
        row[colLabel] = 'L';
      } else if (hol) {
        row[colLabel] = hol.type === 'CUTI_BERSAMA' ? 'CB' : 'LN';
      } else {
        const rec = attendanceMap[sum.siswa.id]?.[iso];
        row[colLabel] = rec ? STATUS_SISWA_META[rec.status].code : '';
      }
    }
    row['H'] = sum.hadir;
    row['T'] = sum.terlambat;
    row['S'] = sum.sakit;
    row['I'] = sum.izin;
    row['D'] = sum.dispensasi;
    row['A'] = sum.alpa;
    row['% Hadir'] = `${sum.persentaseHadir.toFixed(1)}%`;
    return row;
  });

  // Sheet 2: Rekap Siswa & Pertimbangan BK
  const bkRows = summaries.map((sum, idx) => {
    const bk = bkMap[getBkKey(monthKey, sum.siswa.id)];
    return {
      No: idx + 1,
      Nama: sum.siswa.nama,
      NISN: sum.siswa.nisn || '-',
      Rombel: sum.rombel,
      'Hari Efektif': sum.hariEfektif,
      'Hadir (H)': sum.hadir,
      'Terlambat (T)': sum.terlambat,
      'Sakit (S)': sum.sakit,
      'Izin (I)': sum.izin,
      'Dispen (D)': sum.dispensasi,
      'Alpa (A)': sum.alpa,
      '% Hadir': `${sum.persentaseHadir.toFixed(1)}%`,
      'Kategori Risiko BK': BK_RISK_META[sum.riskLevel].label,
      'Alasan / Indikator': sum.riskReasons.join('; ') || '-',
      'Rekomendasi BK': sum.rekomendasiBk,
      'Status Tindak Lanjut': bk ? BK_FOLLOWUP_META[bk.status].label : 'Belum Ditangani',
      'Catatan BK / Wali': bk?.catatanBk || '-',
      'Petugas BK': bk?.petugasBk || '-'
    };
  });

  // Sheet 3: Rekap per Rombel & Libur
  const byRombel = new Map<
    string,
    { siswa: number; h: number; t: number; s: number; i: number; d: number; a: number; flagged: number; pctSum: number }
  >();
  summaries.forEach(sum => {
    const cur = byRombel.get(sum.rombel) || {
      siswa: 0,
      h: 0,
      t: 0,
      s: 0,
      i: 0,
      d: 0,
      a: 0,
      flagged: 0,
      pctSum: 0
    };
    cur.siswa++;
    cur.h += sum.hadir;
    cur.t += sum.terlambat;
    cur.s += sum.sakit;
    cur.i += sum.izin;
    cur.d += sum.dispensasi;
    cur.a += sum.alpa;
    if (sum.riskLevel !== 'AMAN') cur.flagged++;
    cur.pctSum += sum.persentaseHadir;
    byRombel.set(sum.rombel, cur);
  });

  const rombelRows = Array.from(byRombel.entries())
    .sort((a, b) => a[0].localeCompare(b[0], 'id'))
    .map(([rombel, r]) => ({
      Rombel: rombel,
      'Jml Siswa': r.siswa,
      Hadir: r.h,
      Terlambat: r.t,
      Sakit: r.s,
      Izin: r.i,
      Dispen: r.d,
      Alpa: r.a,
      'Rata-rata % Hadir': `${(r.pctSum / Math.max(1, r.siswa)).toFixed(1)}%`,
      'Perlu Perhatian BK': r.flagged
    }));

  const holidayRows = holidayStats.items.map(h => ({
    Tanggal: h.date,
    Jenis: getHolidayTypeLabel(h.type),
    Keterangan: h.name
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixRows), 'Matriks Harian');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bkRows), 'Monitor BK & Rekap');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rombelRows), 'Rekap Rombel');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      holidayRows.length > 0
        ? holidayRows
        : [{ Tanggal: '-', Jenis: '-', Keterangan: 'Tidak ada libur nasional/cuti bersama bulan ini' }]
    ),
    'Libur & Cuti Bersama'
  );

  const safeSchool = (schoolName || 'SMAN9').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `Presensi_Siswa_BK_${safeSchool}_${NAMA_BULAN_ID[month1To12 - 1]}_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
};
