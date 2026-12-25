import {
  BerkasKategoriId,
  DirektoriFolderItem,
  DirektoriKepegawaianBundle,
  GajiPegawaiRecord,
  Guru,
  Tendik
} from '../types';
import { formatNamaGelarTu } from './programKerjaTuPresets';

export const BERKAS_KATEGORI_META: Record<
  BerkasKategoriId,
  { label: string; shortLabel: string; badgeCls: string; desc: string }
> = {
  kepegawaian: {
    label: 'Kepegawaian & SK',
    shortLabel: 'Kepegawaian',
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
    desc: 'SK Pengangkatan, Pangkat/Golongan, KGB, Jabatan, PKWT, Cuti, Serdik'
  },
  gaji: {
    label: 'Gaji & Keuangan',
    shortLabel: 'Gaji',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: 'Daftar Gaji Bulanan, Slip Gaji, TPG/Sertifikasi, TPP, Pajak/SPT'
  },
  berkas_penting: {
    label: 'Berkas Penting Sekolah',
    shortLabel: 'Berkas Penting',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'Akreditasi, Legalitas/NPSN, Inventaris Aset, MoU, Piagam & PIP, SPJ & Audit'
  },
  pribadi_gtk: {
    label: 'Arsip Pribadi GTK',
    shortLabel: 'Pribadi GTK',
    badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
    desc: 'KTP, KK, NPWP, BPJS, Ijazah, Transkrip, Buku Tabungan, Pas Foto'
  },
  arsip_laporan: {
    label: 'Laporan & Persuratan',
    shortLabel: 'Laporan',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
    desc: 'Program Kerja TU, Laporan Bulanan/Tahunan, SK Panitia & Notulen'
  },
  kustom: {
    label: 'Folder Kustom',
    shortLabel: 'Kustom',
    badgeCls: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    desc: 'Direktori tambahan buatan staf Tata Usaha'
  }
};

export const DEFAULT_DIREKTORI_FOLDERS: DirektoriFolderItem[] = [
  {
    id: 'fld-kepeg-sk',
    nama: 'SK Pengangkatan, Pangkat & KGB',
    kategori: 'kepegawaian',
    deskripsi: 'SK CPNS, PNS, PPPK, Kenaikan Pangkat, Kenaikan Gaji Berkala',
    isDefault: true
  },
  {
    id: 'fld-kepeg-kontrak',
    nama: 'Kontrak Kerja (PKWT) & SK Tugas',
    kategori: 'kepegawaian',
    deskripsi: 'Perjanjian Kerja Guru/Tendik Kontrak, SK Pembagian Tugas, SKP',
    isDefault: true
  },
  {
    id: 'fld-kepeg-cuti',
    nama: 'Cuti, Izin & Diklat / Serdik',
    kategori: 'kepegawaian',
    deskripsi: 'Surat Cuti, Izin Belajar, Sertifikat Pendidik & Pelatihan',
    isDefault: true
  },
  {
    id: 'fld-kepeg-pensiun',
    nama: 'Usulan Pensiun & SKPP',
    kategori: 'kepegawaian',
    deskripsi: 'DPCP, Surat Pengantar & Kelengkapan Pensiun BKN/SIASN, SK Pensiun, SKPP & Berkas Klaim Taspen',
    isDefault: true
  },
  {
    id: 'fld-kepeg-guru-nonaktif',
    nama: 'Folder Guru Nonaktif',
    kategori: 'kepegawaian',
    deskripsi: 'Arsip data & berkas Guru yang telah Pensiun, Mutasi, Meninggal Dunia, atau Berhenti',
    isDefault: true
  },
  {
    id: 'fld-kepeg-tendik-nonaktif',
    nama: 'Folder Tendik Nonaktif',
    kategori: 'kepegawaian',
    deskripsi: 'Arsip data & berkas Tendik yang telah Pensiun, Mutasi, Meninggal Dunia, atau Berhenti',
    isDefault: true
  },
  {
    id: 'fld-gaji-daftar',
    nama: 'Daftar Gaji & Rekap Bulanan',
    kategori: 'gaji',
    deskripsi: 'Rekapitulasi gaji bulanan PNS/PPPK/GTT/PTT',
    isDefault: true
  },
  {
    id: 'fld-gaji-slip',
    nama: 'Slip Gaji, TPG & Tunjangan',
    kategori: 'gaji',
    deskripsi: 'Slip gaji pegawai, tunjangan profesi guru (TPG), dan TPP',
    isDefault: true
  },
  {
    id: 'fld-gaji-pajak',
    nama: 'Bukti Potong Pajak & BPJS',
    kategori: 'gaji',
    deskripsi: 'Bukti potong PPh 21, SPT Tahunan, laporan BPJS & Taspen',
    isDefault: true
  },
  {
    id: 'fld-gaji-berkala',
    nama: 'Gaji Berkala (KGB) PNS & PPPK',
    kategori: 'gaji',
    deskripsi: 'SK Kenaikan Gaji Berkala (KGB) 2 tahunan khusus PNS (PP 5/2024) dan PPPK/P3K (Perpres 11/2024)',
    isDefault: true
  },
  {
    id: 'fld-penting-legal',
    nama: 'Legalitas, NPSN & Akreditasi',
    kategori: 'berkas_penting',
    deskripsi: 'Izin operasional sekolah, sertifikat akreditasi, SK pendirian',
    isDefault: true
  },
  {
    id: 'fld-penting-aset',
    nama: 'Inventaris Aset (KIB) & MoU',
    kategori: 'berkas_penting',
    deskripsi: 'Kartu Inventaris Barang, sertifikat tanah, MoU mitra & SPJ',
    isDefault: true
  },
  {
    id: 'fld-penting-piagam-pip',
    nama: 'Arsip Berkas Piagam & PIP',
    kategori: 'berkas_penting',
    deskripsi:
      'Piagam/Sertifikat penghargaan, SK Pemberian PIP, daftar nominasi penerima PIP, scan buku tabungan/aktivasi Bank BNI, Suket PIP/kehilangan tabungan, dan berita acara/SPJ pencairan PIP',
    isDefault: true
  },
  {
    id: 'fld-pribadi-identitas',
    nama: 'KTP, KK, NPWP & Buku Rekening',
    kategori: 'pribadi_gtk',
    deskripsi: 'Salinan identitas kependudukan dan rekening payroll pegawai',
    isDefault: true
  },
  {
    id: 'fld-pribadi-ijazah',
    nama: 'Ijazah, Transkrip & Pas Foto',
    kategori: 'pribadi_gtk',
    deskripsi: 'Ijazah SD s.d. S1/S2/PPG, transkrip nilai, dan pas foto resmi',
    isDefault: true
  },
  {
    id: 'fld-laporan-proker',
    nama: 'Laporan Tahunan & Arsip Rapat',
    kategori: 'arsip_laporan',
    deskripsi: 'Program kerja TU, laporan evaluasi, berita acara & notulen',
    isDefault: true
  }
];

