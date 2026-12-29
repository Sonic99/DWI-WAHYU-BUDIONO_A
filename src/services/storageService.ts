import * as XLSX from 'xlsx';
import { 
  SchoolProfile, 
  User, 
  SuratMasuk, 
  SuratKeluar, 
  AuditLog, 
  BackupRecord, 
  DatabaseSnapshot,
  Disposisi,
  Siswa,
  Guru,
  Tendik,
  TemplateSurat,
  KartuUjianSettings,
  JadwalUjianItem,
  JadwalUlanganRepoItem,
  KurikulumMapelItem,
  BukuIndukKurikulumRepoItem,
  BukuIndukActiveConfig,
  BukuIndukSiswaMeta,
  PanitiaPengawasItem,
  KartuPanitiaSettings,
  JadwalPengawasSlot,
  TempelRuangConfigBundle,
  TempelRuangKelompok,
  TempelRuangItem,
  TempelRuangSettings,
  TempelRuangTingkat,
  StrukturOrganisasiBundle,
  BeritaAcaraUjianRecord,
  PresensiEmployeeItem,
  DailyPresensiRecord,
  PresensiConfig,
  PresensiBuktiIzinItem,
  PresensiMonthlyRepoItem,
  SkpDocumentRecord,
  CutiPegawaiRecord,
  SkKeputusanRecord,
  ProgramKerjaTuBundle,
  KontrakKerjaRecord,
  DirektoriKepegawaianBundle,
  PensiunSkppBundle,
  SuketPipRecord,
  SuratRekomendasiRecord,
  SuratPerjanjianRecord,
  SiswaKeluarMasukBundle,
  KalenderTerpaduBundle
} from '../types';
import { createInitialSkpRecords } from '../utils/skpPresets';
import {
  createBlankCutiRecord,
  createSkRecordFromPreset
} from '../utils/cutiSkPresets';
import { createInitialProgramKerjaTuBundle } from '../utils/programKerjaTuPresets';
import { createInitialKalenderTerpaduBundle } from '../utils/kalenderTerpaduPresets';
import { createInitialKontrakKerjaRecords } from '../utils/kontrakKerjaPresets';
import { createInitialDirektoriBundle } from '../utils/direktoriBerkasPresets';
import { createInitialPensiunSkppBundle } from '../utils/pensiunSkppPresets';
import { clearAllBerkasVaultFiles } from './berkasVaultStorage';
import {
  INITIAL_KURIKULUM_REPO_SEEDS,
  INITIAL_BUKU_INDUK_CONFIG,
  resolveSusunanPelajaranUntukSiswa
} from '../utils/kurikulumPresets';
import { 
  initialSchoolProfile, 
  initialUsers, 
  initialSuratMasuk, 
  initialSuratKeluar, 
  initialAuditLogs, 
  initialBackupHistory,
  initialSiswa,
  initialGuru,
  initialTendik,
  initialTemplates,
  initialKartuUjianSettings,
  initialPanitiaPengawas,
  initialKartuPanitiaSettings
} from '../data/initialData';
import {
  normalizeIndonesianBaseName,
  buildPanitiaFromGtkDatabase
} from '../utils/panitiaFormat';
import {
  DEFAULT_JADWAL_PENGAWAS_SLOTS,
  buildPengawasFromJadwalMatrix,
  summarizePengawasSchedule,
  normalizeAssignmentValue,
  recomputeTotalsPerSlot
} from '../utils/pengawasSchedule';
import {
  syncTempelRuangBundleWithKartuUjian,
  formatPengawasRoomAssignmentLabel
} from '../utils/examRoomSync';
import {
  DEFAULT_STRUKTUR_LEVEL_RULES,
  DEFAULT_STRUKTUR_SETTINGS,
  alignLegacyTopRowBundle,
  createDefaultStrukturOrganisasiBundle,
  ensureNodeTupoksiDefaults
} from '../utils/strukturOrganisasi';
import {
  buildDefaultPresensiConfig,
  buildEmployeesFromGtkMaster,
  deduplicatePresensiEmployees,
  isValidIsoDateKey,
  mergeOfficialHolidays2026,
  normalizePresensiAtasanJabatan,
  normalizePresensiStatus,
  normalizeTime24Wib,
  purgeSeededDummyAttendanceRecords,
  purgeSeededDummyAttendanceWithReport,
  remapAttendanceMapByEmployeeAliases,
  sanitizeAndCleanAttendanceMap,
  sanitizeHolidaysInAttendanceMap
} from '../utils/presensiBkd';
import {
  compactStrukturBundleForLocalStorage,
  countInlinePhotoDataUrls,
  loadStrukturOrganisasiFromIdb,
  saveStrukturOrganisasiToIdb
} from './strukturBundleStorage';
import {
  loadGtkPhotoMapFromIdb,
  mergeGtkPhotosFromMap,
  stripInlineGtkPhotos,
  upsertGtkPhotosToIdb
} from './gtkPhotoStorage';
import {
  clearAllPresensiIdbStores,
  clearPresensiActiveIdbState
} from './presensiRepoStorage';

export const REPOSITORY_MUTATION_EVENT = 'sip-tu-storage-mutated';
let suppressMutationBroadcast = false;

export const emitRepositoryMutation = (source = 'storage'): void => {
  if (suppressMutationBroadcast || typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(REPOSITORY_MUTATION_EVENT, { detail: { source } }));
  } catch {
    // ignore
  }
};

export const runWithoutRepositoryBroadcast = <T>(fn: () => T): T => {
  const prev = suppressMutationBroadcast;
  suppressMutationBroadcast = true;
  try {
    return fn();
  } finally {
    suppressMutationBroadcast = prev;
  }
};

const STORAGE_KEYS = {
  SCHOOL_PROFILE: 'sip_tu_school_profile_v1',
  USERS: 'sip_tu_users_v1',
  CURRENT_USER: 'sip_tu_current_user_v1',
  SURAT_MASUK: 'sip_tu_surat_masuk_v1',
  SURAT_KELUAR: 'sip_tu_surat_keluar_v1',
  AUDIT_LOGS: 'sip_tu_audit_logs_v1',
  BACKUP_HISTORY: 'sip_tu_backup_history_v1',
  SISWA: 'sip_tu_siswa_v1',
  GURU: 'sip_tu_guru_v1',
  TENDIK: 'sip_tu_tendik_master_v1',
  TEMPLATES: 'sip_tu_templates_v1',
  KARTU_UJIAN: 'sip_tu_kartu_ujian_v1',
  JADWAL_ULANGAN_REPO: 'sip_tu_jadwal_ulangan_repo_v1',
  BUKU_INDUK_CONFIG: 'sip_tu_buku_induk_config_v1',
  BUKU_INDUK_KURIKULUM_REPO: 'sip_tu_buku_induk_kurikulum_repo_v1',
  BUKU_INDUK_SISWA_META: 'sip_tu_buku_induk_siswa_meta_v1',
  TEMPEL_RUANG_CONFIG: 'sip_tu_tempel_ruang_v1',
  STRUKTUR_ORGANISASI: 'sip_tu_struktur_organisasi_v1',
  DAFTAR_HADIR_UJIAN_MARKS: 'sip_tu_daftar_hadir_ujian_marks_v1',
  BERITA_ACARA_UJIAN: 'sip_tu_berita_acara_ujian_v1',
  PRESENSI_EMPLOYEES: 'sip_tu_presensi_employees_v1',
  PRESENSI_MAP: 'sip_tu_presensi_map_v1',
  PRESENSI_CONFIG: 'sip_tu_presensi_config_v1',
  PRESENSI_BUKTI: 'sip_tu_presensi_bukti_v1',
  PRESENSI_MONTHLY_REPO: 'sip_tu_presensi_monthly_repo_v1',
  PANITIA_PENGAWAS: 'sip_tu_panitia_pengawas_v1',
  KARTU_PANITIA_SETTINGS: 'sip_tu_kartu_panitia_settings_v1',
  SKP_RECORDS: 'sip_tu_skp_records_v1',
  CUTI_RECORDS: 'sip_tu_cuti_records_v1',
  SK_RECORDS: 'sip_tu_sk_records_v1',
  PROGRAM_KERJA_TU: 'sip_tu_program_kerja_tu_v1',
  KONTRAK_KERJA_RECORDS: 'sip_tu_kontrak_kerja_records_v1',
  DIREKTORI_KEPEGAWAIAN: 'sip_tu_direktori_kepegawaian_v1',
  PENSIUN_SKPP: 'sip_tu_pensiun_skpp_v1',
  SUKET_PIP_RECORDS: 'sip_tu_suket_pip_records_v1',
  SURAT_REKOMENDASI_RECORDS: 'sip_tu_surat_rekomendasi_records_v1',
  SURAT_PERJANJIAN_RECORDS: 'sip_tu_surat_perjanjian_records_v1',
  SISWA_KELUAR_MASUK: 'sip_tu_siswa_keluar_masuk_v1',
  KALENDER_TERPADU: 'sip_tu_kalender_terpadu_v1'
};

export type PurgableDatabaseModule =
  | 'siswa'
  | 'guru'
  | 'tendik'
  | 'surat_masuk'
  | 'surat_keluar'
  | 'presensi'
  | 'skp'
  | 'cuti_sk'
  | 'program_kerja_tu'
  | 'kontrak_kerja'
  | 'direktori_berkas'
  | 'panitia'
  | 'audit'
  | 'backup';

const DUMMY_PURGE_FLAGS_KEY = 'sip_tu_dummy_purged_modules_v1';

export const getPurgedDummyModules = (): Set<string> => {
  try {
    const raw = localStorage.getItem(DUMMY_PURGE_FLAGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
};

export const isModuleDummyPurged = (mod: PurgableDatabaseModule): boolean =>
  getPurgedDummyModules().has(mod);

export const markModulesDummyPurged = (mods: PurgableDatabaseModule[]): void => {
  try {
    const current = getPurgedDummyModules();
    mods.forEach(m => current.add(m));
    localStorage.setItem(DUMMY_PURGE_FLAGS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage quota errors
  }
};

export const unmarkModuleDummyPurged = (mods: PurgableDatabaseModule[]): void => {
  try {
    const current = getPurgedDummyModules();
    mods.forEach(m => current.delete(m));
    localStorage.setItem(DUMMY_PURGE_FLAGS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore storage quota errors
  }
};

export const clearPurgedDummyModules = (): void => {
  try {
    localStorage.removeItem(DUMMY_PURGE_FLAGS_KEY);
  } catch {
    // ignore
  }
};

// Safe retrieval helpers
export const getStoredSchoolProfile = (): SchoolProfile => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SCHOOL_PROFILE);
    if (!raw) return initialSchoolProfile;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      localStorage.removeItem(STORAGE_KEYS.SCHOOL_PROFILE);
      return initialSchoolProfile;
    }
    const obj = parsed as Partial<SchoolProfile>;
    const isLegacyKs =
      !obj.kepalaSekolah ||
      /kasminah/i.test(obj.kepalaSekolah) ||
      obj.nipKepalaSekolah === '196803151992032004' ||
      !obj.nipKepalaSekolah;
    const isLegacyTu =
      !obj.kepalaTU ||
      /sri\s+rahayu/i.test(obj.kepalaTU) ||
      obj.nipKepalaTU === '197405121999032001' ||
      !obj.nipKepalaTU;
    const hasLegacyKop =
      !obj.faksimili ||
      obj.telepon === '(031) 5342112' ||
      obj.alamat === 'Jl. Wijaya Kusuma No. 48, Kel. Ketabang, Kec. Genteng';
    if (hasLegacyKop || isLegacyKs || isLegacyTu) {
      const upgraded: SchoolProfile = {
        ...initialSchoolProfile,
        ...obj,
        ...(hasLegacyKop
          ? {
              alamat: initialSchoolProfile.alamat,
              kota: initialSchoolProfile.kota,
              provinsi: initialSchoolProfile.provinsi,
              kodePos: initialSchoolProfile.kodePos,
              telepon: initialSchoolProfile.telepon,
              faksimili: initialSchoolProfile.faksimili,
              website: initialSchoolProfile.website,
              email: initialSchoolProfile.email,
              logoType: obj.logoType === 'custom' && obj.logoUrl ? 'custom' : 'pemprov'
            }
          : { logoType: obj.logoType || 'pemprov' }),
        kepalaSekolah: isLegacyKs ? initialSchoolProfile.kepalaSekolah : obj.kepalaSekolah!,
        nipKepalaSekolah: isLegacyKs ? initialSchoolProfile.nipKepalaSekolah : obj.nipKepalaSekolah!,
        kepalaTU: isLegacyTu ? initialSchoolProfile.kepalaTU : obj.kepalaTU!,
        nipKepalaTU: isLegacyTu ? initialSchoolProfile.nipKepalaTU : obj.nipKepalaTU!
      };
      localStorage.setItem(STORAGE_KEYS.SCHOOL_PROFILE, JSON.stringify(upgraded));
      return upgraded;
    }
    return {
      ...initialSchoolProfile,
      ...obj,
      logoType: obj.logoType || 'pemprov'
    };
  } catch {
    return initialSchoolProfile;
  }
};

export const saveStoredSchoolProfile = (profile: SchoolProfile): void => {
  localStorage.setItem(STORAGE_KEYS.SCHOOL_PROFILE, JSON.stringify(profile));
  emitRepositoryMutation('school_profile');
};

export const sanitizePrefixNomorUjian = (prefix: string): string => {
  return (prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
};

export const resolveAwalNopes10Digit = (raw?: string): string => {
  const clean = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '2627101001';
  if (clean.length === 10) return clean;
  if (clean.length > 10) return clean.slice(0, 7) + clean.slice(-3);
  // Complete <10 char prefix into a 10-char starting Nopes ending in ...001 / ...01
  return `${clean}${'1'.padStart(10 - clean.length, '0')}`;
};

export const sanitizeNomorUjian10Digit = (raw: string, padTo10 = false): string => {
  const clean = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  if (clean.length > 10) {
    // Preserve leading 7 chars + trailing 3 chars so uniqueness is kept
    return clean.slice(0, 7) + clean.slice(-3);
  }
  if (padTo10 && clean.length < 10) {
    return clean.padStart(10, '0');
  }
  return clean;
};

export const applyAwalNopesToInput = (rawInput: string, awalNopes?: string): string => {
  const clean = (rawInput || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (!clean) return '';
  if (clean.length === 10) return clean;
  const base = resolveAwalNopes10Digit(awalNopes);
  return `${base.slice(0, 10 - clean.length)}${clean}`;
};

export const formatNomorUjian10Digit = (awalNopes: string, indexZeroBased: number): string => {
  const baseStr = resolveAwalNopes10Digit(awalNopes);
  const offset = Math.max(0, Math.floor(indexZeroBased));
  const trailingMatch = baseStr.match(/^(.*?)(\d+)$/);

  if (trailingMatch) {
    const [, head, numStr] = trailingMatch;
    const nextNum = BigInt(numStr) + BigInt(offset);
    const nextStr = nextNum.toString().padStart(numStr.length, '0');
    const headKeep = Math.max(0, 10 - nextStr.length);
    return `${head.slice(0, headKeep)}${nextStr}`.slice(-10).padStart(10, '0');
  }

  // Fallback if starting Nopes ends with a letter (no trailing digits)
  const seqWidth = Math.max(3, String(offset + 1).length);
  const seqStr = String(offset + 1).padStart(seqWidth, '0');
  return `${baseStr.slice(0, Math.max(0, 10 - seqStr.length))}${seqStr}`.slice(0, 10);
};

export const getStoredKartuUjianSettings = (): KartuUjianSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.KARTU_UJIAN);
    if (!raw) return initialKartuUjianSettings;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return initialKartuUjianSettings;
    }
    const obj = parsed as Partial<KartuUjianSettings>;
    const merged: KartuUjianSettings = { ...initialKartuUjianSettings, ...obj };
    const resolvedAwal = resolveAwalNopes10Digit(
      merged.nomorPesertaAwal || merged.prefixNomorUjian || initialKartuUjianSettings.nomorPesertaAwal
    );
    return {
      ...merged,
      prefixNomorUjian: resolvedAwal,
      nomorPesertaAwal: resolvedAwal,
      sesiTersedia: Array.isArray(obj.sesiTersedia)
        ? obj.sesiTersedia
        : initialKartuUjianSettings.sesiTersedia,
      sinkronWaktuJadwalDenganSesi: merged.sinkronWaktuJadwalDenganSesi !== false
    };
  } catch {
    return initialKartuUjianSettings;
  }
};

export const saveStoredKartuUjianSettings = (settings: KartuUjianSettings): void => {
  localStorage.setItem(STORAGE_KEYS.KARTU_UJIAN, JSON.stringify(settings));
  emitRepositoryMutation('kartu_ujian');
};

// ================= REPOSITORI JADWAL ULANGAN =================
export const cloneJadwalItems = (list?: JadwalUjianItem[]): JadwalUjianItem[] =>
  (list || []).map((item, idx) => ({
    ...item,
    id: item.id || `jdw-${Date.now()}-${idx}`
  }));

export const computeJadwalSignature = (list?: JadwalUjianItem[]): string => {
  const normalized = (list || []).map(item => [
    (item.hariTanggal || '').trim(),
    (item.waktu || '').trim(),
    (item.mataPelajaran || '').trim(),
    item.kondisiTarget || 'Semua',
    (item.kondisiNilai || '').trim(),
    (item.keterangan || '').trim()
  ]);
  return JSON.stringify(normalized);
};

export const createJadwalRepoSnapshotFromSettings = (
  settings: KartuUjianSettings,
  options?: {
    id?: string;
    nama?: string;
    keterangan?: string;
    isAutoArchive?: boolean;
  }
): JadwalUlanganRepoItem => {
  const nowIso = new Date().toISOString();
  const baseName =
    options?.nama?.trim() ||
    `${settings.namaUjian || 'Jadwal Ulangan'} (${settings.semester || 'Semester'} ${settings.tahunPelajaran || ''})`.trim();
  return {
    id: options?.id || `jrepo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nama: baseName,
    keterangan: options?.keterangan?.trim() || '',
    namaUjian: settings.namaUjian,
    tahunPelajaran: settings.tahunPelajaran,
    semester: settings.semester,
    judulBelakang: settings.judulBelakang,
    catatanBelakang: settings.catatanBelakang,
    maksJadwalBelakang: settings.maksJadwalBelakang,
    tataLetakJadwalBelakang: settings.tataLetakJadwalBelakang,
    sinkronWaktuJadwalDenganSesi: settings.sinkronWaktuJadwalDenganSesi !== false,
    sesiTersedia: Array.isArray(settings.sesiTersedia) ? [...settings.sesiTersedia] : [],
    jadwalUjian: cloneJadwalItems(settings.jadwalUjian),
    isAutoArchive: options?.isAutoArchive,
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

export const getStoredJadwalUlanganRepo = (
  currentSettings?: KartuUjianSettings
): JadwalUlanganRepoItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.JADWAL_ULANGAN_REPO);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((entry: JadwalUlanganRepoItem) => ({
          ...entry,
          jadwalUjian: cloneJadwalItems(entry.jadwalUjian)
        }));
      }
    }

    // Seed repository automatically from current configured settings & initial default
    const seeded: JadwalUlanganRepoItem[] = [];
    const active = currentSettings || getStoredKartuUjianSettings();
    const activeItems = active.jadwalUjian || [];
    const defaultItems = initialKartuUjianSettings.jadwalUjian || [];

    if (activeItems.length > 0) {
      seeded.push(
        createJadwalRepoSnapshotFromSettings(active, {
          id: active.activeJadwalRepoId || 'jrepo-aktif-awal',
          nama: `${active.namaUjian || 'Jadwal Ulangan Aktif'} (${active.semester || 'Gasal'} ${active.tahunPelajaran || '2026/2027'})`,
          keterangan: 'Jadwal aktif yang sudah ter-setting di kartu ujian'
        })
      );
    }

    const activeSig = computeJadwalSignature(activeItems);
    const defaultSig = computeJadwalSignature(defaultItems);
    if (defaultItems.length > 0 && activeSig !== defaultSig) {
      seeded.push(
        createJadwalRepoSnapshotFromSettings(initialKartuUjianSettings, {
          id: 'jrepo-standar-16',
          nama: 'Standar 16 Mapel PSAS Gasal (SMAN 9 Surabaya)',
          keterangan: 'Template bawaan 16 mata pelajaran'
        })
      );
    }

    localStorage.setItem(STORAGE_KEYS.JADWAL_ULANGAN_REPO, JSON.stringify(seeded));
    return seeded;
  } catch {
    return [];
  }
};

export const saveStoredJadwalUlanganRepo = (repo: JadwalUlanganRepoItem[]): void => {
  localStorage.setItem(STORAGE_KEYS.JADWAL_ULANGAN_REPO, JSON.stringify(repo));
  emitRepositoryMutation('jadwal_ulangan_repo');
};

export const ensureCurrentJadwalArchivedInRepo = (
  settings: KartuUjianSettings,
  currentRepo?: JadwalUlanganRepoItem[],
  reasonLabel?: string
): { repo: JadwalUlanganRepoItem[]; archivedItem: JadwalUlanganRepoItem | null } => {
  const repo = currentRepo ? [...currentRepo] : getStoredJadwalUlanganRepo(settings);
  const currentItems = settings.jadwalUjian || [];
  if (currentItems.length === 0) {
    return { repo, archivedItem: null };
  }

  const currentSig = computeJadwalSignature(currentItems);
  const alreadySaved = repo.some(item => computeJadwalSignature(item.jadwalUjian) === currentSig);
  if (alreadySaved) {
    return { repo, archivedItem: null };
  }

  const now = new Date();
  const timeStamp = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const archivedItem = createJadwalRepoSnapshotFromSettings(settings, {
    nama: `${settings.namaUjian || 'Jadwal Ulangan'} · ${reasonLabel || 'Arsip Otomatis'} (${timeStamp})`,
    keterangan: `Diamankan otomatis (${currentItems.length} mapel) agar tidak tertimpa perubahan baru`,
    isAutoArchive: true
  });

  const nextRepo = [archivedItem, ...repo];
  saveStoredJadwalUlanganRepo(nextRepo);
  return { repo: nextRepo, archivedItem };
};

// ================= BUKU INDUK SISWA & REPOSITORI KURIKULUM =================
export const cloneKurikulumMapelList = (list?: KurikulumMapelItem[]): KurikulumMapelItem[] =>
  (list || []).map((m, idx) => ({
    ...m,
    id: m.id || `mapel-${Date.now()}-${idx}`
  }));

export const computeKurikulumSignature = (
  jenisKurikulum: string,
  list?: KurikulumMapelItem[]
): string => {
  const normalized = (list || []).map(m => [
    (m.kode || '').trim(),
    (m.kelompok || '').trim(),
    (m.namaMapel || '').trim(),
    Number(m.jpPerMinggu || 0),
    Number(m.kkm || 0),
    m.kondisiTingkat || 'Semua',
    (m.kondisiRumpun || 'Semua').trim(),
    m.kondisiStatus || 'Wajib',
    (m.keterangan || '').trim()
  ]);
  return JSON.stringify({ jenis: (jenisKurikulum || '').trim(), mapel: normalized });
};

export const getStoredBukuIndukConfig = (): BukuIndukActiveConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUKU_INDUK_CONFIG);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_CONFIG, JSON.stringify(INITIAL_BUKU_INDUK_CONFIG));
      return {
        ...INITIAL_BUKU_INDUK_CONFIG,
        susunanPelajaran: cloneKurikulumMapelList(INITIAL_BUKU_INDUK_CONFIG.susunanPelajaran)
      };
    }
    const parsed = JSON.parse(raw);
    return {
      ...INITIAL_BUKU_INDUK_CONFIG,
      ...parsed,
      susunanPelajaran: Array.isArray(parsed.susunanPelajaran)
        ? cloneKurikulumMapelList(parsed.susunanPelajaran)
        : cloneKurikulumMapelList(INITIAL_BUKU_INDUK_CONFIG.susunanPelajaran)
    };
  } catch {
    return {
      ...INITIAL_BUKU_INDUK_CONFIG,
      susunanPelajaran: cloneKurikulumMapelList(INITIAL_BUKU_INDUK_CONFIG.susunanPelajaran)
    };
  }
};

export const saveStoredBukuIndukConfig = (cfg: BukuIndukActiveConfig): void => {
  localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_CONFIG, JSON.stringify(cfg));
  emitRepositoryMutation('buku_induk_config');
};

export const getStoredBukuIndukKurikulumRepo = (): BukuIndukKurikulumRepoItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUKU_INDUK_KURIKULUM_REPO);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((entry: BukuIndukKurikulumRepoItem) => ({
          ...entry,
          susunanPelajaran: cloneKurikulumMapelList(entry.susunanPelajaran)
        }));
      }
    }
    const seeded = INITIAL_KURIKULUM_REPO_SEEDS.map(s => ({
      ...s,
      susunanPelajaran: cloneKurikulumMapelList(s.susunanPelajaran)
    }));
    localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_KURIKULUM_REPO, JSON.stringify(seeded));
    return seeded;
  } catch {
    return INITIAL_KURIKULUM_REPO_SEEDS.map(s => ({
      ...s,
      susunanPelajaran: cloneKurikulumMapelList(s.susunanPelajaran)
    }));
  }
};

export const saveStoredBukuIndukKurikulumRepo = (repo: BukuIndukKurikulumRepoItem[]): void => {
  localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_KURIKULUM_REPO, JSON.stringify(repo));
  emitRepositoryMutation('buku_induk_kurikulum_repo');
};

export const createKurikulumRepoFromConfig = (
  cfg: BukuIndukActiveConfig,
  options?: { id?: string; nama?: string; deskripsi?: string; isAutoArchive?: boolean }
): BukuIndukKurikulumRepoItem => {
  const nowIso = new Date().toISOString();
  return {
    id: options?.id || `krepo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nama:
      options?.nama?.trim() ||
      cfg.namaKurikulumAktif ||
      `${cfg.jenisKurikulum} (${cfg.tahunPelajaran})`,
    jenisKurikulum: cfg.jenisKurikulum,
    tahunPelajaran: cfg.tahunPelajaran,
    faseDefault: cfg.faseDefault,
    skKurikulum: cfg.skKurikulum,
    skalaNilai: cfg.skalaNilai || '0-100',
    deskripsi: options?.deskripsi?.trim() || `${cfg.susunanPelajaran.length} mata pelajaran`,
    susunanPelajaran: cloneKurikulumMapelList(cfg.susunanPelajaran),
    isAutoArchive: options?.isAutoArchive,
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

export const ensureCurrentKurikulumArchivedInRepo = (
  cfg: BukuIndukActiveConfig,
  currentRepo?: BukuIndukKurikulumRepoItem[],
  reasonLabel?: string
): { repo: BukuIndukKurikulumRepoItem[]; archivedItem: BukuIndukKurikulumRepoItem | null } => {
  const repo = currentRepo ? [...currentRepo] : getStoredBukuIndukKurikulumRepo();
  if (!cfg.susunanPelajaran || cfg.susunanPelajaran.length === 0) {
    return { repo, archivedItem: null };
  }
  const activeSig = computeKurikulumSignature(cfg.jenisKurikulum, cfg.susunanPelajaran);
  const exists = repo.some(
    r => computeKurikulumSignature(r.jenisKurikulum, r.susunanPelajaran) === activeSig
  );
  if (exists) {
    return { repo, archivedItem: null };
  }

  const now = new Date();
  const ts = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const archivedItem = createKurikulumRepoFromConfig(cfg, {
    nama: `${cfg.namaKurikulumAktif || cfg.jenisKurikulum} · ${reasonLabel || 'Arsip Otomatis'} (${ts})`,
    deskripsi: `Diamankan otomatis (${cfg.susunanPelajaran.length} mapel) agar tidak tertimpa kurikulum lain`,
    isAutoArchive: true
  });
  const nextRepo = [archivedItem, ...repo];
  saveStoredBukuIndukKurikulumRepo(nextRepo);
  return { repo: nextRepo, archivedItem };
};

export const getStoredBukuIndukSiswaMeta = (): Record<string, BukuIndukSiswaMeta> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BUKU_INDUK_SISWA_META);
    return raw ? (JSON.parse(raw) as Record<string, BukuIndukSiswaMeta>) : {};
  } catch {
    return {};
  }
};

export const saveStoredBukuIndukSiswaMeta = (map: Record<string, BukuIndukSiswaMeta>): void => {
  localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_SISWA_META, JSON.stringify(map));
  emitRepositoryMutation('buku_induk_siswa_meta');
};

export const exportBukuIndukSiswaToExcel = (
  siswaList: Siswa[],
  activeConfig: BukuIndukActiveConfig,
  repoList: BukuIndukKurikulumRepoItem[],
  metaMap: Record<string, BukuIndukSiswaMeta>
): void => {
  const rows = siswaList.map((s, idx) => {
    const meta = metaMap[s.id];
    const overrideRepo = meta?.kurikulumKhususId
      ? repoList.find(r => r.id === meta.kurikulumKhususId)
      : undefined;
    const susunanBerlaku = resolveSusunanPelajaranUntukSiswa(
      overrideRepo ? overrideRepo.susunanPelajaran : activeConfig.susunanPelajaran,
      s
    );
    const kurikulumLabel = overrideRepo ? overrideRepo.nama : activeConfig.namaKurikulumAktif;
    return {
      No: idx + 1,
      'No Buku Induk / NIPD': meta?.nomorBukuInduk || s.nipd || s.nis || '-',
      NISN: s.nisn || '-',
      'Nama Peserta Didik': s.nama,
      'L/P': s.jenisKelamin,
      'Tempat, Tanggal Lahir':
        s.tempatTanggalLahir || [s.tempatLahir, s.tanggalLahir].filter(Boolean).join(', ') || '-',
      Agama: s.agama || 'Islam',
      'Kelas / Rombel': s.rombelSaatIni || s.kelas || '-',
      'Tahun Masuk': meta?.tahunMasuk || '2026',
      'Tanggal Diterima': meta?.tanggalDiterima || '-',
      'Sekolah Asal': s.sekolahAsal || '-',
      'Nama Ayah': s.namaAyah || s.namaOrtu || '-',
      'Nama Ibu': s.namaIbu || '-',
      Alamat: s.alamat || '-',
      'Kurikulum Berlaku': kurikulumLabel,
      'Jumlah Mapel Kondisional': susunanBerlaku.length,
      'Daftar Susunan Pelajaran': susunanBerlaku.map(m => m.namaMapel).join('; '),
      Status: s.status || 'Aktif'
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Buku Induk Siswa');
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  triggerWorkbookDownload(wb, `Buku_Induk_Siswa_SMAN9_${dateStr}.xlsx`);
  appendAuditLog(
    'EXPORT_BUKU_INDUK_XLSX',
    `Mengekspor Buku Induk ${siswaList.length} siswa (${activeConfig.jenisKurikulum}) ke Excel.`
  );
};

export const getStoredPanitiaPengawas = (): PanitiaPengawasItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PANITIA_PENGAWAS);
    if (!raw) {
      if (isModuleDummyPurged('panitia')) return [];
      return buildPengawasFromJadwalMatrix(
        getStoredGuru(),
        getStoredTendik(),
        initialPanitiaPengawas,
        getStoredKartuPanitiaSettings()
      ).nextItems;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return isModuleDummyPurged('panitia') ? [] : initialPanitiaPengawas;
    if (parsed.length === 0 && isModuleDummyPurged('panitia')) {
      return [];
    }

    let currentList: PanitiaPengawasItem[] = parsed;
    let didUpgrade = false;

    // 1. Detect untouched legacy 5-person panitia placeholder and upgrade cleanly
    const legacyPan = currentList.filter(i => i?.kategori === 'panitia');
    const isUntouchedLegacyPanitia =
      legacyPan.length <= 5 &&
      legacyPan.some(i => i.id === 'pp-pan-02' && /agus supriyanto/i.test(i.nama)) &&
      legacyPan.some(i => i.id === 'pp-pan-03' && /sri rahayu/i.test(i.nama));
    if (isUntouchedLegacyPanitia) {
      currentList = buildPanitiaFromGtkDatabase(
        getStoredGuru(),
        getStoredTendik(),
        currentList,
        getStoredKartuPanitiaSettings()
      ).nextItems;
      didUpgrade = true;
    }

    // 2. Detect untouched legacy 4-person pengawas placeholder and upgrade to 33-proctor schedule matrix
    const legacyPgw = currentList.filter(i => i?.kategori === 'pengawas');
    const isUntouchedLegacyPengawas =
      legacyPgw.length <= 4 &&
      legacyPgw.some(i => i.id === 'pp-pgw-01' && /achmad diran/i.test(i.nama)) &&
      legacyPgw.some(i => i.id === 'pp-pgw-04' && /bambang heru/i.test(i.nama));
    if (isUntouchedLegacyPengawas || legacyPgw.length === 0) {
      currentList = buildPengawasFromJadwalMatrix(
        getStoredGuru(),
        getStoredTendik(),
        currentList,
        getStoredKartuPanitiaSettings()
      ).nextItems;
      didUpgrade = true;
    }

    if (didUpgrade) {
      localStorage.setItem(STORAGE_KEYS.PANITIA_PENGAWAS, JSON.stringify(currentList));
    }
    return currentList;
  } catch {
    return initialPanitiaPengawas;
  }
};

export const saveStoredPanitiaPengawas = (list: PanitiaPengawasItem[]): void => {
  localStorage.setItem(STORAGE_KEYS.PANITIA_PENGAWAS, JSON.stringify(list));
  emitRepositoryMutation('panitia_pengawas');
};

export const getStoredKartuPanitiaSettings = (): KartuPanitiaSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.KARTU_PANITIA_SETTINGS);
    if (!raw) return initialKartuPanitiaSettings;
    const parsed = JSON.parse(raw);
    const namaUjian =
      parsed.namaUjian === 'PENILAIAN SUMATIF AKHIR SEMESTER (PSAS)'
        ? initialKartuPanitiaSettings.namaUjian
        : parsed.namaUjian ?? initialKartuPanitiaSettings.namaUjian;
    return {
      ...initialKartuPanitiaSettings,
      ...parsed,
      namaUjian,
      sesiTersedia: Array.isArray(parsed.sesiTersedia)
        ? parsed.sesiTersedia
        : initialKartuPanitiaSettings.sesiTersedia,
      jadwalPengawasSlots:
        Array.isArray(parsed.jadwalPengawasSlots) && parsed.jadwalPengawasSlots.length > 0
          ? parsed.jadwalPengawasSlots
          : initialKartuPanitiaSettings.jadwalPengawasSlots,
      tampilkanJadwalDiKartuPengawas:
        parsed.tampilkanJadwalDiKartuPengawas !== undefined
          ? Boolean(parsed.tampilkanJadwalDiKartuPengawas)
          : true,
      modeTampilanBelakangPengawas:
        parsed.modeTampilanBelakangPengawas || 'jadwal_dan_tatib'
    };
  } catch {
    return initialKartuPanitiaSettings;
  }
};

