import {
  ProgramKerjaTuAgendaBulanItem,
  ProgramKerjaTuBidangItem,
  ProgramKerjaTuBundle,
  ProgramKerjaTuKoordinasiItem,
  ProgramKerjaTuRapatPeserta,
  ProgramKerjaTuStafItem,
  SchoolProfile,
  Tendik
} from '../types';

export const BULAN_INDONESIA_2026: { index: number; nama: string }[] = [
  { index: 1, nama: 'Januari' },
  { index: 2, nama: 'Februari' },
  { index: 3, nama: 'Maret' },
  { index: 4, nama: 'April' },
  { index: 5, nama: 'Mei' },
  { index: 6, nama: 'Juni' },
  { index: 7, nama: 'Juli' },
  { index: 8, nama: 'Agustus' },
  { index: 9, nama: 'September' },
  { index: 10, nama: 'Oktober' },
  { index: 11, nama: 'November' },
  { index: 12, nama: 'Desember' }
];

export const URUSAN_TU_LABELS = [
  'Koordinasi & Manajemen TU',
  'Kepegawaian & e-Kinerja (GTK)',
  'Kesiswaan & Dapodik',
  'Persuratan & Kearsipan Dinamis',
  'Keuangan, RKAS & BOSP/BPOPP',
  'Sarana Prasarana & Aset (BMD)',
  'Layanan Kurikulum & Ujian',
  'Humas, Layanan Publik & 7K'
];

const formatUpperNama = (raw?: string): string =>
  (raw || '').trim().replace(/\s+/g, ' ').toUpperCase();

export const formatNamaGelarTu = (nama: string, gelar?: string): string => {
  const n = formatUpperNama(nama);
  const g = (gelar || '').trim();
  if (!n) return '-';
  return g ? `${n}, ${g}` : n;
};

const inferUrusanDariJabatan = (
  jabatan: string,
  isKoordinator: boolean
): { jabatanTu: string; urusanUtama: string; rincianTugas: string } => {
  if (isKoordinator) {
    return {
      jabatanTu: 'Koordinator Tata Usaha',
      urusanUtama: 'Koordinasi & Manajemen TU / Urusan Kepegawaian',
      rincianTugas:
        'Mengkoordinasikan seluruh urusan ketatausahaan sekolah, menyusun rancangan & agenda kerja tahunan TU, mengendalikan administrasi kepegawaian (SKP, e-Presensi BKD, cuti, KGB/pangkat), serta melaporkan realisasi program kepada Kepala Sekolah.'
    };
  }
  const j = (jabatan || '').toLowerCase();
  if (j.includes('bos') || j.includes('bendahara') || j.includes('keuangan')) {
    return {
      jabatanTu: 'Pelaksana Urusan Keuangan',
      urusanUtama: 'Keuangan, RKAS & BOSP / BPOPP',
      rincianTugas:
        'Mengelola penatausahaan keuangan BOSP/BPOPP dan RKAS sekolah, verifikasi SPJ/kuitansi belanja, rekonsiliasi pajak serta pelaporan ARKAS berkala.'
    };
  }
  if (j.includes('kesiswaan') || j.includes('dapodik') || j.includes('operator')) {
    return {
      jabatanTu: 'Pelaksana Urusan Kesiswaan & Dapodik',
      urusanUtama: 'Kesiswaan, Dapodik & Buku Induk',
      rincianTugas:
        'Mengelola pemutakhiran data Dapodik, buku induk siswa, mutasi masuk/keluar, legalisasi dokumen siswa, serta administrasi SPMB/PPDB dan ijazah.'
    };
  }
  if (j.includes('surat') || j.includes('arsip') || j.includes('agenda')) {
    return {
      jabatanTu: 'Pelaksana Urusan Persuratan & Kearsipan',
      urusanUtama: 'Persuratan & Kearsipan Dinamis',
      rincianTugas:
        'Mengelola registrasi surat masuk/keluar, lembar disposisi pimpinan, penomoran naskah dinas, layanan tamu/front office, serta penataan arsip aktif dan inaktif.'
    };
  }
  if (j.includes('sarpras') || j.includes('inventaris') || j.includes('bmd') || j.includes('aset')) {
    return {
      jabatanTu: 'Pelaksana Urusan Sarana Prasarana & BMD',
      urusanUtama: 'Sarana Prasarana & Aset (BMD)',
      rincianTugas:
        'Melaksanakan pencatatan inventaris barang milik daerah (KIB/KIR), penomoran aset ruangan, pengajuan pemeliharaan fasilitas sekolah, dan stock opname akhir tahun.'
    };
  }
  if (j.includes('kepegawaian') || j.includes('sdm')) {
    return {
      jabatanTu: 'Pelaksana Urusan Kepegawaian',
      urusanUtama: 'Kepegawaian & e-Kinerja (GTK)',
      rincianTugas:
        'Mengelola berkas DUK/bezzeting GTK, rekap kehadiran bulanan, pengajuan cuti dinas, penerbitan SK pembagian tugas, serta arsip SKP/e-Kinerja.'
    };
  }
  if (j.includes('pustaka') || j.includes('perpus')) {
    return {
      jabatanTu: 'Pengelola Layanan Perpustakaan',
      urusanUtama: 'Layanan Kurikulum & Ujian',
      rincianTugas:
        'Mengelola katalog koleksi buku ajar dan literasi, layanan sirkulasi peminjaman buku siswa/guru, serta dukungan administrasi perangkat asesmen sekolah.'
    };
  }
  if (j.includes('laboran') || j.includes('lab')) {
    return {
      jabatanTu: 'Laboran & Pendukung Praktikum',
      urusanUtama: 'Sarana Prasarana & Layanan Kurikulum',
      rincianTugas:
        'Menyiapkan alat dan bahan praktikum laboratorium, inventarisasi perangkat lab, serta menjaga K3 ruang praktikum.'
    };
  }
  if (j.includes('keamanan') || j.includes('satpam') || j.includes('penjaga')) {
    return {
      jabatanTu: 'Petugas Keamanan & Ketertiban (7K)',
      urusanUtama: 'Humas, Layanan Publik & 7K',
      rincianTugas:
        'Menjaga keamanan lingkungan sekolah 24 jam sesuai sif, mencatat buku tamu/kendaraan, serta mendukung ketertiban area gerbang sekolah.'
    };
  }
  if (j.includes('kebersihan') || j.includes('caraka')) {
    return {
      jabatanTu: 'Petugas Kebersihan & Caraka',
      urusanUtama: 'Humas, Layanan Publik & 7K',
      rincianTugas:
        'Menjaga kebersihan ruang pimpinan, ruang TU, kelas, sanitasi dan taman sekolah serta membantu distribusi surat/dokumen internal.'
    };
  }
  return {
    jabatanTu: jabatan ? `Staf ${jabatan}` : 'Staf Pelaksana Tata Usaha',
    urusanUtama: 'Koordinasi & Layanan Administrasi Umum',
    rincianTugas:
      'Melaksanakan tugas ketatausahaan umum, layanan administrasi GTK/siswa, dan dukungan kegiatan operasional sekolah sesuai arahan Koordinator TU.'
  };
};

