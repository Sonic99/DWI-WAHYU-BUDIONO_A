import * as XLSX from 'xlsx';
import {
  MutasiInstansiPenerbit,
  Siswa,
  SiswaKohortBaseline,
  SiswaMutasiKategori,
  SiswaMutasiLampiran,
  SiswaMutasiRecord,
  SiswaMutasiTingkat
} from '../types';

export interface MutasiCategoryMeta {
  key: SiswaMutasiKategori;
  label: string;
  shortLabel: string;
  description: string;
  direction: 'masuk' | 'keluar';
  colorHex: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  buttonBg: string;
  buttonHover: string;
  buttonText: string;
  masterStatus: Siswa['status'];
  masterJenisKeluar?: Siswa['jenisKeluar'];
}

export const MUTASI_CATEGORY_META: Record<SiswaMutasiKategori, MutasiCategoryMeta> = {
  mutasi_masuk: {
    key: 'mutasi_masuk',
    label: 'Mutasi Masuk',
    shortLabel: 'Mutasi Masuk',
    description: 'Peserta didik pindahan masuk dari SMA/SMK/MA lain',
    direction: 'masuk',
    colorHex: '#059669',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    buttonBg: 'bg-emerald-700',
    buttonHover: 'hover:bg-emerald-800',
    buttonText: 'text-white',
    masterStatus: 'Aktif'
  },
  mutasi_keluar: {
    key: 'mutasi_keluar',
    label: 'Mutasi Keluar',
    shortLabel: 'Mutasi Keluar',
    description: 'Peserta didik pindah keluar ke sekolah tujuan lain',
    direction: 'keluar',
    colorHex: '#2563eb',
    badgeBg: 'bg-blue-50',
    badgeText: 'text-blue-800',
    badgeBorder: 'border-blue-200',
    buttonBg: 'bg-blue-700',
    buttonHover: 'hover:bg-blue-800',
    buttonText: 'text-white',
    masterStatus: 'Mutasi',
    masterJenisKeluar: 'Mutasi'
  },
  meninggal: {
    key: 'meninggal',
    label: 'Meninggal Dunia',
    shortLabel: 'Meninggal',
    description: 'Peserta didik berhenti karena wafat / meninggal dunia',
    direction: 'keluar',
    colorHex: '#475569',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-800',
    badgeBorder: 'border-slate-300',
    buttonBg: 'bg-slate-800',
    buttonHover: 'hover:bg-slate-900',
    buttonText: 'text-white',
    masterStatus: 'Meninggal Dunia',
    masterJenisKeluar: 'Meninggal Dunia'
  },
  putus_sekolah: {
    key: 'putus_sekolah',
    label: 'Putus Sekolah',
    shortLabel: 'Putus Sekolah',
    description: 'Peserta didik berhenti sekolah / drop out sebelum lulus',
    direction: 'keluar',
    colorHex: '#e11d48',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-800',
    badgeBorder: 'border-rose-200',
    buttonBg: 'bg-rose-700',
    buttonHover: 'hover:bg-rose-800',
    buttonText: 'text-white',
    masterStatus: 'Putus Sekolah',
    masterJenisKeluar: 'Putus Sekolah'
  },
  kejar_paket_c: {
    key: 'kejar_paket_c',
    label: 'Ikut Kejar Paket C',
    shortLabel: 'Kejar Paket C',
    description: 'Peserta didik beralih ke pendidikan kesetaraan PKBM / SKB Paket C',
    direction: 'keluar',
    colorHex: '#d97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-900',
    badgeBorder: 'border-amber-200',
    buttonBg: 'bg-amber-600',
    buttonHover: 'hover:bg-amber-700',
    buttonText: 'text-white',
    masterStatus: 'Kejar Paket C',
    masterJenisKeluar: 'Kejar Paket C'
  }
};

