import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryConstraint,
  serverTimestamp,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  getCurrentWibDateAndTime,
  getStoredPresensiGtkQrLogs,
  getStoredPresensiSiswaQrLogs,
  PresensiGtkQrRecord,
  PresensiSiswaQrRecord,
  saveStoredPresensiGtkQrLogs,
  saveStoredPresensiSiswaQrLogs
} from '../utils/kartuPelajarBridge';
import {
  buildSafeDailyLogId,
  DEFAULT_PRESENSI_GEOFENCE_CONFIG,
  GeoFixResult,
  getShortDeviceLabel,
  loadStoredGeofenceConfig,
  MatchedDigitalCardPerson,
  PresensiGeofenceConfig,
  RealtimeActionType,
  RealtimePresensiLogEntry,
  saveStoredGeofenceConfig
} from '../utils/presensiGeolocation';

const STORAGE_REALTIME_LOGS_KEY = 'sip_tu_presensi_realtime_geo_v1';
const BROADCAST_CHANNEL_NAME = 'sman9_presensi_realtime_v1';

export function getStoredRealtimePresensiLogs(): RealtimePresensiLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_REALTIME_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredRealtimePresensiLogs(logs: RealtimePresensiLogEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_REALTIME_LOGS_KEY, JSON.stringify(logs.slice(0, 600)));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeRealtimeLogLists(
  primary: RealtimePresensiLogEntry[],
  incoming: RealtimePresensiLogEntry[]
): RealtimePresensiLogEntry[] {
  const map = new Map<string, RealtimePresensiLogEntry>();
  [...primary, ...incoming].forEach(item => {
    if (!item || !item.logId || item.isCleared) return;
    const prev = map.get(item.logId);
    if (!prev || (item.timestampMs || 0) >= (prev.timestampMs || 0)) {
      map.set(item.logId, {
        ...prev,
        ...item,
        jamMasukWib: item.jamMasukWib || prev?.jamMasukWib,
        statusMasuk: item.statusMasuk || prev?.statusMasuk,
        jamPulangWib: item.jamPulangWib || prev?.jamPulangWib,
        statusPulang: item.statusPulang || prev?.statusPulang
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
}

function mirrorToLegacyCardLogs(entry: RealtimePresensiLogEntry): void {
  if (entry.groupType === 'gtk') {
    const legacy = getStoredPresensiGtkQrLogs();
    const roleLabel: PresensiGtkQrRecord['roleLabel'] =
      entry.entityType === 'kepala_sekolah'
        ? 'Kepala Sekolah'
        : entry.entityType === 'tendik'
          ? 'Tendik'
          : 'Guru';
    const mapped: PresensiGtkQrRecord = {
      id: entry.logId,
      gtkId: entry.personId,
      nama: entry.nama,
      nip: entry.identitas || '-',
      roleLabel,
      kodePenyandingan: entry.kodePenyandingan,
      tanggal: entry.tanggal,
      jamMasukWib: entry.jamMasukWib,
      jamPulangWib: entry.jamPulangWib,
      statusMasuk: entry.statusMasuk,
      statusPulang: entry.statusPulang,
      metode: entry.metode.includes('QR') ? 'Scan QR Kartu' : 'Input Kode',
      updatedAt: entry.updatedAtIso
    };
    const idx = legacy.findIndex(
      l => l.gtkId === entry.personId && l.tanggal === entry.tanggal
    );
    const next =
      idx >= 0 ? legacy.map((l, i) => (i === idx ? { ...l, ...mapped } : l)) : [mapped, ...legacy];
    saveStoredPresensiGtkQrLogs(next);
    return;
  }

  const legacySw = getStoredPresensiSiswaQrLogs();
  if (!entry.jamMasukWib) return;
  const mappedSw: PresensiSiswaQrRecord = {
    id: entry.logId,
    siswaId: entry.personId,
    nama: entry.nama,
    nisn: entry.identitas || '-',
    nipd: '',
    kelas: entry.jabatanAtauKelas,
    kodePenyandingan: entry.kodePenyandingan,
    tanggal: entry.tanggal,
    jamMasukWib: entry.jamMasukWib,
    status: entry.statusMasuk || 'Hadir',
    metode: entry.metode.includes('QR') ? 'Scan QR Kartu' : 'Input Barcode',
    catatan: `${entry.geofenceLabel}${entry.distanceMeters != null ? ` (${entry.distanceMeters} m)` : ''}`,
    createdAt: entry.createdAtIso
  };
  const idxSw = legacySw.findIndex(
    l => l.siswaId === entry.personId && l.tanggal === entry.tanggal
  );
  const nextSw =
    idxSw >= 0
      ? legacySw.map((l, i) => (i === idxSw ? { ...l, ...mappedSw } : l))
      : [mappedSw, ...legacySw];
  saveStoredPresensiSiswaQrLogs(nextSw);
}

function postBroadcastEvent(type: 'record' | 'config' | 'reset', payload: unknown): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    ch.postMessage({ type, payload });
    ch.close();
  } catch {
    // ignore BroadcastChannel restrictions
  }
}

export async function pushRealtimeLogToFirestoreIfAuthed(
  entry: RealtimePresensiLogEntry
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = user.uid;
  const logPath = `repositories/${uid}/realtimePresensiLogs/${entry.logId}`;
  try {
    const parentRef = doc(db, 'repositories', uid);
    const logRef = doc(db, 'repositories', uid, 'realtimePresensiLogs', entry.logId);
    const [parentSnap, logSnap] = await Promise.all([getDoc(parentRef), getDoc(logRef)]);

    const batch = writeBatch(db);
    // Ensure parent repository doc exists in the same atomic batch so ownsParentRepoAfter passes,
    // without touching immutable createdAt on existing parent docs.
    if (!parentSnap.exists()) {
      batch.set(parentRef, {
        ownerId: uid,
        checksum: 'realtime_presensi_active',
        totalRecords: 1,
        moduleCount: 1,
        isCleared: false,
        deviceId: (getShortDeviceLabel() || 'Web Browser').slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else {
      batch.update(parentRef, {
        updatedAt: serverTimestamp()
      });
    }

    const mutableFields: Record<string, unknown> = {
      nama: (entry.nama || 'Pegawai/Siswa').slice(0, 160),
      identitas: (entry.identitas || '-').slice(0, 80),
      jabatanAtauKelas: (entry.jabatanAtauKelas || '-').slice(0, 120),
      kodePenyandingan: (entry.kodePenyandingan || entry.personId || 'KODE').slice(0, 48),
      lastActionType: entry.lastActionType === 'pulang' ? 'pulang' : 'datang',
      metode: (entry.metode || 'QR Kartu + GPS').slice(0, 64),
      inGeofence: Boolean(entry.inGeofence),
      geofenceLabel: (entry.geofenceLabel || 'SMAN 9 Surabaya').slice(0, 120),
      deviceLabel: (entry.deviceLabel || 'Web').slice(0, 120),
      timestampMs: Math.max(0, Math.floor(entry.timestampMs || Date.now())),
      isCleared: false,
      updatedAt: serverTimestamp()
    };
    if (entry.jamMasukWib) mutableFields.jamMasukWib = entry.jamMasukWib.slice(0, 16);
    if (entry.jamPulangWib) mutableFields.jamPulangWib = entry.jamPulangWib.slice(0, 16);
    if (entry.statusMasuk) mutableFields.statusMasuk = entry.statusMasuk.slice(0, 32);
    if (entry.statusPulang) mutableFields.statusPulang = entry.statusPulang.slice(0, 32);
    if (typeof entry.latitude === 'number' && Number.isFinite(entry.latitude)) {
      mutableFields.latitude = Math.max(-90, Math.min(90, entry.latitude));
    }
    if (typeof entry.longitude === 'number' && Number.isFinite(entry.longitude)) {
      mutableFields.longitude = Math.max(-180, Math.min(180, entry.longitude));
    }
    if (typeof entry.accuracyMeters === 'number' && Number.isFinite(entry.accuracyMeters)) {
      mutableFields.accuracyMeters = Math.max(0, Math.min(100000, entry.accuracyMeters));
    }
    if (typeof entry.distanceMeters === 'number' && Number.isFinite(entry.distanceMeters)) {
      mutableFields.distanceMeters = Math.max(0, Math.min(20000000, entry.distanceMeters));
    }

    if (!logSnap.exists()) {
      batch.set(logRef, {
        ownerId: uid,
        logId: entry.logId,
        entityType: entry.entityType,
        groupType: entry.groupType,
        personId: (entry.personId || 'person').slice(0, 128),
        tanggal: entry.tanggal,
        ...mutableFields,
        createdAt: serverTimestamp()
      });
    } else {
      batch.update(logRef, mutableFields);
    }

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, logPath);
  }
}

export interface RecordRealtimeAttendanceResult {
  ok: boolean;
  entry?: RealtimePresensiLogEntry;
  effectiveAction: RealtimeActionType;
  message: string;
  alreadyRecordedToday?: boolean;
}

export async function recordRealtimeAttendance(opts: {
  person: MatchedDigitalCardPerson;
  mode: 'auto' | RealtimeActionType;
  metode: string;
  geoFix: GeoFixResult;
  config: PresensiGeofenceConfig;
  existingLogs: RealtimePresensiLogEntry[];
}): Promise<RecordRealtimeAttendanceResult> {
  const { person, mode, metode, geoFix, config, existingLogs } = opts;
  const clock = getCurrentWibDateAndTime();
  const logId = buildSafeDailyLogId(person.groupType, person.personId, clock.tanggal);
  const existing = existingLogs.find(l => l.logId === logId) || null;

  const effectiveAction: RealtimeActionType =
    mode === 'auto'
      ? existing?.jamMasukWib && !existing?.jamPulangWib
        ? 'pulang'
        : 'datang'
      : mode;

  // Enforce geofence radius when strict mode is ON
  if (config.enforceGeofence) {
    if (!geoFix.ok || geoFix.distanceMeters == null) {
      return {
        ok: false,
        effectiveAction,
        message:
          geoFix.errorMessage ||
          'Lokasi GPS belum terbaca. Aktifkan GPS untuk melakukan presensi di titik SMAN 9 Surabaya.'
      };
    }
    if (!geoFix.inGeofence) {
      return {
        ok: false,
        effectiveAction,
        message: `Anda berada ${geoFix.distanceMeters} m dari titik pusat SMA Negeri 9 Surabaya (batas radius ${config.radiusMeters} m). Dekati area sekolah atau hubungi TU untuk mode toleransi lokasi.`
      };
    }
  }

  if (effectiveAction === 'datang' && existing?.jamMasukWib) {
    return {
      ok: true,
      alreadyRecordedToday: true,
      entry: existing,
      effectiveAction,
      message: `${person.nama} (${person.roleLabel}) sudah tercatat DATANG hari ini pukul ${existing.jamMasukWib} WIB (${existing.statusMasuk || 'Hadir'}).`
    };
  }

  const batasMasuk = (config.jamMasukBatas || '07:00').trim();
  const batasPulang = (config.jamPulangBatas || '15:30').trim();
  const nowIso = new Date().toISOString();
  const geofenceLabel = geoFix.ok
    ? geoFix.inGeofence
      ? `Dalam Zona SMAN 9 (${geoFix.distanceMeters} m)`
      : `Luar Zona SMAN 9 (${geoFix.distanceMeters} m)`
    : 'Mode Toleransi Tanpa GPS';

  const statusMasuk: 'Hadir' | 'Terlambat' | undefined =
    effectiveAction === 'datang'
      ? clock.hhmm > batasMasuk
        ? 'Terlambat'
        : 'Hadir'
      : existing?.statusMasuk;

  const statusPulang: 'Tepat Waktu' | 'Pulang Awal' | undefined =
    effectiveAction === 'pulang'
      ? clock.hhmm < batasPulang
        ? 'Pulang Awal'
        : 'Tepat Waktu'
      : existing?.statusPulang;

  const entry: RealtimePresensiLogEntry = {
    id: logId,
    logId,
    entityType: person.entityType,
    groupType: person.groupType,
    personId: person.personId,
    nama: person.nama,
    identitas: person.identitas,
    jabatanAtauKelas: person.jabatanAtauKelas,
    kodePenyandingan: person.kodePenyandingan,
    tanggal: clock.tanggal,
    jamMasukWib: effectiveAction === 'datang' ? clock.jamWib : existing?.jamMasukWib,
    jamPulangWib: effectiveAction === 'pulang' ? clock.jamWib : existing?.jamPulangWib,
    statusMasuk,
    statusPulang,
    lastActionType: effectiveAction,
    metode,
    latitude: geoFix.latitude,
    longitude: geoFix.longitude,
    accuracyMeters: geoFix.accuracyMeters,
    distanceMeters: geoFix.distanceMeters,
    inGeofence: geoFix.ok ? geoFix.inGeofence : false,
    geofenceLabel,
    deviceLabel: getShortDeviceLabel(),
    timestampMs: Date.now(),
    createdAtIso: existing?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
    isCleared: false
  };

  // 1. Local + legacy card sync
  const nextLocal = mergeRealtimeLogLists(existingLogs, [entry]);
  saveStoredRealtimePresensiLogs(nextLocal);
  mirrorToLegacyCardLogs(entry);
  postBroadcastEvent('record', entry);

  // 2. Server SSE real-time broadcast (allows unauthenticated QR scans to appear live on desktop)
  try {
    await fetch('/api/presensi/realtime/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry)
    });
  } catch {
    // non-fatal when offline; local + broadcast still succeeded
  }

  // 3. Firestore cloud sync if signed in & email verified
  if (auth.currentUser?.emailVerified) {
    try {
      await pushRealtimeLogToFirestoreIfAuthed(entry);
    } catch {
      // structured error already logged by handleFirestoreError
    }
  }

  const jarakInfo = geoFix.distanceMeters != null ? ` · Jarak ${geoFix.distanceMeters} m dari SMAN 9` : '';
  const verb = effectiveAction === 'datang' ? `DATANG (${statusMasuk})` : `PULANG (${statusPulang})`;
  return {
    ok: true,
    entry,
    effectiveAction,
    message: `Presensi ${verb} tercatat: ${person.nama} (${person.roleLabel}) pukul ${clock.jamWib} WIB${jarakInfo}.`
  };
}

export async function pushGeofenceConfigToServer(cfg: PresensiGeofenceConfig): Promise<void> {
  saveStoredGeofenceConfig(cfg);
  postBroadcastEvent('config', cfg);
  try {
    await fetch('/api/presensi/realtime/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cfg)
    });
  } catch {
    // ignore offline error
  }
}

export async function clearRealtimeLogsByDate(tanggal?: string): Promise<void> {
  const local = getStoredRealtimePresensiLogs();
  const remaining = tanggal ? local.filter(l => l.tanggal !== tanggal) : [];
  saveStoredRealtimePresensiLogs(remaining);
  postBroadcastEvent('reset', { tanggal });
  try {
    const q = tanggal ? `?tanggal=${encodeURIComponent(tanggal)}` : '';
    await fetch(`/api/presensi/realtime/logs${q}`, { method: 'DELETE' });
  } catch {
    // ignore offline error
  }
  const user = auth.currentUser;
  if (user?.emailVerified) {
    const uid = user.uid;
    try {
      const parentRef = doc(db, 'repositories', uid);
      const constraints: QueryConstraint[] = [
        where('ownerId', '==', uid),
        where('isCleared', '==', false)
      ];
      if (tanggal) {
        constraints.push(where('tanggal', '==', tanggal));
      }
      constraints.push(orderBy('timestampMs', 'desc'), orderBy(documentId()), limit(150));

      const [parentSnap, targetSnap] = await Promise.all([
        getDoc(parentRef),
        getDocs(query(collection(db, 'repositories', uid, 'realtimePresensiLogs'), ...constraints))
      ]);
      if (parentSnap.exists() && !targetSnap.empty) {
        const batch = writeBatch(db);
        batch.update(parentRef, { updatedAt: serverTimestamp() });
        targetSnap.forEach(docSnap => {
          batch.update(docSnap.ref, { isCleared: true, updatedAt: serverTimestamp() });
        });
        await batch.commit();
      }
    } catch {
      // non-fatal if offline or partial
    }
  }
}

export interface RealtimeSubscriptionHandlers {
  onLogs: (logs: RealtimePresensiLogEntry[]) => void;
  onConfig: (cfg: PresensiGeofenceConfig) => void;
  onConnectionChange?: (state: { sseConnected: boolean; firestoreConnected: boolean }) => void;
}

export function subscribeRealtimePresensiHub(
  handlers: RealtimeSubscriptionHandlers,
  currentUid: string | null,
  options?: { tanggal?: string; maxDocs?: number }
): () => void {
  let active = true;
  let sseConnected = false;
  let firestoreConnected = false;
  let mergedLogs = getStoredRealtimePresensiLogs();

  const emitConnection = () => {
    handlers.onConnectionChange?.({ sseConnected, firestoreConnected });
  };

  // Emit initial cached state
  handlers.onLogs(mergedLogs);
  handlers.onConfig(loadStoredGeofenceConfig());

  // 1. BroadcastChannel for instant multi-tab sync
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = ev => {
        if (!active || !ev?.data) return;
        if (ev.data.type === 'record' && ev.data.payload) {
          mergedLogs = mergeRealtimeLogLists(mergedLogs, [ev.data.payload]);
          saveStoredRealtimePresensiLogs(mergedLogs);
          handlers.onLogs(mergedLogs);
        } else if (ev.data.type === 'config' && ev.data.payload) {
          saveStoredGeofenceConfig(ev.data.payload);
          handlers.onConfig(ev.data.payload);
        } else if (ev.data.type === 'reset') {
          const tgl = ev.data.payload?.tanggal;
          mergedLogs = tgl ? mergedLogs.filter(l => l.tanggal !== tgl) : [];
          saveStoredRealtimePresensiLogs(mergedLogs);
          handlers.onLogs(mergedLogs);
        }
      };
    } catch {
      bc = null;
    }
  }

  // 2. Server-Sent Events (SSE) for real-time cross-device sync
  let es: EventSource | null = null;
  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource('/api/presensi/realtime/stream');
      es.addEventListener('open', () => {
        if (!active) return;
        sseConnected = true;
        emitConnection();
      });
      es.addEventListener('init', (ev: MessageEvent) => {
        if (!active) return;
        sseConnected = true;
        emitConnection();
        try {
          const data = JSON.parse(ev.data);
          if (data?.config) {
            const nextCfg = { ...DEFAULT_PRESENSI_GEOFENCE_CONFIG, ...data.config };
            saveStoredGeofenceConfig(nextCfg);
            handlers.onConfig(nextCfg);
          }
          if (Array.isArray(data?.logs)) {
            mergedLogs = mergeRealtimeLogLists(mergedLogs, data.logs);
            saveStoredRealtimePresensiLogs(mergedLogs);
            handlers.onLogs(mergedLogs);
          }
        } catch {
          // ignore parse error
        }
      });
      es.addEventListener('record', (ev: MessageEvent) => {
        if (!active) return;
        try {
          const data = JSON.parse(ev.data);
          if (data?.entry) {
            mergedLogs = mergeRealtimeLogLists(mergedLogs, [data.entry]);
            saveStoredRealtimePresensiLogs(mergedLogs);
            mirrorToLegacyCardLogs(data.entry);
            handlers.onLogs(mergedLogs);
          }
        } catch {
          // ignore parse error
        }
      });
      es.addEventListener('config', (ev: MessageEvent) => {
        if (!active) return;
        try {
          const data = JSON.parse(ev.data);
          if (data?.config) {
            const nextCfg = { ...DEFAULT_PRESENSI_GEOFENCE_CONFIG, ...data.config };
            saveStoredGeofenceConfig(nextCfg);
            handlers.onConfig(nextCfg);
          }
        } catch {
          // ignore
        }
      });
      es.addEventListener('reset', (ev: MessageEvent) => {
        if (!active) return;
        try {
          const data = JSON.parse(ev.data);
          const tgl = data?.tanggal || '';
          mergedLogs = tgl ? mergedLogs.filter(l => l.tanggal !== tgl) : [];
          saveStoredRealtimePresensiLogs(mergedLogs);
          handlers.onLogs(mergedLogs);
        } catch {
          // ignore
        }
      });
      es.onerror = () => {
        if (!active) return;
        sseConnected = false;
        emitConnection();
      };
    } catch {
      es = null;
    }
  }

  // 3. Firestore live listener (bounded & date-filterable; only when authenticated & email verified)
  let unsubFirestore: (() => void) | null = null;
  if (currentUid && auth.currentUser?.emailVerified) {
    const colPath = `repositories/${currentUid}/realtimePresensiLogs`;
    const maxDocs = Math.min(100, Math.max(10, options?.maxDocs ?? 50));
    const liveConstraints: QueryConstraint[] = [
      where('ownerId', '==', currentUid),
      where('isCleared', '==', false)
    ];
    if (options?.tanggal) {
      liveConstraints.push(where('tanggal', '==', options.tanggal));
    }
    liveConstraints.push(
      orderBy('timestampMs', 'desc'),
      orderBy(documentId()),
      limit(maxDocs)
    );
    const liveQuery = query(
      collection(db, 'repositories', currentUid, 'realtimePresensiLogs'),
      ...liveConstraints
    );
    unsubFirestore = onSnapshot(
      liveQuery,
      snapshot => {
        if (!active) return;
        firestoreConnected = true;
        emitConnection();
        const cloudItems: RealtimePresensiLogEntry[] = [];
        const toIso = (val: unknown, fallbackMs: number): string => {
          if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
            return (val as { toDate: () => Date }).toDate().toISOString();
          }
          return new Date(fallbackMs).toISOString();
        };
        snapshot.forEach(docSnap => {
          const d = docSnap.data();
          const tsMs = Number(d.timestampMs) || Date.now();
          cloudItems.push({
            id: docSnap.id,
            logId: String(d.logId || docSnap.id),
            entityType: d.entityType || 'guru',
            groupType: d.groupType || 'gtk',
            personId: String(d.personId || ''),
            nama: String(d.nama || ''),
            identitas: String(d.identitas || '-'),
            jabatanAtauKelas: String(d.jabatanAtauKelas || '-'),
            kodePenyandingan: String(d.kodePenyandingan || ''),
            tanggal: String(d.tanggal || ''),
            jamMasukWib: d.jamMasukWib ? String(d.jamMasukWib) : undefined,
            jamPulangWib: d.jamPulangWib ? String(d.jamPulangWib) : undefined,
            statusMasuk: d.statusMasuk || undefined,
            statusPulang: d.statusPulang || undefined,
            lastActionType: d.lastActionType === 'pulang' ? 'pulang' : 'datang',
            metode: String(d.metode || 'QR Kartu + GPS'),
            latitude: typeof d.latitude === 'number' ? d.latitude : null,
            longitude: typeof d.longitude === 'number' ? d.longitude : null,
            accuracyMeters: typeof d.accuracyMeters === 'number' ? d.accuracyMeters : null,
            distanceMeters: typeof d.distanceMeters === 'number' ? d.distanceMeters : null,
            inGeofence: Boolean(d.inGeofence),
            geofenceLabel: String(d.geofenceLabel || 'SMAN 9 Surabaya'),
            deviceLabel: String(d.deviceLabel || 'Cloud Sync'),
            timestampMs: tsMs,
            createdAtIso: toIso(d.createdAt, tsMs),
            updatedAtIso: toIso(d.updatedAt, tsMs),
            isCleared: Boolean(d.isCleared)
          });
        });
        if (cloudItems.length > 0) {
          mergedLogs = mergeRealtimeLogLists(mergedLogs, cloudItems);
          saveStoredRealtimePresensiLogs(mergedLogs);
          handlers.onLogs(mergedLogs);
        }
      },
      err => {
        firestoreConnected = false;
        emitConnection();
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    );
  }

  return () => {
    active = false;
    bc?.close();
    es?.close();
    unsubFirestore?.();
  };
}
