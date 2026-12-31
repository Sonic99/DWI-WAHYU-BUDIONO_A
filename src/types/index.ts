export type UserRole = 'admin_tu' | 'staf_agenda' | 'kepala_sekolah' | 'wakasek' | 'guru_staf';

export interface EmailSecurityAuditResult {
  email: string;
  domain: string;
  isValidSyntax: boolean;
  mxActive: boolean | null;
  mxHosts: string[];
  isDisposable: boolean;
  isPhishingRisk: boolean;
  score: number; // 0..100
  riskLevel: 'SAFE' | 'REVIEW' | 'BLOCKED';
  findings: string[];
  checkedAt: string;
}

export interface RegisteredEmailAccount {
  id: string;
  email: string;
  name: string;
  nip: string;
  jabatan: string;
  role: UserRole;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  emailVerified: boolean;
  isAdminEmail: boolean;
  hasPassword: boolean;
  audit: EmailSecurityAuditResult;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectReason?: string;
  lastLoginAt?: string;
  lastResetRequestedAt?: string;
  qrLoginActive?: boolean;
  qrLoginIssuedAt?: string;
  qrLoginIssuedBy?: string;
  qrLoginRevokedAt?: string;
}

export interface User {
  id: string;
  username: string;
  name: string;
  nip: string;
  role: UserRole;
  jabatan: string;
  email: string;
  isActive: boolean;
  pin: string;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  emailVerified?: boolean;
  auditScore?: number;
  auditRisk?: 'SAFE' | 'REVIEW' | 'BLOCKED';
}

export type SifatSurat = 'Biasa' | 'Penting' | 'Segera' | 'Sangat Segera' | 'Rahasia';

export type StatusSuratMasuk = 
  | 'Baru' 
  | 'Menunggu Disposisi' 
  | 'Didisposisikan' 
  | 'Dalam Proses' 
  | 'Selesai' 
  | 'Diarsipkan';

export type StatusSuratKeluar = 
  | 'Draf' 
  | 'Review KTU' 
  | 'Disetujui Kepsek' 
  | 'Sudah Dikirim' 
  | 'Diarsipkan'
  | 'Terkirim';

export type StatusDisposisi = 'Belum Ditindaklanjuti' | 'Sedang Diproses' | 'Selesai';

export interface FileAttachment {
  id: string;
  name: string;
  size: string;
  type: string;
  uploadedAt: string;
}

export interface Disposisi {
  id: string;
  suratId: string;
  tanggalDisposisi: string;
  diberikanOleh: string;
  diteruskanKepada: string[];
  instruksi: string[];
  catatanKhusus: string;
  tenggatWaktu: string;
  status: StatusDisposisi;
  tindakLanjutCatatan?: string;
  tglSelesai?: string;
}

export interface SuratMasuk {
  id: string;
  nomorAgenda: string;
  nomorSurat: string;
  tanggalSurat: string;
  tanggalTerima: string;
  pengirim: string;
  perihal: string;
  ringkasan: string;
  sifat: SifatSurat;
  kodeKlasifikasi: string;
  namaKlasifikasi: string;
  status: StatusSuratMasuk;
  lampiran: FileAttachment[];
  disposisiList: Disposisi[];
  lokasiFisikArsip: string;
  createdAt: string;
  createdBy: string;
}

export interface SuratKeluar {
  id: string;
  nomorAgenda: string;
  nomorSurat: string;
  tanggalSurat: string;
  tujuan: string;
  perihal: string;
  isiRingkas: string;
  ringkasanIsi?: string;
  sifat: SifatSurat;
  kodeKlasifikasi: string;
  namaKlasifikasi?: string;
  penandatangan: string;
  nipPenandatangan: string;
  status: StatusSuratKeluar;
  lampiran: FileAttachment[];
  lampiranCount?: number;
  tembusan: string[];
  lokasiFisikArsip: string;
  createdAt?: string;
  createdBy?: string;
}

export interface KlasifikasiSurat {
  kode: string;
  kategori: string;
  nama: string;
  keterangan: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: string;
  action: string;
  details: string;
}

export interface BackupRecord {
  id: string;
  timestamp: string;
  type: 'lokal' | 'email';
  fileName: string;
  size: string;
  status: 'Berhasil' | 'Gagal';
  targetEmail?: string;
  operator: string;
  note?: string;
}

export interface TtdStampAlignmentConfig {
  stampOffsetX: number; // Geser horizontal stempel relatif terhadap tengah TTD KS (px)
  stampOffsetY: number; // Geser vertikal stempel relatif terhadap tengah TTD KS (px)
  stampScale: number; // Skala stempel (0.5 - 1.8)
  stampOpacity: number; // Kepekatan tinta stempel (0.3 - 1.0)
  stampRotation: number; // Sudut rotasi stempel (-25 - 25 derajat)
  ttdKsScale: number; // Skala TTD Kepala Sekolah (0.6 - 1.6)
  ttdKsOffsetY: number; // Geser vertikal TTD KS (px)
  ttdKsOffsetX: number; // Geser horizontal TTD KS (px)
  ttdTuScale: number; // Skala TTD Koordinator TU (0.6 - 1.6)
  ttdTuOffsetY: number; // Geser vertikal TTD Koordinator TU (px)
  multiplyInk: boolean; // mix-blend-mode: multiply agar tinta menyatu natural di kertas
  showStampOnTu: boolean; // Ikut tampilkan stempel di kolom Koordinator TU jika dibutuhkan
}

export interface SchoolProfile {
  namaSekolah: string;
  npsn: string;
  akreditasi: string;
  alamat: string;
  kecamatan: string;
  kota: string;
  provinsi: string;
  kodePos: string;
  telepon: string;
  faksimili?: string;
  email: string;
  website: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  pangkatKepsek: string;
  kepalaTU: string;
  nipKepalaTU: string;
  emailBackupDefault: string;
  autoBackupInterval: 'daily' | 'weekly' | 'manual';
  lastBackupDate?: string;
  logoUrl?: string;
  logoType?: 'default_vector' | 'custom_upload' | 'preset_jatim' | 'preset_adiwiyata' | 'custom' | 'default' | 'pemprov' | 'tutwuri' | 'adiwiyata';
  pemprovLogoUrl?: string;
  sekolahLogoUrl?: string;
  ttdKsUrl?: string;
  ttdTuUrl?: string;
  stempelUrl?: string;
  ttdStampConfig?: TtdStampAlignmentConfig;
}

export interface Siswa {
  id: string;
  nisn: string;
  nis: string;
  nama: string;
  kelas: string;
  jurusan?: string;
  jenisKelamin: 'L' | 'P';
  tempatLahir?: string;
  tanggalLahir?: string;
  tempatTanggalLahir?: string;
  namaOrtu?: string;
  alamat?: string;
  prestasi?: string | string[];
  status: 'Aktif' | 'Alumni' | 'Pindah' | 'Mutasi' | 'Berhenti' | 'Meninggal Dunia' | 'Putus Sekolah' | 'Kejar Paket C' | string;
  jenisKeluar?: 'Mutasi' | 'Berhenti Sekolah' | 'Meninggal Dunia' | 'Putus Sekolah' | 'Kejar Paket C' | 'Lulus';
  tanggalKeluar?: string;
  tujuanMutasi?: string;
  alasanKeluar?: string;
  nomorSuratMutasi?: string;
  tahunLulus?: string; // e.g. '2026/2027' (Alumni Tahun Pelajaran)
  statusKenaikanTerakhir?: 'Naik Kelas' | 'Tinggal Kelas' | 'Lulus' | 'Tidak Lulus (Mengulang XII)';
  tahunAjaranKenaikan?: string; // e.g. '2026/2027'
  tanggalKeputusanAkhirTahun?: string; // ISO YYYY-MM-DD
  kelasSebelumnya?: string; // e.g. 'X-1' sebelum naik ke 'XI-1'

  // Data Kartu Peserta Ulangan
  fotoUrl?: string;
  barcodeLink?: string;
  nomorUjian?: string;
  sesiUjian?: string;
  ruangUjian?: string;
  
  // Fields Dapodik Lengkap (Kemendikbud / Buku Induk)
  nipd?: string;
  nik?: string;
  agama?: string;
  rt?: string;
  rw?: string;
  dusun?: string;
  kelurahan?: string;
  kecamatan?: string;
  kodePos?: string;
  jenisTinggal?: string;
  alatTransportasi?: string;
  telepon?: string;
  hp?: string;
  email?: string;
  skhun?: string;
  penerimaKps?: string;
  noKps?: string;
  
  // Data Ayah
  namaAyah?: string;
  tahunLahirAyah?: string;
  jenjangPendidikanAyah?: string;
  pekerjaanAyah?: string;
  penghasilanAyah?: string;
  nikAyah?: string;
  
  // Data Ibu
  namaIbu?: string;
  tahunLahirIbu?: string;
  jenjangPendidikanIbu?: string;
  pekerjaanIbu?: string;
  penghasilanIbu?: string;
  nikIbu?: string;
  
  // Data Wali
  namaWali?: string;
  tahunLahirWali?: string;
  jenjangPendidikanWali?: string;
  pekerjaanWali?: string;
  penghasilanWali?: string;
  nikWali?: string;
  
  // Rombel & Ijazah
  rombelSaatIni?: string;
  noPesertaUN?: string;
  noSeriIjazah?: string;
  
  // Bantuan / KIP / PIP / KKS
  penerimaKip?: string;
  nomorKip?: string;
  namaDiKip?: string;
  nomorKks?: string;
  noRegAktaLahir?: string;
  bank?: string;
  noRekeningBank?: string;
  rekeningAtasNama?: string;
  layakPip?: string;
  alasanLayakPip?: string;
  kebutuhanKhusus?: string;
  
  // Periodik & Lokasi
  sekolahAsal?: string;
  anakKe?: string | number;
  lintang?: string;
  bujur?: string;
  noKk?: string;
  beratBadan?: string | number;
  tinggiBadan?: string | number;
  lingkarKepala?: string | number;
  jmlSaudaraKandung?: string | number;
  jarakSekolah?: string | number;
}

export interface Guru {
  id: string;
  nip: string;
  nama: string;
  gelar?: string;
  pangkatGolongan: string;
  jabatan: string;
  mapel?: string;
  mataPelajaran?: string;
  status?: 'PNS' | 'PPPK' | 'GTT' | string;
  statusKepegawaian?: 'PNS' | 'PPPK' | 'GTT' | string;
  statusAktif?: 'Aktif' | 'Mutasi' | 'Meninggal Dunia' | 'Berhenti' | 'Pensiun';
  jenisKeluar?: 'Mutasi' | 'Meninggal Dunia' | 'Berhenti' | 'Pensiun';
  tanggalKeluar?: string;
  tujuanMutasi?: string;
  alasanKeluar?: string;
  noHp?: string;
  email?: string;
  fotoUrl?: string;