export interface GradeFlowCounts {
  awal: number;
  mutasiMasuk: number;
  mutasiKeluar: number;
  meninggal: number;
  putusSekolah: number;
  kejarPaketC: number;
  totalKeluar: number;
  akhir: number;
  tahunAjaran: string;
}

export interface KohortComputedRow {
  tahunMasuk: number;
  labelAngkatan: string;
  kelasX: GradeFlowCounts;
  kelasXI: GradeFlowCounts;
  kelasXII: GradeFlowCounts;
  totalMutasiMasuk: number;
  totalMutasiKeluar: number;
  totalMeninggal: number;
  totalPutusSekolah: number;
  totalKejarPaketC: number;
  totalKeluar: number;
  siswaLulus: number;
  hasExplicitLulus: boolean;
  angkaBertahanPersen: number; // (akhir XII / awal X) * 100
  angkaKeluarPersen: number;
  angkaPutusSekolahPersen: number;
  angkaPaketCPersen: number;
  statusAngkatan: 'Aktif Kelas X' | 'Aktif Kelas XI' | 'Aktif Kelas XII' | 'Lulus / Alumni' | 'Belum Mulai';
  catatan: string;
  baselineId?: string;
}

const BULAN_INDO = [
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

export const formatTanggalIndo = (iso?: string): string => {
  if (!iso) return '-';
  const m = iso.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month >= 1 && month <= 12) {
      return `${day} ${BULAN_INDO[month - 1]} ${year}`;
    }
  }
  return iso;
};

export const detectTingkatFromKelas = (kelas?: string): SiswaMutasiTingkat => {
  const s = String(kelas || '').trim().toUpperCase();
  if (!s) return 'X';
  if (/^(XII|12)\b/.test(s) || /^XII[-_\s]/.test(s) || /^12[-_\s]/.test(s)) return 'XII';
  if (/^(XI|11)\b/.test(s) || /^XI[-_\s]/.test(s) || /^11[-_\s]/.test(s)) return 'XI';
  return 'X';
};

export const getCurrentAcademicYearStart = (dateInput?: string | Date): number => {
  const d =
    typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateInput)
      ? new Date(`${dateInput.slice(0, 10)}T00:00:00`)
      : dateInput instanceof Date
        ? dateInput
        : new Date();
  if (Number.isNaN(d.getTime())) return 2026;
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1..12
  return month >= 7 ? year : year - 1;
};

export const formatTahunAjaran = (startYear: number): string =>
  `${startYear}/${startYear + 1}`;

export const parseAcademicStartYear = (tahunAjaran?: string): number | null => {
  if (!tahunAjaran) return null;
  const m = String(tahunAjaran).match(/(20\d{2})/);
  return m ? Number(m[1]) : null;
};

export const inferTahunKohortMasuk = (
  tahunAjaran: string,
  tingkat: SiswaMutasiTingkat
): number => {
  const startYear = parseAcademicStartYear(tahunAjaran) ?? getCurrentAcademicYearStart();
  if (tingkat === 'XII') return startYear - 2;
  if (tingkat === 'XI') return startYear - 1;
  return startYear;
};

export const countLiveSiswaByTingkat = (
  siswaList: Siswa[]
): Record<SiswaMutasiTingkat, number> => {
  const out: Record<SiswaMutasiTingkat, number> = { X: 0, XI: 0, XII: 0 };
  siswaList.forEach(s => {
    const statusNorm = String(s.status || 'Aktif').trim().toLowerCase();
    if (statusNorm === 'alumni' || statusNorm === 'lulus') return;
    const t = detectTingkatFromKelas(s.kelas || s.rombelSaatIni);
    out[t] += 1;
  });
  return out;
};

export const countActiveSiswaByTingkat = (
  siswaList: Siswa[]
): Record<SiswaMutasiTingkat, number> => {
  const out: Record<SiswaMutasiTingkat, number> = { X: 0, XI: 0, XII: 0 };
  siswaList.forEach(s => {
    const statusNorm = String(s.status || 'Aktif').trim().toLowerCase();
    if (statusNorm !== 'aktif') return;
    const t = detectTingkatFromKelas(s.kelas || s.rombelSaatIni);
    out[t] += 1;
  });
  return out;
};

