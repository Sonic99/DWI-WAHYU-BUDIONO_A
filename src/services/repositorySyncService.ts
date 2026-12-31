import {
  collection,
  deleteDoc,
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
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Unsubscribe,
  updateDoc,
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
  countModulePayloadRecords,
  deepClone,
  mergeModulePayload3Way
} from './collaborativeMergeService';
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
export const AUTO_SAVE_INTERVAL_MS = 120_000; // 2 menit sekali simpan otomatis tanpa klik
export const CLOUD_SYNC_COALESCE_MS = 1200; // >= 1 dtk coalescing untuk efisiensi kuota tulis Firestore

const BATCH_OP_LIMIT = 350;
const MODULE_PAGE_SIZE = 15;
const ARCHIVE_PAGE_SIZE = 12;
const PRESENCE_HEARTBEAT_MS = 45_000;
const PRESENCE_ACTIVE_WINDOW_MS = 3 * 60_000;
const PRESENCE_THROTTLE_MS = 10_000;
const ACTIVE_WORKSPACE_STORAGE_KEY = 'sip_tu_sman9_active_ws_v1';
const BROADCAST_CHANNEL_NAME = 'sip_tu_sman9_collab_v1';
const TOMBSTONES_STORAGE_KEY = 'sip_tu_sman9_tombstones_v1';
const TOMBSTONE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
const MAX_TOMBSTONES_PER_MODULE = 500;

type TombstoneStore = Record<string, Record<string, number>>;

const readTombstones = (): TombstoneStore => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TOMBSTONES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as TombstoneStore;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
};

const writeTombstones = (store: TombstoneStore): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOMBSTONES_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota issues
  }
};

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

export interface CollaboratorPresence {
  sessionId: string;
  uid: string;
  displayName: string;
  appUserName: string;
  appRole: string;
  activeTab: string;
  deviceLabel: string;
  lastSeenMs: number;
  isCurrentSession: boolean;
}

export interface WorkspaceMemberItem {
  workspaceId: string;
  uid: string;
  displayName: string;
  role: 'owner' | 'editor';
  joinedAtMs: number;
}

export interface WorkspaceInviteItem {
  workspaceId: string;
  inviteId: string;
  invitedEmail: string;
  role: 'editor';
  status: 'pending' | 'accepted' | 'revoked';
  schoolName: string;
  createdByUid: string;
  acceptedByUid?: string;
}

export interface RepositorySyncStatus {
  phase: 'idle' | 'pending' | 'saving' | 'saved' | 'syncing_cloud' | 'error';
  debounceMs: number;
  autoSaveIntervalMs: number;
  nextAutoSaveAtMs: number;
  hasUnsavedChanges: boolean;
  lastAutoSaveKind: 'manual' | '2min_interval' | 'auto_edit' | 'tab_hide' | null;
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
  collaborationMode: 'personal' | 'workspace';
  activeWorkspaceId: string | null;
  activeWorkspaceName: string | null;
  activeWorkspaceRole: 'owner' | 'editor' | null;
  activeWorkspaceMaxMembers: number;
  cloudRevision: number;
  totalAutoMergedRecords: number;
  lastMergeNotice: string | null;
  activeCollaborators: CollaboratorPresence[];
  workspaceMembers: WorkspaceMemberItem[];
  pendingInvites: WorkspaceInviteItem[];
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

const sha256HexPrefix = async (text: string, hexLen = 32): Promise<string> => {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    const hex = Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    return hex.slice(0, hexLen);
  }
  // Fallback deterministic ID if subtle crypto is unavailable
  return toValidFirestoreId(computeDeterministicHash([text]), 'inv').slice(0, hexLen);
};

const getDeviceLabel = (): string => {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'HP Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone / iPad';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'PC Linux';
  return 'Perangkat Web';
};

const createTabSessionId = (): string => {
  if (typeof window !== 'undefined') {
    try {
      const existing = window.sessionStorage.getItem('sip_tu_sman9_tab_sess_v1');
      if (existing && /^[a-zA-Z0-9_\-]+$/.test(existing)) return existing;
      const rand =
        typeof crypto !== 'undefined' && crypto.getRandomValues
          ? Array.from(crypto.getRandomValues(new Uint8Array(6)))
              .map(b => b.toString(16).padStart(2, '0'))
              .join('')
          : Math.random().toString(36).slice(2, 10);
      const id = `sess_${Date.now().toString(36)}_${rand}`.slice(0, 64);
      window.sessionStorage.setItem('sip_tu_sman9_tab_sess_v1', id);
      return id;
    } catch {
      // fall through
    }
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
};

interface StoredWorkspacePref {
  workspaceId: string;
  schoolName?: string;
}

const readStoredWorkspacePref = (): StoredWorkspacePref | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredWorkspacePref;
    if (parsed && typeof parsed.workspaceId === 'string' && /^[a-zA-Z0-9_\-]+$/.test(parsed.workspaceId)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
};

const saveStoredWorkspacePref = (pref: StoredWorkspacePref | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (!pref) {
      window.localStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, JSON.stringify(pref));
    }
  } catch {
    // ignore
  }
};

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

interface ActiveTarget {
  mode: 'personal' | 'workspace';
  rootCollection: 'repositories' | 'workspaces';
  rootId: string;
  metaPath: string;
}

class RepositorySyncEngine {
  private debounceTimer: number | null = null;
  private cloudDebounceTimer: number | null = null;
  private deferScheduleTimer: number | null = null;
  private presenceTimer: number | null = null;
  private periodicAutoSaveTimer: number | null = null;
  private lastLocalMutationMs = 0;
  private lastSavedLocalChecksum: string | null = getInternalVaultMeta()?.checksum || null;
  private isCommitting = false;
  private isSyncingCloud = false;
  private queuedCommit = false;
  private initialized = false;
  private currentFirebaseUser: FirebaseUser | null = null;
  private cloudUnsubscribe: Unsubscribe | null = null;
  private presenceUnsubscribe: Unsubscribe | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private tabSessionId = createTabSessionId();
  private deviceLabel = getDeviceLabel();
  private presenceContext = {
    appUserName: 'Operator TU',
    appRole: 'STAFF',
    activeTab: 'dashboard'
  };
  private lastPresenceSentMs = 0;
  private presenceDocCreated = false;
  private knownCloudModuleChecksums: Record<string, string> = {};
  private knownCloudArchiveChecksums: Record<string, string> = {};
  private knownCloudLogIds = new Set<string>();
  private knownCloudDocsExist = new Set<string>();
  private baseModulesMap: Record<string, Record<string, unknown>> = {};
  private hasScannedCloudInventory = false;
  private lastKnownCloudMetaChecksum: string | null = null;
  private lastCloudSyncEpochMs = 0;
  private activeWorkspaceId: string | null = readStoredWorkspacePref()?.workspaceId || null;
  private activeWorkspaceName: string | null = readStoredWorkspacePref()?.schoolName || null;
  private listeners = new Set<(status: RepositorySyncStatus) => void>();
  private onHydratedCallback: (() => void) | null = null;

  private status: RepositorySyncStatus = {
    phase: 'idle',
    debounceMs: AUTO_SAVE_DEBOUNCE_MS,
    autoSaveIntervalMs: AUTO_SAVE_INTERVAL_MS,
    nextAutoSaveAtMs: Date.now() + AUTO_SAVE_INTERVAL_MS,
    hasUnsavedChanges: false,
    lastAutoSaveKind: null,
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
    deviceId: getOrCreateDeviceId(),
    collaborationMode: this.activeWorkspaceId ? 'workspace' : 'personal',
    activeWorkspaceId: this.activeWorkspaceId,
    activeWorkspaceName: this.activeWorkspaceName,
    activeWorkspaceRole: null,
    activeWorkspaceMaxMembers: 10,
    cloudRevision: 0,
    totalAutoMergedRecords: 0,
    lastMergeNotice: null,
    activeCollaborators: [],
    workspaceMembers: [],
    pendingInvites: []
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

  private getActiveTarget(user: FirebaseUser): ActiveTarget {
    if (this.activeWorkspaceId) {
      return {
        mode: 'workspace',
        rootCollection: 'workspaces',
        rootId: this.activeWorkspaceId,
        metaPath: `workspaces/${this.activeWorkspaceId}`
      };
    }
    return {
      mode: 'personal',
      rootCollection: 'repositories',
      rootId: user.uid,
      metaPath: `repositories/${user.uid}`
    };
  }

  private getActiveActorLabel(user?: FirebaseUser | null): string {
    const raw =
      this.presenceContext.appUserName ||
      user?.displayName ||
      user?.email ||
      'Operator TU';
    return String(raw).trim().slice(0, 120) || 'Operator TU';
  }

  public setPresenceContext(appUserName: string, appRole: string, activeTab: string): void {
    const nextName = (appUserName || 'Operator TU').trim().slice(0, 120);
    const nextRole = (appRole || 'STAFF').trim().slice(0, 64);
    const nextTab = (activeTab || 'dashboard').trim().slice(0, 80);
    const changed =
      this.presenceContext.appUserName !== nextName ||
      this.presenceContext.appRole !== nextRole ||
      this.presenceContext.activeTab !== nextTab;
    this.presenceContext = { appUserName: nextName, appRole: nextRole, activeTab: nextTab };
    if (changed) {
      const user = this.currentFirebaseUser || auth.currentUser;
      if (user && user.emailVerified && Date.now() - this.lastPresenceSentMs >= PRESENCE_THROTTLE_MS) {
        void this.upsertPresence(user);
      }
    }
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

    // Multi-tab instant sync via BroadcastChannel (zero Firestore reads)
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        this.broadcastChannel.onmessage = (ev: MessageEvent) => {
          const msg = ev.data;
          if (
            msg &&
            msg.type === 'LOCAL_SYNC' &&
            msg.tabSessionId !== this.tabSessionId
          ) {
            void this.refreshFromOtherTab();
          }
        };
      } catch {
        this.broadcastChannel = null;
      }
    }

