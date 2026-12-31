import * as XLSX from 'xlsx';
import {
  PkbGuruRecord,
  PkbJenisKegiatan,
  RapatDocumentRecord,
  RapatKategori,
  RapatStatusKehadiran
} from '../types';

const STORAGE_KEY_RAPAT = 'sip_tu_administrasi_rapat_v1';
const STORAGE_KEY_PKB = 'sip_tu_pkb_guru_v1';

const MEDIA_DB_NAME = 'sip_tu_rapat_pkb_media_db_v1';
const MEDIA_DB_VERSION = 1;
const MEDIA_STORE_NAME = 'media_blobs';

export interface RapatPkbBinaryRecord {
  mediaId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  savedAt: string;
}

export const RAPAT_KATEGORI_LIST: RapatKategori[] = [
  'Rapat Dinas',
  'Rapat Kurikulum',
  'Rapat Kesiswaan',
  'Rapat Kelulusan / Kenaikan Kelas',
  'Rapat Tata Usaha',
  'Rapat MGMP / Koordinasi',
  'Rapat Komite / Wali Murid',
  'Rapat Lainnya'
];

export const PKB_JENIS_KEGIATAN_LIST: PkbJenisKegiatan[] = [
  'Diklat Fungsional',
  'KKG / MGMP / MGBK / MKKS',
  'Workshop / Bimtek',
  'Seminar / Webinar / Lokakarya',
  'Kursus / Pelatihan Daring',
  'Studi Banding / Praktik Baik'
];

const openMediaDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    try {
      const req = window.indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'mediaId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const saveMediaBlob = async (
  mediaId: string,
  file: File
): Promise<{ sizeBytes: number; mimeType: string; fileName: string }> => {
  const buffer = await file.arrayBuffer();
  const mimeType = file.type || 'application/octet-stream';
  const fileName = file.name || `lampiran_${mediaId}`;

  const db = await openMediaDb();
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction([MEDIA_STORE_NAME], 'readwrite');
        const record: RapatPkbBinaryRecord = {
          mediaId,
          fileName,
          mimeType,
          sizeBytes: buffer.byteLength,
          buffer,
          savedAt: new Date().toISOString()
        };
        tx.objectStore(MEDIA_STORE_NAME).put(record);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  return {
    sizeBytes: buffer.byteLength,
    mimeType,
    fileName
  };
};

