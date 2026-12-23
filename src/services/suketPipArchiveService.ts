import * as XLSX from 'xlsx';
import {
  SchoolProfile,
  Siswa,
  SuketPipRecord,
  SuketPipRowItem,
  SuratKeluar
} from '../types';
import {
  getStoredAuditLogs,
  getStoredSuratKeluar
} from './storageService';
import { readInternalVaultSnapshot } from './internalVaultStorage';
import { repositorySyncEngine } from './repositorySyncService';

const REVISION_VAULT_KEY = 'sip_tu_suket_pip_revision_vault_v1';
const MAX_REVISION_ENTRIES = 200;

export const DEFAULT_SUKET_PIP_WPS_URL =
  'https://ap.wps.com/cms/docs/d/cbPaemcya1fIDNwG?platform=pc&refer=copylink&sa=601.1359';

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export type SuketArchiveSortMode = 'nomor_asc' | 'nomor_desc' | 'terbaru' | 'terlama';

export interface SuketRevisionVaultEntry {
  revisionId: string;
  originalId: string;
  reason: 'revisi' | 'hapus';
  archivedAt: string;
  snapshot: SuketPipRecord;
}

export type RecoverySourceType =
  | 'audit_log_cloud'
  | 'audit_log_local'
  | 'surat_keluar'
  | 'internal_backup'
  | 'revision_vault';

export interface RecoveredSuketCandidate {
  candidateKey: string;
  source: RecoverySourceType;
  sourceLabel: string;
  rawDetail: string;
  timestampDisplay: string;
  timestampMs: number;
  studentName: string;
  mode: 'pip_bank' | 'siswa_aktif';
  nomorSuratDisplay: string;
  nomorUrut: string;
  alreadyInArchive: boolean;
  reconstructed: SuketPipRecord;
}

export interface RecoveryScanResult {
  candidates: RecoveredSuketCandidate[];
  checkedSources: {
    cloudLogs: { checked: boolean; count: number; error?: string };
    localLogs: { count: number };
    suratKeluar: { count: number };
    internalBackup: { checked: boolean; count: number };
    revisionVault: { count: number };
  };
}

export interface SequenceSummary {
  totalCount: number;
  numberedCount: number;
  unnumberedCount: number;
  lastNomorUrut: string;
  nextSuggestedNomorUrut: string;
  missingNumbers: string[];
  duplicateNomorKeys: string[];
}

export const formatTanggalDashIndo = (iso?: string): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return iso;
  return `${String(d).padStart(2, '0')}-${BULAN_INDO[m - 1]}-${y}`;
};