const emptyGradeCounts = (tahunAjaran: string, awal = 0): GradeFlowCounts => ({
  awal,
  mutasiMasuk: 0,
  mutasiKeluar: 0,
  meninggal: 0,
  putusSekolah: 0,
  kejarPaketC: 0,
  totalKeluar: 0,
  akhir: awal,
  tahunAjaran
});

const finalizeGradeCounts = (g: GradeFlowCounts): GradeFlowCounts => {
  const totalKeluar = g.mutasiKeluar + g.meninggal + g.putusSekolah + g.kejarPaketC;
  const akhir = Math.max(0, g.awal + g.mutasiMasuk - totalKeluar);
  return { ...g, totalKeluar, akhir };
};

export const computeKohortRows = (
  records: SiswaMutasiRecord[],
  baselines: SiswaKohortBaseline[],
  siswaList: Siswa[]
): KohortComputedRow[] => {
  const currentStartYear = getCurrentAcademicYearStart();
  const baselineByYear = new Map<number, SiswaKohortBaseline>();
  baselines.forEach(b => {
    if (Number.isFinite(b.tahunMasuk)) {
      baselineByYear.set(b.tahunMasuk, b);
    }
  });

  // Collect all cohort years from baselines, records, and current active 3-year SMA cohorts
  const yearSet = new Set<number>([
    currentStartYear - 2, // Aktif Kelas XII
    currentStartYear - 1, // Aktif Kelas XI
    currentStartYear // Aktif Kelas X
  ]);

  baselines.forEach(b => yearSet.add(b.tahunMasuk));
  records.forEach(r => {
    if (Number.isFinite(r.tahunKohortMasuk) && r.tahunKohortMasuk >= 2000 && r.tahunKohortMasuk <= 2100) {
      yearSet.add(r.tahunKohortMasuk);
    }
  });

  const liveTotalByTingkat = countLiveSiswaByTingkat(siswaList);

  const sortedYears = Array.from(yearSet).sort((a, b) => a - b);

  return sortedYears.map(tahunMasuk => {
    const base = baselineByYear.get(tahunMasuk);
    const cohortRecords = records.filter(r => r.tahunKohortMasuk === tahunMasuk);

    const taX = formatTahunAjaran(tahunMasuk);
    const taXI = formatTahunAjaran(tahunMasuk + 1);
    const taXII = formatTahunAjaran(tahunMasuk + 2);

    // Derive initial X count: prefer explicit baseline, otherwise use live Master Data for active cohorts
    let initialX = 0;
    if (base && Number.isFinite(base.jumlahAwalX)) {
      initialX = Math.max(0, Math.round(base.jumlahAwalX));
    } else if (tahunMasuk === currentStartYear) {
      initialX = liveTotalByTingkat.X;
    } else if (tahunMasuk === currentStartYear - 1) {
      initialX = liveTotalByTingkat.XI;
    } else if (tahunMasuk === currentStartYear - 2) {
      initialX = liveTotalByTingkat.XII;
    }

    const gX = emptyGradeCounts(taX, initialX);
    const gXI = emptyGradeCounts(taXI, 0);
    const gXII = emptyGradeCounts(taXII, 0);

    const applyRecord = (target: GradeFlowCounts, cat: SiswaMutasiKategori) => {
      if (cat === 'mutasi_masuk') target.mutasiMasuk += 1;
      else if (cat === 'mutasi_keluar') target.mutasiKeluar += 1;
      else if (cat === 'meninggal') target.meninggal += 1;
      else if (cat === 'putus_sekolah') target.putusSekolah += 1;
      else if (cat === 'kejar_paket_c') target.kejarPaketC += 1;
    };

    cohortRecords.forEach(r => {
      if (r.tingkat === 'X') applyRecord(gX, r.kategori);
      else if (r.tingkat === 'XI') applyRecord(gXI, r.kategori);
      else applyRecord(gXII, r.kategori);
    });

    const finalX = finalizeGradeCounts(gX);

    const startXI =
      base && base.overrideAwalXI !== undefined && Number.isFinite(base.overrideAwalXI)
        ? Math.max(0, Math.round(base.overrideAwalXI))
        : finalX.akhir;
    const finalXI = finalizeGradeCounts({ ...gXI, awal: startXI });

    const startXII =
      base && base.overrideAwalXII !== undefined && Number.isFinite(base.overrideAwalXII)
        ? Math.max(0, Math.round(base.overrideAwalXII))
        : finalXI.akhir;
    const finalXII = finalizeGradeCounts({ ...gXII, awal: startXII });

    const totalMutasiMasuk = finalX.mutasiMasuk + finalXI.mutasiMasuk + finalXII.mutasiMasuk;
    const totalMutasiKeluar = finalX.mutasiKeluar + finalXI.mutasiKeluar + finalXII.mutasiKeluar;
    const totalMeninggal = finalX.meninggal + finalXI.meninggal + finalXII.meninggal;
    const totalPutusSekolah = finalX.putusSekolah + finalXI.putusSekolah + finalXII.putusSekolah;
    const totalKejarPaketC = finalX.kejarPaketC + finalXI.kejarPaketC + finalXII.kejarPaketC;
    const totalKeluar = totalMutasiKeluar + totalMeninggal + totalPutusSekolah + totalKejarPaketC;

    const hasExplicitLulus = base?.jumlahLulus !== undefined && Number.isFinite(base.jumlahLulus);
    const siswaLulus = hasExplicitLulus
      ? Math.max(0, Math.round(base!.jumlahLulus!))
      : finalXII.akhir;

    // Denominator is initial cohort + incoming transfers to avoid >100% distortion
    const totalBasis = Math.max(0, finalX.awal + totalMutasiMasuk);
    const pct = (val: number) => (totalBasis > 0 ? Math.round((val / totalBasis) * 1000) / 10 : 0);

    let statusAngkatan: KohortComputedRow['statusAngkatan'] = 'Aktif Kelas X';
    if (tahunMasuk > currentStartYear) statusAngkatan = 'Belum Mulai';
    else if (tahunMasuk === currentStartYear) statusAngkatan = 'Aktif Kelas X';
    else if (tahunMasuk === currentStartYear - 1) statusAngkatan = 'Aktif Kelas XI';
    else if (tahunMasuk === currentStartYear - 2) statusAngkatan = 'Aktif Kelas XII';
    else statusAngkatan = 'Lulus / Alumni';

    return {
      tahunMasuk,
      labelAngkatan: base?.labelAngkatan || `Angkatan ${tahunMasuk}/${tahunMasuk + 3}`,
      kelasX: finalX,
      kelasXI: finalXI,
      kelasXII: finalXII,
      totalMutasiMasuk,
      totalMutasiKeluar,
      totalMeninggal,
      totalPutusSekolah,
      totalKejarPaketC,
      totalKeluar,
      siswaLulus,
      hasExplicitLulus,
      angkaBertahanPersen: totalBasis > 0 ? pct(finalXII.akhir) : 0,
      angkaKeluarPersen: totalBasis > 0 ? pct(totalKeluar) : 0,
      angkaPutusSekolahPersen: totalBasis > 0 ? pct(totalPutusSekolah) : 0,
      angkaPaketCPersen: totalBasis > 0 ? pct(totalKejarPaketC) : 0,
      statusAngkatan,
      catatan: base?.catatan || '',
      baselineId: base?.id
    };
  });
};