export const getMediaBlob = async (
  mediaId: string
): Promise<RapatPkbBinaryRecord | null> => {
  const db = await openMediaDb();
  if (!db) return null;

  return new Promise(resolve => {
    try {
      const tx = db.transaction([MEDIA_STORE_NAME], 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(mediaId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as RapatPkbBinaryRecord) || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
};

export const deleteMediaBlob = async (mediaId: string): Promise<void> => {
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction([MEDIA_STORE_NAME], 'readwrite');
      tx.objectStore(MEDIA_STORE_NAME).delete(mediaId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
};

export const formatMediaByteSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const triggerBlobDownload = (record: RapatPkbBinaryRecord): void => {
  const blob = new Blob([record.buffer], {
    type: record.mimeType || 'application/octet-stream'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.fileName || 'dokumen';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export const formatTanggalIndonesia = (iso?: string): string => {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const bulan = [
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
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) {
    return iso;
  }
  return `${day} ${bulan[monthIdx]} ${year}`;
};

export const formatHariTanggalIndonesia = (iso?: string): string => {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return `${hari[d.getDay()]}, ${formatTanggalIndonesia(iso)}`;
};

/**
 * Estimasi Angka Kredit (AK) Pengembangan Diri sesuai pedoman PKB Guru Permeneg PAN & RB No. 16/2009.
 * Nilai tetap dapat diedit manual oleh pengguna.
 */
export const estimateAngkaKreditByJp = (
  jenis: PkbJenisKegiatan,
  jumlahJp: number
): number => {
  const jp = Math.max(0, Number(jumlahJp) || 0);
  if (jenis === 'Diklat Fungsional' || jenis === 'Kursus / Pelatihan Daring') {
    if (jp > 960) return 15;
    if (jp >= 641) return 9;
    if (jp >= 481) return 6;
    if (jp >= 181) return 3;
    if (jp >= 81) return 2;
    if (jp >= 30) return 1;
    return Number((jp / 30).toFixed(2));
  }
  if (jenis === 'KKG / MGMP / MGBK / MKKS') {
    return jp >= 3 ? 0.15 : 0.1;
  }
  if (jenis === 'Workshop / Bimtek') {
    if (jp >= 81) return 2;
    if (jp >= 30) return 1;
    return 0.2;
  }
  if (jenis === 'Seminar / Webinar / Lokakarya') {
    return 0.1;
  }
  return jp >= 30 ? 1 : 0.15;
};

export const buildStarterRapatRecords = (): RapatDocumentRecord[] => [
  {
    id: 'rapat-starter-1',
    nomorSurat: '005/128/101.6.1.9/2026',
    sifatSurat: 'Penting',
    lampiranSurat: '-',
    perihal: 'Undangan Rapat Dinas Koordinasi Awal Semester & Persiapan PKB Guru',
    judulRapat: 'Rapat Dinas Koordinasi Awal Semester & Pengembangan Kompetensi Guru 2026',
    kategoriRapat: 'Rapat Dinas',
    tanggalSurat: '2026-01-05',
    hariTanggal: '2026-01-08',
    waktuMulai: '08.30',
    waktuSelesai: '11.00',
    tempat: 'Aula Graha SMAN 9 Surabaya',
    kepadaYth: 'Bapak/Ibu Guru dan Tenaga Kependidikan\nUPT SMA Negeri 9 Surabaya',
    pimpinanRapat: 'TRI KURNIAWATI, M.Pd.',
    pimpinanNip: '197203251997032003',
    notulis: 'DWI WAHYU BUDIONO, S.Sos.',
    notulisNip: '197905122009011005',
    agendaList: [
      'Pembukaan dan pengarahan kebijakan semester oleh Kepala Sekolah',
      'Evaluasi pelaksanaan pembelajaran, kehadiran, dan administrasi kelas',
      'Koordinasi jadwal supervisi akademik dan penyusunan SKP Tahun 2026',
      'Sosialisasi program PKB Guru (Pengembangan Diri, Modul, dan Sertifikat)',
      'Tanya jawab, penugasan tindak lanjut, dan penutup'
    ],
    pembahasan:
      'Rapat dibuka pada pukul 08.35 WIB oleh Kepala UPT SMA Negeri 9 Surabaya. Disampaikan penekanan pada kedisiplinan presensi, ketertiban pengarsipan perangkat ajar, serta kewajiban setiap guru mendokumentasikan kegiatan Pengembangan Keprofesian Berkelanjutan (PKB) lengkap dengan modul materi, sertifikat pencapaian, dan dokumentasi foto sebagai bukti dukung SKP Tahun 2026.',
    keputusan:
      '1. Setiap guru menyusun rencana pengembangan diri minimal 1 kegiatan/diklat pada semester berjalan.\n2. Bukti dukung kegiatan rapat dan PKB diarsipkan terpusat pada sistem administrasi sekolah.\n3. Jadwal supervisi akademik dan evaluasi presensi dilaksanakan secara berkala tiap bulan.',
    tindakLanjutList: [
      {
        id: 'tl-1',
        uraian: 'Menghimpun rencana PKB Guru & jadwal MGMP internal per rumpun mata pelajaran',
        pic: 'Wakasek Bidang Kurikulum',
        tenggat: '2026-01-20',
        status: 'Proses'
      },
      {
        id: 'tl-2',
        uraian: 'Mengarsipkan daftar hadir, notulen, dan dokumentasi foto rapat ke arsip digital sekolah',
        pic: 'Staf Tata Usaha / Notulis',
        tenggat: '2026-01-12',
        status: 'Selesai'
      }
    ],
    pesertaList: [
      {
        id: 'ps-1',
        sourceType: 'manual',
        nama: 'TRI KURNIAWATI, M.Pd.',
        nip: '197203251997032003',
        jabatan: 'Kepala Sekolah',
        unitKerja: 'UPT SMA Negeri 9 Surabaya',
        statusKehadiran: 'Hadir',
        keterangan: 'Pimpinan Rapat'
      },
      {
        id: 'ps-2',
        sourceType: 'manual',
        nama: 'DWI WAHYU BUDIONO, S.Sos.',
        nip: '197905122009011005',
        jabatan: 'Tenaga Administrasi Sekolah',
        unitKerja: 'UPT SMA Negeri 9 Surabaya',
        statusKehadiran: 'Hadir',
        keterangan: 'Notulis'
      },
      {
        id: 'ps-3',
        sourceType: 'manual',
        nama: 'ANIE SETIAWATI, S.Pd.',
        nip: '197807122022212011',
        jabatan: 'Guru Ahli Pertama',
        unitKerja: 'UPT SMA Negeri 9 Surabaya',
        statusKehadiran: 'Hadir',
        keterangan: ''
      }
    ],
    mediaList: [],
    status: 'Selesai',
    catatanUndangan:
      'Mengingat pentingnya acara tersebut, dimohon hadir tepat waktu 10 menit sebelum rapat dimulai.',
    tembusan: [
      'Arsip Tata Usaha UPT SMA Negeri 9 Surabaya'
    ],
    updatedAt: new Date().toISOString()
  }
];

export const buildStarterPkbRecords = (): PkbGuruRecord[] => [
  {
    id: 'pkb-starter-1',
    guruNama: 'ANIE SETIAWATI, S.Pd.',
    guruNip: '197807122022212011',
    guruPangkatGol: 'Penata Muda / IX',
    guruJabatan: 'Guru Ahli Pertama',
    mataPelajaran: 'Umum / Kurikulum Merdeka',
    tahun: 2026,
    jenisKegiatan: 'Diklat Fungsional',
    namaKegiatan: 'Pelatihan Implementasi Pembelajaran Berdiferensiasi & Asesmen Formatif',
    penyelenggara: 'BBGP Provinsi Jawa Timur',
    moda: 'Hybrid',
    tempat: 'BBGP Jatim / LMS Daring',
    tanggalMulai: '2026-01-12',
    tanggalSelesai: '2026-01-17',
    jumlahJp: 36,
    angkaKredit: 1,
    nomorSertifikat: '0412/B7.4/PP.01.03/2026',
    tanggalSertifikat: '2026-01-20',
    peran: 'Peserta',
    status: 'Selesai',
    ringkasanMateri:
      'Materi mencakup pemetaan kesiapan belajar murid, perancangan modul ajar berdiferensiasi (konten, proses, produk), serta penyusunan rubrik asesmen formatif dan refleksi pembelajaran.',
    dampakPembelajaran:
      'Meningkatkan keterlibatan aktif peserta didik di kelas serta mempermudah pemetaan capaian belajar berdasarkan kebutuhan individu murid.',
    tindakLanjut:
      'Diseminasi praktik baik kepada rekan guru satu rumpun melalui forum MGMP internal sekolah.',
    lampiranList: [
      {
        id: 'pkb-att-starter-1',
        tipe: 'modul',
        judul: 'Ringkasan Modul Pembelajaran Berdiferensiasi & Asesmen',
        nomorDokumen: 'MOD-01/BBGP/2026',
        tanggalDokumen: '2026-01-15',
        caption: 'Materi pokok pemetaan profil belajar murid dan rubrik formatif.',
        hasBinaryBlob: false,
        uploadedAt: new Date().toISOString()
      }
    ],
    updatedAt: new Date().toISOString()
  }
];

export const getStoredRapatRecords = (): RapatDocumentRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RAPAT);
    if (!raw) {
      const starter = buildStarterRapatRecords();
      localStorage.setItem(STORAGE_KEY_RAPAT, JSON.stringify(starter));
      return starter;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return buildStarterRapatRecords();
  }
};

export const saveStoredRapatRecords = (records: RapatDocumentRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY_RAPAT, JSON.stringify(records));
  } catch {
    // ignore storage quota errors gracefully
  }
};

export const getStoredPkbRecords = (): PkbGuruRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PKB);
    if (!raw) {
      const starter = buildStarterPkbRecords();
      localStorage.setItem(STORAGE_KEY_PKB, JSON.stringify(starter));
      return starter;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return buildStarterPkbRecords();
  }
};

export const saveStoredPkbRecords = (records: PkbGuruRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY_PKB, JSON.stringify(records));
  } catch {
    // ignore storage quota errors gracefully
  }
};

