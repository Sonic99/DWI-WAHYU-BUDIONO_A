/**
 * Conflict-Free 3-Way Semantic Merge Engine for SIP-TU SMA Negeri 9 Surabaya
 * Enables up to 10+ concurrent operators to create, edit, and delete records
 * in parallel without overwriting each other's changes.
 */

export interface MergeResult<T> {
  merged: T;
  conflictCount: number;
  changedFromRemote: boolean;
  changedFromLocal: boolean;
  addedFromRemote: number;
  addedFromLocal: number;
}

const IDENTITY_KEYS = [
  'id',
  'uid',
  'logId',
  'archiveId',
  'kode',
  'moduleKey',
  'nip',
  'nisn',
  'nis'
] as const;

const isPlainObject = (val: unknown): val is Record<string, unknown> =>
  val !== null && typeof val === 'object' && !Array.isArray(val);

export function stableSerialize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(v => stableSerialize(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .filter(k => obj[k] !== undefined)
    .map(k => `${JSON.stringify(k)}:${stableSerialize(obj[k])}`)
    .join(',')}}`;
}

export function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  return stableSerialize(a) === stableSerialize(b);
}

export function deepClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => deepClone(v)) as unknown as T;
  const out: Record<string, unknown> = {};
  Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined) out[k] = deepClone(v);
  });
  return out as T;
}

function getItemIdentity(item: unknown): string | null {
  if (!isPlainObject(item)) return null;
  for (const key of IDENTITY_KEYS) {
    const v = item[key];
    if (typeof v === 'string' && v.trim()) return `${key}:${v.trim()}`;
    if (typeof v === 'number' && Number.isFinite(v)) return `${key}:${v}`;
  }
  return null;
}

function canMergeArrayByIdentity(arr: unknown[]): boolean {
  if (arr.length === 0) return true;
  let identifiedCount = 0;
  const seen = new Set<string>();
  for (const item of arr) {
    const id = getItemIdentity(item);
    if (id && !seen.has(id)) {
      seen.add(id);
      identifiedCount += 1;
    }
  }
  return identifiedCount === arr.length;
}

function mergeTimestampBias(localVal: Record<string, unknown>, remoteVal: Record<string, unknown>): 'local' | 'remote' {
  const localTs = Date.parse(String(localVal.updatedAt || localVal.timestamp || '')) || 0;
  const remoteTs = Date.parse(String(remoteVal.updatedAt || remoteVal.timestamp || '')) || 0;
  if (remoteTs > localTs) return 'remote';
  return 'local';
}

function mergeKeyedArrays3Way(
  baseArr: unknown[],
  localArr: unknown[],
  remoteArr: unknown[],
  stats: { conflicts: number; addedRemote: number; addedLocal: number },
  deletedIds?: Set<string>
): unknown[] {
  const toMap = (arr: unknown[]) => {
    const map = new Map<string, unknown>();
    const order: string[] = [];
    for (const item of arr) {
      const id = getItemIdentity(item);
      if (id) {
        if (!map.has(id)) order.push(id);
        map.set(id, item);
      }
    }
    return { map, order };
  };

  const base = toMap(baseArr);
  const local = toMap(localArr);
  const remote = toMap(remoteArr);

  // Build unified order: local order first (preserves user's sorting/new items on top),
  // then remote items that weren't in local.
  const allIds: string[] = [];
  const added = new Set<string>();
  for (const id of local.order) {
    if (!added.has(id)) {
      added.add(id);
      allIds.push(id);
    }
  }
  for (const id of remote.order) {
    if (!added.has(id)) {
      added.add(id);
      allIds.push(id);
    }
  }

  const merged: unknown[] = [];

  for (const id of allIds) {
    const rawId = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
    if (deletedIds && (deletedIds.has(id) || deletedIds.has(rawId))) {
      // Explicitly deleted by user -> NEVER resurrect from stale remote/cloud snapshot
      continue;
    }
    const inBase = base.map.has(id);
    const inLocal = local.map.has(id);
    const inRemote = remote.map.has(id);

    const bVal = base.map.get(id);
    const lVal = local.map.get(id);
    const rVal = remote.map.get(id);

    if (inLocal && !inRemote) {
      if (!inBase) {
        // Added locally by this operator -> KEEP!
        stats.addedLocal += 1;
        merged.push(deepClone(lVal));
      } else if (!valuesEqual(bVal, lVal)) {
        // Remote deleted, local edited -> keep local edit to prevent data loss
        stats.conflicts += 1;
        merged.push(deepClone(lVal));
      }
      // else: remote deleted & local unchanged -> respect remote delete
      continue;
    }

    if (!inLocal && inRemote) {
      if (!inBase) {
        // Added remotely by another operator -> KEEP!
        stats.addedRemote += 1;
        merged.push(deepClone(rVal));
      } else if (!valuesEqual(bVal, rVal)) {
        // Local deleted, remote edited -> keep remote edit to prevent data loss
        stats.conflicts += 1;
        merged.push(deepClone(rVal));
      }
      // else: local deleted & remote unchanged -> respect local delete
      continue;
    }

    // Present in BOTH local & remote
    if (valuesEqual(lVal, rVal)) {
      merged.push(deepClone(lVal));
      continue;
    }

    const localChanged = !inBase || !valuesEqual(bVal, lVal);
    const remoteChanged = !inBase || !valuesEqual(bVal, rVal);

    if (localChanged && !remoteChanged) {
      merged.push(deepClone(lVal));
    } else if (!localChanged && remoteChanged) {
      merged.push(deepClone(rVal));
    } else {
      // BOTH changed same record -> deep field-level 3-way merge!
      const childBias =
        isPlainObject(lVal) && isPlainObject(rVal) ? mergeTimestampBias(lVal, rVal) : 'local';
      merged.push(mergeValuesInternal(bVal, lVal, rVal, stats, childBias));
    }
  }

  return merged;
}

function mergePrimitiveArrays3Way(
  baseArr: unknown[],
  localArr: unknown[],
  remoteArr: unknown[],
  stats: { conflicts: number; addedRemote: number; addedLocal: number }
): unknown[] {
  const serialize = (v: unknown) => stableSerialize(v);
  const baseSet = new Set(baseArr.map(serialize));
  const localSet = new Set(localArr.map(serialize));
  const remoteSet = new Set(remoteArr.map(serialize));

  const out: unknown[] = [];
  const emitted = new Set<string>();

  const pushUnique = (item: unknown) => {
    const key = serialize(item);
    if (emitted.has(key)) return;
    emitted.add(key);
    out.push(deepClone(item));
  };

  for (const item of localArr) {
    const key = serialize(item);
    if (!baseSet.has(key) && !remoteSet.has(key)) {
      stats.addedLocal += 1;
      pushUnique(item);
    } else if (remoteSet.has(key)) {
      pushUnique(item);
    }
  }

  for (const item of remoteArr) {
    const key = serialize(item);
    if (!baseSet.has(key) && !localSet.has(key)) {
      stats.addedRemote += 1;
      pushUnique(item);
    }
  }

  return out;
}

function mergeValuesInternal(
  base: unknown,
  local: unknown,
  remote: unknown,
  stats: { conflicts: number; addedRemote: number; addedLocal: number },
  bias: 'local' | 'remote' = 'local',
  deletedIds?: Set<string>
): unknown {
  if (valuesEqual(local, remote)) {
    if (deletedIds && deletedIds.size > 0 && Array.isArray(local)) {
      return local
        .filter(item => {
          const id = getItemIdentity(item);
          if (!id) return true;
          const rawId = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
          return !deletedIds.has(id) && !deletedIds.has(rawId);
        })
        .map(v => deepClone(v));
    }
    return deepClone(local);
  }

  const localChanged = !valuesEqual(base, local);
  const remoteChanged = !valuesEqual(base, remote);

  if (localChanged && !remoteChanged) return deepClone(local);
  if (!localChanged && remoteChanged) {
    if (deletedIds && deletedIds.size > 0 && Array.isArray(remote)) {
      return remote
        .filter(item => {
          const id = getItemIdentity(item);
          if (!id) return true;
          const rawId = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
          return !deletedIds.has(id) && !deletedIds.has(rawId);
        })
        .map(v => deepClone(v));
    }
    return deepClone(remote);
  }

  // Both changed simultaneously
  if (Array.isArray(local) && Array.isArray(remote)) {
    const baseArr = Array.isArray(base) ? base : [];
    const allKeyed =
      canMergeArrayByIdentity(baseArr) &&
      canMergeArrayByIdentity(local) &&
      canMergeArrayByIdentity(remote);

    if (allKeyed && (baseArr.length > 0 || local.length > 0 || remote.length > 0)) {
      const sample = local[0] ?? remote[0] ?? baseArr[0];
      if (isPlainObject(sample)) {
        return mergeKeyedArrays3Way(baseArr, local, remote, stats, deletedIds);
      }
      return mergePrimitiveArrays3Way(baseArr, local, remote, stats);
    }

    stats.conflicts += 1;
    return deepClone(bias === 'remote' ? remote : local);
  }

  if (isPlainObject(local) && isPlainObject(remote)) {
    const baseObj = isPlainObject(base) ? base : {};
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(baseObj), ...Object.keys(local), ...Object.keys(remote)]);
    const objBias = mergeTimestampBias(local, remote);

    keys.forEach(k => {
      const inB = Object.prototype.hasOwnProperty.call(baseObj, k);
      const inL = Object.prototype.hasOwnProperty.call(local, k);
      const inR = Object.prototype.hasOwnProperty.call(remote, k);

      if (inL && !inR) {
        if (!inB) {
          stats.addedLocal += 1;
          out[k] = deepClone(local[k]);
        } else if (!valuesEqual(baseObj[k], local[k])) {
          stats.conflicts += 1;
          out[k] = deepClone(local[k]);
        }
        return;
      }

      if (!inL && inR) {
        if (!inB) {
          stats.addedRemote += 1;
          out[k] = deepClone(remote[k]);
        } else if (!valuesEqual(baseObj[k], remote[k])) {
          stats.conflicts += 1;
          out[k] = deepClone(remote[k]);
        }
        return;
      }

      if (inL && inR) {
        out[k] = mergeValuesInternal(baseObj[k], local[k], remote[k], stats, objBias, deletedIds);
      }
    });

    return out;
  }

  // Scalar conflict on exact same field of exact same record
  stats.conflicts += 1;
  return deepClone(bias === 'remote' ? remote : local);
}

/**
 * Performs a safe, deterministic 3-way semantic merge for a module payload.
 * Preserves local-only session fields (like `users.currentUser`) untouched.
 */
export function mergeModulePayload3Way(
  moduleKey: string,
  basePayload: Record<string, unknown> | undefined,
  localPayload: Record<string, unknown>,
  remotePayload: Record<string, unknown>,
  deletedIds?: Set<string>
): MergeResult<Record<string, unknown>> {
  const stats = { conflicts: 0, addedRemote: 0, addedLocal: 0 };

  const safeBase = isPlainObject(basePayload) ? basePayload : {};
  const mergedRaw = mergeValuesInternal(safeBase, localPayload, remotePayload, stats, 'local', deletedIds);
  const merged = isPlainObject(mergedRaw) ? mergedRaw : deepClone(localPayload);

  // Never let another operator's active session switch override THIS device's currentUser
  if (moduleKey === 'users' && localPayload.currentUser !== undefined) {
    merged.currentUser = deepClone(localPayload.currentUser);
  }

  // Audit logs: keep newest first, bounded, union merged without deletion resurrection loss
  if (moduleKey === 'audit_logs' && Array.isArray(merged.items)) {
    merged.items = (merged.items as Record<string, unknown>[])
      .slice()
      .sort((a, b) => {
        const ta = Date.parse(String(a?.timestamp || '')) || 0;
        const tb = Date.parse(String(b?.timestamp || '')) || 0;
        return tb - ta;
      })
      .slice(0, 250);
  }

  if (moduleKey === 'backup_history' && Array.isArray(merged.items)) {
    merged.items = (merged.items as Record<string, unknown>[]).slice(0, 100);
  }

  return {
    merged,
    conflictCount: stats.conflicts,
    changedFromRemote: !valuesEqual(merged, remotePayload),
    changedFromLocal: !valuesEqual(merged, localPayload),
    addedFromRemote: stats.addedRemote,
    addedFromLocal: stats.addedLocal
  };
}

/**
 * Counts operational records inside a module payload accurately after a 3-way merge.
 */
export function countModulePayloadRecords(
  moduleKey: string,
  payload: Record<string, unknown>
): number {
  if (moduleKey === 'presensi_map' && isPlainObject(payload.map)) {
    return Object.values(payload.map).reduce<number>((sum, empRecs) => {
      if (!isPlainObject(empRecs)) return sum;
      return sum + Object.keys(empRecs).length;
    }, 0);
  }
  if (moduleKey === 'presensi_core') {
    const emp = Array.isArray(payload.employees) ? payload.employees.length : 0;
    const bukti = Array.isArray(payload.bukti) ? payload.bukti.length : 0;
    return emp + bukti;
  }
  if (moduleKey === 'cuti_sk_records') {
    const c = Array.isArray(payload.cutiList) ? payload.cutiList.length : 0;
    const s = Array.isArray(payload.skList) ? payload.skList.length : 0;
    return c + s;
  }
  if (moduleKey === 'daftar_hadir_berita') {
    const marks = isPlainObject(payload.marks) && isPlainObject(payload.marks.siswaStatus)
      ? Object.keys(payload.marks.siswaStatus).length
      : 0;
    const ba = Array.isArray(payload.beritaAcara) ? payload.beritaAcara.length : 0;
    return marks + ba;
  }
  if (moduleKey === 'direktori_kepegawaian' && isPlainObject(payload.bundle)) {
    const b = Array.isArray(payload.bundle.berkasList) ? payload.bundle.berkasList.length : 0;
    const g = Array.isArray(payload.bundle.gajiList) ? payload.bundle.gajiList.length : 0;
    return b + g;
  }
  if (moduleKey === 'pensiun_skpp_bundle' && isPlainObject(payload.bundle)) {
    const u = Array.isArray(payload.bundle.usulanList) ? payload.bundle.usulanList.length : 0;
    const s = Array.isArray(payload.bundle.skppList) ? payload.bundle.skppList.length : 0;
    return u + s;
  }
  if (moduleKey === 'siswa_mutasi_kohort' && isPlainObject(payload.bundle)) {
    const r = Array.isArray(payload.bundle.records) ? payload.bundle.records.length : 0;
    const k = Array.isArray(payload.bundle.kohortBaselines) ? payload.bundle.kohortBaselines.length : 0;
    return r + k;
  }
  if (moduleKey === 'kalender_terpadu' && isPlainObject(payload.bundle)) {
    return Array.isArray(payload.bundle.items) ? payload.bundle.items.length : 0;
  }
  if (Array.isArray(payload.items)) return payload.items.length;
  if (Array.isArray(payload.users)) return payload.users.length;
  return 1;
}
