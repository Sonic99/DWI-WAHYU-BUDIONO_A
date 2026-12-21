import { Guru, KgbPegawaiRecord, KgbStatusAsn, Tendik } from '../types';
import { formatNamaGelarTu } from './programKerjaTuPresets';

/**
 * Verified Golongan IX PPPK table (Perpres No. 11 Tahun 2024) keyed by MKG years (even 0..32).
 */
export const PPPK_GOL_IX_TABLE_2024: Record<number, number> = {
  0: 3203600,
  2: 3304400,
  4: 3408500,
  6: 3515900,
  8: 3626600,
  10: 3740800,
  12: 3858600,
  14: 3980200,
  16: 4105500,
  18: 4234800,
  20: 4368200,
  22: 4505800,
  24: 4647700,
  26: 4794100,
  28: 4945100,
  30: 5100800,
  32: 5261500
};

/**
 * Reference base salary (MKG 0 th) and max MKG cap for PNS (PP No. 5 Tahun 2024)
 * and PPPK (Perpres No. 11 Tahun 2024).
 */
export const ASN_GOLONGAN_REF: Record<
  KgbStatusAsn,
  { code: string; label: string; baseMin: number; baseMax: number; maxMkg: number }[]
> = {
  PNS: [
    { code: 'II/a', label: 'II/a (Pengatur Muda)', baseMin: 2184000, baseMax: 3643400, maxMkg: 33 },
    { code: 'II/b', label: 'II/b (Pengatur Muda Tk. I)', baseMin: 2385000, baseMax: 3797500, maxMkg: 33 },
    { code: 'II/c', label: 'II/c (Pengatur)', baseMin: 2485900, baseMax: 3958200, maxMkg: 33 },
    { code: 'II/d', label: 'II/d (Pengatur Tk. I)', baseMin: 2591100, baseMax: 4125600, maxMkg: 33 },
    { code: 'III/a', label: 'III/a (Penata Muda)', baseMin: 2785700, baseMax: 4575200, maxMkg: 32 },
    { code: 'III/b', label: 'III/b (Penata Muda Tk. I)', baseMin: 2903600, baseMax: 4768800, maxMkg: 32 },
    { code: 'III/c', label: 'III/c (Penata)', baseMin: 3026400, baseMax: 4970500, maxMkg: 32 },
    { code: 'III/d', label: 'III/d (Penata Tk. I)', baseMin: 3154400, baseMax: 5180700, maxMkg: 32 },
    { code: 'IV/a', label: 'IV/a (Pembina)', baseMin: 3287800, baseMax: 5399900, maxMkg: 32 },
    { code: 'IV/b', label: 'IV/b (Pembina Tk. I)', baseMin: 3426900, baseMax: 5628300, maxMkg: 32 },
    { code: 'IV/c', label: 'IV/c (Pembina Utama Muda)', baseMin: 3571900, baseMax: 5866400, maxMkg: 32 },
    { code: 'IV/d', label: 'IV/d (Pembina Utama Madya)', baseMin: 3723000, baseMax: 6114500, maxMkg: 32 },
    { code: 'IV/e', label: 'IV/e (Pembina Utama)', baseMin: 3880400, baseMax: 6373200, maxMkg: 32 }
  ],
  PPPK: [
    { code: 'V', label: 'Golongan V (SMA/D-I)', baseMin: 2511500, baseMax: 4189900, maxMkg: 33 },
    { code: 'VII', label: 'Golongan VII (D-III)', baseMin: 2858800, baseMax: 4551800, maxMkg: 33 },
    { code: 'IX', label: 'Golongan IX (S-1 / D-IV)', baseMin: 3203600, baseMax: 5261500, maxMkg: 32 },
    { code: 'X', label: 'Golongan X (S-2 Linear)', baseMin: 3339100, baseMax: 5484000, maxMkg: 32 },
    { code: 'XI', label: 'Golongan XI (S-3 / Ahli Muda)', baseMin: 3480300, baseMax: 5716000, maxMkg: 32 },
    { code: 'XII', label: 'Golongan XII', baseMin: 3627500, baseMax: 5957800, maxMkg: 32 }
  ]
};