  // Fields Dapodik GTK Kemendikbud Lengkap
  nuptk?: string;
  jenisKelamin?: 'L' | 'P';
  tempatLahir?: string;
  tanggalLahir?: string;
  jenisPtk?: string;
  agama?: string;
  alamatJalan?: string;
  rt?: string;
  rw?: string;
  namaDusun?: string;
  desaKelurahan?: string;
  kecamatan?: string;
  kodePos?: string;
  telepon?: string;
  hp?: string;
  tugasTambahan?: string;
  skCpns?: string;
  tanggalCpns?: string;
  skPengangkatan?: string;
  tmtPengangkatan?: string;
  lembagaPengangkatan?: string;
  sumberGaji?: string;
  namaIbuKandung?: string;
  statusPerkawinan?: string;
  namaSuamiIstri?: string;
  nipSuamiIstri?: string;
  pekerjaanSuamiIstri?: string;
  tmtPns?: string;
  sudahLisensiKepalaSekolah?: string;
  pernahDiklatKepengawasan?: string;
  keahlianBraille?: string;
  keahlianBahasaIsyarat?: string;
  npwp?: string;
  namaWajibPajak?: string;
  kewarganegaraan?: string;
  bank?: string;
  nomorRekeningBank?: string;
  rekeningAtasNama?: string;
  nik?: string;
  noKk?: string;
  karpeg?: string;
  karisKarsu?: string;
  lintang?: string;
  bujur?: string;
  nuks?: string;
}

// Tenaga Kependidikan (Tendik / TU / Staf Administrasi / Laboran / Pustakawan)
export interface Tendik extends Guru {
  tugasUtama?: string;
}

export type JenisTemplateSurat = 
  | 'surat_tugas_guru'
  | 'surat_keterangan_lomba'
  | 'surat_keterangan_aktif'
  | 'surat_rekomendasi_prestasi'
  | 'surat_keterangan_kelakuan_baik'
  | 'surat_panggilan_ortu'
  | 'surat_edaran_resmi';

export interface TemplateSurat {
  id: string;
  kode?: JenisTemplateSurat | string;
  nama?: string;
  judul?: string;
  kategori: string;
  kodeKlasifikasi: string;
  deskripsi?: string;
  formatNomor?: string;
  perihalDefault?: string;
  pembukaDefault?: string;
  isiDefault?: string;
  penutupDefault?: string;
  tembusanDefault?: string[];
  dasarHukum?: string;
  pembuka?: string;
  isi?: string;
  diktumTugas?: string;
  penutup?: string;
  tembusan?: string[];
}

export interface JadwalUjianItem {
  id: string;
  hariTanggal: string;
  waktu: string;
  mataPelajaran: string;
  kondisiTarget?: 'Semua' | 'Kelas' | 'Sesi' | 'Ruang';
  kondisiNilai?: string;
  keterangan?: string;
}

