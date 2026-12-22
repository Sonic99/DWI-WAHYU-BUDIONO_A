export type KodeKlasifikasiGroup = '000' | '400.3' | '400.14' | '800' | '900';

export interface KodeKlasifikasiItem {
  id: string;
  kode: string;
  uraian: string;
  group: KodeKlasifikasiGroup;
  level: 0 | 1 | 2 | 3;
  isHeader?: boolean;
}

export const KODE_KLASIFIKASI_GROUPS: {
  id: KodeKlasifikasiGroup;
  label: string;
  shortLabel: string;
}[] = [
  { id: '000', label: '000 — Umum, Perlengkapan, Kearsipan & Ortal', shortLabel: '000 Umum' },
  { id: '400.3', label: '400.3 — Pendidikan (SMA, BOS, PIP, GTK)', shortLabel: '400.3 Pendidikan' },
  { id: '400.14', label: '400.14 — Hubungan Masyarakat', shortLabel: '400.14 Humas' },
  { id: '800', label: '800 — Kepegawaian (Cuti, SKP, KGB, SPT)', shortLabel: '800 Kepegawaian' },
  { id: '900', label: '900 — Keuangan Daerah & Anggaran', shortLabel: '900 Keuangan' }
];

export const KODE_KLASIFIKASI_ITEMS: KodeKlasifikasiItem[] = [
  // 000 — UMUM
  { id: 'k-000', kode: '000', uraian: 'UMUM', group: '000', level: 0, isHeader: true },
  { id: 'k-000-1', kode: '000.1', uraian: 'KETATAUSAHAAN DAN KERUMAHTANGGAAN', group: '000', level: 1, isHeader: true },
  { id: 'k-000-1-2', kode: '000.1.2', uraian: 'Perjalanan Dinas Dalam Negeri', group: '000', level: 2 },
  { id: 'k-000-1-2-1', kode: '000.1.2.1', uraian: 'Perjalanan Dinas Kepala Daerah', group: '000', level: 3 },
  { id: 'k-000-1-2-2', kode: '000.1.2.2', uraian: 'Perjalanan Dinas DPRD', group: '000', level: 3 },
  { id: 'k-000-1-2-3', kode: '000.1.2.3', uraian: 'Perjalanan Dinas Pegawai', group: '000', level: 3 },
  { id: 'k-000-1-4', kode: '000.1.4', uraian: 'Penggunaan Fasilitas Kantor (antara lain: Permintaan dan penggunaan ruang, gedung, kendaraan, wisma, rumah dinas dan fasilitas kantor lainnya)', group: '000', level: 2 },
  { id: 'k-000-1-5', kode: '000.1.5', uraian: 'Rapat pimpinan antara lain: Notula/Risalah Rapat', group: '000', level: 2 },
  { id: 'k-000-1-8', kode: '000.1.8', uraian: 'Pemeliharaan Gedung, Taman dan Peralatan Kantor', group: '000', level: 2 },
  { id: 'k-000-1-8-1', kode: '000.1.8.1', uraian: 'Pertamanan/Landscape', group: '000', level: 3 },
  { id: 'k-000-1-8-2', kode: '000.1.8.2', uraian: 'Penghijauan', group: '000', level: 3 },
  { id: 'k-000-1-8-3', kode: '000.1.8.3', uraian: 'Perbaikan Gedung', group: '000', level: 3 },
  { id: 'k-000-1-8-4', kode: '000.1.8.4', uraian: 'Perbaikan Peralatan Kantor', group: '000', level: 3 },
  { id: 'k-000-1-8-5', kode: '000.1.8.5', uraian: 'Perbaikan Rumah Dinas/Wisma', group: '000', level: 3 },
  { id: 'k-000-1-8-6', kode: '000.1.8.6', uraian: 'Kebersihan Gedung dan Taman', group: '000', level: 3 },
  { id: 'k-000-1-9', kode: '000.1.9', uraian: 'Pengelolaan Jaringan Listrik, Air, Telepon dan Komputer', group: '000', level: 2 },
  { id: 'k-000-1-9-1', kode: '000.1.9.1', uraian: 'Perbaikan/Pemeliharaan', group: '000', level: 3 },
  { id: 'k-000-1-9-2', kode: '000.1.9.2', uraian: 'Pemasangan', group: '000', level: 3 },
  { id: 'k-000-1-10', kode: '000.1.10', uraian: 'Ketertiban dan Keamanan', group: '000', level: 2 },
  { id: 'k-000-1-10-1', kode: '000.1.10.1', uraian: 'Pengamanan, Pengawalan, Penjagaan terhadap Pejabat, Kantor dan Rumah Dinas', group: '000', level: 3 },
  { id: 'k-000-1-10-2', kode: '000.1.10.2', uraian: 'Laporan Ketertiban dan Keamanan', group: '000', level: 3 },
  { id: 'k-000-1-11', kode: '000.1.11', uraian: 'Administrasi Pengelolaan Parkir', group: '000', level: 2 },
  { id: 'k-000-1-12', kode: '000.1.12', uraian: 'Administrasi Pakaian Dinas Pegawai, Satpam, Petugas Kebersihan', group: '000', level: 2 },

  { id: 'k-000-2', kode: '000.2', uraian: 'PERLENGKAPAN', group: '000', level: 1, isHeader: true },
  { id: 'k-000-2-1', kode: '000.2.1', uraian: 'Inventarisasi dan Penyimpanan', group: '000', level: 2 },
  { id: 'k-000-2-1-1', kode: '000.2.1.1', uraian: 'Data hasil inventarisasi dan penyimpanan', group: '000', level: 3 },
  { id: 'k-000-2-1-2', kode: '000.2.1.2', uraian: 'Laporan dan evaluasi inventarisasi dan penyimpanan', group: '000', level: 3 },
  { id: 'k-000-2-2', kode: '000.2.2', uraian: 'Pemeliharaan peralatan kantor', group: '000', level: 2 },
  { id: 'k-000-2-2-1', kode: '000.2.2.1', uraian: 'Data hasil pemeliharaan kantor', group: '000', level: 3 },
  { id: 'k-000-2-2-2', kode: '000.2.2.2', uraian: 'Laporan dan evaluasi Pemeliharaan kantor', group: '000', level: 3 },
  { id: 'k-000-2-3', kode: '000.2.3', uraian: 'Distribusi', group: '000', level: 2 },
  { id: 'k-000-2-3-1', kode: '000.2.3.1', uraian: 'Barang habis pakai', group: '000', level: 3 },
  { id: 'k-000-2-3-2', kode: '000.2.3.2', uraian: 'Barang milik daerah', group: '000', level: 3 },
  { id: 'k-000-2-4', kode: '000.2.4', uraian: 'Penghapusan Barang Milik Daerah antara lain: Keputusan', group: '000', level: 2 },
  { id: 'k-000-2-5', kode: '000.2.5', uraian: 'Pengelolaan Database Barang Milik Daerah', group: '000', level: 2 },

  { id: 'k-000-3', kode: '000.3', uraian: 'PENGADAAN', group: '000', level: 1, isHeader: true },
  { id: 'k-000-4', kode: '000.4', uraian: 'PERPUSTAKAAN', group: '000', level: 1, isHeader: true },

  { id: 'k-000-5', kode: '000.5', uraian: 'KEARSIPAN', group: '000', level: 1, isHeader: true },
  { id: 'k-000-5-3', kode: '000.5.3', uraian: 'Pengelolaan Arsip Dinamis', group: '000', level: 2 },
  { id: 'k-000-5-3-1', kode: '000.5.3.1', uraian: 'Penciptaan (antara lain: Buku Registrasi Naskah Masuk dan Keluar)', group: '000', level: 3 },
  { id: 'k-000-5-3-2', kode: '000.5.3.2', uraian: 'Pemberkasan Arsip Aktif (antara lain: daftar berkas dan daftar isi berkas)', group: '000', level: 3 },
  { id: 'k-000-5-3-3', kode: '000.5.3.3', uraian: 'Penataan Arsip Inaktif (antara lain: daftar arsip inaktif)', group: '000', level: 3 },
  { id: 'k-000-5-3-4', kode: '000.5.3.4', uraian: 'Penggunaan (antara lain: daftar arsip dinamis berdasarkan klasifikasi)', group: '000', level: 3 },
  { id: 'k-000-5-3-5', kode: '000.5.3.5', uraian: 'Autentikasi Arsip Dinamis (antara lain: pembuktian autentisitas arsip)', group: '000', level: 3 },
  { id: 'k-000-5-6', kode: '000.5.6', uraian: 'Penyusutan Arsip', group: '000', level: 2 },
  { id: 'k-000-5-6-1', kode: '000.5.6.1', uraian: 'Pemindahan Arsip (antara lain: Berita Acara Pemindahan)', group: '000', level: 3 },
  { id: 'k-000-5-6-2', kode: '000.5.6.2', uraian: 'Pemusnahan Arsip (antara lain: SK Penetapan Panitia Penilai)', group: '000', level: 3 },
  { id: 'k-000-5-6-3', kode: '000.5.6.3', uraian: 'Penyerahan Arsip Statis (antara lain: Pembentukan panitia)', group: '000', level: 3 },

  { id: 'k-000-8', kode: '000.8', uraian: 'ORGANISASI DAN TATA LAKSANA', group: '000', level: 1, isHeader: true },
  { id: 'k-000-8-1', kode: '000.8.1', uraian: 'Struktur Organisasi di lingkungan Pemerintahan Daerah', group: '000', level: 2 },
  { id: 'k-000-8-2', kode: '000.8.2', uraian: 'Uraian Jabatan', group: '000', level: 2 },
  { id: 'k-000-8-2-1', kode: '000.8.2.1', uraian: 'Analisa Jabatan', group: '000', level: 3 },
  { id: 'k-000-8-2-2', kode: '000.8.2.2', uraian: 'Analisa Beban Kerja', group: '000', level: 3 },
  { id: 'k-000-8-3', kode: '000.8.3', uraian: 'Ketatalaksanaan', group: '000', level: 2 },
  { id: 'k-000-8-3-1', kode: '000.8.3.1', uraian: 'Proses Bisnis', group: '000', level: 3 },
  { id: 'k-000-8-3-2', kode: '000.8.3.2', uraian: 'Standar Pelayanan', group: '000', level: 3 },
  { id: 'k-000-8-3-3', kode: '000.8.3.3', uraian: 'Standar Operasional Prosedur', group: '000', level: 3 },
  { id: 'k-000-8-3-4', kode: '000.8.3.4', uraian: 'Pelayanan Publik', group: '000', level: 3 },

  // 400.3 — PENDIDIKAN
  { id: 'k-400-3', kode: '400.3', uraian: 'PENDIDIKAN', group: '400.3', level: 0, isHeader: true },
  { id: 'k-400-3-1', kode: '400.3.1', uraian: 'Kebijakan di bidang Pendidikan yang dilakukan oleh Pemerintah Daerah', group: '400.3', level: 1 },
  { id: 'k-400-3-4', kode: '400.3.4', uraian: 'Kursus/Pelatihan Pendidik dan Tenaga Pendidik', group: '400.3', level: 1 },
  { id: 'k-400-3-7', kode: '400.3.7', uraian: 'Pembinaan Pendidik dan Tenaga Pendidik', group: '400.3', level: 1 },
  { id: 'k-400-3-7-4', kode: '400.3.7.4', uraian: 'Penghargaan guru dan tenaga kependidikan', group: '400.3', level: 2 },
  { id: 'k-400-3-7-5', kode: '400.3.7.5', uraian: 'Peningkatan kesejahteraan guru', group: '400.3', level: 2 },
  { id: 'k-400-3-7-6', kode: '400.3.7.6', uraian: 'Sosialisasi, bimtek', group: '400.3', level: 2 },
  { id: 'k-400-3-7-7', kode: '400.3.7.7', uraian: 'Block Grant', group: '400.3', level: 2 },
  { id: 'k-400-3-8', kode: '400.3.8', uraian: 'Sekolah Menengah Atas', group: '400.3', level: 1, isHeader: true },
  { id: 'k-400-3-8-1', kode: '400.3.8.1', uraian: 'Kurikulum (Surat Rekomendasi / Eligible / Akademik)', group: '400.3', level: 2 },
  { id: 'k-400-3-8-2', kode: '400.3.8.2', uraian: 'Bahan Ajar', group: '400.3', level: 2 },
  { id: 'k-400-3-8-3', kode: '400.3.8.3', uraian: 'Pelatihan', group: '400.3', level: 2 },
  { id: 'k-400-3-8-5', kode: '400.3.8.5', uraian: 'Bimbingan teknis/sosialisasi', group: '400.3', level: 2 },
  { id: 'k-400-3-8-6', kode: '400.3.8.6', uraian: 'Lomba, Sayembara, festival (Rekomendasi Lomba Siswa)', group: '400.3', level: 2 },
  { id: 'k-400-3-8-7', kode: '400.3.8.7', uraian: 'Bantuan operasional Sekolah (BOS)', group: '400.3', level: 2 },
  { id: 'k-400-3-8-8', kode: '400.3.8.8', uraian: 'Bantuan siswa miskin (PIP / Aktivasi Bank)', group: '400.3', level: 2 },
  { id: 'k-400-3-10', kode: '400.3.10', uraian: 'Pendidik dan Tenaga Pendidik', group: '400.3', level: 1, isHeader: true },
  { id: 'k-400-3-10-1', kode: '400.3.10.1', uraian: 'Pendataan dan Pemetaan', group: '400.3', level: 2 },
  { id: 'k-400-3-10-2', kode: '400.3.10.2', uraian: 'Uji Kompetensi Guru', group: '400.3', level: 2 },
  { id: 'k-400-3-10-3', kode: '400.3.10.3', uraian: 'Sertifikasi Guru', group: '400.3', level: 2 },
  { id: 'k-400-3-10-4', kode: '400.3.10.4', uraian: 'Penilaian prestasi kerja guru dan pengawas sekolah', group: '400.3', level: 2 },
  { id: 'k-400-3-10-5', kode: '400.3.10.5', uraian: 'Penghargaan guru dan tenaga kependidikan', group: '400.3', level: 2 },
  { id: 'k-400-3-10-6', kode: '400.3.10.6', uraian: 'Peningkatan kesejahteraan guru dan tenaga pendidik', group: '400.3', level: 2 },
  { id: 'k-400-3-11', kode: '400.3.11', uraian: 'Penilaian Pendidikan', group: '400.3', level: 1 },
  { id: 'k-400-3-11-ak', kode: '400.3.11', uraian: 'Penilaian Akademik', group: '400.3', level: 2 },
  { id: 'k-400-3-12-na', kode: '400.3.12', uraian: 'Penilaian Non Akademik', group: '400.3', level: 2 },
  { id: 'k-400-3-13-an', kode: '400.3.13', uraian: 'Analisis dan Sistem Informasi Penilaian', group: '400.3', level: 2 },
  { id: 'k-400-3-12', kode: '400.3.12', uraian: 'Data dan Statistik Pendidikan', group: '400.3', level: 1 },
  { id: 'k-400-3-12-1', kode: '400.3.12.1', uraian: 'Data peserta didik, pendidik dan tenaga kependidikan', group: '400.3', level: 2 },
  { id: 'k-400-3-12-2', kode: '400.3.12.2', uraian: 'Data Satuan Pendidikan dan Proses Pembelajaran', group: '400.3', level: 2 },
  { id: 'k-400-3-13', kode: '400.3.13', uraian: 'Prasarana dan Sarana Pendidikan', group: '400.3', level: 1 },
  { id: 'k-400-3-13-1', kode: '400.3.13.1', uraian: 'Prasarana Pendidikan', group: '400.3', level: 2 },
  { id: 'k-400-3-13-2', kode: '400.3.13.2', uraian: 'Sarana Pendidikan', group: '400.3', level: 2 },
  { id: 'k-400-3-13-3', kode: '400.3.13.3', uraian: 'Monitoring dan Evaluasi', group: '400.3', level: 2 },

  // 400.14 — HUBUNGAN MASYARAKAT
  { id: 'k-400-14', kode: '400.14', uraian: 'HUBUNGAN MASYARAKAT', group: '400.14', level: 0, isHeader: true },
  { id: 'k-400-14-5', kode: '400.14.5', uraian: 'Hubungan antar lembaga dan Pemerintahan Daerah', group: '400.14', level: 1 },
  { id: 'k-400-14-5-1', kode: '400.14.5.1', uraian: 'Hubungan pemerintah antar lembaga', group: '400.14', level: 2 },
  { id: 'k-400-14-5-2', kode: '400.14.5.2', uraian: 'Hubungan dengan organisasi sosial / LSM', group: '400.14', level: 2 },
  { id: 'k-400-14-5-3', kode: '400.14.5.3', uraian: 'Hubungan dengan perusahaan', group: '400.14', level: 2 },
  { id: 'k-400-14-5-4', kode: '400.14.5.4', uraian: 'Hubungan dengan Perguruan Tinggi / sekolah, termasuk magang/KKN', group: '400.14', level: 2 },
  { id: 'k-400-14-5-5', kode: '400.14.5.5', uraian: 'Forum Kehumasan', group: '400.14', level: 2 },
  { id: 'k-400-14-5-6', kode: '400.14.5.6', uraian: 'Hubungan dengan Media Massa', group: '400.14', level: 2 },
  { id: 'k-400-14-8', kode: '400.14.8', uraian: 'Penerbitan Majalah, buletin, koran dan jurnal', group: '400.14', level: 1 },
  { id: 'k-400-14-9', kode: '400.14.9', uraian: 'Publikasi melalui media cetak maupun elektronik', group: '400.14', level: 1 },
  { id: 'k-400-14-10', kode: '400.14.10', uraian: 'Pameran/sayembara/lomba/festival, pembuatan spanduk dan iklan', group: '400.14', level: 1 },
  { id: 'k-400-14-11', kode: '400.14.11', uraian: 'Penghargaan/tanda kenang-kenangan', group: '400.14', level: 1 },
  { id: 'k-400-14-12', kode: '400.14.12', uraian: 'Ucapan Terima kasih, Ucapan Selamat, Bela Sungkawa, Permohonan Maaf', group: '400.14', level: 1 },

  // 800 — KEPEGAWAIAN
  { id: 'k-800', kode: '800', uraian: 'KEPEGAWAIAN', group: '800', level: 0, isHeader: true },
  { id: 'k-800-1-4', kode: '800.1.4', uraian: 'Pengembangan Karir', group: '800', level: 1, isHeader: true },
  { id: 'k-800-1-4-1', kode: '800.1.4.1', uraian: 'Usulan Tugas Belajar / Izin Belajar / Diklat / Kursus / Magang / Ujian Dinas / Praktik Kerja di Instansi lain / Pertukaran antar ASN dengan pegawai swasta', group: '800', level: 2 },
  { id: 'k-800-1-4-2', kode: '800.1.4.2', uraian: 'Penyesuaian ijazah', group: '800', level: 2 },
  { id: 'k-800-1-4-3', kode: '800.1.4.3', uraian: 'Penyusunan Sistem Karier', group: '800', level: 2 },
  { id: 'k-800-1-4-4', kode: '800.1.4.4', uraian: 'Standar Kinerja Pegawai (SKP) dan Penilaian Prestasi Kerja', group: '800', level: 2 },
  { id: 'k-800-1-4-5', kode: '800.1.4.5', uraian: 'Angka Kredit antara lain: Pengajuan Daftar Usul Kredit, Penetapan', group: '800', level: 2 },
  { id: 'k-800-1-11', kode: '800.1.11', uraian: 'Administrasi Pegawai', group: '800', level: 1, isHeader: true },
  { id: 'k-800-1-11-1', kode: '800.1.11.1', uraian: 'Surat Perintah Dinas/Surat Tugas', group: '800', level: 2 },
  { id: 'k-800-1-11-2', kode: '800.1.11.2', uraian: 'Cuti Sakit', group: '800', level: 2 },
  { id: 'k-800-1-11-3', kode: '800.1.11.3', uraian: 'Cuti Bersalin', group: '800', level: 2 },
  { id: 'k-800-1-11-4', kode: '800.1.11.4', uraian: 'Cuti Tahunan', group: '800', level: 2 },
  { id: 'k-800-1-11-5', kode: '800.1.11.5', uraian: 'Cuti Alasan Penting', group: '800', level: 2 },
  { id: 'k-800-1-11-6', kode: '800.1.11.6', uraian: 'Cuti Besar', group: '800', level: 2 },
  { id: 'k-800-1-11-7', kode: '800.1.11.7', uraian: 'Cuti Di luar Tanggungan Negara', group: '800', level: 2 },
  { id: 'k-800-1-11-8', kode: '800.1.11.8', uraian: 'Karpeg/KPE/Karis/Karsu', group: '800', level: 2 },
  { id: 'k-800-1-11-9', kode: '800.1.11.9', uraian: 'Keanggotaan Organisasi Profesi/Kedinasan', group: '800', level: 2 },
  { id: 'k-800-1-11-10', kode: '800.1.11.10', uraian: 'Laporan Pajak Penghasilan Pribadi (LP2P)', group: '800', level: 2 },
  { id: 'k-800-1-11-11', kode: '800.1.11.11', uraian: 'Keterangan Penerimaan Pembayaran', group: '800', level: 2 },
  { id: 'k-800-1-11-12', kode: '800.1.11.12', uraian: 'Daftar Urut Kepangkatan (DUK)', group: '800', level: 2 },
  { id: 'k-800-1-11-13', kode: '800.1.11.13', uraian: 'Pengurusan Kenaikan Gaji Berkala, Mutasi Gaji/tunjangan', group: '800', level: 2 },

  // 900 — KEUANGAN
  { id: 'k-900', kode: '900', uraian: 'KEUANGAN', group: '900', level: 0, isHeader: true },
  { id: 'k-900-1', kode: '900.1', uraian: 'KEUANGAN DAERAH', group: '900', level: 1, isHeader: true },
  { id: 'k-900-1-1', kode: '900.1.1', uraian: 'Rencana Anggaran Pendapatan dan Belanja Daerah (RAPBD) dan Anggaran Pendapatan dan Belanja Daerah Perubahan (APBD-P)', group: '900', level: 2 },
  { id: 'k-900-1-2', kode: '900.1.2', uraian: 'Penyusunan Anggaran', group: '900', level: 2 },
  { id: 'k-900-1-3', kode: '900.1.3', uraian: 'Pelaksanaan Anggaran', group: '900', level: 2 }
];