    // Restore from internal IndexedDB vault if localStorage was wiped on same device
    void this.restoreFromInternalVaultIfLocalEmpty();

    const handleMutation = () => {
      this.lastLocalMutationMs = Date.now();
      this.emitStatus({ hasUnsavedChanges: true });
      if (this.deferScheduleTimer !== null) {
        window.clearTimeout(this.deferScheduleTimer);
      }
      this.deferScheduleTimer = window.setTimeout(() => {
        this.deferScheduleTimer = null;
        this.scheduleAutoSave();
      }, 0);
    };
    window.addEventListener(REPOSITORY_MUTATION_EVENT, handleMutation);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void this.commitLocalAndScheduleCloud({
          explicitUserTrigger: false,
          saveKind: 'tab_hide'
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleBeforeUnload = () => {
      // Safe best-effort local flush & presence cleanup before closing tab
      if (this.status.hasUnsavedChanges && !this.isCommitting) {
        void this.commitLocalAndScheduleCloud({
          explicitUserTrigger: false,
          saveKind: 'tab_hide'
        });
      }
      const user = this.currentFirebaseUser || auth.currentUser;
      if (user && user.emailVerified && this.presenceDocCreated) {
        const target = this.getActiveTarget(user);
        void deleteDoc(
          doc(db, target.rootCollection, target.rootId, 'presence', this.tabSessionId)
        ).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);

    // Guaranteed periodic auto-save EVERY 2 MINUTES without clicking
    this.emitStatus({ nextAutoSaveAtMs: Date.now() + AUTO_SAVE_INTERVAL_MS });
    this.periodicAutoSaveTimer = window.setInterval(() => {
      this.emitStatus({ nextAutoSaveAtMs: Date.now() + AUTO_SAVE_INTERVAL_MS });
      void this.runPeriodicTwoMinuteAutoSave();
    }, AUTO_SAVE_INTERVAL_MS);

    const authUnsub = onAuthStateChanged(auth, async user => {
      this.currentFirebaseUser = user;
      this.detachCloudListeners();
      this.resetCloudMemoryCache();

      if (user && user.emailVerified) {
        this.emitStatus({
          cloudConnected: true,
          cloudUserEmail: user.email || null,
          cloudUserName: user.displayName || user.email || null,
          cloudUserId: user.uid,
          cloudError: null
        });
        await this.activateForUser(user);
      } else {
        this.emitStatus({
          cloudConnected: false,
          cloudUserEmail: user?.email || null,
          cloudUserName: user?.displayName || null,
          cloudUserId: user?.uid || null,
          activeCollaborators: []
        });
      }
    });

    // Perform initial 0.25s snapshot capture of current state once at startup
    this.scheduleAutoSave();

    return () => {
      window.removeEventListener(REPOSITORY_MUTATION_EVENT, handleMutation);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
      authUnsub();
      this.detachCloudListeners();
      if (this.periodicAutoSaveTimer !== null) {
        window.clearInterval(this.periodicAutoSaveTimer);
        this.periodicAutoSaveTimer = null;
      }
      if (this.broadcastChannel) {
        this.broadcastChannel.close();
        this.broadcastChannel = null;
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

  private getDeletedIdSetForModule(moduleKey: string): Set<string> {
    const store = readTombstones();
    const bucket = store[moduleKey];
    if (!bucket || typeof bucket !== 'object') return new Set();
    const now = Date.now();
    const set = new Set<string>();
    Object.entries(bucket).forEach(([id, ts]) => {
      if (now - Number(ts || 0) <= TOMBSTONE_RETENTION_MS) {
        set.add(id);
      }
    });
    return set;
  }

  /**
   * Catat penghapusan eksplisit agar data yang sudah dihapus pengguna tidak pernah muncul kembali
   * saat sinkronisasi 3-way merge dengan cloud/perangkat lain.
   */
  public recordExplicitDeletion(moduleKey: string, recordIds: string[]): void {
    const cleanIds = recordIds.map(id => String(id || '').trim()).filter(Boolean);
    if (cleanIds.length === 0) return;
    const now = Date.now();
    const store = readTombstones();
    const existing = store[moduleKey] ? { ...store[moduleKey] } : {};
    cleanIds.forEach(id => {
      existing[id] = now;
    });
    // Prune expired & cap per module
    const kept = Object.entries(existing)
      .filter(([, ts]) => now - Number(ts || 0) <= TOMBSTONE_RETENTION_MS)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, MAX_TOMBSTONES_PER_MODULE);
    store[moduleKey] = Object.fromEntries(kept);
    writeTombstones(store);
    this.lastLocalMutationMs = now;
    this.emitStatus({ hasUnsavedChanges: true });
    // Flush immediately so deletion propagates cleanly to vault + cloud
    void this.saveAllToRepositoryNow().catch(() => {});
  }

  /**
   * Hapus tanda tombstone ketika pengguna memulihkan data melalui tombol Urungkan (Undo).
   */
  public clearTombstonesForIds(moduleKey: string, recordIds: string[]): void {
    const store = readTombstones();
    const bucket = store[moduleKey];
    if (!bucket) return;
    let changed = false;
    recordIds.forEach(id => {
      const clean = String(id || '').trim();
      if (clean && bucket[clean] !== undefined) {
        delete bucket[clean];
        changed = true;
      }
    });
    if (changed) {
      store[moduleKey] = bucket;
      writeTombstones(store);
    }
    this.lastLocalMutationMs = Date.now();
    void this.saveAllToRepositoryNow().catch(() => {});
  }

  private async runPeriodicTwoMinuteAutoSave(): Promise<void> {
    if (this.isCommitting || this.isSyncingCloud) return;
    try {
      const snap = await this.buildCurrentRepositorySnapshot();
      const localChanged = snap.checksum !== this.lastSavedLocalChecksum;
      const cloudBehind =
        Boolean(this.currentFirebaseUser?.emailVerified) &&
        snap.checksum !== this.lastKnownCloudMetaChecksum;

      if (localChanged || cloudBehind || this.status.hasUnsavedChanges) {
        await this.commitLocalAndScheduleCloud({
          explicitUserTrigger: false,
          saveKind: '2min_interval'
        });
      } else {
        // Still confirm timestamp safely without triggering unnecessary cloud writes
        this.emitStatus({
          lastAutoSaveKind: '2min_interval',
          hasUnsavedChanges: false,
          nextAutoSaveAtMs: Date.now() + AUTO_SAVE_INTERVAL_MS
        });
      }
    } catch {
      // Non-fatal: retry automatically on next 2-minute tick
    }
  }

  private async refreshFromOtherTab(): Promise<void> {
    try {
      const snap = await this.buildCurrentRepositorySnapshot();
      this.emitStatus({
        phase: 'saved',
        lastChecksum: snap.checksum,
        totalOperationalRecords: snap.totalRecords,
        isClearedZero: snap.isCleared
      });
      this.onHydratedCallback?.();
    } catch {
      // ignore
    }
  }

  private broadcastLocalSync(checksum: string): void {
    if (!this.broadcastChannel) return;
    try {
      this.broadcastChannel.postMessage({
        type: 'LOCAL_SYNC',
        tabSessionId: this.tabSessionId,
        checksum,
        timestampMs: Date.now()
      });
    } catch {
      // ignore
    }
  }

  private detachCloudListeners(): void {
    if (this.cloudUnsubscribe) {
      this.cloudUnsubscribe();
      this.cloudUnsubscribe = null;
    }
    if (this.presenceUnsubscribe) {
      this.presenceUnsubscribe();
      this.presenceUnsubscribe = null;
    }
    if (this.presenceTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    this.presenceDocCreated = false;
  }

  private async activateForUser(user: FirebaseUser): Promise<void> {
    // Verify saved workspace preference is still accessible; otherwise fall back safely to personal repo
    if (this.activeWorkspaceId) {
      try {
        const wsRef = doc(db, 'workspaces', this.activeWorkspaceId);
        const wsSnap = await getDoc(wsRef);
        if (!wsSnap.exists()) {
          this.activeWorkspaceId = null;
          this.activeWorkspaceName = null;
          saveStoredWorkspacePref(null);
        } else {
          const data = wsSnap.data();
          const role: 'owner' | 'editor' =
            data.ownerId === user.uid ? 'owner' : 'editor';
          this.activeWorkspaceName = String(data.schoolName || 'Ruang Kerja Bersama');
          saveStoredWorkspacePref({
            workspaceId: this.activeWorkspaceId,
            schoolName: this.activeWorkspaceName
          });
          this.emitStatus({
            collaborationMode: 'workspace',
            activeWorkspaceId: this.activeWorkspaceId,
            activeWorkspaceName: this.activeWorkspaceName,
            activeWorkspaceRole: role,
            activeWorkspaceMaxMembers: Number(data.maxMembers || 10),
            cloudRevision: Number(data.revision || 0)
          });
        }
      } catch {
        // User may have been removed from workspace; fall back gracefully to personal repo
        this.activeWorkspaceId = null;
        this.activeWorkspaceName = null;
        saveStoredWorkspacePref(null);
        this.emitStatus({
          collaborationMode: 'personal',
          activeWorkspaceId: null,
          activeWorkspaceName: null,
          activeWorkspaceRole: null,
          activeWorkspaceMaxMembers: 10
        });
      }
    } else {
      this.emitStatus({
        collaborationMode: 'personal',
        activeWorkspaceId: null,
        activeWorkspaceName: null,
        activeWorkspaceRole: null,
        activeWorkspaceMaxMembers: 10
      });
    }

    await this.syncInitialOnAuth(user);
    this.attachCloudMetaListener(user);
    this.attachPresenceListener(user);
    void this.upsertPresence(user);
    if (typeof window !== 'undefined') {
      this.presenceTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          const activeUser = this.currentFirebaseUser || auth.currentUser;
          if (activeUser && activeUser.emailVerified) {
            void this.upsertPresence(activeUser);
          }
        }
      }, PRESENCE_HEARTBEAT_MS);
    }
    if (this.activeWorkspaceId) {
      void this.loadWorkspaceDetails().catch(() => {});
    }
  }

  private resetCloudMemoryCache(): void {
    this.knownCloudModuleChecksums = {};
    this.knownCloudArchiveChecksums = {};
    this.knownCloudLogIds.clear();
    this.knownCloudDocsExist.clear();
    this.baseModulesMap = {};
    this.hasScannedCloudInventory = false;
    this.lastCloudSyncEpochMs = 0;
    this.lastKnownCloudMetaChecksum = null;
    this.presenceDocCreated = false;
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
    conflictsMerged?: number;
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
    saveKind?: 'manual' | '2min_interval' | 'auto_edit' | 'tab_hide';
  }): Promise<{
    checksum: string;
    totalRecords: number;
    cloudSynced: boolean;
    backupUpdated: boolean;
    savedAt: string;
    conflictsMerged?: number;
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

    const saveKind =
      options.saveKind || (options.explicitUserTrigger ? 'manual' : 'auto_edit');
    this.isCommitting = true;
    this.emitStatus({ phase: 'saving', cloudError: null });

    try {
      const snap = await this.buildCurrentRepositorySnapshot();

      // 1. Write to Internal IndexedDB Vault & Single Backup
      const vaultRes = await writeInternalVaultAndSingleBackupOnce({
        checksum: snap.checksum,
        totalRecords: snap.totalRecords,
        moduleCount: snap.modules.length,
        isCleared: snap.isCleared,
        modules: snap.modulesMap,
        forceSingleBackupOverwrite: options.explicitUserTrigger || saveKind === '2min_interval'
      });

      this.lastSavedLocalChecksum = vaultRes.meta.checksum;
      this.emitStatus({
        phase: 'saved',
        lastSavedAt: vaultRes.meta.savedAt,
        lastChecksum: vaultRes.meta.checksum,
        totalOperationalRecords: vaultRes.meta.totalRecords,
        isClearedZero: vaultRes.meta.isCleared,
        singleBackupCount: 1,
        hasUnsavedChanges: false,
        lastAutoSaveKind: saveKind,
        nextAutoSaveAtMs: Date.now() + AUTO_SAVE_INTERVAL_MS
      });
      this.broadcastLocalSync(vaultRes.meta.checksum);

      let cloudSynced = false;
      const user = this.currentFirebaseUser || auth.currentUser;
      if (user && user.emailVerified) {
        if (options.explicitUserTrigger || saveKind === '2min_interval') {
          cloudSynced = await this.pushModulesTransactional(
            user,
            snap,
            options.explicitUserTrigger
          );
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
        savedAt: vaultRes.meta.savedAt,
        conflictsMerged: this.status.totalAutoMergedRecords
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
        await this.pushModulesTransactional(activeUser, snap, false);
      } catch {
        // Error surfaced in status via handleFirestoreError
      }
    }, CLOUD_SYNC_COALESCE_MS);
  }

  /**
   * Memindai daftar eksistensi dokumen cloud secara terpaginasi (sekali per sesi bila cache kosong)
   */
  private async ensureCloudInventoryScanned(user: FirebaseUser): Promise<void> {
    if (this.hasScannedCloudInventory) return;
    const target = this.getActiveTarget(user);
    const metaRef = doc(db, target.rootCollection, target.rootId);
    try {
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists()) {
        this.knownCloudDocsExist.add('__meta__');
        const metaData = metaSnap.data();
        this.lastKnownCloudMetaChecksum = String(metaData.checksum || '');
        this.lastCloudSyncEpochMs = Number(metaData.lastSyncEpochMs || 0);
        this.emitStatus({
          cloudRevision: Number(metaData.revision || 0)
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, target.metaPath);
    }

    // Bounded paginated scan of modules (no composite index required)
    let modCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', target.rootId),
        orderBy(documentId()),
        limit(MODULE_PAGE_SIZE)
      ];
      if (modCursor) constraints.push(startAfter(modCursor));
      let snap;
      try {
        snap = await getDocs(
          query(
            collection(db, target.rootCollection, target.rootId, 'modules'),
            ...constraints
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/modules`);
      }
      snap.forEach(d => {
        this.knownCloudDocsExist.add(`mod:${d.id}`);
        const data = d.data();
        if (typeof data.checksum === 'string') {
          this.knownCloudModuleChecksums[d.id] = data.checksum;
        }
        if (data.payload && typeof data.payload === 'object' && !this.baseModulesMap[d.id]) {
          this.baseModulesMap[d.id] = deepClone(data.payload as Record<string, unknown>);
        }
      });
      if (snap.docs.length < MODULE_PAGE_SIZE) break;
      modCursor = snap.docs[snap.docs.length - 1];
    }

    // Bounded scan of existing archive IDs
    let archCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', target.rootId),
        orderBy(documentId()),
        limit(ARCHIVE_PAGE_SIZE)
      ];
      if (archCursor) constraints.push(startAfter(archCursor));
      let snap;
      try {
        snap = await getDocs(
          query(
            collection(db, target.rootCollection, target.rootId, 'presensiArchives'),
            ...constraints
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/presensiArchives`);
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

    // Index-safe scan of latest activityLogs IDs
    try {
      const logConstraints: QueryConstraint[] = [
        where('ownerId', '==', target.rootId),
        orderBy(documentId()),
        limit(60)
      ];
      const logSnap = await getDocs(
        query(
          collection(db, target.rootCollection, target.rootId, 'activityLogs'),
          ...logConstraints
        )
      );
      logSnap.forEach(d => {
        this.knownCloudDocsExist.add(`log:${d.id}`);
        this.knownCloudLogIds.add(d.id);
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/activityLogs`);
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
   * Sinkronisasi Anti-Timpa Multi-User (10+ Operator Paralel):
   * Menggunakan Firestore `runTransaction` + 3-Way Semantic Merge per modul berubah!
   * Ketika dua operator menambah/mengubah data pada modul yang sama di detik yang sama,
   * kedua perubahan digabung otomatis (tidak saling menimpa).
   */
  private async pushModulesTransactional(
    user: FirebaseUser,
    snap: {
      modules: RepositoryModuleExportItem[];
      checksum: string;
      totalRecords: number;
      isCleared: boolean;
    },
    forceMetaCheck: boolean
  ): Promise<boolean> {
    if (!forceMetaCheck && this.lastKnownCloudMetaChecksum === snap.checksum && !snap.isCleared) {
      return true;
    }
    if (this.isSyncingCloud) return false;

    this.isSyncingCloud = true;
    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });

    try {
      await this.ensureCloudInventoryScanned(user);

      const target = this.getActiveTarget(user);
      const nowMs = Date.now();
      const deviceId = getOrCreateDeviceId().trim().slice(0, 128) || `dev-${nowMs.toString(36)}`;
      const actorName = this.getActiveActorLabel(user);
      const profile = getStoredSchoolProfile();
      const schoolName = (profile.namaSekolah || 'SMA Negeri 9 Surabaya').slice(0, 200);
      const metaRef = doc(db, target.rootCollection, target.rootId);

      // Ensure parent metadata exists before running module transactions
      let parentExists = this.knownCloudDocsExist.has('__meta__');
      if (!parentExists) {
        try {
          const checkMetaSnap = await getDoc(metaRef);
          if (checkMetaSnap.exists()) {
            parentExists = true;
            this.knownCloudDocsExist.add('__meta__');
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, target.metaPath);
        }
      }

      if (!parentExists) {
        try {
          if (target.mode === 'workspace') {
            throw new Error('Ruang kerja bersama belum tersedia atau sudah dihapus.');
          }
          await setDoc(metaRef, {
            ownerId: user.uid,
            checksum: (snap.checksum || 'v1-empty').slice(0, 128),
            totalRecords: Math.min(1_000_000, Math.max(0, Math.trunc(Number(snap.totalRecords) || 0))),
            moduleCount: Math.min(50, Math.max(0, snap.modules.length)),
            isCleared: Boolean(snap.isCleared),
            deviceId,
            lastSyncEpochMs: nowMs,
            schoolName,
            ownerEmail: (user.email || '').slice(0, 200),
            revision: 1,
            lastActorName: actorName,
            lastDeviceId: deviceId,
            mergedConflictCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          this.knownCloudDocsExist.add('__meta__');
          this.emitStatus({ cloudRevision: 1 });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, target.metaPath);
        }
      }

      const safeModules = snap.modules.slice(0, 50);
      const mergedRemotePatches: Record<string, Record<string, unknown>> = {};
      let mergedConflictsThisRun = 0;
      let latestRevision = this.status.cloudRevision;
      let totalMergedItemsThisRun = 0;
      let anyModulePushed = false;

      const seenModuleKeys = new Set<string>();
      for (const mod of safeModules) {
        const safeModKey = toValidFirestoreId(mod.moduleKey, 'mod').slice(0, 64);
        if (!safeModKey || seenModuleKeys.has(safeModKey)) continue;
        seenModuleKeys.add(safeModKey);

        // Normalized subcollections are handled in per-record batch section below
        const compactPayload = fitCloudPayloadWithinLimit(mod.moduleKey, mod.payload);
        if (Object.keys(compactPayload).length > 40) continue;

        const localModChecksum = computeDeterministicHash([mod.recordCount, compactPayload]).slice(
          0,
          128
        );
        if (
          !forceMetaCheck &&
          !snap.isCleared &&
          this.knownCloudModuleChecksums[safeModKey] === localModChecksum
        ) {
          continue;
        }

        const isNormalizedMarker =
          safeModKey === 'presensi_monthly_repo' || safeModKey === 'audit_logs';
        const isModCleared = snap.isCleared && OPERATIONAL_MODULE_KEYS.has(mod.moduleKey);
        const modGroup = getModuleGroup(mod.moduleKey);
        const modRef = doc(db, target.rootCollection, target.rootId, 'modules', safeModKey);
        const basePayload = this.baseModulesMap[safeModKey] || null;

        try {
          const txResult = await runTransaction(db, async tx => {
            const [parentSnap, modSnap] = await Promise.all([
              tx.get(metaRef),
              tx.get(modRef)
            ]);
            const parentData = parentSnap.exists() ? parentSnap.data() : {};
            const currentParentRev = Number(parentData.revision || 0);
            const currentMergedCount = Number(parentData.mergedConflictCount || 0);

            let finalPayload: Record<string, unknown> = compactPayload;
            let conflictsResolved = 0;
            let changedFromLocal = false;
            let shouldWriteMod = true;
            let nextModRev = 1;

            if (modSnap.exists()) {
              const remoteData = modSnap.data();
              nextModRev = Number(remoteData.revision || 0) + 1;
              const remotePayload =
                remoteData.payload && typeof remoteData.payload === 'object'
                  ? (remoteData.payload as Record<string, unknown>)
                  : {};

              if (!snap.isCleared && !isNormalizedMarker) {
                const mergeRes = mergeModulePayload3Way(
                  safeModKey,
                  basePayload || undefined,
                  compactPayload,
                  remotePayload,
                  this.getDeletedIdSetForModule(safeModKey)
                );
                finalPayload = sanitizeForFirestore(
                  mergeRes.merged,
                  true
                ) as Record<string, unknown>;
                conflictsResolved = mergeRes.conflictCount;
                changedFromLocal = mergeRes.changedFromLocal;
                shouldWriteMod = mergeRes.changedFromRemote;
              }
            }

            const finalRecordCount = isModCleared
              ? 0
              : isNormalizedMarker
              ? Math.min(500_000, Math.max(0, Math.trunc(Number(mod.recordCount) || 0)))
              : countModulePayloadRecords(safeModKey, finalPayload);

            const finalChecksum = computeDeterministicHash([
              finalRecordCount,
              finalPayload
            ]).slice(0, 128);

            if (modSnap.exists() && !shouldWriteMod) {
              return {
                wrote: false,
                finalPayload,
                finalChecksum,
                finalRecordCount,
                conflictsResolved,
                changedFromLocal,
                nextParentRev: currentParentRev
              };
            }

            const nextParentRev = currentParentRev + 1;
            const modFields: Record<string, unknown> = {
              moduleGroup: modGroup,
              checksum: finalChecksum,
              recordCount: finalRecordCount,
              isCleared: isModCleared,
              updatedAtMs: Date.now(),
              revision: nextModRev,
              lastEditorUid: user.uid,
              lastActorName: actorName,
              lastDeviceId: deviceId,
              payload: finalPayload,
              updatedAt: serverTimestamp()
            };

            if (!modSnap.exists()) {
              tx.set(modRef, {
                ownerId: target.rootId,
                moduleKey: safeModKey,
                ...modFields,
                createdAt: serverTimestamp()
              });
            } else {
              tx.update(modRef, modFields);
            }

            // Touch parent meta inside the SAME transaction so onSnapshot wakes up all other devices
            // and ownsParentRepoAfter() passes automatically!
            if (parentSnap.exists()) {
              const parentPatch: Record<string, unknown> = {
                deviceId,
                lastSyncEpochMs: Date.now(),
                revision: nextParentRev,
                lastActorName: actorName,
                lastDeviceId: deviceId,
                mergedConflictCount: currentMergedCount + conflictsResolved,
                isCleared: Boolean(snap.isCleared),
                updatedAt: serverTimestamp()
              };
              if (target.mode === 'personal') {
                parentPatch.schoolName = schoolName;
              }
              tx.update(metaRef, parentPatch);
            }

            return {
              wrote: true,
              finalPayload,
              finalChecksum,
              finalRecordCount,
              conflictsResolved,
              changedFromLocal,
              nextParentRev
            };
          });

          this.knownCloudDocsExist.add(`mod:${safeModKey}`);
          this.knownCloudModuleChecksums[safeModKey] = txResult.finalChecksum;
          if (!isNormalizedMarker) {
            this.baseModulesMap[safeModKey] = deepClone(txResult.finalPayload);
          }
          if (txResult.wrote) {
            anyModulePushed = true;
            latestRevision = txResult.nextParentRev;
          }
          if (txResult.conflictsResolved > 0) {
            mergedConflictsThisRun += txResult.conflictsResolved;
          }
          if (txResult.changedFromLocal && !isNormalizedMarker) {
            mergedRemotePatches[safeModKey] = txResult.finalPayload;
            totalMergedItemsThisRun += 1;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `${target.metaPath}/modules/${safeModKey}`);
        }
      }

      // 3. Normalized Subcollections (per-record documents — naturally conflict-free!)
      const batchOps: BatchOpFn[] = [];
      const pendingArchiveChecksums: Record<string, string> = {};
      const pendingLogIds: string[] = [];
      const newlyCreatedKeys: string[] = [];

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

        if (this.knownCloudArchiveChecksums[archiveId] === archHash) continue;
        pendingArchiveChecksums[archiveId] = archHash;

        const archRef = doc(db, target.rootCollection, target.rootId, 'presensiArchives', archiveId);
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

        batchOps.push(batch => {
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
              ownerId: target.rootId,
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

      if (snap.isCleared) {
        Object.keys(this.knownCloudArchiveChecksums).forEach(existingId => {
          if (!activeArchiveIds.has(existingId)) {
            const archRef = doc(
              db,
              target.rootCollection,
              target.rootId,
              'presensiArchives',
              existingId
            );
            batchOps.push(batch => {
              batch.update(archRef, {
                isCleared: true,
                updatedAt: serverTimestamp()
              });
            });
          }
        });
      }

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

      // Skip getDoc existence probes for logs strictly newer than lastCloudSyncEpochMs
      // (already guaranteed brand-new); only probe older uncached IDs so immutable createdAt rules stay intact.
      const uncachedOlderLogIds = candidateLogs
        .filter(c => {
          if (this.knownCloudDocsExist.has(`log:${c.id}`)) return false;
          if (snap.isCleared) return true;
          const parsedTs = Date.parse(String(c.raw?.timestamp || '').trim());
          return (
            !Number.isFinite(parsedTs) ||
            this.lastCloudSyncEpochMs <= 0 ||
            parsedTs <= this.lastCloudSyncEpochMs
          );
        })
        .map(c => c.id);

      for (let start = 0; start < uncachedOlderLogIds.length; start += 10) {
        const slice = uncachedOlderLogIds.slice(start, start + 10);
        try {
          const snaps = await Promise.all(
            slice.map(id =>
              getDoc(doc(db, target.rootCollection, target.rootId, 'activityLogs', id))
            )
          );
          snaps.forEach((docSnap, idx) => {
            if (docSnap.exists()) {
              const id = slice[idx];
              this.knownCloudDocsExist.add(`log:${id}`);
              this.knownCloudLogIds.add(id);
            }
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `${target.metaPath}/activityLogs`);
        }
      }

      for (const { id: logId, raw: rawLog } of candidateLogs) {
        const logExists = this.knownCloudDocsExist.has(`log:${logId}`);
        if (logExists && !snap.isCleared) continue;

        const logRef = doc(db, target.rootCollection, target.rootId, 'activityLogs', logId);
        const rawTs = String(rawLog?.timestamp || '').trim().slice(0, 48);
        const timestampIso = rawTs.length >= 10 ? rawTs : new Date().toISOString();
        const parsedMs = Date.parse(timestampIso);
        const timestampMs = Number.isFinite(parsedMs) && parsedMs >= 0 ? Math.trunc(parsedMs) : nowMs;
        const action = (String(rawLog?.action || '').trim() || 'AKTIVITAS').slice(0, 80);
        const actor = (
          String(rawLog?.actor || rawLog?.userName || '').trim() ||
          actorName
        ).slice(0, 120);
        const detail = (String(rawLog?.detail || rawLog?.details || '').trim() || '-').slice(0, 500);

        pendingLogIds.push(logId);
        batchOps.push(batch => {
          if (!logExists) {
            batch.set(logRef, {
              ownerId: target.rootId,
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
            const logRef = doc(
              db,
              target.rootCollection,
              target.rootId,
              'activityLogs',
              existingLogId
            );
            batchOps.push(batch => {
              batch.update(logRef, {
                isCleared: true,
                updatedAt: serverTimestamp()
              });
            });
          }
        });
      }

      const hasMergedRemotePatches = Object.keys(mergedRemotePatches).length > 0;
      let metaUpdatedInBatch = false;

      if (batchOps.length > 0) {
        // Ensure parent meta doc is updated in the first batch chunk for ownsParentRepoAfter(),
        // carrying final metadata in one single write to avoid duplicate metaRef writes & onSnapshot echoes.
        if (target.mode === 'personal') {
          metaUpdatedInBatch = true;
          batchOps.unshift(batch => {
            batch.update(metaRef, {
              checksum: (snap.checksum || 'v1-empty').slice(0, 128),
              totalRecords: Math.min(1_000_000, Math.max(0, Math.trunc(snap.totalRecords))),
              moduleCount: Math.min(50, Math.max(0, safeModules.length)),
              isCleared: Boolean(snap.isCleared),
              deviceId,
              lastSyncEpochMs: Date.now(),
              lastActorName: actorName,
              lastDeviceId: deviceId,
              updatedAt: serverTimestamp()
            });
          });
        }
        await this.commitBatchOps(batchOps, target.metaPath);
        newlyCreatedKeys.forEach(k => this.knownCloudDocsExist.add(k));
        Object.assign(this.knownCloudArchiveChecksums, pendingArchiveChecksums);
        pendingLogIds.forEach(id => this.knownCloudLogIds.add(id));
      }

      // If 3-way merge pulled concurrent changes from another operator, hydrate locally!
      let finalChecksum = snap.checksum;
      let finalTotalRecords = snap.totalRecords;
      if (hasMergedRemotePatches) {
        applyAllRepositoryModulesBundle(mergedRemotePatches);
        if (
          mergedRemotePatches.presensi_core?.employees ||
          mergedRemotePatches.presensi_map?.map
        ) {
          await savePresensiActiveStateToIdb(
            Array.isArray(mergedRemotePatches.presensi_core?.employees)
              ? (mergedRemotePatches.presensi_core.employees as any[])
              : [],
            mergedRemotePatches.presensi_map?.map &&
              typeof mergedRemotePatches.presensi_map.map === 'object'
              ? (mergedRemotePatches.presensi_map.map as any)
              : {}
          );
        }
        const afterMergeSnap = await this.buildCurrentRepositorySnapshot();
        finalChecksum = afterMergeSnap.checksum;
        finalTotalRecords = afterMergeSnap.totalRecords;
        await writeInternalVaultAndSingleBackupOnce({
          checksum: afterMergeSnap.checksum,
          totalRecords: afterMergeSnap.totalRecords,
          moduleCount: afterMergeSnap.modules.length,
          isCleared: afterMergeSnap.isCleared,
          modules: afterMergeSnap.modulesMap,
          forceSingleBackupOverwrite: true
        });
        this.broadcastLocalSync(afterMergeSnap.checksum);
        this.onHydratedCallback?.();
      }

      // Only write metaRef separately if it was not already updated in the batch,
      // or if a 3-way merge altered the final checksum/counts.
      const needsFinalMetaWrite =
        (!metaUpdatedInBatch && (anyModulePushed || batchOps.length > 0 || forceMetaCheck)) ||
        (hasMergedRemotePatches && finalChecksum !== snap.checksum);
      if (needsFinalMetaWrite) {
        try {
          await updateDoc(metaRef, {
            checksum: (finalChecksum || 'v1-empty').slice(0, 128),
            totalRecords: Math.min(1_000_000, Math.max(0, Math.trunc(finalTotalRecords))),
            moduleCount: Math.min(50, Math.max(0, safeModules.length)),
            isCleared: Boolean(snap.isCleared),
            deviceId,
            lastSyncEpochMs: Date.now(),
            lastActorName: actorName,
            lastDeviceId: deviceId,
            updatedAt: serverTimestamp()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, target.metaPath);
        }
      }

      this.lastKnownCloudMetaChecksum = finalChecksum;
      this.lastCloudSyncEpochMs = Date.now();
      const syncedAt = new Date().toISOString();
      const curMeta = getInternalVaultMeta();
      if (curMeta) {
        saveInternalVaultMeta({
          ...curMeta,
          cloudSyncedAt: syncedAt,
          cloudChecksum: finalChecksum
        });
      }

      const nextAutoMerged = this.status.totalAutoMergedRecords + mergedConflictsThisRun;
      const mergeNotice =
        totalMergedItemsThisRun > 0
          ? `${totalMergedItemsThisRun} modul digabung otomatis tanpa menimpa perubahan rekan tim${
              mergedConflictsThisRun > 0
                ? ` (${mergedConflictsThisRun} konflik diselesaikan)`
                : ''
            }.`
          : null;

      this.emitStatus({
        phase: 'saved',
        cloudSyncedAt: syncedAt,
        lastChecksum: finalChecksum,
        totalOperationalRecords: finalTotalRecords,
        cloudRevision: latestRevision,
        totalAutoMergedRecords: nextAutoMerged,
        lastMergeNotice: mergeNotice || this.status.lastMergeNotice,
        cloudError: null
      });
      return true;
    } finally {
      this.isSyncingCloud = false;
    }
  }

  private async syncInitialOnAuth(user: FirebaseUser): Promise<void> {
    const target = this.getActiveTarget(user);
    const metaRef = doc(db, target.rootCollection, target.rootId);
    let cloudMetaSnap;
    try {
      cloudMetaSnap = await getDoc(metaRef);
    } catch (err) {
      this.emitStatus({
        cloudError: 'Gagal membaca status repositori cloud.'
      });
      handleFirestoreError(err, OperationType.GET, target.metaPath);
    }

    const localSnap = await this.buildCurrentRepositorySnapshot();

    if (!cloudMetaSnap.exists()) {
      if (target.mode === 'personal') {
        await this.pushModulesTransactional(user, localSnap, true);
      }
      return;
    }

    this.knownCloudDocsExist.add('__meta__');
    this.hasScannedCloudInventory = false;
    const cloudData = cloudMetaSnap.data();
    const cloudChecksum = String(cloudData.checksum || '');
    const cloudCleared = Boolean(cloudData.isCleared);
    this.lastKnownCloudMetaChecksum = cloudChecksum;
    this.emitStatus({
      cloudRevision: Number(cloudData.revision || 0)
    });

    if (cloudCleared) {
      if (!localSnap.isCleared || localSnap.totalRecords > 0) {
        clearEntireDatabaseToZero();
        await resetInternalVaultToZero();
        this.baseModulesMap = {};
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
      // Seed base snapshot so future 3-way merges know the confirmed baseline
      localSnap.modules.forEach(m => {
        if (m.moduleKey !== 'presensi_monthly_repo' && m.moduleKey !== 'audit_logs') {
          this.baseModulesMap[m.moduleKey] = deepClone(m.payload);
        }
      });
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
    conflictsMerged?: number;
  }> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      throw new Error(
        'Silakan masuk dengan akun Google terlebih dahulu untuk menyinkronkan dari cloud.'
      );
    }
    const target = this.getActiveTarget(user);
    const metaRef = doc(db, target.rootCollection, target.rootId);
    let metaSnap;
    try {
      metaSnap = await getDoc(metaRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, target.metaPath);
    }
    if (!metaSnap.exists()) {
      const localSnap = await this.buildCurrentRepositorySnapshot();
      if (target.mode === 'personal') {
        await this.pushModulesTransactional(user, localSnap, true);
      }
      return {
        restoredModules: localSnap.modules.length,
        totalRecords: localSnap.totalRecords,
        isClearedZero: localSnap.isCleared
      };
    }
    this.knownCloudDocsExist.add('__meta__');
    const data = metaSnap.data();
    this.emitStatus({ cloudRevision: Number(data.revision || 0) });
    if (data.isCleared) {
      clearEntireDatabaseToZero();
      await resetInternalVaultToZero();
      this.baseModulesMap = {};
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
   * Tarik data cloud & lakukan 3-Way Semantic Merge terhadap perubahan lokal yang belum terkirim!
   * Menjamin editan lokal tidak hilang saat rekan tim lain memperbarui cloud.
   */
  private async pullFromCloudInternal(
    user: FirebaseUser,
    cloudChecksum: string,
    incrementalOnly: boolean
  ): Promise<{
    restoredModules: number;
    totalRecords: number;
    isClearedZero: boolean;
    conflictsMerged?: number;
  }> {
    this.emitStatus({ phase: 'syncing_cloud', cloudError: null });
    const target = this.getActiveTarget(user);
    const modulesPath = `${target.metaPath}/modules`;
    const downloadedModulesMap: Record<string, Record<string, unknown>> = {};
    let totalRecords = 0;

    // 1. Bounded paginated module reads (index-safe across both personal & workspace modes)
    let modCursor: QueryDocumentSnapshot<DocumentData> | null = null;
    while (true) {
      const constraints: QueryConstraint[] = [where('ownerId', '==', target.rootId)];
      if (
        target.mode === 'personal' &&
        incrementalOnly &&
        this.lastCloudSyncEpochMs > 0
      ) {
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
          query(
            collection(db, target.rootCollection, target.rootId, 'modules'),
            ...constraints
          )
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

    // 2. Bounded initial load of the latest presensiArchives page (avoid pulling every historical month upfront).
    // Older months are loaded on-demand via fetchCloudPresensiArchivesPage().
    const hydratedArchives: any[] = [];
    const INITIAL_ARCHIVE_LIMIT = 6;
    const archConstraints: QueryConstraint[] = [
      where('ownerId', '==', target.rootId),
      where('isCleared', '==', false),
      orderBy('year', 'desc'),
      orderBy('month', 'desc'),
      orderBy(documentId()),
      limit(INITIAL_ARCHIVE_LIMIT)
    ];
    let archSnap;
    try {
      archSnap = await getDocs(
        query(
          collection(db, target.rootCollection, target.rootId, 'presensiArchives'),
          ...archConstraints
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/presensiArchives`);
    }

    archSnap.forEach(docSnap => {
      const d = docSnap.data();
      this.knownCloudDocsExist.add(`arch:${docSnap.id}`);
      if (!d?.isCleared && d?.payload && typeof d.payload === 'object') {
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

    if (hydratedArchives.length > 0) {
      hydratedArchives.sort(
        (a, b) => Number(b.year || 0) - Number(a.year || 0) || Number(b.month || 0) - Number(a.month || 0)
      );
      downloadedModulesMap.presensi_monthly_repo = { items: hydratedArchives };
    }

    // 3. Load latest bounded page of activityLogs subcollection (server-ordered in both personal & workspace modes)
    try {
      const logConstraints: QueryConstraint[] = [
        where('ownerId', '==', target.rootId),
        where('isCleared', '==', false),
        orderBy('timestampMs', 'desc'),
        orderBy(documentId()),
        limit(30)
      ];
      const logSnap = await getDocs(
        query(
          collection(db, target.rootCollection, target.rootId, 'activityLogs'),
          ...logConstraints
        )
      );
      if (logSnap.docs.length > 0) {
        const logs: any[] = [];
        logSnap.forEach(docSnap => {
          const d = docSnap.data();
          this.knownCloudDocsExist.add(`log:${docSnap.id}`);
          this.knownCloudLogIds.add(docSnap.id);
          if (!d.isCleared) {
            logs.push({
              id: d.logId || docSnap.id,
              action: d.action,
              actor: d.actor,
              detail: d.detail,
              timestamp: d.timestampIso,
              _ts: Number(d.timestampMs || 0)
            });
          }
        });
        logs.sort((a, b) => b._ts - a._ts);
        downloadedModulesMap.audit_logs = {
          items: logs.slice(0, 50).map(({ _ts, ...rest }) => rest)
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/activityLogs`);
    }

    if (!incrementalOnly) {
      this.hasScannedCloudInventory = false;
    }

    const restoredModules = Object.keys(downloadedModulesMap).length;
    if (restoredModules > 0) {
      // Perform 3-Way Semantic Merge against current local state so unsaved local edits are preserved!
      const localSnapBefore = await this.buildCurrentRepositorySnapshot();
      const mergedToApply: Record<string, Record<string, unknown>> = {};
      let conflictsMerged = 0;
      let hasLocalEditsToPushBack = false;

      for (const [modKey, remotePayload] of Object.entries(downloadedModulesMap)) {
        const localPayload = localSnapBefore.modulesMap[modKey];
        const basePayload = this.baseModulesMap[modKey] || undefined;
        if (localPayload && !localSnapBefore.isCleared) {
          const mergeRes = mergeModulePayload3Way(
            modKey,
            basePayload,
            localPayload,
            remotePayload,
            this.getDeletedIdSetForModule(modKey)
          );
          mergedToApply[modKey] = mergeRes.merged;
          conflictsMerged += mergeRes.conflictCount;
          if (mergeRes.changedFromRemote && modKey !== 'audit_logs' && modKey !== 'presensi_monthly_repo') {
            hasLocalEditsToPushBack = true;
          }
        } else {
          mergedToApply[modKey] = remotePayload;
        }
        if (modKey !== 'presensi_monthly_repo' && modKey !== 'audit_logs') {
          this.baseModulesMap[modKey] = deepClone(remotePayload);
        }
      }

      applyAllRepositoryModulesBundle(mergedToApply);
      if (mergedToApply.presensi_core?.employees || mergedToApply.presensi_map?.map) {
        await savePresensiActiveStateToIdb(
          Array.isArray(mergedToApply.presensi_core?.employees)
            ? (mergedToApply.presensi_core.employees as any[])
            : [],
          mergedToApply.presensi_map?.map && typeof mergedToApply.presensi_map.map === 'object'
            ? (mergedToApply.presensi_map.map as any)
            : {}
        );
      }
      if (
        mergedToApply.presensi_monthly_repo &&
        Array.isArray(mergedToApply.presensi_monthly_repo.items)
      ) {
        await bulkHydratePresensiMonthlyRepoToIdb(
          mergedToApply.presensi_monthly_repo.items as any[]
        );
      }

      const localAfter = await this.buildCurrentRepositorySnapshot();
      await writeInternalVaultAndSingleBackupOnce({
        checksum: hasLocalEditsToPushBack ? localAfter.checksum : cloudChecksum || localAfter.checksum,
        totalRecords: localAfter.totalRecords,
        moduleCount: localAfter.modules.length,
        isCleared: localAfter.isCleared,
        modules: localAfter.modulesMap,
        forceSingleBackupOverwrite: true
      });
      this.broadcastLocalSync(localAfter.checksum);

      this.lastKnownCloudMetaChecksum = cloudChecksum || localAfter.checksum;
      this.lastCloudSyncEpochMs = Date.now();
      const syncedAt = new Date().toISOString();
      this.emitStatus({
        phase: 'saved',
        lastSavedAt: syncedAt,
        lastChecksum: localAfter.checksum,
        totalOperationalRecords: localAfter.totalRecords,
        isClearedZero: localAfter.isCleared,
        cloudSyncedAt: syncedAt,
        totalAutoMergedRecords: this.status.totalAutoMergedRecords + conflictsMerged,
        lastMergeNotice:
          hasLocalEditsToPushBack || conflictsMerged > 0
            ? `Sinkronisasi paralel selesai: perubahan lokal & rekan tim digabung aman${
                conflictsMerged > 0 ? ` (${conflictsMerged} konflik diselesaikan)` : ''
              }.`
            : this.status.lastMergeNotice,
        cloudError: null
      });
      this.onHydratedCallback?.();

      if (hasLocalEditsToPushBack) {
        this.scheduleCoalescedCloudSync(user);
      }

      return {
        restoredModules,
        totalRecords: localAfter.totalRecords,
        isClearedZero: localAfter.isCleared,
        conflictsMerged
      };
    }

    this.emitStatus({ phase: 'saved', cloudSyncedAt: new Date().toISOString() });
    return { restoredModules: 0, totalRecords, isClearedZero: totalRecords === 0, conflictsMerged: 0 };
  }

  private attachCloudMetaListener(user: FirebaseUser): void {
    const target = this.getActiveTarget(user);
    const metaRef = doc(db, target.rootCollection, target.rootId);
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
        const remoteRevision = Number(data.revision || 0);

        if (remoteRevision !== this.status.cloudRevision) {
          this.emitStatus({
            ...(target.mode === 'workspace' && typeof data.schoolName === 'string'
              ? { activeWorkspaceName: data.schoolName }
              : {})
          });
        }

        // Ignore echoes of our own writes or stale snapshots while local work is pending
        if (remoteDeviceId === localDeviceId) {
          if (remoteRevision > this.status.cloudRevision) {
            this.emitStatus({ cloudRevision: remoteRevision });
          }
          return;
        }
        if (remoteChecksum === this.lastKnownCloudMetaChecksum) {
          return;
        }
        if (this.isSyncingCloud || this.isCommitting || this.cloudDebounceTimer !== null) {
          return;
        }

        // Never allow stale remote isCleared flag to erase active local work unexpectedly
        if (remoteCleared && !this.status.isClearedZero) {
          const remoteEpoch = Number(data.lastSyncEpochMs || 0);
          const isClearlyNewerRemoteClear =
            remoteRevision > this.status.cloudRevision &&
            remoteEpoch > this.lastLocalMutationMs &&
            this.status.totalOperationalRecords === 0;
          if (isClearlyNewerRemoteClear) {
            clearEntireDatabaseToZero();
            void resetInternalVaultToZero();
            this.baseModulesMap = {};
            this.lastKnownCloudMetaChecksum = remoteChecksum;
            this.emitStatus({
              phase: 'saved',
              totalOperationalRecords: 0,
              isClearedZero: true,
              lastChecksum: remoteChecksum,
              cloudRevision: remoteRevision,
              cloudSyncedAt: new Date().toISOString()
            });
            this.onHydratedCallback?.();
          }
          return;
        }

        const remoteEpoch = Number(data.lastSyncEpochMs || 0);
        const remoteStrictlyNewer =
          remoteRevision > this.status.cloudRevision ||
          (remoteRevision === 0 && remoteEpoch > this.lastLocalMutationMs);

        if (
          !remoteCleared &&
          remoteChecksum &&
          remoteStrictlyNewer &&
          remoteChecksum !== this.status.lastChecksum
        ) {
          this.emitStatus({ cloudRevision: remoteRevision });
          void this.pullFromCloudInternal(user, remoteChecksum, true);
        }
      },
      error => {
        handleFirestoreError(error, OperationType.GET, target.metaPath);
      }
    );
  }

  // =========================================================================
  // KEHADIRAN AKTIF REAL-TIME (PRESENCE) — BOUNDED LIMIT(15)
  // =========================================================================

  private async upsertPresence(user: FirebaseUser): Promise<void> {
    if (!user || !user.emailVerified) return;
    const target = this.getActiveTarget(user);
    const presRef = doc(db, target.rootCollection, target.rootId, 'presence', this.tabSessionId);
    const nowMs = Date.now();
    const displayName = String(user.displayName || user.email || 'Operator TU')
      .trim()
      .slice(0, 120);
    const baseFields = {
      displayName: displayName || 'Operator TU',
      appUserName: this.presenceContext.appUserName || 'Operator TU',
      appRole: this.presenceContext.appRole || 'STAFF',
      activeTab: this.presenceContext.activeTab || 'dashboard',
      deviceLabel: this.deviceLabel.slice(0, 120),
      lastSeenMs: nowMs,
      updatedAt: serverTimestamp()
    };

    try {
      if (!this.presenceDocCreated) {
        const existing = await getDoc(presRef);
        if (existing.exists()) {
          await updateDoc(presRef, baseFields);
        } else {
          await setDoc(presRef, {
            sessionId: this.tabSessionId,
            uid: user.uid,
            ...baseFields,
            createdAt: serverTimestamp()
          });
        }
        this.presenceDocCreated = true;
      } else {
        await updateDoc(presRef, baseFields);
      }
      this.lastPresenceSentMs = nowMs;
    } catch {
      // Non-fatal: presence errors should never interrupt core school data workflows
    }
  }

  private attachPresenceListener(user: FirebaseUser): void {
    const target = this.getActiveTarget(user);
    const presenceConstraints: QueryConstraint[] = [];
    if (target.mode === 'personal') {
      presenceConstraints.push(where('uid', '==', user.uid));
    }
    presenceConstraints.push(orderBy('lastSeenMs', 'desc'), limit(15));
    const q = query(
      collection(db, target.rootCollection, target.rootId, 'presence'),
      ...presenceConstraints
    );
    this.presenceUnsubscribe = onSnapshot(
      q,
      snap => {
        const nowMs = Date.now();
        const active: CollaboratorPresence[] = [];
        snap.forEach(d => {
          const data = d.data();
          const lastSeenMs = Number(data.lastSeenMs || 0);
          if (nowMs - lastSeenMs <= PRESENCE_ACTIVE_WINDOW_MS || d.id === this.tabSessionId) {
            active.push({
              sessionId: String(data.sessionId || d.id),
              uid: String(data.uid || ''),
              displayName: String(data.displayName || 'Operator'),
              appUserName: String(data.appUserName || data.displayName || 'Operator'),
              appRole: String(data.appRole || 'STAFF'),
              activeTab: String(data.activeTab || 'dashboard'),
              deviceLabel: String(data.deviceLabel || 'Web'),
              lastSeenMs,
              isCurrentSession: d.id === this.tabSessionId
            });
          }
        });
        active.sort((a, b) => {
          if (a.isCurrentSession !== b.isCurrentSession) return a.isCurrentSession ? -1 : 1;
          return b.lastSeenMs - a.lastSeenMs;
        });
        this.emitStatus({ activeCollaborators: active });
      },
      () => {
        // Presence listener errors are silent to avoid blocking app
      }
    );
  }

  // =========================================================================
  // RUANG KERJA KOLEKTIF BERSAMA (10+ AKUN GOOGLE)
  // =========================================================================

  public async createSharedWorkspace(
    schoolName?: string,
    maxMembers = 10
  ): Promise<{ workspaceId: string; schoolName: string }> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
    }

    const randSuffix =
      typeof crypto !== 'undefined' && crypto.getRandomValues
        ? Array.from(crypto.getRandomValues(new Uint8Array(4)))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('')
        : Math.random().toString(36).slice(2, 10);
    const workspaceId = `sman9-${randSuffix}`;
    const safeSchoolName = (
      schoolName ||
      getStoredSchoolProfile().namaSekolah ||
      'SMA Negeri 9 Surabaya'
    )
      .trim()
      .slice(0, 200);
    const safeMaxMembers = Math.min(50, Math.max(2, Math.trunc(maxMembers || 10)));
    const nowMs = Date.now();
    const deviceId = getOrCreateDeviceId().trim().slice(0, 128) || `dev-${nowMs.toString(36)}`;
    const localSnap = await this.buildCurrentRepositorySnapshot();

    const batch = writeBatch(db);
    const wsRef = doc(db, 'workspaces', workspaceId);
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);

    batch.set(wsRef, {
      workspaceId,
      ownerId: user.uid,
      schoolName: safeSchoolName,
      maxMembers: safeMaxMembers,
      checksum: (localSnap.checksum || 'v1-empty').slice(0, 128),
      totalRecords: Math.min(1_000_000, Math.max(0, localSnap.totalRecords)),
      moduleCount: Math.min(50, Math.max(0, localSnap.modules.length)),
      isCleared: Boolean(localSnap.isCleared),
      deviceId,
      lastSyncEpochMs: nowMs,
      revision: 1,
      lastActorName: this.getActiveActorLabel(user),
      lastDeviceId: deviceId,
      mergedConflictCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    batch.set(memberRef, {
      workspaceId,
      uid: user.uid,
      displayName: String(user.displayName || user.email || 'Admin Sekolah').slice(0, 120),
      role: 'owner',
      joinedAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
    }

    // Switch active mode to the newly created collective workspace and push current data
    this.detachCloudListeners();
    this.resetCloudMemoryCache();
    this.activeWorkspaceId = workspaceId;
    this.activeWorkspaceName = safeSchoolName;
    saveStoredWorkspacePref({ workspaceId, schoolName: safeSchoolName });

    this.emitStatus({
      collaborationMode: 'workspace',
      activeWorkspaceId: workspaceId,
      activeWorkspaceName: safeSchoolName,
      activeWorkspaceRole: 'owner',
      activeWorkspaceMaxMembers: safeMaxMembers,
      cloudRevision: 1,
      lastMergeNotice: `Ruang kerja bersama "${safeSchoolName}" aktif dengan Kode: ${workspaceId}.`
    });

    this.knownCloudDocsExist.add('__meta__');
    await this.pushModulesTransactional(user, localSnap, true);
    this.attachCloudMetaListener(user);
    this.attachPresenceListener(user);
    void this.upsertPresence(user);
    void this.loadWorkspaceDetails();

    return { workspaceId, schoolName: safeSchoolName };
  }

  public async inviteWorkspaceMember(email: string): Promise<{ inviteId: string; email: string }> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified || !this.activeWorkspaceId) {
      throw new Error('Aktifkan Ruang Kerja Bersama terlebih dahulu sebelum mengundang rekan tim.');
    }
    if (this.status.activeWorkspaceRole !== 'owner') {
      throw new Error('Hanya pemilik ruang kerja yang dapat mengirim undangan.');
    }
    const emailLower = email.trim().toLowerCase();
    if (!emailLower || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
      throw new Error('Masukkan alamat email Google yang valid.');
    }

    const currentActiveCount =
      this.status.workspaceMembers.length +
      this.status.pendingInvites.filter(i => i.status === 'pending').length;
    if (currentActiveCount >= this.status.activeWorkspaceMaxMembers) {
      throw new Error(
        `Kuota maksimal ruang kerja (${this.status.activeWorkspaceMaxMembers} akun) sudah tercapai.`
      );
    }

    const wsId = this.activeWorkspaceId;
    const inviteId = await sha256HexPrefix(emailLower, 32);
    const invRef = doc(db, 'workspaces', wsId, 'invites', inviteId);
    const schoolName = (this.activeWorkspaceName || 'SMA Negeri 9 Surabaya').slice(0, 200);

    try {
      await setDoc(invRef, {
        workspaceId: wsId,
        inviteId,
        invitedEmail: emailLower.slice(0, 200),
        role: 'editor',
        status: 'pending',
        createdByUid: user.uid,
        schoolName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${wsId}/invites/${inviteId}`);
    }

    await this.loadWorkspaceDetails();
    return { inviteId, email: emailLower };
  }

  public async joinWorkspaceByCode(rawWorkspaceId: string): Promise<{ workspaceId: string; schoolName: string }> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified || !user.email) {
      throw new Error('Silakan masuk dengan akun Google terverifikasi terlebih dahulu.');
    }
    const workspaceId = rawWorkspaceId.trim();
    if (!workspaceId || !/^[a-zA-Z0-9_\-]+$/.test(workspaceId)) {
      throw new Error('Format Kode Ruang Kerja tidak valid.');
    }

    // Check if already a member
    let alreadyMember = false;
    try {
      const memSnap = await getDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid));
      if (memSnap.exists()) alreadyMember = true;
    } catch {
      // Proceed to check invite
    }

    let schoolName = 'Ruang Kerja Bersama';
    if (!alreadyMember) {
      const emailLower = user.email.trim().toLowerCase();
      const inviteId = await sha256HexPrefix(emailLower, 32);
      const invRef = doc(db, 'workspaces', workspaceId, 'invites', inviteId);
      let invSnap;
      try {
        invSnap = await getDoc(invRef);
      } catch {
        throw new Error(
          'Undangan untuk email Google Anda tidak ditemukan pada Kode Ruang Kerja ini. Minta Admin mengundang email Anda terlebih dahulu.'
        );
      }
      if (!invSnap.exists()) {
        throw new Error('Undangan untuk email Anda belum tersedia pada ruang kerja tersebut.');
      }
      const invData = invSnap.data();
      if (invData.status !== 'pending') {
        throw new Error(`Status undangan sudah ${invData.status}. Minta Admin mengirim undangan baru.`);
      }
      schoolName = String(invData.schoolName || schoolName);

      const batch = writeBatch(db);
      batch.update(invRef, {
        status: 'accepted',
        acceptedByUid: user.uid,
        acceptedAtMs: Date.now(),
        updatedAt: serverTimestamp()
      });
      batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
        workspaceId,
        uid: user.uid,
        displayName: String(user.displayName || user.email).slice(0, 120),
        role: invData.role || 'editor',
        inviteId,
        joinedAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/members/${user.uid}`);
      }
    }

    // Switch active context & hydrate collective data via 3-way merge
    this.detachCloudListeners();
    this.resetCloudMemoryCache();
    this.activeWorkspaceId = workspaceId;
    this.activeWorkspaceName = schoolName;
    saveStoredWorkspacePref({ workspaceId, schoolName });

    await this.activateForUser(user);
    return { workspaceId, schoolName: this.activeWorkspaceName || schoolName };
  }

  public async loadWorkspaceDetails(): Promise<void> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified || !this.activeWorkspaceId) {
      this.emitStatus({ workspaceMembers: [], pendingInvites: [] });
      return;
    }
    const wsId = this.activeWorkspaceId;

    try {
      const memSnap = await getDocs(
        query(collection(db, 'workspaces', wsId, 'members'), limit(50))
      );
      const members: WorkspaceMemberItem[] = [];
      memSnap.forEach(d => {
        const data = d.data();
        members.push({
          workspaceId: wsId,
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Operator'),
          role: data.role === 'owner' ? 'owner' : 'editor',
          joinedAtMs: Number(data.joinedAtMs || 0)
        });
      });
      members.sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.joinedAtMs - b.joinedAtMs));

      let invites: WorkspaceInviteItem[] = [];
      if (this.status.activeWorkspaceRole === 'owner') {
        const invSnap = await getDocs(
          query(collection(db, 'workspaces', wsId, 'invites'), limit(50))
        );
        invSnap.forEach(d => {
          const data = d.data();
          invites.push({
            workspaceId: wsId,
            inviteId: String(data.inviteId || d.id),
            invitedEmail: String(data.invitedEmail || ''),
            role: 'editor',
            status: (data.status || 'pending') as 'pending' | 'accepted' | 'revoked',
            schoolName: String(data.schoolName || ''),
            createdByUid: String(data.createdByUid || ''),
            acceptedByUid: typeof data.acceptedByUid === 'string' ? data.acceptedByUid : undefined
          });
        });
      }

      this.emitStatus({ workspaceMembers: members, pendingInvites: invites });
    } catch {
      // Non-fatal UI load error
    }
  }

  public async removeWorkspaceMember(memberUid: string): Promise<void> {
    if (!this.activeWorkspaceId || this.status.activeWorkspaceRole !== 'owner') {
      throw new Error('Hanya pemilik ruang kerja yang dapat menghapus anggota.');
    }
    const wsId = this.activeWorkspaceId;
    try {
      await deleteDoc(doc(db, 'workspaces', wsId, 'members', memberUid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `workspaces/${wsId}/members/${memberUid}`);
    }
    await this.loadWorkspaceDetails();
  }

  public async revokeWorkspaceInvite(inviteId: string): Promise<void> {
    if (!this.activeWorkspaceId || this.status.activeWorkspaceRole !== 'owner') {
      throw new Error('Hanya pemilik ruang kerja yang dapat membatalkan undangan.');
    }
    const wsId = this.activeWorkspaceId;
    try {
      await updateDoc(doc(db, 'workspaces', wsId, 'invites', inviteId), {
        status: 'revoked',
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${wsId}/invites/${inviteId}`);
    }
    await this.loadWorkspaceDetails();
  }

  public async switchToPersonalRepository(): Promise<void> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (user && user.emailVerified && this.activeWorkspaceId && this.presenceDocCreated) {
      void deleteDoc(
        doc(db, 'workspaces', this.activeWorkspaceId, 'presence', this.tabSessionId)
      ).catch(() => {});
    }
    this.detachCloudListeners();
    this.resetCloudMemoryCache();
    this.activeWorkspaceId = null;
    this.activeWorkspaceName = null;
    saveStoredWorkspacePref(null);
    this.emitStatus({
      collaborationMode: 'personal',
      activeWorkspaceId: null,
      activeWorkspaceName: null,
      activeWorkspaceRole: null,
      activeWorkspaceMaxMembers: 10,
      workspaceMembers: [],
      pendingInvites: [],
      activeCollaborators: [],
      lastMergeNotice: 'Kembali ke mode repositori akun Google pribadi (tetap mendukung 10 perangkat paralel).'
    });
    if (user && user.emailVerified) {
      await this.activateForUser(user);
    }
  }

  // =========================================================================
  // KUERI TERPAGINASI & AGREGASI SERVER UNTUK UI (HINDARI OVER-READ)
  // =========================================================================

  public async fetchCloudVaultCounts(): Promise<CloudVaultCounts> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { modulesCount: 0, presensiArchivesCount: 0, activityLogsCount: 0 };
    }
    const target = this.getActiveTarget(user);

    try {
      const [modCountSnap, archCountSnap, logCountSnap] = await Promise.all([
        getCountFromServer(
          query(
            collection(db, target.rootCollection, target.rootId, 'modules'),
            where('ownerId', '==', target.rootId),
            where('isCleared', '==', false)
          )
        ),
        getCountFromServer(
          query(
            collection(db, target.rootCollection, target.rootId, 'presensiArchives'),
            where('ownerId', '==', target.rootId),
            where('isCleared', '==', false)
          )
        ),
        getCountFromServer(
          query(
            collection(db, target.rootCollection, target.rootId, 'activityLogs'),
            where('ownerId', '==', target.rootId),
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
      handleFirestoreError(err, OperationType.LIST, target.metaPath);
    }
  }

  public async fetchCloudPresensiArchivesPage(options: {
    year?: number | 'ALL';
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudPresensiArchiveSummaryItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const target = this.getActiveTarget(user);
    const size = Math.min(25, Math.max(1, options.pageSize || 6));
    const path = `${target.metaPath}/presensiArchives`;
    const constraints: QueryConstraint[] = [
      where('ownerId', '==', target.rootId),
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
        query(collection(db, target.rootCollection, target.rootId, 'presensiArchives'), ...constraints)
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

  public async fetchCloudActivityLogsPage(options: {
    actionFilter?: string;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudActivityLogItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const target = this.getActiveTarget(user);
    const size = Math.min(30, Math.max(1, options.pageSize || 10));
    const path = `${target.metaPath}/activityLogs`;
    const constraints: QueryConstraint[] = [
      where('ownerId', '==', target.rootId),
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
        query(collection(db, target.rootCollection, target.rootId, 'activityLogs'), ...constraints)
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

    if (target.mode === 'workspace') {
      items.sort((a, b) => b.timestampMs - a.timestampMs);
    }

    return {
      items,
      cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore
    };
  }

  public async fetchAllCloudActivityLogsByAction(
    action: string,
    maxEntries = 500
  ): Promise<CloudActivityLogItem[]> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return [];
    }
    const target = this.getActiveTarget(user);
    const results: CloudActivityLogItem[] = [];
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
    const cap = Math.min(500, Math.max(10, maxEntries));
    const pageSize = 50;

    while (results.length < cap) {
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', target.rootId),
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
          query(collection(db, target.rootCollection, target.rootId, 'activityLogs'), ...constraints)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `${target.metaPath}/activityLogs`);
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

    results.sort((a, b) => b.timestampMs - a.timestampMs);
    return results.slice(0, cap);
  }

  public async fetchCloudModulesPage(options: {
    moduleGroup?: ModuleGroupType | 'ALL';
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}): Promise<PaginatedCloudResult<CloudModuleSummaryItem>> {
    const user = this.currentFirebaseUser || auth.currentUser;
    if (!user || !user.emailVerified) {
      return { items: [], cursor: null, hasMore: false };
    }
    const target = this.getActiveTarget(user);
    const size = Math.min(25, Math.max(1, options.pageSize || 8));
    const path = `${target.metaPath}/modules`;
    const constraints: QueryConstraint[] = [
      where('ownerId', '==', target.rootId),
      where('isCleared', '==', false)
    ];
    if (options.moduleGroup && options.moduleGroup !== 'ALL') {
      constraints.push(where('moduleGroup', '==', options.moduleGroup));
    }
    constraints.push(orderBy('updatedAtMs', 'desc'), orderBy(documentId()), limit(size + 1));
    if (options.cursor) constraints.push(startAfter(options.cursor));

    let snap;
    try {
      snap = await getDocs(
        query(collection(db, target.rootCollection, target.rootId, 'modules'), ...constraints)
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

    if (target.mode === 'workspace') {
      items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }

    return {
      items,
      cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore
    };
  }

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
    this.baseModulesMap = {};

    this.emitStatus({
      phase: 'saved',
      lastSavedAt: zeroMeta.savedAt,
      lastChecksum: zeroMeta.checksum,
      totalOperationalRecords: 0,
      isClearedZero: true,
      cloudError: null
    });
    this.broadcastLocalSync(zeroMeta.checksum);

    let cloudCleared = false;
    const user = this.currentFirebaseUser || auth.currentUser;
    if (user && user.emailVerified) {
      const snap = await this.buildCurrentRepositorySnapshot();
      cloudCleared = await this.pushModulesTransactional(
        user,
        {
          ...snap,
          totalRecords: 0,
          isCleared: true
        },
        true
      );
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
    const user = this.currentFirebaseUser || auth.currentUser;
    if (user && user.emailVerified && this.presenceDocCreated) {
      const target = this.getActiveTarget(user);
      void deleteDoc(
        doc(db, target.rootCollection, target.rootId, 'presence', this.tabSessionId)
      ).catch(() => {});
    }
    this.detachCloudListeners();
    await signOutGoogleAccount();
    this.resetCloudMemoryCache();
    this.emitStatus({
      cloudConnected: false,
      cloudUserEmail: null,
      cloudUserName: null,
      cloudUserId: null,
      activeCollaborators: []
    });
  }
}

export const repositorySyncEngine = new RepositorySyncEngine();