export const buildDefaultStafTuFromTendik = (tendikList: Tendik[]): ProgramKerjaTuStafItem[] => {
  const koordinatorToken = 'DWI WAHYU BUDIONO';
  const sorted = [...tendikList].sort((a, b) => {
    const aIsKoord = formatUpperNama(a.nama).includes(koordinatorToken) ? 0 : 1;
    const bIsKoord = formatUpperNama(b.nama).includes(koordinatorToken) ? 0 : 1;
    if (aIsKoord !== bIsKoord) return aIsKoord - bIsKoord;
    return formatUpperNama(a.nama).localeCompare(formatUpperNama(b.nama), 'id');
  });

  if (sorted.length === 0) {
    return [
      {
        id: 'staf-koord-dwi',
        nama: 'DWI WAHYU BUDIONO',
        gelar: 'S.Sos',
        nip: '198009092014121003',
        statusKepegawaian: 'PNS',
        jabatanTu: 'Koordinator Tata Usaha',
        urusanUtama: 'Koordinasi & Manajemen TU / Urusan Kepegawaian',
        rincianTugas:
          'Mengkoordinasikan seluruh urusan ketatausahaan sekolah, menyusun rancangan & agenda kerja tahunan TU, mengendalikan administrasi kepegawaian, dan melaporkan capaian kepada Kepala Sekolah.'
      }
    ];
  }

  return sorted.map((t, idx) => {
    const namaUpper = formatUpperNama(t.nama);
    const isKoord = namaUpper.includes(koordinatorToken);
    const inferred = inferUrusanDariJabatan(t.jabatan || '', isKoord);
    return {
      id: `staf-tu-${t.id || idx + 1}`,
      sourceId: t.id,
      nama: namaUpper,
      gelar: t.gelar?.trim() || undefined,
      nip: (t.nip || '').trim() || '-',
      statusKepegawaian: t.statusKepegawaian || t.status || 'Tenaga Kependidikan',
      jabatanTu: inferred.jabatanTu,
      urusanUtama: inferred.urusanUtama,
      rincianTugas: inferred.rincianTugas
    };
  });
};

export const buildDefaultRapatPesertaFromStaf = (
  stafList: ProgramKerjaTuStafItem[],
  profile: SchoolProfile
): ProgramKerjaTuRapatPeserta[] => {
  const rows: ProgramKerjaTuRapatPeserta[] = [
    {
      id: 'peserta-ks',
      nama: formatUpperNama(profile.kepalaSekolah || 'KEPALA SEKOLAH'),
      jabatan: 'Kepala Sekolah (Pembina / Pengarah)',
      unsur: 'Pimpinan Sekolah',
      hadir: true,
      keterangan: 'Memberikan arahan kebijakan & pengesahan program kerja TU 2026'
    }
  ];

  stafList.forEach((staf, idx) => {
    rows.push({
      id: `peserta-${staf.id || idx + 1}`,
      nama: formatNamaGelarTu(staf.nama, staf.gelar),
      jabatan: staf.jabatanTu,
      unsur: staf.urusanUtama,
      hadir: true,
      keterangan: staf.nama.includes('DWI WAHYU BUDIONO')
        ? 'Pemimpin Rapat & Koordinator TU'
        : 'Peserta Rapat Koordinasi Awal TU'
    });
  });

  return rows;
};

const DEFAULT_KOORDINASI_LIST: ProgramKerjaTuKoordinasiItem[] = [
  {
    id: 'koor-1',
    unsurTerkait: 'Kepala Sekolah',
    mekanismeFrekuensi: 'Rapat Pimpinan Mingguan & Laporan Bulanan (Setiap Senin / Akhir Bulan)',
    fokusKoordinasi:
      'Persetujuan naskah dinas, disposisi surat masuk penting, evaluasi kehadiran/SKP pegawai, penandatanganan SK, serta sinkronisasi RKAS.',
    outputDokumen: 'Lembar Disposisi, Rekap Presensi & Analisis SKP, SK Kepala Sekolah, Laporan Bulanan TU',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos'
  },
  {
    id: 'koor-2',
    unsurTerkait: 'Wakasek Bidang Kurikulum & Tim Asesmen',
    mekanismeFrekuensi: 'Koordinasi Terjadwal Awal Semester, STS, PSAS, dan Ujian Sekolah',
    fokusKoordinasi:
      'Penyiapan kartu peserta ujian, denah & nomor ruang, daftar hadir siswa/pengawas, berita acara ujian, buku induk nilai rapor, serta penerbitan ijazah/transkrip.',
    outputDokumen: 'Kartu Ujian, Berita Acara PSAS, SK Panitia & Jadwal Pengawas, Buku Induk Nilai',
    penanggungJawab: 'Koordinator TU & Operator Kurikulum/Dapodik'
  },
  {
    id: 'koor-3',
    unsurTerkait: 'Wakasek Bidang Kesiswaan & Pembina Ekstrakurikuler',
    mekanismeFrekuensi: 'Koordinasi Berkala Bulanan & Masa SPMB/PPDB',
    fokusKoordinasi:
      'Validasi data siswa baru (SPMB), pencatatan buku induk, surat mutasi masuk/keluar, surat keterangan siswa aktif, serta dukungan administrasi beasiswa PIP/KIP.',
    outputDokumen: 'Buku Induk Siswa, Surat Keterangan/Mutasi, Data Dapodik Peserta Didik Valid',
    penanggungJawab: 'Urusan Kesiswaan & Operator Dapodik'
  },
  {
    id: 'koor-4',
    unsurTerkait: 'Wakasek Bidang Sarana Prasarana & Bendahara',
    mekanismeFrekuensi: 'Koordinasi Dwimingguan & Rekonsiliasi Triwulanan BOSP/BPOPP',
    fokusKoordinasi:
      'Perencanaan pengadaan barang/jasa sekolah sesuai RKAS, pemeliharaan gedung & kelas (R-1 s.d. R-22), pencatatan aset BMD (KIB/KIR), dan penyusunan SPJ.',
    outputDokumen: 'RKAS & ARKAS, SPJ BOSP/BPOPP, Daftar Inventaris Ruangan (KIR), Berita Acara Aset',
    penanggungJawab: 'Bendahara BOS & Urusan Sarpras/BMD'
  },
  {
    id: 'koor-5',
    unsurTerkait: 'Wakasek Bidang Humas & Komite Sekolah',
    mekanismeFrekuensi: 'Koordinasi Insidental & Rapat Pleno Semesteran',
    fokusKoordinasi:
      'Pelayanan informasi publik (PPID), penerimaan tamu kedinasan, pengelolaan surat undangan wali murid/komite, serta penyampaian berita resmi sekolah.',
    outputDokumen: 'Buku Tamu, Surat Undangan Rapat Pleno, Notulen & Dokumentasi Layanan Publik',
    penanggungJawab: 'Urusan Persuratan & Pelayanan Publik'
  },
  {
    id: 'koor-6',
    unsurTerkait: 'Cabang Dinas Pendidikan Wil. Sidoarjo & Dinas Pendidikan Prov. Jatim / BKD',
    mekanismeFrekuensi: 'Pelaporan Bulanan, Triwulanan & Tahunan Sesuai Kalender Dinas',
    fokusKoordinasi:
      'Pelaporan presensi elektronik (E-Presensi BKD), pengajuan cuti pegawai via e-Master, sinkronisasi Dapodik/ANBK, laporan realisasi BOSP/BPOPP, dan usulan KGB/pangkat.',
    outputDokumen: 'Rekap E-Presensi Bulanan, Form Cuti e-Master, Laporan SPJ Triwulan, Sinkronisasi Dapodik',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos & Tim Operator/Keuangan'
  }
];

