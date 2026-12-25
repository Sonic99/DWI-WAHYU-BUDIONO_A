import {
  Guru,
  PensiunChecklistItem,
  PensiunJenis,
  PensiunKeluargaItem,
  PensiunSkppBundle,
  PensiunStatus,
  SchoolProfile,
  SkppChecklistItem,
  SkppRecord,
  SkppStatus,
  Tendik,
  UsulanPensiunRecord
} from '../types';
import { formatNamaGelarTu } from './programKerjaTuPresets';
import { computeDurationBetweenIso } from './kgbCalculator';

export const PENSIUN_JENIS_LABELS: Record<PensiunJenis, string> = {
  BUP: 'Batas Usia Pensiun (BUP)',
  APS: 'Atas Permintaan Sendiri (APS)',
  Janda_Duda: 'Pensiun Janda / Duda / Yatim',
  Uzur: 'Pensiun Uzur / Kesehatan',
  Berakhir_Kontrak_PPPK: 'Berakhir Masa Kerja PPPK'
};

export const PENSIUN_STATUS_OPTIONS: PensiunStatus[] = [
  'Draf',
  'Melengkapi Berkas',
  'Siap Diusulkan',
  'Diusulkan BKN/Dinas',
  'SK Pensiun Terbit',
  'Proses SKPP',
  'Selesai'
];

export const PENSIUN_STATUS_BADGE: Record<PensiunStatus, string> = {
  Draf: 'bg-slate-100 text-slate-700 border-slate-200',
  'Melengkapi Berkas': 'bg-amber-50 text-amber-800 border-amber-200',
  'Siap Diusulkan': 'bg-blue-50 text-blue-700 border-blue-200',
  'Diusulkan BKN/Dinas': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'SK Pensiun Terbit': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Proses SKPP': 'bg-purple-50 text-purple-700 border-purple-200',
  Selesai: 'bg-teal-50 text-teal-800 border-teal-200'
};

export const SKPP_STATUS_OPTIONS: SkppStatus[] = [
  'Persiapan Berkas',
  'Menunggu TTD KS/Bendahara',
  'Terkirim ke KPPN/BPKAD',
  'Selesai / Taspen'
];

export const SKPP_STATUS_BADGE: Record<SkppStatus, string> = {
  'Persiapan Berkas': 'bg-amber-50 text-amber-800 border-amber-200',
  'Menunggu TTD KS/Bendahara': 'bg-blue-50 text-blue-700 border-blue-200',
  'Terkirim ke KPPN/BPKAD': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Selesai / Taspen': 'bg-emerald-50 text-emerald-700 border-emerald-200'
};

/**
 * Determine standard BUP age per UU No. 20/2023 & UU Guru/Dosen.
 * - Guru (PNS/PPPK): 60 tahun
 * - Tendik Pelaksana/Administrasi: 58 tahun (Madya: 60 tahun, Utama: 65 tahun)
 */
export const detectUsiaBup = (
  person: Pick<Guru, 'jabatan' | 'jenisPtk' | 'pangkatGolongan'>,
  kategori: 'guru' | 'tendik'
): 58 | 60 | 65 => {
  if (kategori === 'guru') return 60;
  const jab = `${person.jabatan || ''} ${person.jenisPtk || ''}`.toLowerCase();
  if (jab.includes('utama')) return 65;
  if (jab.includes('madya') || jab.includes('kepala sekolah') || jab.includes('guru')) return 60;
  return 58;
};

/**
 * Parse ISO or Indonesian-ish date string into YYYY-MM-DD if valid.
 */
export const normalizeBirthIso = (raw?: string): string => {
  if (!raw) return '';
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
};

/**
 * Calculate TMT Pensiun BUP: always 1st day of the following month after turning BUP age.
 * Example: Birth 1966-08-20, BUP 60 -> BUP birthday 2026-08-20 -> TMT Pensiun 2026-09-01.
 */
export const calculateTmtPensiunIso = (tanggalLahirIso: string, usiaBup: 58 | 60 | 65): string => {
  const norm = normalizeBirthIso(tanggalLahirIso);
  if (!norm) return '';
  const [y, m] = norm.split('-').map(Number);
  if (!y || !m) return '';
  const bupYear = y + usiaBup;
  const nextMonth = m === 12 ? 1 : m + 1;
  const finalYear = m === 12 ? bupYear + 1 : bupYear;
  return `${finalYear}-${String(nextMonth).padStart(2, '0')}-01`;
};