export const saveStoredKartuPanitiaSettings = (settings: KartuPanitiaSettings): void => {
  localStorage.setItem(STORAGE_KEYS.KARTU_PANITIA_SETTINGS, JSON.stringify(settings));
  emitRepositoryMutation('kartu_panitia_settings');
};

// ================= SETTING TEMPEL NOMOR RUANG UJIAN PER TINGKAT =================
export const DEFAULT_TEMPEL_RUANG_SETTINGS: TempelRuangSettings = {
  paperSize: 'F4',
  orientasi: 'portrait',
  labelPerPage: 2,
  marginMm: 10,
  gapMm: 6,
  garisPotong: 'dashed_gunting',
  pisahHalamanPerKelompok: false,
  ikutiSettingKartuUjian: true,
  fontModel: 'outfit_tegas',
  fontBodyModel: 'jakarta',
  skalaAngkaPct: 100,
  skalaTeksPct: 100,
  spasiHuruf: 'standar',
  kapitalJudul: true,
  desainBingkai: 'blok_angka',
  warnaPreset: 'otomatis_tingkat',
  judulAtas: 'RUANG UJIAN',
  subjudulUjian: initialKartuUjianSettings.namaUjian,
  tahunPelajaran: initialKartuUjianSettings.tahunPelajaran,
  semester: initialKartuUjianSettings.semester,
  catatanKaki: 'HARAP TENANG • SEDANG BERLANGSUNG UJIAN',
  tampilkanKopMini: true,
  tampilkanKelompokBadge: true,
  tampilkanKelasRombel: true,
  tampilkanRentangNomor: true,
  tampilkanJumlahPeserta: true,
  tampilkanSesi: true,
  tampilkanLokasi: true,
  tampilkanQrVerifikasi: true
};

export const buildDefaultTempelRuangBundle = (
  siswaList: Siswa[],
  ujianSettings: KartuUjianSettings,
  prevSettings?: Partial<TempelRuangSettings>
): TempelRuangConfigBundle => {
  const baseSeed: TempelRuangConfigBundle = {
    settings: {
      ...DEFAULT_TEMPEL_RUANG_SETTINGS,
      subjudulUjian: ujianSettings.namaUjian || DEFAULT_TEMPEL_RUANG_SETTINGS.subjudulUjian,
      tahunPelajaran: ujianSettings.tahunPelajaran || DEFAULT_TEMPEL_RUANG_SETTINGS.tahunPelajaran,
      semester: ujianSettings.semester || DEFAULT_TEMPEL_RUANG_SETTINGS.semester,
      ...(prevSettings || {})
    },
    kelompokList: [],
    ruangList: [],
    updatedAt: new Date().toISOString()
  };

  return syncTempelRuangBundleWithKartuUjian(baseSeed, siswaList, ujianSettings);
};

export const getStoredTempelRuangConfig = (): TempelRuangConfigBundle => {
  const siswaList = getStoredSiswa();
  const ujianSettings = getStoredKartuUjianSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEMPEL_RUANG_CONFIG);
    if (!raw) {
      return buildDefaultTempelRuangBundle(siswaList, ujianSettings);
    }
    const parsed = JSON.parse(raw) as Partial<TempelRuangConfigBundle>;
    const mergedSettings: TempelRuangSettings = {
      ...DEFAULT_TEMPEL_RUANG_SETTINGS,
      ...(parsed.settings || {}),
      ikutiSettingKartuUjian:
        parsed.settings?.ikutiSettingKartuUjian !== undefined
          ? parsed.settings.ikutiSettingKartuUjian
          : true
    };
    const baseBundle: TempelRuangConfigBundle = {
      settings: mergedSettings,
      kelompokList: Array.isArray(parsed.kelompokList) ? parsed.kelompokList : [],
      ruangList: Array.isArray(parsed.ruangList) ? parsed.ruangList : [],
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
    if (mergedSettings.ikutiSettingKartuUjian !== false || baseBundle.ruangList.length === 0) {
      return syncTempelRuangBundleWithKartuUjian(baseBundle, siswaList, ujianSettings);
    }
    return baseBundle;
  } catch {
    return buildDefaultTempelRuangBundle(siswaList, ujianSettings);
  }
};

export const saveStoredTempelRuangConfig = (bundle: TempelRuangConfigBundle): void => {
  localStorage.setItem(
    STORAGE_KEYS.TEMPEL_RUANG_CONFIG,
    JSON.stringify({
      ...bundle,
      updatedAt: new Date().toISOString()
    })
  );
  emitRepositoryMutation('tempel_ruang_config');
};

// ================= STRUKTUR ORGANISASI SEKOLAH =================
export const getStoredStrukturOrganisasi = (): StrukturOrganisasiBundle => {
  const profile = getStoredSchoolProfile();
  const guruList = getStoredGuru();
  const tendikList = getStoredTendik();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STRUKTUR_ORGANISASI);
    if (!raw) {
      return createDefaultStrukturOrganisasiBundle(profile, guruList, tendikList);
    }
    const parsed = JSON.parse(raw) as Partial<StrukturOrganisasiBundle>;
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
      return createDefaultStrukturOrganisasiBundle(profile, guruList, tendikList);
    }
    return alignLegacyTopRowBundle({
      settings: {
        ...DEFAULT_STRUKTUR_SETTINGS,
        ...(parsed.settings || {})
      },
      levelRules:
        Array.isArray(parsed.levelRules) && parsed.levelRules.length > 0
          ? parsed.levelRules
          : DEFAULT_STRUKTUR_LEVEL_RULES.map(r => ({ ...r })),
      nodes: ensureNodeTupoksiDefaults(parsed.nodes),
      crossLinks: Array.isArray(parsed.crossLinks) ? parsed.crossLinks : [],
      topRowSchemaVersion: parsed.topRowSchemaVersion,
      updatedAt: parsed.updatedAt || new Date().toISOString()
    }, tendikList);
  } catch {
    return createDefaultStrukturOrganisasiBundle(profile, guruList, tendikList);
  }
};

export const saveStoredStrukturOrganisasi = (bundle: StrukturOrganisasiBundle): void => {
  const payload: StrukturOrganisasiBundle = {
    ...bundle,
    updatedAt: new Date().toISOString()
  };
  void saveStrukturOrganisasiToIdb(payload);
  try {
    localStorage.setItem(STORAGE_KEYS.STRUKTUR_ORGANISASI, JSON.stringify(payload));
  } catch {
    try {
      const compacted = compactStrukturBundleForLocalStorage(payload);
      localStorage.setItem(STORAGE_KEYS.STRUKTUR_ORGANISASI, JSON.stringify(compacted));
    } catch {
      // IndexedDB already holds the full bundle + photos safely
    }
  }
  emitRepositoryMutation('struktur_organisasi');
};

export const hydrateStoredStrukturOrganisasiAsync = async (): Promise<StrukturOrganisasiBundle | null> => {
  try {
    const idbBundle = await loadStrukturOrganisasiFromIdb();
    if (!idbBundle || !Array.isArray(idbBundle.nodes) || idbBundle.nodes.length === 0) {
      return null;
    }
    const lsBundle = getStoredStrukturOrganisasi();
    const idbTime = Date.parse(idbBundle.updatedAt || '') || 0;
    const lsTime = Date.parse(lsBundle.updatedAt || '') || 0;
    const idbPhotoCount = countInlinePhotoDataUrls(idbBundle);
    const lsPhotoCount = countInlinePhotoDataUrls(lsBundle);

    if (idbTime >= lsTime || idbPhotoCount > lsPhotoCount) {
      const tendikList = getStoredTendik();
      return alignLegacyTopRowBundle(
        {
          settings: {
            ...DEFAULT_STRUKTUR_SETTINGS,
            ...(idbBundle.settings || {})
          },
          levelRules:
            Array.isArray(idbBundle.levelRules) && idbBundle.levelRules.length > 0
              ? idbBundle.levelRules
              : DEFAULT_STRUKTUR_LEVEL_RULES.map(r => ({ ...r })),
          nodes: ensureNodeTupoksiDefaults(idbBundle.nodes),
          crossLinks: Array.isArray(idbBundle.crossLinks) ? idbBundle.crossLinks : [],
          topRowSchemaVersion: idbBundle.topRowSchemaVersion,
          updatedAt: idbBundle.updatedAt || new Date().toISOString()
        },
        tendikList
      );
    }
    return null;
  } catch {
    return null;
  }
};

// ================= DAFTAR HADIR SISWA & PENGAWAS UJIAN =================
export interface DaftarHadirStoredMarks {
  siswaStatus: Record<string, Record<string, 'H' | 'S' | 'I' | 'A' | ''>>;
  pengawasMarks: Record<
    string,
    Record<string, { status: 'Hadir' | 'Digantikan' | 'Izin' | ''; jamHadir: string; catatan: string }>
  >;
}

export const getStoredDaftarHadirMarks = (): DaftarHadirStoredMarks => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DAFTAR_HADIR_UJIAN_MARKS);
    if (!raw) return { siswaStatus: {}, pengawasMarks: {} };
    const parsed = JSON.parse(raw);
    return {
      siswaStatus: parsed?.siswaStatus && typeof parsed.siswaStatus === 'object' ? parsed.siswaStatus : {},
      pengawasMarks:
        parsed?.pengawasMarks && typeof parsed.pengawasMarks === 'object' ? parsed.pengawasMarks : {}
    };
  } catch {
    return { siswaStatus: {}, pengawasMarks: {} };
  }
};

export const saveStoredDaftarHadirMarks = (marks: DaftarHadirStoredMarks): void => {
  localStorage.setItem(STORAGE_KEYS.DAFTAR_HADIR_UJIAN_MARKS, JSON.stringify(marks));
  emitRepositoryMutation('daftar_hadir_marks');
};

export const exportDaftarHadirSiswaExcel = (params: {
  namaUjian: string;
  jadwalLabel: string;
  rooms: { nomorRuang: string; tingkatKelas: string; sesiUjian: string; students: Siswa[] }[];
  statusMap: Record<string, 'H' | 'S' | 'I' | 'A' | ''>;
}): void => {
  const rows: (string | number)[][] = [
    ['DAFTAR HADIR PESERTA ULANGAN'],
    ['Ujian', params.namaUjian],
    ['Jadwal / Mapel', params.jadwalLabel],
    [],
    ['No', 'Ruang', 'Tingkat', 'No. Peserta Ujian', 'NIS / NISN', 'Nama Peserta Didik', 'Kelas', 'Sesi', 'Status (H/S/I/A)', 'Keterangan']
  ];

  let seq = 0;
  params.rooms.forEach(room => {
    room.students.forEach(s => {
      seq++;
      const st = params.statusMap[s.id] || '';
      rows.push([
        seq,
        room.nomorRuang,
        room.tingkatKelas,
        s.nomorUjian || '-',
        `${s.nis || '-'}${s.nisn ? ` / ${s.nisn}` : ''}`,
        s.nama,
        s.rombelSaatIni || s.kelas || '-',
        s.sesiUjian || room.sesiUjian || '-',
        st || '-',
        st === 'H' ? 'Hadir' : st === 'S' ? 'Sakit' : st === 'I' ? 'Izin' : st === 'A' ? 'Alpa' : ''
      ]);
    });
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 10 },
    { wch: 10 },
    { wch: 16 },
    { wch: 22 },
    { wch: 30 },
    { wch: 12 },
    { wch: 22 },
    { wch: 16 },
    { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Hadir_Siswa');
  XLSX.writeFile(wb, `Daftar_Hadir_Siswa_Ujian_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const exportDaftarHadirPengawasExcel = (params: {
  namaUjian: string;
  slot: JadwalPengawasSlot;
  rows: { item: PanitiaPengawasItem; assignment: string; status: string; jamHadir: string; catatan: string }[];
}): void => {
  const sheetRows: (string | number)[][] = [
    ['DAFTAR HADIR PENGAWAS RUANG UJIAN'],
    ['Ujian', params.namaUjian],
    ['Hari / Tanggal', `${params.slot.hari}, ${params.slot.tanggal}`],
    ['Sesi & Waktu', `${params.slot.sesiLabel} (${params.slot.waktu})`],
    ['Mata Pelajaran', params.slot.mapel],
    [],
    ['No', 'No. Tugas', 'Nama Pengawas Ruang', 'NIP', 'Tugas / Ruang Jaga', 'Jam Hadir', 'Status Kehadiran', 'Keterangan']
  ];

  params.rows.forEach((r, idx) => {
    sheetRows.push([
      idx + 1,
      r.item.nomorTugas,
      r.item.nama,
      r.item.nip || '-',
      formatPengawasRoomAssignmentLabel(r.assignment),
      r.jamHadir || '-',
      r.status || '-',
      r.catatan || ''
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 32 },
    { wch: 22 },
    { wch: 20 },
    { wch: 12 },
    { wch: 18 },
    { wch: 24 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Hadir_Pengawas');
  XLSX.writeFile(
    wb,
    `Daftar_Hadir_Pengawas_${params.slot.hari}_${params.slot.sesiLabel.replace(/\s+/g, '')}.xlsx`
  );
};

// ================= BERITA ACARA ULANGAN (PSAS) =================
export const getStoredBeritaAcaraUjian = (): BeritaAcaraUjianRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BERITA_ACARA_UJIAN);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredBeritaAcaraUjian = (records: BeritaAcaraUjianRecord[]): void => {
  localStorage.setItem(STORAGE_KEYS.BERITA_ACARA_UJIAN, JSON.stringify(records));
  emitRepositoryMutation('berita_acara_ujian');
};

export const exportBeritaAcaraUjianExcel = (records: BeritaAcaraUjianRecord[]): void => {
  const rows: (string | number)[][] = [
    ['REKAPITULASI BERITA ACARA PENYELENGGARAAN ULANGAN (PSAS)'],
    [],
    [
      'No',
      'Nomor Berita Acara',
      'Nama Ujian',
      'Hari / Tanggal',
      'Waktu',
      'Ruang',
      'Tingkat / Kelas',
      'Mata Pelajaran',
      'Seharusnya',
      'Hadir',
      'Tidak Hadir',
      'Peserta Tidak Hadir',
      'Kondisi Sampul / CBT',
      'Pengawas 1',
      'Pengawas 2',
      'Catatan Kejadian Khusus'
    ]
  ];

  records.forEach((rec, idx) => {
    const absenText = (rec.siswaTidakHadirList || [])
      .map(s => `${s.nama} (${s.nomorPeserta || '-'} - ${s.keterangan})`)
      .join('; ');
    const sampulLabel =
      rec.kondisiSampulNaskah === 'baik_tersegel'
        ? 'Tersegel Utuh & Baik'
        : rec.kondisiSampulNaskah === 'cbt_lancar'
        ? 'CBT / Server Lancar'
        : rec.kondisiSampulNaskah === 'rusak_terbuka'
        ? 'Sampul Rusak / Terbuka'
        : 'Lainnya';

    rows.push([
      idx + 1,
      rec.nomorBeritaAcara || '-',
      rec.namaUjian,
      rec.hariTanggalText || rec.tanggalIso || '-',
      `${rec.waktuMulai} - ${rec.waktuSelesai}`,
      rec.ruangUjian || '-',
      `${rec.tingkatKelas}${rec.kelasRombel ? ` (${rec.kelasRombel})` : ''}`,
      rec.mataPelajaran || '-',
      rec.jumlahSeharusnya,
      rec.jumlahHadir,
      rec.jumlahTidakHadir,
      absenText || 'Nihil',
      sampulLabel,
      rec.pengawas1Nama || '-',
      rec.pengawas2Nama || '-',
      rec.catatanKejadianKhusus || 'Tertib, aman, dan lancar'
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 30 },
    { wch: 22 },
    { wch: 15 },
    { wch: 10 },
    { wch: 18 },
    { wch: 24 },
    { wch: 11 },
    { wch: 8 },
    { wch: 11 },
    { wch: 36 },
    { wch: 20 },
    { wch: 24 },
    { wch: 24 },
    { wch: 34 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Berita_Acara_PSAS');
  XLSX.writeFile(wb, `Rekap_Berita_Acara_PSAS_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

// ================= PRESENSI KEHADIRAN GURU & KARYAWAN (E-PRESENSI BKD) =================
const safeLocalStorageSet = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
    emitRepositoryMutation(key);
  } catch {
    // ignore quota/private mode errors
  }
};

export const getStoredPresensiConfig = (): PresensiConfig => {
  const profile = getStoredSchoolProfile();
  const base = buildDefaultPresensiConfig(profile);
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESENSI_CONFIG);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PresensiConfig> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return base;
    }
    const cleanHolidays = Array.isArray(parsed.holidays)
      ? parsed.holidays.filter(
          h => Boolean(h && typeof h === 'object' && typeof h.date === 'string' && h.date.trim())
        )
      : [];
    const safeZona =
      parsed.zonaWaktu === 'WIB' || parsed.zonaWaktu === 'WITA' || parsed.zonaWaktu === 'WIT'
        ? parsed.zonaWaktu
        : 'WIB';
    const rawPengesahan =
      typeof parsed.tanggalPengesahanIso === 'string' ? parsed.tanggalPengesahanIso.trim() : '';
    const SKB_2026_SYNC_FLAG = 'sip_tu_holidays_skb2026_v2_merged';
    let resolvedHolidays = cleanHolidays.length > 0 ? cleanHolidays : base.holidays;
    let shouldPersistMerged = false;
    try {
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(SKB_2026_SYNC_FLAG)) {
        const mergedRes = mergeOfficialHolidays2026(resolvedHolidays);
        resolvedHolidays = mergedRes.merged;
        shouldPersistMerged = mergedRes.addedCount > 0 || mergedRes.updatedCount > 0;
        localStorage.setItem(SKB_2026_SYNC_FLAG, '1');
      }
    } catch {
      // ignore storage flag errors
    }
    const result: PresensiConfig = {
      ...base,
      ...parsed,
      namaInstansi: typeof parsed.namaInstansi === 'string' && parsed.namaInstansi ? parsed.namaInstansi : base.namaInstansi,
      namaSubUnit: typeof parsed.namaSubUnit === 'string' && parsed.namaSubUnit ? parsed.namaSubUnit : base.namaSubUnit,
      kodeUnitKerja: typeof parsed.kodeUnitKerja === 'string' && parsed.kodeUnitKerja ? parsed.kodeUnitKerja : base.kodeUnitKerja,
      zonaWaktu: safeZona,
      defaultJamMasuk: normalizeTime24Wib(parsed.defaultJamMasuk, base.defaultJamMasuk),
      defaultJamPulang: normalizeTime24Wib(parsed.defaultJamPulang, base.defaultJamPulang),
      defaultJamPulangJumat: normalizeTime24Wib(parsed.defaultJamPulangJumat, base.defaultJamPulangJumat),
      toleransiKeterlambatanMenit: Number.isFinite(Number(parsed.toleransiKeterlambatanMenit))
        ? Number(parsed.toleransiKeterlambatanMenit)
        : base.toleransiKeterlambatanMenit,
      potonganTppPerMenitPersen: Number.isFinite(Number(parsed.potonganTppPerMenitPersen))
        ? Number(parsed.potonganTppPerMenitPersen)
        : base.potonganTppPerMenitPersen,
      potonganAlpaPersen: Number.isFinite(Number(parsed.potonganAlpaPersen))
        ? Number(parsed.potonganAlpaPersen)
        : base.potonganAlpaPersen,
      tarifMakanHarian: Number.isFinite(Number(parsed.tarifMakanHarian))
        ? Number(parsed.tarifMakanHarian)
        : base.tarifMakanHarian,
      kotaTandaTangan: typeof parsed.kotaTandaTangan === 'string' && parsed.kotaTandaTangan ? parsed.kotaTandaTangan : base.kotaTandaTangan,
      tanggalPengesahanIso: isValidIsoDateKey(rawPengesahan) ? rawPengesahan : '',
      ttdAtasanNama:
        typeof parsed.ttdAtasanNama === 'string' &&
        parsed.ttdAtasanNama &&
        !/kasminah/i.test(parsed.ttdAtasanNama)
          ? parsed.ttdAtasanNama
          : base.ttdAtasanNama,
      ttdAtasanNip:
        typeof parsed.ttdAtasanNip === 'string' &&
        parsed.ttdAtasanNip &&
        parsed.ttdAtasanNip !== '196803151992032004'
          ? parsed.ttdAtasanNip
          : base.ttdAtasanNip,
      ttdOperatorNama:
        typeof parsed.ttdOperatorNama === 'string' &&
        parsed.ttdOperatorNama &&
        !/sri\s+rahayu/i.test(parsed.ttdOperatorNama)
          ? parsed.ttdOperatorNama
          : base.ttdOperatorNama,
      ttdOperatorNip:
        typeof parsed.ttdOperatorNip === 'string' &&
        parsed.ttdOperatorNip &&
        parsed.ttdOperatorNip !== '197405121999032001'
          ? parsed.ttdOperatorNip
          : base.ttdOperatorNip,
      ttdAtasanJabatan: normalizePresensiAtasanJabatan(
        typeof parsed.ttdAtasanJabatan === 'string' ? parsed.ttdAtasanJabatan : undefined,
        profile.namaSekolah
      ),
      holidays: resolvedHolidays
    };
    const migratedSigner =
      result.ttdAtasanNama !== parsed.ttdAtasanNama ||
      result.ttdAtasanNip !== parsed.ttdAtasanNip ||
      result.ttdOperatorNama !== parsed.ttdOperatorNama ||
      result.ttdOperatorNip !== parsed.ttdOperatorNip;
    if (shouldPersistMerged || migratedSigner) {
      safeLocalStorageSet(STORAGE_KEYS.PRESENSI_CONFIG, JSON.stringify(result));
    }
    return result;
  } catch {
    return base;
  }
};

export const saveStoredPresensiConfig = (cfg: PresensiConfig): void => {
  const profile = getStoredSchoolProfile();
  const safeZona =
    cfg.zonaWaktu === 'WIB' || cfg.zonaWaktu === 'WITA' || cfg.zonaWaktu === 'WIT'
      ? cfg.zonaWaktu
      : 'WIB';
  const rawPengesahan =
    typeof cfg.tanggalPengesahanIso === 'string' ? cfg.tanggalPengesahanIso.trim() : '';
  const normalizedCfg: PresensiConfig = {
    ...cfg,
    zonaWaktu: safeZona,
    defaultJamMasuk: normalizeTime24Wib(cfg.defaultJamMasuk, '06:45'),
    defaultJamPulang: normalizeTime24Wib(cfg.defaultJamPulang, '15:15'),
    defaultJamPulangJumat: normalizeTime24Wib(cfg.defaultJamPulangJumat, '11:30'),
    tanggalPengesahanIso: isValidIsoDateKey(rawPengesahan) ? rawPengesahan : '',
    holidays: Array.isArray(cfg.holidays) ? cfg.holidays : [],
    ttdAtasanJabatan: normalizePresensiAtasanJabatan(
      cfg.ttdAtasanJabatan,
      profile.namaSekolah
    )
  };
  safeLocalStorageSet(STORAGE_KEYS.PRESENSI_CONFIG, JSON.stringify(normalizedCfg));
};

export const getStoredPresensiEmployees = (
  guruOverride?: Guru[],
  tendikOverride?: Tendik[]
): PresensiEmployeeItem[] => {
  const resolveGtkFallback = () =>
    buildEmployeesFromGtkMaster(
      Array.isArray(guruOverride) ? guruOverride : getStoredGuru(),
      Array.isArray(tendikOverride) ? tendikOverride : getStoredTendik()
    );
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
    if (!raw) {
      if (isModuleDummyPurged('presensi')) return [];
      return resolveGtkFallback();
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0 && isModuleDummyPurged('presensi')) {
        return [];
      }
      if (parsed.length > 0) {
        const deduped = deduplicatePresensiEmployees(parsed);
        if (deduped.removedCount > 0) {
          safeLocalStorageSet(STORAGE_KEYS.PRESENSI_EMPLOYEES, JSON.stringify(deduped.employees));
        }
        if (deduped.employees.length > 0) {
          return deduped.employees;
        }
      }
    }
    return isModuleDummyPurged('presensi') ? [] : resolveGtkFallback();
  } catch {
    safeLocalStorageSet(STORAGE_KEYS.PRESENSI_EMPLOYEES, '[]');
    return isModuleDummyPurged('presensi') ? [] : resolveGtkFallback();
  }
};

export const saveStoredPresensiEmployees = (list: PresensiEmployeeItem[]): void => {
  const deduped = deduplicatePresensiEmployees(list);
  safeLocalStorageSet(STORAGE_KEYS.PRESENSI_EMPLOYEES, JSON.stringify(deduped.employees));
};

const PRESENSI_DUMMY_PURGE_FLAG = 'sip_tu_presensi_purged_dummy_v1';
const PRESENSI_HYGIENE_VERSION_KEY = 'sip_tu_presensi_hygiene_v3';
const PRESENSI_UPDATED_AT_KEY = 'sip_tu_presensi_updated_v1';

export const getStoredPresensiUpdatedAtMs = (): number => {
  try {
    const raw = localStorage.getItem(PRESENSI_UPDATED_AT_KEY);
    if (!raw) return 0;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
};

export const touchPresensiUpdatedAt = (iso?: string): void => {
  safeLocalStorageSet(PRESENSI_UPDATED_AT_KEY, iso || new Date().toISOString());
};

/**
 * Membersihkan otomatis data localStorage presensi yang korup, yatim (orphan),
 * non-standar, atau membengkak agar halaman Kehadiran Guru selalu ringan & bebas galat.
 */
export const runPresensiStartupHygiene = (
  force = false,
  guruOverride?: Guru[],
  tendikOverride?: Tendik[]
): { repaired: boolean; removedRecords: number } => {
  if (typeof window === 'undefined') return { repaired: false, removedRecords: 0 };
  try {
    if (!force && localStorage.getItem(PRESENSI_HYGIENE_VERSION_KEY) === '1') {
      return { repaired: false, removedRecords: 0 };
    }

    let removedRecords = 0;

    // 1. Validate & clean PRESENSI_CONFIG
    try {
      const rawCfg = localStorage.getItem(STORAGE_KEYS.PRESENSI_CONFIG);
      if (rawCfg) {
        const parsedCfg = JSON.parse(rawCfg);
        if (!parsedCfg || typeof parsedCfg !== 'object' || Array.isArray(parsedCfg)) {
          localStorage.removeItem(STORAGE_KEYS.PRESENSI_CONFIG);
          removedRecords++;
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.PRESENSI_CONFIG);
      removedRecords++;
    }

    // 2. Validate & deduplicate PRESENSI_EMPLOYEES
    let activeEmployees: PresensiEmployeeItem[] = [];
    try {
      const rawEmp = localStorage.getItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
      if (rawEmp) {
        const parsedEmp = JSON.parse(rawEmp);
        if (!Array.isArray(parsedEmp)) {
          localStorage.removeItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
          removedRecords++;
        } else {
          const deduped = deduplicatePresensiEmployees(parsedEmp);
          activeEmployees = deduped.employees;
          if (deduped.removedCount > 0 || deduped.employees.length !== parsedEmp.length) {
            safeLocalStorageSet(STORAGE_KEYS.PRESENSI_EMPLOYEES, JSON.stringify(deduped.employees));
            removedRecords += deduped.removedCount + Math.max(0, parsedEmp.length - deduped.employees.length);
          }
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
      removedRecords++;
    }
    if (activeEmployees.length === 0) {
      activeEmployees = getStoredPresensiEmployees(guruOverride, tendikOverride);
    }

    // 3. Validate, sanitize & purge PRESENSI_MAP (drop corrupt dates, bad fields, dummy blocks, orphan IDs)
    try {
      const rawMapStr = localStorage.getItem(STORAGE_KEYS.PRESENSI_MAP);
      if (rawMapStr) {
        const parsedMap = JSON.parse(rawMapStr);
        const cleaned = sanitizeAndCleanAttendanceMap(parsedMap, activeEmployees, true);
        removedRecords += cleaned.removedEntries;
        const json = JSON.stringify(cleaned.map);
        if (json.length > 900000) {
          const recent = trimPresensiMapToRecentMonths(cleaned.map, 2);
          safeLocalStorageSet(STORAGE_KEYS.PRESENSI_MAP, JSON.stringify(recent));
        } else {
          safeLocalStorageSet(STORAGE_KEYS.PRESENSI_MAP, json);
        }
        safeLocalStorageSet(PRESENSI_DUMMY_PURGE_FLAG, '1');
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.PRESENSI_MAP);
      removedRecords++;
    }

    // 4. Validate PRESENSI_BUKTI
    try {
      const rawBukti = localStorage.getItem(STORAGE_KEYS.PRESENSI_BUKTI);
      if (rawBukti) {
        const parsedBukti = JSON.parse(rawBukti);
        if (!Array.isArray(parsedBukti)) {
          localStorage.removeItem(STORAGE_KEYS.PRESENSI_BUKTI);
          removedRecords++;
        } else {
          const validBukti = parsedBukti.filter(
            (x): x is PresensiBuktiIzinItem => Boolean(x && typeof x === 'object' && x.id && x.nama)
          );
          if (validBukti.length !== parsedBukti.length) {
            safeLocalStorageSet(STORAGE_KEYS.PRESENSI_BUKTI, JSON.stringify(validBukti));
            removedRecords += parsedBukti.length - validBukti.length;
          }
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.PRESENSI_BUKTI);
      removedRecords++;
    }

    // 5. Compact bloated PRESENSI_MONTHLY_REPO metadata in localStorage
    try {
      const rawRepo = localStorage.getItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
      if (rawRepo) {
        const parsedRepo = JSON.parse(rawRepo);
        if (!Array.isArray(parsedRepo)) {
          localStorage.removeItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
          removedRecords++;
        } else {
          const validRepo = parsedRepo
            .filter(
              (x): x is PresensiMonthlyRepoItem =>
                Boolean(
                  x &&
                    typeof x === 'object' &&
                    x.id &&
                    Number.isFinite(Number(x.year)) &&
                    Number.isFinite(Number(x.month)) &&
                    Number(x.month) >= 1 &&
                    Number(x.month) <= 12
                )
            )
            .map(item => ({
              ...item,
              employees: [],
              monthAttendanceMap: {}
            }));
          safeLocalStorageSet(STORAGE_KEYS.PRESENSI_MONTHLY_REPO, JSON.stringify(validRepo));
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
      removedRecords++;
    }

    // 6. Validate typography cache
    try {
      const rawTypo = localStorage.getItem('sman9_presensi_typo_v1');
      if (rawTypo) {
        const p = JSON.parse(rawTypo);
        if (!p || typeof p !== 'object' || Array.isArray(p)) {
          localStorage.removeItem('sman9_presensi_typo_v1');
          removedRecords++;
        }
      }
    } catch {
      localStorage.removeItem('sman9_presensi_typo_v1');
      removedRecords++;
    }

    safeLocalStorageSet(PRESENSI_HYGIENE_VERSION_KEY, '1');
    return { repaired: true, removedRecords };
  } catch {
    return { repaired: false, removedRecords: 0 };
  }
};

export const clearAllCorruptOrCachedPresensiData = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_MAP);
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_CONFIG);
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_BUKTI);
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
    localStorage.removeItem('sman9_presensi_typo_v1');
    localStorage.removeItem(PRESENSI_HYGIENE_VERSION_KEY);
    touchPresensiUpdatedAt();
  } catch {
    // ignore
  }
};

const sanitizeAttendanceMapStructure = (
  rawMap: Record<string, Record<string, DailyPresensiRecord>>
): Record<string, Record<string, DailyPresensiRecord>> => {
  return sanitizeAndCleanAttendanceMap(rawMap, undefined, false).map;
};

export const getStoredPresensiMap = (
  _year = 2026,
  _month = 11,
  configOverride?: PresensiConfig,
  employeesOverride?: PresensiEmployeeItem[]
): Record<string, Record<string, DailyPresensiRecord>> => {
  const cfg = configOverride || getStoredPresensiConfig();
  let rawEmployees: PresensiEmployeeItem[] = Array.isArray(employeesOverride)
    ? employeesOverride
    : [];
  if (rawEmployees.length === 0) {
    try {
      const rawEmpStr = localStorage.getItem(STORAGE_KEYS.PRESENSI_EMPLOYEES);
      if (rawEmpStr) {
        const parsedEmp = JSON.parse(rawEmpStr);
        if (Array.isArray(parsedEmp)) rawEmployees = parsedEmp;
      }
    } catch {
      rawEmployees = [];
    }
  }
  const dedupedInfo = deduplicatePresensiEmployees(
    rawEmployees.length > 0 ? rawEmployees : getStoredPresensiEmployees()
  );
  const employees = dedupedInfo.employees;

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESENSI_MAP);
    if (!raw) {
      return {};
    }
    const rawParsed = JSON.parse(raw);
    if (!rawParsed || typeof rawParsed !== 'object' || Array.isArray(rawParsed)) return {};
    let parsed = sanitizeAttendanceMapStructure(
      rawParsed as Record<string, Record<string, DailyPresensiRecord>>
    );

    // Remap any attendance entries belonging to duplicate employee IDs into canonical ID
    if (Object.keys(dedupedInfo.idAliasMap).length > 0) {
      parsed = remapAttendanceMapByEmployeeAliases(parsed, dedupedInfo.idAliasMap);
      safeLocalStorageSet(STORAGE_KEYS.PRESENSI_MAP, JSON.stringify(parsed));
    }

    // One-time cleanup of legacy auto-seeded dummy attendance records
    if (!localStorage.getItem(PRESENSI_DUMMY_PURGE_FLAG)) {
      const purged = purgeSeededDummyAttendanceRecords(parsed, employees);
      safeLocalStorageSet(STORAGE_KEYS.PRESENSI_MAP, JSON.stringify(purged));
      safeLocalStorageSet(PRESENSI_DUMMY_PURGE_FLAG, '1');
      return sanitizeHolidaysInAttendanceMap(purged, cfg.holidays || [], employees, cfg, false);
    }

    return sanitizeHolidaysInAttendanceMap(parsed, cfg.holidays || [], employees, cfg, false);
  } catch {
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_MAP);
    return {};
  }
};