const DEFAULT_BIDANG_PROGRAM_LIST: ProgramKerjaTuBidangItem[] = [
  {
    id: 'bid-1',
    kode: 'TU-01',
    bidangUrusan: 'Koordinasi & Manajemen Tata Usaha',
    tujuanProgram:
      'Mewujudkan tata kelola administrasi sekolah yang terencana, akuntabel, dan responsif terhadap kebutuhan pimpinan serta warga sekolah.',
    kegiatanPokok:
      'Penyusunan Program Kerja TU 2026, rapat koordinasi awal tahun & evaluasi bulanan staf TU, pembagian beban kerja staf, serta pengendalian SOP layanan.',
    indikatorKeberhasilan:
      '100% staf memiliki uraian tugas tertulis; rapat koordinasi bulanan terlaksana minimal 12 kali setahun.',
    targetOutput: 'Dokumen Proker TU 2026, 12 Notulen Rapat Bulanan, Laporan Kinerja Akhir Tahun TU',
    waktuPelaksanaan: 'Januari – Desember 2026',
    sumberDana: 'BPOPP / Operasional Sekolah',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    statusPelaksanaan: 'Berjalan'
  },
  {
    id: 'bid-2',
    kode: 'TU-02',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    tujuanProgram:
      'Menjamin tertib administrasi ASN (PNS/PPPK) maupun GTT/PTT dalam hal presensi, hak cuti, penilaian kinerja (SKP), dan pemenuhan SK penugasan.',
    kegiatanPokok:
      'Monitoring harian & rekap bulanan E-Presensi BKD, analisis kehadiran untuk Kepala Sekolah, pemrosesan form cuti e-Master, penerbitan SK Pembagian Tugas/Panitia, dan arsip SKP/DUK.',
    indikatorKeberhasilan:
      'Rekap presensi & analisis KS terbit paling lambat tanggal 3 setiap bulan; zero tunggakan berkas cuti/KGB.',
    targetOutput: '12 Laporan Presensi BKD, Berkas SKP Tahunan, Arsip DUK/Bezzeting, SK Dinas & Form Cuti',
    waktuPelaksanaan: 'Januari – Desember 2026 (Rutin Bulanan)',
    sumberDana: 'Rutin / Non-Biaya & BPOPP',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    statusPelaksanaan: 'Berjalan'
  },
  {
    id: 'bid-3',
    kode: 'TU-03',
    bidangUrusan: 'Kesiswaan, Dapodik & Buku Induk',
    tujuanProgram:
      'Menyajikan data peserta didik yang akurat, mutakhir, dan sinkron antara fisik Buku Induk, Dapodik Kemendikdasmen, dan layanan SPMB.',
    kegiatanPokok:
      'Pemutakhiran Dapodik Semester Genap 2025/2026 & Ganjil 2026/2027, registrasi Buku Induk Siswa baru & mutasi, dukungan administrasi SPMB 2026, serta penulisan/penyerahan ijazah kelas XII.',
    indikatorKeberhasilan:
      'Sinkronisasi Dapodik selesai sebelum batas cut-off Bos/PIP; 100% siswa tercatat lengkap di Buku Induk.',
    targetOutput: 'Buku Induk Siswa Tervalidasi, Backup Dapodik Semesteran, Arsip Mutasi & Tanda Terima Ijazah',
    waktuPelaksanaan: 'Januari – Desember 2026',
    sumberDana: 'BOSP Reguler',
    penanggungJawab: 'Urusan Kesiswaan & Operator Dapodik',
    statusPelaksanaan: 'Berjalan'
  },
  {
    id: 'bid-4',
    kode: 'TU-04',
    bidangUrusan: 'Persuratan & Kearsipan Dinamis',
    tujuanProgram:
      'Menertibkan alur naskah dinas masuk dan keluar sesuai Permendagri/Tata Naskah Dinas Pemprov Jatim serta memudahkan temu balik arsip.',
    kegiatanPokok:
      'Pencatatan digital & fisik buku agenda surat masuk/keluar, pengajuan lembar disposisi ke Kepala Sekolah, digitalisasi arsip (scan PDF), serta penyusutan/pemilahan arsip inaktif akhir tahun.',
    indikatorKeberhasilan:
      'Setiap surat masuk diproses maksimal 1x24 jam; 100% surat keluar memiliki nomor klasifikasi resmi & salinan digital.',
    targetOutput: 'Buku Agenda Digital & Cetak, Arsip Ordner Per Klasifikasi, Jadwal Retensi Arsip',
    waktuPelaksanaan: 'Januari – Desember 2026 (Harian)',
    sumberDana: 'BPOPP / ATK Kantor',
    penanggungJawab: 'Urusan Persuratan & Kearsipan',
    statusPelaksanaan: 'Berjalan'
  },
  {
    id: 'bid-5',
    kode: 'TU-05',
    bidangUrusan: 'Keuangan, RKAS & BOSP/BPOPP',
    tujuanProgram:
      'Memastikan perencanaan, pembelanjaan, pembukuan, dan pelaporan dana BOSP serta BPOPP berjalan transparan, tepat guna, dan bebas temuan audit.',
    kegiatanPokok:
      'Penyusunan & pergeseran RKAS/ARKAS 2026, verifikasi bukti belanja dan pemungutan/penyetoran pajak, penutupan buku kas bulanan, serta pelaporan realisasi tahap I dan II ke Dinas/Inspektorat.',
    indikatorKeberhasilan:
      'SPJ bulanan tutup buku tepat waktu tiap akhir bulan; pelaporan tahap I & II disahkan 100% tanpa revisi mayor.',
    targetOutput: 'Dokumen RKAS 2026, BKU & SPJ Bulanan, Bukti Setor Pajak, Laporan Realisasi BOSP/BPOPP',
    waktuPelaksanaan: 'Januari – Desember 2026',
    sumberDana: 'BOSP & BPOPP',
    penanggungJawab: 'Bendahara BOS & Pelaksana Keuangan',
    statusPelaksanaan: 'Berjalan'
  },
  {
    id: 'bid-6',
    kode: 'TU-06',
    bidangUrusan: 'Sarana Prasarana & Aset (BMD)',
    tujuanProgram:
      'Menjaga kesiapan ruang belajar, perangkat TIK, dan tertib pencatatan Barang Milik Daerah (BMD) guna mendukung pembelajaran optimal.',
    kegiatanPokok:
      'Pemutakhiran Kartu Inventaris Barang (KIB) & Kartu Inventaris Ruangan (KIR) R-1 s.d. R-22, pemeliharaan AC/jaringan/fasilitas kelas, pengajuan usulan penghapusan barang rusak berat, serta stock opname semesteran.',
    indikatorKeberhasilan:
      '100% ruangan memiliki KIR terbaru yang terpasang; laporan BMD semester I & II rekonsiliasi tepat waktu dengan Cabdin.',
    targetOutput: 'KIB A–E Terkini, KIR Setiap Ruangan, Berita Acara Rekonsiliasi BMD & Stock Opname',
    waktuPelaksanaan: 'Januari – Desember 2026',
    sumberDana: 'BOSP Pemeliharaan & BPOPP',
    penanggungJawab: 'Urusan Sarpras & Pengurus Barang',
    statusPelaksanaan: 'Terjadwal'
  },
  {
    id: 'bid-7',
    kode: 'TU-07',
    bidangUrusan: 'Layanan Kurikulum & Ujian Sekolah',
    tujuanProgram:
      'Memberikan dukungan administratif penuh atas pelaksanaan STS, PSAS, Asesmen Nasional (ANBK), TKA/Ujian Akhir, dan pencetakan dokumen kelengkapan ujian.',
    kegiatanPokok:
      'Penerbitan kartu peserta ujian berfoto & QR, label nomor ruang ujian, jadwal & kartu panitia pengawas, daftar hadir peserta/pengawas, berita acara pelaksanaan, serta pengisian rapor di Buku Induk.',
    indikatorKeberhasilan:
      'Seluruh perangkat administrasi ujian siap H-3 sebelum hari pertama ujian.',
    targetOutput: 'Kartu Peserta, Tempel Ruang, Kartu Pengawas, Daftar Hadir & Berita Acara Ujian',
    waktuPelaksanaan: 'Maret, Mei/Juni, September & Desember 2026',
    sumberDana: 'BOSP Kegiatan Asesmen',
    penanggungJawab: 'Tim Administrasi Ujian & Operator TU',
    statusPelaksanaan: 'Terjadwal'
  },
  {
    id: 'bid-8',
    kode: 'TU-08',
    bidangUrusan: 'Humas, Layanan Publik & 7K',
    tujuanProgram:
      'Menciptakan pelayanan publik prima (ramah, cepat, jelas) serta menjaga keamanan, kebersihan, ketertiban, dan kenyamanan lingkungan sekolah.',
    kegiatanPokok:
      'Operasional meja pelayanan terpadu (PTSP) TU, pendataan tamu & legalisasi alumni, penjadwalan piket kebersihan & penjagaan keamanan 24 jam, serta dukungan acara resmi sekolah (HUT RI, Wisuda/Pelepasan, Rapat Pleno).',
    indikatorKeberhasilan:
      'Tingkat kepuasan layanan tamu/wali murid minimal kategori Baik; lingkungan sekolah bersih dan aman sepanjang tahun.',
    targetOutput: 'SOP Layanan Publik & Buku Tamu, Jadwal Piket 7K, Laporan Ketertiban & Dokumentasi Acara',
    waktuPelaksanaan: 'Januari – Desember 2026 (Harian)',
    sumberDana: 'BPOPP / Operasional Sekolah',
    penanggungJawab: 'Petugas Layanan Publik, Keamanan & Kebersihan',
    statusPelaksanaan: 'Berjalan'
  }
];

