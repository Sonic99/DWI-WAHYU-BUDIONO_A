import {
  KalenderBidangId,
  KalenderBrainstormingNote,
  KalenderKegiatanItem,
  KalenderPrioritasLevel,
  KalenderTerpaduBundle
} from '../types';

export interface KalenderBidangMeta {
  id: KalenderBidangId;
  label: string;
  shortLabel: string;
  dotClass: string;
  pillClass: string;
  borderClass: string;
  softBgClass: string;
  textClass: string;
  barClass: string;
}

export const KALENDER_BIDANG_LIST: KalenderBidangMeta[] = [
  {
    id: 'kepegawaian',
    label: 'Kepegawaian',
    shortLabel: 'Kepegawaian',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    borderClass: 'border-l-emerald-500',
    softBgClass: 'bg-emerald-50/70',
    textClass: 'text-emerald-800',
    barClass: 'bg-emerald-600'
  },
  {
    id: 'kurikulum',
    label: 'Kurikulum',
    shortLabel: 'Kurikulum',
    dotClass: 'bg-blue-500',
    pillClass: 'bg-blue-50 text-blue-800 border-blue-200',
    borderClass: 'border-l-blue-500',
    softBgClass: 'bg-blue-50/70',
    textClass: 'text-blue-800',
    barClass: 'bg-blue-600'
  },
  {
    id: 'kesiswaan',
    label: 'Kesiswaan',
    shortLabel: 'Kesiswaan',
    dotClass: 'bg-indigo-500',
    pillClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    borderClass: 'border-l-indigo-500',
    softBgClass: 'bg-indigo-50/70',
    textClass: 'text-indigo-800',
    barClass: 'bg-indigo-600'
  },
  {
    id: 'kehumasan',
    label: 'Kehumasan',
    shortLabel: 'Kehumasan',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
    borderClass: 'border-l-amber-500',
    softBgClass: 'bg-amber-50/70',
    textClass: 'text-amber-800',
    barClass: 'bg-amber-600'
  },
  {
    id: 'aset_sarpras',
    label: 'Aset & Sarana Prasarana',
    shortLabel: 'Aset & Sarpras',
    dotClass: 'bg-rose-500',
    pillClass: 'bg-rose-50 text-rose-800 border-rose-200',
    borderClass: 'border-l-rose-500',
    softBgClass: 'bg-rose-50/70',
    textClass: 'text-rose-800',
    barClass: 'bg-rose-600'
  }
];

export const KALENDER_BIDANG_MAP: Record<KalenderBidangId, KalenderBidangMeta> =
  KALENDER_BIDANG_LIST.reduce(
    (acc, m) => {
      acc[m.id] = m;
      return acc;
    },
    {} as Record<KalenderBidangId, KalenderBidangMeta>
  );

export const KALENDER_PRIORITAS_META: Record<
  KalenderPrioritasLevel,
  { label: string; shortLabel: string; rank: number; badgeClass: string }
> = {
  P1_UTAMA: {
    label: 'P1 · Sangat Prioritas (Didahulukan)',
    shortLabel: 'P1 Utama',
    rank: 1,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300'
  },
  P2_TINGGI: {
    label: 'P2 · Prioritas Tinggi',
    shortLabel: 'P2 Tinggi',
    rank: 2,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300'
  },
  P3_SEDANG: {
    label: 'P3 · Prioritas Sedang',
    shortLabel: 'P3 Sedang',
    rank: 3,
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200'
  },
  P4_RUTIN: {
    label: 'P4 · Rutin / Fleksibel',
    shortLabel: 'P4 Rutin',
    rank: 4,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300'
  }
};