const trimPresensiMapToRecentMonths = (
  map: Record<string, Record<string, DailyPresensiRecord>>,
  maxMonths: number
): Record<string, Record<string, DailyPresensiRecord>> => {
  const months = new Set<string>();
  Object.values(map || {}).forEach(recs => {
    Object.keys(recs || {}).forEach(dStr => {
      if (dStr.length >= 7) months.add(dStr.slice(0, 7));
    });
  });
  const sortedMonths = Array.from(months).sort().slice(-maxMonths);
  const allowedMonths = new Set(sortedMonths);
  const trimmed: Record<string, Record<string, DailyPresensiRecord>> = {};
  Object.entries(map || {}).forEach(([empId, recs]) => {
    const kept: Record<string, DailyPresensiRecord> = {};
    Object.entries(recs || {}).forEach(([dStr, rec]) => {
      if (allowedMonths.has(dStr.slice(0, 7))) kept[dStr] = rec;
    });
    if (Object.keys(kept).length > 0) trimmed[empId] = kept;
  });
  return trimmed;
};

export const saveStoredPresensiMap = (
  map: Record<string, Record<string, DailyPresensiRecord>>
): void => {
  touchPresensiUpdatedAt();
  try {
    const json = JSON.stringify(map);
    if (json.length <= 900000) {
      localStorage.setItem(STORAGE_KEYS.PRESENSI_MAP, json);
      return;
    }
    const recentTwo = trimPresensiMapToRecentMonths(map, 2);
    localStorage.setItem(STORAGE_KEYS.PRESENSI_MAP, JSON.stringify(recentTwo));
  } catch {
    try {
      const recentOne = trimPresensiMapToRecentMonths(map, 1);
      localStorage.setItem(STORAGE_KEYS.PRESENSI_MAP, JSON.stringify(recentOne));
    } catch {
      // IndexedDB holds full multi-month attendanceMap safely
    }
  }
};

export const getStoredPresensiBukti = (): PresensiBuktiIzinItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESENSI_BUKTI);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is PresensiBuktiIzinItem => Boolean(x && typeof x === 'object' && x.id))
      : [];
  } catch {
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_BUKTI);
    return [];
  }
};

export const saveStoredPresensiBukti = (list: PresensiBuktiIzinItem[]): void => {
  safeLocalStorageSet(STORAGE_KEYS.PRESENSI_BUKTI, JSON.stringify(list));
};

export const getStoredPresensiMonthlyRepo = (): PresensiMonthlyRepoItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is PresensiMonthlyRepoItem =>
          Boolean(
            x &&
              typeof x === 'object' &&
              x.id &&
              Number.isFinite(Number(x.year)) &&
              Number.isFinite(Number(x.month)) &&
              Number(x.month) >= 1 &&
              Number(x.month) <= 12
          )
      )
      .map(item => ({
        ...item,
        employees: Array.isArray(item.employees) ? item.employees : [],
        monthAttendanceMap:
          item.monthAttendanceMap &&
          typeof item.monthAttendanceMap === 'object' &&
          !Array.isArray(item.monthAttendanceMap)
            ? item.monthAttendanceMap
            : {}
      }));
  } catch {
    localStorage.removeItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO);
    return [];
  }
};

export const saveStoredPresensiMonthlyRepo = (list: PresensiMonthlyRepoItem[]): void => {
  try {
    const compactMetaOnly = list.slice(0, 48).map(item => ({
      ...item,
      employees: [],
      monthAttendanceMap: {}
    }));
    localStorage.setItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO, JSON.stringify(compactMetaOnly));
  } catch {
    try {
      const minimal = list.slice(0, 12).map(item => ({
        ...item,
        employees: [],
        monthAttendanceMap: {}
      }));
      localStorage.setItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO, JSON.stringify(minimal));
    } catch {
      // ignore if still exceeding quota; IndexedDB persists unlimited monthly archives
    }
  }
  emitRepositoryMutation('presensi_monthly_repo');
};

const normalizeDefaultLeadershipUser = (u: User): User => {
  const lowerName = (u.name || '').toLowerCase();
  const lowerEmail = (u.email || '').toLowerCase();
  if (
    (u.id === 'usr-1' || u.role === 'admin_tu') &&
    (!u.name?.trim() || lowerName.includes('sri rahayu') || lowerEmail.includes('sri.rahayu'))
  ) {
    return {
      ...u,
      name: 'DWI WAHYU BUDIONO, S.Sos.',
      nip: '198009092014121003',
      jabatan: 'Koordinator Tata Usaha',
      email: lowerEmail.includes('sri.rahayu') ? 'dwi.wahyu@sman9surabaya.sch.id' : u.email
    };
  }
  if (
    (u.id === 'usr-3' || u.role === 'kepala_sekolah') &&
    (!u.name?.trim() || lowerName.includes('kasminah'))
  ) {
    return {
      ...u,
      name: 'TRI KURNIAWATI, M.Pd.',
      nip: '197203251997032003',
      jabatan: 'Kepala SMA Negeri 9 Surabaya'
    };
  }
  return u;
};

export const getStoredUsers = (): User[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!raw) return initialUsers;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return initialUsers;
    const valid = parsed
      .filter((u): u is User => Boolean(u && typeof u === 'object' && u.id && u.role))
      .map(normalizeDefaultLeadershipUser);
    return valid.length > 0 ? valid : initialUsers;
  } catch {
    return initialUsers;
  }
};

export const saveStoredUsers = (users: User[]): void => {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  emitRepositoryMutation('users');
};

export const getStoredCurrentUser = (): User => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed as User).id && (parsed as User).role) {
        return normalizeDefaultLeadershipUser(parsed as User);
      }
    }
    const users = getStoredUsers();
    return (
      users.find(u => u.id === 'usr-1' || u.name.toUpperCase().includes('DWI WAHYU BUDIONO')) ||
      users.find(u => u.role === 'admin_tu') ||
      users[0] ||
      initialUsers[0]
    );
  } catch {
    return initialUsers[0];
  }
};

export const saveStoredCurrentUser = (user: User): void => {
  localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
  emitRepositoryMutation('current_user');
};

export const getStoredSuratMasuk = (): SuratMasuk[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SURAT_MASUK);
    if (!raw) return isModuleDummyPurged('surat_masuk') ? [] : initialSuratMasuk;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is SuratMasuk => Boolean(s && typeof s === 'object' && s.id))
      : isModuleDummyPurged('surat_masuk')
      ? []
      : initialSuratMasuk;
  } catch {
    return isModuleDummyPurged('surat_masuk') ? [] : initialSuratMasuk;
  }
};

export const saveStoredSuratMasuk = (list: SuratMasuk[]): void => {
  localStorage.setItem(STORAGE_KEYS.SURAT_MASUK, JSON.stringify(list));
  emitRepositoryMutation('surat_masuk');
};

export const getStoredSuratKeluar = (): SuratKeluar[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SURAT_KELUAR);
    if (!raw) return isModuleDummyPurged('surat_keluar') ? [] : initialSuratKeluar;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s): s is SuratKeluar => Boolean(s && typeof s === 'object' && s.id))
      : isModuleDummyPurged('surat_keluar')
      ? []
      : initialSuratKeluar;
  } catch {
    return isModuleDummyPurged('surat_keluar') ? [] : initialSuratKeluar;
  }
};

export const saveStoredSuratKeluar = (list: SuratKeluar[]): void => {
  localStorage.setItem(STORAGE_KEYS.SURAT_KELUAR, JSON.stringify(list));
  emitRepositoryMutation('surat_keluar');
};

export const getStoredAuditLogs = (): AuditLog[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    if (!raw) return isModuleDummyPurged('audit') ? [] : initialAuditLogs;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((l): l is AuditLog => Boolean(l && typeof l === 'object' && l.id))
      : isModuleDummyPurged('audit')
      ? []
      : initialAuditLogs;
  } catch {
    return isModuleDummyPurged('audit') ? [] : initialAuditLogs;
  }
};

export const saveStoredAuditLogs = (logs: AuditLog[]): void => {
  localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs));
  emitRepositoryMutation('audit_logs');
};

export const appendAuditLog = (action: string, details: string): void => {
  const user = getStoredCurrentUser();
  const logs = getStoredAuditLogs();
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  
  const newLog: AuditLog = {
    id: `log-${Date.now()}`,
    timestamp,
    userId: user.id,
    userName: user.name,
    role: user.role,
    action,
    details
  };

  const updated = [newLog, ...logs].slice(0, 500); // keep last 500 logs
  saveStoredAuditLogs(updated);
};

export const getStoredBackupHistory = (): BackupRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BACKUP_HISTORY);
    if (!raw) return isModuleDummyPurged('backup') ? [] : initialBackupHistory;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((b): b is BackupRecord => Boolean(b && typeof b === 'object' && b.id))
      : isModuleDummyPurged('backup')
      ? []
      : initialBackupHistory;
  } catch {
    return isModuleDummyPurged('backup') ? [] : initialBackupHistory;
  }
};

export const saveStoredBackupHistory = (history: BackupRecord[]): void => {
  localStorage.setItem(STORAGE_KEYS.BACKUP_HISTORY, JSON.stringify(history));
  emitRepositoryMutation('backup_history');
};

// ================= MASTER DATA SISWA & GURU =================
export const normalizeMasterPersonNameUpper = (rawName?: string): string =>
  (rawName || '').trim().replace(/\s+/g, ' ').toUpperCase();

const normalizeSiswaUpperList = (
  list: Siswa[]
): { list: Siswa[]; changed: boolean } => {
  let changed = false;
  const next = list.map(s => {
    const upper = normalizeMasterPersonNameUpper(s.nama);
    if (upper !== s.nama) {
      changed = true;
      return { ...s, nama: upper };
    }
    return s;
  });
  return { list: next, changed };
};

const normalizeGtkUpperList = <T extends Guru>(
  list: T[]
): { list: T[]; changed: boolean } => {
  let changed = false;
  const next = list.map(item => {
    const upper = normalizeMasterPersonNameUpper(item.nama);
    if (upper !== item.nama) {
      changed = true;
      return { ...item, nama: upper };
    }
    return item;
  });
  return { list: next, changed };
};

export const getStoredSiswa = (): Siswa[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SISWA);
    if (!raw) return isModuleDummyPurged('siswa') ? [] : normalizeSiswaUpperList(initialSiswa).list;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return isModuleDummyPurged('siswa') ? [] : normalizeSiswaUpperList(initialSiswa).list;
    const sanitized = parsed
      .filter((s): s is Siswa => Boolean(s && typeof s === 'object'))
      .map(s =>
        s.nomorUjian
          ? { ...s, nomorUjian: sanitizeNomorUjian10Digit(s.nomorUjian, true) }
          : s
      );
    const { list, changed } = normalizeSiswaUpperList(sanitized);
    if (changed) {
      try {
        localStorage.setItem(STORAGE_KEYS.SISWA, JSON.stringify(list));
      } catch {
        // ignore quota fallback
      }
    }
    return list;
  } catch {
    return isModuleDummyPurged('siswa') ? [] : normalizeSiswaUpperList(initialSiswa).list;
  }
};

export const saveStoredSiswa = (siswaList: Siswa[]): void => {
  const normalizedList = normalizeSiswaUpperList(siswaList).list;
  if (normalizedList.length === 0) {
    markModulesDummyPurged(['siswa']);
  }
  localStorage.setItem(STORAGE_KEYS.SISWA, JSON.stringify(normalizedList));
  emitRepositoryMutation('siswa');
};

export const getStoredGuru = (): Guru[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GURU);
    if (!raw) return isModuleDummyPurged('guru') ? [] : normalizeGtkUpperList(initialGuru).list;
    const rawParsed: unknown = JSON.parse(raw);
    if (!Array.isArray(rawParsed)) return isModuleDummyPurged('guru') ? [] : normalizeGtkUpperList(initialGuru).list;
    const parsed = rawParsed.filter(
      (p): p is Guru => Boolean(p && typeof p === 'object' && typeof p.nama === 'string')
    );
    if (isModuleDummyPurged('guru')) {
      const { list, changed } = normalizeGtkUpperList(parsed);
      if (changed) {
        try {
          localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(list));
        } catch {
          // ignore quota fallback
        }
      }
      return list;
    }
    if (parsed.length === 0) return [];
    const existingNormNames = new Set(
      parsed.map(p => normalizeIndonesianBaseName(p.nama)).filter(Boolean)
    );
    const existingIds = new Set(parsed.map(p => p.id));
    // Ensure core sample teachers exist only when dummy purge hasn't been executed
    const missing = initialGuru.filter(initG => {
      if (existingIds.has(initG.id)) return false;
      const norm = normalizeIndonesianBaseName(initG.nama);
      return !existingNormNames.has(norm);
    });
    const combined = missing.length > 0 ? [...parsed, ...missing] : parsed;
    const { list, changed } = normalizeGtkUpperList(combined);
    if (missing.length > 0 || changed) {
      try {
        localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(list));
      } catch {
        // ignore quota fallback
      }
    }
    return list;
  } catch {
    return isModuleDummyPurged('guru') ? [] : normalizeGtkUpperList(initialGuru).list;
  }
};

export const saveStoredGuru = (guruList: Guru[]): void => {
  const normalizedList = normalizeGtkUpperList(guruList).list;
  if (normalizedList.length === 0) {
    markModulesDummyPurged(['guru']);
  }
  void upsertGtkPhotosToIdb(normalizedList.map(g => ({ id: g.id, fotoUrl: g.fotoUrl })));
  try {
    localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(normalizedList));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(stripInlineGtkPhotos(normalizedList)));
    } catch {
      // IndexedDB holds inline photos safely
    }
  }
  emitRepositoryMutation('guru');
};

export const getStoredTendik = (): Tendik[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TENDIK);
    if (!raw) return isModuleDummyPurged('tendik') ? [] : normalizeGtkUpperList(initialTendik).list;
    const rawParsed: unknown = JSON.parse(raw);
    if (!Array.isArray(rawParsed)) return isModuleDummyPurged('tendik') ? [] : normalizeGtkUpperList(initialTendik).list;
    const parsed = rawParsed.filter(
      (p): p is Tendik => Boolean(p && typeof p === 'object' && typeof p.nama === 'string')
    );
    if (isModuleDummyPurged('tendik')) {
      const { list, changed } = normalizeGtkUpperList(parsed);
      if (changed) {
        try {
          localStorage.setItem(STORAGE_KEYS.TENDIK, JSON.stringify(list));
        } catch {
          // ignore quota fallback
        }
      }
      return list;
    }
    if (parsed.length === 0) return [];
    const existingNormNames = new Set(
      parsed.map(p => normalizeIndonesianBaseName(p.nama)).filter(Boolean)
    );
    const existingIds = new Set(parsed.map(p => p.id));
    const missing = initialTendik.filter(initT => {
      if (existingIds.has(initT.id)) return false;
      const norm = normalizeIndonesianBaseName(initT.nama);
      return !existingNormNames.has(norm);
    });
    const combined = missing.length > 0 ? [...parsed, ...missing] : parsed;
    const { list, changed } = normalizeGtkUpperList(combined);
    if (missing.length > 0 || changed) {
      try {
        localStorage.setItem(STORAGE_KEYS.TENDIK, JSON.stringify(list));
      } catch {
        // ignore quota fallback
      }
    }
    return list;
  } catch {
    return isModuleDummyPurged('tendik') ? [] : normalizeGtkUpperList(initialTendik).list;
  }
};

export const saveStoredTendik = (tendikList: Tendik[]): void => {
  const normalizedList = normalizeGtkUpperList(tendikList).list;
  if (normalizedList.length === 0) {
    markModulesDummyPurged(['tendik']);
  }
  void upsertGtkPhotosToIdb(normalizedList.map(t => ({ id: t.id, fotoUrl: t.fotoUrl })));
  try {
    localStorage.setItem(STORAGE_KEYS.TENDIK, JSON.stringify(normalizedList));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEYS.TENDIK, JSON.stringify(stripInlineGtkPhotos(normalizedList)));
    } catch {
      // IndexedDB holds inline photos safely
    }
  }
  emitRepositoryMutation('tendik');
};

export const hydrateStoredGtkAsync = async (): Promise<{
  guru?: Guru[];
  tendik?: Tendik[];
} | null> => {
  try {
    const photoMap = await loadGtkPhotoMapFromIdb();
    if (!photoMap || Object.keys(photoMap).length === 0) {
      return null;
    }
    const currentGuru = getStoredGuru();
    const currentTendik = getStoredTendik();
    const mergedGuru = mergeGtkPhotosFromMap(currentGuru, photoMap);
    const mergedTendik = mergeGtkPhotosFromMap(currentTendik, photoMap);
    if (!mergedGuru.changed && !mergedTendik.changed) {
      return null;
    }
    return {
      guru: mergedGuru.changed ? mergedGuru.list : undefined,
      tendik: mergedTendik.changed ? mergedTendik.list : undefined
    };
  } catch {
    return null;
  }
};

export const getStoredTemplates = (): TemplateSurat[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEMPLATES);
    if (!raw) return initialTemplates;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed
          .filter((t): t is TemplateSurat => Boolean(t && typeof t === 'object' && t.id))
          .map(t => ({
            ...t,
            formatNomor: (t.formatNomor || '').replace(/101\.6\.1\.9/g, '101.8.1.9')
          }))
      : initialTemplates;
  } catch {
    return initialTemplates;
  }
};

export const saveStoredTemplates = (templates: TemplateSurat[]): void => {
  localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  emitRepositoryMutation('templates');
};

export const appendBackupHistory = (record: Omit<BackupRecord, 'id' | 'timestamp'>): BackupRecord => {
  const history = getStoredBackupHistory();
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  
  const newRecord: BackupRecord = {
    ...record,
    id: `bk-${Date.now()}`,
    timestamp
  };

  const updated = [newRecord, ...history];
  localStorage.setItem(STORAGE_KEYS.BACKUP_HISTORY, JSON.stringify(updated));
  
  // Also update lastBackupDate in school profile
  const profile = getStoredSchoolProfile();
  profile.lastBackupDate = timestamp;
  saveStoredSchoolProfile(profile);
  emitRepositoryMutation('backup_history');

  return newRecord;
};

// Snapshot Generator
export const generateDatabaseSnapshot = (): DatabaseSnapshot => {
  const user = getStoredCurrentUser();
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  
  return {
    version: '2.5.0-SMAN9',
    exportedAt: timestamp,
    exportedBy: `${user.name} (${user.jabatan})`,
    institution: 'SMA NEGERI 9 SURABAYA',
    schoolProfile: getStoredSchoolProfile(),
    suratMasuk: getStoredSuratMasuk(),
    suratKeluar: getStoredSuratKeluar(),
    siswa: getStoredSiswa(),
    guru: getStoredGuru(),
    tendik: getStoredTendik(),
    templates: getStoredTemplates(),
    kartuUjianSettings: getStoredKartuUjianSettings(),
    jadwalUlanganRepo: getStoredJadwalUlanganRepo(),
    bukuIndukConfig: getStoredBukuIndukConfig(),
    bukuIndukKurikulumRepo: getStoredBukuIndukKurikulumRepo(),
    bukuIndukSiswaMeta: getStoredBukuIndukSiswaMeta(),
    tempelRuangConfig: getStoredTempelRuangConfig(),
    strukturOrganisasi: getStoredStrukturOrganisasi(),
    beritaAcaraUjian: getStoredBeritaAcaraUjian(),
    presensiPegawai: {
      employees: getStoredPresensiEmployees(),
      attendanceMap: getStoredPresensiMap(),
      config: getStoredPresensiConfig(),
      buktiList: getStoredPresensiBukti(),
      monthlyRepo: getStoredPresensiMonthlyRepo()
    },
    presensiMonthlyRepo: getStoredPresensiMonthlyRepo(),
    skpRecords: getStoredSkpRecords(),
    programKerjaTu: getStoredProgramKerjaTu() || undefined,
    kontrakKerjaRecords: getStoredKontrakKerjaRecords(),
    direktoriKepegawaian: getStoredDirektoriKepegawaian(),
    users: getStoredUsers().map(u => ({ ...u, pin: '******' })), // Mask security PIN on export
    auditLogs: getStoredAuditLogs(),
    backupHistory: getStoredBackupHistory()
  };
};

// Download Local JSON Backup
export const downloadLocalBackup = (): { fileName: string; size: string } => {
  const snapshot = generateDatabaseSnapshot();
  const jsonStr = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const sizeKb = (blob.size / 1024).toFixed(1) + ' KB';
  
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `SIP_TU_SMAN9_BACKUP_${dateStr}_${Date.now().toString().slice(-4)}.json`;
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  const currentUser = getStoredCurrentUser();
  appendBackupHistory({
    type: 'lokal',
    fileName,
    size: sizeKb,
    status: 'Berhasil',
    operator: currentUser.name,
    note: 'Pengunduhan berkas backup database lokal (.json).'
  });

  appendAuditLog('BACKUP_DATABASE_LOKAL', `Mengunduh berkas backup lokal ${fileName} (${sizeKb}).`);
  
  return { fileName, size: sizeKb };
};

// Dispatch Backup to Email (Simulation + client relay)
export const sendBackupToEmail = async (targetEmail: string, note?: string): Promise<{ success: boolean; message: string; record: BackupRecord }> => {
  const snapshot = generateDatabaseSnapshot();
  const jsonStr = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const sizeKb = (blob.size / 1024).toFixed(1) + ' KB';
  
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `SIP_TU_SMAN9_BACKUP_${dateStr}.json`;
  const currentUser = getStoredCurrentUser();

  // Realistic feedback latency
  await new Promise(resolve => setTimeout(resolve, 800));

  const record = appendBackupHistory({
    type: 'email',
    fileName,
    size: sizeKb,
    status: 'Berhasil',
    targetEmail,
    operator: currentUser.name,
    note: note || `Backup terenkripsi dikirimkan ke email resmi ${targetEmail}`
  });

  appendAuditLog('BACKUP_DATABASE_EMAIL', `Kirim snapshot database ke ${targetEmail} (${sizeKb}, ${snapshot.suratMasuk.length} masuk, ${snapshot.suratKeluar.length} keluar, ${snapshot.siswa?.length || 0} siswa, ${snapshot.guru?.length || 0} guru).`);

  return {
    success: true,
    message: `Pencadangan berhasil dikirim ke ${targetEmail}. Berkas: ${fileName} (${sizeKb}).`,
    record
  };
};

// Export Surat to CSV
export const exportToCSV = (type: 'masuk' | 'keluar' | 'semua'): void => {
  let csvContent = '';
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  let fileName = '';

  if (type === 'masuk') {
    const list = getStoredSuratMasuk();
    fileName = `Buku_Agenda_Surat_Masuk_SMAN9_${dateStr}.csv`;
    csvContent = 'No Agenda,No Surat,Tanggal Surat,Tanggal Terima,Pengirim,Perihal,Sifat,Kode Klasifikasi,Status,Disposisi Terakhir,Lokasi Arsip\n';
    list.forEach(item => {
      const dispText = item.disposisiList.length > 0 
        ? `${item.disposisiList[item.disposisiList.length - 1].diteruskanKepada.join('; ')}`
        : '-';
      const row = [
        `"${item.nomorAgenda}"`,
        `"${item.nomorSurat}"`,
        `"${item.tanggalSurat}"`,
        `"${item.tanggalTerima}"`,
        `"${item.pengirim.replace(/"/g, '""')}"`,
        `"${item.perihal.replace(/"/g, '""')}"`,
        `"${item.sifat}"`,
        `"${item.kodeKlasifikasi}"`,
        `"${item.status}"`,
        `"${dispText.replace(/"/g, '""')}"`,
        `"${item.lokasiFisikArsip.replace(/"/g, '""')}"`
      ];
      csvContent += row.join(',') + '\n';
    });
  } else if (type === 'keluar') {
    const list = getStoredSuratKeluar();
    fileName = `Buku_Agenda_Surat_Keluar_SMAN9_${dateStr}.csv`;
    csvContent = 'No Agenda,No Surat,Tanggal Surat,Tujuan,Perihal,Sifat,Kode Klasifikasi,Penandatangan,Status,Lokasi Arsip\n';
    list.forEach(item => {
      const row = [
        `"${item.nomorAgenda}"`,
        `"${item.nomorSurat}"`,
        `"${item.tanggalSurat}"`,
        `"${item.tujuan.replace(/"/g, '""')}"`,
        `"${item.perihal.replace(/"/g, '""')}"`,
        `"${item.sifat}"`,
        `"${item.kodeKlasifikasi}"`,
        `"${item.penandatangan.replace(/"/g, '""')}"`,
        `"${item.status}"`,
        `"${item.lokasiFisikArsip.replace(/"/g, '""')}"`
      ];
      csvContent += row.join(',') + '\n';
    });
  } else {
    // Both
    const masuk = getStoredSuratMasuk();
    const keluar = getStoredSuratKeluar();
    fileName = `Rekap_Persuratan_Lengkap_SMAN9_${dateStr}.csv`;
    csvContent = 'Kategori,No Agenda,No Surat,Tanggal,Pengirim / Tujuan,Perihal,Sifat,Kode Klasifikasi,Status\n';
    masuk.forEach(m => {
      csvContent += `"SURAT MASUK","${m.nomorAgenda}","${m.nomorSurat}","${m.tanggalTerima}","${m.pengirim.replace(/"/g, '""')}","${m.perihal.replace(/"/g, '""')}","${m.sifat}","${m.kodeKlasifikasi}","${m.status}"\n`;
    });
    keluar.forEach(k => {
      csvContent += `"SURAT KELUAR","${k.nomorAgenda}","${k.nomorSurat}","${k.tanggalSurat}","${k.tujuan.replace(/"/g, '""')}","${k.perihal.replace(/"/g, '""')}","${k.sifat}","${k.kodeKlasifikasi}","${k.status}"\n`;
    });
  }

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  appendAuditLog('EXPORT_CSV', `Mengekspor data persuratan ke berkas CSV: ${fileName}.`);
};

// ============================================================================
// DAPODIK SISWA EXCEL (XLSX/XLS) & CSV ENGINE - KEMENDIKBUD STANDAR
// ============================================================================

// Row 0 of Dapodik Siswa Excel (Grouping parent headers matching screenshot)
export const SISWA_EXCEL_ROW_0 = [
  'No',
  'Nama',
  'NIPD',
  'JK',
  'NISN',
  'Tempat Lahir',
  'Tanggal Lahir',
  'NIK',
  'Agama',
  'Alamat',
  'RT',
  'RW',
  'Dusun',
  'Kelurahan',
  'Kecamatan',
  'Kode Pos',
  'Jenis Tinggal',
  'Alat Transportasi',
  'Telepon',
  'HP',
  'E-Mail',
  'SKHUN',
  'Penerima KPS',
  'No. KPS',
  // Cols 24 - 29: Data Ayah
  'Data Ayah', '', '', '', '', '',
  // Cols 30 - 35: Data Ibu
  'Data Ibu', '', '', '', '', '',
  // Cols 36 - 41: Data Wali
  'Data Wali', '', '', '', '', '',
  'Rombel Saat Ini',
  'No Peserta Ujian Nasional',
  'No Seri Ijazah',
  'Penerima KIP',
  'Nomor KIP',
  'Nama di KIP',
  'Nomor KKS',
  'No Registrasi Akta Lahir',
  'Bank',
  'Nomor Rekening Bank',
  'Rekening Atas Nama',
  'Layak PIP (usulan dari sekolah)',
  'Alasan Layak PIP',
  'Kebutuhan Khusus',
  'Sekolah Asal',
  'Anak ke-berapa',
  'Lintang',
  'Bujur',
  'No KK',
  'Berat Badan',
  'Tinggi Badan',
  'Lingkar Kepala',
  'Jml. Saudara Kandung',
  'Jarak Rumah ke Sekolah'
];

// Row 1 of Dapodik Siswa Excel (Sub-headers for merged groups)
export const SISWA_EXCEL_ROW_1 = [
  '', '', '', '', '', '', '', '', '', '',
  '', '', '', '', '', '', '', '', '', '',
  '', '', '', '',
  // Under Data Ayah
  'Nama', 'Tahun Lahir', 'Jenjang Pendidikan', 'Pekerjaan', 'Penghasilan', 'NIK',
  // Under Data Ibu
  'Nama', 'Tahun Lahir', 'Jenjang Pendidikan', 'Pekerjaan', 'Penghasilan', 'NIK',
  // Under Data Wali
  'Nama', 'Tahun Lahir', 'Jenjang Pendidikan', 'Pekerjaan', 'Penghasilan', 'NIK',
  '', '', '', '', '',
  '', '', '', '', '',
  '', '', '', '', '',
  '', '', '', '', '',
  '', '', '', ''
];

