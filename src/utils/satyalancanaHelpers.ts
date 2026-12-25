import * as XLSX from 'xlsx';
import { Guru, Tendik } from '../types';

export type SatyalancanaTier = 'X' | 'XX' | 'XXX';
export type SatyalancanaStatus =
  | 'Draf'
  | 'Verifikasi Berkas'
  | 'Diajukan'
  | 'Perbaikan'
  | 'Disetujui';

export interface SatyalancanaChecklistItem {
  key: string;
  label: string;
  requiredFor: 'ALL' | 'XX_XXX';
  checked: boolean;
}

export interface SatyalancanaNominee {
  id: string;
  gtkId: string;
  entityType: 'guru' | 'tendik';
  nama: string;
  nip: string;
  pangkatGolongan: string;
  jabatan: string;
  unitKerja: string;
  tmtCpns: string; // YYYY-MM-DD
  tmtPns: string; // YYYY-MM-DD
  skCpns: string;
  skPangkatTerakhir: string;
  tmtPangkatTerakhir: string;
  masaKerjaTahun: number;
  masaKerjaBulan: number;
  tier: SatyalancanaTier;
  status: SatyalancanaStatus;
  nilaiSkp2Thn: string;
  noPiagamSebelumnya: string;
  hukumanDisiplin: 'Tidak Pernah' | 'Pernah (Sedang/Berat)';
  catatan: string;
  checklist: SatyalancanaChecklistItem[];
  updatedAt: string;
}

export interface SatyalancanaSuratConfig {
  nomorSuratPengantar: string;
  nomorSuratDisiplinPrefix: string;
  tanggalSurat: string; // YYYY-MM-DD
  periodePenganugerahan: string; // e.g., "17 Agustus 2026 (HUT RI ke-81)"
  tujuanInstansi: string;
  tujuanAlamat: string;
  tembusan: string;
  cutoffDate: string; // YYYY-MM-DD
}

export interface SatyalancanaBundle {
  config: SatyalancanaSuratConfig;
  nominees: SatyalancanaNominee[];
  updatedAt: string;
}

export const SATYALANCANA_STORAGE_KEY = 'sip_tu_satyalancana_bundle_v1';

export const SATYALANCANA_TIER_META: Record<
  SatyalancanaTier,
  {
    tier: SatyalancanaTier;
    years: number;
    medalName: string;
    shortLabel: string;
    badgeClass: string;
    solidClass: string;
    accentHex: string;
  }
> = {
  X: {
    tier: 'X',
    years: 10,
    medalName: 'Perunggu',
    shortLabel: 'X Thn (Perunggu)',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    solidClass: 'bg-orange-700 text-white',
    accentHex: '#b45309'
  },
  XX: {
    tier: 'XX',
    years: 20,
    medalName: 'Perak',
    shortLabel: 'XX Thn (Perak)',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    solidClass: 'bg-slate-700 text-white',
    accentHex: '#475569'
  },
  XXX: {
    tier: 'XXX',
    years: 30,
    medalName: 'Emas',
    shortLabel: 'XXX Thn (Emas)',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    solidClass: 'bg-amber-600 text-white',
    accentHex: '#b45309'
  }
};

export const SATYALANCANA_STATUS_OPTIONS: SatyalancanaStatus[] = [
  'Draf',
  'Verifikasi Berkas',
  'Diajukan',
  'Perbaikan',
  'Disetujui'
];

export const SATYALANCANA_STATUS_BADGE: Record<SatyalancanaStatus, string> = {
  Draf: 'bg-slate-100 text-slate-700 border-slate-200',
  'Verifikasi Berkas': 'bg-sky-50 text-sky-800 border-sky-200',
  Diajukan: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Perbaikan: 'bg-rose-50 text-rose-800 border-rose-200',
  Disetujui: 'bg-emerald-50 text-emerald-800 border-emerald-200'
};

