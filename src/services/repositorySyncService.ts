import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  Unsubscribe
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
  InternalVaultMeta,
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

export const AUTO_SAVE_DEBOUNCE_MS = 250; // 0,25 detik sesuai standar penyimpanan otomatis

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
  'audit_logs',
  'backup_history'
]);

const MAX_INLINE_BLOB_LENGTH = 64000;
const MAX_CLOUD_MODULE_JSON_BYTES = 780000;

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
  const sanitized = sanitizeForFirestore(rawPayload, true) as Record<string, unknown>;
  const estimatedSize = JSON.stringify(sanitized).length;
  if (estimatedSize <= MAX_CLOUD_MODULE_JSON_BYTES) {
    return sanitized;
  }
  // Compact oversized logs/history/monthly preview arrays safely if needed
  if (moduleKey === 'audit_logs' && Array.isArray(sanitized.items)) {
    return { items: sanitized.items.slice(0, 80) };
  }
  if (moduleKey === 'backup_history' && Array.isArray(sanitized.items)) {
    return { items: sanitized.items.slice(0, 30) };
  }
  if (moduleKey === 'presensi_monthly_repo' && Array.isArray(sanitized.items)) {
    return {
      items: sanitized.items.slice(0, 12).map((item: any) => ({
        ...item,
        employees: Array.isArray(item?.employees) ? item.employees.slice(0, 150) : []
      }))
    };
  }
  return sanitized;
};

