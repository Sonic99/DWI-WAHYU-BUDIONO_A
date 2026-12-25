import {
  collection,
  doc,
  documentId,
  DocumentData,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryConstraint,
  QueryDocumentSnapshot,
  serverTimestamp,
  startAfter,
  Unsubscribe,
  where,
  writeBatch,
  WriteBatch
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  onAuthStateChanged,
  OperationType,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  testConnection,
  type FirebaseUser
} from '../firebase';
import {
  computeDeterministicHash,
  getInternalVaultMeta,
  getOrCreateDeviceId,
  readInternalVaultSnapshot,
  resetInternalVaultToZero,
  saveInternalVaultMeta,
  writeInternalVaultAndSingleBackupOnce
} from './internalVaultStorage';
import {
  applyAllRepositoryModulesBundle,
  clearEntireDatabaseToZero,
  exportAllRepositoryModulesBundle,
  getStoredSchoolProfile,
  REPOSITORY_MUTATION_EVENT,
  RepositoryModuleExportItem
} from './storageService';
import {
  bulkHydratePresensiMonthlyRepoToIdb,
  loadPresensiActiveStateFromIdb,
  loadPresensiMonthlyRepo,
  savePresensiActiveStateToIdb
} from './presensiRepoStorage';

export const AUTO_SAVE_DEBOUNCE_MS = 250; // 0,25 detik untuk repositori internal cepat
export const CLOUD_SYNC_COALESCE_MS = 1200; // >= 1 dtk coalescing untuk efisiensi kuota tulis Firestore

const BATCH_OP_LIMIT = 350;
const MODULE_PAGE_SIZE = 15;
const ARCHIVE_PAGE_SIZE = 12;
const LOG_PAGE_SIZE = 15;

export type ModuleGroupType = 'core' | 'akademik' | 'kepegawaian' | 'presensi' | 'arsip';

const MODULE_GROUP_MAP: Record<string, ModuleGroupType> = {
  school_profile: 'core',
  users: 'core',
  templates: 'core',
  surat_masuk: 'core',
  surat_keluar: 'core',
  siswa: 'akademik',
  kartu_ujian: 'akademik',
  jadwal_ulangan_repo: 'akademik',
  buku_induk: 'akademik',
  tempel_ruang: 'akademik',
  daftar_hadir_berita: 'akademik',
  suket_pip_records: 'akademik',
  surat_rekomendasi_records: 'akademik',
  surat_perjanjian_records: 'akademik',
  siswa_mutasi_kohort: 'akademik',
  guru: 'kepegawaian',
  tendik: 'kepegawaian',
  struktur_organisasi: 'kepegawaian',
  panitia_pengawas: 'kepegawaian',
  skp_records: 'kepegawaian',
  cuti_sk_records: 'kepegawaian',
  program_kerja_tu: 'kepegawaian',
  kalender_terpadu: 'kepegawaian',
  kontrak_kerja_records: 'kepegawaian',
  direktori_kepegawaian: 'kepegawaian',
  pensiun_skpp_bundle: 'kepegawaian',
  presensi_core: 'presensi',
  presensi_map: 'presensi',
  presensi_monthly_repo: 'presensi',
  audit_logs: 'arsip',
  backup_history: 'arsip'
};

export interface RepositorySyncStatus {
  phase: 'idle' | 'pending' | 'saving' | 'saved' | 'syncing_cloud' | 'error';
  debounceMs: number;
  lastSavedAt: string | null;
  lastChecksum: string | null;
  totalOperationalRecords: number;
  isClearedZero: boolean;
  singleBackupCount: number;
  cloudConnected: boolean;
  cloudUserEmail: string | null;
  cloudUserName: string | null;
  cloudUserId: string | null;
  cloudSyncedAt: string | null;
  cloudError: string | null;
  deviceId: string;
}

export interface CloudVaultCounts {
  modulesCount: number;
  presensiArchivesCount: number;
  activityLogsCount: number;
}

export interface CloudModuleSummaryItem {
  moduleKey: string;
  moduleGroup: ModuleGroupType;
  recordCount: number;
  updatedAtMs: number;
  checksum: string;
  isCleared: boolean;
}

export interface CloudPresensiArchiveSummaryItem {
  archiveId: string;
  year: number;
  month: number;
  label: string;
  note?: string;
  fileName?: string;
  importedBy?: string;
  employeeCount: number;
  recordedDayCount: number;
  isCleared: boolean;
  payload?: Record<string, unknown>;
}

export interface CloudActivityLogItem {
  logId: string;
  action: string;
  actor: string;
  detail: string;
  timestampIso: string;
  timestampMs: number;
  isCleared: boolean;
}

export interface PaginatedCloudResult<T> {
  items: T[];
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

const OPERATIONAL_MODULE_KEYS = new Set([
  'surat_masuk',
  'surat_keluar',
  'siswa',
  'guru',
  'tendik',
  'daftar_hadir_berita',
  'presensi_core',
  'presensi_map',
  'presensi_monthly_repo',
  'panitia_pengawas',
  'skp_records',
  'cuti_sk_records',
  'program_kerja_tu',
  'kalender_terpadu',
  'kontrak_kerja_records',
  'direktori_kepegawaian',
  'pensiun_skpp_bundle',
  'suket_pip_records',
  'surat_rekomendasi_records',
  'surat_perjanjian_records',
  'siswa_mutasi_kohort',
  'audit_logs',
  'backup_history'
]);

const MAX_INLINE_BLOB_LENGTH = 64000;
const MAX_CLOUD_MODULE_JSON_BYTES = 780000;

const toValidFirestoreId = (raw: unknown, fallbackPrefix: string): string => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 110);
  if (cleaned && /^[a-zA-Z0-9_\-]+$/.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
};

const getModuleGroup = (moduleKey: string): ModuleGroupType =>
  MODULE_GROUP_MAP[moduleKey] || 'core';

/**
 * Sanitasi objek native untuk Firestore (tanpa JSON.stringify):
 * - Menghapus key undefined agar Firestore tidak menolak payload
 * - Mengganti NaN/Infinity menjadi 0
 * - Memangkas inline base64 raksasa (>64KB) khusus pada salinan cloud jika terlalu besar agar aman < 1MB/dokumen
 */
export const sanitizeForFirestore = (
  value: unknown,
  stripOversizedDataUrls = true,
  depth = 0
): unknown => {
  if (depth > 20) return null;
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    if (
      stripOversizedDataUrls &&
      value.length > MAX_INLINE_BLOB_LENGTH &&
      value.startsWith('data:')
    ) {
      return '';
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter(item => item !== undefined)
      .map(item => sanitizeForFirestore(item, stripOversizedDataUrls, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v === undefined) return;
      out[k] = sanitizeForFirestore(v, stripOversizedDataUrls, depth + 1);
    });
    return out;
  }
  return String(value);
};