export interface JadwalUlanganRepoItem {
  id: string;
  nama: string;
  keterangan?: string;
  namaUjian?: string;
  tahunPelajaran?: string;
  semester?: string;
  judulBelakang?: string;
  catatanBelakang?: string;
  maksJadwalBelakang?: number;
  tataLetakJadwalBelakang?: 'otomatis' | '1_tabel' | '2_tabel';
  sinkronWaktuJadwalDenganSesi?: boolean;
  sesiTersedia?: string[];
  jadwalUjian: JadwalUjianItem[];
  isAutoArchive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CardFontStyle =
  | 'modern_sans'
  | 'classic_serif'
  | 'editorial_bold'
  | 'tech_mono'
  | 'royal_cinzel'
  | 'clean_inter'
  | 'humanist_poppins'
  | 'formal_merriweather'
  | 'condensed_oswald'
  | 'academic_lora';

export type CardFontWeight = 'normal' | 'tebal' | 'ekstra';
export type CardLetterSpacing = 'rapat' | 'standar' | 'lebar';

export type CardEmbossStyle = 'flat_clean' | 'soft_relief' | 'gold_foil' | 'classic_engraved';
export type CardAccentPattern =
  | 'classic_solid'
  | 'double_border'
  | 'corner_ribbon'
  | 'minimal_stripe'
  | 'guilloche_wave'
  | 'batik_geometris'
  | 'hex_tech'
  | 'diagonal_silk';

export interface CustomCardTheme {
  id: string;
  name: string;
  description?: string;
  outerBorderHex: string;
  bannerBgHex: string;
  bannerBgEndHex?: string;
  bannerTextHex: string;
  accentTextHex: string;
  subBannerBgHex: string;
  subBannerTextHex: string;
  tableHeaderBgHex: string;
  cardBgHex?: string;
  cardBgEndHex?: string;
  gradientAngle?: number;
  embossHighlightHex?: string;
  fontStyle?: CardFontStyle;
  fontBodyStyle?: CardFontStyle;
  embossStyle?: CardEmbossStyle;
  accentPattern?: CardAccentPattern;
  showWatermark?: boolean;
}

export interface KartuUjianSettings {
  namaUjian: string;
  judulKartu?: string;
  tahunPelajaran: string;
  semester: string;
  kotaTanggalCetak: string;
  prefixNomorUjian: string;
  nomorPesertaAwal?: string;
  sesiTersedia: string[];
  defaultRuangPrefix: string;
  kapasitasPerRuang: number;
  modePembagianRuang?: 'sequential' | 'per_sesi' | 'per_kelas';
  mulaiNomorRuang?: number;
  showTtdKs: boolean;
  showStempel: boolean;
  ttdKsUrl?: string;
  stempelUrl?: string;
  catatanKaki: string;
  layoutPerPage: 4 | 6 | 8 | 9;
  // Pengaturan Pencetakan
  ukuranKertas?: 'A4' | 'F4' | 'Letter';
  orientasiCetak?: 'portrait' | 'landscape';
  jumlahKolom?: 1 | 2 | 3;
  marginCetak?: 'sempit' | 'standar' | 'lebar';
  jarakAntarKartu?: 'rapat' | 'standar' | 'lega';
  lebarKartuMm?: number;
  tinggiKartuMm?: number;
  temaWarnaKartu?: 'hijau' | 'kuning' | 'merah' | 'biru' | 'abu_abu' | 'navy' | 'monokrom' | 'ai_custom';
  aiCustomTheme?: CustomCardTheme | null;
  aiThemePresets?: CustomCardTheme[];
  desainFont?: CardFontStyle;
  desainFontBody?: CardFontStyle;
  desainFontScale?: number;
  desainFontWeight?: CardFontWeight;
  desainLetterSpacing?: CardLetterSpacing;
  desainJudulKapital?: boolean;
  desainEmboss?: CardEmbossStyle;
  desainPolaBg?: CardAccentPattern;
  desainGradasiAktif?: boolean;
  desainWatermarkLogo?: boolean;
  garisPotong?: 'dashed_gunting' | 'dashed' | 'none';
  pisahHalamanPerRuang?: boolean;
  urutanCetak?: 'tabel' | 'ruang_nama' | 'kelas_nama' | 'nomor_ujian';
  tampilkanKop?: boolean;
  tampilkanFoto?: boolean;
  tampilkanRuang?: boolean;
  tampilkanSesi?: boolean;
  tampilkanTataTertib?: boolean;
  // Pengaturan Dua Sisi (Depan & Belakang) + Jadwal Kondisional
  modeSisiCetak?: 'depan_saja' | 'belakang_saja' | 'dua_sisi_bergantian' | 'pratinjau_berdampingan';
  mirrorDuplexBelakang?: boolean;
  judulBelakang?: string;
  subjudulBelakang?: string;
  tampilkanKolomParaf?: boolean;
  maksJadwalBelakang?: number;
  tataLetakJadwalBelakang?: 'otomatis' | '1_tabel' | '2_tabel';
  catatanBelakang?: string;
  sinkronWaktuJadwalDenganSesi?: boolean;
  jadwalUjian?: JadwalUjianItem[];
  activeJadwalRepoId?: string;
  // Pengaturan Foto & Barcode Link
  fotoLinkTemplate?: string;
  tampilkanBarcode?: boolean;
  posisiBarcode?: 'depan' | 'belakang' | 'keduanya';
  jenisBarcode?: 'qr_link' | 'barcode_1d' | 'gambar_url';
  barcodeLinkTemplate?: string;
}

export type PanitiaPengawasRole = 'panitia' | 'pengawas';

export interface JadwalPengawasSlot {
  id: string;
  hari: string;
  tanggal: string;
  waktu: string;
  mapel: string;
  sesiLabel: string;
}

export interface PanitiaPengawasItem {
  id: string;
  kategori: PanitiaPengawasRole;
  nomorTugas: string;
  nama: string;
  nip?: string;
  pangkatGolongan?: string;
  jabatanKepanitiaan: string;
  unitAsal?: string;
  ruangTugas?: string;
  sesiTugas?: string;
  tanggalTugas?: string;
  fotoUrl?: string;
  barcodeLink?: string;
  sourceType?: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
  jadwalMengawas?: Record<string, string>;
}

export interface KartuPanitiaSettings {
  namaUjian: string;
  tahunPelajaran: string;
  semester: string;
  kotaTanggalCetak: string;
  nomorSkPanitia?: string;
  judulKartuPanitia: string;
  judulKartuPengawas: string;
  prefixNomorPanitia: string;
  prefixNomorPengawas: string;
  sesiTersedia?: string[];
  jabatanPanitiaTersedia?: string[];
  jabatanPengawasTersedia?: string[];
  jadwalPengawasSlots?: JadwalPengawasSlot[];
  tampilkanJadwalDiKartuPengawas?: boolean;
  modeTampilanBelakangPengawas?: 'jadwal_dan_tatib' | 'jadwal_saja' | 'tatib_saja';
  temaWarnaPanitia: 'hijau' | 'kuning' | 'merah' | 'biru' | 'abu_abu' | 'ai_custom';
  temaWarnaPengawas: 'hijau' | 'kuning' | 'merah' | 'biru' | 'abu_abu' | 'ai_custom';
  aiCustomThemePanitia?: CustomCardTheme | null;
  aiCustomThemePengawas?: CustomCardTheme | null;
  aiThemePresets?: CustomCardTheme[];
  desainFont?: CardFontStyle;
  desainFontBody?: CardFontStyle;
  desainFontPanitia?: CardFontStyle;
  desainFontPengawas?: CardFontStyle;
  desainFontScale?: number;
  desainFontWeight?: CardFontWeight;
  desainLetterSpacing?: CardLetterSpacing;
  desainJudulKapital?: boolean;
  desainEmboss?: CardEmbossStyle;
  desainPolaBg?: CardAccentPattern;
  desainGradasiAktif?: boolean;
  desainWatermarkLogo?: boolean;
  ukuranKertas: 'A4' | 'F4' | 'Letter';
  orientasiCetak: 'portrait' | 'landscape';
  jumlahKolom: 1 | 2 | 3;
  layoutPerPage: 4 | 6 | 8 | 9;
  marginCetak: 'sempit' | 'standar' | 'lebar';
  jarakAntarKartu: 'rapat' | 'standar' | 'lega';
  lebarKartuMm?: number;
  tinggiKartuMm?: number;
  lebarKartuPanitiaMm?: number;
  tinggiKartuPanitiaMm?: number;
  lebarKartuPengawasMm?: number;
  tinggiKartuPengawasMm?: number;
  garisPotong: 'dashed_gunting' | 'dashed' | 'none';
  modeSisiCetak: 'depan_saja' | 'dua_sisi_bergantian' | 'pratinjau_berdampingan' | 'gabung_lipat';
  mirrorDuplexBelakang?: boolean;
  tampilkanKop: boolean;
  tampilkanFoto: boolean;
  tampilkanNip: boolean;
  tampilkanRuang: boolean;
  tampilkanSesi: boolean;
  tampilkanBarcode: boolean;
  jenisBarcode: 'qr_link' | 'barcode_1d' | 'gambar_url';
  barcodeLinkTemplate: string;
  showTtdKs: boolean;
  showStempel: boolean;
  ttdKsUrl?: string;
  stempelUrl?: string;
  catatanPanitia: string;
  catatanPengawas: string;
  tataTertibPanitia: string[];
  tataTertibPengawas: string[];
}

export type KurikulumJenis =
  | 'Kurikulum Merdeka'
  | 'Kurikulum 2013 (K-13)'
  | 'KTSP 2006'
  | 'Kurikulum Nasional (Permendikbudristek 12/2024)'
  | 'Kustom Sekolah';

export interface KurikulumMapelItem {
  id: string;
  kode?: string;
  kelompok: string;
  namaMapel: string;
  jpPerMinggu?: number;
  kkm?: number;
  kondisiTingkat?: 'Semua' | 'X' | 'XI' | 'XII';
  kondisiRumpun?: string;
  kondisiStatus?: 'Wajib' | 'Pilihan' | 'Muatan Lokal' | 'Kokurikuler';
  keterangan?: string;
}

export interface BukuIndukKurikulumRepoItem {
  id: string;
  nama: string;
  jenisKurikulum: KurikulumJenis | string;
  tahunPelajaran: string;
  faseDefault?: string;
  skKurikulum?: string;
  skalaNilai?: '0-100' | 'Predikat A-D' | 'Desimal 0-4';
  deskripsi?: string;
  susunanPelajaran: KurikulumMapelItem[];
  isDefaultSeed?: boolean;
  isAutoArchive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BukuIndukActiveConfig {
  activeKurikulumRepoId?: string;
  jenisKurikulum: KurikulumJenis | string;
  namaKurikulumAktif: string;
  tahunPelajaran: string;
  faseDefault?: string;
  skKurikulum?: string;
  skalaNilai?: '0-100' | 'Predikat A-D' | 'Desimal 0-4';
  susunanPelajaran: KurikulumMapelItem[];
  kotaTanggalCetak?: string;
}

export interface BukuIndukSemesterScore {
  kkm?: string;
  pengN?: string;
  pengP?: string;
  ketN?: string;
  ketP?: string;
  nilaiAkhir?: string;
  predikat?: string;
  capaian?: string;
}

export interface BukuIndukMapelRecord {
  mapelKey: string;
  namaMapel: string;
  kelompok: string;
  kkm?: string;
  semesters: Record<string, BukuIndukSemesterScore>;
  rataRapor?: string;
  nilaiUs?: string;
  nilaiIjazah?: string;
}

export interface BukuIndukTahunMeta {
  tahunPelajaran?: string;
  kelasLabel?: string;
  kkm?: string;
  sikapSpiritual?: string;
  sikapSosial?: string;
  sakit?: string;
  ijin?: string;
  alpha?: string;
  statusAkhir?: 'Naik' | 'Tinggal' | 'Lulus' | 'Tidak Lulus' | '';
  naikKeKelas?: string;
  tanggalTtd?: string;
  waliKelasLabel?: string;
  waliKelasNama?: string;
  waliKelasNip?: string;
}

export interface BukuIndukEkskulItem {
  nama: string;
  x?: string;
  xi?: string;
  xii?: string;
}

export interface BukuIndukSiswaMeta {
  siswaId: string;
  nomorBukuInduk?: string;
  nomorUrutInduk?: string;
  tanggalDiterima?: string;
  diterimaDiKelas?: string;
  diterimaKelompok?: string;
  statusAsalMasuk?: 'Siswa Baru' | 'Pindahan / Mutasi Masuk';
  tahunMasuk?: string;
  kurikulumKhususId?: string;
  programStudi?: string;
  catatanKelulusan?: string;
  tanggalKeluarMutasi?: string;
  alasanKeluarMutasi?: string;
  nomorSuratPindahKeluar?: string;
  kelasDitinggalkanMutasi?: string;
  tujuanSekolahPindah?: string;
  nomorSuratPindahMasuk?: string;
  nilaiPerMapel?: Record<string, Record<string, string>>;
  // Halaman 2: Lembar Nilai Multi-Tahun (X, XI, XII) & Perkembangan
  transkripNilai?: Record<string, BukuIndukMapelRecord>;
  catatanWaliKelasPerSemester?: Record<string, string>;
  tahunAjaranMeta?: {
    X?: BukuIndukTahunMeta;
    XI?: BukuIndukTahunMeta;
    XII?: BukuIndukTahunMeta;
    ijazahTahun?: string;
    statusKelulusan?: 'Lulus' | 'Tidak Lulus' | '';
    lulusKelas?: string;
    tanggalLulus?: string;
  };
  ekskulRecords?: BukuIndukEkskulItem[];
  organisasiSekolah?: string;
  // Butir Resmi SMA Buku Induk (A s.d. J, 1 s.d. 57)
  namaPanggilan?: string;
  kewarganegaraan?: string;
  jumlahSaudaraTiri?: string;
  jumlahSaudaraAngkat?: string;
  statusYatimPiatu?: string;
  bahasaRumah?: string;
  golonganDarah?: string;
  penyakitPernahDiderita?: string;
  kelainanJasmani?: string;
  tinggiBeratSaatDiterima?: string;
  tamatanDari?: string;
  tglNoIjazahSebelumnya?: string;
  tglNoSttlSebelumnya?: string;
  lamaBelajarSebelumnya?: string;
  pindahanDariSekolah?: string;
  alasanPindahan?: string;
  ayahTtl?: string;
  ayahAgama?: string;
  ayahWargaNegara?: string;
  ayahAlamatTelp?: string;
  ayahStatusHidup?: string;
  ibuTtl?: string;
  ibuAgama?: string;
  ibuWargaNegara?: string;
  ibuAlamatTelp?: string;
  ibuStatusHidup?: string;
  waliTtl?: string;
  waliAgama?: string;
  waliWargaNegara?: string;
  waliAlamatTelp?: string;
  kegemaranKesenian?: string;
  kegemaranOlahraga?: string;
  kegemaranOrganisasi?: string;
  kegemaranLain?: string;
  menerimaBeasiswa?: string;
  tamatBelajarLulus?: string;
  noIjazahAkhir?: string;
  noSuratTandaLulus?: string;
  nilaiRataRataAkhir?: string;
  akanMelanjutkanKe?: string;
  akanBekerjaDi?: string;
}

export type TempelRuangFontModel =
  | 'outfit_tegas'
  | 'barlow_signage'
  | 'oswald_poster'
  | 'bebas_blok'
  | 'bricolage_karakter'
  | 'jakarta_resmi'
  | 'jetbrains_cbt'
  | 'playfair_klasik'
  | 'cinzel_piagam'
  | 'poppins_jelas';

export type TempelRuangTingkat = 'X' | 'XI' | 'XII' | 'Gabungan';

export type TempelRuangColorPreset =
  | 'otomatis_tingkat'
  | 'biru_resmi'
  | 'zamrud_hijau'
  | 'amber_emas'
  | 'marun_tegas'
  | 'slate_gelap'
  | 'monokrom_hemat';

export type TempelRuangFrameStyle =
  | 'blok_angka'
  | 'header_modern'
  | 'klasik_ganda'
  | 'minimal_tegas';

export interface TempelRuangKelompok {
  id: string;
  namaKelompok: string;
  tingkatKelas: TempelRuangTingkat;
  gedungLokasi?: string;
  warnaBadge?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
  catatan?: string;
  urutan: number;
}

export interface TempelRuangItem {
  id: string;
  nomorRuang: string;
  labelUtama?: string;
  kelompokId: string;
  tingkatKelas: TempelRuangTingkat;
  kelasRombel?: string;
  jumlahPeserta?: number;
  rentangNomorPeserta?: string;
  sesiUjian?: string;
  lokasiGedung?: string;
  catatanTambahan?: string;
  dipilihCetak?: boolean;
  autoMatchedFromKartuUjian?: boolean;
}

export interface TempelRuangSettings {
  paperSize: 'A4' | 'F4';
  orientasi: 'portrait' | 'landscape';
  labelPerPage: 1 | 2 | 4;
  marginMm: number;
  gapMm: number;
  garisPotong: 'dashed_gunting' | 'dashed' | 'none';
  pisahHalamanPerKelompok: boolean;
  ikutiSettingKartuUjian?: boolean;
  fontModel: TempelRuangFontModel;
  fontBodyModel: 'jakarta' | 'manrope' | 'poppins' | 'jetbrains';
  skalaAngkaPct: number;
  skalaTeksPct: number;
  spasiHuruf: 'rapat' | 'standar' | 'lebar';
  kapitalJudul: boolean;
  desainBingkai: TempelRuangFrameStyle;
  warnaPreset: TempelRuangColorPreset;
  judulAtas: string;
  subjudulUjian: string;
  tahunPelajaran: string;
  semester: string;
  catatanKaki: string;
  tampilkanKopMini: boolean;
  tampilkanKelompokBadge: boolean;
  tampilkanKelasRombel: boolean;
  tampilkanRentangNomor: boolean;
  tampilkanJumlahPeserta: boolean;
  tampilkanSesi: boolean;
  tampilkanLokasi: boolean;
  tampilkanQrVerifikasi: boolean;
}

export interface TempelRuangConfigBundle {
  settings: TempelRuangSettings;
  kelompokList: TempelRuangKelompok[];
  ruangList: TempelRuangItem[];
  updatedAt: string;
}

export type StrukturRelationType = 'perintah' | 'koordinasi';

export interface StrukturLevelRule {
  level: number;
  namaLevel: string;
  aturanTataLetak: 'sejajar_pusat' | 'grid_seimbang' | 'cabang_bertingkat';
  maksKolom: number;
  tampilkanLabelLevel: boolean;
}

export interface StrukturStafWakaItem {
  id: string;
  nama: string;
  nip?: string;
  jabatanStaf?: string;
  pangkatGolongan?: string;
  fotoUrl?: string;
  sourceType?: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
}

export interface StrukturNodeItem {
  id: string;
  jabatan: string;
  bidang?: string;
  nama: string;
  nip: string;
  pangkatGolongan: string;
  fotoUrl?: string;
  parentId: string | null;
  additionalParentIds?: string[];
  connectFromAllWaka?: boolean;
  relationFromParent: StrukturRelationType;
  level: number;
  urutan: number;
  sidePosition?: 'center' | 'left' | 'right';
  warnaAccent?: 'navy' | 'slate' | 'emerald' | 'amber' | 'teal' | 'rose';
  catatanTugas?: string;
  tupoksi?: string[];
  stafWaka?: StrukturStafWakaItem[];
  tampilkanStafWaka?: boolean;
  tampilDiSederhana?: boolean;
  sourceType?: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
  isActive?: boolean;
}

export interface StrukturCrossLink {
  id: string;
  fromId: string;
  toId: string;
  relationType: StrukturRelationType;
  label?: string;
  anchorStyle?: 'auto' | 'top' | 'bottom' | 'side';
}

export interface StrukturOrganisasiSettings {
  modeStruktur?: 'sederhana' | 'kompleks';
  judulBagan: string;
  subjudulTahun: string;
  nomorSk: string;
  kotaTanggal: string;
  tampilkanKopSurat: boolean;
  tampilkanFoto: boolean;
  tampilkanNip: boolean;
  tampilkanPangkat: boolean;
  tampilkanBidang: boolean;
  tampilkanLegenda: boolean;
  tampilkanTtdKs: boolean;
  tampilkanStempel: boolean;
  autoSinkronLevelDariAtasan: boolean;
  autoKelompokkanBawahanSejajarAtasan: boolean;
  paperSize: 'A4' | 'F4' | 'A3';
  orientasi: 'landscape' | 'portrait';
  marginMm?: number;
  autoFitKeKertas?: boolean;
  skalaBaganManualPct?: number;
  cetakBagian?: 'semua' | 'bagan_saja' | 'tupoksi_saja';
  tupoksiOrientasi?: 'sama_bagan' | 'portrait' | 'landscape';
  tupoksiLayout?: 'tabel_resmi' | 'kartu_2_kolom';
  judulTupoksi?: string;
  tampilkanKopDiTupoksi?: boolean;
  lineStyleMode: 'ortogonal_tegas' | 'siku_halus';
  ketebalanGaris: number;
  warnaGarisPerintah: string;
  warnaGarisKoordinasi: string;
  gayaKartu: 'resmi_klasik' | 'modern_bersih' | 'monokrom_cetak';
  ttdKsUrl?: string;
  stempelUrl?: string;
}

export interface StrukturOrganisasiBundle {
  settings: StrukturOrganisasiSettings;
  levelRules: StrukturLevelRule[];
  nodes: StrukturNodeItem[];
  crossLinks: StrukturCrossLink[];
  topRowSchemaVersion?: number;
  updatedAt: string;
}

export interface BeritaAcaraSiswaAbsenItem {
  id: string;
  nomorPeserta: string;
  nama: string;
  kelas?: string;
  keterangan: 'Sakit' | 'Izin' | 'Alpa' | 'Terlambat' | 'Lainnya';
  catatan?: string;
}

export interface BeritaAcaraUjianRecord {
  id: string;
  nomorBeritaAcara: string;
  namaUjian: string;
  tahunPelajaran: string;
  semester: string;
  tanggalIso: string;
  hariTanggalText: string;
  waktuMulai: string;
  waktuSelesai: string;
  sesiUjian: string;
  mataPelajaran: string;
  tingkatKelas: string;
  kelasRombel: string;
  ruangUjian: string;
  jumlahSeharusnya: number;
  jumlahHadir: number;
  jumlahTidakHadir: number;
  siswaTidakHadirList: BeritaAcaraSiswaAbsenItem[];
  kondisiSampulNaskah: 'baik_tersegel' | 'rusak_terbuka' | 'cbt_lancar' | 'lainnya';
  kesesuaianJumlahSoal: 'lengkap_cukup' | 'kurang' | 'lebih';
  selisihSoalQty?: string;
  keadaanRuangDanPelaksanaan: 'tertib_aman_lancar' | 'ada_kendala';
  catatanKejadianKhusus: string;
  pengawas1Nama: string;
  pengawas1Nip: string;
  pengawas2Nama: string;
  pengawas2Nip: string;
  kotaTanggalTtd: string;
  pengetahuiJabatan: string;
  pengetahuiNama: string;
  pengetahuiNip: string;
  updatedAt: string;
}

export type PresensiStatusType =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'SAKIT'
  | 'IZIN'
  | 'CUTI'
  | 'ALPA'
  | 'LIBUR'
  | 'DL_PENUH'
  | 'DL_MASUK'
  | 'DL_PULANG'
  | 'LUPA_ABSEN';

export interface PresensiEmployeeItem {
  id: string;
  nip: string;
  nama: string;
  jabatan: string;
  kategori: 'Guru' | 'Karyawan / Tendik';
  statusKepegawaian: 'PNS' | 'PPPK' | 'PPPK PW' | 'GTT' | 'PTT' | 'Honorer';
  pangkatGolongan: string;
  jamKerja: string;
  tppNominal: number;
  sourceType?: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
}

export interface DailyPresensiRecord {
  date: string; // YYYY-MM-DD
  status: PresensiStatusType;
  jamDatang?: string;
  jamPulang?: string;
  polaKerja?: string;
  menitTerlambat?: number;
  menitPulangAwal?: number;
  keterangan?: string;
  hasBukti?: boolean;
  kategoriBukti?: string;
}

export interface PresensiHolidayItem {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  type: 'NASIONAL' | 'CUTI_BERSAMA' | 'INSTITUSIONAL';
}

export interface PresensiBuktiIzinItem {
  id: string;
  employeeId: string;
  nip: string;
  nama: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  kategoriIjin:
    | 'Lupa Absen Datang'
    | 'Lupa Absen Pulang'
    | 'Lupa Keduanya'
    | 'Sakit'
    | 'Izin Khusus'
    | 'Dinas Luar'
    | 'Force Majeure';
  nomorSurat: string;
  keterangan: string;
  verifiedBy?: string;
  createdAt: string;
}

export interface PresensiConfig {
  namaInstansi: string;
  namaSubUnit: string;
  kodeUnitKerja: string;
  zonaWaktu: 'WIB' | 'WITA' | 'WIT';
  defaultJamMasuk: string;
  defaultJamPulang: string;
  defaultJamPulangJumat: string;
  toleransiKeterlambatanMenit: number;
  potonganTppPerMenitPersen: number;
  potonganAlpaPersen: number;
  tarifMakanHarian: number;
  kotaTandaTangan: string;
  tanggalPengesahanIso?: string;
  ttdAtasanNama: string;
  ttdAtasanNip: string;
  ttdAtasanJabatan: string;
  ttdOperatorNama: string;
  ttdOperatorNip: string;
  holidays: PresensiHolidayItem[];
}

export interface EmployeeMonthlyPresensiSummary {
  employee: PresensiEmployeeItem;
  hariKerjaEfektif: number;
  hadirTepat: number;
  terlambatHari: number;
  totalMenitTerlambat: number;
  pulangAwalHari: number;
  totalMenitPulangAwal: number;
  sakit: number;
  izin: number;
  izinAlpaKonversi?: number;
  izinAlpaDetail?: { keterangan: string; jumlah: number; alpaKonversi: number }[];
  cuti: number;
  alpa: number;
  dinasLuar: number;
  lupaAbsen: number;
  lupaAbsenSetengahHari?: number;
  lupaAbsenPelanggaranHari?: number;
  libur: number;
  persentaseHadir: number;
  pelanggaranSerius?: boolean;
  pelanggaranSeriusKelipatan?: number;
  skorPenaltiAlpaSerius?: number;
  skorDisiplinAkhir?: number;
  potonganPersen: number;
  potonganNominalRp: number;
  uangMakanRp: number;
}

export interface PresensiMonthlyRepoItem {
  id: string;
  year: number;
  month: number; // 1..12
  label: string;
  fileName?: string;
  fileSizeBytes?: number;
  sourceType: 'excel_import' | 'manual_snapshot';
  importMode?: 'merge' | 'replace';
  importedAt: string;
  updatedAt: string;
  importedBy?: string;
  employeeCount: number;
  guruCount: number;
  tendikCount: number;
  avgPersentaseHadir: number;
  totalHadirTepat: number;
  totalTerlambatHari: number;
  totalAlpa: number;
  employees: PresensiEmployeeItem[];
  monthAttendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
  catatan?: string;
  hasRawExcelFile?: boolean;
}

export type SkpStatusVerifikasi = 'Belum Diperiksa' | 'Terbaca & Valid' | 'Perlu Perbaikan';

export type SkpBuktiFileType = 'pdf' | 'image' | 'excel' | 'text' | 'link';

export type SkpBuktiKategori =
  | 'SK / Surat Tugas'
  | 'Perangkat Ajar / Modul'
  | 'Laporan Kegiatan'
  | 'Daftar Hadir / Rekap'
  | 'Sertifikat / Piagam'
  | 'Dokumentasi Foto'
  | 'Tautan Drive / e-Kinerja'
  | 'Lainnya';

export interface SkpBuktiDukungItem {
  id: string;
  judul: string;
  ringkasanIsi: string;
  kategori: SkpBuktiKategori;
  nomorDokumen?: string;
  tanggalDokumen: string;
  jenisFile: SkpBuktiFileType;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  externalUrl?: string;
  teksNarasi?: string;
  statusVerifikasi: SkpStatusVerifikasi;
  catatanPenilai?: string;
  hasBinaryBlob?: boolean;
  inlinePreviewDataUrl?: string;
  uploadedAt: string;
}

export interface SkpIndikatorKinerja {
  id: string;
  aspek: 'Kuantitas' | 'Kualitas' | 'Waktu' | 'Biaya';
  indikator: string;
  target: string;
  realisasi: string;
  capaianPersen: number;
  umpanBalik?: string;
}

export interface SkpRhkItem {
  id: string;
  jenis: 'Utama' | 'Tambahan';
  rhkAtasan: string;
  indikatorAtasan?: string;
  rencanaHasilKerja: string;
  periodeLabel: string;
  indikatorList: SkpIndikatorKinerja[];
  buktiDukungList: SkpBuktiDukungItem[];
}

export interface SkpPerilakuItem {
  aspek: string;
  ekspektasiKhusus: string;
  umpanBalik: string;
}

export type SkpRatingLevel = 'Diatas Ekspektasi' | 'Sesuai Ekspektasi' | 'Dibawah Ekspektasi';

export type SkpPredikatKinerja =
  | 'Sangat Baik'
  | 'Baik'
  | 'Butuh Perbaikan'
  | 'Kurang'
  | 'Sangat Kurang';

export type SkpCapaianOrganisasi =
  | 'Istimewa'
  | 'Baik'
  | 'Butuh Perbaikan'
  | 'Kurang'
  | 'Sangat Kurang';

export type SkpJenisJabatan =
  | 'Jabatan Fungsional'
  | 'Jabatan Pelaksana'
  | 'Jabatan Pimpinan Tinggi';

export interface SkpDocumentRecord {
  id: string;
  pegawaiSourceType: 'guru' | 'tendik' | 'manual';
  pegawaiSourceId?: string;
  pegawaiNama: string;
  pegawaiNip: string;
  pegawaiPangkatGol: string;
  pegawaiJabatan: string;
  pegawaiUnitKerja: string;
  jenisJabatan?: SkpJenisJabatan;
  penilaiNama: string;
  penilaiNip: string;
  penilaiPangkatGol: string;
  penilaiJabatan: string;
  penilaiUnitKerja: string;
  atasanPenilaiNama?: string;
  atasanPenilaiNip?: string;
  atasanPenilaiPangkatGol?: string;
  atasanPenilaiJabatan?: string;
  atasanPenilaiUnitKerja?: string;
  tahun: number;
  periode: string;
  periodeEvaluasiLabel?: string;
  pendekatan: 'Kuantitatif' | 'Kualitatif';
  tanggalPenetapanSkp?: string;
  tanggalEvaluasiSkp?: string;
  capaianKinerjaOrganisasi?: SkpCapaianOrganisasi;
  ratingHasilKerja: SkpRatingLevel;
  ratingPerilaku: SkpRatingLevel;
  predikatKinerja: SkpPredikatKinerja;
  rhkList: SkpRhkItem[];
  perilakuList: SkpPerilakuItem[];
  catatanEvaluasi?: string;
  updatedAt: string;
}

// ================= FORM CUTI & PEMBUATAN SK KEDINASAN =================

export type CutiJenis =
  | 'cuti_tahunan'
  | 'cuti_besar'
  | 'cuti_sakit'
  | 'cuti_melahirkan'
  | 'cuti_alasan_penting'
  | 'cuti_diluar_tanggungan';

export type CutiKeputusanStatus =
  | 'menunggu'
  | 'disetujui'
  | 'perubahan'
  | 'ditangguhkan'
  | 'tidak_disetujui';

export type CutiModeHitungHari = '5_hari_kerja' | '6_hari_kerja' | 'hari_kalender';

export interface CutiPegawaiRecord {
  id: string;
  nomorSuratPermohonan: string;
  nomorSuratIzinCuti: string;
  sifatSurat?: string;
  lampiranSurat?: string;
  halSurat?: string;
  tanggalSurat: string;
  tempatSurat: string;
  kepadaYth: string;
  diTujuan: string;