class RepositorySyncEngine {
  private debounceTimer: number | null = null;
  private deferScheduleTimer: number | null = null;
  private isCommitting = false;
  private queuedCommit = false;
  private initialized = false;
  private currentFirebaseUser: FirebaseUser | null = null;
  private cloudUnsubscribe: Unsubscribe | null = null;
  private knownCloudModuleChecksums: Record<string, string> = {};
  private knownCloudDocsExist = new Set<string>();
  private lastKnownCloudMetaChecksum: string | null = null;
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
      this.knownCloudModuleChecksums = {};
      this.knownCloudDocsExist.clear();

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
      this.initialized = false;
    };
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
      void this.commitAllToRepository({ explicitUserTrigger: false });
    }, AUTO_SAVE_DEBOUNCE_MS);
  }

  public async saveAllToRepositoryNow(): Promise<{
    checksum: string;
    totalRecords: number;
    cloudSynced: boolean;
    backupUpdated: boolean;
    savedAt: string;
  }> {
    if (this.debounceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    return this.commitAllToRepository({ explicitUserTrigger: true });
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

  private async commitAllToRepository(options: {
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

      // 1. Write to Internal IndexedDB Vault & Single Backup (deduplicated: only writes when content changes!)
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
        cloudSynced = await this.pushModulesToFirestore(user, snap);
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

  private async pushModulesToFirestore(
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

    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });
    const deviceId = getOrCreateDeviceId();
    const profile = getStoredSchoolProfile();
    const metaPath = `repositories/${user.uid}`;
    const metaRef = doc(db, 'repositories', user.uid);

    // Step 1: Create or update parent /repositories/{uid} FIRST (Master Gate requirement)
    let parentExists = this.knownCloudDocsExist.has('__meta__');
    if (!parentExists) {
      try {
        const metaSnap = await getDoc(metaRef);
        parentExists = metaSnap.exists();
        if (parentExists) this.knownCloudDocsExist.add('__meta__');
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, metaPath);
      }
    }

    const baseMetaFields = {
      ownerId: user.uid,
      checksum: snap.checksum,
      totalRecords: Math.max(0, Math.trunc(snap.totalRecords)),
      moduleCount: snap.modules.length,
      isCleared: Boolean(snap.isCleared),
      deviceId,
      schoolName: (profile.namaSekolah || 'SMA Negeri 9 Surabaya').slice(0, 200),
      ownerEmail: (user.email || '').slice(0, 200)
    };

    try {
      if (!parentExists) {
        await setDoc(metaRef, {
          ...baseMetaFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        this.knownCloudDocsExist.add('__meta__');
      } else {
        await updateDoc(metaRef, {
          checksum: baseMetaFields.checksum,
          totalRecords: baseMetaFields.totalRecords,
          moduleCount: baseMetaFields.moduleCount,
          isCleared: baseMetaFields.isCleared,
          deviceId: baseMetaFields.deviceId,
          schoolName: baseMetaFields.schoolName,
          ownerEmail: baseMetaFields.ownerEmail,
          updatedAt: serverTimestamp()
        });
      }
    } catch (err) {
      handleFirestoreError(err, parentExists ? OperationType.UPDATE : OperationType.CREATE, metaPath);
    }

    // Step 2: Sync only changed modules to /repositories/{uid}/modules/{moduleKey}
    for (const mod of snap.modules) {
      const modChecksum = computeDeterministicHash([mod.recordCount, mod.payload]);
      if (this.knownCloudModuleChecksums[mod.moduleKey] === modChecksum) {
        continue;
      }

      const modPath = `repositories/${user.uid}/modules/${mod.moduleKey}`;
      const modRef = doc(db, 'repositories', user.uid, 'modules', mod.moduleKey);
      const safePayload = fitCloudPayloadWithinLimit(mod.moduleKey, mod.payload);
      const isModCleared = snap.isCleared && OPERATIONAL_MODULE_KEYS.has(mod.moduleKey);
      const safeRecordCount = isModCleared ? 0 : Math.max(0, Math.trunc(mod.recordCount || 0));

      let modExists = this.knownCloudDocsExist.has(mod.moduleKey);
      if (!modExists) {
        try {
          const existingSnap = await getDoc(modRef);
          modExists = existingSnap.exists();
          if (modExists) this.knownCloudDocsExist.add(mod.moduleKey);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, modPath);
        }
      }

      try {
        if (!modExists) {
          await setDoc(modRef, {
            ownerId: user.uid,
            moduleKey: mod.moduleKey,
            checksum: modChecksum,
            recordCount: safeRecordCount,
            isCleared: isModCleared,
            payload: safePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          this.knownCloudDocsExist.add(mod.moduleKey);
        } else {
          await updateDoc(modRef, {
            checksum: modChecksum,
            recordCount: safeRecordCount,
            isCleared: isModCleared,
            payload: safePayload,
            updatedAt: serverTimestamp()
          });
        }
        this.knownCloudModuleChecksums[mod.moduleKey] = modChecksum;
      } catch (err) {
        handleFirestoreError(err, modExists ? OperationType.UPDATE : OperationType.CREATE, modPath);
      }
    }

    this.lastKnownCloudMetaChecksum = snap.checksum;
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
      // First device linking this account -> upload current local repository to cloud
      await this.pushModulesToFirestore(user, localSnap);
      return;
    }

    this.knownCloudDocsExist.add('__meta__');
    const cloudData = cloudMetaSnap.data();
    const cloudChecksum = String(cloudData.checksum || '');
    const cloudCleared = Boolean(cloudData.isCleared);
    this.lastKnownCloudMetaChecksum = cloudChecksum;

    if (cloudCleared) {
      // Cloud repository was explicitly cleared to zero -> mirror zero state to this device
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

    // If this device has different checksum or empty local data, pull from cloud automatically
    if (cloudChecksum && cloudChecksum !== localSnap.checksum) {
      await this.pullFromCloudInternal(user, cloudChecksum);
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
      throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk menyinkronkan dari cloud.');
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
      await this.pushModulesToFirestore(user, localSnap);
      return {
        restoredModules: localSnap.modules.length,
        totalRecords: localSnap.totalRecords,
        isClearedZero: localSnap.isCleared
      };
    }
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
    return this.pullFromCloudInternal(user, String(data.checksum || ''));
  }

  private async pullFromCloudInternal(
    user: FirebaseUser,
    cloudChecksum: string
  ): Promise<{
    restoredModules: number;
    totalRecords: number;
    isClearedZero: boolean;
  }> {
    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });
    const modulesPath = `repositories/${user.uid}/modules`;
    let querySnap;
    try {
      querySnap = await getDocs(collection(db, 'repositories', user.uid, 'modules'));
    } catch (err) {
      this.emitStatus({ phase: 'error', cloudError: 'Gagal mengunduh modul dari repositori cloud.' });
      handleFirestoreError(err, OperationType.LIST, modulesPath);
    }

    const downloadedModulesMap: Record<string, Record<string, unknown>> = {};
    let totalRecords = 0;

    querySnap.forEach(docSnap => {
      const d = docSnap.data();
      if (d && typeof d.moduleKey === 'string' && d.payload && typeof d.payload === 'object') {
        downloadedModulesMap[d.moduleKey] = d.payload as Record<string, unknown>;
        this.knownCloudDocsExist.add(d.moduleKey);
        if (typeof d.checksum === 'string') {
          this.knownCloudModuleChecksums[d.moduleKey] = d.checksum;
        }
        if (OPERATIONAL_MODULE_KEYS.has(d.moduleKey)) {
          totalRecords += Number(d.recordCount || 0);
        }
      }
    });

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
        modules: downloadedModulesMap,
        forceSingleBackupOverwrite: true
      });
      this.lastKnownCloudMetaChecksum = cloudChecksum || localAfter.checksum;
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
          void this.pullFromCloudInternal(user, remoteChecksum);
        }
      },
      error => {
        handleFirestoreError(error, OperationType.GET, metaPath);
      }
    );
  }

  /**
   * Mengosongkan seluruh data ke angka 0 (nol) secara lokal, internal IndexedDB, DAN cloud Firestore
   * sehingga saat pindah komputer/HP data tetap 0 sampai diisi/diimpor ulang.
   */
  public async clearAllDataToZeroEverywhere(): Promise<{
    clearedCount: number;
    cloudCleared: boolean;
  }> {
    if (this.debounceTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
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
      cloudCleared = await this.pushModulesToFirestore(user, {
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
    this.emitStatus({
      cloudConnected: false,
      cloudUserEmail: null,
      cloudUserName: null,
      cloudUserId: null
    });
  }
}

export const repositorySyncEngine = new RepositorySyncEngine();