const fitCloudPayloadWithinLimit = (
  moduleKey: string,
  rawPayload: Record<string, unknown>
): Record<string, unknown> => {
  // Normalisasi: presensi_monthly_repo dan audit_logs disimpan sebagai subkoleksi terpisah,
  // sehingga dokumen module induk hanya menyimpan ringkasan ringan (< 5 KB).
  if (moduleKey === 'presensi_monthly_repo') {
    const items = Array.isArray(rawPayload.items) ? rawPayload.items : [];
    return {
      normalizedSubcollection: 'presensiArchives',
      itemCount: items.length,
      archiveIds: items
        .slice(0, 50)
        .map((it: any, idx: number) =>
          toValidFirestoreId(it?.id || `${it?.year || 2026}_${it?.month || idx + 1}`, 'arch')
        )
    };
  }
  if (moduleKey === 'audit_logs') {
    const items = Array.isArray(rawPayload.items) ? rawPayload.items : [];
    return {
      normalizedSubcollection: 'activityLogs',
      itemCount: items.length,
      latestLogIds: items
        .slice(0, 50)
        .map((it: any, idx: number) => toValidFirestoreId(it?.id || `log_${idx}`, 'log'))
    };
  }

  const sanitized = sanitizeForFirestore(rawPayload, true) as Record<string, unknown>;
  const estimatedSize = JSON.stringify(sanitized).length;
  if (estimatedSize <= MAX_CLOUD_MODULE_JSON_BYTES) {
    return sanitized;
  }
  if (moduleKey === 'backup_history' && Array.isArray(sanitized.items)) {
    return { items: sanitized.items.slice(0, 30) };
  }
  return sanitized;
};

type BatchOpFn = (batch: WriteBatch) => void;

class RepositorySyncEngine {
  private debounceTimer: number | null = null;
  private cloudDebounceTimer: number | null = null;
  private deferScheduleTimer: number | null = null;
  private isCommitting = false;
  private isSyncingCloud = false;
  private queuedCommit = false;
  private initialized = false;
  private currentFirebaseUser: FirebaseUser | null = null;
  private cloudUnsubscribe: Unsubscribe | null = null;
  private knownCloudModuleChecksums: Record<string, string> = {};
  private knownCloudArchiveChecksums: Record<string, string> = {};
  private knownCloudLogIds = new Set<string>();
  private knownCloudDocsExist = new Set<string>();
  private hasScannedCloudInventory = false;
  private lastKnownCloudMetaChecksum: string | null = null;
  private lastCloudSyncEpochMs = 0;
  private listeners = new Set<(status: RepositorySyncStatus) => void>();
  private onHydratedCallback: (() => void) | null = null;

  private status: RepositorySyncStatus = {
    phase: 'idle',
    debounceMs: AUTO_SAVE_DEBOUNCE_MS,
    lastSavedAt: getInternalVaultMeta()?.savedAt || null,
    lastChecksum: getInternalVaultMeta()?.checksum || null,
    totalOperationalRecords: getInternalVaultMeta()?.totalRecords || 0,
    isClearedZero: Boolean(getInternalVaultMeta()?.isCleared),
    singleBackupCount: 1,
    cloudConnected: false,
    cloudUserEmail: null,
    cloudUserName: null,
    cloudUserId: null,
    cloudSyncedAt: getInternalVaultMeta()?.cloudSyncedAt || null,
    cloudError: null,
    deviceId: getOrCreateDeviceId()
  };

