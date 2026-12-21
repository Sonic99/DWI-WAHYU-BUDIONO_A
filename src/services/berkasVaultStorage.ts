const DB_NAME = 'sip_tu_berkas_vault_db_v1';
const DB_VERSION = 1;
const STORE_FILES = 'vault_files';

export interface BerkasVaultBinaryRecord {
  berkasId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  savedAt: string;
}

const openVaultDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise(resolve => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES, { keyPath: 'berkasId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

export const saveBerkasVaultFile = async (
  berkasId: string,
  file: File
): Promise<{ sizeBytes: number; mimeType: string; fileName: string; storedInIdb: boolean }> => {
  const buffer = await file.arrayBuffer();
  const mimeType = file.type || 'application/octet-stream';
  const fileName = file.name || `berkas_${berkasId}`;

  const db = await openVaultDb();
  let storedInIdb = false;

  if (db) {
    storedInIdb = await new Promise<boolean>(resolve => {
      try {
        const tx = db.transaction([STORE_FILES], 'readwrite');
        const record: BerkasVaultBinaryRecord = {
          berkasId,
          fileName,
          mimeType,
          sizeBytes: buffer.byteLength,
          buffer,
          savedAt: new Date().toISOString()
        };
        tx.objectStore(STORE_FILES).put(record);
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(false);
        };
      } catch {
        db.close();
        resolve(false);
      }
    });
  }

  return { sizeBytes: buffer.byteLength, mimeType, fileName, storedInIdb };
};

export const getBerkasVaultFile = async (
  berkasId: string
): Promise<BerkasVaultBinaryRecord | null> => {
  const db = await openVaultDb();
  if (!db) return null;

  return new Promise(resolve => {
    try {
      const tx = db.transaction([STORE_FILES], 'readonly');
      const req = tx.objectStore(STORE_FILES).get(berkasId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as BerkasVaultBinaryRecord) || null);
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

export const deleteBerkasVaultFile = async (berkasId: string): Promise<void> => {
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction([STORE_FILES], 'readwrite');
      tx.objectStore(STORE_FILES).delete(berkasId);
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

export const clearAllBerkasVaultFiles = async (): Promise<void> => {
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction([STORE_FILES], 'readwrite');
      tx.objectStore(STORE_FILES).clear();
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

export const getBerkasVaultStorageStats = async (): Promise<{
  fileCount: number;
  totalBytes: number;
}> => {
  const db = await openVaultDb();
  if (!db) return { fileCount: 0, totalBytes: 0 };

  return new Promise(resolve => {
    try {
      const tx = db.transaction([STORE_FILES], 'readonly');
      const store = tx.objectStore(STORE_FILES);
      const req = store.openCursor();
      let fileCount = 0;
      let totalBytes = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const val = cursor.value as BerkasVaultBinaryRecord;
          fileCount += 1;
          totalBytes += val?.sizeBytes || 0;
          cursor.continue();
        } else {
          db.close();
          resolve({ fileCount, totalBytes });
        }
      };
      req.onerror = () => {
        db.close();
        resolve({ fileCount: 0, totalBytes: 0 });
      };
    } catch {
      db.close();
      resolve({ fileCount: 0, totalBytes: 0 });
    }
  });
};

export const formatFileSizeBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};
