import {
  CutiJenis,
  CutiKeputusanStatus,
  CutiModeHitungHari,
  CutiPegawaiRecord,
  Guru,
  KontrakKerjaRecord,
  PresensiHolidayItem,
  SchoolProfile,
  SkIndividuChecklistItem,
  SkIndividuKontrakDetail,
  SkKategoriPresetId,
  SkKeputusanRecord,
  SkPersonelItem,
  Tendik
} from '../types';

export const NAMA_BULAN_RESMI = [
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

export const formatTanggalIndoPanjang = (isoDate?: string): string => {
  if (!isoDate) return '-';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  const dayStr = String(d).padStart(2, '0');
  const monthName = NAMA_BULAN_RESMI[(m || 1) - 1] || '';
  return `${dayStr} ${monthName} ${y}`;
};

export const formatPegawaiTempatTanggalLahir = (
  person?: Pick<Guru, 'tempatLahir' | 'tanggalLahir'> | null
): string => {
  if (!person) return '-';
  const tempat = (person.tempatLahir || '').trim();
  const tglRaw = (person.tanggalLahir || '').trim();
  if (!tempat && !tglRaw) return '-';
  const formattedDate = /^\d{4}-\d{2}-\d{2}$/.test(tglRaw)
    ? formatTanggalIndoPanjang(tglRaw)
    : tglRaw;
  if (tempat && formattedDate) return `${tempat}, ${formattedDate}`;
  return tempat || formattedDate || '-';
};

export interface CutiRegulationInfo {
  id: CutiJenis;
  label: string;
  shortLabel: string;
  dasarHukum: string;
  hakMaksimal: string;
  syaratUtama: string;
  dokumenWajib: string;
  modeDefault: CutiModeHitungHari;
  satuanDefault: 'hari' | 'bulan';
  pejabatBerwenang: string;
}

export const CUTI_REGULATION_META: Record<CutiJenis, CutiRegulationInfo> = {
  cuti_tahunan: {
    id: 'cuti_tahunan',
    label: '1. Cuti Tahunan',
    shortLabel: 'Cuti Tahunan',
    dasarHukum: 'PP No. 11/2017 jo. PP No. 17/2020 & Perban BKN No. 24/2017 jo. No. 7/2021; Perban BKN No. 7/2022 (PPPK)',
    hakMaksimal: '12 hari kerja/tahun (akumulasi N, N-1 maks. 18 hari kerja; dengan N-2 maks. 24 hari kerja)',
    syaratUtama: 'Telah bekerja sekurang-kurangnya 1 (satu) tahun secara terus-menerus.',
    dokumenWajib: 'Formulir Permintaan Cuti (Lampiran II Perban BKN) disetujui atasan langsung.',
    modeDefault: '5_hari_kerja',
    satuanDefault: 'hari',
    pejabatBerwenang: 'Kepala Sekolah / Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo-Surabaya'
  },
  cuti_besar: {
    id: 'cuti_besar',
    label: '2. Cuti Besar',
    shortLabel: 'Cuti Besar',
    dasarHukum: 'Pasal 317–320 PP No. 11/2017 & Perban BKN No. 24/2017 jo. No. 7/2021',
    hakMaksimal: 'Paling lama 3 (tiga) bulan (tidak berhak cuti tahunan pada tahun bersangkutan)',
    syaratUtama: 'PNS dengan masa kerja min. 5 tahun terus-menerus (dikecualikan untuk ibadah haji/umrah pertama atau persalinan anak ke-4 dst.).',
    dokumenWajib: 'Usulan resmi, bukti masa kerja >= 5 tahun atau surat bukti perjalanan ibadah/keterangan medis.',
    modeDefault: 'hari_kalender',
    satuanDefault: 'bulan',
    pejabatBerwenang: 'Kepala Dinas Pendidikan Provinsi Jawa Timur / Pejabat Pembina Kepegawaian'
  },
  cuti_sakit: {
    id: 'cuti_sakit',
    label: '3. Cuti Sakit',
    shortLabel: 'Cuti Sakit',
    dasarHukum: 'Pasal 321–326 PP No. 11/2017 & Perban BKN No. 24/2017; Perban BKN No. 7/2022 (PPPK)',
    hakMaksimal: 'PNS maks. 1 tahun (perpanjangan 6 bulan); PPPK maks. 1 bulan (gugur kandungan maks. 1,5 bulan)',
    syaratUtama: '1 hari s.d. 14 hari dengan surat keterangan dokter; >14 hari wajib surat keterangan dokter pemerintah.',
    dokumenWajib: 'Surat Keterangan Dokter / Rumah Sakit Pemerintah yang masih berlaku.',
    modeDefault: 'hari_kalender',
    satuanDefault: 'hari',
    pejabatBerwenang: 'Kepala Sekolah (<=14 hari) / Kepala Dinas Pendidikan Provinsi Jawa Timur (>14 hari)'
  },
  cuti_melahirkan: {
    id: 'cuti_melahirkan',
    label: '4. Cuti Melahirkan',
    shortLabel: 'Cuti Melahirkan',
    dasarHukum: 'Pasal 327–329 PP No. 11/2017 & Perban BKN No. 7/2022 (PPPK)',
    hakMaksimal: '3 (tiga) bulan untuk kelahiran anak ke-1 sampai dengan ke-3 saat berstatus ASN',
    syaratUtama: 'Kelahiran anak ke-4 dan seterusnya bagi PNS diberikan Cuti Besar.',
    dokumenWajib: 'Surat Keterangan Dokter/Bidan mengenai Hari Perkiraan Lahir (HPL) atau Akta/Surat Keterangan Lahir.',
    modeDefault: 'hari_kalender',
    satuanDefault: 'bulan',
    pejabatBerwenang: 'Kepala Cabang Dinas / Kepala Dinas Pendidikan Provinsi Jawa Timur'
  },
  cuti_alasan_penting: {
    id: 'cuti_alasan_penting',
    label: '5. Cuti Karena Alasan Penting',
    shortLabel: 'Cuti Alasan Penting',
    dasarHukum: 'Pasal 330–333 PP No. 11/2017 jo. Perban BKN No. 7/2021; Perban BKN No. 7/2022 (PPPK)',
    hakMaksimal: 'Paling lama 1 (satu) bulan (disesuaikan kebutuhan riil)',
    syaratUtama: 'Keluarga inti sakit keras/meninggal, mengurus hak waris, melangsungkan perkawinan, atau musibah bencana alam.',
    dokumenWajib: 'Surat Keterangan Rawat Inap/Kematian/Domisili RT-RW atau Undangan Resmi.',
    modeDefault: 'hari_kalender',
    satuanDefault: 'hari',
    pejabatBerwenang: 'Kepala Sekolah / Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo-Surabaya'
  },
  cuti_diluar_tanggungan: {
    id: 'cuti_diluar_tanggungan',
    label: '6. Cuti di Luar Tanggungan Negara',
    shortLabel: 'CLTN',
    dasarHukum: 'Pasal 334–339 PP No. 11/2017 & Perban BKN No. 24/2017',
    hakMaksimal: 'Paling lama 3 (tiga) tahun dan dapat diperpanjang paling lama 1 (satu) tahun',
    syaratUtama: 'Khusus PNS dengan masa kerja min. 5 tahun terus-menerus karena alasan pribadi penting dan mendesak (diberhentikan dari jabatan & tidak menerima penghasilan).',
    dokumenWajib: 'Surat Permohonan Bermeterai, Dokumen Alasan Mendesak, dan Persetujuan Teknis BKN.',
    modeDefault: 'hari_kalender',
    satuanDefault: 'bulan',
    pejabatBerwenang: 'Gubernur Jawa Timur / Kepala BKD Provinsi Jawa Timur (Persetujuan Teknis BKN)'
  }
};

export const CUTI_STATUS_LABELS: Record<CutiKeputusanStatus, string> = {
  menunggu: 'Menunggu Proses',
  disetujui: 'DISETUJUI',
  perubahan: 'PERUBAHAN',
  ditangguhkan: 'DITANGGUHKAN',
  tidak_disetujui: 'TIDAK DISETUJUI'
};

export const computeWorkingDaysBetween = (
  startIso: string,
  endIso: string,
  mode: CutiModeHitungHari,
  holidays: PresensiHolidayItem[] = []
): number => {
  if (!startIso || !endIso) return 0;
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;

  const holidaySet = new Set(holidays.map(h => h.date));
  let count = 0;
  const cur = new Date(start);
  let guard = 0;

  while (cur <= end && guard < 1200) {
    guard++;
    const day = cur.getDay(); // 0=Sun, 6=Sat
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, '0');
    const d = String(cur.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;

    if (mode === 'hari_kalender') {
      count++;
    } else if (mode === '6_hari_kerja') {
      if (day !== 0 && !holidaySet.has(iso)) count++;
    } else {
      // 5 hari kerja (Senin - Jumat)
      if (day !== 0 && day !== 6 && !holidaySet.has(iso)) count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
};

export interface CutiComplianceCheckResult {
  isValid: boolean;
  warnings: string[];
  notes: string[];
  totalHakTahunanTersedia: number;
  estimasiSisaSetelahCuti: number;
}

export const evaluateCutiCompliance = (record: CutiPegawaiRecord): CutiComplianceCheckResult => {
  const warnings: string[] = [];
  const notes: string[] = [];
  const totalHakTahunanTersedia = Math.max(0, (record.sisaN || 0) + (record.sisaN1 || 0) + (record.sisaN2 || 0));
  const lamaHari = Math.max(0, Number(record.lamaCutiHari) || 0);
  const masaKerjaTotalBulan = (Number(record.pegawaiMasaKerjaTahun) || 0) * 12 + (Number(record.pegawaiMasaKerjaBulan) || 0);
  const isPppk = String(record.pegawaiStatusKepegawaian || '').toUpperCase().includes('PPPK');

  if (record.tanggalMulai && record.tanggalSelesai && record.tanggalSelesai < record.tanggalMulai) {
    warnings.push('Tanggal selesai cuti lebih awal daripada tanggal mulai cuti.');
  }

  if (lamaHari <= 0) {
    warnings.push('Durasi lama cuti harus minimal 1 hari/bulan.');
  }

  let estimasiSisaSetelahCuti = totalHakTahunanTersedia;

  if (record.jenisCuti === 'cuti_tahunan') {
    if (masaKerjaTotalBulan < 12) {
      warnings.push('Syarat Cuti Tahunan menurut PP No. 11/2017 & Perban BKN No. 7/2022 menuntut masa kerja minimal 1 tahun terus-menerus.');
    }
    if (totalHakTahunanTersedia > 24) {
      notes.push('Akumulasi hak Cuti Tahunan maksimal menurut ketentuan BKN adalah 24 hari kerja (N + N-1 + N-2).');
    }
    if (record.satuanLamaCuti === 'hari') {
      estimasiSisaSetelahCuti = totalHakTahunanTersedia - lamaHari;
      if (lamaHari > totalHakTahunanTersedia) {
        warnings.push(
          `Lama cuti (${lamaHari} hari kerja) melebihi total sisa Cuti Tahunan tersedia (${totalHakTahunanTersedia} hari kerja).`
        );
      } else {
        notes.push(`Sisa saldo Cuti Tahunan setelah permohonan ini: ${estimasiSisaSetelahCuti} hari kerja.`);
      }
    }
  }

  if (record.jenisCuti === 'cuti_besar') {
    if (isPppk) {
      warnings.push('Berdasarkan Perban BKN No. 7 Tahun 2022, PPPK tidak memiliki hak Cuti Besar (hanya Tahunan, Sakit, Melahirkan, dan Alasan Penting).');
    }
    if (masaKerjaTotalBulan < 60) {
      warnings.push('Syarat Cuti Besar PNS adalah masa kerja paling singkat 5 tahun terus-menerus (dikecualikan untuk ibadah keagamaan pertama atau persalinan anak ke-4 dst.).');
    }
    if (record.satuanLamaCuti === 'bulan' && lamaHari > 3) {
      warnings.push('Batas maksimal Cuti Besar adalah 3 (tiga) bulan.');
    }
  }

  if (record.jenisCuti === 'cuti_sakit') {
    if (isPppk && ((record.satuanLamaCuti === 'bulan' && lamaHari > 1) || (record.satuanLamaCuti === 'hari' && lamaHari > 30))) {
      warnings.push('Batas Cuti Sakit PPPK (Perban BKN 7/2022) paling lama 1 bulan (atau 1,5 bulan bila mengalami gugur kandungan).');
    }
    if (record.satuanLamaCuti === 'hari' && lamaHari > 14 && !record.dokumenPendukung.toLowerCase().includes('pemerintah')) {
      notes.push('Cuti Sakit lebih dari 14 hari wajib melampirkan surat keterangan dokter pemerintah / tim penguji kesehatan.');
    }
    if (!record.dokumenPendukung.trim()) {
      warnings.push('Lampirkan keterangan nomor/tanggal Surat Keterangan Dokter pada kolom Dokumen Pendukung.');
    }
  }

  if (record.jenisCuti === 'cuti_melahirkan') {
    if (record.satuanLamaCuti === 'bulan' && lamaHari > 3) {
      warnings.push('Lama Cuti Melahirkan maksimal 3 (tiga) bulan kalender.');
    }
    notes.push('Berlaku untuk kelahiran anak ke-1 s.d. ke-3 saat berstatus ASN.');
  }

  if (record.jenisCuti === 'cuti_alasan_penting') {
    if (
      (record.satuanLamaCuti === 'bulan' && lamaHari > 1) ||
      (record.satuanLamaCuti === 'hari' && lamaHari > 31)
    ) {
      warnings.push('Batas maksimal Cuti Karena Alasan Penting menurut PP No. 11/2017 adalah paling lama 1 (satu) bulan.');
    }
  }

  if (record.jenisCuti === 'cuti_diluar_tanggungan') {
    if (isPppk) {
      warnings.push('CLTN tidak berlaku bagi PPPK menurut Perban BKN No. 7 Tahun 2022.');
    }
    if (masaKerjaTotalBulan < 60) {
      warnings.push('CLTN mensyaratkan masa kerja PNS paling singkat 5 tahun terus-menerus dan persetujuan teknis BKN.');
    }
  }

  return {
    isValid: warnings.length === 0,
    warnings,
    notes,
    totalHakTahunanTersedia,
    estimasiSisaSetelahCuti
  };
};

export const buildCutiNomorSurat = (sequence: number, dateIso?: string): string => {
  const year = dateIso ? dateIso.slice(0, 4) : String(new Date().getFullYear());
  const seqStr = String(Math.max(1, sequence)).padStart(3, '0');
  return `800.1.11.4 / ${seqStr} / 101.8.1.9/${year}`;
};

export const buildSkNomorSurat = (
  kodeKlasifikasi: string,
  sequence: number,
  dateIso?: string
): string => {
  const year = dateIso ? dateIso.slice(0, 4) : String(new Date().getFullYear());
  const seqStr = String(Math.max(1, sequence)).padStart(3, '0');
  const cleanKode = (kodeKlasifikasi || '400.3.8').trim();
  return `${cleanKode}/${seqStr}/101.8.1.9/${year}`;
};

export const computeMasaKerjaApproximate = (
  guruOrTendik?: Pick<Guru, 'tmtPengangkatan' | 'tmtPns'> | null
): { tahun: number; bulan: number } => {
  const rawTmt = guruOrTendik?.tmtPns || guruOrTendik?.tmtPengangkatan || '';
  if (!rawTmt) return { tahun: 5, bulan: 0 };
  const dt = new Date(rawTmt);
  if (Number.isNaN(dt.getTime())) return { tahun: 5, bulan: 0 };
  const now = new Date();
  let months = (now.getFullYear() - dt.getFullYear()) * 12 + (now.getMonth() - dt.getMonth());
  if (months < 0) months = 0;
  return {
    tahun: Math.floor(months / 12),
    bulan: months % 12
  };
};

export const createBlankCutiRecord = (
  profile: SchoolProfile,
  sequence: number,
  pegawai?: (Guru | Tendik) & { _category?: 'guru' | 'tendik' },
  holidays: PresensiHolidayItem[] = []
): CutiPegawaiRecord => {
  const todayIso = new Date().toISOString().split('T')[0];
  const nextThreeDays = new Date();
  nextThreeDays.setDate(nextThreeDays.getDate() + 2);
  const endIso = nextThreeDays.toISOString().split('T')[0];
  const workingDays = computeWorkingDaysBetween(todayIso, endIso, '5_hari_kerja', holidays) || 1;
  const masaKerja = computeMasaKerjaApproximate(pegawai);

  const nomor = buildCutiNomorSurat(sequence, todayIso);
  const schoolUpper = (profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase();
  const cityUpper = (profile.kota || 'SURABAYA').toUpperCase();
  const shortSchool = schoolUpper.replace(/^SMA NEGERI\s+/i, 'SMAN ');

  return {
    id: `cuti-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nomorSuratPermohonan: nomor,
    nomorSuratIzinCuti: nomor,
    sifatSurat: 'Terbatas',
    lampiranSurat: '-',
    halSurat: 'Cuti Tahunan',
    tanggalSurat: todayIso,
    tempatSurat: profile.kota || 'Surabaya',
    kepadaYth: 'Kepala Dinas Pendidikan Provinsi Jawa Timur',
    diTujuan: 'Tempat',

    pegawaiSourceType: pegawai?._category || (pegawai ? 'guru' : 'manual'),
    pegawaiSourceId: pegawai?.id,
    pegawaiNama: pegawai
      ? `${(pegawai.nama || '').trim().toUpperCase()}${pegawai.gelar ? `, ${pegawai.gelar}` : ''}`
      : '',
    pegawaiTempatTanggalLahir: formatPegawaiTempatTanggalLahir(pegawai),
    pegawaiFotoUrl: pegawai?.fotoUrl || '',
    pegawaiNip: pegawai?.nip || '',
    pegawaiPangkatGol: pegawai?.pangkatGolongan || 'Penata Muda Tk. I (III/b)',
    pegawaiJabatan: pegawai?.jabatan || 'Guru Ahli Pertama',
    pegawaiStatusKepegawaian:
      pegawai?.statusKepegawaian || pegawai?.status || 'PNS',
    pegawaiMasaKerjaTahun: masaKerja.tahun,
    pegawaiMasaKerjaBulan: masaKerja.bulan,
    pegawaiUnitKerja: profile.namaSekolah || 'SMA NEGERI 9 SURABAYA',
    cabdinUnitKerja: `DINAS PENDIDIKAN - CABANG DINAS PENDIDIKAN WILAYAH SIDOARJO - UPT SATUAN PENDIDIKAN - KOTA ${cityUpper} - ${shortSchool}`,

    jenisCuti: 'cuti_tahunan',
    alasanCuti: 'Keperluan Keluarga / Pribadi',
    tanggalMulai: todayIso,
    tanggalSelesai: endIso,
    modeHitungHari: '5_hari_kerja',
    lamaCutiHari: workingDays,
    satuanLamaCuti: 'hari',

    sisaN2: 0,
    ketN2: '',
    sisaN1: 0,
    ketN1: '',
    sisaN: 12,
    ketN: '',

    alamatSelamaCuti: pegawai?.alamatJalan
      ? `${pegawai.alamatJalan}, ${profile.kota || 'Surabaya'}`
      : `${profile.kota || 'Surabaya'}, Jawa Timur`,
    teleponSelamaCuti: pegawai?.noHp || pegawai?.hp || '',
    dokumenPendukung: '',

    atasanNama: profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.',
    atasanNip: profile.nipKepalaSekolah || '197203251997032003',
    atasanJabatan: 'Atasan Langsung',
    pertimbanganAtasan: 'menunggu',
    catatanAtasan: '',

    pejabatNama: 'Dr. KISWANTO, S.Pd., M.Pd.',
    pejabatNip: '19690711 199304 1 001',
    pejabatPangkatGol: 'Pembina Tingkat I (IV/b)',
    pejabatJabatan: 'Pejabat Yang Berwenang',
    keputusanPejabat: 'menunggu',
    catatanPejabat: '',

    tembusan: [
      'Kepala Dinas Pendidikan Provinsi Jawa Timur (sebagai laporan)',
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Subbagian Tata Usaha / Arsip Kepegawaian Sekolah'
    ],
    tampilkanTtdStempel: true,
    tampilkanQrVerifikasi: true,
    recordedToSuratKeluar: false,
    updatedAt: new Date().toISOString()
  };
};

export interface SkPresetDefinition {
  id: SkKategoriPresetId;
  nama: string;
  kodeKlasifikasi: string;
  ringkasan: string;
  tentangDefault: string;
  tahunDefault: string;
  menimbang: string[];
  mengingat: string[];
  memperhatikan: string[];
  diktumList: { label: string; isi: string }[];
  judulLampiran: string;
  tembusan: string[];
  defaultRolesFilter: 'guru' | 'tendik' | 'semua';
}

export const SK_PRESETS: SkPresetDefinition[] = [
  {
    id: 'pembagian_tugas_mengajar',
    nama: 'SK Pembagian Tugas Guru Mengajar & Tugas Tambahan',
    kodeKlasifikasi: '400.3.8',
    ringkasan: 'Pembagian beban kerja tatap muka, wali kelas, dan tugas tambahan guru per semester sesuai kurikulum.',
    tentangDefault:
      'PEMBAGIAN TUGAS GURU DALAM KEGIATAN PROSES BELAJAR MENGAJAR, BIMBINGAN, DAN TUGAS TAMBAHAN SEMESTER GANJIL TAHUN PELAJARAN 2026/2027',
    tahunDefault: 'Tahun Pelajaran 2026/2027',
    menimbang: [
      'bahwa dalam rangka memperlancar pelaksanaan proses belajar mengajar dan pembimbingan peserta didik pada SMA Negeri 9 Surabaya, perlu menetapkan pembagian tugas guru;',
      'bahwa guru sebagaimana tercantum dalam lampiran keputusan ini dipandang cakap, memenuhi kualifikasi akademik, dan kompeten melaksanakan tugas pembelajaran serta tugas tambahan yang diberikan;',
      'bahwa berdasarkan pertimbangan sebagaimana dimaksud pada huruf a dan huruf b, perlu menetapkan Keputusan Kepala SMA Negeri 9 Surabaya.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;',
      'Undang-Undang Nomor 20 Tahun 2023 tentang Aparatur Sipil Negara;',
      'Peraturan Pemerintah Nomor 19 Tahun 2017 tentang Perubahan atas PP Nomor 74 Tahun 2008 tentang Guru;',
      'Permendikbudristek Nomor 12 Tahun 2024 tentang Kurikulum pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah;',
      'Permendikbudristek Nomor 25 Tahun 2024 tentang Pemenuhan Beban Kerja Guru, Kepala Sekolah, dan Pengawas Sekolah;',
      'Keputusan Kepala Dinas Pendidikan Provinsi Jawa Timur tentang Kalender Pendidikan Tahun Pelajaran 2026/2027.'
    ],
    memperhatikan: [
      'Hasil Rapat Dewan Guru dan Tenaga Kependidikan SMA Negeri 9 Surabaya tentang Penyusunan Jadwal Pembelajaran dan Beban Kerja.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan Pembagian Tugas Guru dalam Kegiatan Belajar Mengajar, Bimbingan Konseling, dan Tugas Tambahan pada SMA Negeri 9 Surabaya Tahun Pelajaran 2026/2027 sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Setiap guru wajib menyusun perangkat pembelajaran (Capaian Pembelajaran, Alur Tujuan Pembelajaran, Modul Ajar), melaksanakan pembelajaran tatap muka, asesmen, dan melaporkan capaian kinerja secara berkala kepada Kepala Sekolah.'
      },
      {
        label: 'KETIGA',
        isi: 'Segala biaya yang timbul akibat pelaksanaan Keputusan ini dibebankan pada anggaran sekolah (BOSP/BPOPP) sesuai ketentuan peraturan perundang-undangan yang berlaku.'
      },
      {
        label: 'KEEMPAT',
        isi: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan, dengan ketentuan apabila di kemudian hari terdapat kekeliruan dalam penetapannya akan diadakan perbaikan sebagaimana mestinya.'
      }
    ],
    judulLampiran:
      'DAFTAR PEMBAGIAN TUGAS MENGAJAR DAN TUGAS TAMBAHAN GURU SMA NEGERI 9 SURABAYA TAHUN PELAJARAN 2026/2027',
    tembusan: [
      'Kepala Dinas Pendidikan Provinsi Jawa Timur di Surabaya',
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Pengawas Sekolah Pembina SMA Negeri 9 Surabaya',
      'Masing-masing Guru yang bersangkutan untuk dilaksanakan',
      'Arsip Tata Usaha'
    ],
    defaultRolesFilter: 'guru'
  },
  {
    id: 'panitia_ujian',
    nama: 'SK Panitia & Pengawas Penilaian / Ujian Sekolah',
    kodeKlasifikasi: '400.3.10.2',
    ringkasan: 'Pembentukan panitia penyelenggara, penyusun naskah soal, proktor, teknisi, dan pengawas ruang asesmen.',
    tentangDefault:
      'PEMBENTUKAN PANITIA PENYELENGGARA, PENYUSUN SOAL, DAN PENGAWAS RUANG PENILAIAN SUMATIF AKHIR SEMESTER (PSAS) TAHUN PELAJARAN 2026/2027',
    tahunDefault: 'Tahun Pelajaran 2026/2027',
    menimbang: [
      'bahwa untuk menjamin ketertiban, kelancaran, dan akuntabilitas pelaksanaan Penilaian Sumatif Akhir Semester (PSAS) di SMA Negeri 9 Surabaya, perlu dibentuk Panitia Penyelenggara dan Pengawas Ruang;',
      'bahwa nama-nama pendidik dan tenaga kependidikan yang tercantum dalam lampiran Keputusan ini dinilai cakap dan bertanggung jawab melaksanakan tugas kepanitiaan dimaksud;'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Peraturan Pemerintah Nomor 57 Tahun 2021 jo. PP Nomor 4 Tahun 2022 tentang Standar Nasional Pendidikan;',
      'Permendikbudristek Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan pada PAUD, Jenjang Pendidikan Dasar, dan Menengah;',
      'Program Kerja Bidang Kurikulum SMA Negeri 9 Surabaya Tahun Pelajaran 2026/2027.'
    ],
    memperhatikan: [
      'Hasil Rapat Persiapan Penilaian Sumatif Akhir Semester SMA Negeri 9 Surabaya.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Membentuk Panitia Penyelenggara, Tim Penyusun Soal, Proktor, Teknisi, dan Pengawas Ruang Penilaian Sumatif Akhir Semester (PSAS) dengan susunan personalia sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Panitia bertugas menyiapkan administrasi ujian, jadwal pengawas, naskah/bank soal, pengawasan ruang, pengolahan nilai, serta menyampaikan laporan pertanggungjawaban tertulis kepada Kepala Sekolah.'
      },
      {
        label: 'KETIGA',
        isi: 'Biaya operasional penyelenggaraan kegiatan ini dibebankan pada Rencana Kegiatan dan Anggaran Sekolah (RKAS) Tahun Anggaran berjalan sesuai ketentuan.'
      },
      {
        label: 'KEEMPAT',
        isi: 'Keputusan ini berlaku sejak tanggal ditetapkan dan berakhir setelah seluruh rangkaian kegiatan serta pelaporan selesai dilaksanakan.'
      }
    ],
    judulLampiran:
      'SUSUNAN PANITIA PENYELENGGARA DAN PENGAWAS RUANG ASESMEN SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Pengawas Pembina SMA Negeri 9 Surabaya',
      'Yang bersangkutan untuk diketahui dan dilaksanakan',
      'Arsip'
    ],
    defaultRolesFilter: 'semua'
  },
  {
    id: 'tim_bosp_keuangan',
    nama: 'SK Tim Manajemen BOSP / Pengelola Keuangan Sekolah',
    kodeKlasifikasi: '900.1.1',
    ringkasan: 'Penetapan Tim BOSP Sekolah (Penanggung Jawab, Bendahara, Operator ARKAS, dan Pemeriksa Barang).',
    tentangDefault:
      'PEMBENTUKAN TIM MANAJEMEN BANTUAN OPERASIONAL SATUAN PENDIDIKAN (BOSP) DAN PENGELOLA KEUANGAN SMA NEGERI 9 SURABAYA TAHUN ANGGARAN 2026',
    tahunDefault: 'Tahun Anggaran 2026',
    menimbang: [
      'bahwa untuk mewujudkan pengelolaan Dana Bantuan Operasional Satuan Pendidikan (BOSP) yang transparan, akuntabel, efektif, dan efisien sesuai RKAS, perlu dibentuk Tim Manajemen BOSP Sekolah;',
      'bahwa nama-nama ASN dan Tenaga Kependidikan yang tercantum dalam lampiran Keputusan ini dipandang memenuhi syarat dan cakap menjalankan fungsi perencanaan, penatausahaan, dan pelaporan keuangan.'
    ],
    mengingat: [
      'Undang-Undang Nomor 17 Tahun 2003 tentang Keuangan Negara;',
      'Permendikbudristek Nomor 63 Tahun 2022 jo. Permendikbudristek Nomor 63 Tahun 2023 tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan;',
      'Permendagri Nomor 3 Tahun 2023 tentang Pengelolaan Dana Bantuan Operasional Satuan Pendidikan pada Pemerintah Daerah;',
      'Peraturan Gubernur Jawa Timur tentang Pedoman Pengelolaan Keuangan Daerah Tahun Anggaran berjalan.'
    ],
    memperhatikan: [
      'Rencana Kegiatan dan Anggaran Sekolah (RKAS) SMA Negeri 9 Surabaya Tahun Anggaran 2026.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan Tim Manajemen Dana BOSP SMA Negeri 9 Surabaya Tahun Anggaran 2026 dengan susunan jabatan dan uraian tugas sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Tim Manajemen BOSP bertanggung jawab menyusun RKAS pada aplikasi ARKAS, memverifikasi kelayakan belanja, menyelenggarakan pembukuan serta dokumen SPJ yang sah, dan melaporkan realisasi dana secara periodik.'
      },
      {
        label: 'KETIGA',
        isi: 'Dalam melaksanakan tugasnya, Bendahara dan Tim Manajemen BOSP berpedoman penuh pada Juknis BOSP serta aturan perbendaharaan daerah Provinsi Jawa Timur.'
      },
      {
        label: 'KEEMPAT',
        isi: 'Keputusan ini mulai berlaku pada tahun anggaran berkenaan sejak tanggal ditetapkan, dengan ketentuan apabila terdapat kekeliruan akan diperbaiki sebagaimana mestinya.'
      }
    ],
    judulLampiran: 'SUSUNAN TIM MANAJEMEN BOSP SMA NEGERI 9 SURABAYA TAHUN ANGGARAN 2026',
    tembusan: [
      'Kepala Dinas Pendidikan Provinsi Jawa Timur (u.p. Tim Manajemen BOSP Provinsi)',
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Komite Sekolah SMA Negeri 9 Surabaya',
      'Masing-masing Anggota Tim untuk dilaksanakan'
    ],
    defaultRolesFilter: 'semua'
  },
  {
    id: 'tim_tppk_sekolah',
    nama: 'SK Tim Pencegahan & Penanganan Kekerasan (TPPK)',
    kodeKlasifikasi: '400.3.1',
    ringkasan: 'Pembentukan TPPK satuan pendidikan sesuai Permendikbudristek Nomor 46 Tahun 2023.',
    tentangDefault:
      'PEMBENTUKAN TIM PENCEGAHAN DAN PENANGANAN KEKERASAN (TPPK) DI LINGKUNGAN SMA NEGERI 9 SURABAYA MASA TUGAS TAHUN 2026 - 2028',
    tahunDefault: 'Masa Tugas 2026 - 2028',
    menimbang: [
      'bahwa setiap peserta didik, pendidik, dan tenaga kependidikan berhak memperoleh perlindungan dari segala bentuk kekerasan di lingkungan satuan pendidikan;',
      'bahwa untuk melaksanakan upaya pencegahan dan penanganan kekerasan sebagaimana diamanatkan dalam Permendikbudristek Nomor 46 Tahun 2023, perlu menetapkan Tim Pencegahan dan Penanganan Kekerasan (TPPK) SMA Negeri 9 Surabaya.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Undang-Undang Nomor 35 Tahun 2014 tentang Perubahan atas UU Nomor 23 Tahun 2002 tentang Perlindungan Anak;',
      'Permendikbudristek Nomor 46 Tahun 2023 tentang Pencegahan dan Penanganan Kekerasan di Lingkungan Satuan Pendidikan.'
    ],
    memperhatikan: [
      'Rapat Koordinasi Komite Sekolah, Dewan Guru, Tenaga Kependidikan, dan Perwakilan Orang Tua/Wali Peserta Didik SMA Negeri 9 Surabaya.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Membentuk Tim Pencegahan dan Penanganan Kekerasan (TPPK) di Lingkungan SMA Negeri 9 Surabaya dengan susunan keanggotaan sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'TPPK bertugas menyusun tata tertib ramah anak, melakukan sosialisasi anti-perundungan, menerima serta menindaklanjuti laporan dugaan kekerasan secara objektif dan rahasia, serta melaporkan hasil penanganan kepada Kepala Sekolah dan Dinas Pendidikan.'
      },
      {
        label: 'KETIGA',
        isi: 'Masa tugas anggota TPPK berlaku selama 2 (dua) tahun sejak tanggal ditetapkan dan dapat diperpanjang kembali sesuai evaluasi kinerja.'
      },
      {
        label: 'KEEMPAT',
        isi: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan, apabila di kemudian hari terdapat kekeliruan akan ditinjau kembali.'
      }
    ],
    judulLampiran: 'SUSUNAN KEANGGOTAAN TIM PENCEGAHAN DAN PENANGANAN KEKERASAN (TPPK) SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Dinas Pendidikan Provinsi Jawa Timur',
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Satuan Tugas PPKSP Pemerintah Provinsi Jawa Timur',
      'Ketua Komite SMA Negeri 9 Surabaya',
      'Anggota TPPK yang bersangkutan'
    ],
    defaultRolesFilter: 'semua'
  },
  {
    id: 'wali_kelas_pembina',
    nama: 'SK Wali Kelas, Guru Wali & Pembina Ekstrakurikuler',
    kodeKlasifikasi: '800.1.3',
    ringkasan: 'Penetapan wali kelas rombel X, XI, XII, guru pembimbing akademik, serta pembina OSIS dan ekstrakurikuler.',
    tentangDefault:
      'PENETAPAN WALI KELAS, GURU WALI, DAN PEMBINA KEGIATAN EKSTRAKURIKULER SMA NEGERI 9 SURABAYA TAHUN PELAJARAN 2026/2027',
    tahunDefault: 'Tahun Pelajaran 2026/2027',
    menimbang: [
      'bahwa untuk menjamin terselenggaranya pembinaan akademik, kedisiplinan, karakter, dan pengembangan minat bakat peserta didik pada tiap rombongan belajar, perlu menetapkan Wali Kelas dan Pembina Ekstrakurikuler;',
      'bahwa guru yang namanya tercantum dalam lampiran Keputusan ini dinilai layak dan cakap mengemban amanah pembimbingan siswa.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Permendikbud Nomor 62 Tahun 2014 tentang Kegiatan Ekstrakurikuler pada Pendidikan Dasar dan Menengah;',
      'Permendikbud Nomor 23 Tahun 2015 tentang Penumbuhan Budi Pekerti;',
      'Program Kerja Bidang Kesiswaan dan Kurikulum SMA Negeri 9 Surabaya Tahun Pelajaran 2026/2027.'
    ],
    memperhatikan: [
      'Hasil Rapat Koordinasi Pimpinan Sekolah dan Dewan Guru SMA Negeri 9 Surabaya.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan Wali Kelas X, XI, XII dan Pembina Kegiatan Ekstrakurikuler SMA Negeri 9 Surabaya Tahun Pelajaran 2026/2027 sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Wali Kelas dan Pembina bertanggung jawab memantau perkembangan belajar, kehadiran, sikap perilaku, administrasi rapor, dan pembinaan prestasi peserta didik serta melaporkannya kepada Kepala Sekolah.'
      },
      {
        label: 'KETIGA',
        isi: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan dan berakhir pada akhir Tahun Pelajaran 2026/2027.'
      }
    ],
    judulLampiran: 'DAFTAR WALI KELAS DAN PEMBINA EKSTRAKURIKULER SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Wakil Kepala Sekolah Bidang Kurikulum & Kesiswaan',
      'Masing-masing Wali Kelas dan Pembina yang bersangkutan',
      'Arsip'
    ],
    defaultRolesFilter: 'guru'
  },
  {
    id: 'penugasan_tendik',
    nama: 'SK Penugasan Tenaga Kependidikan & Staf Tata Usaha',
    kodeKlasifikasi: '800.1.11.1',
    ringkasan: 'Pembagian uraian tugas staf administrasi kepegawaian, kesiswaan, sarana prasarana, operator Dapodik, pustakawan, dan keamanan.',
    tentangDefault:
      'PEMBAGIAN URAIAN TUGAS TENAGA KEPENDIDIKAN DAN STAF TATA USAHA SMA NEGERI 9 SURABAYA TAHUN 2026',
    tahunDefault: 'Tahun 2026',
    menimbang: [
      'bahwa untuk meningkatkan efektivitas, tertib administrasi ketatausahaan, dan mutu layanan publik pada SMA Negeri 9 Surabaya, perlu menetapkan pembagian tugas Tenaga Kependidikan;',
      'bahwa pegawai yang namanya tercantum dalam lampiran Keputusan ini dipandang mampu melaksanakan bidang tugas yang ditetapkan.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2023 tentang Aparatur Sipil Negara;',
      'Peraturan Menteri Pendidikan Nasional Nomor 24 Tahun 2008 tentang Standar Tenaga Administrasi Sekolah/Madrasah;',
      'Peraturan Pemerintah Nomor 94 Tahun 2021 tentang Disiplin Pegawai Negeri Sipil;',
      'Keputusan Kepala Dinas Pendidikan Provinsi Jawa Timur tentang Tata Kelola Tenaga Kependidikan Satuan Pendidikan.'
    ],
    memperhatikan: [
      'Hasil Evaluasi Beban Kerja Subbagian Tata Usaha SMA Negeri 9 Surabaya.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan pembagian uraian tugas Tenaga Kependidikan dan Staf Tata Usaha pada SMA Negeri 9 Surabaya sebagaimana tercantum dalam Lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Setiap tenaga kependidikan wajib menaati jam dinas, melaksanakan standar operasional prosedur layanan administrasi, menjaga kerahasiaan data sekolah, dan bertanggung jawab langsung kepada Kepala Subbagian Tata Usaha / Kepala Sekolah.'
      },
      {
        label: 'KETIGA',
        isi: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan, dengan ketentuan apabila di kemudian hari terdapat kekeliruan akan diperbaiki sebagaimana mestinya.'
      }
    ],
    judulLampiran: 'DAFTAR PEMBAGIAN TUGAS TENAGA KEPENDIDIKAN DAN STAF TATA USAHA SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Kepala Subbagian Tata Usaha SMA Negeri 9 Surabaya',
      'Masing-masing Pegawai yang bersangkutan',
      'Arsip Kepegawaian'
    ],
    defaultRolesFilter: 'tendik'
  },
  {
    id: 'sk_individu_kontrak',
    nama: 'SK Individu Perpanjangan / Kelanjutan Kontrak Kerja',
    kodeKlasifikasi: '800.1.2.1',
    ringkasan:
      'Keputusan Kepala Sekolah perorangan sebagai dasar perpanjangan atau kelanjutan kontrak kerja (PKWT) setelah evaluasi kinerja cakap dan memenuhi persyaratan.',
    tentangDefault:
      'PERPANJANGAN / KELANJUTAN MASA PERJANJIAN KONTRAK KERJA DAN PENUGASAN INDIVIDU TAHUN ANGGARAN 2027',
    tahunDefault: 'Tahun Anggaran 2027',
    menimbang: [
      'bahwa dalam rangka menjamin kesinambungan layanan pembelajaran dan/atau administrasi ketatausahaan pada SMA Negeri 9 Surabaya, perlu menetapkan perpanjangan masa penugasan tenaga kontrak sekolah;',
      'bahwa berdasarkan hasil Evaluasi Kinerja dan Analisis Kebutuhan Sekolah, pegawai sebagaimana tercantum dalam Diktum KESATU Keputusan ini dinyatakan cakap, berdisiplin, berintegritas, serta memenuhi persyaratan untuk diperpanjang masa kontrak kerjanya;',
      'bahwa sebagai tindak lanjut ketentuan Pasal 2 ayat (4) Surat Perjanjian Kontrak Kerja Tertentu, perlu menetapkan Keputusan Kepala SMA Negeri 9 Surabaya tentang Perpanjangan / Kelanjutan Masa Kerja Individu dimaksud.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen (sepanjang relevan dengan tugas pendidik);',
      'Peraturan Pemerintah Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 4 Tahun 2022;',
      'Peraturan Menteri Dalam Negeri Nomor 1 Tahun 2023 tentang Tata Naskah Dinas di Lingkungan Pemerintah Daerah;',
      'Peraturan dan Tata Tertib Kepegawaian yang berlaku di lingkungan SMA Negeri 9 Surabaya.'
    ],
    memperhatikan: [
      'Hasil Evaluasi Kinerja Tahunan dan Analisis Kebutuhan Guru/Tenaga Kependidikan SMA Negeri 9 Surabaya;',
      'Ketentuan Surat Perjanjian Kontrak Kerja Tertentu sebelumnya beserta hasil verifikasi kelengkapan persyaratan kepegawaian.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan perpanjangan / kelanjutan masa perjanjian kontrak kerja dan penugasan individu pada SMA Negeri 9 Surabaya kepada pegawai dengan identitas sebagaimana tercantum di bawah ini:'
      },
      {
        label: 'KEDUA',
        isi: 'Yang bersangkutan wajib melaksanakan tugas secara profesional, berdisiplin, mematuhi jam kerja serta seluruh ketentuan dan tata tertib yang berlaku di SMA Negeri 9 Surabaya, serta menandatangani Surat Perjanjian Kontrak Kerja Tertentu (PKWT) untuk periode perpanjangan dimaksud.'
      },
      {
        label: 'KETIGA',
        isi: 'Segala hak berupa honorarium/upah dan kewajiban yang timbul sebagai akibat ditetapkannya Keputusan ini dibayarkan setiap bulan sesuai kemampuan anggaran sekolah dan ketentuan peraturan perundang-undangan yang berlaku.'
      },
      {
        label: 'KEEMPAT',
        isi: 'Keputusan ini mulai berlaku sejak tanggal 01 Januari 2027 sampai dengan 31 Desember 2027, dengan ketentuan apabila di kemudian hari terdapat kekeliruan dalam penetapannya akan diadakan perbaikan sebagaimana mestinya.'
      }
    ],
    judulLampiran: 'LAMPIRAN KEPUTUSAN KEPALA SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Waka Kurikulum, Waka Kesiswaan, Waka Humas, dan Waka Sarana Prasarana',
      'Koordinator Tata Usaha SMA Negeri 9 Surabaya',
      'Yang bersangkutan untuk dilaksanakan sebagaimana mestinya',
      'Arsip Kepegawaian Sekolah'
    ],
    defaultRolesFilter: 'semua'
  },
  {
    id: 'sk_kustom',
    nama: 'SK Kustom / Blanko Umum Tata Naskah Dinas',
    kodeKlasifikasi: '400.3.1',
    ringkasan: 'Format baku Keputusan Kepala Sekolah sesuai Permendagri No. 1/2023 untuk segala keperluan dinas lainnya.',
    tentangDefault:
      'PENETAPAN TIM PELAKSANA KEGIATAN KEDINASAN SMA NEGERI 9 SURABAYA TAHUN 2026',
    tahunDefault: 'Tahun 2026',
    menimbang: [
      'bahwa dalam rangka mendukung kelancaran pelaksanaan program kerja SMA Negeri 9 Surabaya, dipandang perlu menetapkan Keputusan Kepala Sekolah tentang hal dimaksud;',
      'bahwa personel yang ditetapkan dinilai cakap dan memenuhi persyaratan sesuai ketentuan kedinasan.'
    ],
    mengingat: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Permendagri Nomor 1 Tahun 2023 tentang Tata Naskah Dinas di Lingkungan Pemerintah Daerah;',
      'Program Kerja SMA Negeri 9 Surabaya Tahun Berjalan.'
    ],
    memperhatikan: [
      'Rapat Pimpinan dan Dewan Guru SMA Negeri 9 Surabaya.'
    ],
    diktumList: [
      {
        label: 'KESATU',
        isi: 'Menetapkan hal/kegiatan beserta susunan penanggung jawab sebagaimana tercantum dalam diktum dan/atau lampiran Keputusan ini.'
      },
      {
        label: 'KEDUA',
        isi: 'Pelaksana tugas wajib melaporkan hasil kegiatan secara tertulis kepada Kepala Sekolah.'
      },
      {
        label: 'KETIGA',
        isi: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan dan apabila di kemudian hari terdapat kekeliruan akan dilakukan perbaikan sebagaimana mestinya.'
      }
    ],
    judulLampiran: 'LAMPIRAN SUSUNAN PERSONEL KEPUTUSAN KEPALA SMA NEGERI 9 SURABAYA',
    tembusan: [
      'Kepala Cabang Dinas Pendidikan Wilayah Sidoarjo - Surabaya',
      'Yang bersangkutan',
      'Arsip'
    ],
    defaultRolesFilter: 'semua'
  }
];

export const mapGtkToSkPersonel = (
  person: Guru | Tendik,
  type: 'guru' | 'tendik',
  jabatanDalamSk = 'Anggota',
  uraianTugas = ''
): SkPersonelItem => ({
  id: `skp-item-${person.id}-${Math.random().toString(36).slice(2, 6)}`,
  sourceType: type,
  sourceId: person.id,
  nama: `${person.nama}${person.gelar ? `, ${person.gelar}` : ''}`,
  nip: person.nip || '-',
  pangkatGol: person.pangkatGolongan || '-',
  jabatanAsal: person.jabatan || (type === 'guru' ? 'Guru Mata Pelajaran' : 'Tenaga Kependidikan'),
  jabatanDalamSk,
  uraianTugas:
    uraianTugas ||
    (type === 'guru'
      ? person.mataPelajaran || person.mapel || 'Melaksanakan tugas pembelajaran & pendampingan siswa'
      : (person as Tendik).tugasUtama || 'Melaksanakan layanan administrasi ketatausahaan')
});

export const DEFAULT_SK_INDIVIDU_CHECKLIST = (): SkIndividuChecklistItem[] => [
  { id: 'chk-kinerja', label: 'Hasil Evaluasi Kinerja bernilai Baik / Cakap', terpenuhi: true },
  { id: 'chk-disiplin', label: 'Disiplin kehadiran & jam kerja memenuhi standar', terpenuhi: true },
  { id: 'chk-etika', label: 'Taat tata tertib, etika profesi & tidak ada pelanggaran berat', terpenuhi: true },
  { id: 'chk-kebutuhan', label: 'Sesuai Analisis Kebutuhan Guru / Tendik sekolah', terpenuhi: true },
  { id: 'chk-admin', label: 'Kelengkapan berkas administrasi kepegawaian terpenuhi', terpenuhi: true }
];

export const syncSkIndividuWording = (
  detail: SkIndividuKontrakDetail,
  profile: SchoolProfile
): Pick<
  SkKeputusanRecord,
  'tentang' | 'tahunAnggaranAtauPelajaran' | 'menimbang' | 'memperhatikan' | 'menetapkanJudul' | 'diktumList'
> => {
  const schoolName = (detail.unitTugas || profile.namaSekolah || 'SMA Negeri 9 Surabaya').trim();
  const schoolUpper = schoolName.toUpperCase();
  const jabatanLabel = (detail.pegawaiJabatan || 'Guru / Tenaga Kontrak Sekolah').trim();
  const namaLabel = (detail.pegawaiNama || 'Pegawai Bersangkutan').trim().toUpperCase();
  const mulaiLabel = formatTanggalIndoPanjang(detail.masaMulaiBaru);
  const selesaiLabel = formatTanggalIndoPanjang(detail.masaSelesaiBaru);
  const rujukanKontrakText = detail.nomorKontrakRujukan?.trim()
    ? `Surat Perjanjian Kontrak Kerja Tertentu Nomor ${detail.nomorKontrakRujukan.trim()}`
    : 'Surat Perjanjian Kontrak Kerja Tertentu sebelumnya';

  const tentang = `PERPANJANGAN / KELANJUTAN MASA KONTRAK KERJA DAN PENUGASAN INDIVIDU SEBAGAI ${jabatanLabel.toUpperCase()} AN. ${namaLabel} TAHUN ANGGARAN ${detail.tahunAnggaranBaru}`;

  return {
    tentang,
    tahunAnggaranAtauPelajaran: `Tahun Anggaran ${detail.tahunAnggaranBaru}`,
    menimbang: [
      `bahwa dalam rangka menjamin kesinambungan pelaksanaan tugas ${jabatanLabel} pada ${schoolName}, perlu menetapkan perpanjangan / kelanjutan masa kontrak kerja individu bagi pegawai yang bersangkutan;`,
      `bahwa berdasarkan hasil ${detail.dasarEvaluasi || 'Evaluasi Kinerja dan Analisis Kebutuhan Sekolah'}, Sdr./Sdri. ${namaLabel} memperoleh penilaian "${detail.predikatEvaluasi || 'Cakap & Memenuhi Persyaratan (Baik)'}" sehingga dipandang cakap, berdisiplin, dan memenuhi persyaratan untuk dilanjutkan masa kontrak kerjanya;`,
      `bahwa sebagai tindak lanjut ketentuan Pasal 2 ayat (4) ${rujukanKontrakText}, perlu menetapkan Keputusan Kepala ${schoolName} tentang Perpanjangan / Kelanjutan Masa Kontrak Kerja Individu dimaksud.`
    ],
    memperhatikan: [
      `Hasil ${detail.dasarEvaluasi || 'Evaluasi Kinerja Pegawai dan Analisis Kebutuhan Formasi'} pada ${schoolName};`,
      `Ketentuan Pasal 2 ayat (4) ${rujukanKontrakText} serta verifikasi kelengkapan persyaratan kepegawaian Sdr./Sdri. ${namaLabel}.`
    ],
    menetapkanJudul: `KEPUTUSAN KEPALA ${schoolUpper} TENTANG ${tentang}.`,
    diktumList: [
      {
        id: 'dik-ind-1',
        label: 'KESATU',
        isi: `Menetapkan perpanjangan / kelanjutan masa perjanjian kontrak kerja dan penugasan individu pada ${schoolName} Tahun Anggaran ${detail.tahunAnggaranBaru} kepada:`
      },
      {
        id: 'dik-ind-2',
        label: 'KEDUA',
        isi: `Yang bersangkutan wajib melaksanakan tugas sebagai ${jabatanLabel} dengan penuh tanggung jawab, berdisiplin, menaati seluruh peraturan serta perintah kedinasan di ${schoolName}, dan menandatangani Surat Perjanjian Kontrak Kerja Tertentu (PKWT) Tahun Anggaran ${detail.tahunAnggaranBaru} beserta SKPBM/uraian tugas.`
      },
      {
        id: 'dik-ind-3',
        label: 'KETIGA',
        isi: `Segala hak berupa honorarium/upah atas pelaksanaan tugas dimaksud diberikan setiap bulan sesuai ketentuan: ${detail.keteranganHonorarium || 'mengacu pada anggaran sekolah dan ketentuan peraturan perundang-undangan yang berlaku'}.`
      },
      {
        id: 'dik-ind-4',
        label: 'KEEMPAT',
        isi: `Keputusan ini berlaku terhitung mulai tanggal ${mulaiLabel} sampai dengan tanggal ${selesaiLabel}, dan dapat dievaluasi kembali sesuai ketentuan. Apabila di kemudian hari terdapat kekeliruan dalam penetapannya akan diadakan perbaikan sebagaimana mestinya.`
      }
    ]
  };
};

export const createSkIndividuFromKontrak = (
  kontrak: KontrakKerjaRecord,
  profile: SchoolProfile,
  sequence: number
): SkKeputusanRecord => {
  const todayIso = new Date().toISOString().split('T')[0];
  const schoolName = (kontrak.pihakPertama?.unitKerja || profile.namaSekolah || 'SMA Negeri 9 Surabaya').trim();
  const schoolUpper = schoolName.toUpperCase();
  const nextYear = (Number(kontrak.tahunAnggaran) || new Date().getFullYear()) + 1;
  const masaMulaiBaru = `${nextYear}-01-01`;
  const masaSelesaiBaru = `${nextYear}-12-31`;

  const detail: SkIndividuKontrakDetail = {
    sourceKontrakId: kontrak.id,
    nomorKontrakRujukan: kontrak.nomorKontrak || '',
    pegawaiSourceType: kontrak.pihakKedua.sourceKategori || 'manual',
    pegawaiSourceId: kontrak.pihakKedua.sourceGtkId,
    pegawaiNama: (kontrak.pihakKedua.nama || '').trim().toUpperCase(),
    pegawaiNip: kontrak.pihakKedua.nik || '',
    pegawaiTempatTanggalLahir: kontrak.pihakKedua.tempatTanggalLahir || '-',
    pegawaiJenisKelamin: kontrak.pihakKedua.jenisKelamin || 'Laki - Laki',
    pegawaiPendidikan: '',
    pegawaiJabatan: kontrak.pihakKedua.jabatan || 'Guru Kontrak Sekolah',
    pegawaiAlamat: kontrak.pihakKedua.alamatDomisili || kontrak.pihakKedua.alamatKtp || '-',
    pegawaiNoHp: kontrak.pihakKedua.noHp || '-',
    unitTugas: schoolName,
    tahunAnggaranBaru: nextYear,
    masaMulaiBaru,
    masaSelesaiBaru,
    predikatEvaluasi: 'Cakap & Memenuhi Persyaratan (Baik)',
    dasarEvaluasi: 'Evaluasi Kinerja dan Analisis Kebutuhan Guru/Pegawai',
    keteranganHonorarium: 'Dibayarkan setiap bulan sesuai anggaran sekolah dan ketentuan perjanjian kerja',
    checklistPersyaratan: DEFAULT_SK_INDIVIDU_CHECKLIST()
  };

  const preset = SK_PRESETS.find(p => p.id === 'sk_individu_kontrak')!;
  const synced = syncSkIndividuWording(detail, profile);

  return {
    id: `sk-ind-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    presetId: 'sk_individu_kontrak',
    kodeKlasifikasi: preset.kodeKlasifikasi,
    nomorSk: buildSkNomorSurat(preset.kodeKlasifikasi, sequence, todayIso),
    tentang: synced.tentang,
    pejabatPenetapJudul: `KEPALA ${schoolUpper}`,
    tahunAnggaranAtauPelajaran: synced.tahunAnggaranAtauPelajaran,
    tanggalDitetapkan: todayIso,
    tempatDitetapkan: kontrak.kotaTtd || profile.kota || 'Surabaya',
    statusSk: 'Draf',
    menimbang: synced.menimbang,
    mengingat: [...preset.mengingat],
    memperhatikan: synced.memperhatikan,
    menetapkanJudul: synced.menetapkanJudul,
    diktumList: synced.diktumList,
    sertakanLampiran: false,
    judulLampiran: preset.judulLampiran,
    personelList: [
      {
        id: `skp-ind-${Date.now()}`,
        sourceType: detail.pegawaiSourceType,
        sourceId: detail.pegawaiSourceId,
        nama: detail.pegawaiNama,
        nip: detail.pegawaiNip || '-',
        pangkatGol: '-',
        jabatanAsal: detail.pegawaiJabatan,
        jabatanDalamSk: `Perpanjangan ${detail.pegawaiJabatan}`,
        uraianTugas: `Masa berlaku ${formatTanggalIndoPanjang(masaMulaiBaru)} s.d. ${formatTanggalIndoPanjang(masaSelesaiBaru)}`
      }
    ],
    skIndividuDetail: detail,
    penandatanganNama: kontrak.pihakPertama?.nama || profile.kepalaSekolah || 'Tri Kurniawati, M.Pd.',
    penandatanganNip: kontrak.pihakPertama?.nip || profile.nipKepalaSekolah || '197203251997032003',
    penandatanganPangkatGol:
      kontrak.pihakPertama?.pangkatGolongan || profile.pangkatKepsek || 'Pembina Tk. I (IV/b)',
    penandatanganJabatan: 'Kepala Sekolah',
    tembusan: [...preset.tembusan],
    tampilkanTtdStempel: true,
    tampilkanQrVerifikasi: true,
    recordedToSuratKeluar: false,
    updatedAt: new Date().toISOString()
  };
};

export const createSkRecordFromPreset = (
  presetId: SkKategoriPresetId,
  profile: SchoolProfile,
  sequence: number,
  guruList: Guru[],
  tendikList: Tendik[]
): SkKeputusanRecord => {
  const preset = SK_PRESETS.find(p => p.id === presetId) || SK_PRESETS[0];
  const todayIso = new Date().toISOString().split('T')[0];
  const schoolName = profile.namaSekolah || 'SMA Negeri 9 Surabaya';
  const schoolUpper = schoolName.toUpperCase();

  if (presetId === 'sk_individu_kontrak') {
    const firstPerson = guruList[0] || tendikList[0];
    const firstType: 'guru' | 'tendik' | 'manual' = guruList[0]
      ? 'guru'
      : tendikList[0]
        ? 'tendik'
        : 'manual';
    const nextYear = new Date().getFullYear() + 1;
    const detail: SkIndividuKontrakDetail = {
      pegawaiSourceType: firstType,
      pegawaiSourceId: firstPerson?.id,
      pegawaiNama: firstPerson
        ? `${firstPerson.nama}${firstPerson.gelar ? `, ${firstPerson.gelar}` : ''}`.toUpperCase()
        : '',
      pegawaiNip: firstPerson?.nip || '',
      pegawaiTempatTanggalLahir: formatPegawaiTempatTanggalLahir(firstPerson),
      pegawaiJenisKelamin: firstPerson?.jenisKelamin === 'P' ? 'Perempuan' : 'Laki - Laki',
      pegawaiPendidikan: '',
      pegawaiJabatan:
        firstType === 'tendik'
          ? firstPerson?.jabatan || 'Tenaga Kependidikan Kontrak Sekolah'
          : 'Guru Kontrak Sekolah',
      pegawaiAlamat: firstPerson?.alamatJalan || `${profile.kota || 'Surabaya'}`,
      pegawaiNoHp: firstPerson?.noHp || firstPerson?.hp || '-',
      unitTugas: schoolName,
      tahunAnggaranBaru: nextYear,
      masaMulaiBaru: `${nextYear}-01-01`,
      masaSelesaiBaru: `${nextYear}-12-31`,
      predikatEvaluasi: 'Cakap & Memenuhi Persyaratan (Baik)',
      dasarEvaluasi: 'Evaluasi Kinerja dan Analisis Kebutuhan Guru/Pegawai',
      keteranganHonorarium: 'Dibayarkan setiap bulan sesuai anggaran sekolah dan ketentuan perjanjian kerja',
      checklistPersyaratan: DEFAULT_SK_INDIVIDU_CHECKLIST()
    };
    const synced = syncSkIndividuWording(detail, profile);
    return {
      id: `sk-ind-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      presetId: 'sk_individu_kontrak',
      kodeKlasifikasi: preset.kodeKlasifikasi,
      nomorSk: buildSkNomorSurat(preset.kodeKlasifikasi, sequence, todayIso),
      tentang: synced.tentang,
      pejabatPenetapJudul: `KEPALA ${schoolUpper}`,
      tahunAnggaranAtauPelajaran: synced.tahunAnggaranAtauPelajaran,
      tanggalDitetapkan: todayIso,
      tempatDitetapkan: profile.kota || 'Surabaya',
      statusSk: 'Draf',
      menimbang: synced.menimbang,
      mengingat: [...preset.mengingat],
      memperhatikan: synced.memperhatikan,
      menetapkanJudul: synced.menetapkanJudul,
      diktumList: synced.diktumList,
      sertakanLampiran: false,
      judulLampiran: preset.judulLampiran,
      personelList: [],
      skIndividuDetail: detail,
      penandatanganNama: profile.kepalaSekolah || 'Tri Kurniawati, M.Pd.',
      penandatanganNip: profile.nipKepalaSekolah || '197203251997032003',
      penandatanganPangkatGol: profile.pangkatKepsek || 'Pembina Utama Muda (IV/c)',
      penandatanganJabatan: 'Kepala Sekolah',
      tembusan: [...preset.tembusan],
      tampilkanTtdStempel: true,
      tampilkanQrVerifikasi: true,
      recordedToSuratKeluar: false,
      updatedAt: new Date().toISOString()
    };
  }

  let initialPersonel: SkPersonelItem[] = [];
  if (preset.defaultRolesFilter === 'guru') {
    initialPersonel = guruList.slice(0, 6).map((g, idx) =>
      mapGtkToSkPersonel(
        g,
        'guru',
        idx === 0 ? 'Koordinator / Pembimbing Utama' : 'Guru Pengampu / Anggota'
      )
    );
  } else if (preset.defaultRolesFilter === 'tendik') {
    initialPersonel = tendikList.slice(0, 6).map((t, idx) =>
      mapGtkToSkPersonel(
        t,
        'tendik',
        idx === 0 ? 'Koordinator Administrasi TU' : 'Staf Pelaksana Tata Usaha'
      )
    );
  } else {
    const pickGuru = guruList.slice(0, 4).map((g, idx) =>
      mapGtkToSkPersonel(g, 'guru', idx === 0 ? 'Ketua Pelaksana' : 'Anggota')
    );
    const pickTendik = tendikList.slice(0, 2).map((t, idx) =>
      mapGtkToSkPersonel(t, 'tendik', idx === 0 ? 'Sekretaris / Administrasi' : 'Anggota Teknis')
    );
    initialPersonel = [...pickGuru, ...pickTendik];
  }

  return {
    id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    presetId: preset.id,
    kodeKlasifikasi: preset.kodeKlasifikasi,
    nomorSk: buildSkNomorSurat(preset.kodeKlasifikasi, sequence, todayIso),
    tentang: preset.tentangDefault,
    pejabatPenetapJudul: `KEPALA ${schoolUpper}`,
    tahunAnggaranAtauPelajaran: preset.tahunDefault,
    tanggalDitetapkan: todayIso,
    tempatDitetapkan: profile.kota || 'Surabaya',
    statusSk: 'Ditetapkan',
    menimbang: [...preset.menimbang],
    mengingat: [...preset.mengingat],
    memperhatikan: [...preset.memperhatikan],
    menetapkanJudul: `KEPUTUSAN KEPALA ${schoolUpper} TENTANG ${preset.tentangDefault}.`,
    diktumList: preset.diktumList.map((d, idx) => ({
      id: `dik-${Date.now()}-${idx}`,
      label: d.label,
      isi: d.isi
    })),
    sertakanLampiran: true,
    judulLampiran: preset.judulLampiran,
    personelList: initialPersonel,
    penandatanganNama: profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.',
    penandatanganNip: profile.nipKepalaSekolah || '197203251997032003',
    penandatanganPangkatGol: profile.pangkatKepsek || 'Pembina Utama Muda (IV/c)',
    penandatanganJabatan: 'Kepala Sekolah',
    tembusan: [...preset.tembusan],
    tampilkanTtdStempel: true,
    tampilkanQrVerifikasi: true,
    recordedToSuratKeluar: false,
    updatedAt: new Date().toISOString()
  };
};