export const exportSiswaMutasiAndKohortExcel = (
  records: SiswaMutasiRecord[],
  kohortRows: KohortComputedRow[],
  schoolName: string
): void => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Buku Mutasi Siswa Keluar & Masuk
  const mutasiData = records.map((r, idx) => ({
    No: idx + 1,
    'Tanggal Kejadian': formatTanggalIndo(r.tanggalKejadian),
    Kategori: MUTASI_CATEGORY_META[r.kategori].label,
    'Tahun Ajaran': r.tahunAjaran,
    'Tahun Kohort Masuk': r.tahunKohortMasuk,
    Tingkat: `Kelas ${r.tingkat}`,
    Kelas: r.kelas,
    NISN: r.nisn,
    NIS: r.nis,
    'Nama Siswa': r.nama,
    'L/P': r.jenisKelamin,
    'No. Surat': r.nomorSurat || '-',
    'Sekolah Asal / Tujuan / PKBM':
      r.kategori === 'mutasi_masuk'
        ? r.asalSekolah || '-'
        : r.kategori === 'kejar_paket_c'
          ? r.lembagaPaketC || r.tujuanSekolah || '-'
          : r.tujuanSekolah || '-',
    'Alasan / Keterangan': r.alasanDetail || '-',
    'Lampiran Surat': r.lampiranSurat
      ? `${getLampiranJenisLabel(r.lampiranSurat.jenisDokumen)} (${r.lampiranSurat.fileName})`
      : isLampiranRequiredForKategori(r.kategori)
        ? 'BELUM DILAMPIRKAN'
        : '-',
    'Instansi Penerbit Surat': r.lampiranSurat
      ? `${r.lampiranSurat.instansiPenerbit}${r.lampiranSurat.namaInstansi ? ` — ${r.lampiranSurat.namaInstansi}` : ''}`
      : '-',
    'Nama Orang Tua/Wali': r.namaOrtu || '-',
    Dicatat: r.createdBy || '-'
  }));

  const wsMutasi = XLSX.utils.json_to_sheet(
    mutasiData.length > 0
      ? mutasiData
      : [
          {
            No: '-',
            'Tanggal Kejadian': 'Belum ada catatan mutasi siswa',
            Kategori: '',
            'Tahun Ajaran': ''
          }
        ]
  );
  wsMutasi['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 18 },
    { wch: 13 },
    { wch: 14 },
    { wch: 10 },
    { wch: 11 },
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
    { wch: 5 },
    { wch: 22 },
    { wch: 28 },
    { wch: 30 },
    { wch: 22 },
    { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(wb, wsMutasi, 'Buku Mutasi Siswa');

  // Sheet 2: Bagan Kohort Tahunan
  const kohortData = kohortRows.map((row, idx) => ({
    No: idx + 1,
    Angkatan: row.labelAngkatan,
    'Status Kohort': row.statusAngkatan,
    'TA Kelas X': row.kelasX.tahunAjaran,
    'Awal X': row.kelasX.awal,
    'Masuk X': row.kelasX.mutasiMasuk,
    'Mutasi Keluar X': row.kelasX.mutasiKeluar,
    'Meninggal X': row.kelasX.meninggal,
    'Putus Sekolah X': row.kelasX.putusSekolah,
    'Paket C X': row.kelasX.kejarPaketC,
    'Akhir X': row.kelasX.akhir,
    'TA Kelas XI': row.kelasXI.tahunAjaran,
    'Awal XI': row.kelasXI.awal,
    'Masuk XI': row.kelasXI.mutasiMasuk,
    'Mutasi Keluar XI': row.kelasXI.mutasiKeluar,
    'Meninggal XI': row.kelasXI.meninggal,
    'Putus Sekolah XI': row.kelasXI.putusSekolah,
    'Paket C XI': row.kelasXI.kejarPaketC,
    'Akhir XI': row.kelasXI.akhir,
    'TA Kelas XII': row.kelasXII.tahunAjaran,
    'Awal XII': row.kelasXII.awal,
    'Masuk XII': row.kelasXII.mutasiMasuk,
    'Mutasi Keluar XII': row.kelasXII.mutasiKeluar,
    'Meninggal XII': row.kelasXII.meninggal,
    'Putus Sekolah XII': row.kelasXII.putusSekolah,
    'Paket C XII': row.kelasXII.kejarPaketC,
    'Akhir XII / Lulus': row.siswaLulus,
    'Total Masuk': row.totalMutasiMasuk,
    'Total Keluar': row.totalKeluar,
    'Bertahan (%)': `${row.angkaBertahanPersen}%`,
    'Putus Sekolah (%)': `${row.angkaPutusSekolahPersen}%`,
    'Kejar Paket C (%)': `${row.angkaPaketCPersen}%`,
    Catatan: row.catatan || '-'
  }));

  const wsKohort = XLSX.utils.json_to_sheet(kohortData);
  wsKohort['!cols'] = kohortData.length
    ? Object.keys(kohortData[0]).map(k => ({ wch: Math.max(11, k.length + 2) }))
    : [];
  XLSX.utils.book_append_sheet(wb, wsKohort, 'Bagan Kohort Tahunan');

  const safeName = schoolName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Siswa_Keluar_Masuk_Kohort_${safeName}_${stamp}.xlsx`);
};

export const MUTASI_INSTANSI_OPTIONS: Array<{
  value: MutasiInstansiPenerbit;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    value: 'Sekolah',
    label: 'Sekolah (Asal / Tujuan)',
    shortLabel: 'Sekolah',
    hint: 'Surat diterbitkan langsung oleh sekolah asal atau tujuan'
  },
  {
    value: 'Cabdin',
    label: 'Cabdin (Cabang Dinas)',
    shortLabel: 'Cabdin',
    hint: 'Surat rekomendasi / keterangan dari Cabang Dinas Pendidikan'
  },
  {
    value: 'Dinas Provinsi',
    label: 'Dinas Pendidikan Provinsi',
    shortLabel: 'Dinas Provinsi',
    hint: 'Surat rekomendasi / persetujuan dari Dinas Pendidikan Provinsi'
  }
];

export const isLampiranRequiredForKategori = (kategori: SiswaMutasiKategori): boolean =>
  kategori === 'mutasi_keluar' || kategori === 'mutasi_masuk';

export const getDefaultJenisDokumenForKategori = (
  kategori: SiswaMutasiKategori
): SiswaMutasiLampiran['jenisDokumen'] => {
  if (kategori === 'mutasi_keluar') return 'surat_diterima_sekolah_lain';
  if (kategori === 'mutasi_masuk') return 'surat_keluar_sekolah_lain';
  return 'surat_pendukung';
};

export const getLampiranJenisLabel = (
  jenis: SiswaMutasiLampiran['jenisDokumen']
): string => {
  if (jenis === 'surat_diterima_sekolah_lain') return 'Surat Diterima di Sekolah Lain';
  if (jenis === 'surat_keluar_sekolah_lain') return 'Surat Keluar dari Sekolah Lain';
  return 'Surat Keterangan Pendukung';
};

export const generateMutasiSuratHint = (
  kategori: SiswaMutasiKategori,
  seqNum: number,
  year: number
): string => {
  const padded = String(seqNum).padStart(3, '0');
  if (kategori === 'mutasi_keluar') return `400.3.8.5/${padded}/101.8.1.9/${year}`;
  if (kategori === 'mutasi_masuk') return `400.3.8.4/${padded}/101.8.1.9/${year}`;
  if (kategori === 'kejar_paket_c') return `400.3.8.6/${padded}/101.8.1.9/${year}`;
  if (kategori === 'putus_sekolah') return `400.3.8.7/${padded}/101.8.1.9/${year}`;
  return `400.3.8.9/${padded}/101.8.1.9/${year}`;
};