  pegawaiSourceType: 'guru' | 'tendik' | 'manual';
  pegawaiSourceId?: string;
  pegawaiNama: string;
  pegawaiTempatTanggalLahir?: string;
  pegawaiFotoUrl?: string;
  pegawaiNip: string;
  pegawaiPangkatGol: string;
  pegawaiJabatan: string;
  pegawaiStatusKepegawaian: 'PNS' | 'PPPK' | 'GTT/PTT' | string;
  pegawaiMasaKerjaTahun: number;
  pegawaiMasaKerjaBulan: number;
  pegawaiUnitKerja: string;
  cabdinUnitKerja?: string;

  jenisCuti: CutiJenis;
  alasanCuti: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  modeHitungHari: CutiModeHitungHari;
  lamaCutiHari: number;
  satuanLamaCuti: 'hari' | 'bulan';

  sisaN2: number;
  ketN2: string;
  sisaN1: number;
  ketN1: string;
  sisaN: number;
  ketN: string;

  alamatSelamaCuti: string;
  teleponSelamaCuti: string;
  dokumenPendukung: string;

  atasanNama: string;
  atasanNip: string;
  atasanJabatan: string;
  pertimbanganAtasan: CutiKeputusanStatus;
  catatanAtasan: string;

  pejabatNama: string;
  pejabatNip: string;
  pejabatPangkatGol: string;
  pejabatJabatan: string;
  keputusanPejabat: CutiKeputusanStatus;
  catatanPejabat: string;