export const createDefaultSatyalancanaChecklist = (
  tier: SatyalancanaTier
): SatyalancanaChecklistItem[] => [
  { key: 'pengantar', label: 'Surat Pengantar dari Kepala Sekolah', requiredFor: 'ALL', checked: false },
  { key: 'drh', label: 'Daftar Riwayat Hidup (DRH) resmi bertanda tangan', requiredFor: 'ALL', checked: false },
  { key: 'sk_cpns', label: 'Fotokopi SK CPNS (legalisir)', requiredFor: 'ALL', checked: false },
  { key: 'sk_pns', label: 'Fotokopi SK PNS (legalisir)', requiredFor: 'ALL', checked: false },
  { key: 'sk_pangkat', label: 'Fotokopi SK Pangkat/Golongan Terakhir (legalisir)', requiredFor: 'ALL', checked: false },
  { key: 'sk_jabatan', label: 'Fotokopi SK Jabatan Terakhir / Tugas Tambahan', requiredFor: 'ALL', checked: false },
  { key: 'skp_2th', label: 'Fotokopi SKP 2 Tahun Terakhir (min. Baik)', requiredFor: 'ALL', checked: false },
  {
    key: 'piagam_lama',
    label: 'Fotokopi Piagam Satyalancana sebelumnya (X / XX)',
    requiredFor: 'XX_XXX',
    checked: tier === 'X'
  },
  {
    key: 'bebas_hukdis',
    label: 'Surat Keterangan Tidak Pernah Dijatuhi Hukuman Disiplin',
    requiredFor: 'ALL',
    checked: false
  }
];

export const getTodayIso = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const formatTanggalIndo = (iso?: string): string => {
  const clean = (iso || '').trim();
  if (!clean) return '-';
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return clean;
  const months = [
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
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12) return clean;
  return `${d} ${months[mo - 1]} ${m[1]}`;
};

export const createDefaultSatyalancanaConfig = (): SatyalancanaSuratConfig => {
  const today = getTodayIso();
  const yr = new Date().getFullYear();
  return {
    nomorSuratPengantar: `800/    /101.8.1.9/${yr}`,
    nomorSuratDisiplinPrefix: `800.1.6/    /101.8.1.9/${yr}`,
    tanggalSurat: today,
    periodePenganugerahan: `17 Agustus ${yr} (HUT RI)`,
    tujuanInstansi: 'Kepala Dinas Pendidikan Provinsi Jawa Timur\nu.p. Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo',
    tujuanAlamat: 'di Tempat',
    tembusan: '1. Kepala Badan Kepegawaian Daerah Provinsi Jawa Timur\n2. Arsip Kepegawaian Sekolah',
    cutoffDate: today
  };
};

export const getStoredSatyalancanaBundle = (): SatyalancanaBundle => {
  const fallback: SatyalancanaBundle = {
    config: createDefaultSatyalancanaConfig(),
    nominees: [],
    updatedAt: ''
  };
  try {
    const raw = localStorage.getItem(SATYALANCANA_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SatyalancanaBundle>;
    return {
      config: {
        ...createDefaultSatyalancanaConfig(),
        ...(parsed.config || {})
      },
      nominees: Array.isArray(parsed.nominees) ? parsed.nominees : [],
      updatedAt: parsed.updatedAt || ''
    };
  } catch {
    return fallback;
  }
};

export const saveStoredSatyalancanaBundle = (bundle: SatyalancanaBundle): void => {
  try {
    localStorage.setItem(
      SATYALANCANA_STORAGE_KEY,
      JSON.stringify({
        ...bundle,
        updatedAt: new Date().toISOString()
      })
    );
  } catch {
    // ignore storage quota errors
  }
};

/**
 * Extracts ISO date (YYYY-MM-DD) from an 18-digit Indonesian ASN NIP (digits 9..14 = YYYYMM TMT CPNS).
 */
export const parseTmtFromNip = (nip?: string): string => {
  const digits = (nip || '').replace(/\D/g, '');
  if (digits.length !== 18) return '';
  const yyyy = Number(digits.slice(8, 12));
  const mm = Number(digits.slice(12, 14));
  if (yyyy < 1965 || yyyy > 2050 || mm < 1 || mm > 12) return '';
  return `${yyyy}-${String(mm).padStart(2, '0')}-01`;
};

const normalizeToIso = (raw?: string): string => {
  const s = (raw || '').trim();
  if (!s) return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
  }
  return '';
};