const DEFAULT_AGENDA_TAHUNAN_2026: ProgramKerjaTuAgendaBulanItem[] = [
  // JANUARI
  {
    id: 'ag-2026-01-1',
    bulanIndex: 1,
    bulanNama: 'Januari',
    mingguTanggal: '05 – 09 Jan 2026',
    bidangUrusan: 'Koordinasi & Manajemen TU',
    uraianKegiatan: 'Rapat Koordinasi Awal Permulaan Tahun 2026, penetapan pembagian tugas staf TU & pengesahan Program Kerja TU 2026',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Notulen Rapat Awal, Daftar Hadir, Dokumen Proker TU 2026',
    anggaranSumber: 'BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Dilaksanakan minggu pertama masuk kerja Semester Genap'
  },
  {
    id: 'ag-2026-01-2',
    bulanIndex: 1,
    bulanNama: 'Januari',
    mingguTanggal: '12 – 23 Jan 2026',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    uraianKegiatan: 'Penyusunan & penetapan kontrak SKP Tahun 2026 seluruh Guru & Tendik, pemutakhiran DUK, serta rekap E-Presensi Januari',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Dokumen Target SKP 2026, DUK Awal Tahun, Rekap Presensi Jan',
    anggaranSumber: 'Rutin / Non-Biaya',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Koordinasi langsung dengan Kepala Sekolah'
  },
  {
    id: 'ag-2026-01-3',
    bulanIndex: 1,
    bulanNama: 'Januari',
    mingguTanggal: '19 – 30 Jan 2026',
    bidangUrusan: 'Keuangan, RKAS & BOSP/BPOPP',
    uraianKegiatan: 'Finalisasi penyusunan RKAS/ARKAS Tahun Anggaran 2026 & penyiapan administrasi pencairan BOSP Tahap I',
    penanggungJawab: 'Bendahara BOSP / BPOPP',
    targetDokumen: 'Lembar RKAS 2026 Disahkan & Kertas Kerja Anggaran',
    anggaranSumber: 'BOSP & BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Sinkron dengan ARKAS Dinas Pendidikan'
  },
  // FEBRUARI
  {
    id: 'ag-2026-02-1',
    bulanIndex: 2,
    bulanNama: 'Februari',
    mingguTanggal: '02 – 06 Feb 2026',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    uraianKegiatan: 'Rekapitulasi & analisis kehadiran GTK bulan Januari untuk pertimbangan Kepala Sekolah + evaluasi berkala bulanan TU',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Analisis Presensi KS Jan & Notulen Rapat Evaluasi Feb',
    anggaranSumber: 'Rutin',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Laporan disiplin bulanan'
  },
  {
    id: 'ag-2026-02-2',
    bulanIndex: 2,
    bulanNama: 'Februari',
    mingguTanggal: '09 – 27 Feb 2026',
    bidangUrusan: 'Kesiswaan & Dapodik',
    uraianKegiatan: 'Verifikasi data NISN & kelengkapan peserta didik kelas XII persiapan PDSS/SNBP serta sinkronisasi Dapodik Semester Genap',
    penanggungJawab: 'Operator Dapodik & Urusan Kesiswaan',
    targetDokumen: 'Berita Acara Cut-Off Dapodik & Validasi Data Kelas XII',
    anggaranSumber: 'BOSP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Mendukung kesiapan SNBP & Ujian Akhir'
  },
  // MARET
  {
    id: 'ag-2026-03-1',
    bulanIndex: 3,
    bulanNama: 'Maret',
    mingguTanggal: '02 – 13 Mar 2026',
    bidangUrusan: 'Layanan Kurikulum & Ujian',
    uraianKegiatan: 'Penyiapan administrasi Ujian Sekolah / Asesmen Kelas XII & STS Genap (Kartu Peserta, Denah & Nomor Ruang, Jadwal Pengawas, Berita Acara)',
    penanggungJawab: 'Tim Administrasi Ujian & TU',
    targetDokumen: 'Kartu Ujian, Kartu Pengawas, Daftar Hadir & Berita Acara',
    anggaranSumber: 'BOSP Asesmen',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Koordinasi erat dengan Waka Kurikulum'
  },
  {
    id: 'ag-2026-03-2',
    bulanIndex: 3,
    bulanNama: 'Maret',
    mingguTanggal: '23 – 31 Mar 2026',
    bidangUrusan: 'Keuangan, RKAS & BOSP/BPOPP',
    uraianKegiatan: 'Tutup buku kas Triwulan I, penyusunan SPJ BOSP/BPOPP Triwulan I, serta penyetoran & pelaporan SPT Tahunan Pajak Pegawai',
    penanggungJawab: 'Bendahara & Staf Keuangan',
    targetDokumen: 'SPJ Triwulan I & Rekap Bukti Potong Pajak 1721-A2',
    anggaranSumber: 'BOSP & BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Audit internal sebelum diserahkan ke Cabdin'
  },
  // APRIL
  {
    id: 'ag-2026-04-1',
    bulanIndex: 4,
    bulanNama: 'April',
    mingguTanggal: '01 – 15 Apr 2026',
    bidangUrusan: 'Persuratan & Kearsipan Dinamis',
    uraianKegiatan: 'Penataan & digitalisasi arsip surat masuk/keluar Triwulan I + persiapan administrasi SPMB/PPDB Tahun Pelajaran 2026/2027',
    penanggungJawab: 'Urusan Persuratan & Operator PPDB',
    targetDokumen: 'Ordner Arsip TW I, Draf SK Panitia SPMB & Brosur Layanan',
    anggaranSumber: 'BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Menindaklanjuti Juknis SPMB Dinas Pendidikan Prov. Jatim'
  },
  {
    id: 'ag-2026-04-2',
    bulanIndex: 4,
    bulanNama: 'April',
    mingguTanggal: '16 – 30 Apr 2026',
    bidangUrusan: 'Sarana Prasarana & Aset (BMD)',
    uraianKegiatan: 'Pengecekan kondisi ruang kelas R-1 s.d. R-22, laboratorium & pemeliharaan sarpras jelang penilaian akhir semester',
    penanggungJawab: 'Urusan Sarpras & Pengurus Barang',
    targetDokumen: 'Daftar Ceklis Kondisi Ruangan & Usulan Perbaikan',
    anggaranSumber: 'BOSP Pemeliharaan',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Dikoordinasikan bersama Waka Sarpras'
  },
  // MEI
  {
    id: 'ag-2026-05-1',
    bulanIndex: 5,
    bulanNama: 'Mei',
    mingguTanggal: '04 – 22 Mei 2026',
    bidangUrusan: 'Kesiswaan & Dapodik',
    uraianKegiatan: 'Pengumuman kelulusan, penerbitan SKL (Surat Keterangan Lulus), pencetakan nilai Buku Induk kelas XII, dan verifikasi blangko ijazah',
    penanggungJawab: 'Urusan Kesiswaan & Tim Kurikulum',
    targetDokumen: 'SK Kelulusan, SKL Kelas XII, Buku Induk Siswa Lulus',
    anggaranSumber: 'BOSP / BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Registrasi nomor surat keluar secara tertib'
  },
  {
    id: 'ag-2026-05-2',
    bulanIndex: 5,
    bulanNama: 'Mei',
    mingguTanggal: '25 – 29 Mei 2026',
    bidangUrusan: 'Layanan Kurikulum & Ujian',
    uraianKegiatan: 'Penyiapan kelengkapan administrasi PSAS / PAT Semester Genap kelas X & XI (kartu peserta, jadwal pengawas, tempel ruang, daftar hadir)',
    penanggungJawab: 'Tim Administrasi Ujian & TU',
    targetDokumen: 'Paket Administrasi PSAS Genap Lengkap',
    anggaranSumber: 'BOSP Asesmen',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Siap cetak H-3 pelaksanaan ujian'
  },
  // JUNI
  {
    id: 'ag-2026-06-1',
    bulanIndex: 6,
    bulanNama: 'Juni',
    mingguTanggal: '08 – 26 Jun 2026',
    bidangUrusan: 'Humas, Layanan Publik & 7K',
    uraianKegiatan: 'Pelayanan terpadu SPMB / PPDB Jawa Timur 2026 (posko informasi, verifikasi berkas daftar ulang siswa baru, penginputan data awal)',
    penanggungJawab: 'Seluruh Staf TU & Panitia SPMB',
    targetDokumen: 'Register Pendaftaran Ulang Siswa Baru TA 2026/2027',
    anggaranSumber: 'BPOPP / Operasional SPMB',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Pelayanan prima wali murid & calon peserta didik'
  },
  {
    id: 'ag-2026-06-2',
    bulanIndex: 6,
    bulanNama: 'Juni',
    mingguTanggal: '22 – 30 Jun 2026',
    bidangUrusan: 'Keuangan, RKAS & BOSP/BPOPP',
    uraianKegiatan: 'Rekonsiliasi aset BMD Semester I & penyusunan laporan realisasi penggunaan dana BOSP Tahap I serta evaluasi tengah tahun Program Kerja TU',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos & Bendahara',
    targetDokumen: 'Berita Acara Rekonsiliasi BMD & Laporan Realisasi BOSP Tahap I',
    anggaranSumber: 'BOSP & BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Dilaporkan ke Kepala Sekolah & Cabdin'
  },
  // JULI
  {
    id: 'ag-2026-07-1',
    bulanIndex: 7,
    bulanNama: 'Juli',
    mingguTanggal: '06 – 17 Jul 2026',
    bidangUrusan: 'Kesiswaan & Dapodik',
    uraianKegiatan: 'Registrasi Buku Induk siswa baru kelas X TA 2026/2027, penerbitan SK Pembagian Tugas Mengajar & Tugas Tambahan GTK Semester Ganjil',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos & Operator Dapodik',
    targetDokumen: 'SK Pembagian Tugas 2026/2027 & Register Buku Induk Baru',
    anggaranSumber: 'BOSP / BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Pembuatan SK via modul SK Kedinasan & sinkron GTK'
  },
  {
    id: 'ag-2026-07-2',
    bulanIndex: 7,
    bulanNama: 'Juli',
    mingguTanggal: '20 – 31 Jul 2026',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    uraianKegiatan: 'Penilaian SKP Semester I Tahun 2026, pendataan ulang KGB/kenaikan pangkat periode Oktober, serta pelaporan E-Presensi Juli',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Rekap SKP Semester I & Usulan Berkas Kepegawaian',
    anggaranSumber: 'Rutin',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Koordinasi berkala bersama Kepala Sekolah'
  },
  // AGUSTUS
  {
    id: 'ag-2026-08-1',
    bulanIndex: 8,
    bulanNama: 'Agustus',
    mingguTanggal: '03 – 18 Agu 2026',
    bidangUrusan: 'Humas, Layanan Publik & 7K',
    uraianKegiatan: 'Dukungan kesekretariatan peringatan HUT ke-81 Kemerdekaan RI, pembenahan 7K lingkungan sekolah, dan pemutakhiran Dapodik Cut-Off BOSP',
    penanggungJawab: 'Tim 7K, Persuratan & Operator Dapodik',
    targetDokumen: 'Undangan Upacara, Berita Acara Cut-Off Dapodik 31 Agustus',
    anggaranSumber: 'BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Batas akhir cut-off Dapodik menjadi prioritas utama'
  },
  {
    id: 'ag-2026-08-2',
    bulanIndex: 8,
    bulanNama: 'Agustus',
    mingguTanggal: '24 – 31 Agu 2026',
    bidangUrusan: 'Layanan Kurikulum & Ujian',
    uraianKegiatan: 'Pendataan DNS & penyiapan administrasi Asesmen Nasional Berbasis Komputer (ANBK) SMA Tahun 2026 (ruang lab, surat tugas proktor/teknisi)',
    penanggungJawab: 'Operator ANBK & Tim Sarpras',
    targetDokumen: 'SK Proktor/Teknisi ANBK, Daftar Nominasi Sementara & Jadwal Lab',
    anggaranSumber: 'BOSP Asesmen',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Koordinasi dengan tim IT sekolah'
  },
  // SEPTEMBER
  {
    id: 'ag-2026-09-1',
    bulanIndex: 9,
    bulanNama: 'September',
    mingguTanggal: '07 – 25 Sep 2026',
    bidangUrusan: 'Keuangan, RKAS & BOSP/BPOPP',
    uraianKegiatan: 'Monitoring serapan anggaran Triwulan III, pergeseran/penyesuaian ARKAS perubahan jika diperlukan, serta persiapan administrasi STS Ganjil',
    penanggungJawab: 'Bendahara & Staf TU Ujian',
    targetDokumen: 'SPJ Triwulan III, Berita Acara Pergeseran RKAS, Kartu Ujian STS',
    anggaranSumber: 'BOSP & BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Menjaga ketercapaian serapan anggaran sesuai juknis'
  },
  // OKTOBER
  {
    id: 'ag-2026-10-1',
    bulanIndex: 10,
    bulanNama: 'Oktober',
    mingguTanggal: '05 – 23 Okt 2026',
    bidangUrusan: 'Sarana Prasarana & Aset (BMD)',
    uraianKegiatan: 'Pengecekan ulang pelabelan aset KIR R-1 s.d. R-22, inventarisasi pengadaan barang modal tahun 2026 & verifikasi usulan kebutuhan tahun 2027',
    penanggungJawab: 'Pengurus Barang & Urusan Sarpras',
    targetDokumen: 'KIR Terbaru, Usulan Kebutuhan Sarpras RKAS 2027',
    anggaranSumber: 'BOSP / BPOPP',
    status: 'Terlaksana',
    realisasiPersen: 100,
    keterangan: 'Sinergi dengan Waka Sarpras'
  },
  // NOVEMBER
  {
    id: 'ag-2026-11-1',
    bulanIndex: 11,
    bulanNama: 'November',
    mingguTanggal: '02 – 20 Nov 2026',
    bidangUrusan: 'Layanan Kurikulum & Ujian',
    uraianKegiatan: 'Penyiapan seluruh instrumen administrasi PSAS Semester Ganjil TA 2026/2027 (Kartu Ujian, Kartu Pengawas, Tempel Ruang, Daftar Hadir, Berita Acara)',
    penanggungJawab: 'Tim Ujian & Seluruh Staf TU',
    targetDokumen: 'Paket Lengkap Administrasi PSAS Ganjil 2026/2027',
    anggaranSumber: 'BOSP Asesmen',
    status: 'Proses',
    realisasiPersen: 85,
    keterangan: 'Finalisasi ruang dan plotting pengawas'
  },
  {
    id: 'ag-2026-11-2',
    bulanIndex: 11,
    bulanNama: 'November',
    mingguTanggal: '23 – 30 Nov 2026',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    uraianKegiatan: 'Verifikasi sisa kuota cuti tahunan pegawai periode akhir tahun (Form Cuti e-Master) & penyusunan rancangan jadwal cuti bergilir Desember',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Rekap Kuota Cuti Tahunan & Surat Permohonan Cuti e-Master',
    anggaranSumber: 'Rutin',
    status: 'Proses',
    realisasiPersen: 90,
    keterangan: 'Agar pelayanan administrasi sekolah tidak kosong di akhir tahun'
  },
  // DESEMBER
  {
    id: 'ag-2026-12-1',
    bulanIndex: 12,
    bulanNama: 'Desember',
    mingguTanggal: '01 – 14 Des 2026',
    bidangUrusan: 'Kepegawaian & e-Kinerja (GTK)',
    uraianKegiatan: 'Penyelesaian evaluasi akhir tahun SKP 2026 seluruh GTK, analisis rekap presensi tahunan untuk Kepala Sekolah, serta pemrosesan izin cuti akhir tahun',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos',
    targetDokumen: 'Evaluasi SKP Tahunan 2026 & Laporan Rekap Kehadiran Tahunan',
    anggaranSumber: 'Rutin',
    status: 'Proses',
    realisasiPersen: 75,
    keterangan: 'Menunggu penutupan absensi Desember'
  },
  {
    id: 'ag-2026-12-2',
    bulanIndex: 12,
    bulanNama: 'Desember',
    mingguTanggal: '15 – 30 Des 2026',
    bidangUrusan: 'Koordinasi & Manajemen TU',
    uraianKegiatan: 'Tutup buku kas akhir tahun BOSP/BPOPP Tahap II, stock opname persediaan & aset BMD akhir tahun, pemilahan arsip inaktif 2026, serta penyusunan Laporan Evaluasi Akhir Tahun Program Kerja TU 2026',
    penanggungJawab: 'DWI WAHYU BUDIONO, S.Sos & Seluruh Staf TU',
    targetDokumen: 'Laporan Pertanggungjawaban Keuangan, Berita Acara Stock Opname, Laporan Akhir Tahun TU 2026',
    anggaranSumber: 'BOSP & BPOPP',
    status: 'Terjadwal',
    realisasiPersen: 40,
    keterangan: 'Menjadi dasar penyusunan Program Kerja TU Tahun 2027'
  }
];