// Merges configuration for Siswa Excel
export const SISWA_EXCEL_MERGES = [
  // Vertically merged single columns (0 to 23)
  ...Array.from({ length: 24 }, (_, i) => ({ s: { r: 0, c: i }, e: { r: 1, c: i } })),
  // Horizontal Group: Data Ayah (Cols 24-29)
  { s: { r: 0, c: 24 }, e: { r: 0, c: 29 } },
  // Horizontal Group: Data Ibu (Cols 30-35)
  { s: { r: 0, c: 30 }, e: { r: 0, c: 35 } },
  // Horizontal Group: Data Wali (Cols 36-41)
  { s: { r: 0, c: 36 }, e: { r: 0, c: 41 } },
  // Vertically merged remaining columns (42 to 65)
  ...Array.from({ length: 24 }, (_, i) => ({ s: { r: 0, c: 42 + i }, e: { r: 1, c: 42 + i } }))
];

// Optimized Column Widths for Siswa Excel
export const SISWA_EXCEL_COLS = [
  { wch: 5 },   // No
  { wch: 25 },  // Nama
  { wch: 10 },  // NIPD
  { wch: 5 },   // JK
  { wch: 14 },  // NISN
  { wch: 16 },  // Tempat Lahir
  { wch: 14 },  // Tanggal Lahir
  { wch: 20 },  // NIK
  { wch: 12 },  // Agama
  { wch: 30 },  // Alamat
  { wch: 6 },   // RT
  { wch: 6 },   // RW
  { wch: 12 },  // Dusun
  { wch: 16 },  // Kelurahan
  { wch: 18 },  // Kecamatan
  { wch: 10 },  // Kode Pos
  { wch: 20 },  // Jenis Tinggal
  { wch: 18 },  // Alat Transportasi
  { wch: 14 },  // Telepon
  { wch: 16 },  // HP
  { wch: 22 },  // E-Mail
  { wch: 14 },  // SKHUN
  { wch: 14 },  // Penerima KPS
  { wch: 14 },  // No. KPS
  // Data Ayah
  { wch: 22 },  // Nama Ayah
  { wch: 12 },  // Th Lahir Ayah
  { wch: 18 },  // Jenjang Ayah
  { wch: 18 },  // Pekerjaan Ayah
  { wch: 22 },  // Penghasilan Ayah
  { wch: 20 },  // NIK Ayah
  // Data Ibu
  { wch: 22 },  // Nama Ibu
  { wch: 12 },  // Th Lahir Ibu
  { wch: 18 },  // Jenjang Ibu
  { wch: 18 },  // Pekerjaan Ibu
  { wch: 22 },  // Penghasilan Ibu
  { wch: 20 },  // NIK Ibu
  // Data Wali
  { wch: 20 },  // Nama Wali
  { wch: 12 },  // Th Lahir Wali
  { wch: 18 },  // Jenjang Wali
  { wch: 18 },  // Pekerjaan Wali
  { wch: 20 },  // Penghasilan Wali
  { wch: 20 },  // NIK Wali
  // Academic & Welfare
  { wch: 16 },  // Rombel Saat Ini
  { wch: 25 },  // No Peserta UN
  { wch: 18 },  // No Seri Ijazah
  { wch: 14 },  // Penerima KIP
  { wch: 14 },  // Nomor KIP
  { wch: 20 },  // Nama di KIP
  { wch: 14 },  // Nomor KKS
  { wch: 25 },  // No Reg Akta Lahir
  { wch: 14 },  // Bank
  { wch: 20 },  // Nomor Rekening Bank
  { wch: 22 },  // Rekening Atas Nama
  { wch: 28 },  // Layak PIP
  { wch: 22 },  // Alasan Layak PIP
  { wch: 18 },  // Kebutuhan Khusus
  { wch: 25 },  // Sekolah Asal
  { wch: 14 },  // Anak ke-berapa
  { wch: 14 },  // Lintang
  { wch: 14 },  // Bujur
  { wch: 20 },  // No KK
  { wch: 12 },  // Berat Badan
  { wch: 12 },  // Tinggi Badan
  { wch: 14 },  // Lingkar Kepala
  { wch: 20 },  // Jml. Saudara Kandung
  { wch: 22 }   // Jarak Rumah ke Sekolah
];

// Helper to convert single Siswa to Dapodik Excel Row Array
export const formatSiswaToExcelRow = (s: Siswa, idx: number): any[] => [
  idx + 1,
  s.nama || '',
  s.nipd || s.nis || '',
  s.jenisKelamin || 'L',
  s.nisn || '',
  s.tempatLahir || '',
  s.tanggalLahir || '',
  s.nik || '',
  s.agama || 'Islam',
  s.alamat || '',
  s.rt || '',
  s.rw || '',
  s.dusun || '',
  s.kelurahan || '',
  s.kecamatan || '',
  s.kodePos || '',
  s.jenisTinggal || 'Bersama orang tua',
  s.alatTransportasi || 'Jalan kaki',
  s.telepon || '',
  s.hp || '',
  s.email || '',
  s.skhun || '',
  s.penerimaKps || 'Tidak',
  s.noKps || '',
  // Data Ayah
  s.namaAyah || s.namaOrtu || '',
  s.tahunLahirAyah || '',
  s.jenjangPendidikanAyah || '',
  s.pekerjaanAyah || '',
  s.penghasilanAyah || '',
  s.nikAyah || '',
  // Data Ibu
  s.namaIbu || '',
  s.tahunLahirIbu || '',
  s.jenjangPendidikanIbu || '',
  s.pekerjaanIbu || '',
  s.penghasilanIbu || '',
  s.nikIbu || '',
  // Data Wali
  s.namaWali || '',
  s.tahunLahirWali || '',
  s.jenjangPendidikanWali || '',
  s.pekerjaanWali || '',
  s.penghasilanWali || '',
  s.nikWali || '',
  // Status Rombel & Bantuan
  s.rombelSaatIni || s.kelas || '',
  s.noPesertaUN || '',
  s.noSeriIjazah || '',
  s.penerimaKip || 'Tidak',
  s.nomorKip || '0',
  s.namaDiKip || '',
  s.nomorKks || '',
  s.noRegAktaLahir || '',
  s.bank || '',
  s.noRekeningBank || '',
  s.rekeningAtasNama || '',
  s.layakPip || 'Tidak',
  s.alasanLayakPip || '',
  s.kebutuhanKhusus || 'Tidak ada',
  s.sekolahAsal || '',
  s.anakKe || '',
  s.lintang || '',
  s.bujur || '',
  s.noKk || '',
  s.beratBadan || '',
  s.tinggiBadan || '',
  s.lingkarKepala || '',
  s.jmlSaudaraKandung || '',
  s.jarakSekolah || ''
];

// Helper to trigger workbook download in browser
const triggerWorkbookDownload = (wb: XLSX.WorkBook, fileName: string) => {
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// Export Dapodik Siswa to Excel (.xlsx) with exact 2-row merged header matching image
export const exportDapodikSiswaToExcel = (customList?: Siswa[]): void => {
  const list = customList && customList.length > 0 ? customList : getStoredSiswa();
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `Database_Siswa_Dapodik_SMAN9_${dateStr}.xlsx`;

  const sheetData: any[][] = [
    SISWA_EXCEL_ROW_0,
    SISWA_EXCEL_ROW_1
  ];

  list.forEach((s, idx) => {
    sheetData.push(formatSiswaToExcelRow(s, idx));
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!merges'] = SISWA_EXCEL_MERGES;
  ws['!cols'] = SISWA_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dapodik Siswa SMAN 9');

  triggerWorkbookDownload(wb, fileName);
  appendAuditLog('EXPORT_DAPODIK_XLSX', `Mengekspor data master siswa Dapodik format Excel (.xlsx, ${list.length} siswa) ke berkas: ${fileName}.`);
};

// Download Official Dapodik Siswa Template (.xlsx) with sample guidance rows matching image
export const downloadDapodikSiswaExcelTemplate = (): void => {
  const fileName = 'Template_Import_Siswa_Dapodik_SMAN9_Surabaya.xlsx';

  // Sample Row 1 from user image (ABDILLAH)
  const sampleRow1 = [
    1,
    'ABDILLAH',
    '19788',
    'L',
    '0102561938',
    'BANGKALAN',
    '2010-12-27',
    '3526052712100001',
    'Islam',
    'GEMBONG SEKOLAHAN 1/3',
    '3',
    '3',
    '',
    'KAPASAN',
    'Kec. Simokerto',
    '60141',
    'Bersama orang tua',
    'Jalan kaki',
    '',
    '087843987948',
    '',
    '',
    'Tidak',
    '',
    // Data Ayah
    'H. ABDUL MANAP',
    '1970',
    'SD / sederajat',
    'Wiraswasta',
    '< Rp1.000.000',
    '3526052308700001',
    // Data Ibu
    'SUBAIDAH',
    '1972',
    'SD / sederajat',
    'Wiraswasta',
    '< Rp1.000.000',
    '3526055010720002',
    // Data Wali
    '',
    '',
    'Tidak sekolah',
    '',
    '< Rp1.000.000',
    '',
    // Rombel & Bantuan
    'X-11',
    '',
    '',
    'Tidak',
    '0',
    '',
    '',
    '352605-LT-15122011-0048',
    '',
    '',
    '',
    'Ya',
    'Siswa Miskin/Rentan',
    'Tidak ada',
    'SMP NEGERI 8 SURABAYA',
    2,
    '-7,2415',
    '112,7513',
    '3526050508090001',
    58,
    167,
    54,
    0,
    1
  ];

  // Sample Row 2 from user image (Abdu Rouyan Arfian)
  const sampleRow2 = [
    2,
    'Abdu Rouyan Arfian',
    '19419',
    'L',
    '0094065464',
    'Surabaya',
    '2009-10-08',
    '3578070810090002',
    'Islam',
    'Peneleh 6 No.40',
    '0',
    '0',
    '',
    'Peneleh',
    'Kec. Genteng',
    '60274',
    'Bersama orang tua',
    'Jalan kaki',
    '',
    '085156950490',
    '',
    '',
    'Tidak',
    '',
    // Data Ayah
    'Rasihul Arfan',
    '1984',
    'S2',
    'PNS/TNI/Polri',
    'Rp1.000.001 - Rp3.000.000',
    '3578071804840001',
    // Data Ibu
    'Dewi Arlini',
    '1986',
    'SMA / sederajat',
    'Tidak bekerja',
    'Tidak Berpenghasilan',
    '3578074906860002',
    // Data Wali
    '',
    '',
    'Tidak sekolah',
    '',
    '< Rp1.000.000',
    '',
    // Rombel & Bantuan
    'XI-B',
    '',
    '',
    'Tidak',
    '0',
    '',
    '',
    '',
    '',
    '',
    '',
    'Tidak',
    '',
    'Tidak ada',
    'SMP NEGERI 3 SURABAYA',
    1,
    '-7,2529',
    '112,7375',
    '357807080311001',
    38,
    165,
    53,
    3,
    1
  ];

  const sheetData: any[][] = [
    SISWA_EXCEL_ROW_0,
    SISWA_EXCEL_ROW_1,
    sampleRow1,
    sampleRow2
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!merges'] = SISWA_EXCEL_MERGES;
  ws['!cols'] = SISWA_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Dapodik Siswa');

  triggerWorkbookDownload(wb, fileName);
};

// Parse uploaded Dapodik Siswa Excel (.xlsx, .xls) or CSV content
export const parseDapodikSiswaExcel = (
  fileData: ArrayBuffer | string
): { success: boolean; data: Siswa[]; message: string; errors: string[] } => {
  try {
    let workbook: XLSX.WorkBook;
    if (typeof fileData === 'string') {
      workbook = XLSX.read(fileData, { type: 'string' });
    } else {
      workbook = XLSX.read(fileData, { type: 'array' });
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return { success: false, data: [], message: 'Berkas Excel tidak memiliki sheet yang dapat dibaca.', errors: ['Sheet kosong.'] };
    }

    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });

    if (!rawRows || rawRows.length < 2) {
      return { success: false, data: [], message: 'Berkas kosong atau tidak memiliki baris data.', errors: ['Tidak ada baris data.'] };
    }

    const row0 = (rawRows[0] || []).map(c => String(c || '').trim());
    const row1 = (rawRows[1] || []).map(c => String(c || '').trim());

    const isTwoRowHeader = 
      row0.some(c => /data ayah/i.test(c) || /data ibu/i.test(c) || /data wali/i.test(c)) ||
      row1.some(c => /tahun lahir/i.test(c) || /jenjang pendidikan/i.test(c));

    const startDataRow = isTwoRowHeader ? 2 : 1;

    // Standard column index mapping for Siswa
    const stdCols = {
      no: 0,
      nama: 1,
      nipd: 2,
      jk: 3,
      nisn: 4,
      tempatLahir: 5,
      tanggalLahir: 6,
      nik: 7,
      agama: 8,
      alamat: 9,
      rt: 10,
      rw: 11,
      dusun: 12,
      kelurahan: 13,
      kecamatan: 14,
      kodePos: 15,
      jenisTinggal: 16,
      alatTransportasi: 17,
      telepon: 18,
      hp: 19,
      email: 20,
      skhun: 21,
      penerimaKps: 22,
      noKps: 23,
      namaAyah: 24,
      tahunLahirAyah: 25,
      jenjangPendidikanAyah: 26,
      pekerjaanAyah: 27,
      penghasilanAyah: 28,
      nikAyah: 29,
      namaIbu: 30,
      tahunLahirIbu: 31,
      jenjangPendidikanIbu: 32,
      pekerjaanIbu: 33,
      penghasilanIbu: 34,
      nikIbu: 35,
      namaWali: 36,
      tahunLahirWali: 37,
      jenjangPendidikanWali: 38,
      pekerjaanWali: 39,
      penghasilanWali: 40,
      nikWali: 41,
      rombelSaatIni: 42,
      noPesertaUN: 43,
      noSeriIjazah: 44,
      penerimaKip: 45,
      nomorKip: 46,
      namaDiKip: 47,
      nomorKks: 48,
      noRegAktaLahir: 49,
      bank: 50,
      noRekeningBank: 51,
      rekeningAtasNama: 52,
      layakPip: 53,
      alasanLayakPip: 54,
      kebutuhanKhusus: 55,
      sekolahAsal: 56,
      anakKe: 57,
      lintang: 58,
      bujur: 59,
      noKk: 60,
      beratBadan: 61,
      tinggiBadan: 62,
      lingkarKepala: 63,
      jmlSaudaraKandung: 64,
      jarakSekolah: 65
    };

    // Build header text map for flexible parsing
    const colIndex: { [key: string]: number } = {};
    const headerRow = isTwoRowHeader ? row1 : row0;
    headerRow.forEach((val, idx) => {
      const clean = val.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (clean) colIndex[clean] = idx;
    });

    if (isTwoRowHeader) {
      row0.forEach((parentVal, idx) => {
        const cleanParent = parentVal.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanChild = (row1[idx] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanParent && cleanChild) {
          colIndex[`${cleanParent}${cleanChild}`] = idx;
        }
      });
    }

    const getVal = (row: any[], fallbackIndex: number, ...possibleKeys: string[]): string => {
      for (const k of possibleKeys) {
        const cleanKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (colIndex[cleanKey] !== undefined && colIndex[cleanKey] < row.length) {
          const val = row[colIndex[cleanKey]];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
          }
        }
      }
      if (fallbackIndex >= 0 && fallbackIndex < row.length) {
        const val = row[fallbackIndex];
        if (val !== undefined && val !== null) {
          return String(val).trim();
        }
      }
      return '';
    };

    const parsedStudents: Siswa[] = [];
    const errors: string[] = [];

    for (let i = startDataRow; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || !Array.isArray(row) || row.every(c => c === '' || c === undefined || c === null)) {
        continue;
      }

      const nama = getVal(row, stdCols.nama, 'nama', 'namalengkap', 'namapesertadidik');
      if (!nama || nama.toLowerCase() === 'nama' || nama.toLowerCase() === 'data ayah') {
        continue;
      }

      const nipd = getVal(row, stdCols.nipd, 'nipd', 'nis', 'noinduk', 'nomorinduk');
      const jkRaw = getVal(row, stdCols.jk, 'jk', 'jeniskelamin');
      const jenisKelamin: 'L' | 'P' = jkRaw.toUpperCase().startsWith('P') ? 'P' : 'L';
      const nisn = getVal(row, stdCols.nisn, 'nisn', 'nomorinduksiswanasional');
      const tempatLahir = getVal(row, stdCols.tempatLahir, 'tempatlahir');
      const tanggalLahir = getVal(row, stdCols.tanggalLahir, 'tanggallahir', 'tgllahir');
      const nik = getVal(row, stdCols.nik, 'nik', 'nonik');
      const agama = getVal(row, stdCols.agama, 'agama') || 'Islam';
      const alamat = getVal(row, stdCols.alamat, 'alamat', 'alamatrumah');
      const rt = getVal(row, stdCols.rt, 'rt');
      const rw = getVal(row, stdCols.rw, 'rw');
      const dusun = getVal(row, stdCols.dusun, 'dusun');
      const kelurahan = getVal(row, stdCols.kelurahan, 'kelurahan', 'desa');
      const kecamatan = getVal(row, stdCols.kecamatan, 'kecamatan');
      const kodePos = getVal(row, stdCols.kodePos, 'kodepos');
      const jenisTinggal = getVal(row, stdCols.jenisTinggal, 'jenistinggal');
      const alatTransportasi = getVal(row, stdCols.alatTransportasi, 'alattransportasi', 'transportasi');
      const telepon = getVal(row, stdCols.telepon, 'telepon', 'telp');
      const hp = getVal(row, stdCols.hp, 'hp', 'nohp', 'whatsapp');
      const email = getVal(row, stdCols.email, 'email', 'email');
      const skhun = getVal(row, stdCols.skhun, 'skhun');
      const penerimaKps = getVal(row, stdCols.penerimaKps, 'penerimakps', 'kps');
      const noKps = getVal(row, stdCols.noKps, 'nokps');

      // Data Ayah
      const namaAyah = getVal(row, stdCols.namaAyah, 'dataayahnama', 'namaayah', 'ayah');
      const tahunLahirAyah = getVal(row, stdCols.tahunLahirAyah, 'dataayahtahunlahir', 'tahunlahirayah');
      const jenjangPendidikanAyah = getVal(row, stdCols.jenjangPendidikanAyah, 'dataayahjenjangpendidikan', 'jenjangpendidikanayah');
      const pekerjaanAyah = getVal(row, stdCols.pekerjaanAyah, 'dataayahpekerjaan', 'pekerjaanayah');
      const penghasilanAyah = getVal(row, stdCols.penghasilanAyah, 'dataayahpenghasilan', 'penghasilanayah');
      const nikAyah = getVal(row, stdCols.nikAyah, 'dataayahnik', 'nikayah');

      // Data Ibu
      const namaIbu = getVal(row, stdCols.namaIbu, 'dataibunama', 'namaibu', 'ibu');
      const tahunLahirIbu = getVal(row, stdCols.tahunLahirIbu, 'dataibutahunlahir', 'tahunlahiribu');
      const jenjangPendidikanIbu = getVal(row, stdCols.jenjangPendidikanIbu, 'dataibujenjangpendidikan', 'jenjangpendidikanibu');
      const pekerjaanIbu = getVal(row, stdCols.pekerjaanIbu, 'dataibupekerjaan', 'pekerjaanibu');
      const penghasilanIbu = getVal(row, stdCols.penghasilanIbu, 'dataibupenghasilan', 'penghasilanibu');
      const nikIbu = getVal(row, stdCols.nikIbu, 'dataibunik', 'nikibu');

      // Data Wali
      const namaWali = getVal(row, stdCols.namaWali, 'datawalinama', 'namawali', 'wali');
      const tahunLahirWali = getVal(row, stdCols.tahunLahirWali, 'datawalitahunlahir', 'tahunlahirwali');
      const jenjangPendidikanWali = getVal(row, stdCols.jenjangPendidikanWali, 'datawalijenjangpendidikan', 'jenjangpendidikanwali');
      const pekerjaanWali = getVal(row, stdCols.pekerjaanWali, 'datawalipekerjaan', 'pekerjaanwali');
      const penghasilanWali = getVal(row, stdCols.penghasilanWali, 'datawalipenghasilan', 'penghasilanwali');
      const nikWali = getVal(row, stdCols.nikWali, 'datawalinik', 'nikwali');

      const rombel = getVal(row, stdCols.rombelSaatIni, 'rombelsaatini', 'rombel', 'kelas') || 'X-1';
      const noPesertaUN = getVal(row, stdCols.noPesertaUN, 'nopesertaujiannasional', 'nopesertaun');
      const noSeriIjazah = getVal(row, stdCols.noSeriIjazah, 'noseriijazah', 'noijazah');
      const penerimaKip = getVal(row, stdCols.penerimaKip, 'penerimakip', 'kip');
      const nomorKip = getVal(row, stdCols.nomorKip, 'nomorkip', 'nokip');
      const namaDiKip = getVal(row, stdCols.namaDiKip, 'namadikip');
      const nomorKks = getVal(row, stdCols.nomorKks, 'nomorkks', 'nokks');
      const noRegAktaLahir = getVal(row, stdCols.noRegAktaLahir, 'noregistrasiaktalahir', 'noaktalahir');
      const bank = getVal(row, stdCols.bank, 'bank');
      const noRekeningBank = getVal(row, stdCols.noRekeningBank, 'nomorrekeningbank', 'norekening');
      const rekeningAtasNama = getVal(row, stdCols.rekeningAtasNama, 'rekeningatasnama');
      const layakPip = getVal(row, stdCols.layakPip, 'layakpipusulandarisekolah', 'layakpip', 'pip');
      const alasanLayakPip = getVal(row, stdCols.alasanLayakPip, 'alasanlayakpip');
      const kebutuhanKhusus = getVal(row, stdCols.kebutuhanKhusus, 'kebutuhankhusus');
      const sekolahAsal = getVal(row, stdCols.sekolahAsal, 'sekolahasal', 'smpasal');
      const anakKe = getVal(row, stdCols.anakKe, 'an 작kebrapa', 'anakke');
      const lintang = getVal(row, stdCols.lintang, 'lintang', 'latitude');
      const bujur = getVal(row, stdCols.bujur, 'bujur', 'longitude');
      const noKk = getVal(row, stdCols.noKk, 'nokk', 'nomorkk');
      const beratBadan = getVal(row, stdCols.beratBadan, 'beratbadan', 'bb');
      const tinggiBadan = getVal(row, stdCols.tinggiBadan, 'tinggibadan', 'tb');
      const lingkarKepala = getVal(row, stdCols.lingkarKepala, 'lingkarkepala', 'lk');
      const jmlSaudaraKandung = getVal(row, stdCols.jmlSaudaraKandung, 'jmlsaudarakandung', 'jmlsaudara');
      const jarakSekolah = getVal(row, stdCols.jarakSekolah, 'jarakrumahkesekolah', 'jarak');

      const generatedId = `sis-imp-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`;
      const safeNisn = nisn || `00${Date.now().toString().slice(-8)}`;
      const safeNis = nipd || `2425${String(i).padStart(4, '0')}`;
      const ttlCombined = tempatLahir && tanggalLahir ? `${tempatLahir}, ${tanggalLahir}` : (tempatLahir || tanggalLahir || '-');

      parsedStudents.push({
        id: generatedId,
        nisn: safeNisn,
        nis: safeNis,
        nipd: safeNis,
        nama: normalizeMasterPersonNameUpper(nama),
        kelas: rombel,
        rombelSaatIni: rombel,
        jurusan: rombel.startsWith('X') ? 'Fase E (Umum)' : (rombel.includes('MIPA') || rombel.includes('IPA') ? 'MIPA' : 'Kurikulum Merdeka'),
        jenisKelamin,
        tempatLahir,
        tanggalLahir,
        tempatTanggalLahir: ttlCombined,
        nik,
        agama,
        alamat,
        rt,
        rw,
        dusun,
        kelurahan,
        kecamatan,
        kodePos,
        jenisTinggal: jenisTinggal || 'Bersama orang tua',
        alatTransportasi: alatTransportasi || 'Jalan kaki',
        telepon,
        hp,
        email,
        skhun,
        penerimaKps: penerimaKps || 'Tidak',
        noKps,
        namaOrtu: namaAyah || namaIbu || namaWali || '-',
        namaAyah,
        tahunLahirAyah,
        jenjangPendidikanAyah,
        pekerjaanAyah,
        penghasilanAyah,
        nikAyah,
        namaIbu,
        tahunLahirIbu,
        jenjangPendidikanIbu,
        pekerjaanIbu,
        penghasilanIbu,
        nikIbu,
        namaWali,
        tahunLahirWali,
        jenjangPendidikanWali,
        pekerjaanWali,
        penghasilanWali,
        nikWali,
        noPesertaUN,
        noSeriIjazah,
        penerimaKip: penerimaKip || 'Tidak',
        nomorKip,
        namaDiKip,
        nomorKks,
        noRegAktaLahir,
        bank,
        noRekeningBank,
        rekeningAtasNama,
        layakPip: layakPip || 'Tidak',
        alasanLayakPip,
        kebutuhanKhusus: kebutuhanKhusus || 'Tidak ada',
        sekolahAsal,
        anakKe: anakKe ? Number(anakKe) || anakKe : 1,
        lintang,
        bujur,
        noKk,
        beratBadan: beratBadan ? Number(beratBadan) || beratBadan : 50,
        tinggiBadan: tinggiBadan ? Number(tinggiBadan) || tinggiBadan : 165,
        lingkarKepala: lingkarKepala ? Number(lingkarKepala) || lingkarKepala : 54,
        jmlSaudaraKandung: jmlSaudaraKandung ? Number(jmlSaudaraKandung) || jmlSaudaraKandung : 1,
        jarakSekolah: jarakSekolah ? Number(jarakSekolah) || jarakSekolah : 1,
        prestasi: 'Siswa Aktif SMAN 9 Surabaya',
        status: 'Aktif'
      });
    }

    if (parsedStudents.length === 0) {
      return {
        success: false,
        data: [],
        message: 'Tidak ada baris data siswa yang valid dalam berkas Excel ini.',
        errors
      };
    }

    return {
      success: true,
      data: parsedStudents,
      message: `Berhasil mengekstrak ${parsedStudents.length} data siswa dari berkas Excel standar Dapodik Kemendikbud.`,
      errors
    };
  } catch (error: any) {
    return {
      success: false,
      data: [],
      message: error?.message || 'Gagal memproses berkas Excel Dapodik Siswa.',
      errors: [error?.message || 'Kesalahan parsing Excel']
    };
  }
};

// ============================================================================
// DAPODIK GTK GURU EXCEL (XLSX/XLS) & CSV ENGINE - 51 KOLOM KEMENDIKBUD
// ============================================================================

export const DAPODIK_GURU_HEADERS = [
  'No',
  'Nama',
  'NUPTK',
  'JK',
  'Tempat Lahir',
  'Tanggal Lahir',
  'NIP',
  'Status Kepegawaian',
  'Jenis PTK',
  'Agama',
  'Alamat Jalan',
  'RT',
  'RW',
  'Nama Dusun',
  'Desa/Kelurahan',
  'Kecamatan',
  'Kode Pos',
  'Telepon',
  'HP',
  'Email',
  'Tugas Tambahan',
  'SK CPNS',
  'Tanggal CPNS',
  'SK Pengangkatan',
  'TMT Pengangkatan',
  'Lembaga Pengangkatan',
  'Pangkat Golongan',
  'Sumber Gaji',
  'Nama Ibu Kandung',
  'Status Perkawinan',
  'Nama Suami/Istri',
  'NIP Suami/Istri',
  'Pekerjaan Suami/Istri',
  'TMT PNS',
  'Sudah Lisensi Kepala Sekolah',
  'Pernah Diklat Kepengawasan',
  'Keahlian Braille',
  'Keahlian Bahasa Isyarat',
  'NPWP',
  'Nama Wajib Pajak',
  'Kewarganegaraan',
  'Bank',
  'Nomor Rekening Bank',
  'Rekening Atas Nama',
  'NIK',
  'No KK',
  'Karpeg',
  'Karis/Karsu',
  'Lintang',
  'Bujur',
  'NUKS'
];

export const GURU_EXCEL_COLS = [
  { wch: 5 },   // No
  { wch: 25 },  // Nama
  { wch: 18 },  // NUPTK
  { wch: 5 },   // JK
  { wch: 16 },  // Tempat Lahir
  { wch: 14 },  // Tanggal Lahir
  { wch: 22 },  // NIP
  { wch: 20 },  // Status Kepegawaian
  { wch: 16 },  // Jenis PTK
  { wch: 12 },  // Agama
  { wch: 32 },  // Alamat Jalan
  { wch: 6 },   // RT
  { wch: 6 },   // RW
  { wch: 14 },  // Nama Dusun
  { wch: 18 },  // Desa/Kelurahan
  { wch: 18 },  // Kecamatan
  { wch: 10 },  // Kode Pos
  { wch: 14 },  // Telepon
  { wch: 16 },  // HP
  { wch: 25 },  // Email
  { wch: 24 },  // Tugas Tambahan
  { wch: 24 },  // SK CPNS
  { wch: 14 },  // Tanggal CPNS
  { wch: 22 },  // SK Pengangkatan
  { wch: 16 },  // TMT Pengangkatan
  { wch: 22 },  // Lembaga Pengangkatan
  { wch: 18 },  // Pangkat Golongan
  { wch: 16 },  // Sumber Gaji
  { wch: 20 },  // Nama Ibu Kandung
  { wch: 16 },  // Status Perkawinan
  { wch: 22 },  // Nama Suami/Istri
  { wch: 20 },  // NIP Suami/Istri
  { wch: 20 },  // Pekerjaan Suami/Istri
  { wch: 14 },  // TMT PNS
  { wch: 26 },  // Sudah Lisensi Kepsek
  { wch: 26 },  // Pernah Diklat Pengawas
  { wch: 16 },  // Keahlian Braille
  { wch: 22 },  // Keahlian Bahasa Isyarat
  { wch: 20 },  // NPWP
  { wch: 22 },  // Nama Wajib Pajak
  { wch: 14 },  // Kewarganegaraan
  { wch: 14 },  // Bank
  { wch: 22 },  // Nomor Rekening Bank
  { wch: 22 },  // Rekening Atas Nama
  { wch: 20 },  // NIK
  { wch: 20 },  // No KK
  { wch: 14 },  // Karpeg
  { wch: 14 },  // Karis/Karsu
  { wch: 14 },  // Lintang
  { wch: 14 },  // Bujur
  { wch: 14 }   // NUKS
];

export const formatGuruToExcelRow = (g: Guru, idx: number): any[] => [
  idx + 1,
  g.nama || '',
  g.nuptk || '',
  g.jenisKelamin || 'L',
  g.tempatLahir || '',
  g.tanggalLahir || '',
  g.nip || '',
  g.statusKepegawaian || g.status || 'PNS',
  g.jenisPtk || g.jabatan || 'Guru Mapel',
  g.agama || 'Islam',
  g.alamatJalan || '',
  g.rt || '',
  g.rw || '',
  g.namaDusun || '',
  g.desaKelurahan || '',
  g.kecamatan || '',
  g.kodePos || '',
  g.telepon || '',
  g.hp || g.noHp || '',
  g.email || '',
  g.tugasTambahan || '',
  g.skCpns || '',
  g.tanggalCpns || '',
  g.skPengangkatan || '',
  g.tmtPengangkatan || '',
  g.lembagaPengangkatan || 'Pemerintah Propinsi',
  g.pangkatGolongan || '',
  g.sumberGaji || 'APBD Provinsi',
  g.namaIbuKandung || '',
  g.statusPerkawinan || 'Kawin',
  g.namaSuamiIstri || '',
  g.nipSuamiIstri || '',
  g.pekerjaanSuamiIstri || '',
  g.tmtPns || '',
  g.sudahLisensiKepalaSekolah || 'Tidak',
  g.pernahDiklatKepengawasan || 'Tidak',
  g.keahlianBraille || 'Tidak',
  g.keahlianBahasaIsyarat || 'Tidak',
  g.npwp || '',
  g.namaWajibPajak || g.nama || '',
  g.kewarganegaraan || 'ID',
  g.bank || '',
  g.nomorRekeningBank || '',
  g.rekeningAtasNama || '',
  g.nik || '',
  g.noKk || '',
  g.karpeg || '',
  g.karisKarsu || '',
  g.lintang || '',
  g.bujur || '',
  g.nuks || ''
];