export const KALENDER_BULAN_NAMES = [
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

export const KALENDER_HARI_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const getPriorityScore = (urgensi: number, dampak: number): number => {
  const u = Math.min(5, Math.max(1, Math.round(urgensi || 1)));
  const d = Math.min(5, Math.max(1, Math.round(dampak || 1)));
  return u * d;
};

export const suggestPriorityFromScore = (score: number): KalenderPrioritasLevel => {
  if (score >= 20) return 'P1_UTAMA';
  if (score >= 12) return 'P2_TINGGI';
  if (score >= 6) return 'P3_SEDANG';
  return 'P4_RUTIN';
};

export const inferBidangFromText = (text: string): KalenderBidangId => {
  const t = (text || '').toLowerCase();
  if (
    t.includes('kepegawaian') ||
    t.includes('skp') ||
    t.includes('kgb') ||
    t.includes('cuti') ||
    t.includes('pensiun') ||
    t.includes('bkd') ||
    t.includes('presensi') ||
    t.includes('duk') ||
    t.includes('guru') ||
    t.includes('tendik')
  ) {
    return 'kepegawaian';
  }
  if (
    t.includes('kurikulum') ||
    t.includes('ujian') ||
    t.includes('asesmen') ||
    t.includes('rapor') ||
    t.includes('kbm') ||
    t.includes('pts') ||
    t.includes('pas') ||
    t.includes('akm') ||
    t.includes('anbk') ||
    t.includes('jadwal')
  ) {
    return 'kurikulum';
  }
  if (
    t.includes('kesiswaan') ||
    t.includes('siswa') ||
    t.includes('ppdb') ||
    t.includes('spmb') ||
    t.includes('mpls') ||
    t.includes('osis') ||
    t.includes('ekskul') ||
    t.includes('pip') ||
    t.includes('dapodik') ||
    t.includes('buku induk') ||
    t.includes('lomba')
  ) {
    return 'kesiswaan';
  }
  if (
    t.includes('humas') ||
    t.includes('tamu') ||
    t.includes('publik') ||
    t.includes('komite') ||
    t.includes('wali murid') ||
    t.includes('publikasi') ||
    t.includes('website') ||
    t.includes('persuratan') ||
    t.includes('sosialisasi')
  ) {
    return 'kehumasan';
  }
  if (
    t.includes('aset') ||
    t.includes('sarpras') ||
    t.includes('sarana') ||
    t.includes('prasarana') ||
    t.includes('bmd') ||
    t.includes('inventaris') ||
    t.includes('kib') ||
    t.includes('lab') ||
    t.includes('pemeliharaan') ||
    t.includes('rehab') ||
    t.includes('bosp') ||
    t.includes('bpopp')
  ) {
    return 'aset_sarpras';
  }
  return 'kehumasan';
};

export const pad2 = (n: number): string => String(n).padStart(2, '0');

export const formatIsoDateLocal = (year: number, monthIndex0: number, day: number): string =>
  `${year}-${pad2(monthIndex0 + 1)}-${pad2(day)}`;

export const formatTanggalIndoShort = (isoDate: string): string => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${KALENDER_BULAN_NAMES[m - 1] || ''} ${y}`;
};

export const getEffectiveDateRangeForYear = (
  item: KalenderKegiatanItem,
  targetYear: number
): { start: string; end: string } | null => {
  const s = item.tanggalMulai;
  const e = item.tanggalSelesai || s;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const startYear = Number(s.slice(0, 4));
  const endYear = /^\d{4}-\d{2}-\d{2}$/.test(e) ? Number(e.slice(0, 4)) : startYear;

  if (startYear === targetYear || endYear === targetYear || (startYear < targetYear && endYear > targetYear)) {
    return { start: s, end: e };
  }
  if (item.isRecurringAnnual) {
    const yearDelta = endYear - startYear;
    const mappedStart = `${targetYear}-${s.slice(5)}`;
    const mappedEnd = `${targetYear + yearDelta}-${e.slice(5)}`;
    return { start: mappedStart, end: mappedEnd };
  }
  return null;
};

export const expandDatesInRange = (startIso: string, endIso: string, limitYear?: number): string[] => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return [];
  const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(endIso) && endIso >= startIso ? endIso : startIso;
  const out: string[] = [];
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = safeEnd.split('-').map(Number);
  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  let guard = 0;
  while (cur <= end && guard < 366) {
    const iso = formatIsoDateLocal(cur.getFullYear(), cur.getMonth(), cur.getDate());
    if (!limitYear || cur.getFullYear() === limitYear) {
      out.push(iso);
    }
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return out;
};

export const hasTimeOverlap = (a: KalenderKegiatanItem, b: KalenderKegiatanItem): boolean => {
  if (!a.jamMulai || !a.jamSelesai || !b.jamMulai || !b.jamSelesai) return false;
  return a.jamMulai < b.jamSelesai && b.jamMulai < a.jamSelesai;
};

export const sortKegiatanByPriority = (
  items: KalenderKegiatanItem[],
  brainstormingNote?: KalenderBrainstormingNote
): KalenderKegiatanItem[] => {
  const rankMap = new Map<string, number>();
  if (brainstormingNote?.peringkatKegiatanIds?.length) {
    brainstormingNote.peringkatKegiatanIds.forEach((id, idx) => rankMap.set(id, idx));
  }
  return [...items].sort((a, b) => {
    const ra = rankMap.has(a.id) ? rankMap.get(a.id)! : 9999;
    const rb = rankMap.has(b.id) ? rankMap.get(b.id)! : 9999;
    if (ra !== rb) return ra - rb;
    const pa = KALENDER_PRIORITAS_META[a.prioritas]?.rank ?? 9;
    const pb = KALENDER_PRIORITAS_META[b.prioritas]?.rank ?? 9;
    if (pa !== pb) return pa - pb;
    const sa = getPriorityScore(a.urgensiSkor, a.dampakSkor);
    const sb = getPriorityScore(b.urgensiSkor, b.dampakSkor);
    if (sa !== sb) return sb - sa;
    return (a.jamMulai || '99:99').localeCompare(b.jamMulai || '99:99');
  });
};

export const buildItemsByDateForYear = (
  items: KalenderKegiatanItem[],
  year: number,
  activeBidangs?: Set<KalenderBidangId>
): Map<string, KalenderKegiatanItem[]> => {
  const map = new Map<string, KalenderKegiatanItem[]>();
  items.forEach(item => {
    if (activeBidangs && !activeBidangs.has(item.bidang)) return;
    const range = getEffectiveDateRangeForYear(item, year);
    if (!range) return;
    const days = expandDatesInRange(range.start, range.end, year);
    days.forEach(iso => {
      const prev = map.get(iso) || [];
      prev.push(item);
      map.set(iso, prev);
    });
  });
  return map;
};

export const isActiveForConflict = (item: KalenderKegiatanItem): boolean =>
  item.status !== 'Ditunda';

export const createInitialKalenderTerpaduBundle = (
  schoolName = 'SMA Negeri 9 Surabaya'
): KalenderTerpaduBundle => {
  const now = new Date();
  const yr = now.getFullYear();
  const ts = now.toISOString();

  const items: KalenderKegiatanItem[] = [
    // Januari — Ada bentrok sengaja untuk demo brainstorming prioritas
    {
      id: 'kal-01',
      judul: 'Rapat Kerja Awal Tahun & Validasi SKP / e-Kinerja GTK',
      bidang: 'kepegawaian',
      tanggalMulai: `${yr}-01-05`,
      tanggalSelesai: `${yr}-01-05`,
      jamMulai: '08:00',
      jamSelesai: '11:30',
      lokasi: 'Aula Utama',
      penanggungJawab: 'Koordinator TU & Urusan Kepegawaian',
      pesertaUnsur: 'Seluruh Guru & Tendik',
      deskripsi: 'Penetapan SKP awal tahun, target e-Presensi BKD, dan pembagian tugas tahunan.',
      status: 'Terjadwal',
      prioritas: 'P1_UTAMA',
      urgensiSkor: 5,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-02',
      judul: 'Rapat Koordinasi Kesiapan Semester Genap & Jadwal KBM',
      bidang: 'kurikulum',
      tanggalMulai: `${yr}-01-05`,
      tanggalSelesai: `${yr}-01-05`,
      jamMulai: '09:00',
      jamSelesai: '12:00',
      lokasi: 'Ruang Guru',
      penanggungJawab: 'Waka Kurikulum',
      pesertaUnsur: 'Tim Kurikulum & Ketua MGMP',
      deskripsi: 'Finalisasi jadwal mengajar, jurnal pembelajaran, dan kalender asesmen semester genap.',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 4,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-03',
      judul: 'Stock Opname Aset BMD & Cek Kesiapan Ruang Lab Komputer',
      bidang: 'aset_sarpras',
      tanggalMulai: `${yr}-01-12`,
      tanggalSelesai: `${yr}-01-13`,
      jamMulai: '08:00',
      jamSelesai: '14:00',
      lokasi: 'Lab Komputer & Gudang Sarpras',
      penanggungJawab: 'Pengurus Barang / Waka Sarpras',
      pesertaUnsur: 'Tim Sarpras & Laboran',
      deskripsi: 'Inventarisasi kondisi KIB B/C serta pengecekan PC untuk persiapan asesmen berbasis komputer.',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 4,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    // Maret — Bentrok Kurikulum vs Kesiswaan vs Humas
    {
      id: 'kal-04',
      judul: 'Pelaksanaan Penilaian / Asesmen Sumatif Tengah Semester (ASTS)',
      bidang: 'kurikulum',
      tanggalMulai: `${yr}-03-09`,
      tanggalSelesai: `${yr}-03-13`,
      jamMulai: '07:30',
      jamSelesai: '12:30',
      lokasi: 'Seluruh Ruang Ujian',
      penanggungJawab: 'Panitia Ujian & Waka Kurikulum',
      pesertaUnsur: 'Seluruh Siswa Kelas X–XII & Pengawas',
      deskripsi: 'Ujian tengah semester serentak dengan sistem presensi dan berita acara ujian.',
      status: 'Terjadwal',
      prioritas: 'P1_UTAMA',
      urgensiSkor: 5,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-05',
      judul: 'Rapat Koordinasi Komite Sekolah & Sosialisasi Program Unggulan',
      bidang: 'kehumasan',
      tanggalMulai: `${yr}-03-10`,
      tanggalSelesai: `${yr}-03-10`,
      jamMulai: '09:00',
      jamSelesai: '11:30',
      lokasi: 'Ruang Rapat Pimpinan',
      penanggungJawab: 'Waka Humas & Kepala Sekolah',
      pesertaUnsur: 'Pengurus Komite & Perwakilan Wali Murid',
      deskripsi: 'Pembahasan dukungan program sekolah, publikasi prestasi, dan kemitraan eksternal.',
      status: 'Terjadwal',
      prioritas: 'P3_SEDANG',
      urgensiSkor: 3,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-06',
      judul: 'Seleksi Internal OSN & Pembinaan Kontingen Lomba Siswa',
      bidang: 'kesiswaan',
      tanggalMulai: `${yr}-03-10`,
      tanggalSelesai: `${yr}-03-10`,
      jamMulai: '10:00',
      jamSelesai: '13:00',
      lokasi: 'Aula & Ruang Pembinaan',
      penanggungJawab: 'Waka Kesiswaan & Pembina OSN',
      pesertaUnsur: 'Siswa Berprestasi & Guru Pembimbing',
      deskripsi: 'Penjaringan dan pemantapan peserta lomba tingkat kota/provinsi.',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 4,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    // Juni — Kenaikan kelas / Kelulusan & Aset
    {
      id: 'kal-07',
      judul: 'Rapat Pleno Kenaikan Kelas & Penetapan Nilai Rapor Akhir Tahun',
      bidang: 'kurikulum',
      tanggalMulai: `${yr}-06-18`,
      tanggalSelesai: `${yr}-06-18`,
      jamMulai: '08:00',
      jamSelesai: '13:00',
      lokasi: 'Aula Utama',
      penanggungJawab: 'Kepala Sekolah & Waka Kurikulum',
      pesertaUnsur: 'Seluruh Dewan Guru & Wali Kelas',
      deskripsi: 'Penentuan keputusan kenaikan kelas X dan XI serta finalisasi e-Rapor.',
      status: 'Terjadwal',
      prioritas: 'P1_UTAMA',
      urgensiSkor: 5,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-08',
      judul: 'Pemeliharaan AC, Kelistrikan & Perbaikan Ruang Kelas Liburan',
      bidang: 'aset_sarpras',
      tanggalMulai: `${yr}-06-22`,
      tanggalSelesai: `${yr}-06-26`,
      jamMulai: '08:00',
      jamSelesai: '15:00',
      lokasi: 'Gedung Kelas & Ruang TU',
      penanggungJawab: 'Waka Sarpras & Teknisi',
      pesertaUnsur: 'Tim Sarpras & Vendor Pemeliharaan',
      deskripsi: 'Perawatan rutin sarana prasarana menjelang tahun ajaran baru.',
      status: 'Terjadwal',
      prioritas: 'P3_SEDANG',
      urgensiSkor: 3,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    // Juli — MPLS & Publikasi + Kepegawaian
    {
      id: 'kal-09',
      judul: 'Masa Pengenalan Lingkungan Sekolah (MPLS) Peserta Didik Baru',
      bidang: 'kesiswaan',
      tanggalMulai: `${yr}-07-13`,
      tanggalSelesai: `${yr}-07-15`,
      jamMulai: '07:00',
      jamSelesai: '13:00',
      lokasi: `Lapangan & Aula ${schoolName}`,
      penanggungJawab: 'Waka Kesiswaan & OSIS/MPK',
      pesertaUnsur: 'Siswa Baru Kelas X, Panitia Guru & OSIS',
      deskripsi: 'Pengenalan tata tertib, budaya sekolah, kurikulum, dan ekstrakurikuler.',
      status: 'Terjadwal',
      prioritas: 'P1_UTAMA',
      urgensiSkor: 5,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-10',
      judul: 'Liputan Dokumentasi MPLS, Siaran Pers & Pertemuan Orang Tua Baru',
      bidang: 'kehumasan',
      tanggalMulai: `${yr}-07-13`,
      tanggalSelesai: `${yr}-07-13`,
      jamMulai: '08:00',
      jamSelesai: '11:30',
      lokasi: 'Front Office & Media Center',
      penanggungJawab: 'Waka Humas & Tim Publikasi',
      pesertaUnsur: 'Tim Humas & Perwakilan Wali Murid X',
      deskripsi: 'Publikasi kegiatan awal tahun ajaran pada website resmi & media sosial sekolah.',
      status: 'Terjadwal',
      prioritas: 'P3_SEDANG',
      urgensiSkor: 3,
      dampakSkor: 3,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    // September — Usulan Pensiun, Satyalancana & KGB
    {
      id: 'kal-11',
      judul: 'Rekap Usulan Kenaikan Pangkat, KGB, Satyalancana & Pensiun (BUP)',
      bidang: 'kepegawaian',
      tanggalMulai: `${yr}-09-14`,
      tanggalSelesai: `${yr}-09-16`,
      jamMulai: '08:00',
      jamSelesai: '14:00',
      lokasi: 'Ruang Tata Usaha',
      penanggungJawab: 'Urusan Kepegawaian TU',
      pesertaUnsur: 'ASN Guru & Tendik Terjadwal',
      deskripsi: 'Verifikasi kelengkapan berkas usulan layanan kepegawaian semester II.',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 4,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    // Desember — Bentrok Akhir Tahun
    {
      id: 'kal-12',
      judul: 'Evaluasi Kinerja Tahunan GTK (SKP) & Usulan Formasi Tahun Berikutnya',
      bidang: 'kepegawaian',
      tanggalMulai: `${yr}-12-28`,
      tanggalSelesai: `${yr}-12-28`,
      jamMulai: '08:00',
      jamSelesai: '11:30',
      lokasi: 'Aula Utama',
      penanggungJawab: 'Kepala Sekolah & Koordinator TU',
      pesertaUnsur: 'Seluruh Guru & Tendik',
      deskripsi: 'Penilaian akhir tahun e-Kinerja dan evaluasi disiplin pegawai.',
      status: 'Terjadwal',
      prioritas: 'P1_UTAMA',
      urgensiSkor: 5,
      dampakSkor: 5,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: 'kal-13',
      judul: 'Tutup Buku Aset BMD, Rekonsiliasi KIB & Laporan Sarpras Tahunan',
      bidang: 'aset_sarpras',
      tanggalMulai: `${yr}-12-28`,
      tanggalSelesai: `${yr}-12-28`,
      jamMulai: '09:00',
      jamSelesai: '14:00',
      lokasi: 'Ruang Bendahara & Sarpras',
      penanggungJawab: 'Pengurus Barang & Bendahara BOSP',
      pesertaUnsur: 'Tim Aset & Pemeriksa Internal',
      deskripsi: 'Rekonsiliasi belanja modal, mutasi barang, dan laporan akhir tahun aset sekolah.',
      status: 'Terjadwal',
      prioritas: 'P2_TINGGI',
      urgensiSkor: 5,
      dampakSkor: 4,
      isRecurringAnnual: true,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  return {
    items,
    brainstormingLogs: {},
    updatedAt: ts
  };
};