/**
 * Standard 2-year compounding step rate (~3.15%, matching PP 5/2024 & Perpres 11/2024 tables).
 */
export const DEFAULT_KGB_STEP_FACTOR = 1.031495;

export const detectAsnStatus = (raw?: string): KgbStatusAsn | null => {
  const s = (raw || '').toUpperCase().trim();
  if (!s) return null;
  if (s.includes('PPPK') || s.includes('P3K')) return 'PPPK';
  if (s.includes('PNS') || s.includes('CPNS')) return 'PNS';
  return null;
};

export const extractGolonganCode = (raw?: string, statusAsn: KgbStatusAsn = 'PNS'): string => {
  const s = (raw || '').trim();
  if (statusAsn === 'PNS') {
    const m = s.match(/\b(I|II|III|IV)\s*\/\s*([a-eA-E])\b/);
    if (m) return `${m[1]}/${m[2].toLowerCase()}`;
    return 'III/b';
  }
  const mp = s.toUpperCase().match(/\b(XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/);
  if (mp) return mp[1];
  return 'IX';
};

export const addYearsToIsoDate = (isoDate: string, yearsToAdd: number): string => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y + yearsToAdd, m - 1, d);
  // Guard leap day (29 Feb -> 28 Feb on non-leap year)
  if (dt.getMonth() !== m - 1) {
    dt.setDate(0);
  }
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

export interface DurationYmd {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  label: string;
}

export const computeDurationBetweenIso = (startIso?: string, endIso?: string): DurationYmd | null => {
  if (!startIso || !endIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !/^\d{4}-\d{2}-\d{2}$/.test(endIso)) {
    return null;
  }
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const sDate = new Date(sy, sm - 1, sd);
  const eDate = new Date(ey, em - 1, ed);
  if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())) return null;

  const totalDays = Math.floor((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24));
  if (totalDays < 0) {
    return { years: 0, months: 0, days: 0, totalDays, label: 'Belum mulai' };
  }

  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(ey, em - 1, 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return {
    years,
    months,
    days,
    totalDays,
    label: `${years} Thn ${months} Bln ${days} Hr`
  };
};

export const normalizeMkg = (tahun: number, bulan: number): { tahun: number; bulan: number } => {
  const t = Math.max(0, Math.floor(Number(tahun) || 0));
  const b = Math.max(0, Math.floor(Number(bulan) || 0));
  return {
    tahun: t + Math.floor(b / 12),
    bulan: b % 12
  };
};

export const formatMkgLabel = (tahun: number, bulan: number): string => {
  const n = normalizeMkg(tahun, bulan);
  return `${n.tahun} Thn ${String(n.bulan).padStart(2, '0')} Bln`;
};