export interface BupAnalysisResult {
  tanggalLahirIso: string;
  usiaSaatIni: number | null;
  usiaDetailLabel: string;
  usiaBup: 58 | 60 | 65;
  tanggalUltahBup: string;
  tmtPensiun: string;
  daysUntilTmt: number | null;
  monthsUntilTmt: number | null;
  urgensi: 'sudah_bup' | 'kritis_12' | 'persiapan_24' | 'pantau_36' | 'aman' | 'data_kurang';
  urgensiLabel: string;
  masaKerjaLabel: string;
}

export const analyzeEmployeeBup = (
  person: Guru | Tendik,
  kategori: 'guru' | 'tendik',
  referenceIsoDate?: string,
  overrideUsiaBup?: 58 | 60 | 65
): BupAnalysisResult => {
  const todayIso = referenceIsoDate || new Date().toISOString().slice(0, 10);
  const birthIso = normalizeBirthIso(person.tanggalLahir);
  const usiaBup = overrideUsiaBup || detectUsiaBup(person, kategori);
  const tmtAwal = normalizeBirthIso(person.tmtPns || person.tanggalCpns || person.tmtPengangkatan);
  const mkDur = tmtAwal ? computeDurationBetweenIso(tmtAwal, todayIso) : null;

  if (!birthIso) {
    return {
      tanggalLahirIso: '',
      usiaSaatIni: null,
      usiaDetailLabel: 'Tgl lahir belum diisi',
      usiaBup,
      tanggalUltahBup: '',
      tmtPensiun: '',
      daysUntilTmt: null,
      monthsUntilTmt: null,
      urgensi: 'data_kurang',
      urgensiLabel: 'Data Tgl Lahir Kosong',
      masaKerjaLabel: mkDur?.label || '-'
    };
  }

  const [by, bm, bd] = birthIso.split('-').map(Number);
  const ageDur = computeDurationBetweenIso(birthIso, todayIso);
  const tanggalUltahBup = `${by + usiaBup}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
  const tmtPensiun = calculateTmtPensiunIso(birthIso, usiaBup);

  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [py, pm, pd] = tmtPensiun.split('-').map(Number);
  const daysUntilTmt = Math.ceil(
    (new Date(py, pm - 1, pd).getTime() - new Date(ty, tm - 1, td).getTime()) / (1000 * 60 * 60 * 24)
  );
  const monthsUntilTmt = (py - ty) * 12 + (pm - tm);

  let urgensi: BupAnalysisResult['urgensi'] = 'aman';
  let urgensiLabel = 'Masih Panjang';

  if (daysUntilTmt <= 0) {
    urgensi = 'sudah_bup';
    urgensiLabel = daysUntilTmt === 0 ? 'TMT Pensiun Hari Ini' : `Lewat BUP (${Math.abs(monthsUntilTmt)} bln)`;
  } else if (monthsUntilTmt <= 12) {
    urgensi = 'kritis_12';
    urgensiLabel = `Mendekati BUP (${monthsUntilTmt} bln lagi)`;
  } else if (monthsUntilTmt <= 24) {
    urgensi = 'persiapan_24';
    urgensiLabel = `Persiapan (${monthsUntilTmt} bln lagi)`;
  } else if (monthsUntilTmt <= 36) {
    urgensi = 'pantau_36';
    urgensiLabel = `Pantau (${monthsUntilTmt} bln lagi)`;
  } else {
    const yrsLeft = Math.floor(monthsUntilTmt / 12);
    urgensiLabel = `± ${yrsLeft} thn lagi`;
  }

  return {
    tanggalLahirIso: birthIso,
    usiaSaatIni: ageDur ? ageDur.years : null,
    usiaDetailLabel: ageDur ? `${ageDur.years} Thn ${ageDur.months} Bln` : '-',
    usiaBup,
    tanggalUltahBup,
    tmtPensiun,
    daysUntilTmt,
    monthsUntilTmt,
    urgensi,
    urgensiLabel,
    masaKerjaLabel: mkDur?.label || '-'
  };
};

export const createDefaultPensiunChecklist = (): PensiunChecklistItem[] => [
  // Utama
  { key: 'pengantar_instansi', label: 'Surat Pengantar Usulan Pensiun dari Sekolah / Cabdindik', kategori: 'utama', wajib: true, checked: false },
  { key: 'permohonan_pensiun', label: 'Surat Permohonan Pensiun yang bersangkutan (bermeterai Rp10.000)', kategori: 'utama', wajib: true, checked: false },
  { key: 'dpcp', label: 'Formulir DPCP (Data Perorangan Calon Penerima Pensiun) bertanda tangan', kategori: 'utama', wajib: true, checked: false },
  { key: 'pas_foto', label: 'Pas foto resmi terbaru ukuran 3×4 / 4×6 (latar sesuai ketentuan BKN)', kategori: 'utama', wajib: true, checked: false },
  // Kepegawaian
  { key: 'sk_cpns_pns', label: 'Salinan/Scan SK CPNS & SK PNS (100%) / SK PPPK Pertama', kategori: 'kepegawaian', wajib: true, checked: false },
  { key: 'sk_pangkat_akhir', label: 'Salinan/Scan SK Pangkat / Golongan Terakhir', kategori: 'kepegawaian', wajib: true, checked: false },
  { key: 'sk_jabatan_akhir', label: 'Salinan/Scan SK Jabatan Fungsional Guru / Tendik Terakhir', kategori: 'kepegawaian', wajib: true, checked: false },
  { key: 'sk_kgb_akhir', label: 'Salinan/Scan SK Kenaikan Gaji Berkala (KGB) Terakhir', kategori: 'kepegawaian', wajib: true, checked: false },
  { key: 'sk_konversi_pmk', label: 'SK Konversi NIP Baru & SK PMK (Peninjauan Masa Kerja, jika ada)', kategori: 'kepegawaian', wajib: false, checked: false },
  { key: 'skp_terakhir', label: 'SKP / e-Kinerja 1–2 Tahun Terakhir (minimal predikat Baik)', kategori: 'kepegawaian', wajib: true, checked: false },
  // Keluarga & Identitas
  { key: 'ktp_kk_npwp', label: 'Fotokopi/Scan KTP, Kartu Keluarga (KK) terbaru & NPWP', kategori: 'keluarga', wajib: true, checked: false },
  { key: 'surat_nikah', label: 'Akta / Buku Nikah atau Akta Cerai / Surat Kematian Pasangan', kategori: 'keluarga', wajib: true, checked: false },
  { key: 'akta_anak', label: 'Akta Kelahiran Anak (tanggungan usia < 25 thn & belum menikah) + Daftar Keluarga', kategori: 'keluarga', wajib: false, checked: false },
  // Pernyataan Integritas
  { key: 'surat_hukdis', label: 'Surat Pernyataan Tidak Pernah Dijatuhi Hukuman Disiplin Sedang/Berat (1 thn terakhir)', kategori: 'pernyataan', wajib: true, checked: false },
  { key: 'surat_pidana', label: 'Surat Pernyataan Tidak Sedang Menjalani Proses Pidana / Berkekuatan Hukum Tetap', kategori: 'pernyataan', wajib: true, checked: false }
];

export const createDefaultSkppChecklist = (): SkppChecklistItem[] => [
  // Berkas SKPP
  { key: 'sk_pensiun_legal', label: 'Salinan SK Pensiun resmi dari BKN / Gubernur / Kepala Dinas', kelompok: 'skpp', wajib: true, checked: false },
  { key: 'daftar_gaji_akhir', label: 'Daftar Gaji Induk / Slip Gaji Bulan Terakhir Sebelum TMT Pensiun', kelompok: 'skpp', wajib: true, checked: false },
  { key: 'dok_skpp_ttd', label: 'Blangko SKPP rangkap 4 (telah ditandatangani Kepala Sekolah & Bendahara)', kelompok: 'skpp', wajib: true, checked: false },
  { key: 'ket_utang', label: 'Surat Keterangan Bebas/Rincian Utang Negara & TGR (Tuntutan Ganti Rugi)', kelompok: 'skpp', wajib: true, checked: false },
  // Klaim PT Taspen
  { key: 'fpp_taspen', label: 'Formulir Permintaan Pembayaran (FPP) PT Taspen (Persero)', kelompok: 'taspen', wajib: true, checked: false },
  { key: 'karpeg_asli', label: 'Kartu Pegawai (Karpeg) Asli / Surat Keterangan Kehilangan dari Kepolisian', kelompok: 'taspen', wajib: true, checked: false },
  { key: 'rekening_pensiun', label: 'Fotokopi Buku Rekening Bank Penyalur Pensiun (Mandiri Taspen/Bank Jatim/BRI/BSI)', kelompok: 'taspen', wajib: true, checked: false },
  { key: 'foto_sptb', label: 'Pas Foto Suami/Istri & Formulir SPTB (Surat Pengesahan Tanda Bukti Diri)', kelompok: 'taspen', wajib: true, checked: false }
];

export const createInitialPensiunSkppBundle = (): PensiunSkppBundle => ({
  usulanList: [],
  skppList: [],
  defaultBendaharaNama: '',
  defaultBendaharaNip: '',
  updatedAt: new Date().toISOString()
});

export const buildUsulanFromGtk = (
  person: Guru | Tendik,
  kategori: 'guru' | 'tendik',
  profile: SchoolProfile,
  sequence = 1
): UsulanPensiunRecord => {
  const analysis = analyzeEmployeeBup(person, kategori);
  const nowIso = new Date().toISOString();
  const year = new Date().getFullYear();
  const seqStr = String(sequence).padStart(3, '0');

  const alamatParts = [
    person.alamatJalan,
    person.rt && person.rw ? `RT ${person.rt}/RW ${person.rw}` : '',
    person.desaKelurahan,
    person.kecamatan
  ].filter(Boolean);

  const keluarga: PensiunKeluargaItem[] = [];
  if (person.namaSuamiIstri) {
    keluarga.push({
      id: `kel-${Date.now()}-1`,
      nama: person.namaSuamiIstri.toUpperCase(),
      hubungan: person.jenisKelamin === 'P' ? 'Suami' : 'Istri',
      tanggalLahir: '',
      statusNikahTanggungan: 'Tunjangan Keluarga Aktif',
      keterangan: person.pekerjaanSuamiIstri || ''
    });
  }

  // Estimate MKG years from tmtCpns / tmtPns / tmtPengangkatan
  const tmtBase = normalizeBirthIso(person.tmtPns || person.tanggalCpns || person.tmtPengangkatan);
  const dur = tmtBase && analysis.tmtPensiun ? computeDurationBetweenIso(tmtBase, analysis.tmtPensiun) : null;

  const isPppk = (person.statusKepegawaian || person.status || '').toUpperCase().includes('PPPK') ||
    (person.statusKepegawaian || person.status || '').toUpperCase().includes('P3K');

  return {
    id: `pens-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pegawaiId: person.id,
    pegawaiKategori: kategori,
    pegawaiNama: formatNamaGelarTu(person.nama, person.gelar),
    pegawaiNip: person.nip || '',
    nik: person.nik || '',
    nuptk: person.nuptk || '',
    karpeg: person.karpeg || '',
    npwp: person.npwp || '',
    statusKepegawaian: isPppk ? 'PPPK' : (person.statusKepegawaian || person.status || 'PNS'),
    pangkatGolongan: person.pangkatGolongan || '-',
    jabatan:
      kategori === 'guru'
        ? person.jabatan || person.mapel || person.mataPelajaran || 'Guru'
        : person.jabatan || (person as Tendik).tugasUtama || 'Tenaga Kependidikan',
    unitKerja: profile.namaSekolah || 'SMA Negeri 9 Surabaya',
    tempatLahir: person.tempatLahir || '',
    tanggalLahir: analysis.tanggalLahirIso,
    tmtCpns: normalizeBirthIso(person.tanggalCpns || person.tmtPengangkatan),
    tmtPns: normalizeBirthIso(person.tmtPns),
    masaKerjaGolTahun: dur ? dur.years : 0,
    masaKerjaGolBulan: dur ? dur.months : 0,
    gajiPokokTerakhir: 0,
    usiaBup: analysis.usiaBup,
    tmtPensiun: analysis.tmtPensiun,
    jenisPensiun: isPppk ? 'Berakhir_Kontrak_PPPK' : 'BUP',
    status: 'Melengkapi Berkas',
    nomorSuratPengantar: `800.1.6/${seqStr}/101.8.1.9/${year}`,
    tanggalSuratPengantar: nowIso.slice(0, 10),
    alamatPensiun: alamatParts.join(', '),
    noHp: person.noHp || person.hp || '',
    email: person.email || '',
    namaBankPensiun: person.bank || 'Bank Jatim',
    nomorRekeningPensiun: person.nomorRekeningBank || '',
    namaIbuKandung: person.namaIbuKandung || '',
    daftarKeluarga: keluarga,
    checklist: createDefaultPensiunChecklist(),
    catatan: '',
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

const getPreviousMonthYm = (isoDate: string): string => {
  if (!isoDate || !/^\d{4}-\d{2}/.test(isoDate)) return '';
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7));
  if (!y || !m) return '';
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  return `${prevY}-${String(prevM).padStart(2, '0')}`;
};