export const createInitialProgramKerjaTuBundle = (
  profile: SchoolProfile,
  tendikList: Tendik[] = []
): ProgramKerjaTuBundle => {
  const koordinatorRecord = tendikList.find(t =>
    formatUpperNama(t.nama).includes('DWI WAHYU BUDIONO')
  );
  const koordinatorNama = formatUpperNama(koordinatorRecord?.nama || 'DWI WAHYU BUDIONO');
  const koordinatorGelar = koordinatorRecord?.gelar?.trim() || 'S.Sos';
  const koordinatorNip = (koordinatorRecord?.nip || '198009092014121003').trim();
  const koordinatorPangkatGol =
    (koordinatorRecord?.pangkatGolongan || 'Pengatur Muda (III/a)').trim();

  const stafTuList = buildDefaultStafTuFromTendik(tendikList);
  const pesertaList = buildDefaultRapatPesertaFromStaf(stafTuList, profile);

  const schoolUpper = (profile.namaSekolah || 'SMA NEGERI 9 SURABAYA').toUpperCase();
  const ksNama = formatUpperNama(profile.kepalaSekolah || 'KEPALA SEKOLAH');
  const ksGelar = (() => {
    const raw = (profile.kepalaSekolah || '').trim();
    const commaIdx = raw.indexOf(',');
    if (commaIdx === -1) return '';
    return raw.slice(commaIdx);
  })();
  const ksDisplay = ksNama.includes(',')
    ? profile.kepalaSekolah.trim()
    : ksGelar
      ? `${ksNama}${ksGelar}`
      : profile.kepalaSekolah || 'Kepala Sekolah';

  return {
    id: 'proker-tu-2026',
    tahun: 2026,
    kodeDokumen: '421.3/014/101.6.1.9/2026',
    judulDokumen: 'PROGRAM KERJA TATA USAHA TAHUN 2026',
    subJudul:
      'Rancangan Strategis, Mekanisme Koordinasi Lintas Unit, Notulen Rapat Awal Permulaan Tahun, dan Agenda Operasional Ketatausahaan Satu Tahun Penuh (Januari – Desember 2026)',
    unitKerja: `URUSAN TATA USAHA · ${schoolUpper}`,
    tanggalPenetapan: '2026-01-05',
    tempatPenetapan: profile.kota || 'Surabaya',
    koordinatorNama,
    koordinatorGelar,
    koordinatorNip,
    koordinatorPangkatGol,
    koordinatorJabatan: 'Koordinator Tata Usaha',
    kepalaSekolahNama: ksDisplay,
    kepalaSekolahNip: profile.nipKepalaSekolah || '-',
    kepalaSekolahJabatan: `Kepala ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}`,
    kataPengantar: `Puji syukur ke hadirat Tuhan Yang Maha Esa atas limpahan rahmat-Nya sehingga dokumen Program Kerja Tata Usaha ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'} Tahun 2026 dapat disusun secara lengkap dan sistematis.\n\nProgram Kerja ini merupakan pedoman operasional bagi seluruh staf ketatausahaan dalam melaksanakan fungsi pelayanan administrasi pendidikan, meliputi perencanaan rancangan kerja delapan urusan TU, mekanisme koordinasi internal maupun eksternal, hasil Rapat Awal Permulaan Tahun 2026, serta penjabaran kalender agenda ketatausahaan selama 12 bulan (Januari sampai dengan Desember 2026).\n\nBesar harapan kami program kerja ini dapat dijalankan dengan penuh tanggung jawab, disiplin, dan akuntabilitas demi mendukung tercapainya visi, misi, dan mutu layanan prima ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}.`,
    latarBelakang: `Tata Usaha Sekolah merupakan unsur pelaksana pelayanan teknis dan administrasi yang memegang peran strategis dalam menunjang kelancaran seluruh proses pendidikan di ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}. Keberhasilan manajemen berbasis sekolah sangat ditentukan oleh tertib administrasi pada bidang kepegawaian, kesiswaan dan Dapodik, persuratan dan kearsipan, pengelolaan keuangan BOSP/BPOPP, sarana prasarana/BMD, layanan kurikulum dan ujian, serta pelayanan publik.\n\nMemasuki Tahun Kerja 2026 yang menuntut digitalisasi layanan kedinasan (e-Presensi BKD, e-Kinerja SKP, e-Master Cuti, ARKAS, dan Dapodik), diperlukan penyusunan rancangan program kerja yang terukur sejak awal tahun melalui Rapat Koordinasi Permulaan Tahun bersama seluruh staf Tata Usaha dan Kepala Sekolah agar setiap kegiatan memiliki jadwal, penanggung jawab, indikator capaian, dan dokumentasi pelaporan yang akuntabel.`,
    dasarHukum: [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional.',
      'Undang-Undang Nomor 20 Tahun 2023 tentang Aparatur Sipil Negara.',
      'Peraturan Pemerintah Nomor 17 Tahun 2020 tentang Perubahan atas PP Nomor 11 Tahun 2017 tentang Manajemen Pegawai Negeri Sipil.',
      'Peraturan Menteri Pendidikan Nasional Nomor 24 Tahun 2008 tentang Standar Tenaga Administrasi Sekolah/Madrasah.',
      'Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Nomor 47 Tahun 2023 tentang Standar Pengelolaan pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah.',
      'Peraturan Menteri Dalam Negeri Nomor 1 Tahun 2023 tentang Tata Naskah Dinas di Lingkungan Pemerintah Daerah.',
      'Peraturan Gubernur Jawa Timur dan Petunjuk Teknis Pengelolaan Keuangan BOSP/BPOPP SMA Provinsi Jawa Timur Tahun Anggaran 2026.',
      `Keputusan Kepala ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'} tentang Pembagian Tugas Guru dan Tenaga Kependidikan Tahun Pelajaran 2025/2026 dan 2026/2027.`
    ],
    visiTu: `Terwujudnya pelayanan administrasi ketatausahaan ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'} yang tertib, cepat, akurat, berbasis digital, dan akuntabel menuju layanan prima pendidikan Tahun 2026.`,
    misiTu: [
      'Menyelenggarakan sistem persuratan, kearsipan dinamis, dan dokumentasi kedinasan secara digital dan tertib fisik.',
      'Meningkatkan ketertiban administrasi kepegawaian (e-Presensi BKD, SKP, cuti e-Master, DUK) secara tepat waktu dan transparan.',
      'Menjamin validitas dan sinkronisasi data peserta didik (Buku Induk & Dapodik) serta kelancaran administrasi asesmen/ujian sekolah.',
      'Mengelola penatausahaan keuangan BOSP/BPOPP serta aset Barang Milik Daerah (BMD) secara akuntabel dan bebas temuan.',
      'Membangun koordinasi sinergis antara Kepala Sekolah, Wakasek, Guru, Staf TU, Komite Sekolah, dan Cabang Dinas Pendidikan.'
    ],
    tujuanSasaran: [
      'Tersedianya acuan kerja tahunan dan kalender agenda TU Januari–Desember 2026 bagi seluruh pelaksana ketatausahaan.',
      'Terdistribusikannya pembagian tugas dan tanggung jawab staf TU secara proporsional tanpa tumpang tindih kewenangan.',
      'Tercapainya ketepatan waktu pelaporan rutin bulanan, triwulanan, dan semesteran ke Kepala Sekolah maupun Dinas Pendidikan Provinsi Jawa Timur.',
      'Terwujudnya layanan administrasi satu pintu bagi guru, karyawan, siswa, alumni, wali murid, dan tamu kedinasan.'
    ],
    ruangLingkup: [
      'Rancangan Program Kerja Delapan (8) Bidang Urusan Tata Usaha Tahun 2026.',
      'Struktur Pembagian Tugas Staf Tata Usaha & Mekanisme Koordinasi Lintas Unsur.',
      'Berita Acara / Notulen & Daftar Hadir Rapat Awal Permulaan Tahun Kerja TU 2026.',
      'Agenda Kerja Tahunan Tata Usaha Tahun 2026 (Matriks 12 Bulan Januari–Desember).',
      'Mekanisme Monitoring, Evaluasi, Pelaporan, dan Lembar Pengesahan Resmi.'
    ],
    stafTuList,
    koordinasiList: DEFAULT_KOORDINASI_LIST,
    rapatAwal: {
      nomorUndangan: '005/008/101.6.1.9/2026',
      tanggalRapat: '2026-01-05',
      waktuMulai: '08.30',
      waktuSelesai: '11.30',
      tempat: `Ruang Rapat Pimpinan / Aula ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}`,
      pimpinanRapat: `${koordinatorNama}, ${koordinatorGelar}`,
      notulis: stafTuList[1]
        ? formatNamaGelarTu(stafTuList[1].nama, stafTuList[1].gelar)
        : 'Staf Persuratan & Agenda TU',
      agendaPokok:
        'Rapat Koordinasi Awal Permulaan Tahun Kerja 2026: Penetapan Rancangan Program Kerja, Pembagian Tugas Staf TU, SOP Layanan & Agenda Tahunan 2026',
      susunanAcara: [
        {
          id: 'ac-1',
          waktu: '08.30 – 08.45 WIB',
          acara: 'Pembukaan dan Doa Bersama Awal Tahun Kerja 2026',
          penyaji: 'Pembawa Acara / Staf Persuratan'
        },
        {
          id: 'ac-2',
          waktu: '08.45 – 09.15 WIB',
          acara: 'Pengarahan Kebijakan Umum & Target Layanan Sekolah Tahun 2026',
          penyaji: ksDisplay
        },
        {
          id: 'ac-3',
          waktu: '09.15 – 10.15 WIB',
          acara: 'Pemaparan Rancangan Program Kerja TU 2026, Pembagian Tugas Staf & Matriks Koordinasi',
          penyaji: `${koordinatorNama}, ${koordinatorGelar} (Koordinator TU)`
        },
        {
          id: 'ac-4',
          waktu: '10.15 – 11.00 WIB',
          acara: 'Diskusi Teknis Agenda Bulanan (Januari–Desember 2026), Keuangan BOSP/BPOPP, Dapodik & 7K',
          penyaji: 'Seluruh Staf Tata Usaha (Forum Diskusi)'
        },
        {
          id: 'ac-5',
          waktu: '11.00 – 11.30 WIB',
          acara: 'Penetapan Keputusan Rapat, Penandatanganan Berita Acara & Penutup',
          penyaji: `${koordinatorNama}, ${koordinatorGelar}`
        }
      ],
      pokokBahasan: [
        'Evaluasi capaian pelayanan administrasi tahun sebelumnya sebagai bahan perbaikan SOP layanan di tahun 2026.',
        'Penegasan garis koordinasi staf TU di bawah Koordinator Tata Usaha (DWI WAHYU BUDIONO, S.Sos) serta keterhubungan langsung dengan Kepala Sekolah dan para Wakasek.',
        'Standarisasi penomoran surat dinas, digitalisasi arsip (SIM-TU), dan kepatuhan pelaporan presensi E-BKD paling lambat tanggal 3 setiap bulan.',
        'Sinkronisasi jadwal krusial tahun 2026: penyusunan RKAS, US/PSAS, SPMB/PPDB Juni, cut-off Dapodik Agustus, ANBK, dan stock opname BMD akhir tahun.',
        'Komitmen budaya kerja 5R (Ringkas, Rapi, Resik, Rawat, Rajin) serta ketertiban kehadiran apel pagi dan piket layanan front office.'
      ],
      keputusanRapat: [
        'Menyetujui dan menetapkan Dokumen Program Kerja Tata Usaha Tahun 2026 sebagai pedoman kerja resmi seluruh Tenaga Kependidikan.',
        'Menetapkan pembagian urusan dan penanggung jawab masing-masing bidang ketatausahaan sebagaimana tercantum dalam Bab II.',
        'Menetapkan jadwal rapat koordinasi internal rutin Staf Tata Usaha setiap akhir bulan guna mengevaluasi realisasi agenda berjalan dan menyiapkan agenda bulan berikutnya.',
        'Menugaskan Koordinator Tata Usaha (DWI WAHYU BUDIONO, S.Sos) untuk memantau pencapaian mingguan dan menyampaikan laporan berkala kepada Kepala Sekolah.'
      ],
      tindakLanjut: [
        'Koordinator TU memfinalisasi dokumen Program Kerja TU 2026 dan mengajukan pengesahan kepada Kepala Sekolah maksimal 7 Januari 2026.',
        'Setiap penanggung jawab urusan menyusun daftar periksa (checklist) operasional mingguan sesuai agenda Januari–Desember 2026.',
        'Operator & Persuratan melakukan pembaruan template naskah dinas dan register buku agenda tahun 2026 di sistem aplikasi TU.'
      ],
      pesertaList,
      catatanTambahan:
        'Seluruh peserta rapat menyepakati komitmen peningkatan kedisiplinan waktu layanan dan keterbukaan koordinasi lintas bidang selama Tahun Kerja 2026.'
    },
    bidangProgramList: DEFAULT_BIDANG_PROGRAM_LIST,
    agendaTahunanList: DEFAULT_AGENDA_TAHUNAN_2026,
    mekanismeMonev: [
      'Pemantauan Harian: Dilakukan oleh Koordinator Tata Usaha terhadap ketertiban presensi staf, pelayanan tamu/front office, serta alur surat masuk dan keluar.',
      'Rapat Evaluasi Bulanan: Dilaksanakan setiap minggu terakhir setiap bulan bersama seluruh staf TU untuk mengukur persentase realisasi agenda dan mencari solusi atas hambatan teknis.',
      'Pelaporan Kepada Kepala Sekolah: Disampaikan secara tertulis setiap awal bulan (meliputi Rekap & Analisis Kehadiran GTK, realisasi persuratan, dan progres kegiatan TU) serta Laporan Akhir Tahun pada bulan Desember 2026.',
      'Tindak Lanjut & Perbaikan Berkelanjutan: Setiap kendala operasional (keterlambatan berkas, perubahan regulasi BOSP/Dapodik/BKD) segera dibuatkan penyesuaian SOP dan dicatat dalam evaluasi kinerja tahunan.'
    ],
    kesimpulanPenutup: `Demikian Program Kerja Tata Usaha ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'} Tahun 2026 ini disusun sebagai acuan pelaksanaan tugas pokok dan fungsi Tenaga Administrasi Sekolah selama satu tahun kalender 2026.\n\nKeberhasilan implementasi seluruh rancangan, koordinasi lintas unit, dan agenda tahunan dalam dokumen ini sangat bergantung pada komitmen kerja sama seluruh staf Tata Usaha di bawah arahan Kepala Sekolah. Semoga seluruh target ketatausahaan Tahun 2026 dapat tercapai secara optimal, tertib administrasi, dan memberi manfaat sebesar-besarnya bagi kemajuan pendidikan di ${profile.namaSekolah || 'SMA Negeri 9 Surabaya'}.`,
    tampilkanTtdStempel: true,
    tampilkanQrVerifikasi: true,
    recordedToSuratKeluar: false,
    updatedAt: new Date().toISOString()
  };
};