export interface GtkEligibilityAnalysis {
  gtkId: string;
  entityType: 'guru' | 'tendik';
  nama: string;
  nip: string;
  pangkatGolongan: string;
  jabatan: string;
  statusKepegawaian: string;
  isPns: boolean;
  tmtCpns: string;
  tmtPns: string;
  tmtSource: 'Data CPNS' | 'NIP' | 'Data PNS' | 'Pengangkatan' | 'Tidak Ada';
  skCpns: string;
  masaKerjaTahun: number;
  masaKerjaBulan: number;
  eligibility: SatyalancanaTier | 'BELUM' | 'NON_PNS' | 'NO_TMT';
  nextMilestone?: { tier: SatyalancanaTier; tahunTarget: number };
}

export const computeServiceDuration = (
  startIso: string,
  endIso: string
): { years: number; months: number } | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return null;
  }
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  if (ey < sy || (ey === sy && em < sm) || (ey === sy && em === sm && ed < sd)) {
    return { years: 0, months: 0 };
  }
  let years = ey - sy;
  let months = em - sm;
  if (ed < sd) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years: Math.max(0, years), months: Math.max(0, months) };
};

export const formatDisplayGtkNama = (g: Guru | Tendik): string => {
  const base = (g.nama || '').trim();
  const gelar = (g.gelar || '').trim();
  if (!gelar || base.toLowerCase().includes(gelar.toLowerCase().replace(/[.,]/g, ''))) {
    return base || 'Tanpa Nama';
  }
  return `${base}, ${gelar}`;
};

export const analyzeGtkSatyalancana = (
  person: Guru | Tendik,
  entityType: 'guru' | 'tendik',
  cutoffDate: string
): GtkEligibilityAnalysis => {
  const statusRaw = String(person.statusKepegawaian || person.status || '').trim();
  const statusUpper = statusRaw.toUpperCase();
  const nipClean = (person.nip || '').replace(/\s+/g, '');
  const is18DigitNip = nipClean.replace(/\D/g, '').length === 18;
  const isPppk = statusUpper.includes('PPPK') || statusUpper.includes('P3K');
  const isPns =
    !isPppk &&
    (statusUpper.includes('PNS') ||
      statusUpper.includes('CPNS') ||
      (is18DigitNip && !statusUpper.includes('GTT') && !statusUpper.includes('PTT') && !statusUpper.includes('HONOR')));

  const cpnsFromData = normalizeToIso(person.tanggalCpns);
  const cpnsFromNip = parseTmtFromNip(person.nip);
  const pnsFromData = normalizeToIso(person.tmtPns);
  const pengangkatanFromData = normalizeToIso(person.tmtPengangkatan);

  let tmtCpns = '';
  let tmtSource: GtkEligibilityAnalysis['tmtSource'] = 'Tidak Ada';
  if (cpnsFromData) {
    tmtCpns = cpnsFromData;
    tmtSource = 'Data CPNS';
  } else if (cpnsFromNip) {
    tmtCpns = cpnsFromNip;
    tmtSource = 'NIP';
  } else if (pnsFromData) {
    tmtCpns = pnsFromData;
    tmtSource = 'Data PNS';
  } else if (pengangkatanFromData) {
    tmtCpns = pengangkatanFromData;
    tmtSource = 'Pengangkatan';
  }

  let masaKerjaTahun = 0;
  let masaKerjaBulan = 0;
  let eligibility: GtkEligibilityAnalysis['eligibility'] = 'NO_TMT';
  let nextMilestone: GtkEligibilityAnalysis['nextMilestone'];

  if (!isPns) {
    eligibility = 'NON_PNS';
  } else if (!tmtCpns) {
    eligibility = 'NO_TMT';
  } else {
    const dur = computeServiceDuration(tmtCpns, cutoffDate);
    if (dur) {
      masaKerjaTahun = dur.years;
      masaKerjaBulan = dur.months;
      const startYear = Number(tmtCpns.slice(0, 4));
      if (dur.years >= 30) {
        eligibility = 'XXX';
      } else if (dur.years >= 20) {
        eligibility = 'XX';
        nextMilestone = { tier: 'XXX', tahunTarget: startYear + 30 };
      } else if (dur.years >= 10) {
        eligibility = 'X';
        nextMilestone = { tier: 'XX', tahunTarget: startYear + 20 };
      } else {
        eligibility = 'BELUM';
        nextMilestone = { tier: 'X', tahunTarget: startYear + 10 };
      }
    }
  }

  return {
    gtkId: person.id,
    entityType,
    nama: formatDisplayGtkNama(person),
    nip: (person.nip || '').trim() || '-',
    pangkatGolongan: (person.pangkatGolongan || '').trim() || '-',
    jabatan: (person.jabatan || person.jenisPtk || (entityType === 'guru' ? 'Guru' : 'Tendik')).trim(),
    statusKepegawaian: statusRaw || (isPns ? 'PNS' : '-'),
    isPns,
    tmtCpns,
    tmtPns: pnsFromData,
    tmtSource,
    skCpns: (person.skCpns || '').trim(),
    masaKerjaTahun,
    masaKerjaBulan,
    eligibility,
    nextMilestone
  };
};