export const estimateNextGajiPokok = (opts: {
  statusAsn: KgbStatusAsn;
  golongan: string;
  mkgBaruTahun: number;
  gajiPokokSebelumnya: number;
  stepPercent?: number; // optional custom % override (default ~3.1495%)
}): { nominal: number; sourceNote: string; isMaxMkg: boolean } => {
  const refList = ASN_GOLONGAN_REF[opts.statusAsn] || ASN_GOLONGAN_REF.PNS;
  const ref = refList.find(r => r.code.toLowerCase() === opts.golongan.toLowerCase());
  const maxMkg = ref?.maxMkg ?? 32;
  const isMaxMkg = opts.mkgBaruTahun >= maxMkg;

  // Use exact official table for PPPK Golongan IX when available
  if (opts.statusAsn === 'PPPK' && opts.golongan.toUpperCase() === 'IX') {
    const capped = Math.min(32, Math.floor(opts.mkgBaruTahun / 2) * 2);
    const exact = PPPK_GOL_IX_TABLE_2024[capped];
    if (exact) {
      return {
        nominal: exact,
        sourceNote: 'Tabel resmi Perpres No. 11/2024 (Golongan IX)',
        isMaxMkg: opts.mkgBaruTahun >= 32
      };
    }
  }

  const prev = Math.max(0, Number(opts.gajiPokokSebelumnya) || 0);
  if (prev <= 0) {
    return {
      nominal: ref?.baseMin || 0,
      sourceNote:
        opts.statusAsn === 'PNS'
          ? 'Acuan awal PP No. 5/2024 (masukkan gaji pokok SK sebelumnya)'
          : 'Acuan awal Perpres No. 11/2024 (masukkan gaji pokok SK sebelumnya)',
      isMaxMkg
    };
  }

  const factor =
    typeof opts.stepPercent === 'number' && Number.isFinite(opts.stepPercent) && opts.stepPercent >= 0
      ? 1 + opts.stepPercent / 100
      : DEFAULT_KGB_STEP_FACTOR;
  const raw = prev * factor;
  let rounded = Math.round(raw / 100) * 100;
  if (ref && rounded > ref.baseMax) {
    rounded = ref.baseMax;
  }

  return {
    nominal: rounded,
    sourceNote: `Estimasi rumus +${((factor - 1) * 100).toFixed(2)}% per 2 thn (${
      opts.statusAsn === 'PNS' ? 'PP No. 5/2024' : 'Perpres No. 11/2024'
    })`,
    isMaxMkg
  };
};

export interface KgbCalculationResult {
  mkgSebelumnyaNorm: { tahun: number; bulan: number };
  mkgBerikutnya: { tahun: number; bulan: number };
  tmtKgbBerikutnya: string;
  masaKerjaSaatIni: DurationYmd | null;
  daysUntilNextKgb: number | null;
  statusUrgensi: 'jatuh_tempo' | 'segera' | 'aman';
  statusLabel: string;
  gajiBaruEstimasi: number;
  gajiBaruFinal: number;
  selisihRp: number;
  sourceNote: string;
  isMaxMkg: boolean;
  projections: {
    ke: number;
    tmt: string;
    mkgTahun: number;
    mkgBulan: number;
    estimasiGaji: number;
  }[];
}