  public subscribe(listener: (status: RepositorySyncStatus) => void): () => void {
    this.listeners.add(listener);
    listener({ ...this.status });
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getStatus(): RepositorySyncStatus {
    return { ...this.status };
  }

  private emitStatus(patch: Partial<RepositorySyncStatus>) {
    this.status = { ...this.status, ...patch };
    const snapshot = { ...this.status };
    this.listeners.forEach(fn => {
      try {
        fn(snapshot);
      } catch {
        // ignore listener errors
      }
    });
  }

  public start(onHydratedFromCloud: () => void): () => void {
    this.onHydratedCallback = onHydratedFromCloud;
    if (this.initialized || typeof window === 'undefined') {
      return () => {};
    }
    this.initialized = true;

    void testConnection().then(online => {
      if (!online) {
        this.emitStatus({
          cloudError: 'Koneksi ke server database cloud sedang offline.'
        });
      }
    });

    // Restore from internal IndexedDB vault if localStorage was wiped on same device
    void this.restoreFromInternalVaultIfLocalEmpty();

    const handleMutation = () => {
      if (this.deferScheduleTimer !== null) {
        window.clearTimeout(this.deferScheduleTimer);
      }
      this.deferScheduleTimer = window.setTimeout(() => {
        this.deferScheduleTimer = null;
        this.scheduleAutoSave();
      }, 0);
    };
    window.addEventListener(REPOSITORY_MUTATION_EVENT, handleMutation);

    const authUnsub = onAuthStateChanged(auth, async user => {
      this.currentFirebaseUser = user;
      if (this.cloudUnsubscribe) {
        this.cloudUnsubscribe();
        this.cloudUnsubscribe = null;
      }
      this.resetCloudMemoryCache();

      if (user && user.emailVerified) {
        this.emitStatus({
          cloudConnected: true,
          cloudUserEmail: user.email || null,
          cloudUserName: user.displayName || user.email || null,
          cloudUserId: user.uid,
          cloudError: null
        });
        await this.syncInitialOnAuth(user);
        this.attachCloudMetaListener(user);
      } else {
        this.emitStatus({
          cloudConnected: false,
          cloudUserEmail: user?.email || null,
          cloudUserName: user?.displayName || null,
          cloudUserId: user?.uid || null
        });
      }
    });

    // Perform initial 0.25s snapshot capture of current state once at startup
    this.scheduleAutoSave();

    return () => {
      window.removeEventListener(REPOSITORY_MUTATION_EVENT, handleMutation);
      authUnsub();
      if (this.cloudUnsubscribe) {
        this.cloudUnsubscribe();
        this.cloudUnsubscribe = null;
      }
      if (this.deferScheduleTimer !== null) {
        window.clearTimeout(this.deferScheduleTimer);
        this.deferScheduleTimer = null;
      }
      if (this.debounceTimer !== null) {
        window.clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      if (this.cloudDebounceTimer !== null) {
        window.clearTimeout(this.cloudDebounceTimer);
        this.cloudDebounceTimer = null;
      }
      this.initialized = false;
    };
  }

  private resetCloudMemoryCache(): void {
    this.knownCloudModuleChecksums = {};
    this.knownCloudArchiveChecksums = {};
    this.knownCloudLogIds.clear();
    this.knownCloudDocsExist.clear();
    this.hasScannedCloudInventory = false;
    this.lastCloudSyncEpochMs = 0;
  }

  private async restoreFromInternalVaultIfLocalEmpty(): Promise<void> {
    try {
      const bundleNow = exportAllRepositoryModulesBundle();
      const opCountNow = this.computeOperationalRecordCount(bundleNow);
      const localMeta = getInternalVaultMeta();
      if (opCountNow === 0 && localMeta && !localMeta.isCleared && localMeta.totalRecords > 0) {
        const snap = await readInternalVaultSnapshot('active');
        if (snap && !snap.isCleared && snap.modules && Object.keys(snap.modules).length > 0) {
          applyAllRepositoryModulesBundle(
            snap.modules as Record<string, Record<string, unknown>>
          );
          this.emitStatus({
            lastSavedAt: snap.savedAt,
            lastChecksum: snap.checksum,
            totalOperationalRecords: snap.totalRecords,
            isClearedZero: false,
            phase: 'saved'
          });
          this.onHydratedCallback?.();
        }
      }
    } catch {
      // ignore fallback errors
    }
  }

  private computeOperationalRecordCount(modules: RepositoryModuleExportItem[]): number {
    return modules.reduce(
      (acc, m) => (OPERATIONAL_MODULE_KEYS.has(m.moduleKey) ? acc + (m.recordCount || 0) : acc),
      0
    );
  }

  public scheduleAutoSave(): void {
    if (typeof window === 'undefined') return;
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }
    this.emitStatus({ phase: 'pending' });
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      void this.commitLocalAndScheduleCloud({ explicitUserTrigger: false });
    }, AUTO_SAVE_DEBOUNCE_MS);
  }

  public async saveAllToRepositoryNow(): Promise<{
    checksum: string;
    totalRecords: number;
    cloudSynced: boolean;
    backupUpdated: boolean;
    savedAt: string;
  }> {
    if (typeof window !== 'undefined') {
      if (this.debounceTimer !== null) {
        window.clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      if (this.cloudDebounceTimer !== null) {
        window.clearTimeout(this.cloudDebounceTimer);
        this.cloudDebounceTimer = null;
      }
    }
    return this.commitLocalAndScheduleCloud({ explicitUserTrigger: true });
  }

  private async buildCurrentRepositorySnapshot(): Promise<{
    modules: RepositoryModuleExportItem[];
    modulesMap: Record<string, Record<string, unknown>>;
    checksum: string;
    totalRecords: number;
    isCleared: boolean;
  }> {
    const [idbPresensi, idbMonthlyRepo] = await Promise.all([
      loadPresensiActiveStateFromIdb().catch(() => null),
      loadPresensiMonthlyRepo().catch(() => [])
    ]);
    const modules = exportAllRepositoryModulesBundle({
      ...(idbPresensi
        ? {
            presensiEmployees: idbPresensi.employees,
            presensiMap: idbPresensi.attendanceMap
          }
        : {}),
      presensiMonthlyRepo: idbMonthlyRepo
    });
    const modulesMap: Record<string, Record<string, unknown>> = {};
    modules.forEach(m => {
      modulesMap[m.moduleKey] = m.payload;
    });
    const totalRecords = this.computeOperationalRecordCount(modules);
    const isCleared = totalRecords === 0;
    const checksum = computeDeterministicHash(
      modules.map(m => [m.moduleKey, m.recordCount, m.payload])
    );
    return { modules, modulesMap, checksum, totalRecords, isCleared };
  }

  private async commitLocalAndScheduleCloud(options: {
    explicitUserTrigger: boolean;
  }): Promise<{
    checksum: string;
    totalRecords: number;
    cloudSynced: boolean;
    backupUpdated: boolean;
    savedAt: string;
  }> {
    if (this.isCommitting) {
      this.queuedCommit = true;
      const fallbackMeta = getInternalVaultMeta();
      return {
        checksum: fallbackMeta?.checksum || '',
        totalRecords: fallbackMeta?.totalRecords || 0,
        cloudSynced: false,
        backupUpdated: false,
        savedAt: fallbackMeta?.savedAt || new Date().toISOString()
      };
    }

    this.isCommitting = true;
    this.emitStatus({ phase: 'saving', cloudError: null });

    try {
      const snap = await this.buildCurrentRepositorySnapshot();

      // 1. Write to Internal IndexedDB Vault & Single Backup in 0.25s
      const vaultRes = await writeInternalVaultAndSingleBackupOnce({
        checksum: snap.checksum,
        totalRecords: snap.totalRecords,
        moduleCount: snap.modules.length,
        isCleared: snap.isCleared,
        modules: snap.modulesMap,
        forceSingleBackupOverwrite: options.explicitUserTrigger
      });

      this.emitStatus({
        phase: 'saved',
        lastSavedAt: vaultRes.meta.savedAt,
        lastChecksum: vaultRes.meta.checksum,
        totalOperationalRecords: vaultRes.meta.totalRecords,
        isClearedZero: vaultRes.meta.isCleared,
        singleBackupCount: 1
      });

      let cloudSynced = false;
      const user = this.currentFirebaseUser || auth.currentUser;
      if (user && user.emailVerified) {
        if (options.explicitUserTrigger) {
          cloudSynced = await this.pushModulesToFirestoreBatched(user, snap);
        } else if (
          this.lastKnownCloudMetaChecksum !== snap.checksum ||
          snap.isCleared !== Boolean(getInternalVaultMeta()?.isCleared)
        ) {
          this.scheduleCoalescedCloudSync(user);
        }
      }

      return {
        checksum: vaultRes.meta.checksum,
        totalRecords: vaultRes.meta.totalRecords,
        cloudSynced,
        backupUpdated: vaultRes.backupUpdated,
        savedAt: vaultRes.meta.savedAt
      };
    } catch (err: any) {
      this.emitStatus({
        phase: 'error',
        cloudError: err?.message || 'Gagal menyimpan ke repositori.'
      });
      throw err;
    } finally {
      this.isCommitting = false;
      if (this.queuedCommit) {
        this.queuedCommit = false;
        this.scheduleAutoSave();
      }
    }
  }

  private scheduleCoalescedCloudSync(user: FirebaseUser): void {
    if (typeof window === 'undefined') return;
    if (this.cloudDebounceTimer !== null) {
      window.clearTimeout(this.cloudDebounceTimer);
    }
    this.cloudDebounceTimer = window.setTimeout(async () => {
      this.cloudDebounceTimer = null;
      if (this.isSyncingCloud) return;
      const activeUser = this.currentFirebaseUser || auth.currentUser || user;
      if (!activeUser || !activeUser.emailVerified) return;
      try {
        const snap = await this.buildCurrentRepositorySnapshot();
        await this.pushModulesToFirestoreBatched(activeUser, snap);
      } catch {
        // Error surfaced in status via handleFirestoreError
      }
    }, CLOUD_SYNC_COALESCE_MS);
  }

  /**
   * Memindai daftar eksistensi dokumen cloud secara terpaginasi (sekali per sesi bila cache kosong)
   * sehingga proses push batch mengetahui dokumen mana yang create vs update tanpa 20+ getDoc() sekuensial.
   */
  private async ensureCloudInventoryScanned(user: FirebaseUser): Promise<void> {
    if (this.hasScannedCloudInventory) return;

    const metaRef = doc(db, 'repositories', user.uid);
    try {
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists()) {
        this.knownCloudDocsExist.add('__meta__');
        const metaData = metaSnap.data();
        this.lastKnownCloudMetaChecksum = String(metaData.checksum || '');
        this.lastCloudSyncEpochMs = Number(metaData.lastSyncEpochMs || 0);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `repositories/${user.uid}`);
    }

    // Bounded paginated scan of modules
    let modCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', user.uid),
        orderBy(documentId()),
        limit(MODULE_PAGE_SIZE)
      ];
      if (modCursor) constraints.push(startAfter(modCursor));
      let snap;
      try {
        snap = await getDocs(
          query(collection(db, 'repositories', user.uid, 'modules'), ...constraints)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `repositories/${user.uid}/modules`);
      }
      snap.forEach(d => {
        this.knownCloudDocsExist.add(`mod:${d.id}`);
        const data = d.data();
        if (typeof data.checksum === 'string') {
          this.knownCloudModuleChecksums[d.id] = data.checksum;
        }
      });
      if (snap.docs.length < MODULE_PAGE_SIZE) break;
      modCursor = snap.docs[snap.docs.length - 1];
    }

    // Bounded scan of existing archive IDs & log IDs (newest first)
    let archCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', user.uid),
        orderBy(documentId()),
        limit(ARCHIVE_PAGE_SIZE)
      ];
      if (archCursor) constraints.push(startAfter(archCursor));
      let snap;
      try {
        snap = await getDocs(
          query(collection(db, 'repositories', user.uid, 'presensiArchives'), ...constraints)
        );
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `repositories/${user.uid}/presensiArchives`
        );
      }
      snap.forEach(d => {
        this.knownCloudDocsExist.add(`arch:${d.id}`);
        const data = d.data();
        const hash = computeDeterministicHash([
          data.year,
          data.month,
          data.label,
          data.employeeCount,
          data.recordedDayCount,
          data.isCleared
        ]);
        this.knownCloudArchiveChecksums[d.id] = hash;
      });
      if (snap.docs.length < ARCHIVE_PAGE_SIZE) break;
      archCursor = snap.docs[snap.docs.length - 1];
    }

    // Fetch latest page of active activityLogs IDs (matches composite index in firestore.indexes.json)
    try {
      const logSnap = await getDocs(
        query(
          collection(db, 'repositories', user.uid, 'activityLogs'),
          where('ownerId', '==', user.uid),
          where('isCleared', '==', false),
          orderBy('timestampMs', 'desc'),
          orderBy(documentId()),
          limit(60)
        )
      );
      logSnap.forEach(d => {
        this.knownCloudDocsExist.add(`log:${d.id}`);
        this.knownCloudLogIds.add(d.id);
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `repositories/${user.uid}/activityLogs`);
    }

    this.hasScannedCloudInventory = true;
  }

  private async commitBatchOps(
    ops: BatchOpFn[],
    errorPath: string
  ): Promise<void> {
    if (ops.length === 0) return;
    for (let i = 0; i < ops.length; i += BATCH_OP_LIMIT) {
      const chunk = ops.slice(i, i + BATCH_OP_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach(fn => fn(batch));
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, errorPath);
      }
    }
  }

  /**
   * Sinkronisasi penulisan ke Firestore menggunakan writeBatch (atomik + inkremental):
   * - Parent /repositories/{uid} ditulis bersama modul yang berubah & subkoleksi baru dalam batch atomik
   * - Modul yang checksumnya identik dilewati (skip no-op writes)
   */
  private async pushModulesToFirestoreBatched(
    user: FirebaseUser,
    snap: {
      modules: RepositoryModuleExportItem[];
      checksum: string;
      totalRecords: number;
      isCleared: boolean;
    }
  ): Promise<boolean> {
    if (this.lastKnownCloudMetaChecksum === snap.checksum && !snap.isCleared) {
      return true;
    }
    if (this.isSyncingCloud) return false;

    this.isSyncingCloud = true;
    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });

    try {
      await this.ensureCloudInventoryScanned(user);

      const nowMs = Date.now();
      const deviceId = getOrCreateDeviceId().trim().slice(0, 128) || `dev-${nowMs.toString(36)}`;
      const profile = getStoredSchoolProfile();
      const metaPath = `repositories/${user.uid}`;
      const metaRef = doc(db, 'repositories', user.uid);

      // Guard against stale cache when metaRef already exists remotely (prevents set() overwriting immutable createdAt)
      let parentExists = this.knownCloudDocsExist.has('__meta__');
      if (!parentExists) {
        try {
          const checkMetaSnap = await getDoc(metaRef);
          if (checkMetaSnap.exists()) {
            parentExists = true;
            this.knownCloudDocsExist.add('__meta__');
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, metaPath);
        }
      }

      const safeModules = snap.modules.slice(0, 50);
      const baseMetaFields = {
        ownerId: user.uid,
        checksum: (snap.checksum || 'v1-empty').slice(0, 128),
        totalRecords: Math.min(1_000_000, Math.max(0, Math.trunc(Number(snap.totalRecords) || 0))),
        moduleCount: Math.min(50, Math.max(0, safeModules.length)),
        isCleared: Boolean(snap.isCleared),
        deviceId,
        lastSyncEpochMs: Math.max(0, Math.trunc(nowMs)),
        schoolName: (profile.namaSekolah || 'SMA Negeri 9 Surabaya').slice(0, 200),
        ownerEmail: (user.email || '').slice(0, 200)
      };

      const ops: BatchOpFn[] = [];
      const pendingModuleChecksums: Record<string, string> = {};
      const pendingArchiveChecksums: Record<string, string> = {};
      const pendingLogIds: string[] = [];
      const newlyCreatedKeys: string[] = [];

      // 1. Parent Meta Vault write MUST be queued in the first batch so getAfter() passes for subcollections
      ops.push(batch => {
        if (!parentExists) {
          batch.set(metaRef, {
            ...baseMetaFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          newlyCreatedKeys.push('__meta__');
        } else {
          batch.update(metaRef, {
            checksum: baseMetaFields.checksum,
            totalRecords: baseMetaFields.totalRecords,
            moduleCount: baseMetaFields.moduleCount,
            isCleared: baseMetaFields.isCleared,
            deviceId: baseMetaFields.deviceId,
            lastSyncEpochMs: baseMetaFields.lastSyncEpochMs,
            schoolName: baseMetaFields.schoolName,
            ownerEmail: baseMetaFields.ownerEmail,
            updatedAt: serverTimestamp()
          });
        }
      });

      // 2. Changed Module Documents
      const seenModuleKeys = new Set<string>();
      for (const mod of safeModules) {
        const safeModKey = toValidFirestoreId(mod.moduleKey, 'mod').slice(0, 64);
        if (!safeModKey || seenModuleKeys.has(safeModKey)) continue;
        seenModuleKeys.add(safeModKey);

        const compactPayload = fitCloudPayloadWithinLimit(mod.moduleKey, mod.payload);
        // Ensure payload map never exceeds firestore.rules 40-key limit
        const payloadKeys = Object.keys(compactPayload);
        if (payloadKeys.length > 40) continue;

        const modChecksum = computeDeterministicHash([mod.recordCount, compactPayload]).slice(0, 128);
        if (this.knownCloudModuleChecksums[safeModKey] === modChecksum && !snap.isCleared) {
          continue;
        }

        const modRef = doc(db, 'repositories', user.uid, 'modules', safeModKey);
        const modExists = this.knownCloudDocsExist.has(`mod:${safeModKey}`);
        const isModCleared = snap.isCleared && OPERATIONAL_MODULE_KEYS.has(mod.moduleKey);
        const safeRecordCount = isModCleared
          ? 0
          : Math.min(500_000, Math.max(0, Math.trunc(Number(mod.recordCount) || 0)));
        const modGroup = getModuleGroup(mod.moduleKey);

        pendingModuleChecksums[safeModKey] = modChecksum;

        ops.push(batch => {
          if (!modExists) {
            batch.set(modRef, {
              ownerId: user.uid,
              moduleKey: safeModKey,
              moduleGroup: modGroup,
              checksum: modChecksum,
              recordCount: safeRecordCount,
              isCleared: isModCleared,
              updatedAtMs: nowMs,
              payload: compactPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
            newlyCreatedKeys.push(`mod:${mod.moduleKey}`);
          } else {
            batch.update(modRef, {
              moduleGroup: modGroup,
              checksum: modChecksum,
              recordCount: safeRecordCount,
              isCleared: isModCleared,
              updatedAtMs: nowMs,
              payload: compactPayload,
              updatedAt: serverTimestamp()
            });
          }
        });
      }

      // 3. Normalized Subcollection: presensiArchives/{archiveId}
      const monthlyRepoMod = snap.modules.find(m => m.moduleKey === 'presensi_monthly_repo');
      const archiveItems = Array.isArray(monthlyRepoMod?.payload?.items)
        ? (monthlyRepoMod.payload.items as any[])
        : [];
      const activeArchiveIds = new Set<string>();

      for (const rawItem of archiveItems.slice(0, 60)) {
        const archiveId = toValidFirestoreId(
          rawItem?.id || `${rawItem?.year || 2026}_${rawItem?.month || 1}`,
          'arch'
        );
        if (activeArchiveIds.has(archiveId)) continue;
        activeArchiveIds.add(archiveId);
        const year = Math.min(2100, Math.max(2000, Math.trunc(Number(rawItem?.year) || 2026)));
        const month = Math.min(12, Math.max(1, Math.trunc(Number(rawItem?.month) || 1)));
        const label = (String(rawItem?.label || '').trim() || `${month}/${year}`).slice(0, 160);
        const employeeCount = Math.min(
          5000,
          Math.max(
            0,
            Math.trunc(
              Number(rawItem?.employeeCount) ||
                (Array.isArray(rawItem?.employees) ? rawItem.employees.length : 0)
            )
          )
        );
        const recordedDayCount = Math.min(
          200000,
          Math.max(0, Math.trunc(Number(rawItem?.recordedDayCount) || 0))
        );
        const isCleared = Boolean(snap.isCleared);
        const archHash = computeDeterministicHash([
          year,
          month,
          label,
          employeeCount,
          recordedDayCount,
          isCleared
        ]);

        if (this.knownCloudArchiveChecksums[archiveId] === archHash) {
          continue;
        }
        pendingArchiveChecksums[archiveId] = archHash;

        const archRef = doc(db, 'repositories', user.uid, 'presensiArchives', archiveId);
        const archExists = this.knownCloudDocsExist.has(`arch:${archiveId}`);
        const cleanPayload = sanitizeForFirestore(
          {
            id: archiveId,
            year,
            month,
            label,
            employees: Array.isArray(rawItem?.employees) ? rawItem.employees : [],
            monthAttendanceMap:
              rawItem?.monthAttendanceMap && typeof rawItem.monthAttendanceMap === 'object'
                ? rawItem.monthAttendanceMap
                : {}
          },
          true
        ) as Record<string, unknown>;

        const noteStr = rawItem?.note ? String(rawItem.note).slice(0, 300) : undefined;
        const fileNameStr = rawItem?.fileName ? String(rawItem.fileName).slice(0, 180) : undefined;
        const importedByStr = rawItem?.importedBy
          ? String(rawItem.importedBy).slice(0, 120)
          : undefined;

        ops.push(batch => {
          const commonFields: Record<string, unknown> = {
            year,
            month,
            label,
            ...(noteStr ? { note: noteStr } : {}),
            ...(fileNameStr ? { fileName: fileNameStr } : {}),
            ...(importedByStr ? { importedBy: importedByStr } : {}),
            employeeCount,
            recordedDayCount,
            isCleared,
            payload: cleanPayload,
            updatedAt: serverTimestamp()
          };
          if (!archExists) {
            batch.set(archRef, {
              ownerId: user.uid,
              archiveId,
              ...commonFields,
              createdAt: serverTimestamp()
            });
            newlyCreatedKeys.push(`arch:${archiveId}`);
          } else {
            batch.update(archRef, commonFields);
          }
        });
      }

      // Mark removed/cleared archives as isCleared: true in batch if repository cleared
      if (snap.isCleared) {
        Object.keys(this.knownCloudArchiveChecksums).forEach(existingId => {
          if (!activeArchiveIds.has(existingId)) {
            const archRef = doc(db, 'repositories', user.uid, 'presensiArchives', existingId);
            ops.push(batch => {
              batch.update(archRef, {
                isCleared: true,
                updatedAt: serverTimestamp()
              });
            });
          }
        });
      }

      // 4. Normalized Subcollection: activityLogs/{logId}
      // Deduplicate IDs and verify existence for uncached candidate IDs so batch.set() never overwrites an existing log doc.
      const auditMod = snap.modules.find(m => m.moduleKey === 'audit_logs');
      const auditItems = Array.isArray(auditMod?.payload?.items)
        ? (auditMod.payload.items as any[])
        : [];
      const candidateLogs: Array<{ id: string; raw: any }> = [];
      const seenLogIds = new Set<string>();
      for (const rawLog of auditItems.slice(0, 40)) {
        const logId = toValidFirestoreId(rawLog?.id, 'log');
        if (seenLogIds.has(logId)) continue;
        seenLogIds.add(logId);
        if (this.knownCloudLogIds.has(logId) && !snap.isCleared) continue;
        candidateLogs.push({ id: logId, raw: rawLog });
      }

      // Check Firestore existence via direct getDoc (index-free, catches cleared & older logs too)
      const uncachedLogIds = candidateLogs
        .map(c => c.id)
        .filter(id => !this.knownCloudDocsExist.has(`log:${id}`));
      for (let start = 0; start < uncachedLogIds.length; start += 10) {
        const slice = uncachedLogIds.slice(start, start + 10);
        try {
          const snaps = await Promise.all(
            slice.map(id => getDoc(doc(db, 'repositories', user.uid, 'activityLogs', id)))
          );
          snaps.forEach((docSnap, idx) => {
            if (docSnap.exists()) {
              const id = slice[idx];
              this.knownCloudDocsExist.add(`log:${id}`);
              this.knownCloudLogIds.add(id);
            }
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `repositories/${user.uid}/activityLogs`);
        }
      }

      for (const { id: logId, raw: rawLog } of candidateLogs) {
        const logExists = this.knownCloudDocsExist.has(`log:${logId}`);
        if (logExists && !snap.isCleared) continue;

        const logRef = doc(db, 'repositories', user.uid, 'activityLogs', logId);
        const rawTs = String(rawLog?.timestamp || '').trim().slice(0, 48);
        const timestampIso = rawTs.length >= 10 ? rawTs : new Date().toISOString();
        const parsedMs = Date.parse(timestampIso);
        const timestampMs = Number.isFinite(parsedMs) && parsedMs >= 0 ? Math.trunc(parsedMs) : nowMs;
        const action = (String(rawLog?.action || '').trim() || 'AKTIVITAS').slice(0, 80);
        const actor = (
          String(rawLog?.actor || rawLog?.userName || '').trim() ||
          String(user.displayName || '').trim() ||
          'Operator'
        ).slice(0, 120);
        const detail = (String(rawLog?.detail || rawLog?.details || '').trim() || '-').slice(0, 500);

        pendingLogIds.push(logId);
        ops.push(batch => {
          if (!logExists) {
            batch.set(logRef, {
              ownerId: user.uid,
              logId,
              action,
              actor,
              detail,
              timestampIso,
              timestampMs,
              isCleared: Boolean(snap.isCleared),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
            newlyCreatedKeys.push(`log:${logId}`);
          } else {
            batch.update(logRef, {
              action,
              actor,
              detail,
              timestampIso,
              timestampMs,
              isCleared: Boolean(snap.isCleared),
              updatedAt: serverTimestamp()
            });
          }
        });
      }

      if (snap.isCleared) {
        this.knownCloudLogIds.forEach(existingLogId => {
          if (!pendingLogIds.includes(existingLogId)) {
            const logRef = doc(db, 'repositories', user.uid, 'activityLogs', existingLogId);
            ops.push(batch => {
              batch.update(logRef, {
                isCleared: true,
                updatedAt: serverTimestamp()
              });
            });
          }
        });
      }

      // Commit all writes atomically in chunks!
      await this.commitBatchOps(ops, metaPath);

      newlyCreatedKeys.forEach(k => this.knownCloudDocsExist.add(k));
      Object.assign(this.knownCloudModuleChecksums, pendingModuleChecksums);
      Object.assign(this.knownCloudArchiveChecksums, pendingArchiveChecksums);
      pendingLogIds.forEach(id => this.knownCloudLogIds.add(id));

      this.lastKnownCloudMetaChecksum = snap.checksum;
      this.lastCloudSyncEpochMs = nowMs;
      const syncedAt = new Date().toISOString();
      const curMeta = getInternalVaultMeta();
      if (curMeta) {
        saveInternalVaultMeta({
          ...curMeta,
          cloudSyncedAt: syncedAt,
          cloudChecksum: snap.checksum
        });
      }
      this.emitStatus({
        phase: 'saved',
        cloudSyncedAt: syncedAt,
        cloudError: null
      });
      return true;
    } finally {
      this.isSyncingCloud = false;
    }
  }

  private async syncInitialOnAuth(user: FirebaseUser): Promise<void> {
    const metaPath = `repositories/${user.uid}`;
    const metaRef = doc(db, 'repositories', user.uid);
    let cloudMetaSnap;
    try {
      cloudMetaSnap = await getDoc(metaRef);
    } catch (err) {
      this.emitStatus({
        cloudError: 'Gagal membaca status repositori cloud.'
      });
      handleFirestoreError(err, OperationType.GET, metaPath);
    }

    const localSnap = await this.buildCurrentRepositorySnapshot();

    if (!cloudMetaSnap.exists()) {
      await this.pushModulesToFirestoreBatched(user, localSnap);
      return;
    }

    this.knownCloudDocsExist.add('__meta__');
    this.hasScannedCloudInventory = false;
    const cloudData = cloudMetaSnap.data();
    const cloudChecksum = String(cloudData.checksum || '');
    const cloudCleared = Boolean(cloudData.isCleared);
    this.lastKnownCloudMetaChecksum = cloudChecksum;

    if (cloudCleared) {
      if (!localSnap.isCleared || localSnap.totalRecords > 0) {
        clearEntireDatabaseToZero();
        await resetInternalVaultToZero();
        this.emitStatus({
          phase: 'saved',
          totalOperationalRecords: 0,
          isClearedZero: true,
          lastChecksum: cloudChecksum,
          cloudSyncedAt: new Date().toISOString()
        });
        this.onHydratedCallback?.();
      }
      return;
    }

    if (cloudChecksum && cloudChecksum !== localSnap.checksum) {
      await this.pullFromCloudInternal(user, cloudChecksum, false);
    } else {
      this.emitStatus({
        cloudSyncedAt: new Date().toISOString(),
        phase: 'saved'
      });
    }
  }

  public async pullFromCloudNow(): Promise<{
    restoredModules: number;
    totalRecords: number;
    isClearedZero: boolean;
  }> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      throw new Error(
        'Silakan masuk dengan akun Google terlebih dahulu untuk menyinkronkan dari cloud.'
      );
    }
    const metaRef = doc(db, 'repositories', user.uid);
    let metaSnap;
    try {
      metaSnap = await getDoc(metaRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `repositories/${user.uid}`);
    }
    if (!metaSnap.exists()) {
      const localSnap = await this.buildCurrentRepositorySnapshot();
      await this.pushModulesToFirestoreBatched(user, localSnap);
      return {
        restoredModules: localSnap.modules.length,
        totalRecords: localSnap.totalRecords,
        isClearedZero: localSnap.isCleared
      };
    }
    this.knownCloudDocsExist.add('__meta__');
    const data = metaSnap.data();
    if (data.isCleared) {
      clearEntireDatabaseToZero();
      await resetInternalVaultToZero();
      this.emitStatus({
        totalOperationalRecords: 0,
        isClearedZero: true,
        phase: 'saved',
        cloudSyncedAt: new Date().toISOString()
      });
      this.onHydratedCallback?.();
      return { restoredModules: 0, totalRecords: 0, isClearedZero: true };
    }
    return this.pullFromCloudInternal(user, String(data.checksum || ''), false);
  }

  /**
   * Tarik data cloud secara terpaginasi + inkremental:
   * - Hanya membaca modul yang berubah bila `incrementalOnly` dan `lastCloudSyncEpochMs > 0`
   * - Seluruh kueri dibatasi `limit(...)` + `startAfter(lastDoc)`
   */
  private async pullFromCloudInternal(
    user: FirebaseUser,
    cloudChecksum: string,
    incrementalOnly: boolean
  ): Promise<{
    restoredModules: number;
    totalRecords: number;
    isClearedZero: boolean;
  }> {
    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });
    const modulesPath = `repositories/${user.uid}/modules`;
    const downloadedModulesMap: Record<string, Record<string, unknown>> = {};
    let totalRecords = 0;

    // 1. Bounded paginated module reads (with optional incremental timestamp filter)
    let modCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [where('ownerId', '==', user.uid)];
      if (incrementalOnly && this.lastCloudSyncEpochMs > 0) {
        constraints.push(
          where('updatedAtMs', '>', this.lastCloudSyncEpochMs),
          orderBy('updatedAtMs', 'desc'),
          orderBy(documentId())
        );
      } else {
        constraints.push(orderBy(documentId()));
      }
      constraints.push(limit(MODULE_PAGE_SIZE));
      if (modCursor) constraints.push(startAfter(modCursor));

      let snap;
      try {
        snap = await getDocs(
          query(collection(db, 'repositories', user.uid, 'modules'), ...constraints)
        );
      } catch (err) {
        this.emitStatus({
          phase: 'error',
          cloudError: 'Gagal mengunduh modul dari repositori cloud.'
        });
        handleFirestoreError(err, OperationType.LIST, modulesPath);
      }

      snap.forEach(docSnap => {
        const d = docSnap.data();
        this.knownCloudDocsExist.add(`mod:${docSnap.id}`);
        if (d && typeof d.moduleKey === 'string' && d.payload && typeof d.payload === 'object') {
          if (typeof d.checksum === 'string') {
            this.knownCloudModuleChecksums[d.moduleKey] = d.checksum;
          }
          if (
            d.moduleKey !== 'presensi_monthly_repo' &&
            d.moduleKey !== 'audit_logs'
          ) {
            downloadedModulesMap[d.moduleKey] = d.payload as Record<string, unknown>;
          } else if (Array.isArray(d.payload.items)) {
            // Backward compatibility with legacy inline arrays
            downloadedModulesMap[d.moduleKey] = d.payload as Record<string, unknown>;
          }
          if (OPERATIONAL_MODULE_KEYS.has(d.moduleKey)) {
            totalRecords += Number(d.recordCount || 0);
          }
        }
      });

      if (snap.docs.length < MODULE_PAGE_SIZE) break;
      modCursor = snap.docs[snap.docs.length - 1];
    }

    // 2. Paginated load of active presensiArchives subcollection (if not already populated inline)
    const hydratedArchives: any[] = [];
    let archCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', user.uid),
        where('isCleared', '==', false),
        orderBy('year', 'desc'),
        orderBy('month', 'desc'),
        orderBy(documentId()),
        limit(ARCHIVE_PAGE_SIZE)
      ];
      if (archCursor) constraints.push(startAfter(archCursor));

      let archSnap;
      try {
        archSnap = await getDocs(
          query(collection(db, 'repositories', user.uid, 'presensiArchives'), ...constraints)
        );
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.LIST,
          `repositories/${user.uid}/presensiArchives`
        );
      }

      archSnap.forEach(docSnap => {
        const d = docSnap.data();
        this.knownCloudDocsExist.add(`arch:${docSnap.id}`);
        if (d?.payload && typeof d.payload === 'object') {
          hydratedArchives.push(d.payload);
          const archHash = computeDeterministicHash([
            d.year,
            d.month,
            d.label,
            d.employeeCount,
            d.recordedDayCount,
            Boolean(d.isCleared)
          ]);
          this.knownCloudArchiveChecksums[docSnap.id] = archHash;
        }
      });

      if (archSnap.docs.length < ARCHIVE_PAGE_SIZE) break;
      archCursor = archSnap.docs[archSnap.docs.length - 1];
    }

    if (hydratedArchives.length > 0) {
      downloadedModulesMap.presensi_monthly_repo = { items: hydratedArchives };
    }

    // 3. Load latest bounded page of activityLogs subcollection (newest 30 entries)
    try {
      const logSnap = await getDocs(
        query(
          collection(db, 'repositories', user.uid, 'activityLogs'),
          where('ownerId', '==', user.uid),
          where('isCleared', '==', false),
          orderBy('timestampMs', 'desc'),
          orderBy(documentId()),
          limit(30)
        )
      );
      if (logSnap.docs.length > 0) {
        const logs: any[] = [];
        logSnap.forEach(docSnap => {
          const d = docSnap.data();
          this.knownCloudDocsExist.add(`log:${docSnap.id}`);
          this.knownCloudLogIds.add(docSnap.id);
          logs.push({
            id: d.logId || docSnap.id,
            action: d.action,
            actor: d.actor,
            detail: d.detail,
            timestamp: d.timestampIso
          });
        });
        downloadedModulesMap.audit_logs = { items: logs };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `repositories/${user.uid}/activityLogs`);
    }

    // Only mark inventory scanned after a full (non-incremental) pull;
    // incremental pulls skip unchanged docs so they cannot prove absence of older docs.
    if (!incrementalOnly) {
      this.hasScannedCloudInventory = false;
    }
    const restoredModules = Object.keys(downloadedModulesMap).length;
    if (restoredModules > 0) {
      applyAllRepositoryModulesBundle(downloadedModulesMap);
      if (downloadedModulesMap.presensi_core?.employees || downloadedModulesMap.presensi_map?.map) {
        await savePresensiActiveStateToIdb(
          Array.isArray(downloadedModulesMap.presensi_core?.employees)
            ? (downloadedModulesMap.presensi_core.employees as any[])
            : [],
          downloadedModulesMap.presensi_map?.map &&
            typeof downloadedModulesMap.presensi_map.map === 'object'
            ? (downloadedModulesMap.presensi_map.map as any)
            : {}
        );
      }
      if (
        downloadedModulesMap.presensi_monthly_repo &&
        Array.isArray(downloadedModulesMap.presensi_monthly_repo.items)
      ) {
        await bulkHydratePresensiMonthlyRepoToIdb(
          downloadedModulesMap.presensi_monthly_repo.items as any[]
        );
      }
      const localAfter = await this.buildCurrentRepositorySnapshot();
      await writeInternalVaultAndSingleBackupOnce({
        checksum: cloudChecksum || localAfter.checksum,
        totalRecords: localAfter.totalRecords,
        moduleCount: localAfter.modules.length,
        isCleared: localAfter.isCleared,
        modules: localAfter.modulesMap,
        forceSingleBackupOverwrite: true
      });
      this.lastKnownCloudMetaChecksum = cloudChecksum || localAfter.checksum;
      this.lastCloudSyncEpochMs = Date.now();
      const syncedAt = new Date().toISOString();
      this.emitStatus({
        phase: 'saved',
        lastSavedAt: syncedAt,
        lastChecksum: cloudChecksum || localAfter.checksum,
        totalOperationalRecords: localAfter.totalRecords,
        isClearedZero: localAfter.isCleared,
        cloudSyncedAt: syncedAt,
        cloudError: null
      });
      this.onHydratedCallback?.();
      return {
        restoredModules,
        totalRecords: localAfter.totalRecords,
        isClearedZero: localAfter.isCleared
      };
    }

    this.emitStatus({ phase: 'saved', cloudSyncedAt: new Date().toISOString() });
    return { restoredModules: 0, totalRecords, isClearedZero: totalRecords === 0 };
  }

  private attachCloudMetaListener(user: FirebaseUser): void {
    const metaPath = `repositories/${user.uid}`;
    const metaRef = doc(db, 'repositories', user.uid);
    const localDeviceId = getOrCreateDeviceId();

    this.cloudUnsubscribe = onSnapshot(
      metaRef,
      snapshot => {
        if (!snapshot.exists()) return;
        this.knownCloudDocsExist.add('__meta__');
        const data = snapshot.data();
        const remoteChecksum = String(data.checksum || '');
        const remoteDeviceId = String(data.deviceId || '');
        const remoteCleared = Boolean(data.isCleared);

        if (remoteDeviceId === localDeviceId && remoteChecksum === this.lastKnownCloudMetaChecksum) {
          return;
        }

        if (remoteCleared && !this.status.isClearedZero) {
          clearEntireDatabaseToZero();
          void resetInternalVaultToZero();
          this.lastKnownCloudMetaChecksum = remoteChecksum;
          this.emitStatus({
            phase: 'saved',
            totalOperationalRecords: 0,
            isClearedZero: true,
            lastChecksum: remoteChecksum,
            cloudSyncedAt: new Date().toISOString()
          });
          this.onHydratedCallback?.();
          return;
        }

        if (
          !remoteCleared &&
          remoteChecksum &&
          remoteChecksum !== this.status.lastChecksum &&
          remoteDeviceId !== localDeviceId
        ) {
          void this.pullFromCloudInternal(user, remoteChecksum, true);
        }
      },
      error => {
        handleFirestoreError(error, OperationType.GET, metaPath);
      }
    );
  }

  // =========================================================================
  // KUERI TERPAGINASI & AGREGASI SERVER UNTUK UI (HINDARI OVER-READ)
  // =========================================================================

  /**
   * Menghitung jumlah dokumen cloud di server via getCountFromServer()
   * tanpa mengunduh payload dokumen ke client.
   */
  public async fetchCloudVaultCounts(): Promise<CloudVaultCounts> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { modulesCount: 0, presensiArchivesCount: 0, activityLogsCount: 0 };
    }

    try {
      const [modCountSnap, archCountSnap, logCountSnap] = await Promise.all([
        getCountFromServer(
          query(
            collection(db, 'repositories', user.uid, 'modules'),
            where('ownerId', '==', user.uid),
            where('isCleared', '==', false)
          )
        ),
        getCountFromServer(
          query(
            collection(db, 'repositories', user.uid, 'presensiArchives'),
            where('ownerId', '==', user.uid),
            where('isCleared', '==', false)
          )
        ),
        getCountFromServer(
          query(
            collection(db, 'repositories', user.uid, 'activityLogs'),
            where('ownerId', '==', user.uid),
            where('isCleared', '==', false)
          )
        )
      ]);
      return {
        modulesCount: modCountSnap.data().count,
        presensiArchivesCount: archCountSnap.data().count,
        activityLogsCount: logCountSnap.data().count
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `repositories/${user.uid}`);
    }
  }

  /**
   * Membaca halaman arsip presensi bulanan terpaginasi berbasis kursor & filter tahun opsional.
   */
  public async fetchCloudPresensiArchivesPage(options: {
    year?: number | 'ALL';
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudPresensiArchiveSummaryItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const size = Math.min(25, Math.max(1, options.pageSize || 6));
    const path = `repositories/${user.uid}/presensiArchives`;
    const constraints: QueryConstraint[] = [
      where('ownerId', '==', user.uid),
      where('isCleared', '==', false)
    ];
    if (typeof options.year === 'number') {
      constraints.push(where('year', '==', options.year), orderBy('month', 'desc'));
    } else {
      constraints.push(orderBy('year', 'desc'), orderBy('month', 'desc'));
    }
    constraints.push(orderBy(documentId()), limit(size + 1));
    if (options.cursor) constraints.push(startAfter(options.cursor));

    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'repositories', user.uid, 'presensiArchives'), ...constraints)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }

    const hasMore = snap.docs.length > size;
    const pageDocs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    const items: CloudPresensiArchiveSummaryItem[] = pageDocs.map(d => {
      const data = d.data();
      return {
        archiveId: String(data.archiveId || d.id),
        year: Number(data.year || 2026),
        month: Number(data.month || 1),
        label: String(data.label || d.id),
        note: typeof data.note === 'string' ? data.note : undefined,
        fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
        importedBy: typeof data.importedBy === 'string' ? data.importedBy : undefined,
        employeeCount: Number(data.employeeCount || 0),
        recordedDayCount: Number(data.recordedDayCount || 0),
        isCleared: Boolean(data.isCleared),
        payload:
          data.payload && typeof data.payload === 'object'
            ? (data.payload as Record<string, unknown>)
            : undefined
      };
    });

    return {
      items,
      cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore
    };
  }

  /**
   * Membaca halaman log aktivitas audit terpaginasi berbasis kursor dan filter aksi opsional.
   */
  public async fetchCloudActivityLogsPage(options: {
    actionFilter?: string;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudActivityLogItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const size = Math.min(30, Math.max(1, options.pageSize || 10));
    const path = `repositories/${user.uid}/activityLogs`;
    const constraints: QueryConstraint[] = [
      where('ownerId', '==', user.uid),
      where('isCleared', '==', false)
    ];
    if (options.actionFilter && options.actionFilter !== 'ALL') {
      constraints.push(where('action', '==', options.actionFilter));
    }
    constraints.push(orderBy('timestampMs', 'desc'), orderBy(documentId()), limit(size + 1));
    if (options.cursor) constraints.push(startAfter(options.cursor));

    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'repositories', user.uid, 'activityLogs'), ...constraints)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }

    const hasMore = snap.docs.length > size;
    const pageDocs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    const items: CloudActivityLogItem[] = pageDocs.map(d => {
      const data = d.data();
      return {
        logId: String(data.logId || d.id),
        action: String(data.action || '-'),
        actor: String(data.actor || '-'),
        detail: String(data.detail || '-'),
        timestampIso: String(data.timestampIso || ''),
        timestampMs: Number(data.timestampMs || 0),
        isCleared: Boolean(data.isCleared)
      };
    });

    return {
      items,
      cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore
    };
  }

  /**
   * Membaca seluruh log audit cloud untuk satu jenis aksi tertentu (terpaginasi aman, maks 500 entri)
   * memanfaatkan indeks komposit (ownerId, isCleared, action, timestampMs desc, __name__).
   */
  public async fetchAllCloudActivityLogsByAction(
    action: string,
    maxEntries = 500
  ): Promise<CloudActivityLogItem[]> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return [];
    }
    const results: CloudActivityLogItem[] = [];
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
    const cap = Math.min(500, Math.max(10, maxEntries));
    const pageSize = 50;

    while (results.length < cap) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', user.uid),
        where('isCleared', '==', false),
        where('action', '==', action),
        orderBy('timestampMs', 'desc'),
        orderBy(documentId()),
        limit(pageSize)
      ];
      if (cursor) constraints.push(startAfter(cursor));

      let snap;
      try {
        snap = await getDocs(
          query(collection(db, 'repositories', user.uid, 'activityLogs'), ...constraints)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `repositories/${user.uid}/activityLogs`);
      }

      snap.forEach(d => {
        const data = d.data();
        results.push({
          logId: String(data.logId || d.id),
          action: String(data.action || '-'),
          actor: String(data.actor || '-'),
          detail: String(data.detail || '-'),
          timestampIso: String(data.timestampIso || ''),
          timestampMs: Number(data.timestampMs || 0),
          isCleared: Boolean(data.isCleared)
        });
      });

      if (snap.docs.length < pageSize) break;
      cursor = snap.docs[snap.docs.length - 1];
    }

    return results.slice(0, cap);
  }

  /**
   * Membaca halaman daftar modul cloud terpaginasi dengan filter moduleGroup opsional.
   */
  public async fetchCloudModulesPage(options: {
    moduleGroup?: ModuleGroupType | 'ALL';
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudModuleSummaryItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const size = Math.min(25, Math.max(1, options.pageSize || 8));
    const path = `repositories/${user.uid}/modules`;
    const constraints: QueryConstraint[] = [where('ownerId', '==', user.uid)];
    if (options.moduleGroup && options.moduleGroup !== 'ALL') {
      constraints.push(where('moduleGroup', '==', options.moduleGroup));
    } else {
      constraints.push(where('isCleared', '==', false));
    }
    constraints.push(orderBy('updatedAtMs', 'desc'), orderBy(documentId()), limit(size + 1));
    if (options.cursor) constraints.push(startAfter(options.cursor));

    let snap;
    try {
      snap = await getDocs(
        query(collection(db, 'repositories', user.uid, 'modules'), ...constraints)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }

    const hasMore = snap.docs.length > size;
    const pageDocs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    const items: CloudModuleSummaryItem[] = pageDocs.map(d => {
      const data = d.data();
      return {
        moduleKey: String(data.moduleKey || d.id),
        moduleGroup: (data.moduleGroup as ModuleGroupType) || getModuleGroup(d.id),
        recordCount: Number(data.recordCount || 0),
        updatedAtMs: Number(data.updatedAtMs || 0),
        checksum: String(data.checksum || ''),
        isCleared: Boolean(data.isCleared)
      };
    });

    return {
      items,
      cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore
    };
  }

  /**
   * Mengosongkan seluruh data ke angka 0 (nol) secara lokal, internal IndexedDB, DAN cloud Firestore
   * secara atomik (writeBatch) sehingga saat pindah komputer/HP data tetap 0 sampai diisi/diimpor ulang.
   */
  public async clearAllDataToZeroEverywhere(): Promise<{
    clearedCount: number;
    cloudCleared: boolean;
  }> {
    if (typeof window !== 'undefined') {
      if (this.debounceTimer !== null) {
        window.clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      if (this.cloudDebounceTimer !== null) {
        window.clearTimeout(this.cloudDebounceTimer);
        this.cloudDebounceTimer = null;
      }
    }

    const res = clearEntireDatabaseToZero();
    const zeroMeta = await resetInternalVaultToZero();
    this.knownCloudModuleChecksums = {};

    this.emitStatus({
      phase: 'saved',
      lastSavedAt: zeroMeta.savedAt,
      lastChecksum: zeroMeta.checksum,
      totalOperationalRecords: 0,
      isClearedZero: true,
      cloudError: null
    });

    let cloudCleared = false;
    const user = this.currentFirebaseUser || auth.currentUser;
    if (user && user.emailVerified) {
      const snap = await this.buildCurrentRepositorySnapshot();
      cloudCleared = await this.pushModulesToFirestoreBatched(user, {
        ...snap,
        totalRecords: 0,
        isCleared: true
      });
    }

    return {
      clearedCount: res.clearedCount,
      cloudCleared
    };
  }

  public async signInGoogle(): Promise<FirebaseUser> {
    return signInWithGoogleAccount();
  }

  public async signOutGoogle(): Promise<void> {
    await signOutGoogleAccount();
    this.resetCloudMemoryCache();
    this.emitStatus({
      cloudConnected: false,
      cloudUserEmail: null,
      cloudUserName: null,
      cloudUserId: null
    });
  }
}

export const repositorySyncEngine = new RepositorySyncEngine();