export const buildNomineeFromAnalysis = (
  a: GtkEligibilityAnalysis,
  schoolName: string,
  overrideTier?: SatyalancanaTier
): SatyalancanaNominee => {
  const tier: SatyalancanaTier =
    overrideTier || (a.eligibility === 'X' || a.eligibility === 'XX' || a.eligibility === 'XXX' ? a.eligibility : 'X');
  return {
    id: `slks_${a.gtkId}_${tier}`,
    gtkId: a.gtkId,
    entityType: a.entityType,
    nama: a.nama,
    nip: a.nip,
    pangkatGolongan: a.pangkatGolongan,
    jabatan: a.jabatan,
    unitKerja: schoolName || 'SMA Negeri 9 Surabaya',
    tmtCpns: a.tmtCpns,
    tmtPns: a.tmtPns,
    skCpns: a.skCpns,
    skPangkatTerakhir: '',
    tmtPangkatTerakhir: '',
    masaKerjaTahun: a.masaKerjaTahun,
    masaKerjaBulan: a.masaKerjaBulan,
    tier,
    status: 'Draf',
    nilaiSkp2Thn: 'Baik / Baik',
    noPiagamSebelumnya: '',
    hukumanDisiplin: 'Tidak Pernah',
    catatan: '',
    checklist: createDefaultSatyalancanaChecklist(tier),
    updatedAt: new Date().toISOString()
  };
};

export const getChecklistProgress = (
  nominee: SatyalancanaNominee
): { done: number; total: number; pct: number } => {
  const applicable = (nominee.checklist || []).filter(
    item => item.requiredFor === 'ALL' || nominee.tier !== 'X'
  );
  const done = applicable.filter(item => item.checked).length;
  const total = applicable.length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { done, total, pct };
};

export const exportSatyalancanaExcel = (
  bundle: SatyalancanaBundle,
  schoolName: string
): void => {
  const order: Record<SatyalancanaTier, number> = { XXX: 0, XX: 1, X: 2 };
  const sorted = [...bundle.nominees].sort(
    (a, b) => order[a.tier] - order[b.tier] || a.nama.localeCompare(b.nama, 'id')
  );
  const rows = sorted.map((n, idx) => {
    const prog = getChecklistProgress(n);
    return {
      No: idx + 1,
      Kategori: `Satyalancana ${n.tier} Tahun (${SATYALANCANA_TIER_META[n.tier].medalName})`,
      'Nama Lengkap / Gelar': n.nama,
      NIP: n.nip,
      'Pangkat / Golongan': n.pangkatGolongan,
      Jabatan: n.jabatan,
      'TMT CPNS': formatTanggalIndo(n.tmtCpns),
      'Masa Kerja': `${n.masaKerjaTahun} thn ${n.masaKerjaBulan} bln`,
      'SK Pangkat Terakhir': n.skPangkatTerakhir || '-',
      'Nilai SKP (2 Thn)': n.nilaiSkp2Thn || '-',
      'Piagam Sebelumnya': n.tier === 'X' ? '-' : n.noPiagamSebelumnya || '-',
      'Hukuman Disiplin': n.hukumanDisiplin,
      'Kelengkapan Berkas': `${prog.done}/${prog.total} (${prog.pct}%)`,
      Status: n.status,
      Catatan: n.catatan || '-'
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 30 },
    { wch: 21 },
    { wch: 18 },
    { wch: 20 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 16 },
    { wch: 24 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Usulan Satyalancana');
  const safeName = (schoolName || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_');
  XLSX.writeFile(wb, `Usulan_Satyalancana_X_XX_XXX_${safeName}_${getTodayIso()}.xlsx`);
};