export const calculateKgbSchedule = (
  rec: KgbPegawaiRecord,
  referenceIsoDate?: string,
  customStepPercent?: number
): KgbCalculationResult => {
  const todayIso = referenceIsoDate || new Date().toISOString().slice(0, 10);
  const mkgPrev = normalizeMkg(rec.mkgSebelumnyaTahun, rec.mkgSebelumnyaBulan);
  const mkgNext = { tahun: mkgPrev.tahun + 2, bulan: mkgPrev.bulan };
  const tmtNext = addYearsToIsoDate(rec.tmtKgbSebelumnya, 2);
  const masaKerjaSaatIni = computeDurationBetweenIso(
    rec.tmtAwalKerja || rec.tmtKgbSebelumnya,
    todayIso
  );

  let daysUntilNextKgb: number | null = null;
  let statusUrgensi: 'jatuh_tempo' | 'segera' | 'aman' = 'aman';
  let statusLabel = 'Terjadwal';

  if (tmtNext) {
    const [ny, nm, nd] = tmtNext.split('-').map(Number);
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const diffMs = new Date(ny, nm - 1, nd).getTime() - new Date(ty, tm - 1, td).getTime();
    daysUntilNextKgb = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (daysUntilNextKgb <= 0) {
      statusUrgensi = 'jatuh_tempo';
      statusLabel = daysUntilNextKgb === 0 ? 'Jatuh Tempo Hari Ini' : `Lewat ${Math.abs(daysUntilNextKgb)} hr`;
    } else if (daysUntilNextKgb <= 90) {
      statusUrgensi = 'segera';
      statusLabel = `${daysUntilNextKgb} hr lagi`;
    } else {
      statusUrgensi = 'aman';
      statusLabel = `${Math.ceil(daysUntilNextKgb / 30)} bln lagi`;
    }
  }

  const est = estimateNextGajiPokok({
    statusAsn: rec.statusAsn,
    golongan: rec.golongan,
    mkgBaruTahun: mkgNext.tahun,
    gajiPokokSebelumnya: rec.gajiPokokSebelumnya,
    stepPercent: customStepPercent
  });

  const gajiBaruFinal =
    rec.gajiPokokBaruOverride && rec.gajiPokokBaruOverride > 0
      ? rec.gajiPokokBaruOverride
      : est.nominal;

  const selisihRp = Math.max(0, gajiBaruFinal - (Number(rec.gajiPokokSebelumnya) || 0));

  // Build 5-cycle forward projection (+2, +4, +6, +8, +10 years)
  const projections: KgbCalculationResult['projections'] = [];
  let rollingGaji = Number(rec.gajiPokokSebelumnya) || 0;
  for (let i = 1; i <= 5; i++) {
    const mkgT = mkgPrev.tahun + i * 2;
    const tmt = addYearsToIsoDate(rec.tmtKgbSebelumnya, i * 2);
    const stepEst =
      i === 1 && rec.gajiPokokBaruOverride && rec.gajiPokokBaruOverride > 0
        ? { nominal: rec.gajiPokokBaruOverride }
        : estimateNextGajiPokok({
            statusAsn: rec.statusAsn,
            golongan: rec.golongan,
            mkgBaruTahun: mkgT,
            gajiPokokSebelumnya: rollingGaji,
            stepPercent: customStepPercent
          });
    rollingGaji = stepEst.nominal;
    projections.push({
      ke: i,
      tmt,
      mkgTahun: mkgT,
      mkgBulan: mkgPrev.bulan,
      estimasiGaji: rollingGaji
    });
  }

  return {
    mkgSebelumnyaNorm: mkgPrev,
    mkgBerikutnya: mkgNext,
    tmtKgbBerikutnya: tmtNext,
    masaKerjaSaatIni,
    daysUntilNextKgb,
    statusUrgensi,
    statusLabel,
    gajiBaruEstimasi: est.nominal,
    gajiBaruFinal,
    selisihRp,
    sourceNote: est.sourceNote,
    isMaxMkg: est.isMaxMkg,
    projections
  };
};

export const buildKgbRecordFromGtk = (
  person: Guru | Tendik,
  category: 'guru' | 'tendik'
): KgbPegawaiRecord | null => {
  const statusAsn = detectAsnStatus(person.statusKepegawaian || person.status);
  if (!statusAsn) return null; // Strictly PNS & PPPK (P3K) only

  const gol = extractGolonganCode(person.pangkatGolongan, statusAsn);
  const rawTmt = (person.tmtPns || person.tmtPengangkatan || '').trim();
  const validTmt = /^\d{4}-\d{2}-\d{2}$/.test(rawTmt)
    ? rawTmt
    : `${new Date().getFullYear() - 2}-01-01`;

  return {
    id: `kgb-${category}-${person.id}`,
    pegawaiId: person.id,
    pegawaiKategori: category,
    pegawaiNama: formatNamaGelarTu(person.nama, person.gelar),
    pegawaiNip: person.nip || '',
    jabatan: person.jabatan || (category === 'tendik' ? 'Tenaga Kependidikan' : 'Guru'),
    statusAsn,
    golongan: gol,
    tmtAwalKerja: validTmt,
    nomorSkSebelumnya: '',
    tmtKgbSebelumnya: validTmt,
    mkgSebelumnyaTahun: 0,
    mkgSebelumnyaBulan: 0,
    gajiPokokSebelumnya:
      statusAsn === 'PPPK' && gol === 'IX' ? PPPK_GOL_IX_TABLE_2024[0] : 0,
    updatedAt: new Date().toISOString()
  };
};