export const buildSkppFromUsulan = (
  usulan: UsulanPensiunRecord,
  profile: SchoolProfile,
  sequence = 1,
  defaultBendaharaNama?: string,
  defaultBendaharaNip?: string
): SkppRecord => {
  const nowIso = new Date().toISOString();
  const year = new Date().getFullYear();
  const seqStr = String(sequence).padStart(3, '0');
  const tmtYm = usulan.tmtPensiun ? usulan.tmtPensiun.slice(0, 7) : `${year}-01`;
  const prevYm = getPreviousMonthYm(usulan.tmtPensiun);

  return {
    id: `skpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    usulanPensiunId: usulan.id,
    pegawaiId: usulan.pegawaiId,
    pegawaiKategori: usulan.pegawaiKategori,
    nomorSkpp: `900/${seqStr}/SKPP/101.8.1.9/${year}`,
    tanggalSkpp: nowIso.slice(0, 10),
    pegawaiNama: usulan.pegawaiNama,
    pegawaiNip: usulan.pegawaiNip,
    pangkatGolongan: usulan.pangkatGolongan,
    jabatan: usulan.jabatan,
    statusKepegawaian: usulan.statusKepegawaian,
    unitKerja: usulan.unitKerja || profile.namaSekolah,
    nomorSkPensiun: usulan.nomorSkPensiun || '',
    tanggalSkPensiun: usulan.tanggalSkPensiun || '',
    tmtPensiun: usulan.tmtPensiun,
    gajiDibayarSampaiBulan: prevYm,
    penghentianMulaiBulan: tmtYm,
    gajiPokokTerakhir: usulan.gajiPokokTerakhir || 0,
    tunjanganSuamiIstri: Math.round((usulan.gajiPokokTerakhir || 0) * 0.1),
    tunjanganAnak: 0,
    tunjanganFungsionalUmum: 0,
    tunjanganBeras: 0,
    tunjanganLainnya: 0,
    potonganIwp: Math.round((usulan.gajiPokokTerakhir || 0) * 0.08),
    potonganPajak: 0,
    potonganLainnya: 0,
    hutangNegaraNominal: 0,
    hutangNegaraKeterangan: 'Tidak ada utang kepada negara / sekolah',
    namaBankPensiun: usulan.namaBankPensiun || 'Bank Jatim',
    nomorRekeningPensiun: usulan.nomorRekeningPensiun || '',
    alamatPensiun: usulan.alamatPensiun || '',
    namaBendahara: defaultBendaharaNama || profile.kepalaTU || '',
    nipBendahara: defaultBendaharaNip || profile.nipKepalaTU || '',
    status: 'Persiapan Berkas',
    checklist: createDefaultSkppChecklist(),
    catatan: '',
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

export const computeSkppTotals = (rec: SkppRecord) => {
  const totalKotor =
    (Number(rec.gajiPokokTerakhir) || 0) +
    (Number(rec.tunjanganSuamiIstri) || 0) +
    (Number(rec.tunjanganAnak) || 0) +
    (Number(rec.tunjanganFungsionalUmum) || 0) +
    (Number(rec.tunjanganBeras) || 0) +
    (Number(rec.tunjanganLainnya) || 0);
  const totalPotongan =
    (Number(rec.potonganIwp) || 0) +
    (Number(rec.potonganPajak) || 0) +
    (Number(rec.potonganLainnya) || 0);
  const jumlahBersih = Math.max(0, totalKotor - totalPotongan);
  return { totalKotor, totalPotongan, jumlahBersih };
};

export const formatYmIndo = (ym?: string): string => {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '-';
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const y = ym.slice(0, 4);
  const m = Number(ym.slice(5, 7));
  return m >= 1 && m <= 12 ? `${months[m - 1]} ${y}` : ym;
};