export const normalizeTextKey = (raw?: string): string =>
  (raw || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();

export const cleanNomorUrutRaw = (raw?: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  // Treat placeholder dots/dashes as blank/unnumbered
  if (/^[.\-_\s…]+$/.test(trimmed)) return '';
  return trimmed;
};

export const parseNomorUrutNumber = (raw?: string): number | null => {
  const cleaned = cleanNomorUrutRaw(raw);
  if (!cleaned) return null;
  const match = cleaned.match(/\d+/);
  if (!match) return null;
  const n = Number.parseInt(match[0], 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export const getSuketStudentName = (rec: SuketPipRecord): string => {
  if (rec.mode === 'siswa_aktif') {
    return (rec.siswaNama || '').trim();
  }
  const names = (rec.rows || [])
    .map(r => (r.namaSiswa || '').trim())
    .filter(Boolean);
  return names.join(', ');
};

export const formatFullNomorSurat = (
  rec: Pick<SuketPipRecord, 'nomorKodeDepan' | 'nomorUrut' | 'nomorKodeSatuan' | 'nomorTahun' | 'mode'>,
  showDots = true
): string => {
  const defaultPrefix = rec.mode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8';
  const kode = (rec.nomorKodeDepan || defaultPrefix).trim();
  const urutClean = cleanNomorUrutRaw(rec.nomorUrut);
  const urutText = urutClean || (showDots ? '...............' : '...');
  const satuan = (rec.nomorKodeSatuan || '101.8.1.9').trim();
  const tahun = (rec.nomorTahun || String(new Date().getFullYear())).trim();
  return `${kode} / ${urutText} / ${satuan} / ${tahun}`;
};

export const getNomorSequenceKey = (
  rec: Pick<SuketPipRecord, 'nomorKodeDepan' | 'nomorUrut' | 'nomorKodeSatuan' | 'nomorTahun' | 'mode'>
): string => {
  const urutClean = cleanNomorUrutRaw(rec.nomorUrut);
  if (!urutClean) return '';
  const defaultPrefix = rec.mode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8';
  const num = parseNomorUrutNumber(urutClean);
  const urutNorm = num !== null ? String(num) : urutClean.toLowerCase();
  return [
    (rec.nomorKodeDepan || defaultPrefix).trim().toLowerCase(),
    urutNorm,
    (rec.nomorKodeSatuan || '101.8.1.9').trim().toLowerCase(),
    (rec.nomorTahun || '').trim()
  ].join('|');
};

export const generateNewSuketId = (mode: 'pip_bank' | 'siswa_aktif'): string => {
  const rand = Math.random().toString(36).slice(2, 7);
  return `suket-${mode}-${Date.now()}-${rand}`;
};

export const parseNomorSuratString = (
  rawNomor: string
): {
  nomorKodeDepan: string;
  nomorUrut: string;
  nomorKodeSatuan: string;
  nomorTahun: string;
} => {
  const fallbackYear = String(new Date().getFullYear());
  const cleaned = rawNomor.replace(/\.+$/, '').trim();
  const parts = cleaned.split('/').map(p => p.trim());
  if (parts.length >= 4) {
    return {
      nomorKodeDepan: parts[0] || '400.3.8.8',
      nomorUrut: cleanNomorUrutRaw(parts[1]),
      nomorKodeSatuan: parts[2] || '101.8.1.9',
      nomorTahun: parts[3].match(/\d{4}/)?.[0] || fallbackYear
    };
  }
  if (parts.length === 3) {
    return {
      nomorKodeDepan: parts[0] || '400.3.8.8',
      nomorUrut: cleanNomorUrutRaw(parts[1]),
      nomorKodeSatuan: '101.8.1.9',
      nomorTahun: parts[2].match(/\d{4}/)?.[0] || fallbackYear
    };
  }
  return {
    nomorKodeDepan: '400.3.8.8',
    nomorUrut: '',
    nomorKodeSatuan: '101.8.1.9',
    nomorTahun: fallbackYear
  };
};

// ================= REVISION VAULT (APPEND-ONLY SAFETY NET) =================

export const getSuketRevisionVault = (): SuketRevisionVaultEntry[] => {
  try {
    const raw = localStorage.getItem(REVISION_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SuketRevisionVaultEntry[]) : [];
  } catch {
    return [];
  }
};

export const pushSuketRevisionVault = (
  snapshot: SuketPipRecord,
  reason: 'revisi' | 'hapus'
): void => {
  try {
    const prev = getSuketRevisionVault();
    const entry: SuketRevisionVaultEntry = {
      revisionId: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalId: snapshot.id,
      reason,
      archivedAt: new Date().toISOString(),
      snapshot: JSON.parse(JSON.stringify(snapshot)) as SuketPipRecord
    };
    const next = [entry, ...prev].slice(0, MAX_REVISION_ENTRIES);
    localStorage.setItem(REVISION_VAULT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
};

// ================= SEQUENCE ANALYSIS & SORTING =================

export const computeSequenceSummary = (
  archive: SuketPipRecord[],
  tahunFilter?: string
): SequenceSummary => {
  const scoped =
    tahunFilter && tahunFilter !== 'ALL'
      ? archive.filter(a => (a.nomorTahun || '').trim() === tahunFilter)
      : archive;

  const numSet = new Set<number>();
  const keyCounts = new Map<string, number>();
  let maxNum = -1;
  let maxWidth = 3;
  let lastNomorUrut = '';
  let unnumberedCount = 0;

  for (const item of scoped) {
    const rawUrut = cleanNomorUrutRaw(item.nomorUrut);
    const num = parseNomorUrutNumber(rawUrut);
    if (num !== null) {
      numSet.add(num);
      const digitsOnly = rawUrut.match(/^\d+$/)?.[0];
      if (digitsOnly && digitsOnly.length > maxWidth) {
        maxWidth = digitsOnly.length;
      }
      if (num > maxNum) {
        maxNum = num;
        lastNomorUrut = rawUrut;
      }
    } else {
      unnumberedCount += 1;
    }

    const seqKey = getNomorSequenceKey(item);
    if (seqKey) {
      keyCounts.set(seqKey, (keyCounts.get(seqKey) || 0) + 1);
    }
  }

  const missingNumbers: string[] = [];
  if (numSet.size >= 2) {
    const sortedNums = Array.from(numSet).sort((a, b) => a - b);
    const minN = sortedNums[0];
    const maxN = sortedNums[sortedNums.length - 1];
    // Only scan gaps reasonably sized to avoid runaway loops on typo numbers like 99999
    if (maxN - minN <= 500) {
      for (let n = minN; n < maxN; n++) {
        if (!numSet.has(n)) {
          missingNumbers.push(String(n).padStart(maxWidth, '0'));
        }
      }
    }
  }

  const duplicateNomorKeys = Array.from(keyCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([key]) => key);

  const nextNum = maxNum >= 0 ? maxNum + 1 : 1;
  const nextSuggestedNomorUrut = String(nextNum).padStart(maxWidth, '0');

  return {
    totalCount: scoped.length,
    numberedCount: scoped.length - unnumberedCount,
    unnumberedCount,
    lastNomorUrut,
    nextSuggestedNomorUrut,
    missingNumbers,
    duplicateNomorKeys
  };
};

export const sortSuketArchive = (
  items: SuketPipRecord[],
  sortMode: SuketArchiveSortMode
): SuketPipRecord[] => {
  const copy = [...items];
  const getTime = (r: SuketPipRecord) =>
    Date.parse(r.createdAt || r.updatedAt || '') || 0;
  const getNum = (r: SuketPipRecord) =>
    parseNomorUrutNumber(r.nomorUrut);

  copy.sort((a, b) => {
    if (sortMode === 'terbaru') return getTime(b) - getTime(a);
    if (sortMode === 'terlama') return getTime(a) - getTime(b);

    const na = getNum(a);
    const nb = getNum(b);
    if (na === null && nb === null) return getTime(b) - getTime(a);
    if (na === null) return 1;
    if (nb === null) return -1;
    if (na !== nb) {
      return sortMode === 'nomor_asc' ? na - nb : nb - na;
    }
    return getTime(b) - getTime(a);
  });
  return copy;
};

// ================= OVERWRITTEN ARCHIVE RECOVERY ENGINE =================

const buildFingerprint = (
  mode: 'pip_bank' | 'siswa_aktif',
  studentName: string,
  nomorUrut: string,
  nomorTahun: string,
  dateDay: string
): string => {
  const normName = normalizeTextKey(studentName);
  const normUrut = cleanNomorUrutRaw(nomorUrut).toLowerCase();
  const normYear = (nomorTahun || '').trim();
  if (normUrut) {
    return `num|${mode}|${normUrut}|${normYear}|${normName}`;
  }
  return `day|${mode}|${normName}|${dateDay}`;
};

const matchSiswaFromMaster = (
  siswaList: Siswa[],
  rawName: string,
  nisnHint?: string,
  nisHint?: string
): Siswa | undefined => {
  if (nisnHint && nisnHint.trim().length >= 6) {
    const cleanNisn = nisnHint.trim();
    const byNisn = siswaList.find(s => (s.nisn || '').trim() === cleanNisn);
    if (byNisn) return byNisn;
  }
  if (nisHint && nisHint.trim().length >= 3) {
    const cleanNis = nisHint.trim();
    const byNis = siswaList.find(s => (s.nis || '').trim() === cleanNis);
    if (byNis) return byNis;
  }
  const target = normalizeTextKey(rawName);
  if (!target || target === 'blanko' || target === 'blanko kosong' || target === 'peserta didik') {
    return undefined;
  }
  return (
    siswaList.find(s => normalizeTextKey(s.nama) === target) ||
    siswaList.find(s => {
      const k = normalizeTextKey(s.nama);
      return k.length >= 5 && (k.includes(target) || target.includes(k));
    })
  );
};

const createBaseRecordFromProfile = (
  profile: SchoolProfile,
  mode: 'pip_bank' | 'siswa_aktif',
  isoDate: string
): SuketPipRecord => {
  const safeIso = /^\d{4}-\d{2}-\d{2}/.test(isoDate) ? isoDate : new Date().toISOString();
  const day = safeIso.slice(0, 10);
  const year = day.slice(0, 4);
  const namaSekolah = profile.namaSekolah || 'SMA Negeri 9 Surabaya';
  const isSiswaAktif = mode === 'siswa_aktif';
  return {
    id: generateNewSuketId(mode),
    mode,
    nomorKodeDepan: isSiswaAktif ? '400.3.8' : '400.3.8.8',
    nomorUrut: '',
    nomorKodeSatuan: '101.8.1.9',
    nomorTahun: year,
    judulSurat: 'SURAT KETERANGAN',
    pejabatNama: (profile.kepalaSekolah || 'TRI KURNIAWATI, M.Pd.').toUpperCase(),
    pejabatNip: profile.nipKepalaSekolah || '197203251997032003',
    pejabatJabatan: `Kepala ${namaSekolah}`,
    pejabatInstansi: namaSekolah,
    pejabatPangkat: isSiswaAktif ? 'Pembina Utama Muda (IV/c)' : 'Pembina Utama Muda / IV.c',
    namaSekolahIsi: namaSekolah,
    tahunPelajaran: isSiswaAktif ? `${year} – ${Number(year) + 1}` : `${year} - ${Number(year) + 1}`,
    kelas: '',
    nisn: '',
    siswaNama: '',
    siswaNis: '',
    siswaTempatLahir: '',
    siswaTanggalLahir: '',
    siswaProgram: isSiswaAktif ? '( UMUM ) KUR. MERDEKA' : '',
    siswaAlamat: '',
    siswaNamaOrtu: '',
    siswaPekerjaanOrtu: '',
    keperluanKhusus: '',
    jenisLayanan: 'Pembuatan buku tabungan',
    namaBank: 'Bank BNI / Aktivasi Bank',
    keperluan: 'Pendidikan',
    keteranganSkPip: 'SK Pemberian PIP Lewat Usulan Sekolah',
    nomorSkPip: '',
    kalimatPenutup: 'Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.',
    kotaSurat: profile.kota || 'Surabaya',
    tanggalSurat: day,
    useCustomTanggalText: true,
    tanggalSuratText: formatTanggalDashIndo(day),
    npsn: profile.npsn || '20532263',
    rows: [
      {
        id: `row-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        provinsi: 'JATIM',
        kabKota: 'SURABAYA',
        namaSekolah: 'SMAN 9',
        namaSiswa: '',
        dana: '',
        pipId: '',
        noTabungan: '',
        pip: '-'
      }
    ],
    showDotsWhenEmpty: true,
    useDigitalTtd: false,
    wpsDocUrl: DEFAULT_SUKET_PIP_WPS_URL,
    createdAt: safeIso,
    updatedAt: safeIso,
    statusArsip: 'Dipulihkan'
  };
};

const enrichRecordWithSiswa = (rec: SuketPipRecord, siswa: Siswa | undefined): SuketPipRecord => {
  if (!siswa) return rec;
  let tempat = siswa.tempatLahir || '';
  let tgl = siswa.tanggalLahir ? formatTanggalDashIndo(siswa.tanggalLahir) || siswa.tanggalLahir : '';
  if ((!tempat || !tgl) && siswa.tempatTanggalLahir) {
    const parts = siswa.tempatTanggalLahir.split(',').map(p => p.trim());
    if (!tempat && parts[0]) tempat = parts[0];
    if (!tgl && parts[1]) tgl = parts.slice(1).join(', ');
  }
  if (rec.mode === 'siswa_aktif') {
    return {
      ...rec,
      siswaNama: rec.siswaNama || (siswa.nama || '').toUpperCase(),
      siswaNis: rec.siswaNis || siswa.nis || '',
      nisn: rec.nisn || siswa.nisn || '',
      siswaTempatLahir: rec.siswaTempatLahir || tempat.toUpperCase(),
      siswaTanggalLahir: rec.siswaTanggalLahir || tgl,
      kelas: rec.kelas || siswa.kelas || '',
      siswaProgram:
        rec.siswaProgram || (siswa.jurusan ? `( ${siswa.jurusan.toUpperCase()} ) KUR. MERDEKA` : ''),
      siswaAlamat: rec.siswaAlamat || (siswa.alamat || '').toUpperCase(),
      siswaNamaOrtu: rec.siswaNamaOrtu || (siswa.namaOrtu || '').toUpperCase()
    };
  }
  const nextRows: SuketPipRowItem[] = rec.rows.length
    ? rec.rows.map((r, idx) =>
        idx === 0 ? { ...r, namaSiswa: r.namaSiswa || (siswa.nama || '').toUpperCase() } : r
      )
    : [];
  return {
    ...rec,
    kelas: rec.kelas || siswa.kelas || '',
    nisn: rec.nisn || siswa.nisn || '',
    rows: nextRows
  };
};

const parseAuditLogTimestampToIso = (raw?: string): { iso: string; ms: number; display: string } => {
  const str = (raw || '').trim();
  if (!str) {
    const now = new Date();
    return { iso: now.toISOString(), ms: now.getTime(), display: now.toISOString().slice(0, 16).replace('T', ' ') };
  }
  // Format "YYYY-MM-DD HH:mm:ss" -> ISO
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)
    ? str.replace(' ', 'T')
    : str;
  const parsed = Date.parse(normalized);
  if (Number.isFinite(parsed)) {
    const d = new Date(parsed);
    return {
      iso: d.toISOString(),
      ms: parsed,
      display: str.length >= 16 ? str.slice(0, 16).replace('T', ' ') : d.toISOString().slice(0, 16).replace('T', ' ')
    };
  }
  const fallback = Date.now();
  return { iso: new Date(fallback).toISOString(), ms: fallback, display: str };
};

const parseSimpanSuketAuditDetail = (
  detail: string
): { mode: 'pip_bank' | 'siswa_aktif'; studentName: string; nomorRaw: string } | null => {
  if (!detail) return null;
  const mAktif = detail.match(/Menyimpan Suket Siswa Aktif \(([^)]*)\)\s*Nomor:\s*(.+?)\.?$/i);
  if (mAktif) {
    return {
      mode: 'siswa_aktif',
      studentName: (mAktif[1] || '').trim(),
      nomorRaw: (mAktif[2] || '').trim()
    };
  }
  const mPip = detail.match(/Menyimpan Suket Aktivasi Bank\/PIP \(([^)]*)\)\s*Nomor:\s*(.+?)\.?$/i);
  if (mPip) {
    return {
      mode: 'pip_bank',
      studentName: (mPip[1] || '').trim(),
      nomorRaw: (mPip[2] || '').trim()
    };
  }
  return null;
};

const parseSuratKeluarToSuket = (
  skl: SuratKeluar,
  profile: SchoolProfile,
  siswaList: Siswa[]
): { mode: 'pip_bank' | 'siswa_aktif'; studentName: string; record: SuketPipRecord } | null => {
  const isSuketPip =
    skl.id.startsWith('skl-pip-') ||
    /suket|surat keterangan.*pip|surat keterangan siswa aktif/i.test(
      `${skl.namaKlasifikasi || ''} ${skl.perihal || ''}`
    );
  if (!isSuketPip) return null;

  const isSiswaAktif =
    /siswa aktif/i.test(skl.namaKlasifikasi || '') ||
    /suket siswa aktif/i.test(skl.isiRingkas || '');
  const mode: 'pip_bank' | 'siswa_aktif' = isSiswaAktif ? 'siswa_aktif' : 'pip_bank';
  const iso = skl.createdAt || `${skl.tanggalSurat || new Date().toISOString().slice(0, 10)}T08:00:00.000Z`;
  const nomor = parseNomorSuratString(skl.nomorSurat || '');

  let studentName = '';
  let nis = '';
  let nisn = '';
  let kelas = '';
  let keperluanKhusus = '';
  let nomorSkPip = '';

  if (mode === 'siswa_aktif') {
    const mName = skl.isiRingkas?.match(/a\.n\.\s*([^(]+)/i) || skl.perihal?.match(/\(([^)]+)\)\s*$/);
    studentName = (mName?.[1] || '').trim();
    const mNisNisn = skl.isiRingkas?.match(/NIS\/NISN:\s*([^/,]+)\/([^,)]+)/i);
    if (mNisNisn) {
      nis = mNisNisn[1].trim() === '-' ? '' : mNisNisn[1].trim();
      nisn = mNisNisn[2].trim() === '-' ? '' : mNisNisn[2].trim();
    }
    const mKelas = skl.isiRingkas?.match(/Kelas\s+([^)]+)\)/i);
    if (mKelas) kelas = mKelas[1].trim() === '-' ? '' : mKelas[1].trim();
    const mKep = skl.isiRingkas?.match(/keperluan:\s*(.+)$/i);
    if (mKep && mKep[1].trim() !== '-') keperluanKhusus = mKep[1].trim();
    if (!keperluanKhusus && skl.tujuan) keperluanKhusus = skl.tujuan;
  } else {
    const mName = skl.tujuan?.match(/a\.n\.\s*([^)]+)/i) || skl.perihal?.match(/\(([^)]+)\)\s*$/);
    studentName = (mName?.[1] || '').trim();
    const mSk = skl.isiRingkas?.match(/No\.\s*SK:\s*([^|]+)/i);
    if (mSk && mSk[1].trim() !== '-') nomorSkPip = mSk[1].trim();
    const mKelas = skl.isiRingkas?.match(/Kelas:\s*([^|]+)/i);
    if (mKelas && mKelas[1].trim() !== '-') kelas = mKelas[1].trim();
    const mNisn = skl.isiRingkas?.match(/NISN:\s*([^|]+)/i);
    if (mNisn && mNisn[1].trim() !== '-') nisn = mNisn[1].trim();
  }

  let rec = createBaseRecordFromProfile(profile, mode, iso);
  rec.nomorKodeDepan = nomor.nomorKodeDepan || (mode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8');
  rec.nomorUrut = nomor.nomorUrut;
  rec.nomorUrutNumeric = parseNomorUrutNumber(nomor.nomorUrut) ?? undefined;
  rec.nomorKodeSatuan = nomor.nomorKodeSatuan;
  rec.nomorTahun = nomor.nomorTahun;
  rec.tanggalSurat = skl.tanggalSurat || iso.slice(0, 10);
  rec.tanggalSuratText = formatTanggalDashIndo(rec.tanggalSurat);
  rec.pejabatNama = skl.penandatangan || rec.pejabatNama;
  rec.pejabatNip = skl.nipPenandatangan || rec.pejabatNip;
  rec.kelas = kelas;
  rec.nisn = nisn;
  rec.recoveredFrom = 'surat_keluar';
  rec.recoveryNote = `Dipulihkan dari Buku Agenda Surat Keluar (${skl.nomorAgenda || skl.id})`;

  if (mode === 'siswa_aktif') {
    rec.siswaNama = studentName.toUpperCase();
    rec.siswaNis = nis;
    rec.keperluanKhusus = keperluanKhusus;
  } else {
    rec.nomorSkPip = nomorSkPip;
    if (studentName) {
      const names = studentName.split(',').map(n => n.trim()).filter(Boolean);
      rec.rows = names.map((nm, idx) => ({
        id: `row-skl-${Date.now()}-${idx}`,
        provinsi: 'JATIM',
        kabKota: 'SURABAYA',
        namaSekolah: 'SMAN 9',
        namaSiswa: nm.toUpperCase(),
        dana: '',
        pipId: '',
        noTabungan: '',
        pip: '-'
      }));
    }
  }

  const matchedSiswa = matchSiswaFromMaster(
    siswaList,
    studentName.split(',')[0] || '',
    nisn,
    nis
  );
  rec = enrichRecordWithSiswa(rec, matchedSiswa);

  return { mode, studentName: studentName || 'Peserta Didik', record: rec };
};

export const scanAndRecoverSuketPipArchives = async (
  currentArchive: SuketPipRecord[],
  profile: SchoolProfile,
  siswaList: Siswa[]
): Promise<RecoveryScanResult> => {
  const existingIds = new Set(currentArchive.map(a => a.id));
  const existingFingerprints = new Set<string>();
  const existingNomorKeys = new Set<string>();

  for (const item of currentArchive) {
    const mode = item.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
    const student = getSuketStudentName(item);
    const day = (item.tanggalSurat || item.createdAt || item.updatedAt || '').slice(0, 10);
    existingFingerprints.add(
      buildFingerprint(mode, student, item.nomorUrut, item.nomorTahun, day)
    );
    const nk = getNomorSequenceKey(item);
    if (nk) existingNomorKeys.add(nk);
  }

  const candidatesByKey = new Map<string, RecoveredSuketCandidate>();
  const registerCandidate = (cand: RecoveredSuketCandidate) => {
    // Prefer richer sources (revision_vault / internal_backup / surat_keluar) over log-only entries
    const priority: Record<RecoverySourceType, number> = {
      revision_vault: 5,
      internal_backup: 4,
      surat_keluar: 3,
      audit_log_cloud: 2,
      audit_log_local: 1
    };
    const prev = candidatesByKey.get(cand.candidateKey);
    if (!prev || priority[cand.source] > priority[prev.source]) {
      candidatesByKey.set(cand.candidateKey, cand);
    }
  };

  // 1. Revision Vault (local overwritten / deleted history)
  const revEntries = getSuketRevisionVault();
  for (const entry of revEntries) {
    const snap = entry.snapshot;
    if (!snap || !snap.id) continue;
    const mode: 'pip_bank' | 'siswa_aktif' = snap.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
    const student = getSuketStudentName(snap) || '(Blanko Kosong)';
    const ts = parseAuditLogTimestampToIso(snap.updatedAt || entry.archivedAt);
    const day = (snap.tanggalSurat || ts.iso).slice(0, 10);
    const fp = buildFingerprint(mode, student, snap.nomorUrut, snap.nomorTahun, day);
    const alreadyInArchive =
      existingFingerprints.has(fp) &&
      currentArchive.some(
        a =>
          a.id === snap.id &&
          a.updatedAt === snap.updatedAt
      );
    registerCandidate({
      candidateKey: `rev:${snap.id}:${snap.updatedAt}`,
      source: 'revision_vault',
      sourceLabel: entry.reason === 'hapus' ? 'Riwayat Hapus' : 'Riwayat Revisi',
      rawDetail: `${formatFullNomorSurat(snap, false)} · ${student}`,
      timestampDisplay: ts.display,
      timestampMs: ts.ms,
      studentName: student,
      mode,
      nomorSuratDisplay: formatFullNomorSurat(snap, false),
      nomorUrut: cleanNomorUrutRaw(snap.nomorUrut),
      alreadyInArchive,
      reconstructed: {
        ...snap,
        id: existingIds.has(snap.id) ? generateNewSuketId(mode) : snap.id,
        statusArsip: 'Dipulihkan',
        recoveredFrom: 'revision_vault',
        recoveryNote: `Dipulihkan dari ${entry.reason === 'hapus' ? 'riwayat hapus' : 'versi sebelum revisi'} (${ts.display})`
      }
    });
  }

  // 2. Internal IndexedDB Backup Snapshot
  let backupChecked = false;
  let backupCount = 0;
  try {
    const backupSnap = await readInternalVaultSnapshot('backup');
    backupChecked = true;
    const mod = backupSnap?.modules?.suket_pip_records as { items?: unknown } | undefined;
    const backupItems = Array.isArray(mod?.items) ? (mod.items as SuketPipRecord[]) : [];
    backupCount = backupItems.length;
    for (const item of backupItems) {
      if (!item || typeof item !== 'object') continue;
      const mode: 'pip_bank' | 'siswa_aktif' = item.mode === 'siswa_aktif' ? 'siswa_aktif' : 'pip_bank';
      const student = getSuketStudentName(item) || '(Blanko Kosong)';
      const ts = parseAuditLogTimestampToIso(item.updatedAt || backupSnap?.savedAt);
      const day = (item.tanggalSurat || ts.iso).slice(0, 10);
      const fp = buildFingerprint(mode, student, item.nomorUrut, item.nomorTahun, day);
      const alreadyInArchive = existingIds.has(item.id) || existingFingerprints.has(fp);
      registerCandidate({
        candidateKey: fp,
        source: 'internal_backup',
        sourceLabel: 'Backup Internal',
        rawDetail: `${formatFullNomorSurat(item, false)} · ${student}`,
        timestampDisplay: ts.display,
        timestampMs: ts.ms,
        studentName: student,
        mode,
        nomorSuratDisplay: formatFullNomorSurat(item, false),
        nomorUrut: cleanNomorUrutRaw(item.nomorUrut),
        alreadyInArchive,
        reconstructed: {
          ...item,
          id: existingIds.has(item.id) ? generateNewSuketId(mode) : item.id,
          statusArsip: 'Dipulihkan',
          recoveredFrom: 'internal_backup',
          recoveryNote: `Dipulihkan dari Backup Internal (${ts.display})`
        }
      });
    }
  } catch {
    backupChecked = false;
  }

  // 3. Surat Keluar Agenda
  const suratKeluarList = getStoredSuratKeluar();
  let sklMatchedCount = 0;
  for (const skl of suratKeluarList) {
    const parsed = parseSuratKeluarToSuket(skl, profile, siswaList);
    if (!parsed) continue;
    sklMatchedCount += 1;
    const ts = parseAuditLogTimestampToIso(skl.createdAt || skl.tanggalSurat);
    const day = (parsed.record.tanggalSurat || ts.iso).slice(0, 10);
    const fp = buildFingerprint(
      parsed.mode,
      parsed.studentName,
      parsed.record.nomorUrut,
      parsed.record.nomorTahun,
      day
    );
    const nk = getNomorSequenceKey(parsed.record);
    const alreadyInArchive =
      existingFingerprints.has(fp) || (Boolean(nk) && existingNomorKeys.has(nk));
    registerCandidate({
      candidateKey: fp,
      source: 'surat_keluar',
      sourceLabel: 'Surat Keluar',
      rawDetail: `${skl.nomorSurat || '-'} · ${skl.perihal || '-'}`,
      timestampDisplay: ts.display,
      timestampMs: ts.ms,
      studentName: parsed.studentName,
      mode: parsed.mode,
      nomorSuratDisplay: formatFullNomorSurat(parsed.record, false),
      nomorUrut: cleanNomorUrutRaw(parsed.record.nomorUrut),
      alreadyInArchive,
      reconstructed: parsed.record
    });
  }

  // 4. Local Audit Logs
  const localLogs = getStoredAuditLogs().filter(l => l.action === 'SIMPAN_SUKET_PIP');
  for (const log of localLogs) {
    const parsed = parseSimpanSuketAuditDetail(log.details);
    if (!parsed) continue;
    const ts = parseAuditLogTimestampToIso(log.timestamp);
    const nomor = parseNomorSuratString(parsed.nomorRaw);
    const day = ts.iso.slice(0, 10);
    const fp = buildFingerprint(
      parsed.mode,
      parsed.studentName,
      nomor.nomorUrut,
      nomor.nomorTahun,
      day
    );
    const base = createBaseRecordFromProfile(profile, parsed.mode, ts.iso);
    base.nomorKodeDepan = nomor.nomorKodeDepan || (parsed.mode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8');
    base.nomorUrut = nomor.nomorUrut;
    base.nomorUrutNumeric = parseNomorUrutNumber(nomor.nomorUrut) ?? undefined;
    base.nomorKodeSatuan = nomor.nomorKodeSatuan;
    base.nomorTahun = nomor.nomorTahun;
    base.recoveredFrom = 'audit_log_local';
    base.recoveryNote = `Dipulihkan dari Log Audit Lokal (${ts.display}) oleh ${log.userName || 'Operator'}`;
    if (parsed.mode === 'siswa_aktif') {
      base.siswaNama = parsed.studentName.toUpperCase() === 'BLANKO' ? '' : parsed.studentName.toUpperCase();
    } else {
      base.rows[0].namaSiswa =
        parsed.studentName.toUpperCase() === 'BLANKO' ? '' : parsed.studentName.toUpperCase();
    }
    const matchedSiswa = matchSiswaFromMaster(siswaList, parsed.studentName);
    const enriched = enrichRecordWithSiswa(base, matchedSiswa);
    const nk = getNomorSequenceKey(enriched);
    const alreadyInArchive =
      existingFingerprints.has(fp) || (Boolean(nk) && existingNomorKeys.has(nk));

    registerCandidate({
      candidateKey: fp,
      source: 'audit_log_local',
      sourceLabel: 'Log Lokal',
      rawDetail: log.details,
      timestampDisplay: ts.display,
      timestampMs: ts.ms,
      studentName: parsed.studentName || '(Blanko)',
      mode: parsed.mode,
      nomorSuratDisplay: formatFullNomorSurat(enriched, false),
      nomorUrut: nomor.nomorUrut,
      alreadyInArchive,
      reconstructed: enriched
    });
  }

  // 5. Cloud Firestore Activity Logs (survives local truncation & multi-device saves!)
  let cloudChecked = false;
  let cloudCount = 0;
  let cloudError: string | undefined;
  try {
    const cloudLogs = await repositorySyncEngine.fetchAllCloudActivityLogsByAction('SIMPAN_SUKET_PIP', 500);
    cloudChecked = true;
    cloudCount = cloudLogs.length;
    for (const log of cloudLogs) {
      const parsed = parseSimpanSuketAuditDetail(log.detail);
      if (!parsed) continue;
      const ts = parseAuditLogTimestampToIso(log.timestampIso);
      const nomor = parseNomorSuratString(parsed.nomorRaw);
      const day = ts.iso.slice(0, 10);
      const fp = buildFingerprint(
        parsed.mode,
        parsed.studentName,
        nomor.nomorUrut,
        nomor.nomorTahun,
        day
      );
      const base = createBaseRecordFromProfile(profile, parsed.mode, ts.iso);
      base.nomorKodeDepan = nomor.nomorKodeDepan || (parsed.mode === 'siswa_aktif' ? '400.3.8' : '400.3.8.8');
      base.nomorUrut = nomor.nomorUrut;
      base.nomorUrutNumeric = parseNomorUrutNumber(nomor.nomorUrut) ?? undefined;
      base.nomorKodeSatuan = nomor.nomorKodeSatuan;
      base.nomorTahun = nomor.nomorTahun;
      base.recoveredFrom = 'audit_log_cloud';
      base.recoveryNote = `Dipulihkan dari Log Audit Cloud (${ts.display}) oleh ${log.actor || 'Operator'}`;
      if (parsed.mode === 'siswa_aktif') {
        base.siswaNama = parsed.studentName.toUpperCase() === 'BLANKO' ? '' : parsed.studentName.toUpperCase();
      } else {
        base.rows[0].namaSiswa =
          parsed.studentName.toUpperCase() === 'BLANKO' ? '' : parsed.studentName.toUpperCase();
      }
      const matchedSiswa = matchSiswaFromMaster(siswaList, parsed.studentName);
      const enriched = enrichRecordWithSiswa(base, matchedSiswa);
      const nk = getNomorSequenceKey(enriched);
      const alreadyInArchive =
        existingFingerprints.has(fp) || (Boolean(nk) && existingNomorKeys.has(nk));

      registerCandidate({
        candidateKey: fp,
        source: 'audit_log_cloud',
        sourceLabel: 'Log Cloud',
        rawDetail: log.detail,
        timestampDisplay: ts.display,
        timestampMs: ts.ms,
        studentName: parsed.studentName || '(Blanko)',
        mode: parsed.mode,
        nomorSuratDisplay: formatFullNomorSurat(enriched, false),
        nomorUrut: nomor.nomorUrut,
        alreadyInArchive,
        reconstructed: enriched
      });
    }
  } catch (err: unknown) {
    cloudChecked = false;
    cloudError = err instanceof Error ? err.message : 'Gagal membaca log cloud (offline/belum login).';
  }

  const candidates = Array.from(candidatesByKey.values()).sort((a, b) => {
    if (a.alreadyInArchive !== b.alreadyInArchive) {
      return a.alreadyInArchive ? 1 : -1;
    }
    return b.timestampMs - a.timestampMs;
  });

  return {
    candidates,
    checkedSources: {
      cloudLogs: { checked: cloudChecked, count: cloudCount, error: cloudError },
      localLogs: { count: localLogs.length },
      suratKeluar: { count: sklMatchedCount },
      internalBackup: { checked: backupChecked, count: backupCount },
      revisionVault: { count: revEntries.length }
    }
  };
};

// ================= EXCEL ARCHIVE REGISTER EXPORT =================

export const exportSuketPipArchiveExcel = (archive: SuketPipRecord[]): void => {
  const ordered = sortSuketArchive(archive, 'nomor_asc');
  const rows = ordered.map((item, idx) => ({
    No: idx + 1,
    'No. Urut': cleanNomorUrutRaw(item.nomorUrut) || '-',
    'Nomor Surat Lengkap': formatFullNomorSurat(item, false),
    Jenis: item.mode === 'siswa_aktif' ? 'Siswa Aktif / Keperluan Khusus' : 'Aktivasi Bank / PIP',
    'Nama Siswa': getSuketStudentName(item) || '(Blanko Kosong)',
    NIS: item.siswaNis || '-',
    NISN: item.nisn || '-',
    Kelas: item.kelas || '-',
    'Tanggal Surat': item.tanggalSuratText || item.tanggalSurat || '-',
    'Keperluan / Bank':
      item.mode === 'siswa_aktif'
        ? item.keperluanKhusus || '-'
        : `${item.namaBank || '-'} (${item.jenisLayanan || '-'})`,
    'No. SK PIP': item.mode === 'siswa_aktif' ? '-' : item.nomorSkPip || '-',
    'Status Arsip': item.statusArsip || 'Aktif',
    'Catatan Pemulihan': item.recoveryNote || '-',
    'Waktu Rekam': (item.createdAt || item.updatedAt || '').slice(0, 19).replace('T', ' ')
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 28 },
    { wch: 26 },
    { wch: 30 },
    { wch: 10 },
    { wch: 14 },
    { wch: 10 },
    { wch: 18 },
    { wch: 34 },
    { wch: 26 },
    { wch: 14 },
    { wch: 34 },
    { wch: 20 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Arsip_Suket_PIP');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Buku_Register_Suket_PIP_${today}.xlsx`);
};