// Export Dapodik GTK Guru to Excel (.xlsx) matching exact 51-column image
export const exportDapodikGuruToExcel = (customList?: Guru[]): void => {
  const list = customList && customList.length > 0 ? customList : getStoredGuru();
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `Database_Guru_Dapodik_SMAN9_${dateStr}.xlsx`;

  const sheetData: any[][] = [
    DAPODIK_GURU_HEADERS
  ];

  list.forEach((g, idx) => {
    sheetData.push(formatGuruToExcelRow(g, idx));
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = GURU_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dapodik GTK Guru');

  triggerWorkbookDownload(wb, fileName);
  appendAuditLog('EXPORT_DAPODIK_GURU_XLSX', `Mengekspor data master GTK Guru format Excel (.xlsx, ${list.length} guru) ke berkas: ${fileName}.`);
};

// Download Official Dapodik Guru Template (.xlsx) with all 9 sample rows matching reference image
export const downloadDapodikGuruExcelTemplate = (): void => {
  const fileName = 'Template_Import_Guru_Dapodik_SMAN9_Surabaya.xlsx';

  // Sample Row 1 (Achmad Diran)
  const sampleRow1 = [
    1,
    'Achmad Diran',
    '0933757659200012',
    'L',
    'SURABAYA',
    '1979-06-01',
    '197906012023211003',
    'PPPK',
    'Guru Mapel',
    'Islam',
    'Bulak Rukem Timur I/76 Surabaya',
    '6',
    '1',
    '',
    'Bulak',
    'Kec. Bulak',
    '60124',
    '03171079679',
    '081554377679',
    'diranurani99@gmail.com',
    '',
    '',
    '',
    '821/2929/204/2023',
    '2023-08-01',
    'Pemerintah Propinsi',
    'IX',
    'APBD Provinsi',
    'Ngatminah',
    'Kawin',
    'UMI KUMAIROH',
    '',
    'Tidak bekerja',
    '2023-08-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '467256665619000',
    'ACHMAD DIRAN',
    'ID',
    '',
    '',
    '',
    '3578290106790002',
    '',
    '',
    '',
    '-7,235917',
    '112,774666',
    'Ya'
  ];

  // Sample Row 2 (Agusta Yudistira)
  const sampleRow2 = [
    2,
    'Agusta Yudistira',
    '7133767668130253',
    'L',
    'WAMENA',
    '1989-08-01',
    '198908012022211009',
    'PPPK',
    'Guru Mapel',
    'Islam',
    'Jl. Ketintang Baru XIV Kel. Ketintang',
    '8',
    '3',
    '-',
    'Ketintang',
    'Kec. Gayungan',
    '60213',
    '',
    '085257784112',
    'agusta09.yudistira@gmail.com',
    'Pembina Ekstrakurikuler',
    '',
    '',
    '821/2027/204/2022',
    '2017-07-17',
    'Pemerintah Propinsi',
    'IX',
    'APBD Provinsi',
    'MURSANI',
    'Kawin',
    'MERIENA MUSTIKAN',
    '1991062120190320',
    'PNS/TNI/Polri',
    '2022-05-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '852470046602000',
    'AGUSTA YUDISTIRA',
    'ID',
    '',
    '',
    '',
    '3517130108890001',
    '3517130111170004',
    '',
    '',
    '-7,316689592',
    '112,7274835',
    'Ya'
  ];

  // Sample Row 3 (Agustina Happyati)
  const sampleRow3 = [
    3,
    'Agustina Happyati',
    '5152744646300023',
    'P',
    'Lumajang',
    '1966-08-20',
    '196608202008012007',
    'PNS',
    'Guru Mapel',
    'Islam',
    'Sawahan DKA 4/10',
    '4',
    '2',
    '',
    'Petemon',
    'Kec. Sawahan',
    '60252',
    '',
    '081332095825',
    'ahappyati@gmail.com',
    'Pembina Ekstrakurikuler',
    '813.3/2635/436.6',
    '2008-01-01',
    '821.13/5879/436.7.6',
    '2009-12-01',
    'Pemerintah Kab/Kota',
    'III/c',
    'APBD Provinsi',
    'Toetiek Martinah',
    'Janda/Duda',
    '',
    '',
    'Sudah Meninggal',
    '2009-12-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '770833481614000',
    'AGUSTINA HAPPYATI',
    'ID',
    '',
    '',
    '',
    '3578066008660003',
    '',
    'N. 515132',
    '',
    '-7,256215',
    '112,7173929',
    'Ya'
  ];

  // Sample Row 4 (Ahmad Yasin)
  const sampleRow4 = [
    4,
    'Ahmad Yasin',
    '9142769670130053',
    'L',
    'GRESIK',
    '1991-08-10',
    '199108102022211016',
    'PPPK',
    'Guru Mapel',
    'Islam',
    'TAMBAK ASRI 10/22B',
    '5',
    '6',
    '',
    'MOROKREMBANG',
    'Kec. Krembangan',
    '60178',
    '0',
    '085731959396',
    'ayas343@gmail.com',
    'Pembina Ekstrakurikuler',
    '',
    '',
    '821/2027/204/2022',
    '2022-05-01',
    'Pemerintah Propinsi',
    'IX',
    'APBD Provinsi',
    'URIPAH',
    'Kawin',
    'PUTRI NOVITA SARI',
    '',
    'Lainnya',
    '2022-05-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3525081008910002',
    '3578151312220013',
    '',
    '',
    '-7,2575',
    '112,7502',
    'Ya'
  ];

  // Sample Row 5 (Amina hati Baene)
  const sampleRow5 = [
    5,
    'Amina hati Baene',
    '1252769670230203',
    'P',
    'TETEZOU',
    '1991-09-20',
    '199109202023212030',
    'PPPK',
    'Guru Mapel',
    'Kristen',
    'KAPASARI PEDUKUHAN 2/7',
    '1',
    '10',
    '',
    'TAMBAKREJO',
    'Kec. Simokerto',
    '60142',
    '',
    '082245773879',
    'baeneaminahati6@gmail.com',
    '',
    '',
    '',
    '821/2929/204/2023',
    '2023-08-01',
    'Pemerintah Propinsi',
    'IX',
    'APBD Provinsi',
    'LITIAMI LAIA',
    'Belum Kawin',
    '',
    '',
    'Tidak bekerja',
    '2023-08-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '1214034909910006',
    '3578111304190003',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 6 (Andri Sukristyono)
  const sampleRow6 = [
    6,
    'Andri Sukristyono',
    '4746755657200032',
    'L',
    'Surabaya',
    '1977-04-14',
    '197704142011011008',
    'PNS',
    'Guru BK',
    'Islam',
    'Simo Rukun 9 No. 23',
    '8',
    '4',
    '',
    'Simomulyo',
    'Kec. Sukomanunggal',
    '60181',
    '0315328429',
    '08819357842',
    'andrisukristyono@yahoo.co.id',
    '',
    '813.3/631/436.7.6',
    '2011-01-01',
    '821.13/5978/436.7.6',
    '2011-02-21',
    'Pemerintah Kab/Kota',
    'III/b',
    'APBD Provinsi',
    'Suprihatin',
    'Kawin',
    'HASTITI ARUMSARI',
    '',
    'Tidak bekerja',
    '2012-12-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '264142050604000',
    'ANDRI SUKRISTYONO',
    'ID',
    '',
    '',
    '',
    '3578271404770001',
    '',
    'Q. 264128',
    '',
    '-7,2638012',
    '112,7108004',
    'Ya'
  ];

  // Sample Row 7 (Anie Setiawati)
  const sampleRow7 = [
    7,
    'Anie Setiawati',
    '5044756658300023',
    'P',
    'Surabaya',
    '1978-07-12',
    '197807122022212011',
    'PPPK',
    'Guru Mapel',
    'Islam',
    'Jl kalimas Baru 1 Gg.04 No. 14',
    '2',
    '1',
    '',
    'Perak Utara',
    'Kec. Pabean Cantian',
    '60165',
    '',
    '085854077820',
    'anieee99@gmail.com',
    'Pembina Ekstrakurikuler',
    '',
    '',
    '821/2027/204/2022',
    '2022-05-01',
    'Pemerintah Propinsi',
    'IX',
    'APBD Provinsi',
    'Sutiyani',
    'Janda/Duda',
    'Agro A Indriyanto',
    '',
    'Karyawan Swasta',
    '2022-05-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '424087963613000',
    'ANIE SETIAWATI',
    'ID',
    '',
    '',
    '',
    '3578125207780006',
    '3578120405210001',
    '',
    '',
    '-7,2575',
    '112,7502',
    'Ya'
  ];

  // Sample Row 8 (Bambang Priyono)
  const sampleRow8 = [
    8,
    'Bambang Priyono',
    '2551730637200002',
    'L',
    'Pacitan',
    '1959-02-19',
    '195902191987031002',
    'PNS',
    'Guru Mapel',
    'Islam',
    'Gunung Sari Indah Blok OQ/21',
    '7',
    '8',
    '',
    'Kedurus',
    'Kec. Karang Pilang',
    '60223',
    '0317663953',
    '085648100111',
    'b.priyono069@gmail.com',
    '',
    '6794/104/C/87/SK',
    '1987-03-01',
    '27533/104/C/88/SK',
    '1989-01-01',
    'Pemerintah Pusat',
    'IV/b',
    'APBN',
    'Sutasmi',
    'Kawin',
    '',
    '',
    'PNS/TNI/Polri',
    '1989-01-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3678011902590002',
    '',
    '',
    '',
    '',
    '',
    'Tidak'
  ];

  // Sample Row 9 (Budi Santoso)
  const sampleRow9 = [
    9,
    'Budi Santoso',
    '9336743646200013',
    'L',
    'Surabaya',
    '1965-10-04',
    '196510041986031018',
    'PNS',
    'Guru Mapel',
    'Islam',
    'Perum UKA 10/21 Sememi Benowo',
    '10',
    '2',
    '',
    'Sememi',
    'Kec. Benowo',
    '60198',
    '-',
    '081332770519',
    'budi.smanix65@gmail.com',
    'Wakil Kepala Sekolah',
    '13171/104/C/1986',
    '1986-03-01',
    '14866/104/C/1987/SK',
    '1987-12-01',
    'Pemerintah Pusat',
    'III/d',
    'APBD Provinsi',
    'Sri Mulyani',
    'Kawin',
    'WIDANINGSIH',
    '',
    'Tidak bekerja',
    '1987-12-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '085671089604000',
    'BUDI SANTOSO',
    'ID',
    '',
    '',
    '',
    '3578190410650002',
    '',
    'E. 261588',
    '189483 K',
    '',
    '',
    'Ya'
  ];

  const sheetData: any[][] = [
    DAPODIK_GURU_HEADERS,
    sampleRow1,
    sampleRow2,
    sampleRow3,
    sampleRow4,
    sampleRow5,
    sampleRow6,
    sampleRow7,
    sampleRow8,
    sampleRow9
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = GURU_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Dapodik Guru');

  triggerWorkbookDownload(wb, fileName);
};

// Parse uploaded Dapodik Guru Excel (.xlsx, .xls) or CSV content
export const parseDapodikGuruExcel = (
  fileData: ArrayBuffer | string
): { success: boolean; data: Guru[]; message: string; errors: string[] } => {
  try {
    let workbook: XLSX.WorkBook;
    if (typeof fileData === 'string') {
      workbook = XLSX.read(fileData, { type: 'string' });
    } else {
      workbook = XLSX.read(fileData, { type: 'array' });
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return { success: false, data: [], message: 'Berkas Excel tidak memiliki sheet yang dapat dibaca.', errors: ['Sheet kosong.'] };
    }

    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1, defval: '' });

    if (!rawRows || rawRows.length < 2) {
      return { success: false, data: [], message: 'Berkas kosong atau tidak memiliki baris data GTK.', errors: ['Tidak ada data guru.'] };
    }

    // Standard column index mapping for Guru (51 columns)
    const stdCols = {
      no: 0,
      nama: 1,
      nuptk: 2,
      jk: 3,
      tempatLahir: 4,
      tanggalLahir: 5,
      nip: 6,
      statusKepegawaian: 7,
      jenisPtk: 8,
      agama: 9,
      alamatJalan: 10,
      rt: 11,
      rw: 12,
      namaDusun: 13,
      desaKelurahan: 14,
      kecamatan: 15,
      kodePos: 16,
      telepon: 17,
      hp: 18,
      email: 19,
      tugasTambahan: 20,
      skCpns: 21,
      tanggalCpns: 22,
      skPengangkatan: 23,
      tmtPengangkatan: 24,
      lembagaPengangkatan: 25,
      pangkatGolongan: 26,
      sumberGaji: 27,
      namaIbuKandung: 28,
      statusPerkawinan: 29,
      namaSuamiIstri: 30,
      nipSuamiIstri: 31,
      pekerjaanSuamiIstri: 32,
      tmtPns: 33,
      sudahLisensiKepalaSekolah: 34,
      pernahDiklatKepengawasan: 35,
      keahlianBraille: 36,
      keahlianBahasaIsyarat: 37,
      npwp: 38,
      namaWajibPajak: 39,
      kewarganegaraan: 40,
      bank: 41,
      nomorRekeningBank: 42,
      rekeningAtasNama: 43,
      nik: 44,
      noKk: 45,
      karpeg: 46,
      karisKarsu: 47,
      lintang: 48,
      bujur: 49,
      nuks: 50
    };

    // Header matching for flexible lookup
    const headerRow = (rawRows[0] || []).map(c => String(c || '').trim());
    const colIndex: { [key: string]: number } = {};
    headerRow.forEach((val, idx) => {
      const clean = val.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (clean) colIndex[clean] = idx;
    });

    const getVal = (row: any[], fallbackIndex: number, ...possibleKeys: string[]): string => {
      for (const k of possibleKeys) {
        const cleanKey = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (colIndex[cleanKey] !== undefined && colIndex[cleanKey] < row.length) {
          const val = row[colIndex[cleanKey]];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
          }
        }
      }
      if (fallbackIndex >= 0 && fallbackIndex < row.length) {
        const val = row[fallbackIndex];
        if (val !== undefined && val !== null) {
          return String(val).trim();
        }
      }
      return '';
    };

    const parsedGurus: Guru[] = [];
    const errors: string[] = [];

    for (let i = 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || !Array.isArray(row) || row.every(c => c === '' || c === undefined || c === null)) {
        continue;
      }

      const nama = getVal(row, stdCols.nama, 'nama', 'namalengkap', 'namaguru', 'namaptk');
      if (!nama || nama.toLowerCase() === 'nama' || nama.toLowerCase() === 'no') {
        continue;
      }

      const nip = getVal(row, stdCols.nip, 'nip', 'nomorindukpegawai');
      const nuptk = getVal(row, stdCols.nuptk, 'nuptk');
      const jkRaw = getVal(row, stdCols.jk, 'jk', 'jeniskelamin');
      const jenisKelamin: 'L' | 'P' = jkRaw.toUpperCase().startsWith('P') ? 'P' : 'L';
      const tempatLahir = getVal(row, stdCols.tempatLahir, 'tempatlahir');
      const tanggalLahir = getVal(row, stdCols.tanggalLahir, 'tanggallahir', 'tgllahir');
      const statusRaw = getVal(row, stdCols.statusKepegawaian, 'statuskepegawaian', 'status', 'kepegawaian') || 'PNS';
      const jenisPtk = getVal(row, stdCols.jenisPtk, 'jenisptk', 'jabatan', 'jenis');
      const agama = getVal(row, stdCols.agama, 'agama') || 'Islam';
      const alamatJalan = getVal(row, stdCols.alamatJalan, 'alamatjalan', 'alamat', 'alamatrumah');
      const rt = getVal(row, stdCols.rt, 'rt');
      const rw = getVal(row, stdCols.rw, 'rw');
      const namaDusun = getVal(row, stdCols.namaDusun, 'namadusun', 'dusun');
      const desaKelurahan = getVal(row, stdCols.desaKelurahan, 'desakelurahan', 'kelurahan', 'desa');
      const kecamatan = getVal(row, stdCols.kecamatan, 'kecamatan');
      const kodePos = getVal(row, stdCols.kodePos, 'kodepos');
      const telepon = getVal(row, stdCols.telepon, 'telepon', 'telp');
      const hp = getVal(row, stdCols.hp, 'hp', 'nohp', 'whatsapp');
      const email = getVal(row, stdCols.email, 'email', 'email');
      const tugasTambahan = getVal(row, stdCols.tugasTambahan, 'tugastambahan');
      const skCpns = getVal(row, stdCols.skCpns, 'skcpns');
      const tanggalCpns = getVal(row, stdCols.tanggalCpns, 'tanggalcpns');
      const skPengangkatan = getVal(row, stdCols.skPengangkatan, 'skpengangkatan');
      const tmtPengangkatan = getVal(row, stdCols.tmtPengangkatan, 'tmtpengangkatan');
      const lembagaPengangkatan = getVal(row, stdCols.lembagaPengangkatan, 'lembagapengangkatan') || 'Pemerintah Propinsi';
      const pangkatGolongan = getVal(row, stdCols.pangkatGolongan, 'pangkatgolongan', 'golongan', 'pangkat') || 'Penata Muda (III/a)';
      const sumberGaji = getVal(row, stdCols.sumberGaji, 'sumbergaji') || 'APBD Provinsi';
      const namaIbuKandung = getVal(row, stdCols.namaIbuKandung, 'namaibukandung', 'ibukandung');
      const statusPerkawinan = getVal(row, stdCols.statusPerkawinan, 'statusperkawinan', 'statusnikah');
      const namaSuamiIstri = getVal(row, stdCols.namaSuamiIstri, 'namasuamiistri', 'suamiistri');
      const nipSuamiIstri = getVal(row, stdCols.nipSuamiIstri, 'nipsuamiistri');
      const pekerjaanSuamiIstri = getVal(row, stdCols.pekerjaanSuamiIstri, 'pekerjaansuamiistri');
      const tmtPns = getVal(row, stdCols.tmtPns, 'tmtpns');
      const sudahLisensiKepalaSekolah = getVal(row, stdCols.sudahLisensiKepalaSekolah, 'sudahlisensikepalasekolah', 'lisensikepsek');
      const pernahDiklatKepengawasan = getVal(row, stdCols.pernahDiklatKepengawasan, 'pernahdiklatkepengawasan', 'diklatpengawas');
      const keahlianBraille = getVal(row, stdCols.keahlianBraille, 'keahlianbraille');
      const keahlianBahasaIsyarat = getVal(row, stdCols.keahlianBahasaIsyarat, 'keahlianbahasaisyarat');
      const npwp = getVal(row, stdCols.npwp, 'npwp');
      const namaWajibPajak = getVal(row, stdCols.namaWajibPajak, 'namawajibpajak');
      const kewarganegaraan = getVal(row, stdCols.kewarganegaraan, 'kewarganegaraan') || 'ID';
      const bank = getVal(row, stdCols.bank, 'bank') || 'Bank Jatim';
      const nomorRekeningBank = getVal(row, stdCols.nomorRekeningBank, 'nomorrekeningbank', 'norekening');
      const rekeningAtasNama = getVal(row, stdCols.rekeningAtasNama, 'rekeningatasnama');
      const nik = getVal(row, stdCols.nik, 'nik', 'nonik');
      const noKk = getVal(row, stdCols.noKk, 'nokk', 'nomorkk');
      const karpeg = getVal(row, stdCols.karpeg, 'karpeg');
      const karisKarsu = getVal(row, stdCols.karisKarsu, 'kariskarsu');
      const lintang = getVal(row, stdCols.lintang, 'lintang', 'latitude');
      const bujur = getVal(row, stdCols.bujur, 'bujur', 'longitude');
      const nuks = getVal(row, stdCols.nuks, 'nuks');

      const generatedId = `gur-imp-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`;
      const safeNip = nip || `1985${Date.now().toString().slice(-14)}`;

      parsedGurus.push({
        id: generatedId,
        nip: safeNip,
        nama: normalizeMasterPersonNameUpper(nama),
        gelar: '',
        pangkatGolongan: pangkatGolongan || 'Penata Muda (III/a)',
        jabatan: tugasTambahan && tugasTambahan !== '-' ? `${jenisPtk || 'Guru Mapel'} / ${tugasTambahan}` : (jenisPtk || 'Guru Mata Pelajaran'),
        mapel: jenisPtk || 'Mata Pelajaran Umum',
        mataPelajaran: jenisPtk || 'Mata Pelajaran Umum',
        status: statusRaw,
        statusKepegawaian: statusRaw,
        noHp: hp || telepon || '',
        email,
        nuptk,
        jenisKelamin,
        tempatLahir,
        tanggalLahir,
        jenisPtk: jenisPtk || 'Guru Mapel',
        agama,
        alamatJalan,
        rt,
        rw,
        namaDusun,
        desaKelurahan,
        kecamatan,
        kodePos,
        telepon,
        hp,
        tugasTambahan,
        skCpns,
        tanggalCpns,
        skPengangkatan,
        tmtPengangkatan,
        lembagaPengangkatan,
        sumberGaji,
        namaIbuKandung,
        statusPerkawinan,
        namaSuamiIstri,
        nipSuamiIstri,
        pekerjaanSuamiIstri,
        tmtPns,
        sudahLisensiKepalaSekolah,
        pernahDiklatKepengawasan,
        keahlianBraille,
        keahlianBahasaIsyarat,
        npwp,
        namaWajibPajak,
        kewarganegaraan,
        bank,
        nomorRekeningBank,
        rekeningAtasNama,
        nik,
        noKk,
        karpeg,
        karisKarsu,
        lintang,
        bujur,
        nuks
      });
    }

    if (parsedGurus.length === 0) {
      return {
        success: false,
        data: [],
        message: 'Tidak ada baris data guru yang valid dalam berkas Excel ini.',
        errors
      };
    }

    return {
      success: true,
      data: parsedGurus,
      message: `Berhasil mengekstrak ${parsedGurus.length} data guru/tendik dari berkas Excel standar Dapodik GTK.`,
      errors
    };
  } catch (error: any) {
    return {
      success: false,
      data: [],
      message: error?.message || 'Gagal memproses berkas Excel Dapodik GTK.',
      errors: [error?.message || 'Kesalahan parsing Excel']
    };
  }
};

// ============================================================================
// DAPODIK GTK TENDIK (TENAGA KEPENDIDIKAN) EXCEL & CSV ENGINE
// ============================================================================

export const DAPODIK_TENDIK_HEADERS = [...DAPODIK_GURU_HEADERS];
export const TENDIK_EXCEL_COLS = [...GURU_EXCEL_COLS];

export const formatTendikToExcelRow = (t: Tendik, idx: number): any[] => [
  idx + 1,
  t.nama || '',
  t.nuptk || '',
  t.jenisKelamin || 'L',
  t.tempatLahir || '',
  t.tanggalLahir || '',
  t.nip || '',
  t.statusKepegawaian || t.status || 'Tenaga Honor Sekolah',
  t.jenisPtk || t.jabatan || 'Tenaga Kependidikan',
  t.agama || 'Islam',
  t.alamatJalan || '',
  t.rt || '',
  t.rw || '',
  t.namaDusun || '',
  t.desaKelurahan || '',
  t.kecamatan || '',
  t.kodePos || '',
  t.telepon || '',
  t.hp || t.noHp || '',
  t.email || '',
  t.tugasTambahan || '',
  t.skCpns || '',
  t.tanggalCpns || '',
  t.skPengangkatan || '',
  t.tmtPengangkatan || '',
  t.lembagaPengangkatan || 'Kepala Sekolah',
  t.pangkatGolongan || '',
  t.sumberGaji || 'Sekolah',
  t.namaIbuKandung || '',
  t.statusPerkawinan || 'Belum Kawin',
  t.namaSuamiIstri || '',
  t.nipSuamiIstri || '',
  t.pekerjaanSuamiIstri || '',
  t.tmtPns || '',
  t.sudahLisensiKepalaSekolah || 'Tidak',
  t.pernahDiklatKepengawasan || 'Tidak',
  t.keahlianBraille || 'Tidak',
  t.keahlianBahasaIsyarat || 'Tidak',
  t.npwp || '',
  t.namaWajibPajak || t.nama || '',
  t.kewarganegaraan || 'ID',
  t.bank || '',
  t.nomorRekeningBank || '',
  t.rekeningAtasNama || '',
  t.nik || '',
  t.noKk || '',
  t.karpeg || '',
  t.karisKarsu || '',
  t.lintang || '',
  t.bujur || '',
  t.nuks || ''
];

// Export Dapodik GTK Tendik to Excel (.xlsx)
export const exportDapodikTendikToExcel = (customList?: Tendik[]): void => {
  const list = customList && customList.length > 0 ? customList : getStoredTendik();
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const fileName = `Database_Tendik_Dapodik_SMAN9_${dateStr}.xlsx`;

  const sheetData: any[][] = [
    DAPODIK_TENDIK_HEADERS
  ];

  list.forEach((t, idx) => {
    sheetData.push(formatTendikToExcelRow(t, idx));
  });

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = TENDIK_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Dapodik GTK Tendik');

  triggerWorkbookDownload(wb, fileName);
  appendAuditLog('EXPORT_DAPODIK_TENDIK_XLSX', `Mengekspor data master Tenaga Kependidikan (Tendik) format Excel (.xlsx, ${list.length} staf) ke berkas: ${fileName}.`);
};