  tembusan: string[];
  tampilkanTtdStempel: boolean;
  tampilkanQrVerifikasi: boolean;
  recordedToSuratKeluar?: boolean;
  updatedAt: string;
}

export type SkKategoriPresetId =
  | 'pembagian_tugas_mengajar'
  | 'panitia_ujian'
  | 'tim_bosp_keuangan'
  | 'tim_tppk_sekolah'
  | 'wali_kelas_pembina'
  | 'penugasan_tendik'
  | 'sk_individu_kontrak'
  | 'sk_kustom';

export interface SkIndividuChecklistItem {
  id: string;
  label: string;
  terpenuhi: boolean;
}

export interface SkIndividuKontrakDetail {
  sourceKontrakId?: string;
  nomorKontrakRujukan?: string;
  pegawaiSourceType?: 'guru' | 'tendik' | 'manual';
  pegawaiSourceId?: string;
  pegawaiNama: string;
  pegawaiNip?: string;
  pegawaiTempatTanggalLahir: string;
  pegawaiJenisKelamin: string;
  pegawaiPendidikan?: string;
  pegawaiJabatan: string;
  pegawaiAlamat: string;
  pegawaiNoHp?: string;
  unitTugas: string;
  tahunAnggaranBaru: number;
  masaMulaiBaru: string; // ISO YYYY-MM-DD
  masaSelesaiBaru: string; // ISO YYYY-MM-DD
  predikatEvaluasi: string;
  dasarEvaluasi: string;
  keteranganHonorarium: string;
  checklistPersyaratan: SkIndividuChecklistItem[];
}

export interface SkPersonelItem {
  id: string;
  sourceType?: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
  nama: string;
  nip: string;
  pangkatGol: string;
  jabatanAsal: string;
  jabatanDalamSk: string;
  uraianTugas: string;
}

export interface SkDiktumItem {
  id: string;
  label: string; // e.g., KESATU, KEDUA, KETIGA, KEEMPAT
  isi: string;
}

export interface SkKeputusanRecord {
  id: string;
  presetId: SkKategoriPresetId;
  kodeKlasifikasi: string;
  nomorSk: string;
  tentang: string;
  pejabatPenetapJudul: string; // e.g., KEPALA SMA NEGERI 9 SURABAYA
  tahunAnggaranAtauPelajaran: string;
  tanggalDitetapkan: string;
  tempatDitetapkan: string;
  statusSk: 'Draf' | 'Ditetapkan' | 'Diarsipkan';

  menimbang: string[];
  mengingat: string[];
  memperhatikan: string[];

  menetapkanJudul: string;
  diktumList: SkDiktumItem[];

  sertakanLampiran: boolean;
  judulLampiran: string;
  personelList: SkPersonelItem[];
  skIndividuDetail?: SkIndividuKontrakDetail;

  penandatanganNama: string;
  penandatanganNip: string;
  penandatanganPangkatGol: string;
  penandatanganJabatan: string;
  tembusan: string[];