export const JENIS_DOKUMEN_PRESETS: Record<BerkasKategoriId, string[]> = {
  kepegawaian: [
    'SK CPNS / PNS',
    'SK PPPK',
    'SK Kenaikan Pangkat',
    'SK Kenaikan Gaji Berkala (KGB)',
    'SK Pembagian Tugas / SKPBM',
    'Kontrak Kerja (PKWT)',
    'SKP / e-Kinerja',
    'Sertifikat Pendidik (Serdik)',
    'Surat Izin / Cuti',
    'Sertifikat Diklat / Seminar',
    'Surat Pengantar Usulan Pensiun',
    'DPCP & Kelengkapan Pensiun (BKN)',
    'SK Pensiun',
    'SKPP (Penghentian Pembayaran)',
    'Berkas Klaim PT Taspen'
  ],
  gaji: [
    'SK Kenaikan Gaji Berkala (KGB)',
    'Daftar Gaji Bulanan',
    'Slip Gaji Pegawai',
    'Daftar TPG / Sertifikasi',
    'Daftar TPP / Tambahan Penghasilan',
    'Honorarium GTT / PTT',
    'Bukti Potong Pajak (1721-A2)',
    'Daftar BPJS / Taspen',
    'Rekap Transfer Bank'
  ],
  berkas_penting: [
    'Piagam / Sertifikat Penghargaan',
    'Piagam / SK Pemberian PIP',
    'Daftar Nominasi Penerima PIP',
    'Scan Buku Tabungan / Aktivasi Bank BNI',
    'Suket PIP / Kehilangan Buku Tabungan',
    'Berita Acara & SPJ Pencairan PIP',
    'Bukti Pengambilan Dana PIP',
    'Sertifikat Akreditasi Sekolah',
    'SK Pendirian / Izin Operasional',
    'Dokumen NPSN & Dapodik',
    'Sertifikat Tanah / Bangunan',
    'Kartu Inventaris Barang (KIB)',
    'MoU / Perjanjian Kerjasama',
    'Laporan SPJ / Audit BOS-BPOPP',
    'Arsip Penting Lainnya'
  ],
  pribadi_gtk: [
    'KTP',
    'Kartu Keluarga (KK)',
    'NPWP',
    'Kartu BPJS Kesehatan',
    'Kartu BPJS Ketenagakerjaan / Taspen',
    'Buku Tabungan / Rekening',
    'Ijazah & Transkrip Nilai',
    'Akta Kelahiran / Buku Nikah',
    'Pas Foto Resmi'
  ],
  arsip_laporan: [
    'Program Kerja Tata Usaha',
    'Laporan Bulanan TU',
    'Laporan Tahunan Sekolah',
    'SK Panitia / Pengawas Ujian',
    'Notulen & Daftar Hadir Rapat',
    'Berita Acara Resmi'
  ],
  kustom: ['Dokumen Umum', 'Arsip Digital']
};