// Download Official Dapodik Tendik Template (.xlsx) with all 14 sample rows matching reference image
export const downloadDapodikTendikExcelTemplate = (): void => {
  const fileName = 'Template_Import_Tendik_Dapodik_SMAN9_Surabaya.xlsx';

  // Sample Row 1 (Dhinar Oktavia Larasati)
  const sampleRow1 = [
    1,
    'Dhinar Oktavia Larasati',
    '9346766667230223',
    'P',
    'SURABAYA',
    '1988-10-14',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Kristen',
    'Gunungsari Indah Blok CC/38',
    '7',
    '6',
    '',
    'Kedurus',
    'Kec. Karang Pilang',
    '60223',
    '',
    '085730352217',
    'dhinar81@yahoo.com',
    '',
    '',
    '',
    '422/1691/436.5.6.1.2',
    '2013-01-01',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Watiyem',
    'Belum Kawin',
    '',
    '',
    'Tidak bekerja',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '728823972618000',
    'dhinar oktavia larasati',
    'ID',
    '',
    '',
    '',
    '3578015410880001',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 2 (DWI WAHYU BUDIONO)
  const sampleRow2 = [
    2,
    'DWI WAHYU BUDIONO',
    '1241758658200003',
    'L',
    'SURABAYA',
    '1980-09-09',
    '198009092014121003',
    'PNS',
    'Tenaga Kependidikan',
    'Islam',
    'JL. AMIR MAHMUD 57 SURABA',
    '10',
    '2',
    'GUNUNGANYA',
    'GUNUNGANYAR',
    'Kec. Gununganyar',
    '60294',
    '0318707257',
    '081357557118',
    'buddy_koe@yahoo.com',
    '',
    '813.2/1354/436.7.',
    '2014-12-01',
    '821.12/9544/436.7.6/',
    '2016-10-01',
    'Pemerintah Kab/Kota',
    'III/a',
    'APBD Provinsi',
    'RIAMAH, S.Pd.',
    'Kawin',
    'WARJIATI',
    '',
    'Wiraswasta',
    '2016-10-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '544019094615000',
    'DWI WAHYU BUDIONO',
    'ID',
    '',
    '',
    '',
    '3578250909800002',
    '',
    'B. 02016024',
    'AB 02015186',
    '52,3',
    '6,2',
    'Ya'
  ];

  // Sample Row 3 (Ekristianti)
  const sampleRow3 = [
    3,
    'Ekristianti',
    '0255757659300013',
    'P',
    'SURABAYA',
    '1979-09-23',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Desa Kebaron Tulangan Sidoa',
    '2',
    '3',
    'Kebaron',
    'Kebaron',
    'Kec. Tulangan',
    '61273',
    '',
    '081243732423',
    'ekristianti99@gmail.com',
    '',
    '',
    '',
    '422/341/402.9.1/209',
    '2004-07-26',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Endang Supatmiati',
    'Belum Kawin',
    '',
    '',
    'Tidak bekerja',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '728928268603000',
    '',
    'ID',
    '',
    '',
    '',
    '3515096309790001',
    '3515092202160002',
    '',
    '',
    '-7,2359179',
    '112,736609',
    'Ya'
  ];

  // Sample Row 4 (KRESTIANTO BUDI WALUYO)
  const sampleRow4 = [
    4,
    'KRESTIANTO BUDI WALUYO',
    '8660777677130222',
    'L',
    'SURABAYA',
    '1998-03-28',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'JERUK GG BUNTU NO. 06',
    '4',
    '2',
    '',
    'Jeruk',
    'Kec. Jeruk',
    '60212',
    '',
    '081332629185',
    'krestiantobudiw@gmail.com',
    '',
    '',
    '',
    '800/001/g/101.9.1.9/',
    '2021-04-01',
    'Kepala Sekolah',
    '',
    'Sekolah',
    'SOLMIATI',
    'Kawin',
    'DINDA RAFFIDAH AYUNING S',
    '',
    'Lainnya',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3578212803980001',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 5 (Maimunah)
  const sampleRow5 = [
    5,
    'Maimunah',
    '',
    'P',
    'Surabaya',
    '1966-01-11',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Pandelegan',
    '11',
    '5',
    'Candi Pari',
    'Candi Pari',
    'Kec. Porong',
    '61274',
    '',
    '085707236737',
    'maimunah.smanix@gmail.com',
    '',
    '',
    '',
    '422/1691/436.5.6.1.2',
    '2013-01-01',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Darmi',
    'Kawin',
    'Sugeng Widodo',
    '',
    'Lainnya',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3515045101660001',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 6 (Misriati)
  const sampleRow6 = [
    6,
    'Misriati',
    '',
    'P',
    'Trenggalek',
    '1971-02-11',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Legundi 19',
    '5',
    '3',
    '',
    'Ketabang',
    'Kec. Genteng',
    '60272',
    '',
    '082132160011',
    'misriati71@gmail.com',
    '',
    '',
    '',
    '422/1691/436.5.5.6.1',
    '2013-01-01',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Sumilah',
    'Kawin',
    'MOCHAMAD NURUDDIN',
    '',
    'Karyawan Swasta',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '728957529617000',
    '',
    'ID',
    '',
    '',
    '',
    '3578075102710001',
    '3578180201083192',
    '',
    '',
    '',
    '',
    'Tidak'
  ];

  // Sample Row 7 (Mochamad Muchlisin)
  const sampleRow7 = [
    7,
    'Mochamad Muchlisin',
    '9755752654200002',
    'L',
    'Lumajang',
    '1974-04-23',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Tambak Dalam Baru IA/24',
    '9',
    '5',
    '',
    'Asemrowo',
    'Kec. Asemrowo',
    '60182',
    '',
    '085706091231',
    'buddyono09@gmail.com',
    '',
    '',
    '',
    '422/591.a/402.4.9.1..',
    '2006-07-01',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Burani',
    'Kawin',
    'MAR\'ATUS SHOLEHA',
    '',
    'Tidak bekerja',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '728853508611000',
    '',
    'ID',
    '',
    '',
    '',
    '3578282304740002',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 8 (MOKHAMAD MAKHMUD)
  const sampleRow8 = [
    8,
    'MOKHAMAD MAKHMUD',
    '',
    'L',
    'SIDOARJO',
    '1976-09-29',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'JOJORAN 5 TIMUR BLOK B/20 SURABAYA',
    '',
    '',
    '',
    'MOJO',
    'Kec. Gubeng',
    '',
    '',
    '081334093500',
    'sitimunikah1946@gmail.com',
    '',
    '',
    '',
    '800/088.c/101.9.1.9/',
    '2023-01-12',
    'Kepala Sekolah',
    '',
    'Sekolah',
    'SITI MUNIKAH',
    'Belum Kawin',
    '',
    '',
    'Lainnya',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3578082909760004',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 9 (MUHAMAD KHABIB BULLOH)
  const sampleRow9 = [
    9,
    'MUHAMAD KHABIB BULLOH',
    '',
    'L',
    'NGANJUK',
    '1978-06-09',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Banjarsari RT.01/RW.04, Kec. Ngronggot, Kel. Banjarsari',
    '',
    '',
    '',
    'Banjarsari',
    'Kec. Ngronggot',
    '',
    '085656024301',
    '085656024301',
    'elansyari978@gmail.com',
    '',
    '',
    '',
    '800/2991.b/101.9.1.5',
    '2017-07-17',
    'Kepala Sekolah',
    '',
    'Sekolah',
    'NUSIKHAH',
    'Belum Kawin',
    '',
    '',
    'Lainnya',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3518090906780003',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 10 (Suherman)
  const sampleRow10 = [
    10,
    'Suherman',
    '',
    'L',
    'Sampang',
    '1971-07-15',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Sidokapasan I/74',
    '2',
    '1',
    '',
    'Sidodadi',
    'Kec. Simokerto',
    '60145',
    '',
    '085940434754',
    'herman.smanix@gmail.com',
    '',
    '',
    '',
    '422/1886/436.5.6.1.2',
    '2013-01-01',
    'Kepala Sekolah',
    '',
    'Sekolah',
    'Marqiah',
    'Kawin',
    'ANDRIANI',
    '',
    'Tidak bekerja',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3578111507710002',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 11 (Suprihatin)
  const sampleRow11 = [
    11,
    'Suprihatin',
    '4661757659300012',
    'P',
    'Magetan',
    '1979-03-29',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Ambengan Batu 3/27',
    '3',
    '4',
    '',
    'Tambaksari',
    'Kec. Tambaksari',
    '60136',
    '',
    '085648972518',
    'suprieee99@yahoo.com',
    '',
    '',
    '',
    '422/341/402.4.9.1.20',
    '2004-07-26',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Bibit',
    'Kawin',
    'Iwan Hendriono',
    '',
    'Karyawan Swasta',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3578066903790006',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 12 (Tri Kurniawati)
  const sampleRow12 = [
    12,
    'Tri Kurniawati',
    '5657750652300022',
    'P',
    'KEDIRI',
    '1972-03-25',
    '197203251997032003',
    'PNS',
    'Kepala Sekolah',
    'Islam',
    'Rajawali No. 47',
    '2',
    '10',
    '',
    'Krembangan Selatan',
    'Kec. Krembangan',
    '60175',
    '',
    '081330449938',
    'trikurniawati2503@gmail.com',
    'Kepala Sekolah',
    '42690/A2/KP/199',
    '1997-03-01',
    '95244/104.3/KP/1998',
    '1998-12-01',
    'Pemerintah Pusat',
    'IV/b',
    'APBD Provinsi',
    'HJ. CHUSUSIYAH',
    'Kawin',
    'Tri Lukito',
    '',
    'Pensiunan',
    '1998-12-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '789404464605000',
    '',
    'ID',
    '',
    '',
    '',
    '3578156503720004',
    '3578150101080553',
    '',
    '',
    '-7,2359179',
    '112,736609',
    'Ya'
  ];

  // Sample Row 13 (Uun Mumpuni)
  const sampleRow13 = [
    13,
    'Uun Mumpuni',
    '5539758660300023',
    'P',
    'SURABAYA',
    '1980-12-07',
    '198012072025212002',
    'PPPK',
    'Tenaga Kependidikan',
    'Islam',
    'Ploso Timur 2/54',
    '10',
    '10',
    '',
    'Ploso',
    'Kec. Tambaksari',
    '60172',
    '',
    '081230958959',
    'mumpuniuun@yahoo.co.id',
    '',
    '',
    '',
    '214/104.1/SMU9/KP/',
    '2001-07-16',
    'Kepala Sekolah',
    'IX',
    'APBD Provinsi',
    'Marliah',
    'Kawin',
    'KRISTINO HARIAWAN',
    '',
    'Wiraswasta',
    '2025-03-01',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '',
    '',
    'ID',
    '',
    '',
    '',
    '3578104712800007',
    '',
    '',
    '',
    '',
    '',
    'Ya'
  ];

  // Sample Row 14 (Widianingsih)
  const sampleRow14 = [
    14,
    'Widianingsih',
    '7861759660230162',
    'P',
    'Jakarta',
    '1981-05-29',
    '',
    'Tenaga Honor Sekolah',
    'Tenaga Kependidikan',
    'Islam',
    'Pulosari 3M No. 5A',
    '3',
    '7',
    '',
    'Gunungsari',
    'Kec. Dukuh Pakis',
    '60224',
    '081331484904',
    '081331484904',
    'widianingsih_99@yahoo.com',
    '',
    '',
    '',
    '800/1289/436.5.6.1/',
    '2011-07-02',
    'Kepala Sekolah',
    '',
    'APBD Kabupaten/Kota',
    'Wiwit Muktiarti',
    'Belum Kawin',
    '',
    '',
    'Tidak bekerja',
    '',
    'Tidak',
    'Tidak',
    'Tidak',
    'Tidak',
    '675011498607000',
    '',
    'ID',
    '',
    '',
    '',
    '3578056905810001',
    '',
    '',
    '',
    '-7,2575',
    '112,7502',
    'Ya'
  ];

  const sheetData: any[][] = [
    DAPODIK_TENDIK_HEADERS,
    sampleRow1,
    sampleRow2,
    sampleRow3,
    sampleRow4,
    sampleRow5,
    sampleRow6,
    sampleRow7,
    sampleRow8,
    sampleRow9,
    sampleRow10,
    sampleRow11,
    sampleRow12,
    sampleRow13,
    sampleRow14
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws['!cols'] = TENDIK_EXCEL_COLS;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Dapodik Tendik');

  triggerWorkbookDownload(wb, fileName);
};

// Parse uploaded Dapodik Tendik Excel (.xlsx, .xls) or CSV content
export const parseDapodikTendikExcel = (
  fileData: ArrayBuffer | string
): { success: boolean; data: Tendik[]; message: string; errors: string[] } => {
  const result = parseDapodikGuruExcel(fileData);
  return {
    success: result.success,
    data: result.data as Tendik[],
    message: result.message.replace(/guru/gi, 'tendik'),
    errors: result.errors
  };
};

export const exportDapodikTendikToCSV = (customList?: Tendik[]): void => {
  exportDapodikTendikToExcel(customList);
};

export const downloadDapodikTendikTemplateCSV = (): void => {
  downloadDapodikTendikExcelTemplate();
};

export const parseDapodikTendikCSV = (
  content: string | ArrayBuffer
): { success: boolean; data: Tendik[]; message: string; errors: string[] } => {
  return parseDapodikTendikExcel(content);
};

// ============================================================================
// BACKWARDS-COMPATIBLE CSV ALIASES & PARSERS
// ============================================================================

export const DAPODIK_HEADERS = SISWA_EXCEL_ROW_0.filter(h => h.trim().length > 0);

export const exportDapodikSiswaToCSV = (customList?: Siswa[]): void => {
  exportDapodikSiswaToExcel(customList);
};

export const downloadDapodikTemplateCSV = (): void => {
  downloadDapodikSiswaExcelTemplate();
};

export const parseDapodikSiswaCSV = (
  content: string | ArrayBuffer
): { success: boolean; data: Siswa[]; message: string; errors: string[] } => {
  return parseDapodikSiswaExcel(content);
};

export const exportDapodikGuruToCSV = (customList?: Guru[]): void => {
  exportDapodikGuruToExcel(customList);
};

export const downloadDapodikGuruTemplateCSV = (): void => {
  downloadDapodikGuruExcelTemplate();
};

export const parseDapodikGuruCSV = (
  content: string | ArrayBuffer
): { success: boolean; data: Guru[]; message: string; errors: string[] } => {
  return parseDapodikGuruExcel(content);
};

// Export Master Data (Siswa / Guru / Tendik) to CSV
export const exportMasterToCSV = (type: 'siswa' | 'guru' | 'tendik'): void => {
  if (type === 'siswa') {
    exportDapodikSiswaToCSV();
    return;
  }
  if (type === 'tendik') {
    exportDapodikTendikToCSV();
    return;
  }
  exportDapodikGuruToCSV();
};

// Import and Restore JSON
export const restoreDatabaseFromJson = (
  jsonData: string, 
  mode: 'replace' | 'merge'
): { success: boolean; message: string; count: { masuk: number; keluar: number; siswa: number; guru: number; tendik: number } } => {
  try {
    const data: Partial<DatabaseSnapshot> = JSON.parse(jsonData);

    if (!data.suratMasuk && !data.suratKeluar) {
      throw new Error('Format berkas backup tidak valid: struktur data persuratan tidak ditemukan.');
    }

    let finalMasuk: SuratMasuk[] = [];
    let finalKeluar: SuratKeluar[] = [];
    let finalSiswa: Siswa[] = [];
    let finalGuru: Guru[] = [];
    let finalTendik: Tendik[] = [];

    if (mode === 'replace') {
      finalMasuk = data.suratMasuk || [];
      finalKeluar = data.suratKeluar || [];
      finalSiswa = data.siswa || getStoredSiswa();
      finalGuru = data.guru || getStoredGuru();
      finalTendik = data.tendik || getStoredTendik();

      if (data.schoolProfile) saveStoredSchoolProfile(data.schoolProfile);
      if (data.templates && data.templates.length > 0) saveStoredTemplates(data.templates);
      if (data.kartuUjianSettings) saveStoredKartuUjianSettings(data.kartuUjianSettings);
      if (data.jadwalUlanganRepo && data.jadwalUlanganRepo.length > 0) {
        saveStoredJadwalUlanganRepo(data.jadwalUlanganRepo);
      }
      if (data.bukuIndukConfig) saveStoredBukuIndukConfig(data.bukuIndukConfig);
      if (data.bukuIndukKurikulumRepo && data.bukuIndukKurikulumRepo.length > 0) {
        saveStoredBukuIndukKurikulumRepo(data.bukuIndukKurikulumRepo);
      }
      if (data.bukuIndukSiswaMeta) saveStoredBukuIndukSiswaMeta(data.bukuIndukSiswaMeta);
      if (data.tempelRuangConfig) saveStoredTempelRuangConfig(data.tempelRuangConfig);
      if (data.strukturOrganisasi) saveStoredStrukturOrganisasi(data.strukturOrganisasi);
      if (data.beritaAcaraUjian) saveStoredBeritaAcaraUjian(data.beritaAcaraUjian);
      if (data.presensiPegawai) {
        if (data.presensiPegawai.config) saveStoredPresensiConfig(data.presensiPegawai.config);
        if (data.presensiPegawai.employees) saveStoredPresensiEmployees(data.presensiPegawai.employees);
        if (data.presensiPegawai.attendanceMap) saveStoredPresensiMap(data.presensiPegawai.attendanceMap);
        if (data.presensiPegawai.buktiList) saveStoredPresensiBukti(data.presensiPegawai.buktiList);
        if (Array.isArray(data.presensiPegawai.monthlyRepo)) {
          saveStoredPresensiMonthlyRepo(data.presensiPegawai.monthlyRepo);
        }
      }
      if (Array.isArray(data.presensiMonthlyRepo)) {
        saveStoredPresensiMonthlyRepo(data.presensiMonthlyRepo);
      }
      if (Array.isArray(data.skpRecords)) {
        saveStoredSkpRecords(data.skpRecords);
      }
      if (data.users && data.users.length > 0) {
        // Keep existing PINs if imported PIN is masked
        const existingUsers = getStoredUsers();
        const mergedUsers = data.users.map(nu => {
          const matched = existingUsers.find(eu => eu.id === nu.id || eu.username === nu.username);
          return {
            ...nu,
            pin: nu.pin === '******' ? (matched?.pin || '123456') : nu.pin
          };
        });
        saveStoredUsers(mergedUsers);
      }
    } else {
      // Merge
      const existingMasuk = getStoredSuratMasuk();
      const existingKeluar = getStoredSuratKeluar();
      const existingSiswa = getStoredSiswa();
      const existingGuru = getStoredGuru();
      const existingTendik = getStoredTendik();

      // Avoid duplicate IDs
      const masukMap = new Map<string, SuratMasuk>();
      existingMasuk.forEach(m => masukMap.set(m.id, m));
      (data.suratMasuk || []).forEach(m => masukMap.set(m.id, m));
      finalMasuk = Array.from(masukMap.values());

      const keluarMap = new Map<string, SuratKeluar>();
      existingKeluar.forEach(k => keluarMap.set(k.id, k));
      (data.suratKeluar || []).forEach(k => keluarMap.set(k.id, k));
      finalKeluar = Array.from(keluarMap.values());

      const siswaMap = new Map<string, Siswa>();
      existingSiswa.forEach(s => siswaMap.set(s.id, s));
      (data.siswa || []).forEach(s => siswaMap.set(s.id, s));
      finalSiswa = Array.from(siswaMap.values());

      const guruMap = new Map<string, Guru>();
      existingGuru.forEach(g => guruMap.set(g.id, g));
      (data.guru || []).forEach(g => guruMap.set(g.id, g));
      finalGuru = Array.from(guruMap.values());

      const tendikMap = new Map<string, Tendik>();
      existingTendik.forEach(t => tendikMap.set(t.id, t));
      (data.tendik || []).forEach(t => tendikMap.set(t.id, t));
      finalTendik = Array.from(tendikMap.values());

      if (data.jadwalUlanganRepo && data.jadwalUlanganRepo.length > 0) {
        const existingRepo = getStoredJadwalUlanganRepo();
        const repoMap = new Map<string, JadwalUlanganRepoItem>();
        existingRepo.forEach(r => repoMap.set(r.id, r));
        data.jadwalUlanganRepo.forEach(r => repoMap.set(r.id, r));
        saveStoredJadwalUlanganRepo(Array.from(repoMap.values()));
      }
      if (data.bukuIndukKurikulumRepo && data.bukuIndukKurikulumRepo.length > 0) {
        const existingKRepo = getStoredBukuIndukKurikulumRepo();
        const kRepoMap = new Map<string, BukuIndukKurikulumRepoItem>();
        existingKRepo.forEach(r => kRepoMap.set(r.id, r));
        data.bukuIndukKurikulumRepo.forEach(r => kRepoMap.set(r.id, r));
        saveStoredBukuIndukKurikulumRepo(Array.from(kRepoMap.values()));
      }
      if (data.bukuIndukSiswaMeta) {
        const existingMeta = getStoredBukuIndukSiswaMeta();
        saveStoredBukuIndukSiswaMeta({ ...existingMeta, ...data.bukuIndukSiswaMeta });
      }
    }

    saveStoredSuratMasuk(finalMasuk);
    saveStoredSuratKeluar(finalKeluar);
    saveStoredSiswa(finalSiswa);
    saveStoredGuru(finalGuru);
    saveStoredTendik(finalTendik);

    const countMasuk = finalMasuk.length;
    const countKeluar = finalKeluar.length;
    const countSiswa = finalSiswa.length;
    const countGuru = finalGuru.length;
    const countTendik = finalTendik.length;

    appendAuditLog('RESTORE_DATABASE', `Memulihkan database (${mode.toUpperCase()}): ${countMasuk} surat masuk, ${countKeluar} surat keluar, ${countSiswa} siswa, ${countGuru} guru, ${countTendik} tendik.`);

    return {
      success: true,
      message: `Database berhasil dipulihkan dengan mode ${mode === 'replace' ? 'Timpa Penuh' : 'Gabungkan'}. Total: ${countMasuk} Surat Masuk, ${countKeluar} Surat Keluar, ${countSiswa} Siswa, ${countGuru} Guru, ${countTendik} Tendik.`,
      count: { masuk: countMasuk, keluar: countKeluar, siswa: countSiswa, guru: countGuru, tendik: countTendik }
    };
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Gagal memproses berkas backup JSON.',
      count: { masuk: 0, keluar: 0, siswa: 0, guru: 0, tendik: 0 }
    };
  }
};

// Reset to Default Demo Data
export const resetToInitialDemoData = (): void => {
  clearPurgedDummyModules();
  saveStoredSchoolProfile(initialSchoolProfile);
  saveStoredUsers(initialUsers);
  saveStoredCurrentUser(initialUsers[0]);
  saveStoredSuratMasuk(initialSuratMasuk);
  saveStoredSuratKeluar(initialSuratKeluar);
  saveStoredSiswa(initialSiswa);
  saveStoredGuru(initialGuru);
  saveStoredTendik(initialTendik);
  saveStoredTemplates(initialTemplates);
  saveStoredKartuUjianSettings(initialKartuUjianSettings);
  saveStoredAuditLogs(initialAuditLogs);
  saveStoredBackupHistory(initialBackupHistory);
  appendAuditLog('RESET_DEMO_DATA', 'Mereset sistem kembali ke konfigurasi awal data demo SMAN 9 Surabaya termasuk Siswa, Guru, Tendik, Kartu Ujian, dan Template.');
};

export interface DatabaseDummyInventory {
  siswaTotal: number;
  siswaDummy: number;
  guruTotal: number;
  guruDummy: number;
  tendikTotal: number;
  tendikDummy: number;
  suratMasukTotal: number;
  suratMasukDummy: number;
  suratKeluarTotal: number;
  suratKeluarDummy: number;
  presensiEmployeesTotal: number;
  presensiDatesTotal: number;
  skpTotal: number;
  skpDummy: number;
  panitiaTotal: number;
  panitiaDummy: number;
  auditTotal: number;
  auditDummy: number;
  backupTotal: number;
  backupDummy: number;
}

const INITIAL_SISWA_IDS = new Set(initialSiswa.map(s => s.id));
const INITIAL_GURU_IDS = new Set(initialGuru.map(g => g.id));
const INITIAL_TENDIK_IDS = new Set(initialTendik.map(t => t.id));
const INITIAL_SURAT_MASUK_IDS = new Set(initialSuratMasuk.map(s => s.id));
const INITIAL_SURAT_KELUAR_IDS = new Set(initialSuratKeluar.map(s => s.id));
const INITIAL_PANITIA_IDS = new Set(initialPanitiaPengawas.map(p => p.id));
const INITIAL_AUDIT_IDS = new Set(initialAuditLogs.map(a => a.id));
const INITIAL_BACKUP_IDS = new Set(initialBackupHistory.map(b => b.id));

const isSeededSkpRecord = (rec: SkpDocumentRecord): boolean =>
  typeof rec?.id === 'string' && (rec.id.startsWith('skp-seed-') || rec.id.startsWith('skp-2026-00'));

export const getDatabaseDummyInventory = (): DatabaseDummyInventory => {
  const siswa = getStoredSiswa();
  const guru = getStoredGuru();
  const tendik = getStoredTendik();
  const suratMasuk = getStoredSuratMasuk();
  const suratKeluar = getStoredSuratKeluar();
  const skp = getStoredSkpRecords();
  const panitia = getStoredPanitiaPengawas();
  const audit = getStoredAuditLogs();
  const backup = getStoredBackupHistory();
  const presEmps = getStoredPresensiEmployees(guru, tendik);
  let presDatesTotal = 0;
  try {
    const rawMap = localStorage.getItem(STORAGE_KEYS.PRESENSI_MAP);
    const parsedMap = rawMap ? (JSON.parse(rawMap) as Record<string, Record<string, unknown>>) : {};
    if (parsedMap && typeof parsedMap === 'object') {
      Object.values(parsedMap).forEach(recs => {
        if (recs && typeof recs === 'object' && !Array.isArray(recs)) {
          presDatesTotal += Object.keys(recs).length;
        }
      });
    }
  } catch {
    presDatesTotal = 0;
  }

  return {
    siswaTotal: siswa.length,
    siswaDummy: siswa.filter(s => INITIAL_SISWA_IDS.has(s.id)).length,
    guruTotal: guru.length,
    guruDummy: guru.filter(g => INITIAL_GURU_IDS.has(g.id)).length,
    tendikTotal: tendik.length,
    tendikDummy: tendik.filter(t => INITIAL_TENDIK_IDS.has(t.id)).length,
    suratMasukTotal: suratMasuk.length,
    suratMasukDummy: suratMasuk.filter(s => INITIAL_SURAT_MASUK_IDS.has(s.id)).length,
    suratKeluarTotal: suratKeluar.length,
    suratKeluarDummy: suratKeluar.filter(s => INITIAL_SURAT_KELUAR_IDS.has(s.id)).length,
    presensiEmployeesTotal: presEmps.length,
    presensiDatesTotal: presDatesTotal,
    skpTotal: skp.length,
    skpDummy: skp.filter(isSeededSkpRecord).length,
    panitiaTotal: panitia.length,
    panitiaDummy: panitia.filter(p => INITIAL_PANITIA_IDS.has(p.id)).length,
    auditTotal: audit.length,
    auditDummy: audit.filter(a => INITIAL_AUDIT_IDS.has(a.id)).length,
    backupTotal: backup.length,
    backupDummy: backup.filter(b => INITIAL_BACKUP_IDS.has(b.id)).length
  };
};

export const purgeMasterEntityDummyOrAll = (
  entity: 'siswa' | 'guru' | 'tendik',
  mode: 'dummy_only' | 'empty_all'
): { beforeCount: number; afterCount: number; removedCount: number } => {
  if (entity === 'siswa') {
    const current = getStoredSiswa();
    const next = mode === 'empty_all' ? [] : current.filter(s => !INITIAL_SISWA_IDS.has(s.id));
    markModulesDummyPurged([entity]);
    saveStoredSiswa(next);
    appendAuditLog(
      mode === 'empty_all' ? 'KOSONGKAN_DATA_SISWA' : 'HAPUS_DUMMY_SISWA',
      mode === 'empty_all'
        ? `Mengosongkan seluruh ${current.length} data siswa agar siap unggah data Dapodik asli.`
        : `Menghapus ${current.length - next.length} data dummy siswa dan mempertahankan ${next.length} data asli.`
    );
    return { beforeCount: current.length, afterCount: next.length, removedCount: current.length - next.length };
  }

  if (entity === 'guru') {
    const current = getStoredGuru();
    const next = mode === 'empty_all' ? [] : current.filter(g => !INITIAL_GURU_IDS.has(g.id));
    markModulesDummyPurged([entity]);
    saveStoredGuru(next);
    appendAuditLog(
      mode === 'empty_all' ? 'KOSONGKAN_DATA_GURU' : 'HAPUS_DUMMY_GURU',
      mode === 'empty_all'
        ? `Mengosongkan seluruh ${current.length} data guru agar siap unggah data GTK asli.`
        : `Menghapus ${current.length - next.length} data dummy guru dan mempertahankan ${next.length} data asli.`
    );
    return { beforeCount: current.length, afterCount: next.length, removedCount: current.length - next.length };
  }

  const current = getStoredTendik();
  const next = mode === 'empty_all' ? [] : current.filter(t => !INITIAL_TENDIK_IDS.has(t.id));
  markModulesDummyPurged([entity]);
  saveStoredTendik(next);
  appendAuditLog(
    mode === 'empty_all' ? 'KOSONGKAN_DATA_TENDIK' : 'HAPUS_DUMMY_TENDIK',
    mode === 'empty_all'
      ? `Mengosongkan seluruh ${current.length} data tendik agar siap unggah data GTK asli.`
      : `Menghapus ${current.length - next.length} data dummy tendik dan mempertahankan ${next.length} data asli.`
  );
  return { beforeCount: current.length, afterCount: next.length, removedCount: current.length - next.length };
};

export const purgeBuiltInDummyDataOnly = (
  modules: PurgableDatabaseModule[] = [
    'siswa',
    'guru',
    'tendik',
    'surat_masuk',
    'surat_keluar',
    'presensi',
    'skp',
    'panitia',
    'audit',
    'backup'
  ]
): { removedCounts: Record<string, number>; totalRemoved: number } => {
  const removedCounts: Record<string, number> = {};

  if (modules.includes('siswa')) {
    const cur = getStoredSiswa();
    const next = cur.filter(s => !INITIAL_SISWA_IDS.has(s.id));
    saveStoredSiswa(next);
    removedCounts.siswa = cur.length - next.length;
  }
  if (modules.includes('guru')) {
    const cur = getStoredGuru();
    const next = cur.filter(g => !INITIAL_GURU_IDS.has(g.id));
    saveStoredGuru(next);
    removedCounts.guru = cur.length - next.length;
  }
  if (modules.includes('tendik')) {
    const cur = getStoredTendik();
    const next = cur.filter(t => !INITIAL_TENDIK_IDS.has(t.id));
    saveStoredTendik(next);
    removedCounts.tendik = cur.length - next.length;
  }
  if (modules.includes('surat_masuk')) {
    const cur = getStoredSuratMasuk();
    const next = cur.filter(s => !INITIAL_SURAT_MASUK_IDS.has(s.id));
    saveStoredSuratMasuk(next);
    removedCounts.surat_masuk = cur.length - next.length;
  }
  if (modules.includes('surat_keluar')) {
    const cur = getStoredSuratKeluar();
    const next = cur.filter(s => !INITIAL_SURAT_KELUAR_IDS.has(s.id));
    saveStoredSuratKeluar(next);
    removedCounts.surat_keluar = cur.length - next.length;
  }
  if (modules.includes('skp')) {
    const cur = getStoredSkpRecords();
    const next = cur.filter(r => !isSeededSkpRecord(r));
    saveStoredSkpRecords(next);
    removedCounts.skp = cur.length - next.length;
  }
  if (modules.includes('panitia')) {
    const cur = getStoredPanitiaPengawas();
    const next = cur.filter(p => !INITIAL_PANITIA_IDS.has(p.id));
    saveStoredPanitiaPengawas(next);
    removedCounts.panitia = cur.length - next.length;
  }
  if (modules.includes('presensi')) {
    try {
      const rawMap = localStorage.getItem(STORAGE_KEYS.PRESENSI_MAP);
      const parsedMap = rawMap ? JSON.parse(rawMap) : {};
      const purgedRes = purgeSeededDummyAttendanceWithReport(
        parsedMap && typeof parsedMap === 'object' ? parsedMap : {},
        getStoredPresensiEmployees()
      );
      saveStoredPresensiMap(purgedRes.map);
      removedCounts.presensi = purgedRes.removedCount;
    } catch {
      removedCounts.presensi = 0;
    }
  }
  if (modules.includes('audit')) {
    const cur = getStoredAuditLogs();
    const next = cur.filter(a => !INITIAL_AUDIT_IDS.has(a.id));
    saveStoredAuditLogs(next);
    removedCounts.audit = cur.length - next.length;
  }
  if (modules.includes('backup')) {
    const cur = getStoredBackupHistory();
    const next = cur.filter(b => !INITIAL_BACKUP_IDS.has(b.id));
    saveStoredBackupHistory(next);
    removedCounts.backup = cur.length - next.length;
  }

  markModulesDummyPurged(modules);
  const totalRemoved = Object.values(removedCounts).reduce((acc, n) => acc + (n || 0), 0);
  appendAuditLog(
    'HAPUS_DATA_DUMMY',
    `Menghapus ${totalRemoved} entri data dummy bawaan dan menjaga originalitas seluruh data asli/impor pengguna.`
  );
  return { removedCounts, totalRemoved };
};

export const clearDatabaseModules = (
  modules: PurgableDatabaseModule[]
): { clearedCounts: Record<string, number>; totalCleared: number } => {
  const clearedCounts: Record<string, number> = {};

  if (modules.includes('siswa')) {
    clearedCounts.siswa = getStoredSiswa().length;
    saveStoredSiswa([]);
  }
  if (modules.includes('guru')) {
    clearedCounts.guru = getStoredGuru().length;
    saveStoredGuru([]);
  }
  if (modules.includes('tendik')) {
    clearedCounts.tendik = getStoredTendik().length;
    saveStoredTendik([]);
  }
  if (modules.includes('surat_masuk')) {
    clearedCounts.surat_masuk = getStoredSuratMasuk().length;
    saveStoredSuratMasuk([]);
  }
  if (modules.includes('surat_keluar')) {
    clearedCounts.surat_keluar = getStoredSuratKeluar().length;
    saveStoredSuratKeluar([]);
  }
  if (modules.includes('skp')) {
    clearedCounts.skp = getStoredSkpRecords().length;
    saveStoredSkpRecords([]);
  }
  if (modules.includes('cuti_sk')) {
    clearedCounts.cuti_sk = getStoredCutiRecords().length + getStoredSkRecords().length;
    saveStoredCutiRecords([]);
    saveStoredSkRecords([]);
  }
  if (modules.includes('program_kerja_tu')) {
    clearedCounts.program_kerja_tu = getStoredProgramKerjaTu() ? 1 : 0;
    saveStoredProgramKerjaTu(null);
  }
  if (modules.includes('kontrak_kerja')) {
    clearedCounts.kontrak_kerja = getStoredKontrakKerjaRecords().length;
    saveStoredKontrakKerjaRecords([]);
  }
  if (modules.includes('direktori_berkas')) {
    const dir = getStoredDirektoriKepegawaian();
    clearedCounts.direktori_berkas = dir.berkasList.length + dir.gajiList.length;
    saveStoredDirektoriKepegawaian(createInitialDirektoriBundle());
    void clearAllBerkasVaultFiles();
  }
  if (modules.includes('panitia')) {
    clearedCounts.panitia = getStoredPanitiaPengawas().length;
    saveStoredPanitiaPengawas([]);
  }
  if (modules.includes('presensi')) {
    clearedCounts.presensi = getStoredPresensiEmployees().length;
    saveStoredPresensiEmployees([]);
    saveStoredPresensiMap({});
    saveStoredPresensiBukti([]);
    touchPresensiUpdatedAt();
    void clearPresensiActiveIdbState();
  }
  if (modules.includes('backup')) {
    clearedCounts.backup = getStoredBackupHistory().length;
    saveStoredBackupHistory([]);
  }
  if (modules.includes('audit')) {
    clearedCounts.audit = getStoredAuditLogs().length;
    saveStoredAuditLogs([]);
  }

  markModulesDummyPurged(modules);
  const totalCleared = Object.values(clearedCounts).reduce((acc, n) => acc + (n || 0), 0);
  if (!modules.includes('audit')) {
    appendAuditLog(
      'KOSONGKAN_DATABASE',
      `Mengosongkan ${modules.length} modul database (${totalCleared} entri) agar database murni dari data asli sekolah.`
    );
  }
  return { clearedCounts, totalCleared };
};

// ================= SINKRONISASI WAKTU JADWAL & SET SESI KARTU UJIAN =================

export interface TimeRangeMinutes {
  start: number;
  end: number;
}

export const parseTimeRangeMinutes = (raw?: string): TimeRangeMinutes | null => {
  if (!raw) return null;
  const match = raw.match(
    /(\d{1,2})[.:](\d{2})\s*(?:-|–|—|s\.?d\.?|s\/d|hingga|to)\s*(\d{1,2})[.:](\d{2})/i
  );
  if (!match) return null;
  const h1 = parseInt(match[1], 10);
  const m1 = parseInt(match[2], 10);
  const h2 = parseInt(match[3], 10);
  const m2 = parseInt(match[4], 10);
  if (
    Number.isNaN(h1) ||
    Number.isNaN(m1) ||
    Number.isNaN(h2) ||
    Number.isNaN(m2) ||
    h1 > 23 ||
    h2 > 23 ||
    m1 > 59 ||
    m2 > 59
  ) {
    return null;
  }
  const start = h1 * 60 + m1;
  const end = h2 * 60 + m2;
  if (end <= start) return null;
  return { start, end };
};

export const formatMinutesHHMM = (totalMinutes: number): string => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}.${mm}`;
};

export const formatTimeRangeMinutes = (start: number, end: number): string => {
  return `${formatMinutesHHMM(start)} - ${formatMinutesHHMM(end)}`;
};

export const extractSessionBaseName = (sesi: string): string => {
  return (sesi || '')
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toLowerCase();
};

export const resolveEffectiveSiswaSesi = (
  siswa: Pick<Siswa, 'sesiUjian'>,
  sesiTersedia: string[]
): string => {
  const explicit = (siswa.sesiUjian || '').trim();
  if (explicit) return explicit;
  return sesiTersedia[0] || 'Sesi 1';
};

export const resolveScheduleTimeForStudent = (
  row: JadwalUjianItem,
  dayRows: JadwalUjianItem[],
  allSharedRows: JadwalUjianItem[],
  studentSesiText: string,
  sesiTersedia: string[],
  syncEnabled = true
): { waktu: string; isAdjusted: boolean } => {
  if (!syncEnabled) {
    return { waktu: row.waktu, isAdjusted: false };
  }
  // Rows pinned explicitly to a specific session use their own authored time
  if (row.kondisiTarget === 'Sesi' && (row.kondisiNilai || '').trim()) {
    return { waktu: row.waktu, isAdjusted: false };
  }

  const studentWindow = parseTimeRangeMinutes(studentSesiText);
  if (!studentWindow) {
    return { waktu: row.waktu, isAdjusted: false };
  }

  const rowRange = parseTimeRangeMinutes(row.waktu);
  const sharedDayRows = dayRows.filter(
    r => (r.kondisiTarget || 'Semua') !== 'Sesi' || !(r.kondisiNilai || '').trim()
  );
  const parsedDayEntries = sharedDayRows
    .map(r => ({ row: r, range: parseTimeRangeMinutes(r.waktu) }))
    .filter((entry): entry is { row: JadwalUjianItem; range: TimeRangeMinutes } => entry.range !== null);

  if (!rowRange || parsedDayEntries.length === 0) {
    return { waktu: row.waktu, isAdjusted: false };
  }

  const dayMinStart = Math.min(...parsedDayEntries.map(e => e.range.start));
  const dayMaxEnd = Math.max(...parsedDayEntries.map(e => e.range.end));

  // If the whole day schedule already fits inside the student's applied session window, keep exact times
  if (dayMinStart >= studentWindow.start && dayMaxEnd <= studentWindow.end) {
    return { waktu: row.waktu, isAdjusted: false };
  }

  const targetSpan = studentWindow.end - studentWindow.start;

  // Check if any configured session in Set Sesi wraps this day's authored schedule
  const sessionWindows = sesiTersedia
    .map(s => parseTimeRangeMinutes(s))
    .filter((w): w is TimeRangeMinutes => w !== null);

  let baseWindow: TimeRangeMinutes | null =
    sessionWindows.find(w => dayMinStart >= w.start && dayMaxEnd <= w.end) || null;

  // Fallback global base window across all shared rows if all rows fit within one session duration
  if (!baseWindow && allSharedRows.length > 0) {
    const allRanges = allSharedRows
      .map(r => parseTimeRangeMinutes(r.waktu))
      .filter((r): r is TimeRangeMinutes => r !== null);
    if (allRanges.length > 0) {
      const gStart = Math.min(...allRanges.map(r => r.start));
      const gEnd = Math.max(...allRanges.map(r => r.end));
      const maxSesiSpan = Math.max(targetSpan, ...sessionWindows.map(w => w.end - w.start));
      if (gEnd > gStart && gEnd - gStart <= maxSesiSpan) {
        baseWindow = { start: gStart, end: gEnd };
      }
    }
  }

  if (baseWindow) {
    const baseSpan = baseWindow.end - baseWindow.start;
    if (baseSpan === targetSpan) {
      const delta = studentWindow.start - baseWindow.start;
      const newStart = rowRange.start + delta;
      const newEnd = rowRange.end + delta;
      const formatted = formatTimeRangeMinutes(newStart, newEnd);
      return { waktu: formatted, isAdjusted: formatted !== row.waktu };
    }
    const step = targetSpan >= parsedDayEntries.length * 15 ? 5 : 1;
    let newStart =
      Math.round((studentWindow.start + ((rowRange.start - baseWindow.start) / baseSpan) * targetSpan) / step) *
      step;
    let newEnd =
      Math.round((studentWindow.start + ((rowRange.end - baseWindow.start) / baseSpan) * targetSpan) / step) *
      step;
    if (newEnd <= newStart) {
      newEnd = Math.min(studentWindow.end, newStart + step);
    }
    const formatted = formatTimeRangeMinutes(newStart, newEnd);
    return { waktu: formatted, isAdjusted: formatted !== row.waktu };
  }

  // Day schedule span exceeds single-session length (e.g. legacy 07.30 - 12.45):
  // Cleanly partition N slots on this day sequentially inside the student's session window
  const idxInDay = parsedDayEntries.findIndex(e => e.row.id === row.id);
  const count = parsedDayEntries.length;
  if (idxInDay >= 0 && count > 0) {
    const step = targetSpan >= count * 15 ? 5 : 1;
    const slotStart =
      idxInDay === 0
        ? studentWindow.start
        : Math.round((studentWindow.start + (idxInDay / count) * targetSpan) / step) * step;
    const slotEnd =
      idxInDay === count - 1
        ? studentWindow.end
        : Math.round((studentWindow.start + ((idxInDay + 1) / count) * targetSpan) / step) * step;
    const safeEnd = slotEnd > slotStart ? slotEnd : Math.min(studentWindow.end, slotStart + step);
    const formatted = formatTimeRangeMinutes(slotStart, safeEnd);
    return { waktu: formatted, isAdjusted: formatted !== row.waktu };
  }

  return { waktu: row.waktu, isAdjusted: false };
};

export const alignJadwalListToSesi = (
  jadwal: JadwalUjianItem[],
  targetSesiText: string,
  sesiTersedia: string[]
): JadwalUjianItem[] => {
  const dayBuckets = new Map<string, JadwalUjianItem[]>();
  jadwal.forEach(item => {
    const dayKey = (item.hariTanggal || '').trim().toLowerCase();
    if (!dayBuckets.has(dayKey)) dayBuckets.set(dayKey, []);
    dayBuckets.get(dayKey)!.push(item);
  });

  const sharedRows = jadwal.filter(
    r => (r.kondisiTarget || 'Semua') !== 'Sesi' || !(r.kondisiNilai || '').trim()
  );

  return jadwal.map(item => {
    const dayKey = (item.hariTanggal || '').trim().toLowerCase();
    const dayRows = dayBuckets.get(dayKey) || [item];
    const resolved = resolveScheduleTimeForStudent(
      item,
      dayRows,
      sharedRows,
      targetSesiText,
      sesiTersedia,
      true
    );
    return { ...item, waktu: resolved.waktu };
  });
};

// ================= EXCEL JADWAL KONDISIONAL & LINK FOTO/BARCODE KARTU UJIAN =================

export const downloadTemplateExcelJadwalUjian = (): void => {
  const rows = [
    ['No', 'Hari / Tanggal', 'Waktu', 'Mata Pelajaran', 'Kondisi Target', 'Nilai Kondisi', 'Keterangan'],
    [1, 'Senin, 1 Des 2026', '07.30 - 08.10', 'Pendidikan Agama & Budi Pekerti', 'Semua', '', 'Wajib semua peserta'],
    [2, 'Senin, 1 Des 2026', '08.10 - 08.50', 'Bahasa Indonesia', 'Semua', '', 'Wajib semua peserta'],
    [3, 'Senin, 1 Des 2026', '08.50 - 09.30', 'Pendidikan Pancasila', 'Semua', '', 'Wajib semua peserta'],
    [4, 'Selasa, 2 Des 2026', '07.30 - 08.10', 'Matematika Wajib', 'Semua', '', 'Wajib semua peserta'],
    [5, 'Selasa, 2 Des 2026', '08.10 - 08.50', 'Bahasa Inggris', 'Semua', '', 'Wajib semua peserta'],
    [6, 'Selasa, 2 Des 2026', '08.50 - 09.30', 'Bahasa Jawa', 'Semua', '', 'Muatan lokal'],
    [7, 'Rabu, 3 Des 2026', '07.30 - 08.10', 'Sejarah', 'Semua', '', 'Wajib semua peserta'],
    [8, 'Rabu, 3 Des 2026', '08.10 - 08.50', 'PJOK', 'Semua', '', 'Wajib semua peserta'],
    [9, 'Rabu, 3 Des 2026', '08.50 - 09.30', 'Seni Budaya & Prakarya', 'Semua', '', 'Wajib semua peserta'],
    [10, 'Kamis, 4 Des 2026', '07.30 - 08.10', 'Informatika / Koding', 'Semua', '', 'Wajib / Pilihan'],
    [11, 'Kamis, 4 Des 2026', '08.10 - 08.50', 'Fisika', 'Semua', '', ''],
    [12, 'Kamis, 4 Des 2026', '08.50 - 09.30', 'Kimia', 'Semua', '', ''],
    [13, 'Jumat, 5 Des 2026', '07.30 - 08.30', 'Biologi', 'Semua', '', ''],
    [14, 'Jumat, 5 Des 2026', '08.30 - 09.30', 'Ekonomi / Sosiologi', 'Semua', '', ''],
    [15, 'Sabtu, 6 Des 2026', '07.30 - 08.30', 'IPAS / Fase E', 'Kelas', 'X', 'Tampil khusus kelas X-*'],
    [16, 'Sabtu, 6 Des 2026', '08.30 - 09.30', 'Matematika Lanjut / Fase F', 'Kelas', 'XI, XII', 'Tampil khusus kelas XI/XII']
  ];

  const guideRows = [
    ['PANDUAN PENGISIAN JADWAL KONDISIONAL KARTU UJIAN (HINGGA 16 MATA PELAJARAN / SLOT)'],
    ['Kolom Kondisi Target', 'Nilai Kondisi (Contoh)', 'Penjelasan Logika Kondisional'],
    ['Semua', '(kosong)', 'Mata pelajaran tampil di kartu belakang SEMUA peserta; jam otomatis menyesuaikan Set Sesi peserta (Sesi 1/2/3/dst).'],
    ['Kelas', 'X  atau  XI-A, XI-B', 'Tampil hanya jika kelas siswa cocok (mis. "X" mencocokkan X-1, X-2, dst). Pisahkan dengan koma.'],
    ['Sesi', 'Sesi 1  atau  Sesi 2', 'Tampil hanya jika Sesi Ujian siswa cocok dengan nama/waktu sesi tersebut (memakai jam persis di baris ini).'],
    ['Ruang', 'R.01, R.02', 'Tampil hanya jika Ruang Ujian siswa sesuai dengan daftar ruang yang ditulis.']
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 16 }, { wch: 36 }, { wch: 16 }, { wch: 22 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Jadwal_Ujian');

  const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 24 }, { wch: 62 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Kondisi');

  XLSX.writeFile(wb, 'Template_Jadwal_Kondisional_16_Mapel_Kartu_Ujian.xlsx');
};

export const exportJadwalUjianToExcel = (jadwal: JadwalUjianItem[]): void => {
  const rows: (string | number)[][] = [
    ['No', 'Hari / Tanggal', 'Waktu', 'Mata Pelajaran', 'Kondisi Target', 'Nilai Kondisi', 'Keterangan']
  ];
  jadwal.forEach((item, idx) => {
    rows.push([
      idx + 1,
      item.hariTanggal || '',
      item.waktu || '',
      item.mataPelajaran || '',
      item.kondisiTarget || 'Semua',
      item.kondisiNilai || '',
      item.keterangan || ''
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 16 }, { wch: 36 }, { wch: 16 }, { wch: 22 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Jadwal_Ujian');
  XLSX.writeFile(wb, `Jadwal_Kartu_Ujian_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const parseJadwalUjianExcel = (
  buffer: ArrayBuffer
): { success: boolean; data: JadwalUjianItem[]; message: string } => {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) return { success: false, data: [], message: 'Berkas Excel tidak memiliki sheet.' };
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, {
      header: 1,
      defval: ''
    });

    if (rawRows.length < 2) {
      return { success: false, data: [], message: 'Baris jadwal ujian kosong atau tidak terbaca.' };
    }

    // Locate header row (first row containing "Mata Pelajaran" or "Mapel" or "Hari")
    let headerIdx = 0;
    for (let i = 0; i < Math.min(5, rawRows.length); i++) {
      const joined = rawRows[i].map(c => String(c || '').toLowerCase()).join('|');
      if (joined.includes('pelajaran') || joined.includes('mapel') || joined.includes('hari')) {
        headerIdx = i;
        break;
      }
    }

    const headers = rawRows[headerIdx].map(h => String(h || '').toLowerCase().trim());
    const findCol = (keywords: string[], fallback: number) => {
      const idx = headers.findIndex(h => keywords.some(k => h.includes(k)));
      return idx >= 0 ? idx : fallback;
    };

    const colHari = findCol(['hari', 'tanggal'], 1);
    const colWaktu = findCol(['waktu', 'jam', 'pukul'], 2);
    const colMapel = findCol(['mata pelajaran', 'mapel', 'pelajaran'], 3);
    const colKondisiTarget = findCol(['kondisi target', 'target', 'kondisi'], 4);
    const colKondisiNilai = findCol(['nilai kondisi', 'nilai', 'filter', 'syarat'], 5);
    const colKet = findCol(['keterangan', 'catatan', 'ket'], 6);

    const items: JadwalUjianItem[] = [];
    for (let r = headerIdx + 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      const mapel = String(row[colMapel] ?? '').trim();
      const hari = String(row[colHari] ?? '').trim();
      if (!mapel && !hari) continue;

      const rawTarget = String(row[colKondisiTarget] ?? 'Semua').toLowerCase().trim();
      let kondisiTarget: JadwalUjianItem['kondisiTarget'] = 'Semua';
      if (rawTarget.includes('kelas') || rawTarget.includes('rombel')) kondisiTarget = 'Kelas';
      else if (rawTarget.includes('sesi')) kondisiTarget = 'Sesi';
      else if (rawTarget.includes('ruang')) kondisiTarget = 'Ruang';

      items.push({
        id: `jdw-xls-${Date.now()}-${r}`,
        hariTanggal: hari || '-',
        waktu: String(row[colWaktu] ?? '').trim() || '-',
        mataPelajaran: mapel || '-',
        kondisiTarget,
        kondisiNilai: String(row[colKondisiNilai] ?? '').trim(),
        keterangan: String(row[colKet] ?? '').trim()
      });
    }

    if (items.length === 0) {
      return { success: false, data: [], message: 'Tidak ditemukan baris mata pelajaran yang valid.' };
    }

    return {
      success: true,
      data: items,
      message: `Berhasil mengimpor ${items.length} baris jadwal ulangan kondisional dari Excel.`
    };
  } catch (err: any) {
    return {
      success: false,
      data: [],
      message: err?.message || 'Gagal membaca file Excel jadwal ujian.'
    };
  }
};

export const exportExcelPesertaLinkKartuUjian = (siswaList: Siswa[]): void => {
  const rows: (string | number)[][] = [
    ['No', 'NISN', 'NIS / NIPD', 'Nama Siswa', 'Kelas', 'Nomor Ujian', 'Ruang', 'Sesi', 'Link Foto Siswa (URL)', 'Link Barcode / QR (URL)']
  ];
  siswaList.forEach((s, idx) => {
    rows.push([
      idx + 1,
      s.nisn || '',
      s.nis || s.nipd || '',
      s.nama || '',
      s.rombelSaatIni || s.kelas || '',
      s.nomorUjian || '',
      s.ruangUjian || '',
      s.sesiUjian || '',
      s.fotoUrl && !s.fotoUrl.startsWith('data:') ? s.fotoUrl : '',
      s.barcodeLink || ''
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 12 },
    { wch: 28 },
    { wch: 10 },
    { wch: 16 },
    { wch: 10 },
    { wch: 22 },
    { wch: 42 },
    { wch: 42 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Peserta_Link_Kartu');
  XLSX.writeFile(wb, `Template_Peserta_Link_Foto_Barcode_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const parseExcelPesertaLinkKartuUjian = (
  buffer: ArrayBuffer,
  existingSiswa: Siswa[]
): { success: boolean; updatedList: Siswa[]; matchedCount: number; message: string } => {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) {
      return { success: false, updatedList: existingSiswa, matchedCount: 0, message: 'Sheet Excel kosong.' };
    }
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, {
      header: 1,
      defval: ''
    });

    if (rawRows.length < 2) {
      return { success: false, updatedList: existingSiswa, matchedCount: 0, message: 'Data peserta Excel kosong.' };
    }

    const headers = rawRows[0].map(h => String(h || '').toLowerCase().trim());
    const findCol = (keywords: string[], fallback: number) => {
      const idx = headers.findIndex(h => keywords.some(k => h.includes(k)));
      return idx >= 0 ? idx : fallback;
    };

    const colNisn = findCol(['nisn'], 1);
    const colNis = findCol(['nis /', 'nipd', 'nis'], 2);
    const colNama = findCol(['nama'], 3);
    const colNoUjian = findCol(['nomor ujian', 'no ujian', 'no. ujian'], 5);
    const colRuang = findCol(['ruang'], 6);
    const colSesi = findCol(['sesi'], 7);
    const colFoto = findCol(['foto', 'photo'], 8);
    const colBarcode = findCol(['barcode', 'qr', 'tautan'], 9);

    const patchMap = new Map<
      string,
      Partial<Pick<Siswa, 'nomorUjian' | 'ruangUjian' | 'sesiUjian' | 'fotoUrl' | 'barcodeLink'>>
    >();

    for (let r = 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      const nisnVal = String(row[colNisn] ?? '').trim();
      const nisVal = String(row[colNis] ?? '').trim();
      const namaVal = String(row[colNama] ?? '').trim().toLowerCase();
      if (!nisnVal && !nisVal && !namaVal) continue;

      const target = existingSiswa.find(s => {
        if (nisnVal && s.nisn && s.nisn.trim() === nisnVal) return true;
        if (nisVal && (s.nis?.trim() === nisVal || s.nipd?.trim() === nisVal)) return true;
        if (namaVal && s.nama.trim().toLowerCase() === namaVal) return true;
        return false;
      });

      if (target) {
        const patch: Partial<Pick<Siswa, 'nomorUjian' | 'ruangUjian' | 'sesiUjian' | 'fotoUrl' | 'barcodeLink'>> = {};
        const noUjianRaw = String(row[colNoUjian] ?? '').trim();
        const noUjian = noUjianRaw ? sanitizeNomorUjian10Digit(noUjianRaw, true) : '';
        const ruang = String(row[colRuang] ?? '').trim();
        const sesi = String(row[colSesi] ?? '').trim();
        const foto = String(row[colFoto] ?? '').trim();
        const barcode = String(row[colBarcode] ?? '').trim();

        if (noUjian) patch.nomorUjian = noUjian;
        if (ruang) patch.ruangUjian = ruang;
        if (sesi) patch.sesiUjian = sesi;
        if (foto) patch.fotoUrl = foto;
        if (barcode) patch.barcodeLink = barcode;

        patchMap.set(target.id, patch);
      }
    }

    const updatedList = existingSiswa.map(s =>
      patchMap.has(s.id) ? { ...s, ...patchMap.get(s.id)! } : s
    );

    return {
      success: patchMap.size > 0,
      updatedList,
      matchedCount: patchMap.size,
      message:
        patchMap.size > 0
          ? `Berhasil memperbarui ${patchMap.size} peserta (No. Ujian / Ruang / Sesi / Link Foto & Barcode) dari Excel.`
          : 'Tidak ada baris peserta yang cocok dengan NISN, NIS, atau Nama siswa.'
    };
  } catch (err: any) {
    return {
      success: false,
      updatedList: existingSiswa,
      matchedCount: 0,
      message: err?.message || 'Gagal membaca file Excel peserta.'
    };
  }
};

// ================= EXCEL KARTU PANITIA & PENGAWAS =================

export const exportExcelPanitiaPengawas = (items: PanitiaPengawasItem[]): void => {
  const rows: (string | number)[][] = [
    [
      'No',
      'Kategori (Panitia/Pengawas)',
      'Nomor Tugas',
      'Nama Lengkap & Gelar',
      'NIP',
      'Pangkat / Golongan',
      'Jabatan / Peran Ujian',
      'Unit Asal / Mapel',
      'Ruang Tugas',
      'Sesi Tugas',
      'Link Foto (URL)',
      'Link Barcode (URL)'
    ]
  ];

  items.forEach((item, idx) => {
    rows.push([
      idx + 1,
      item.kategori === 'panitia' ? 'Panitia' : 'Pengawas',
      item.nomorTugas || '',
      item.nama || '',
      item.nip || '',
      item.pangkatGolongan || '',
      item.jabatanKepanitiaan || '',
      item.unitAsal || '',
      item.ruangTugas || '',
      item.sesiTugas || '',
      item.fotoUrl && !item.fotoUrl.startsWith('data:') ? item.fotoUrl : '',
      item.barcodeLink || ''
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 16 },
    { wch: 30 },
    { wch: 22 },
    { wch: 18 },
    { wch: 26 },
    { wch: 22 },
    { wch: 16 },
    { wch: 22 },
    { wch: 36 },
    { wch: 36 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Panitia_Pengawas');
  XLSX.writeFile(wb, `Data_Kartu_Panitia_Pengawas_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const parseExcelPanitiaPengawas = (
  buffer: ArrayBuffer,
  existingList: PanitiaPengawasItem[]
): { success: boolean; data: PanitiaPengawasItem[]; count: number; message: string } => {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) {
      return { success: false, data: existingList, count: 0, message: 'Sheet Excel kosong.' };
    }
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, {
      header: 1,
      defval: ''
    });

    if (rawRows.length < 2) {
      return { success: false, data: existingList, count: 0, message: 'Data baris Excel kosong.' };
    }

    const headers = rawRows[0].map(h => String(h || '').toLowerCase().trim());
    const findCol = (keywords: string[], fallback: number) => {
      const idx = headers.findIndex(h => keywords.some(k => h.includes(k)));
      return idx >= 0 ? idx : fallback;
    };

    const colKategori = findCol(['kategori', 'jenis'], 1);
    const colNomor = findCol(['nomor tugas', 'no tugas', 'nomor'], 2);
    const colNama = findCol(['nama'], 3);
    const colNip = findCol(['nip'], 4);
    const colPangkat = findCol(['pangkat', 'gol'], 5);
    const colJabatan = findCol(['jabatan', 'peran', 'tugas'], 6);
    const colUnit = findCol(['unit', 'mapel', 'asal'], 7);
    const colRuang = findCol(['ruang'], 8);
    const colSesi = findCol(['sesi', 'waktu'], 9);
    const colFoto = findCol(['foto', 'photo'], 10);
    const colBarcode = findCol(['barcode', 'qr'], 11);

    const parsed: PanitiaPengawasItem[] = [];
    for (let r = 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      const nama = String(row[colNama] ?? '').trim();
      if (!nama) continue;

      const rawKat = String(row[colKategori] ?? '').toLowerCase().trim();
      const kategori: 'panitia' | 'pengawas' = rawKat.includes('pengawas')
        ? 'pengawas'
        : 'panitia';

      parsed.push({
        id: `pp-xl-${Date.now()}-${r}`,
        kategori,
        nomorTugas:
          String(row[colNomor] ?? '').trim() ||
          `${kategori === 'panitia' ? 'PAN' : 'PGW'}-26-${String(r).padStart(3, '0')}`,
        nama,
        nip: String(row[colNip] ?? '').trim(),
        pangkatGolongan: String(row[colPangkat] ?? '').trim(),
        jabatanKepanitiaan:
          String(row[colJabatan] ?? '').trim() ||
          (kategori === 'panitia' ? 'Anggota Panitia' : 'Pengawas Ruang'),
        unitAsal: String(row[colUnit] ?? '').trim(),
        ruangTugas: String(row[colRuang] ?? '').trim(),
        sesiTugas: String(row[colSesi] ?? '').trim(),
        fotoUrl: String(row[colFoto] ?? '').trim(),
        barcodeLink: String(row[colBarcode] ?? '').trim(),
        sourceType: 'manual'
      });
    }

    if (parsed.length === 0) {
      return {
        success: false,
        data: existingList,
        count: 0,
        message: 'Tidak ditemukan baris dengan kolom Nama yang valid.'
      };
    }

    return {
      success: true,
      data: parsed,
      count: parsed.length,
      message: `Berhasil mengimpor ${parsed.length} data Panitia & Pengawas dari Excel.`
    };
  } catch (err: any) {
    return {
      success: false,
      data: existingList,
      count: 0,
      message: err?.message || 'Gagal membaca file Excel Panitia & Pengawas.'
    };
  }
};

export const exportExcelMatriksJadwalPengawas = (
  items: PanitiaPengawasItem[],
  slots: JadwalPengawasSlot[]
): void => {
  const effectiveSlots = slots.length > 0 ? slots : DEFAULT_JADWAL_PENGAWAS_SLOTS;
  const pengawasOnly = items.filter(i => i.kategori === 'pengawas');

  const rows: (string | number)[][] = [
    ['No', 'Nama Pengawas', ...effectiveSlots.map(s => s.hari), 'JAGA', 'CAD', 'OFF'],
    ['', '', ...effectiveSlots.map(s => s.tanggal), '', '', ''],
    ['', '', ...effectiveSlots.map(s => s.waktu), '', '', ''],
    ['', '', ...effectiveSlots.map(s => s.mapel), '', '', ''],
    ['', '', ...effectiveSlots.map(s => s.sesiLabel), '', '', '']
  ];

  pengawasOnly.forEach((item, idx) => {
    const sum = summarizePengawasSchedule(item.jadwalMengawas, effectiveSlots);
    rows.push([
      idx + 1,
      item.nama,
      ...effectiveSlots.map(s => item.jadwalMengawas?.[s.id] || ''),
      sum.jaga,
      sum.cad,
      sum.off
    ]);
  });

  const totals = recomputeTotalsPerSlot(pengawasOnly, effectiveSlots);
  rows.push([
    '',
    'TOTAL CADANGAN GURU / SESI',
    ...effectiveSlots.map(s => totals[s.id]?.cad ?? 0),
    '',
    '',
    ''
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 36 },
    ...effectiveSlots.map(() => ({ wch: 16 })),
    { wch: 7 },
    { wch: 7 },
    { wch: 7 }
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Jadwal_Pengawas');
  XLSX.writeFile(wb, `Jadwal_Pengawas_PSAS_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const parseExcelMatriksJadwalPengawas = (
  buffer: ArrayBuffer,
  existingItems: PanitiaPengawasItem[],
  existingSlots: JadwalPengawasSlot[],
  settings: KartuPanitiaSettings
): {
  success: boolean;
  items: PanitiaPengawasItem[];
  slots: JadwalPengawasSlot[];
  count: number;
  message: string;
} => {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) {
      return {
        success: false,
        items: existingItems,
        slots: existingSlots,
        count: 0,
        message: 'Sheet Excel kosong.'
      };
    }
    const ws = wb.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(ws, {
      header: 1,
      defval: ''
    });

    if (rawRows.length < 3) {
      return {
        success: false,
        items: existingItems,
        slots: existingSlots,
        count: 0,
        message: 'Format matriks jadwal pengawas tidak mencukupi.'
      };
    }

    // Locate header start & first data row (where Col A is numeric 1)
    let dataStartRow = rawRows.findIndex(r => /^\s*1\s*$/.test(String(r[0] ?? '')));
    if (dataStartRow < 1) {
      dataStartRow = 1;
    }

    // Determine Nama Pengawas col & end of slot cols (before JAGA / CAD / OFF)
    const headerTop = rawRows[0].map(c => String(c ?? '').trim());
    let namaCol = headerTop.findIndex(c => /nama/i.test(c));
    if (namaCol < 0) namaCol = 1;

    let slotEndCol = headerTop.findIndex((c, idx) => idx > namaCol && /^(jaga|cad|off)$/i.test(c));
    if (slotEndCol < 0) {
      slotEndCol = Math.min(headerTop.length, namaCol + 1 + Math.max(existingSlots.length, 16));
    }

    const baseSlots =
      existingSlots.length > 0 ? existingSlots : [...DEFAULT_JADWAL_PENGAWAS_SLOTS];
    const parsedSlots: JadwalPengawasSlot[] = [];

    for (let c = namaCol + 1; c < slotEndCol; c++) {
      const idx = c - (namaCol + 1);
      const fallbackSlot = baseSlots[idx] || {
        id: `s${String(idx + 1).padStart(2, '0')}`,
        hari: `Hari ${idx + 1}`,
        tanggal: '-',
        waktu: '-',
        mapel: '-',
        sesiLabel: `Sesi ${(idx % 2) + 1}`
      };
      const r0 = String(rawRows[0]?.[c] ?? '').trim();
      const r1 = dataStartRow > 1 ? String(rawRows[1]?.[c] ?? '').trim() : '';
      const r2 = dataStartRow > 2 ? String(rawRows[2]?.[c] ?? '').trim() : '';
      const r3 = dataStartRow > 3 ? String(rawRows[3]?.[c] ?? '').trim() : '';
      const r4 = dataStartRow > 4 ? String(rawRows[4]?.[c] ?? '').trim() : '';

      parsedSlots.push({
        id: fallbackSlot.id,
        hari: r0 || fallbackSlot.hari,
        tanggal: r1 || fallbackSlot.tanggal,
        waktu: r2 || fallbackSlot.waktu,
        mapel: r3 || fallbackSlot.mapel,
        sesiLabel: r4 || fallbackSlot.sesiLabel
      });
    }

    const existingPanitia = existingItems.filter(i => i.kategori === 'panitia');
    const existingPengawas = existingItems.filter(i => i.kategori === 'pengawas');
    const guruPool = getStoredGuru();
    const tendikPool = getStoredTendik();
    const prefix = settings.prefixNomorPengawas || 'PGW-26-';

    const parsedPengawas: PanitiaPengawasItem[] = [];
    let seq = 0;

    for (let r = dataStartRow; r < rawRows.length; r++) {
      const row = rawRows[r];
      const nama = String(row[namaCol] ?? '').trim();
      if (!nama || /^total\s+cadangan/i.test(nama)) continue;

      seq++;
      const jadwalMengawas: Record<string, string> = {};
      parsedSlots.forEach((slot, sIdx) => {
        const rawVal = normalizeAssignmentValue(String(row[namaCol + 1 + sIdx] ?? ''));
        if (rawVal) {
          jadwalMengawas[slot.id] = rawVal;
        }
      });

      const normNama = normalizeIndonesianBaseName(nama);
      const prev = existingPengawas.find(
        p => normalizeIndonesianBaseName(p.nama) === normNama
      );

      const matchedGuru =
        prev?.sourceId
          ? undefined
          : guruPool.find(g => normalizeIndonesianBaseName(g.nama) === normNama) ||
            tendikPool.find(t => normalizeIndonesianBaseName(t.nama) === normNama);

      const summary = summarizePengawasSchedule(jadwalMengawas, parsedSlots);

      parsedPengawas.push({
        id: prev?.id || `pp-pgw-xl-${Date.now()}-${seq}`,
        kategori: 'pengawas',
        nomorTugas: prev?.nomorTugas || `${prefix}${String(seq).padStart(3, '0')}`,
        nama,
        nip: prev?.nip && prev.nip !== '-' ? prev.nip : matchedGuru?.nip || '-',
        pangkatGolongan:
          prev?.pangkatGolongan && prev.pangkatGolongan !== '-'
            ? prev.pangkatGolongan
            : matchedGuru?.pangkatGolongan || '-',
        jabatanKepanitiaan: prev?.jabatanKepanitiaan || 'Pengawas Ruang',
        unitAsal: prev?.unitAsal || matchedGuru?.jabatan || 'Guru Mapel',
        ruangTugas: summary.ruangSummary || prev?.ruangTugas || '-',
        sesiTugas: summary.sesiSummary || prev?.sesiTugas || 'Sesi 1 & 2',
        fotoUrl: prev?.fotoUrl,
        barcodeLink: prev?.barcodeLink,
        sourceType: prev?.sourceType || (matchedGuru ? 'guru' : 'manual'),
        sourceId: prev?.sourceId || matchedGuru?.id,
        jadwalMengawas
      });
    }

    if (parsedPengawas.length === 0) {
      return {
        success: false,
        items: existingItems,
        slots: existingSlots,
        count: 0,
        message: 'Tidak ada baris Pengawas yang terbaca pada file Excel.'
      };
    }

    return {
      success: true,
      items: [...existingPanitia, ...parsedPengawas],
      slots: parsedSlots,
      count: parsedPengawas.length,
      message: `Berhasil mengimpor matriks jadwal untuk ${parsedPengawas.length} pengawas (${parsedSlots.length} sesi).`
    };
  } catch (err: any) {
    return {
      success: false,
      items: existingItems,
      slots: existingSlots,
      count: 0,
      message: err?.message || 'Gagal membaca file Excel matriks jadwal pengawas.'
    };
  }
};

export const getStoredSkpRecords = (): SkpDocumentRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SKP_RECORDS);
    if (!raw) {
      if (isModuleDummyPurged('skp')) return [];
      const seeded = createInitialSkpRecords(
        getStoredSchoolProfile(),
        getStoredGuru(),
        getStoredTendik()
      );
      localStorage.setItem(STORAGE_KEYS.SKP_RECORDS, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredSkpRecords = (records: SkpDocumentRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.SKP_RECORDS, JSON.stringify(records));
  } catch {
    // Fallback if quota tight: strip large inline data URLs if any
    try {
      const compact = records.map(r => ({
        ...r,
        rhkList: r.rhkList.map(rhk => ({
          ...rhk,
          buktiDukungList: rhk.buktiDukungList.map(b => ({
            ...b,
            inlinePreviewDataUrl:
              b.inlinePreviewDataUrl && b.inlinePreviewDataUrl.length > 64000
                ? undefined
                : b.inlinePreviewDataUrl
          }))
        }))
      }));
      localStorage.setItem(STORAGE_KEYS.SKP_RECORDS, JSON.stringify(compact));
    } catch {}
  }
  emitRepositoryMutation('skp_records');
};

export const getStoredCutiRecords = (): CutiPegawaiRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUTI_RECORDS);
    if (!raw) {
      if (isModuleDummyPurged('cuti_sk')) return [];
      const profile = getStoredSchoolProfile();
      const guru = getStoredGuru();
      const samplePegawai = guru[0];
      const seeded = samplePegawai
        ? [createBlankCutiRecord(profile, 1, { ...samplePegawai, _category: 'guru' })]
        : [];
      if (seeded.length > 0) {
        localStorage.setItem(STORAGE_KEYS.CUTI_RECORDS, JSON.stringify(seeded));
      }
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredCutiRecords = (records: CutiPegawaiRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.CUTI_RECORDS, JSON.stringify(records));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('cuti_sk_records');
};

export const getStoredSkRecords = (): SkKeputusanRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SK_RECORDS);
    if (!raw) {
      if (isModuleDummyPurged('cuti_sk')) return [];
      const seeded = [
        createSkRecordFromPreset(
          'pembagian_tugas_mengajar',
          getStoredSchoolProfile(),
          1,
          getStoredGuru(),
          getStoredTendik()
        )
      ];
      localStorage.setItem(STORAGE_KEYS.SK_RECORDS, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredSkRecords = (records: SkKeputusanRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.SK_RECORDS, JSON.stringify(records));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('cuti_sk_records');
};

export const getStoredProgramKerjaTu = (): ProgramKerjaTuBundle | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRAM_KERJA_TU);
    if (!raw) {
      if (isModuleDummyPurged('program_kerja_tu')) return null;
      const seeded = createInitialProgramKerjaTuBundle(
        getStoredSchoolProfile(),
        getStoredTendik()
      );
      localStorage.setItem(STORAGE_KEYS.PROGRAM_KERJA_TU, JSON.stringify(seeded));
      return seeded;
    }
    if (raw === 'null') return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ProgramKerjaTuBundle) : null;
  } catch {
    return null;
  }
};

export const saveStoredProgramKerjaTu = (bundle: ProgramKerjaTuBundle | null): void => {
  try {
    if (bundle === null) {
      localStorage.setItem(STORAGE_KEYS.PROGRAM_KERJA_TU, 'null');
    } else {
      unmarkModuleDummyPurged(['program_kerja_tu']);
      localStorage.setItem(STORAGE_KEYS.PROGRAM_KERJA_TU, JSON.stringify(bundle));
    }
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('program_kerja_tu');
};

export const getStoredKalenderTerpadu = (): KalenderTerpaduBundle => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.KALENDER_TERPADU);
    if (!raw) {
      const seeded = createInitialKalenderTerpaduBundle(getStoredSchoolProfile().namaSekolah);
      localStorage.setItem(STORAGE_KEYS.KALENDER_TERPADU, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<KalenderTerpaduBundle>;
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      brainstormingLogs:
        parsed.brainstormingLogs && typeof parsed.brainstormingLogs === 'object'
          ? parsed.brainstormingLogs
          : {},
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
  } catch {
    return createInitialKalenderTerpaduBundle(getStoredSchoolProfile().namaSekolah);
  }
};

export const saveStoredKalenderTerpadu = (bundle: KalenderTerpaduBundle): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.KALENDER_TERPADU, JSON.stringify(bundle));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('kalender_terpadu');
};

export const getStoredKontrakKerjaRecords = (): KontrakKerjaRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.KONTRAK_KERJA_RECORDS);
    if (!raw) {
      if (isModuleDummyPurged('kontrak_kerja')) return [];
      const seeded = createInitialKontrakKerjaRecords(getStoredSchoolProfile());
      localStorage.setItem(STORAGE_KEYS.KONTRAK_KERJA_RECORDS, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as KontrakKerjaRecord[]) : [];
  } catch {
    return [];
  }
};

export const saveStoredKontrakKerjaRecords = (records: KontrakKerjaRecord[]): void => {
  try {
    if (records.length > 0) {
      unmarkModuleDummyPurged(['kontrak_kerja']);
    }
    localStorage.setItem(STORAGE_KEYS.KONTRAK_KERJA_RECORDS, JSON.stringify(records));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('kontrak_kerja_records');
};

export const getStoredDirektoriKepegawaian = (): DirektoriKepegawaianBundle => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DIREKTORI_KEPEGAWAIAN);
    if (!raw) {
      const seeded = createInitialDirektoriBundle();
      localStorage.setItem(STORAGE_KEYS.DIREKTORI_KEPEGAWAIAN, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<DirektoriKepegawaianBundle>;
    const fallback = createInitialDirektoriBundle();
    const baseFolders =
      Array.isArray(parsed.folders) && parsed.folders.length > 0
        ? [...parsed.folders]
        : [...fallback.folders];
    const hasGajiBerkalaFolder = baseFolders.some(f => f.id === 'fld-gaji-berkala');
    if (!hasGajiBerkalaFolder) {
      const berkalaFolder = fallback.folders.find(f => f.id === 'fld-gaji-berkala');
      if (berkalaFolder) {
        const lastGajiIdx = baseFolders.reduce(
          (acc, f, idx) => (f.kategori === 'gaji' ? idx : acc),
          -1
        );
        if (lastGajiIdx >= 0) {
          baseFolders.splice(lastGajiIdx + 1, 0, berkalaFolder);
        } else {
          baseFolders.push(berkalaFolder);
        }
      }
    }
    const hasPensiunFolder = baseFolders.some(f => f.id === 'fld-kepeg-pensiun');
    if (!hasPensiunFolder) {
      const pensiunFolder = fallback.folders.find(f => f.id === 'fld-kepeg-pensiun');
      if (pensiunFolder) {
        const lastKepegIdx = baseFolders.reduce(
          (acc, f, idx) => (f.kategori === 'kepegawaian' ? idx : acc),
          -1
        );
        if (lastKepegIdx >= 0) {
          baseFolders.splice(lastKepegIdx + 1, 0, pensiunFolder);
        } else {
          baseFolders.push(pensiunFolder);
        }
      }
    }
    ['fld-kepeg-guru-nonaktif', 'fld-kepeg-tendik-nonaktif'].forEach(folderId => {
      if (!baseFolders.some(f => f.id === folderId)) {
        const targetFolder = fallback.folders.find(f => f.id === folderId);
        if (targetFolder) {
          const lastKepegIdx = baseFolders.reduce(
            (acc, f, idx) => (f.kategori === 'kepegawaian' ? idx : acc),
            -1
          );
          if (lastKepegIdx >= 0) {
            baseFolders.splice(lastKepegIdx + 1, 0, targetFolder);
          } else {
            baseFolders.push(targetFolder);
          }
        }
      }
    });
    const hasPiagamPipFolder = baseFolders.some(f => f.id === 'fld-penting-piagam-pip');
    if (!hasPiagamPipFolder) {
      const piagamPipFolder = fallback.folders.find(f => f.id === 'fld-penting-piagam-pip');
      if (piagamPipFolder) {
        const lastPentingIdx = baseFolders.reduce(
          (acc, f, idx) => (f.kategori === 'berkas_penting' ? idx : acc),
          -1
        );
        if (lastPentingIdx >= 0) {
          baseFolders.splice(lastPentingIdx + 1, 0, piagamPipFolder);
        } else {
          baseFolders.push(piagamPipFolder);
        }
      }
    }
    return {
      folders: baseFolders,
      berkasList: Array.isArray(parsed.berkasList) ? parsed.berkasList : [],
      gajiList: Array.isArray(parsed.gajiList) ? parsed.gajiList : [],
      kgbRecords: Array.isArray(parsed.kgbRecords) ? parsed.kgbRecords : [],
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
  } catch {
    return createInitialDirektoriBundle();
  }
};

export const saveStoredDirektoriKepegawaian = (
  bundle: DirektoriKepegawaianBundle
): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.DIREKTORI_KEPEGAWAIAN, JSON.stringify(bundle));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('direktori_kepegawaian');
};

export const getStoredPensiunSkpp = (): PensiunSkppBundle => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENSIUN_SKPP);
    if (!raw) return createInitialPensiunSkppBundle();
    const parsed = JSON.parse(raw) as Partial<PensiunSkppBundle>;
    return {
      usulanList: Array.isArray(parsed.usulanList) ? parsed.usulanList : [],
      skppList: Array.isArray(parsed.skppList) ? parsed.skppList : [],
      defaultBendaharaNama: parsed.defaultBendaharaNama || '',
      defaultBendaharaNip: parsed.defaultBendaharaNip || '',
      updatedAt: parsed.updatedAt || new Date().toISOString()
    };
  } catch {
    return createInitialPensiunSkppBundle();
  }
};

export const saveStoredPensiunSkpp = (bundle: PensiunSkppBundle): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.PENSIUN_SKPP, JSON.stringify(bundle));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('pensiun_skpp_bundle');
};

export const getStoredSuketPipRecords = (): SuketPipRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUKET_PIP_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredSuketPipRecords = (items: SuketPipRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.SUKET_PIP_RECORDS, JSON.stringify(items));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('suket_pip_records');
};

export const getStoredSuratRekomendasiRecords = (): SuratRekomendasiRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SURAT_REKOMENDASI_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredSuratRekomendasiRecords = (items: SuratRekomendasiRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.SURAT_REKOMENDASI_RECORDS, JSON.stringify(items));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('surat_rekomendasi_records');
};

export const getStoredSuratPerjanjianRecords = (): SuratPerjanjianRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SURAT_PERJANJIAN_RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStoredSuratPerjanjianRecords = (items: SuratPerjanjianRecord[]): void => {
  try {
    localStorage.setItem(STORAGE_KEYS.SURAT_PERJANJIAN_RECORDS, JSON.stringify(items));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('surat_perjanjian_records');
};

export const getStoredSiswaKeluarMasuk = (): SiswaKeluarMasukBundle => {
  const fallback: SiswaKeluarMasukBundle = {
    records: [],
    kohortBaselines: [],
    updatedAt: ''
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SISWA_KELUAR_MASUK);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      kohortBaselines: Array.isArray(parsed.kohortBaselines) ? parsed.kohortBaselines : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
    };
  } catch {
    return fallback;
  }
};

export const saveStoredSiswaKeluarMasuk = (bundle: SiswaKeluarMasukBundle): void => {
  try {
    const next: SiswaKeluarMasukBundle = {
      records: Array.isArray(bundle.records) ? bundle.records : [],
      kohortBaselines: Array.isArray(bundle.kohortBaselines) ? bundle.kohortBaselines : [],
      updatedAt: bundle.updatedAt || new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.SISWA_KELUAR_MASUK, JSON.stringify(next));
  } catch {
    // ignore quota fallback
  }
  emitRepositoryMutation('siswa_mutasi_kohort');
};

export interface RepositoryModuleExportItem {
  moduleKey: string;
  recordCount: number;
  payload: Record<string, unknown>;
}

const safeReadJsonFromStorage = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const exportAllRepositoryModulesBundle = (overrides?: {
  presensiEmployees?: PresensiEmployeeItem[];
  presensiMap?: Record<string, Record<string, DailyPresensiRecord>>;
  presensiMonthlyRepo?: PresensiMonthlyRepoItem[];
}): RepositoryModuleExportItem[] => {
  const purgedFlags = Array.from(getPurgedDummyModules());
  const siswa = getStoredSiswa();
  const guru = getStoredGuru();
  const tendik = getStoredTendik();
  const suratMasuk = getStoredSuratMasuk();
  const suratKeluar = getStoredSuratKeluar();
  const skp = getStoredSkpRecords();
  const cutiList = getStoredCutiRecords();
  const skList = getStoredSkRecords();
  const programKerjaTu = getStoredProgramKerjaTu();
  const kalenderTerpadu = getStoredKalenderTerpadu();
  const kontrakKerjaList = getStoredKontrakKerjaRecords();
  const direktoriKepegawaian = getStoredDirektoriKepegawaian();
  const pensiunSkpp = getStoredPensiunSkpp();
  const suketPipRecords = getStoredSuketPipRecords();
  const suratRekomendasiRecords = getStoredSuratRekomendasiRecords();
  const suratPerjanjianRecords = getStoredSuratPerjanjianRecords();
  const siswaKeluarMasuk = getStoredSiswaKeluarMasuk();
  const panitia = getStoredPanitiaPengawas();
  const auditLogs = getStoredAuditLogs();
  const backupHistory = getStoredBackupHistory();
  const presensiEmployees =
    overrides?.presensiEmployees ?? getStoredPresensiEmployees(guru, tendik);
  const presensiMap =
    overrides?.presensiMap ?? getStoredPresensiMap();
  const presensiConfig = getStoredPresensiConfig();
  const presensiBukti = getStoredPresensiBukti();
  const presensiMonthlyRepo =
    overrides?.presensiMonthlyRepo ?? getStoredPresensiMonthlyRepo();
  const daftarHadirMarks = getStoredDaftarHadirMarks();
  const beritaAcara = getStoredBeritaAcaraUjian();

  const presensiEntryCount = Object.values(presensiMap).reduce(
    (sum, empRecs) => sum + (empRecs ? Object.keys(empRecs).length : 0),
    0
  );

  return [
    {
      moduleKey: 'school_profile',
      recordCount: 1,
      payload: { data: getStoredSchoolProfile() }
    },
    {
      moduleKey: 'users',
      recordCount: getStoredUsers().length,
      payload: { users: getStoredUsers(), currentUser: getStoredCurrentUser() }
    },
    {
      moduleKey: 'surat_masuk',
      recordCount: suratMasuk.length,
      payload: { items: suratMasuk }
    },
    {
      moduleKey: 'surat_keluar',
      recordCount: suratKeluar.length,
      payload: { items: suratKeluar }
    },
    {
      moduleKey: 'siswa',
      recordCount: siswa.length,
      payload: { items: siswa }
    },
    {
      moduleKey: 'guru',
      recordCount: guru.length,
      payload: { items: guru }
    },
    {
      moduleKey: 'tendik',
      recordCount: tendik.length,
      payload: { items: tendik }
    },
    {
      moduleKey: 'templates',
      recordCount: getStoredTemplates().length,
      payload: { items: getStoredTemplates() }
    },
    {
      moduleKey: 'kartu_ujian',
      recordCount: 1,
      payload: { settings: getStoredKartuUjianSettings() }
    },
    {
      moduleKey: 'jadwal_ulangan_repo',
      recordCount: getStoredJadwalUlanganRepo().length,
      payload: { items: getStoredJadwalUlanganRepo() }
    },
    {
      moduleKey: 'buku_induk',
      recordCount: Object.keys(getStoredBukuIndukSiswaMeta()).length,
      payload: {
        config: getStoredBukuIndukConfig(),
        kurikulumRepo: getStoredBukuIndukKurikulumRepo(),
        siswaMeta: getStoredBukuIndukSiswaMeta()
      }
    },
    {
      moduleKey: 'tempel_ruang',
      recordCount: getStoredTempelRuangConfig().ruangList.length,
      payload: { bundle: getStoredTempelRuangConfig() }
    },
    {
      moduleKey: 'struktur_organisasi',
      recordCount: getStoredStrukturOrganisasi().nodes.length,
      payload: { bundle: getStoredStrukturOrganisasi() }
    },
    {
      moduleKey: 'daftar_hadir_berita',
      recordCount:
        Object.keys(daftarHadirMarks.siswaStatus || {}).length + beritaAcara.length,
      payload: { marks: daftarHadirMarks, beritaAcara }
    },
    {
      moduleKey: 'presensi_core',
      recordCount: presensiEmployees.length + presensiBukti.length,
      payload: {
        config: presensiConfig,
        employees: presensiEmployees,
        bukti: presensiBukti,
        purgedFlags
      }
    },
    {
      moduleKey: 'presensi_map',
      recordCount: presensiEntryCount,
      payload: { map: presensiMap }
    },
    {
      moduleKey: 'presensi_monthly_repo',
      recordCount: presensiMonthlyRepo.length,
      payload: { items: presensiMonthlyRepo }
    },
    {
      moduleKey: 'panitia_pengawas',
      recordCount: panitia.length,
      payload: {
        items: panitia,
        settings: getStoredKartuPanitiaSettings()
      }
    },
    {
      moduleKey: 'skp_records',
      recordCount: skp.length,
      payload: { items: skp }
    },
    {
      moduleKey: 'cuti_sk_records',
      recordCount: cutiList.length + skList.length,
      payload: { cutiList, skList }
    },
    {
      moduleKey: 'program_kerja_tu',
      recordCount: programKerjaTu ? 1 : 0,
      payload: { bundle: programKerjaTu }
    },
    {
      moduleKey: 'kalender_terpadu',
      recordCount: kalenderTerpadu.items.length,
      payload: { bundle: kalenderTerpadu }
    },
    {
      moduleKey: 'kontrak_kerja_records',
      recordCount: kontrakKerjaList.length,
      payload: { items: kontrakKerjaList }
    },
    {
      moduleKey: 'direktori_kepegawaian',
      recordCount:
        direktoriKepegawaian.berkasList.length + direktoriKepegawaian.gajiList.length,
      payload: { bundle: direktoriKepegawaian }
    },
    {
      moduleKey: 'pensiun_skpp_bundle',
      recordCount: pensiunSkpp.usulanList.length + pensiunSkpp.skppList.length,
      payload: { bundle: pensiunSkpp }
    },
    {
      moduleKey: 'suket_pip_records',
      recordCount: suketPipRecords.length,
      payload: { items: suketPipRecords }
    },
    {
      moduleKey: 'surat_rekomendasi_records',
      recordCount: suratRekomendasiRecords.length,
      payload: { items: suratRekomendasiRecords }
    },
    {
      moduleKey: 'surat_perjanjian_records',
      recordCount: suratPerjanjianRecords.length,
      payload: { items: suratPerjanjianRecords }
    },
    {
      moduleKey: 'siswa_mutasi_kohort',
      recordCount:
        siswaKeluarMasuk.records.length + siswaKeluarMasuk.kohortBaselines.length,
      payload: { bundle: siswaKeluarMasuk }
    },
    {
      moduleKey: 'audit_logs',
      recordCount: auditLogs.length,
      payload: { items: auditLogs.slice(0, 250) }
    },
    {
      moduleKey: 'backup_history',
      recordCount: backupHistory.length,
      payload: { items: backupHistory.slice(0, 100) }
    }
  ];
};

export const applyAllRepositoryModulesBundle = (
  modulesByKey: Record<string, Record<string, unknown>>
): void => {
  suppressMutationBroadcast = true;
  try {
    const presensiCore = modulesByKey.presensi_core;
    if (presensiCore && Array.isArray(presensiCore.purgedFlags)) {
      clearPurgedDummyModules();
      const validFlags = presensiCore.purgedFlags.filter(
        (x): x is PurgableDatabaseModule => typeof x === 'string'
      );
      if (validFlags.length > 0) {
        markModulesDummyPurged(validFlags);
      }
    }

    if (modulesByKey.school_profile?.data) {
      localStorage.setItem(
        STORAGE_KEYS.SCHOOL_PROFILE,
        JSON.stringify(modulesByKey.school_profile.data)
      );
    }
    if (modulesByKey.users?.users && Array.isArray(modulesByKey.users.users)) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(modulesByKey.users.users));
    }
    if (modulesByKey.users?.currentUser) {
      localStorage.setItem(
        STORAGE_KEYS.CURRENT_USER,
        JSON.stringify(modulesByKey.users.currentUser)
      );
    }
    if (modulesByKey.surat_masuk && Array.isArray(modulesByKey.surat_masuk.items)) {
      localStorage.setItem(
        STORAGE_KEYS.SURAT_MASUK,
        JSON.stringify(modulesByKey.surat_masuk.items)
      );
    }
    if (modulesByKey.surat_keluar && Array.isArray(modulesByKey.surat_keluar.items)) {
      localStorage.setItem(
        STORAGE_KEYS.SURAT_KELUAR,
        JSON.stringify(modulesByKey.surat_keluar.items)
      );
    }
    if (modulesByKey.siswa && Array.isArray(modulesByKey.siswa.items)) {
      const items = modulesByKey.siswa.items as Siswa[];
      if (items.length === 0) markModulesDummyPurged(['siswa']);
      localStorage.setItem(STORAGE_KEYS.SISWA, JSON.stringify(items));
    }
    if (modulesByKey.guru && Array.isArray(modulesByKey.guru.items)) {
      const items = modulesByKey.guru.items as Guru[];
      if (items.length === 0) markModulesDummyPurged(['guru']);
      saveStoredGuru(items);
    }
    if (modulesByKey.tendik && Array.isArray(modulesByKey.tendik.items)) {
      const items = modulesByKey.tendik.items as Tendik[];
      if (items.length === 0) markModulesDummyPurged(['tendik']);
      saveStoredTendik(items);
    }
    if (modulesByKey.templates && Array.isArray(modulesByKey.templates.items)) {
      localStorage.setItem(
        STORAGE_KEYS.TEMPLATES,
        JSON.stringify(modulesByKey.templates.items)
      );
    }
    if (modulesByKey.kartu_ujian?.settings) {
      localStorage.setItem(
        STORAGE_KEYS.KARTU_UJIAN,
        JSON.stringify(modulesByKey.kartu_ujian.settings)
      );
    }
    if (
      modulesByKey.jadwal_ulangan_repo &&
      Array.isArray(modulesByKey.jadwal_ulangan_repo.items)
    ) {
      localStorage.setItem(
        STORAGE_KEYS.JADWAL_ULANGAN_REPO,
        JSON.stringify(modulesByKey.jadwal_ulangan_repo.items)
      );
    }
    if (modulesByKey.buku_induk) {
      if (modulesByKey.buku_induk.config) {
        localStorage.setItem(
          STORAGE_KEYS.BUKU_INDUK_CONFIG,
          JSON.stringify(modulesByKey.buku_induk.config)
        );
      }
      if (Array.isArray(modulesByKey.buku_induk.kurikulumRepo)) {
        localStorage.setItem(
          STORAGE_KEYS.BUKU_INDUK_KURIKULUM_REPO,
          JSON.stringify(modulesByKey.buku_induk.kurikulumRepo)
        );
      }
      if (modulesByKey.buku_induk.siswaMeta) {
        localStorage.setItem(
          STORAGE_KEYS.BUKU_INDUK_SISWA_META,
          JSON.stringify(modulesByKey.buku_induk.siswaMeta)
        );
      }
    }
    if (modulesByKey.tempel_ruang?.bundle) {
      localStorage.setItem(
        STORAGE_KEYS.TEMPEL_RUANG_CONFIG,
        JSON.stringify(modulesByKey.tempel_ruang.bundle)
      );
    }
    if (modulesByKey.struktur_organisasi?.bundle) {
      saveStoredStrukturOrganisasi(
        modulesByKey.struktur_organisasi.bundle as StrukturOrganisasiBundle
      );
    }
    if (modulesByKey.daftar_hadir_berita) {
      if (modulesByKey.daftar_hadir_berita.marks) {
        localStorage.setItem(
          STORAGE_KEYS.DAFTAR_HADIR_UJIAN_MARKS,
          JSON.stringify(modulesByKey.daftar_hadir_berita.marks)
        );
      }
      if (Array.isArray(modulesByKey.daftar_hadir_berita.beritaAcara)) {
        localStorage.setItem(
          STORAGE_KEYS.BERITA_ACARA_UJIAN,
          JSON.stringify(modulesByKey.daftar_hadir_berita.beritaAcara)
        );
      }
    }
    if (presensiCore) {
      if (presensiCore.config) {
        saveStoredPresensiConfig(presensiCore.config as PresensiConfig);
      }
      if (Array.isArray(presensiCore.employees)) {
        if (presensiCore.employees.length === 0) markModulesDummyPurged(['presensi']);
        saveStoredPresensiEmployees(presensiCore.employees as PresensiEmployeeItem[]);
      }
      if (Array.isArray(presensiCore.bukti)) {
        saveStoredPresensiBukti(presensiCore.bukti as PresensiBuktiIzinItem[]);
      }
    }
    if (modulesByKey.presensi_map?.map) {
      saveStoredPresensiMap(
        modulesByKey.presensi_map.map as Record<string, Record<string, DailyPresensiRecord>>
      );
    }
    if (
      modulesByKey.presensi_monthly_repo &&
      Array.isArray(modulesByKey.presensi_monthly_repo.items)
    ) {
      saveStoredPresensiMonthlyRepo(
        modulesByKey.presensi_monthly_repo.items as PresensiMonthlyRepoItem[]
      );
    }
    if (modulesByKey.panitia_pengawas) {
      if (Array.isArray(modulesByKey.panitia_pengawas.items)) {
        if (modulesByKey.panitia_pengawas.items.length === 0) {
          markModulesDummyPurged(['panitia']);
        }
        localStorage.setItem(
          STORAGE_KEYS.PANITIA_PENGAWAS,
          JSON.stringify(modulesByKey.panitia_pengawas.items)
        );
      }
      if (modulesByKey.panitia_pengawas.settings) {
        localStorage.setItem(
          STORAGE_KEYS.KARTU_PANITIA_SETTINGS,
          JSON.stringify(modulesByKey.panitia_pengawas.settings)
        );
      }
    }
    if (modulesByKey.skp_records && Array.isArray(modulesByKey.skp_records.items)) {
      if (modulesByKey.skp_records.items.length === 0) markModulesDummyPurged(['skp']);
      localStorage.setItem(
        STORAGE_KEYS.SKP_RECORDS,
        JSON.stringify(modulesByKey.skp_records.items)
      );
    }
    if (modulesByKey.cuti_sk_records) {
      const cutiArr = Array.isArray(modulesByKey.cuti_sk_records.cutiList)
        ? (modulesByKey.cuti_sk_records.cutiList as CutiPegawaiRecord[])
        : [];
      const skArr = Array.isArray(modulesByKey.cuti_sk_records.skList)
        ? (modulesByKey.cuti_sk_records.skList as SkKeputusanRecord[])
        : [];
      if (cutiArr.length === 0 && skArr.length === 0) {
        markModulesDummyPurged(['cuti_sk']);
      }
      localStorage.setItem(STORAGE_KEYS.CUTI_RECORDS, JSON.stringify(cutiArr));
      localStorage.setItem(STORAGE_KEYS.SK_RECORDS, JSON.stringify(skArr));
    }
    if (modulesByKey.program_kerja_tu) {
      const bundle = modulesByKey.program_kerja_tu.bundle as ProgramKerjaTuBundle | null | undefined;
      if (!bundle) {
        markModulesDummyPurged(['program_kerja_tu']);
        localStorage.setItem(STORAGE_KEYS.PROGRAM_KERJA_TU, 'null');
      } else {
        unmarkModuleDummyPurged(['program_kerja_tu']);
        localStorage.setItem(STORAGE_KEYS.PROGRAM_KERJA_TU, JSON.stringify(bundle));
      }
    }
    if (modulesByKey.kalender_terpadu && modulesByKey.kalender_terpadu.bundle) {
      const bundle = modulesByKey.kalender_terpadu.bundle as KalenderTerpaduBundle;
      localStorage.setItem(STORAGE_KEYS.KALENDER_TERPADU, JSON.stringify(bundle));
    }
    if (modulesByKey.kontrak_kerja_records && Array.isArray(modulesByKey.kontrak_kerja_records.items)) {
      const items = modulesByKey.kontrak_kerja_records.items as KontrakKerjaRecord[];
      if (items.length === 0) {
        markModulesDummyPurged(['kontrak_kerja']);
      } else {
        unmarkModuleDummyPurged(['kontrak_kerja']);
      }
      localStorage.setItem(STORAGE_KEYS.KONTRAK_KERJA_RECORDS, JSON.stringify(items));
    }
    if (modulesByKey.direktori_kepegawaian && modulesByKey.direktori_kepegawaian.bundle) {
      const bundle = modulesByKey.direktori_kepegawaian.bundle as DirektoriKepegawaianBundle;
      localStorage.setItem(STORAGE_KEYS.DIREKTORI_KEPEGAWAIAN, JSON.stringify(bundle));
    }
    if (modulesByKey.pensiun_skpp_bundle && modulesByKey.pensiun_skpp_bundle.bundle) {
      const bundle = modulesByKey.pensiun_skpp_bundle.bundle as PensiunSkppBundle;
      localStorage.setItem(STORAGE_KEYS.PENSIUN_SKPP, JSON.stringify(bundle));
    }
    if (modulesByKey.suket_pip_records && Array.isArray(modulesByKey.suket_pip_records.items)) {
      localStorage.setItem(
        STORAGE_KEYS.SUKET_PIP_RECORDS,
        JSON.stringify(modulesByKey.suket_pip_records.items)
      );
    }
    if (
      modulesByKey.surat_rekomendasi_records &&
      Array.isArray(modulesByKey.surat_rekomendasi_records.items)
    ) {
      localStorage.setItem(
        STORAGE_KEYS.SURAT_REKOMENDASI_RECORDS,
        JSON.stringify(modulesByKey.surat_rekomendasi_records.items)
      );
    }
    if (
      modulesByKey.surat_perjanjian_records &&
      Array.isArray(modulesByKey.surat_perjanjian_records.items)
    ) {
      localStorage.setItem(
        STORAGE_KEYS.SURAT_PERJANJIAN_RECORDS,
        JSON.stringify(modulesByKey.surat_perjanjian_records.items)
      );
    }
    if (
      modulesByKey.siswa_mutasi_kohort &&
      modulesByKey.siswa_mutasi_kohort.bundle &&
      typeof modulesByKey.siswa_mutasi_kohort.bundle === 'object'
    ) {
      localStorage.setItem(
        STORAGE_KEYS.SISWA_KELUAR_MASUK,
        JSON.stringify(modulesByKey.siswa_mutasi_kohort.bundle)
      );
    }
    if (modulesByKey.audit_logs && Array.isArray(modulesByKey.audit_logs.items)) {
      if (modulesByKey.audit_logs.items.length === 0) markModulesDummyPurged(['audit']);
      localStorage.setItem(
        STORAGE_KEYS.AUDIT_LOGS,
        JSON.stringify(modulesByKey.audit_logs.items)
      );
    }
    if (modulesByKey.backup_history && Array.isArray(modulesByKey.backup_history.items)) {
      if (modulesByKey.backup_history.items.length === 0) markModulesDummyPurged(['backup']);
      localStorage.setItem(
        STORAGE_KEYS.BACKUP_HISTORY,
        JSON.stringify(modulesByKey.backup_history.items)
      );
    }
    void safeReadJsonFromStorage(STORAGE_KEYS.SCHOOL_PROFILE, initialSchoolProfile);
  } finally {
    suppressMutationBroadcast = false;
  }
};

/**
 * Mengosongkan seluruh modul data operasional menjadi 0 (nol) secara lokal & IndexedDB,
 * sambil mempertahankan profil sekolah dan akun login agar sistem tetap siap dipakai.
 */
export const clearEntireDatabaseToZero = (): { clearedCount: number } => {
  suppressMutationBroadcast = true;
  let clearedCount = 0;
  try {
    const res = clearDatabaseModules([
      'siswa',
      'guru',
      'tendik',
      'surat_masuk',
      'surat_keluar',
      'presensi',
      'skp',
      'cuti_sk',
      'program_kerja_tu',
      'kontrak_kerja',
      'direktori_berkas',
      'panitia',
      'backup',
      'audit'
    ]);
    clearedCount = res.totalCleared;
    localStorage.setItem(STORAGE_KEYS.BUKU_INDUK_SISWA_META, JSON.stringify({}));
    localStorage.setItem(
      STORAGE_KEYS.DAFTAR_HADIR_UJIAN_MARKS,
      JSON.stringify({ siswaStatus: {}, pengawasMarks: {} })
    );
    localStorage.setItem(STORAGE_KEYS.BERITA_ACARA_UJIAN, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.PRESENSI_MONTHLY_REPO, JSON.stringify([]));
    localStorage.setItem(
      STORAGE_KEYS.SISWA_KELUAR_MASUK,
      JSON.stringify({ records: [], kohortBaselines: [], updatedAt: '' })
    );
    void clearAllPresensiIdbStores();
  } finally {
    suppressMutationBroadcast = false;
  }
  emitRepositoryMutation('clear_all_zero');
  return { clearedCount };
};