  tampilkanTtdStempel: boolean;
  tampilkanQrVerifikasi: boolean;
  recordedToSuratKeluar?: boolean;
  updatedAt: string;
}

// ================= PROGRAM KERJA TATA USAHA TAHUNAN =================

export type ProgramKerjaTuStafTupoksiFrekuensi =
  | 'Harian'
  | 'Mingguan'
  | 'Bulanan'
  | 'Semesteran'
  | 'Tahunan'
  | 'Insidental';

export interface ProgramKerjaTuStafTupoksiDetailItem {
  id: string;
  bidangTerkait: string;
  namaTugas: string;
  frekuensi: ProgramKerjaTuStafTupoksiFrekuensi;
  uraianPelaksanaan: string;
  indikatorKinerja: string;
  outputDokumen: string;
  targetWaktu?: string;
}

export interface ProgramKerjaTuStafItem {
  id: string;
  sourceId?: string;
  kodeJabatan?: string;
  nama: string;
  gelar?: string;
  nip: string;
  statusKepegawaian: string;
  jabatanTu: string;
  urusanUtama: string;
  rincianTugas: string;
  atasanLangsung?: string;
  fungsiSpesifik?: string[];
  tupoksiSpesifikList?: ProgramKerjaTuStafTupoksiDetailItem[];
}

export interface ProgramKerjaTuKoordinasiItem {
  id: string;
  unsurTerkait: string;
  mekanismeFrekuensi: string;
  fokusKoordinasi: string;
  outputDokumen: string;
  penanggungJawab: string;
}

export interface ProgramKerjaTuRapatAgendaItem {
  id: string;
  waktu: string;
  acara: string;
  penyaji: string;
}

export interface ProgramKerjaTuRapatPeserta {
  id: string;
  nama: string;
  jabatan: string;
  unsur: string;
  hadir: boolean;
  keterangan: string;
  parafSeed?: number;
}

export interface ProgramKerjaTuTupoksiBidangItem {
  id: string;
  kodeBidang: string;
  namaBidang: string;
  penanggungJawab: string;
  tugasPokok: string;
  fungsiList: string[];
  rincianUraianPekerjaan: string[];
  hasilKerjaDokumen: string;
}

export interface ProgramKerjaTuRapatAwal {
  nomorUndangan: string;
  tanggalRapat: string;
  waktuMulai: string;
  waktuSelesai: string;
  tempat: string;
  pimpinanRapat: string;
  notulis: string;
  agendaPokok: string;
  susunanAcara: ProgramKerjaTuRapatAgendaItem[];
  pokokBahasan: string[];
  keputusanRapat: string[];
  tindakLanjut: string[];
  pesertaList: ProgramKerjaTuRapatPeserta[];
  catatanTambahan: string;
}

export interface ProgramKerjaTuBidangItem {
  id: string;
  kode: string;
  bidangUrusan: string;
  tujuanProgram: string;
  kegiatanPokok: string;
  indikatorKeberhasilan: string;
  targetOutput: string;
  waktuPelaksanaan: string;
  sumberDana: string;
  penanggungJawab: string;
  statusPelaksanaan: 'Terjadwal' | 'Berjalan' | 'Selesai';
}

export type ProgramKerjaTuAgendaStatus = 'Terjadwal' | 'Proses' | 'Terlaksana' | 'Tertunda';

export interface ProgramKerjaTuAgendaBulanItem {
  id: string;
  bulanIndex: number; // 1..12
  bulanNama: string;
  mingguTanggal: string;
  bidangUrusan: string;
  uraianKegiatan: string;
  penanggungJawab: string;
  targetDokumen: string;
  anggaranSumber: string;
  status: ProgramKerjaTuAgendaStatus;
  realisasiPersen: number;
  keterangan: string;
}

export interface ProgramKerjaTuDailyLogEntry {
  done: boolean;
  catatan?: string;
  updatedAt: string;
  updatedBy?: string;
}

export type ProgramKerjaTuYearSnapshot = Omit<
  ProgramKerjaTuBundle,
  'arsipTahunan' | 'logHarianTupoksi'
>;

export interface ProgramKerjaTuBundle {
  id: string;
  tahun: number;
  kodeDokumen: string;
  judulDokumen: string;
  subJudul: string;
  unitKerja: string;
  tanggalPenetapan: string;
  tempatPenetapan: string;
  koordinatorNama: string;
  koordinatorGelar?: string;
  koordinatorNip: string;
  koordinatorPangkatGol: string;
  koordinatorJabatan: string;
  kepalaSekolahNama: string;
  kepalaSekolahNip: string;
  kepalaSekolahJabatan: string;
  kataPengantar: string;
  latarBelakang: string;
  dasarHukum: string[];
  visiTu: string;
  misiTu: string[];
  tujuanSasaran: string[];
  ruangLingkup: string[];
  stafTuList: ProgramKerjaTuStafItem[];
  koordinasiList: ProgramKerjaTuKoordinasiItem[];
  tupoksiBidangList?: ProgramKerjaTuTupoksiBidangItem[];
  rapatAwal: ProgramKerjaTuRapatAwal;
  bidangProgramList: ProgramKerjaTuBidangItem[];
  agendaTahunanList: ProgramKerjaTuAgendaBulanItem[];
  mekanismeMonev: string[];
  kesimpulanPenutup: string;
  tampilkanTtdStempel: boolean;
  tampilkanQrVerifikasi: boolean;
  recordedToSuratKeluar?: boolean;
  arsipTahunan?: Record<string, ProgramKerjaTuYearSnapshot>;
  logHarianTupoksi?: Record<string, Record<string, ProgramKerjaTuDailyLogEntry>>;
  updatedAt: string;
}

export type KalenderBidangId =
  | 'kepegawaian'
  | 'kurikulum'
  | 'kesiswaan'
  | 'kehumasan'
  | 'aset_sarpras';

export type KalenderPrioritasLevel = 'P1_UTAMA' | 'P2_TINGGI' | 'P3_SEDANG' | 'P4_RUTIN';

export type KalenderStatus =
  | 'Terjadwal'
  | 'Berjalan'
  | 'Selesai'
  | 'Ditunda'
  | 'Didelegasikan';

export interface KalenderKegiatanItem {
  id: string;
  sourceId?: string;
  judul: string;
  bidang: KalenderBidangId;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  jamMulai?: string; // HH:mm
  jamSelesai?: string; // HH:mm
  lokasi?: string;
  penanggungJawab: string;
  pesertaUnsur?: string;
  deskripsi?: string;
  status: KalenderStatus;
  prioritas: KalenderPrioritasLevel;
  urgensiSkor: number; // 1..5
  dampakSkor: number; // 1..5
  isRecurringAnnual?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KalenderBrainstormingNote {
  id: string;
  tanggal: string; // YYYY-MM-DD
  topik: string;
  catatanDiskusi: string;
  keputusanAkhir: string;
  peringkatKegiatanIds: string[];
  pesertaRapat?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface KalenderTerpaduBundle {
  items: KalenderKegiatanItem[];
  brainstormingLogs: Record<string, KalenderBrainstormingNote>;
  updatedAt: string;
}

export interface KontrakKerjaPasalPoint {
  id: string;
  label?: string; // e.g., '1', '2', 'a', 'b'
  text: string;
  subPoints?: KontrakKerjaPasalPoint[];
}

export interface KontrakKerjaPasal {
  id: string;
  nomor: number;
  judul?: string; // optional subtitle
  pengantar?: string; // optional lead paragraph before numbered points
  poinList: KontrakKerjaPasalPoint[];
}

export interface KontrakKerjaPihakPertama {
  nama: string;
  nip: string;
  pangkatGolongan: string;
  jabatan: string;
  unitKerja: string;
  keteranganKuasa: string;
}

export interface KontrakKerjaPihakKedua {
  sourceGtkId?: string;
  sourceKategori?: 'guru' | 'tendik' | 'manual';
  nama: string;
  jenisKelamin: 'Laki - Laki' | 'Perempuan' | string;
  tempatTanggalLahir: string;
  jabatan: string;
  alamatKtp: string;
  alamatDomisili: string;
  noHp: string;
  nik?: string;
}

export interface KontrakKerjaSaksi {
  nama: string;
  nip?: string;
  jabatan?: string;
}

export type KontrakKerjaStatus = 'Aktif' | 'Draf' | 'Berakhir' | 'Diperpanjang' | 'Dibatalkan';

export interface KontrakKerjaRecord {
  id: string;
  judulDokumen: string;
  nomorKontrak: string;
  tahunAnggaran: number;
  hari: string;
  tanggalPembuatan: string; // ISO YYYY-MM-DD
  waktuPukul: string; // e.g., '09.05 WIB'
  tempatKesepakatan: string; // e.g., 'Ruang Kepala Sekolah'
  masaMulai: string; // ISO YYYY-MM-DD
  masaSelesai: string; // ISO YYYY-MM-DD
  potonganHarianLabel: string; // e.g., '100 rb / hari'
  status: KontrakKerjaStatus;
  pihakPertama: KontrakKerjaPihakPertama;
  pihakKedua: KontrakKerjaPihakKedua;
  teksPembukaParaPihak: string;
  pasalList: KontrakKerjaPasal[];
  teksPenutup: string;
  kotaTtd: string;
  tanggalTtd: string; // ISO YYYY-MM-DD
  tampilkanMeterai: boolean;
  labelMeterai: string;
  tampilkanTtdStempelKs: boolean;
  tampilkanTtdSaksi: boolean;
  saksi1: KontrakKerjaSaksi;
  saksi2?: KontrakKerjaSaksi;
  tampilkanSaksi2?: boolean;
  tembusanList: string[];
  modeHalaman: 'dua_halaman_presisi' | 'mengalir';
  recordedToSuratKeluar?: boolean;
  catatanInternal?: string;
  updatedAt: string;
}

export type BerkasKategoriId =
  | 'kepegawaian'
  | 'gaji'
  | 'berkas_penting'
  | 'pribadi_gtk'
  | 'arsip_laporan'
  | 'kustom';

export type BerkasKerahasiaan = 'Umum' | 'Terbatas TU' | 'Rahasia';

export interface DirektoriFolderItem {
  id: string;
  nama: string;
  kategori: BerkasKategoriId;
  deskripsi?: string;
  isDefault?: boolean;
}

export interface BerkasVaultItem {
  id: string;
  judul: string;
  folderId: string;
  kategori: BerkasKategoriId;
  jenisDokumen: string;
  nomorDokumen?: string;
  tanggalDokumen?: string; // ISO YYYY-MM-DD
  tahun: number;
  bulan?: number; // 1..12 optional
  masaBerlakuSampai?: string; // ISO YYYY-MM-DD optional
  pegawaiId?: string;
  pegawaiKategori?: 'guru' | 'tendik';
  pegawaiNama?: string;
  pegawaiNip?: string;
  kerahasiaan: BerkasKerahasiaan;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  hasLocalBinary?: boolean;
  externalUrl?: string; // e.g., Google Drive / OneDrive backup link
  tags?: string[];
  catatan?: string;
  uploadedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type GajiStatus = 'Draf' | 'Proses' | 'Dibayar';

export interface GajiPegawaiRecord {
  id: string;
  tahun: number;
  bulan: number; // 1..12
  pegawaiId?: string;
  pegawaiKategori?: 'guru' | 'tendik';
  pegawaiNama: string;
  pegawaiNip?: string;
  jabatan: string;
  statusKepegawaian: string;
  pangkatGolongan?: string;
  nomorRekening?: string;
  gajiPokok: number;
  tunjanganKeluarga: number;
  tunjanganJabatan: number;
  tunjanganLain: number;
  potonganWajib: number;
  potonganPajak: number;
  potonganLain: number;
  totalKotor: number;
  totalPotongan: number;
  gajiBersih: number;
  status: GajiStatus;
  tanggalBayar?: string; // ISO YYYY-MM-DD
  berkasLampiranId?: string;
  catatan?: string;
  updatedAt: string;
}

export type KgbStatusAsn = 'PNS' | 'PPPK';

export interface KgbPegawaiRecord {
  id: string;
  pegawaiId?: string;
  pegawaiKategori?: 'guru' | 'tendik';
  pegawaiNama: string;
  pegawaiNip?: string;
  jabatan: string;
  statusAsn: KgbStatusAsn;
  golongan: string; // e.g., 'III/b', 'IV/a', 'IX', 'X'
  tmtAwalKerja?: string; // ISO YYYY-MM-DD (TMT CPNS / Awal PPPK)
  nomorSkSebelumnya?: string;
  tmtKgbSebelumnya: string; // ISO YYYY-MM-DD
  mkgSebelumnyaTahun: number;
  mkgSebelumnyaBulan: number;
  gajiPokokSebelumnya: number;
  gajiPokokBaruOverride?: number; // optional manual override from issued SK
  catatan?: string;
  updatedAt: string;
}

export interface DirektoriKepegawaianBundle {
  folders: DirektoriFolderItem[];
  berkasList: BerkasVaultItem[];
  gajiList: GajiPegawaiRecord[];
  kgbRecords?: KgbPegawaiRecord[];
  updatedAt: string;
}

// ================= USULAN PENSIUN, KELENGKAPAN & SKPP =================
export type PensiunJenis =
  | 'BUP'
  | 'APS'
  | 'Janda_Duda'
  | 'Uzur'
  | 'Berakhir_Kontrak_PPPK';

export type PensiunStatus =
  | 'Draf'
  | 'Melengkapi Berkas'
  | 'Siap Diusulkan'
  | 'Diusulkan BKN/Dinas'
  | 'SK Pensiun Terbit'
  | 'Proses SKPP'
  | 'Selesai';

export interface PensiunChecklistItem {
  key: string;
  label: string;
  kategori: 'utama' | 'kepegawaian' | 'keluarga' | 'pernyataan';
  wajib: boolean;
  checked: boolean;
  nomorDokumen?: string;
  tanggalDokumen?: string;
  catatan?: string;
}

export interface PensiunKeluargaItem {
  id: string;
  nama: string;
  hubungan: 'Suami' | 'Istri' | 'Anak Kandung' | 'Anak Tiri' | 'Anak Angkat';
  tanggalLahir: string;
  statusNikahTanggungan: string;
  keterangan?: string;
}

export interface UsulanPensiunRecord {
  id: string;
  pegawaiId?: string;
  pegawaiKategori?: 'guru' | 'tendik';
  pegawaiNama: string;
  pegawaiNip: string;
  nik?: string;
  nuptk?: string;
  karpeg?: string;
  npwp?: string;
  statusKepegawaian: string; // PNS / PPPK
  pangkatGolongan: string;
  jabatan: string;
  unitKerja: string;
  tempatLahir?: string;
  tanggalLahir: string; // ISO YYYY-MM-DD
  tmtCpns?: string;
  tmtPns?: string;
  masaKerjaGolTahun: number;
  masaKerjaGolBulan: number;
  gajiPokokTerakhir: number;
  usiaBup: 58 | 60 | 65;
  tmtPensiun: string; // ISO YYYY-MM-DD (tanggal 1 bulan berikutnya setelah ultah BUP)
  jenisPensiun: PensiunJenis;
  status: PensiunStatus;
  nomorSuratPengantar?: string;
  tanggalSuratPengantar?: string;
  nomorSkPensiun?: string;
  tanggalSkPensiun?: string;
  pejabatPenetapSk?: string;
  alamatPensiun?: string;
  noHp?: string;
  email?: string;
  namaBankPensiun?: string;
  nomorRekeningPensiun?: string;
  namaIbuKandung?: string;
  daftarKeluarga: PensiunKeluargaItem[];
  checklist: PensiunChecklistItem[];
  catatan?: string;
  createdAt: string;
  updatedAt: string;
}

export type SkppStatus =
  | 'Persiapan Berkas'
  | 'Menunggu TTD KS/Bendahara'
  | 'Terkirim ke KPPN/BPKAD'
  | 'Selesai / Taspen';

export interface SkppChecklistItem {
  key: string;
  label: string;
  kelompok: 'skpp' | 'taspen';
  wajib: boolean;
  checked: boolean;
  catatan?: string;
}

export interface SkppRecord {
  id: string;
  usulanPensiunId?: string;
  pegawaiId?: string;
  pegawaiKategori?: 'guru' | 'tendik';
  nomorSkpp: string;
  tanggalSkpp: string; // ISO YYYY-MM-DD
  pegawaiNama: string;
  pegawaiNip: string;
  pangkatGolongan: string;
  jabatan: string;
  statusKepegawaian: string;
  unitKerja: string;
  nomorSkPensiun: string;
  tanggalSkPensiun: string;
  tmtPensiun: string;
  gajiDibayarSampaiBulan: string; // e.g. '2026-08'
  penghentianMulaiBulan: string; // e.g. '2026-09'
  gajiPokokTerakhir: number;
  tunjanganSuamiIstri: number;
  tunjanganAnak: number;
  tunjanganFungsionalUmum: number;
  tunjanganBeras: number;
  tunjanganLainnya: number;
  potonganIwp: number;
  potonganPajak: number;
  potonganLainnya: number;
  hutangNegaraNominal: number;
  hutangNegaraKeterangan?: string;
  namaBankPensiun?: string;
  nomorRekeningPensiun?: string;
  alamatPensiun?: string;
  namaBendahara?: string;
  nipBendahara?: string;
  status: SkppStatus;
  checklist: SkppChecklistItem[];
  catatan?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PensiunSkppBundle {
  usulanList: UsulanPensiunRecord[];
  skppList: SkppRecord[];
  defaultBendaharaNama?: string;
  defaultBendaharaNip?: string;
  updatedAt: string;
}

// ================= SURAT KETERANGAN (SUKET) AKTIVASI BANK / PIP =================
export interface SuketPipRowItem {
  id: string;
  provinsi: string;
  kabKota: string;
  namaSekolah: string;
  namaSiswa: string;
  dana: string;
  pipId: string;
  noTabungan: string;
  pip: string;
}

export interface SuketPipRecord {
  id: string;
  mode?: 'pip_bank' | 'siswa_aktif';
  nomorKodeDepan: string; // e.g. '400.3.8.8' or '400.3.8'
  nomorUrut: string; // blank/dotted or e.g. '045'
  nomorKodeSatuan: string; // e.g. '101.8.1.9'
  nomorTahun: string; // e.g. '2026'
  judulSurat: string; // e.g. 'SURAT KETERANGAN'
  pejabatNama: string;
  pejabatNip: string;
  pejabatJabatan: string;
  pejabatInstansi: string;
  pejabatPangkat: string;
  namaSekolahIsi: string;
  tahunPelajaran: string; // e.g. '2026 - 2027'
  kelas: string; // e.g. 'XI-C2'
  nisn: string; // e.g. '0091963700'
  siswaNama?: string;
  siswaNis?: string;
  siswaTempatLahir?: string;
  siswaTanggalLahir?: string;
  siswaProgram?: string;
  siswaAlamat?: string;
  siswaNamaOrtu?: string;
  siswaPekerjaanOrtu?: string;
  pengajuTipe?: 'siswa' | 'alumni' | 'orang_tua';
  alumniTahunPelajaran?: string;
  namaPemohonTerkait?: string;
  hubunganPemohon?: string;
  keperluanKhusus?: string;
  jenisLayanan: string; // e.g. 'Pembuatan buku tabungan'
  namaBank: string; // e.g. 'Bank BNI / Aktivasi Bank'
  keperluan: string; // e.g. 'Pendidikan'
  keteranganSkPip: string; // e.g. 'SK Pemberian PIP Lewat Usulan Sekolah'
  nomorSkPip: string; // e.g. '840/PLPP.1.3/BP/SK.218/2026'
  kalimatPenutup: string;
  kotaSurat: string;
  tanggalSurat: string; // ISO YYYY-MM-DD or free text
  useCustomTanggalText?: boolean;
  tanggalSuratText?: string; // e.g. '22-Desember-2026'
  npsn: string;
  rows: SuketPipRowItem[];
  showDotsWhenEmpty: boolean;
  useDigitalTtd?: boolean;
  wpsDocUrl?: string;
  createdAt?: string;
  updatedAt: string;
  nomorUrutNumeric?: number;
  statusArsip?: 'Aktif' | 'Direvisi' | 'Dipulihkan';
  recoveredFrom?: 'audit_log_cloud' | 'audit_log_local' | 'surat_keluar' | 'internal_backup' | 'revision_vault';
  recoveryNote?: string;
}

export interface SuratRekomendasiEligibleRow {
  id: string;
  nis: string;
  nisn: string;
  nama: string;
  kelas: string;
  nilaiTotal: string;
  peringkat: string;
  dari: string;
}

export interface SuratRekomendasiLombaRow {
  id: string;
  namaSiswa: string;
  nis: string;
  kelas: string;
  keterangan: string;
}

export interface SuratRekomendasiRecord {
  id: string;
  mode?: 'eligible' | 'lomba';
  nomorKodeDepan: string; // e.g. '400.3.8.1' or '400.3.8.6'
  nomorUrut: string; // blank/dotted or e.g. '124'
  nomorKodeSatuan: string; // e.g. '101.8.1.9'
  nomorTahun: string; // e.g. '2026'
  judulSurat: string; // e.g. 'SURAT REKOMENDASI' or 'SURAT REKOMENDASI SISWA'
  pejabatNama: string;
  pejabatNip: string;
  pejabatJabatan: string;
  pejabatInstansi: string;
  pejabatPangkat: string;
  siswaNama: string;
  siswaNis: string;
  siswaNisn: string;
  siswaTempatLahir: string;
  siswaTanggalLahir: string;
  siswaKelas: string;
  siswaProgram: string; // e.g. '( UMUM ) KUR. MERDEKA'
  siswaAlamat: string;
  siswaNamaOrtu: string;
  siswaPekerjaanOrtu: string;
  namaSekolahIsi: string;
  tahunPelajaran: string; // e.g. '2026 – 2027'
  statusSiswaKalimat: string; // e.g. 'masih aktif'
  showEligibleTable: boolean;
  kalimatPengantarTabel: string;
  eligibleRows: SuratRekomendasiEligibleRow[];
  kalimatPenutupAwal: string;
  tujuanPengajuan: string;
  lombaRows?: SuratRekomendasiLombaRow[];
  lombaKalimatPengantar?: string;
  lombaNamaEvent?: string;
  lombaHariTanggal?: string;
  lombaWaktu?: string;
  lombaAcara?: string;
  lombaTempat?: string;
  lombaKalimatPenutup?: string;
  kotaSurat: string;
  tanggalSurat: string;
  useCustomTanggalText?: boolean;
  tanggalSuratText?: string;
  jabatanPenandatangan: string;
  npsn: string;
  showDotsWhenEmpty: boolean;
  useDigitalTtd?: boolean;
  updatedAt: string;
}

export interface SuratPerjanjianRecord {
  id: string;
  lampiranLabel: string;
  judulSurat: string;
  kalimatPembuka: string;
  nama: string;
  tempatTanggalLahir: string;
  alamatTetap: string;
  pelajarDariSekolah: string;
  perguruanTinggiAtauAkademi: string;
  kelasAtauTingkat: string;
  poinPernyataan: string[];
  kotaSurat: string;
  tanggalSuratText: string;
  showLabelTtd: boolean;
  labelPenandatangan: string;
  showMateraiBox: boolean;
  materaiLabel: string;
  showMengetahuiOrtu: boolean;
  labelMengetahuiOrtu: string;
  namaOrtu: string;
  showDotsWhenEmpty: boolean;
  updatedAt: string;
}

export interface DatabaseSnapshot {
  version: string;
  exportedAt: string;
  exportedBy: string;
  institution: string;
  schoolProfile: SchoolProfile;
  suratMasuk: SuratMasuk[];
  suratKeluar: SuratKeluar[];
  users: User[];
  siswa?: Siswa[];
  guru?: Guru[];
  tendik?: Tendik[];
  templates?: TemplateSurat[];
  kartuUjianSettings?: KartuUjianSettings;
  jadwalUlanganRepo?: JadwalUlanganRepoItem[];
  bukuIndukConfig?: BukuIndukActiveConfig;
  bukuIndukKurikulumRepo?: BukuIndukKurikulumRepoItem[];
  bukuIndukSiswaMeta?: Record<string, BukuIndukSiswaMeta>;
  tempelRuangConfig?: TempelRuangConfigBundle;
  strukturOrganisasi?: StrukturOrganisasiBundle;
  beritaAcaraUjian?: BeritaAcaraUjianRecord[];
  presensiPegawai?: {
    employees: PresensiEmployeeItem[];
    attendanceMap: Record<string, Record<string, DailyPresensiRecord>>;
    config: PresensiConfig;
    buktiList: PresensiBuktiIzinItem[];
    monthlyRepo?: PresensiMonthlyRepoItem[];
  };
  presensiMonthlyRepo?: PresensiMonthlyRepoItem[];
  panitiaPengawas?: PanitiaPengawasItem[];
  kartuPanitiaSettings?: KartuPanitiaSettings;
  skpRecords?: SkpDocumentRecord[];
  cutiRecords?: CutiPegawaiRecord[];
  skRecords?: SkKeputusanRecord[];
  programKerjaTu?: ProgramKerjaTuBundle;
  kontrakKerjaRecords?: KontrakKerjaRecord[];
  direktoriKepegawaian?: DirektoriKepegawaianBundle;
  pensiunSkpp?: PensiunSkppBundle;
  suketPipRecords?: SuketPipRecord[];
  siswaKeluarMasuk?: SiswaKeluarMasukBundle;
  auditLogs: AuditLog[];
  backupHistory: BackupRecord[];
}

// ================= SISWA KELUAR MASUK & BAGAN KOHORT =================
export type SiswaMutasiKategori =
  | 'mutasi_masuk'
  | 'mutasi_keluar'
  | 'meninggal'
  | 'putus_sekolah'
  | 'kejar_paket_c';

export type SiswaMutasiTingkat = 'X' | 'XI' | 'XII';

export type MutasiInstansiPenerbit = 'Sekolah' | 'Cabdin' | 'Dinas Provinsi';

export interface SiswaMutasiLampiran {
  id: string; // Also used as key in berkasVaultStorage IndexedDB
  jenisDokumen:
    | 'surat_diterima_sekolah_lain'
    | 'surat_keluar_sekolah_lain'
    | 'surat_pendukung';
  instansiPenerbit: MutasiInstansiPenerbit;
  namaInstansi?: string;
  nomorDokumen?: string;
  tanggalDokumen?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  hasBinaryBlob: boolean;
  uploadedAt: string;
}

export interface SiswaMutasiRecord {
  id: string;
  siswaId?: string;
  nisn: string;
  nis: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  tingkat: SiswaMutasiTingkat;
  jurusan?: string;
  tahunAjaran: string; // e.g. '2026/2027'
  tahunKohortMasuk: number; // e.g. 2024
  kategori: SiswaMutasiKategori;
  tanggalKejadian: string; // ISO YYYY-MM-DD
  nomorSurat?: string;
  asalSekolah?: string;
  tujuanSekolah?: string;
  lembagaPaketC?: string;
  alasanDetail: string;
  namaOrtu?: string;
  alamat?: string;
  statusSebelum?: string;
  syncedToMaster?: boolean;
  recordedToSuratKeluar?: boolean;
  lampiranSurat?: SiswaMutasiLampiran;
  catatan?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
}

export interface SiswaKohortBaseline {
  id: string;
  tahunMasuk: number; // e.g. 2024 (Angkatan masuk kelas X tahun 2024/2025)
  labelAngkatan: string; // e.g. 'Angkatan 2024/2027'
  jumlahAwalX: number; // Jumlah siswa masuk awal kelas X
  overrideAwalXI?: number; // Opsional jika data historis kelas XI berbeda
  overrideAwalXII?: number; // Opsional jika data historis kelas XII berbeda
  jumlahLulus?: number; // Jumlah lulus di akhir tahun ke-3 (kelas XII)
  catatan?: string;
  updatedAt: string;
}

export interface SiswaKeluarMasukBundle {
  records: SiswaMutasiRecord[];
  kohortBaselines: SiswaKohortBaseline[];
  updatedAt: string;
}

// ================= ADMINISTRASI & DOKUMENTASI RAPAT =================

export type RapatKategori =
  | 'Rapat Dinas'
  | 'Rapat Kurikulum'
  | 'Rapat Kesiswaan'
  | 'Rapat Kelulusan / Kenaikan Kelas'
  | 'Rapat Tata Usaha'
  | 'Rapat MGMP / Koordinasi'
  | 'Rapat Komite / Wali Murid'
  | 'Rapat Lainnya';

export type RapatStatusKehadiran = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha';

export type RapatTindakLanjutStatus = 'Belum' | 'Proses' | 'Selesai';

export interface RapatMediaItem {
  id: string;
  kategori: 'foto' | 'lampiran';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  hasBinaryBlob: boolean;
  externalUrl?: string;
  uploadedAt: string;
}

export interface RapatPesertaItem {
  id: string;
  sourceType: 'guru' | 'tendik' | 'manual';
  sourceId?: string;
  nama: string;
  nip: string;
  jabatan: string;
  unitKerja: string;
  statusKehadiran: RapatStatusKehadiran;
  tandaTanganLabel?: string;
  keterangan?: string;
}

export interface RapatTindakLanjutItem {
  id: string;
  uraian: string;
  pic: string;
  tenggat: string;
  status: RapatTindakLanjutStatus;
}

export interface RapatDocumentRecord {
  id: string;
  nomorSurat: string;
  sifatSurat: string;
  lampiranSurat: string;
  perihal: string;
  judulRapat: string;
  kategoriRapat: RapatKategori;
  tanggalSurat: string;
  hariTanggal: string;
  waktuMulai: string;
  waktuSelesai: string;
  tempat: string;
  kepadaYth: string;
  pimpinanRapat: string;
  pimpinanNip: string;
  notulis: string;
  notulisNip: string;
  agendaList: string[];
  pembahasan: string;
  keputusan: string;
  tindakLanjutList: RapatTindakLanjutItem[];
  pesertaList: RapatPesertaItem[];
  mediaList: RapatMediaItem[];
  status: 'Terjadwal' | 'Berlangsung' | 'Selesai';
  catatanUndangan?: string;
  tembusan?: string[];
  rekamanList?: RapatAudioRecordingItem[];
  transkripSuara?: string;
  analisisAi?: RapatAiAnalysisResult;
  updatedAt: string;
}

// ================= REKAMAN SUARA, TRANSKRIP & ANALISA AI =================

export type VoiceAnalysisMode =
  | 'ringkasan'
  | 'brainstorming'
  | 'notulen'
  | 'pelaporan'
  | 'paket_lengkap';

export interface RapatAudioRecordingItem {
  id: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  source: 'rekam_langsung' | 'unggah_file';
  hasBinaryBlob: boolean;
  recordedAt: string;
}

export interface RapatBrainstormItem {
  ide: string;
  manfaat: string;
  prioritas: 'Tinggi' | 'Sedang' | 'Rendah';
  estimasiPelaksanaan: string;
}

export interface RapatAiTindakLanjutSuggestion {
  uraian: string;
  pic: string;
  tenggatSaran: string;
}

export interface RapatAiAnalysisResult {
  mode: VoiceAnalysisMode;
  model: string;
  analyzedAt: string;
  ringkasanEksekutif: string;
  poinUtama: string[];
  kesimpulan: string;
  brainstorming: RapatBrainstormItem[];
  notulenPembahasan: string;
  notulenKeputusan: string;
  tindakLanjut: RapatAiTindakLanjutSuggestion[];
  risikoCatatan: string[];
  laporanResmi: string;
}

export interface VoiceAnalysisRecord {
  id: string;
  judul: string;
  kategori: string;
  tanggal: string;
  tempat: string;
  pesertaKonteks: string;
  instruksiKhusus?: string;
  rekamanList: RapatAudioRecordingItem[];
  transkripSuara: string;
  analisisAi?: RapatAiAnalysisResult;
  linkedRapatId?: string;
  updatedAt: string;
}

// ================= PKB GURU — PENGEMBANGAN DIRI =================

export type PkbJenisKegiatan =
  | 'Diklat Fungsional'
  | 'KKG / MGMP / MGBK / MKKS'
  | 'Workshop / Bimtek'
  | 'Seminar / Webinar / Lokakarya'
  | 'Kursus / Pelatihan Daring'
  | 'Studi Banding / Praktik Baik';

export type PkbModaKegiatan = 'Luring' | 'Daring' | 'Hybrid';

export type PkbStatusKegiatan = 'Perencanaan' | 'Berlangsung' | 'Selesai';

export interface PkbAttachmentItem {
  id: string;
  tipe: 'modul' | 'sertifikat' | 'foto';
  judul: string;
  nomorDokumen?: string;
  tanggalDokumen?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  externalUrl?: string;
  caption?: string;
  hasBinaryBlob: boolean;
  uploadedAt: string;
}

export interface PkbGuruRecord {
  id: string;
  guruId?: string;
  guruNama: string;
  guruNip: string;
  guruPangkatGol: string;
  guruJabatan: string;
  mataPelajaran: string;
  tahun: number;
  jenisKegiatan: PkbJenisKegiatan;
  namaKegiatan: string;
  penyelenggara: string;
  moda: PkbModaKegiatan;
  tempat: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  jumlahJp: number;
  angkaKredit: number;
  nomorSertifikat?: string;
  tanggalSertifikat?: string;
  peran: 'Peserta' | 'Narasumber' | 'Moderator' | 'Panitia' | 'Fasilitator';
  status: PkbStatusKegiatan;
  ringkasanMateri: string;
  dampakPembelajaran: string;
  tindakLanjut?: string;
  lampiranList: PkbAttachmentItem[];
  updatedAt: string;
}

// ================= PELAYANAN PERSURATAN, TIKET & CHAT REAL-TIME =================

export type ServiceTicketStatus =
  | 'Diterima'
  | 'Diverifikasi'
  | 'Diproses'
  | 'Menunggu TTD KS'
  | 'Siap Diambil'
  | 'Sudah Diambil'
  | 'Perlu Perbaikan'
  | 'Ditolak';

export type ServiceApplicantType =
  | 'Siswa'
  | 'Orang Tua / Wali'
  | 'Alumni'
  | 'Guru'
  | 'Tendik'
  | 'Instansi / Umum';

export interface ServiceLetterTypeItem {
  id: string;
  kode: string;
  nama: string;
  kategori: string;
  estimasiHariKerja: number;
  syaratDokumen: string[];
  deskripsiSingkat: string;
  aktif: boolean;
}

export interface ServiceSettings {
  namaLoket: string;
  lokasiPengambilan: string;
  jamLayanan: string;
  kontakWaInfo: string;
  catatanLoket: string;
  autoReplyWelcome: string;
}

export interface ServiceTicketHistoryItem {
  id: string;
  status: ServiceTicketStatus;
  catatan: string;
  aktor: string;
  timestampIso: string;
}

export interface ServiceChatMessage {
  id: string;
  roomType: 'ticket' | 'inquiry';
  roomId: string;
  senderRole: 'pemohon' | 'petugas' | 'system';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface ServiceTicketRecord {
  id: string;
  kodeTiket: string;
  pin: string;
  jenisSuratId: string;
  jenisSuratNama: string;
  pemohonTipe: ServiceApplicantType;
  pemohonNama: string;
  identitasNomor: string; // NISN / NIP / NIK / Kelas
  kelasAtauUnit: string;
  noHp: string;
  email: string;
  keperluan: string;
  catatanPemohon: string;
  prioritas: 'Normal' | 'Mendesak';
  status: ServiceTicketStatus;
  estimasiHariKerja: number;
  estimasiSelesaiTanggal: string; // YYYY-MM-DD
  tanggalPengajuan: string; // ISO
  tanggalSelesai?: string; // ISO
  tanggalDiambil?: string; // ISO
  nomorSuratHasil?: string;
  waktuPengambilanInfo?: string;
  lokasiPengambilan?: string;
  catatanPublik?: string;
  petugasPenanggungJawab?: string;
  riwayatStatus: ServiceTicketHistoryItem[];
  messages: ServiceChatMessage[];
  unreadByAdmin: number;
  unreadByApplicant: number;
  updatedAt: string;
}

export interface ServicePublicTicketView {
  id: string;
  kodeTiket: string;
  verifiedFullAccess: boolean;
  jenisSuratNama: string;
  pemohonTipe: ServiceApplicantType;
  pemohonNama: string;
  kelasAtauUnit?: string;
  keperluan?: string;
  prioritas: 'Normal' | 'Mendesak';
  status: ServiceTicketStatus;
  estimasiHariKerja: number;
  estimasiSelesaiTanggal: string;
  tanggalPengajuan: string;
  tanggalSelesai?: string;
  tanggalDiambil?: string;
  nomorSuratHasil?: string;
  waktuPengambilanInfo?: string;
  lokasiPengambilan?: string;
  catatanPublik?: string;
  petugasPenanggungJawab?: string;
  riwayatStatus: ServiceTicketHistoryItem[];
  messages?: ServiceChatMessage[];
  unreadByApplicant?: number;
  updatedAt: string;
}

export interface ServiceInquiryThread {
  id: string;
  kodeSesi: string;
  pin: string;
  namaPengirim: string;
  tipePengirim: ServiceApplicantType;
  kontak: string;
  topik: string;
  status: 'Terbuka' | 'Selesai';
  messages: ServiceChatMessage[];
  unreadByAdmin: number;
  unreadByApplicant: number;
  createdAt: string;
  updatedAt: string;
}

export type ServiceSurveyReaction =
  | 'Sangat Puas'
  | 'Puas'
  | 'Cukup'
  | 'Kurang'
  | 'Tidak Puas';

export type ServiceTimelinessAnswer = 'Lebih Cepat' | 'Tepat Waktu' | 'Terlambat';

export type ServiceSurveyStatus = 'Baru' | 'Ditindaklanjuti';

export interface ServiceSurveyRecord {
  id: string;
  kodeSurvei: string;
  kodeTiketTerkait?: string;
  layananNama: string;
  anonim: boolean;
  namaResponden: string;
  peranResponden: ServiceApplicantType;
  kelasAtauUnit?: string;
  noHp?: string;
  reaksiUmum: ServiceSurveyReaction;
  ratingKetepatan: number; // 1-5
  ratingKecepatan: number; // 1-5
  ratingKeramahan: number; // 1-5
  sesuaiEstimasi: ServiceTimelinessAnswer;
  saranMasukan: string;
  harapan: string;
  statusTindakLanjut: ServiceSurveyStatus;
  catatanTindakLanjut?: string;
  petugasPenindak?: string;
  createdAt: string;
  updatedAt: string;
}