export const MANDATORY_DOSSIER_CHECKLIST = [
  { key: 'KTP', label: 'KTP', matchTokens: ['ktp'] },
  { key: 'KK', label: 'Kartu Keluarga', matchTokens: ['kk', 'kartu keluarga'] },
  { key: 'NPWP', label: 'NPWP', matchTokens: ['npwp'] },
  { key: 'IJAZAH', label: 'Ijazah & Transkrip', matchTokens: ['ijazah', 'transkrip'] },
  { key: 'REKENING', label: 'Buku Rekening', matchTokens: ['rekening', 'tabungan'] },
  {
    key: 'SK',
    label: 'SK Pengangkatan / PKWT',
    matchTokens: ['sk cpns', 'sk pns', 'sk pppk', 'kontrak', 'pkwt', 'sk pengangkatan']
  },
  { key: 'SKP', label: 'SKP / e-Kinerja', matchTokens: ['skp', 'kinerja'] },
  { key: 'GAJI', label: 'Slip Gaji / Berkala', matchTokens: ['slip gaji', 'kgb', 'gaji'] }
];

export const BULAN_NAMES_ID = [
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

export const formatRupiah = (amount?: number): string => {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(num);
};

export const computeGajiTotals = (
  item: Pick<
    GajiPegawaiRecord,
    | 'gajiPokok'
    | 'tunjanganKeluarga'
    | 'tunjanganJabatan'
    | 'tunjanganLain'
    | 'potonganWajib'
    | 'potonganPajak'
    | 'potonganLain'
  >
) => {
  const totalKotor =
    (Number(item.gajiPokok) || 0) +
    (Number(item.tunjanganKeluarga) || 0) +
    (Number(item.tunjanganJabatan) || 0) +
    (Number(item.tunjanganLain) || 0);
  const totalPotongan =
    (Number(item.potonganWajib) || 0) +
    (Number(item.potonganPajak) || 0) +
    (Number(item.potonganLain) || 0);
  const gajiBersih = Math.max(0, totalKotor - totalPotongan);
  return { totalKotor, totalPotongan, gajiBersih };
};

export const createInitialDirektoriBundle = (): DirektoriKepegawaianBundle => ({
  folders: [...DEFAULT_DIREKTORI_FOLDERS],
  berkasList: [],
  gajiList: [],
  kgbRecords: [],
  updatedAt: new Date().toISOString()
});

export const buildGajiRecordFromGtk = (
  person: Guru | Tendik,
  category: 'guru' | 'tendik',
  tahun: number,
  bulan: number
): GajiPegawaiRecord => {
  const nama = formatNamaGelarTu(person.nama, person.gelar);
  const base: GajiPegawaiRecord = {
    id: `gaji-${tahun}-${String(bulan).padStart(2, '0')}-${category}-${person.id}`,
    tahun,
    bulan,
    pegawaiId: person.id,
    pegawaiKategori: category,
    pegawaiNama: nama,
    pegawaiNip: person.nip || '',
    jabatan: person.jabatan || (category === 'tendik' ? 'Tenaga Kependidikan' : 'Guru'),
    statusKepegawaian: person.statusKepegawaian || person.status || '-',
    pangkatGolongan: person.pangkatGolongan || '-',
    nomorRekening: '',
    gajiPokok: 0,
    tunjanganKeluarga: 0,
    tunjanganJabatan: 0,
    tunjanganLain: 0,
    potonganWajib: 0,
    potonganPajak: 0,
    potonganLain: 0,
    totalKotor: 0,
    totalPotongan: 0,
    gajiBersih: 0,
    status: 'Draf',
    updatedAt: new Date().toISOString()
  };
  return base;
};
