export interface InternalVaultMeta {
  checksum: string;
  totalRecords: number;
  moduleCount: number;
  isCleared: boolean;
  savedAt: string;
  deviceId: string;
  backupCountOnce: number;
  cloudSyncedAt?: string;
  cloudChecksum?: string;
}

export interface InternalVaultSnapshot {
  key: 'master_repository' | 'latest_full_backup';
  checksum: string;
  totalRecords: number;
  moduleCount: number;
  isCleared: boolean;
  savedAt: string;
  deviceId: string;
  modules: Record<string, unknown>;
}

const VAULT_DB_NAME = 'sip_tu_internal_vault_db_v1';
const VAULT_DB_VERSION = 1;
const STORE_ACTIVE_VAULT = 'active_vault';
const STORE_SINGLE_BACKUP = 'single_backup';
const META_LS_KEY = 'sip_tu_internal_vault_meta_v1';
const DEVICE_ID_LS_KEY = 'sip_tu_device_id_v1';

export const getOrCreateDeviceId = (): string => {
  if (typeof window === 'undefined') return 'device-server';
  try {
    const existing = localStorage.getItem(DEVICE_ID_LS_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const created = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_ID_LS_KEY, created);
    return created;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
};

export const computeDeterministicHash = (input: unknown): string => {
  const str = typeof input === 'string' ? input : JSON.stringify(input) || '';
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h2 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h1 >>> 0).toString(16).padStart(8, '0');
  return `v1-${p1}${p2}-${str.length}`;
};

export const getInternalVaultMeta = (): InternalVaultMeta | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(META_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as InternalVaultMeta) : null;
  } catch {
    return null;
  }
};

export const saveInternalVaultMeta = (meta: InternalVaultMeta): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(META_LS_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors
  }
};

const openVaultDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    let settled = false;
    const done = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(db);
    };
    const timer = window.setTimeout(() => done(null), 2500);
    try {
      const req = window.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ACTIVE_VAULT)) {
          db.createObjectStore(STORE_ACTIVE_VAULT, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_SINGLE_BACKUP)) {
          db.createObjectStore(STORE_SINGLE_BACKUP, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => done(req.result);
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
};

export const readInternalVaultSnapshot = async (
  store: 'active' | 'backup' = 'active'
): Promise<InternalVaultSnapshot | null> => {
  const db = await openVaultDb();
  if (!db) return null;
  const storeName = store === 'backup' ? STORE_SINGLE_BACKUP : STORE_ACTIVE_VAULT;
  const key = store === 'backup' ? 'latest_full_backup' : 'master_repository';
  return new Promise(resolve => {
    try {
      const tx = db.transaction([storeName], 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as InternalVaultSnapshot) || null);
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

/**
 * Menyimpan seluruh data ke repositori penyimpanan internal (IndexedDB) & backup tunggal (hanya sekali per perubahan isi).
 * Jika checksum isi sama persis, penulisan duplikat tidak dilakukan ("hanya sekali saja").
 */
export const writeInternalVaultAndSingleBackupOnce = async (params: {
  checksum: string;
  totalRecords: number;
  moduleCount: number;
  isCleared: boolean;
  modules: Record<string, unknown>;
  forceSingleBackupOverwrite?: boolean;
}): Promise<{
  written: boolean;
  backupUpdated: boolean;
  meta: InternalVaultMeta;
}> => {
  const prevMeta = getInternalVaultMeta();
  const deviceId = getOrCreateDeviceId();
  const nowIso = new Date().toISOString();

  // Deduplication check: if content hash is identical and cleared state matches, do not duplicate writes
  if (
    prevMeta &&
    prevMeta.checksum === params.checksum &&
    prevMeta.isCleared === params.isCleared &&
    !params.forceSingleBackupOverwrite
  ) {
    return {
      written: false,
      backupUpdated: false,
      meta: prevMeta
    };
  }

  const nextMeta: InternalVaultMeta = {
    checksum: params.checksum,
    totalRecords: params.totalRecords,
    moduleCount: params.moduleCount,
    isCleared: params.isCleared,
    savedAt: nowIso,
    deviceId,
    backupCountOnce: 1, // Selalu menjaga tepat 1 backup penuh terpadu di repositori internal
    cloudSyncedAt: prevMeta?.cloudSyncedAt,
    cloudChecksum: prevMeta?.cloudChecksum
  };

  saveInternalVaultMeta(nextMeta);

  const db = await openVaultDb();
  let backupUpdated = false;

  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction([STORE_ACTIVE_VAULT, STORE_SINGLE_BACKUP], 'readwrite');
        const activeRec: InternalVaultSnapshot = {
          key: 'master_repository',
          checksum: params.checksum,
          totalRecords: params.totalRecords,
          moduleCount: params.moduleCount,
          isCleared: params.isCleared,
          savedAt: nowIso,
          deviceId,
          modules: params.modules
        };
        tx.objectStore(STORE_ACTIVE_VAULT).put(activeRec);

        // Single deduplicated backup record in internal repository
        if (!prevMeta || prevMeta.checksum !== params.checksum || prevMeta.isCleared !== params.isCleared) {
          const backupRec: InternalVaultSnapshot = {
            ...activeRec,
            key: 'latest_full_backup'
          };
          tx.objectStore(STORE_SINGLE_BACKUP).put(backupRec);
          backupUpdated = true;
        }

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
    written: true,
    backupUpdated,
    meta: nextMeta
  };
};

export const resetInternalVaultToZero = async (): Promise<InternalVaultMeta> => {
  const checksum = computeDeterministicHash({ cleared: true, totalRecords: 0 });
  const res = await writeInternalVaultAndSingleBackupOnce({
    checksum,
    totalRecords: 0,
    moduleCount: 0,
    isCleared: true,
    modules: {},
    forceSingleBackupOverwrite: true
  });
  return res.meta;
};