export const exportRapatListToExcel = (records: RapatDocumentRecord[]): void => {
  const summaryRows = records.map((r, idx) => {
    const hadir = r.pesertaList.filter(p => p.statusKehadiran === 'Hadir').length;
    const izin = r.pesertaList.filter(p => p.statusKehadiran === 'Izin').length;
    const sakit = r.pesertaList.filter(p => p.statusKehadiran === 'Sakit').length;
    const alpha = r.pesertaList.filter(p => p.statusKehadiran === 'Alpha').length;
    return {
      No: idx + 1,
      'Nomor Surat': r.nomorSurat,
      Kategori: r.kategoriRapat,
      'Judul Rapat': r.judulRapat,
      Tanggal: r.hariTanggal,
      Waktu: `${r.waktuMulai} - ${r.waktuSelesai}`,
      Tempat: r.tempat,
      Pimpinan: r.pimpinanRapat,
      Notulis: r.notulis,
      'Total Peserta': r.pesertaList.length,
      Hadir: hadir,
      Izin: izin,
      Sakit: sakit,
      Alpha: alpha,
      'Jumlah Foto': r.mediaList.filter(m => m.kategori === 'foto').length,
      Status: r.status
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Rapat');
  XLSX.writeFile(wb, `Rekap_Administrasi_Rapat_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const exportRapatAttendanceToExcel = (rapat: RapatDocumentRecord): void => {
  const rows = rapat.pesertaList.map((p, idx) => ({
    No: idx + 1,
    Nama: p.nama,
    NIP: p.nip || '-',
    Jabatan: p.jabatan || '-',
    'Unit Kerja': p.unitKerja || '-',
    Kehadiran: p.statusKehadiran as RapatStatusKehadiran,
    Keterangan: p.keterangan || '-'
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Hadir');
  const safeName = rapat.judulRapat.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  XLSX.writeFile(wb, `Daftar_Hadir_${safeName}_${rapat.hariTanggal || 'rapat'}.xlsx`);
};

export const exportPkbGuruToExcel = (records: PkbGuruRecord[]): void => {
  const rows = records.map((r, idx) => ({
    No: idx + 1,
    Tahun: r.tahun,
    'Nama Guru': r.guruNama,
    NIP: r.guruNip || '-',
    'Pangkat/Gol': r.guruPangkatGol || '-',
    Jabatan: r.guruJabatan || '-',
    'Mata Pelajaran': r.mataPelajaran || '-',
    'Jenis PKB': r.jenisKegiatan,
    'Nama Kegiatan': r.namaKegiatan,
    Penyelenggara: r.penyelenggara,
    Moda: r.moda,
    'Tanggal Mulai': r.tanggalMulai,
    'Tanggal Selesai': r.tanggalSelesai,
    'Jumlah JP': r.jumlahJp,
    'Angka Kredit': r.angkaKredit,
    Peran: r.peran,
    'Nomor Sertifikat': r.nomorSertifikat || '-',
    'Jumlah Modul': r.lampiranList.filter(l => l.tipe === 'modul').length,
    'Jumlah Sertifikat': r.lampiranList.filter(l => l.tipe === 'sertifikat').length,
    'Jumlah Foto': r.lampiranList.filter(l => l.tipe === 'foto').length,
    Status: r.status
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap PKB Guru');
  XLSX.writeFile(wb, `Rekap_PKB_Guru_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
