import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  appendAuditLog,
  applyAllRepositoryModulesBundle,
  exportAllRepositoryModulesBundle,
  getStoredSchoolProfile
} from './storageService';
import { computeDeterministicHash } from './internalVaultStorage';
import { repositorySyncEngine } from './repositorySyncService';

const PAIR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIR_CODE_LENGTH = 8;
const PAIR_EXPIRY_MS = 30 * 60 * 1000; // 30 menit
const CHUNK_CHAR_LIMIT = 500_000; // aman di bawah batas rule 650.000 & dokumen 1MB Firestore
const MAX_CHUNKS = 40;
const MAX_PAYLOAD_BYTES = 24_000_000;

export interface ActivePairingSessionInfo {
  code: string; // e.g. 'S9K4-7M2P'
  pairId: string; // 32-hex SHA-256 prefix
  deviceType: 'pc' | 'mobile';
  deviceLabel: string;
  schoolName: string;
  totalRecords: number;
  moduleCount: number;
  chunkCount: number;
  payloadBytes: number;
  expiresAtMs: number;
  createdAtMs: number;
  pairingUrl: string;
}

export interface PairingPreviewInfo {
  pairId: string;
  code: string;
  status: 'ready' | 'claimed' | 'revoked';
  deviceType: 'pc' | 'mobile';
  deviceLabel: string;
  schoolName: string;
  totalRecords: number;
  moduleCount: number;
  chunkCount: number;
  payloadBytes: number;
  expiresAtMs: number;
  saltB64: string;
  ivB64: string;
  checksum: string;
  isExpired: boolean;
}

export interface PairingTransferResult {
  totalRecords: number;
  moduleCount: number;
  schoolName: string;
  deviceLabel: string;
  bytesTransferred: number;
}

interface PairingEnvelope {
  v: 1;
  gz: boolean;
  schoolName: string;
  deviceLabel: string;
  exportedAt: string;
  modules: Record<string, Record<string, unknown>>;
}

export const normalizePairingCode = (raw: string): string =>
  (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, PAIR_CODE_LENGTH);

export const formatPairingCodeDisplay = (raw: string): string => {
  const clean = normalizePairingCode(raw);
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
};

export const generatePairingCode = (): string => {
  const randomBytes = new Uint8Array(PAIR_CODE_LENGTH);
  crypto.getRandomValues(randomBytes);
  let out = '';
  for (let i = 0; i < PAIR_CODE_LENGTH; i++) {
    out += PAIR_ALPHABET[randomBytes[i] % PAIR_ALPHABET.length];
  }
  return formatPairingCodeDisplay(out);
};

export const detectCurrentDevice = (): { deviceType: 'pc' | 'mobile'; deviceLabel: string } => {
  if (typeof navigator === 'undefined') {
    return { deviceType: 'pc', deviceLabel: 'Laptop / Komputer' };
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
  if (isMobile) {
    if (/iPad|Tablet/i.test(ua)) return { deviceType: 'mobile', deviceLabel: 'Tablet' };
    if (/iPhone/i.test(ua)) return { deviceType: 'mobile', deviceLabel: 'Handphone (iPhone)' };
    if (/Android/i.test(ua)) return { deviceType: 'mobile', deviceLabel: 'Handphone (Android)' };
    return { deviceType: 'mobile', deviceLabel: 'Handphone' };
  }
  if (/Macintosh|Mac OS/i.test(ua)) return { deviceType: 'pc', deviceLabel: 'Laptop / Mac' };
  if (/Windows/i.test(ua)) return { deviceType: 'pc', deviceLabel: 'Laptop / Komputer Windows' };
  return { deviceType: 'pc', deviceLabel: 'Laptop / Komputer' };
};

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
};

const base64ToBytes = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
};

const toArrayBuffer = (view: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
};

const sha256Hex = async (text: string): Promise<string> => {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(data));
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
};

export const computePairId = async (code: string): Promise<string> => {
  const clean = normalizePairingCode(code);
  if (clean.length !== PAIR_CODE_LENGTH) {
    throw new Error('Kode penyandingan harus terdiri dari 8 huruf/angka.');
  }
  const fullHash = await sha256Hex(`SIPTU_PAIR_V1:${clean}`);
  return fullHash.slice(0, 32);
};

const deriveAesKey = async (normalizedCode: string, salt: Uint8Array): Promise<CryptoKey> => {
  const material = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(`SIPTU_E2E_V1:${normalizedCode}`)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: 100_000,
      hash: 'SHA-256'
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

const maybeCompressGzip = async (
  rawBytes: Uint8Array
): Promise<{ bytes: Uint8Array; gz: boolean }> => {
  if (typeof CompressionStream === 'undefined') {
    return { bytes: rawBytes, gz: false };
  }
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(toArrayBuffer(rawBytes));
    await writer.close();
    const compressedBuf = await new Response(cs.readable).arrayBuffer();
    const compressed = new Uint8Array(compressedBuf);
    if (compressed.length < rawBytes.length) {
      return { bytes: compressed, gz: true };
    }
    return { bytes: rawBytes, gz: false };
  } catch {
    return { bytes: rawBytes, gz: false };
  }
};

const decompressGzip = async (compressedBytes: Uint8Array): Promise<Uint8Array> => {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser perangkat ini belum mendukung dekompresi gzip.');
  }
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  await writer.write(toArrayBuffer(compressedBytes));
  await writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(outBuf);
};

const ensureVerifiedAuth = () => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      'Silakan masuk dengan akun Google terlebih dahulu untuk membuat atau menggunakan Kode Penyandingan lintas perangkat.'
    );
  }
  if (!user.emailVerified) {
    throw new Error('Akun Google Anda belum terverifikasi email.');
  }
  return user;
};

export const buildPairingShareUrl = (code: string): string => {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('pair', formatPairingCodeDisplay(code));
  return url.toString();
};

export const createDevicePairingSession = async (
  onProgress?: (msg: string) => void
): Promise<ActivePairingSessionInfo> => {
  const user = ensureVerifiedAuth();
  onProgress?.('Mengumpulkan seluruh modul data perangkat...');

  const exportedModules = exportAllRepositoryModulesBundle();
  const modulesMap: Record<string, Record<string, unknown>> = {};
  let totalRecords = 0;

  for (const mod of exportedModules) {
    modulesMap[mod.moduleKey] = mod.payload;
    totalRecords += mod.recordCount || 0;
  }

  const profile = getStoredSchoolProfile();
  const schoolName = (profile.namaSekolah || 'SMA Negeri 9 Surabaya').slice(0, 200);
  const { deviceType, deviceLabel } = detectCurrentDevice();

  const jsonPayload = JSON.stringify({
    schoolName,
    deviceLabel,
    exportedAt: new Date().toISOString(),
    modules: modulesMap
  });

  const rawBytes = new TextEncoder().encode(jsonPayload);
  if (rawBytes.byteLength > MAX_PAYLOAD_BYTES) {
    throw new Error('Ukuran data melebihi batas transfer 24 MB. Gunakan Unduh Backup (.json).');
  }

  onProgress?.('Memadatkan dan mengenkripsi paket (AES-256)...');
  const { bytes: readyBytes, gz } = await maybeCompressGzip(rawBytes);

  const envelopeBytes = new TextEncoder().encode(
    JSON.stringify({
      v: 1,
      gz,
      dataB64: bytesToBase64(readyBytes)
    })
  );

  const code = generatePairingCode();
  const normalizedCode = normalizePairingCode(code);
  const pairId = await computePairId(code);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(normalizedCode, salt);

  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(envelopeBytes)
  );
  const cipherB64 = bytesToBase64(new Uint8Array(cipherBuf));

  const chunks: string[] = [];
  for (let i = 0; i < cipherB64.length; i += CHUNK_CHAR_LIMIT) {
    chunks.push(cipherB64.slice(i, i + CHUNK_CHAR_LIMIT));
  }

  if (chunks.length < 1 || chunks.length > MAX_CHUNKS) {
    throw new Error(
      `Ukuran paket terenkripsi terlalu besar (${chunks.length} bagian, maks ${MAX_CHUNKS}).`
    );
  }

  const checksum = (await computeDeterministicHash(jsonPayload)).slice(0, 128);
  const createdAtMs = Date.now();
  const expiresAtMs = createdAtMs + PAIR_EXPIRY_MS;

  onProgress?.(`Mengunggah paket aman (${chunks.length} bagian)...`);

  const parentRef = doc(db, 'pairingSessions', pairId);
  const parentData = {
    ownerId: user.uid,
    pairId,
    status: 'ready',
    deviceType,
    deviceLabel: deviceLabel.slice(0, 100),
    schoolName,
    totalRecords,
    moduleCount: exportedModules.length,
    chunkCount: chunks.length,
    payloadBytes: rawBytes.byteLength,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    checksum,
    expiresAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    // Batch pertama selalu membawa dokumen induk + hingga 8 chunk (~4 MB) agar atomic Master Gate lulus.
    const firstBatchChunks = Math.min(chunks.length, 8);
    const batch1 = writeBatch(db);
    batch1.set(parentRef, parentData);
    for (let i = 0; i < firstBatchChunks; i++) {
      const chunkId = `chunk_${i}`;
      batch1.set(doc(db, 'pairingSessions', pairId, 'chunks', chunkId), {
        ownerId: user.uid,
        pairId,
        chunkId,
        chunkIndex: i,
        ciphertext: chunks[i],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    await batch1.commit();

    // Unggah sisa chunk jika ukuran paket > 4 MB
    for (let start = firstBatchChunks; start < chunks.length; start += 8) {
      const end = Math.min(start + 8, chunks.length);
      const nextBatch = writeBatch(db);
      for (let i = start; i < end; i++) {
        const chunkId = `chunk_${i}`;
        nextBatch.set(doc(db, 'pairingSessions', pairId, 'chunks', chunkId), {
          ownerId: user.uid,
          pairId,
          chunkId,
          chunkIndex: i,
          ciphertext: chunks[i],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
      await nextBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `pairingSessions/${pairId}`);
  }

  appendAuditLog(
    'BUAT_KODE_PENYANDINGAN',
    `Membuat kode penyandingan sementara (${totalRecords} entri, ${chunks.length} bagian) dari ${deviceLabel}.`
  );

  return {
    code,
    pairId,
    deviceType,
    deviceLabel,
    schoolName,
    totalRecords,
    moduleCount: exportedModules.length,
    chunkCount: chunks.length,
    payloadBytes: rawBytes.byteLength,
    expiresAtMs,
    createdAtMs,
    pairingUrl: buildPairingShareUrl(code)
  };
};

export const fetchPairingSessionPreview = async (
  rawCode: string
): Promise<PairingPreviewInfo> => {
  ensureVerifiedAuth();
  const formattedCode = formatPairingCodeDisplay(rawCode);
  const pairId = await computePairId(formattedCode);
  const docRef = doc(db, 'pairingSessions', pairId);

  let snap;
  try {
    snap = await getDoc(docRef);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      throw new Error(
        'Kode penyandingan ini tidak dimiliki akun Google yang sedang aktif. Pastikan kedua perangkat masuk dengan akun Google yang sama.'
      );
    }
    handleFirestoreError(err, OperationType.GET, `pairingSessions/${pairId}`);
  }

  if (!snap.exists()) {
    throw new Error('Kode penyandingan tidak ditemukan. Periksa kembali 8 huruf/angka kode Anda.');
  }

  const data = snap.data() as Record<string, unknown>;
  const expiresAtMs = Number(data.expiresAtMs || 0);
  const status = (data.status as 'ready' | 'claimed' | 'revoked') || 'revoked';

  return {
    pairId,
    code: formattedCode,
    status,
    deviceType: data.deviceType === 'mobile' ? 'mobile' : 'pc',
    deviceLabel: String(data.deviceLabel || 'Perangkat Lain'),
    schoolName: String(data.schoolName || '-'),
    totalRecords: Number(data.totalRecords || 0),
    moduleCount: Number(data.moduleCount || 0),
    chunkCount: Number(data.chunkCount || 1),
    payloadBytes: Number(data.payloadBytes || 0),
    expiresAtMs,
    saltB64: String(data.saltB64 || ''),
    ivB64: String(data.ivB64 || ''),
    checksum: String(data.checksum || ''),
    isExpired: Date.now() > expiresAtMs
  };
};

export const claimAndApplyPairingSession = async (
  preview: PairingPreviewInfo,
  onProgress?: (msg: string) => void
): Promise<PairingTransferResult> => {
  const user = ensureVerifiedAuth();

  if (preview.status !== 'ready') {
    throw new Error(
      preview.status === 'claimed'
        ? 'Kode penyandingan ini sudah pernah dipakai.'
        : 'Kode penyandingan ini sudah dibatalkan oleh pengirim.'
    );
  }
  if (preview.isExpired || Date.now() > preview.expiresAtMs) {
    throw new Error('Kode penyandingan sudah kedaluwarsa. Buat kode baru di perangkat pengirim.');
  }

  onProgress?.(`Mengunduh paket terenkripsi (${preview.chunkCount} bagian)...`);
  const parts: string[] = new Array(preview.chunkCount);
  const FETCH_CONCURRENCY = 4;
  for (let start = 0; start < preview.chunkCount; start += FETCH_CONCURRENCY) {
    const end = Math.min(start + FETCH_CONCURRENCY, preview.chunkCount);
    const indices = Array.from({ length: end - start }, (_, k) => start + k);
    let chunkSnaps;
    try {
      chunkSnaps = await Promise.all(
        indices.map(i =>
          getDoc(doc(db, 'pairingSessions', preview.pairId, 'chunks', `chunk_${i}`))
        )
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.GET,
        `pairingSessions/${preview.pairId}/chunks`
      );
    }
    chunkSnaps.forEach((chunkSnap, offset) => {
      const i = start + offset;
      if (!chunkSnap.exists()) {
        throw new Error(`Bagian paket #${i + 1} tidak ditemukan. Minta pengirim membuat kode baru.`);
      }
      parts[i] = String(chunkSnap.data()?.ciphertext || '');
    });
  }

  onProgress?.('Mendekripsi dan memverifikasi integritas data...');
  const normalizedCode = normalizePairingCode(preview.code);
  const salt = base64ToBytes(preview.saltB64);
  const iv = base64ToBytes(preview.ivB64);
  const key = await deriveAesKey(normalizedCode, salt);
  const cipherBytes = base64ToBytes(parts.join(''));

  let plainEnvelopeBuf: ArrayBuffer;
  try {
    plainEnvelopeBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(cipherBytes)
    );
  } catch {
    throw new Error('Gagal mendekripsi paket. Pastikan kode penyandingan benar.');
  }

  const envelope = JSON.parse(new TextDecoder().decode(plainEnvelopeBuf)) as {
    v: number;
    gz: boolean;
    dataB64: string;
  };
  const innerBytes = base64ToBytes(envelope.dataB64);
  const jsonBytes = envelope.gz ? await decompressGzip(innerBytes) : innerBytes;
  const jsonText = new TextDecoder().decode(jsonBytes);

  const decoded = JSON.parse(jsonText) as Omit<PairingEnvelope, 'v' | 'gz'>;
  if (!decoded || typeof decoded.modules !== 'object' || !decoded.modules) {
    throw new Error('Format isi paket penyandingan tidak valid.');
  }

  onProgress?.('Menerapkan seluruh data ke perangkat ini...');
  applyAllRepositoryModulesBundle(decoded.modules);

  // Tandai sesi menjadi 'claimed' (single-use terminal lock)
  try {
    await updateDoc(doc(db, 'pairingSessions', preview.pairId), {
      status: 'claimed',
      claimedByUid: user.uid,
      claimedAtMs: Date.now(),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `pairingSessions/${preview.pairId}`);
  }

  // Simpan segera ke repositori internal + cloud perangkat penerima (tanpa menunggu debounce)
  void repositorySyncEngine.saveAllToRepositoryNow();

  appendAuditLog(
    'TERIMA_KODE_PENYANDINGAN',
    `Menerima ${preview.totalRecords} entri (${preview.moduleCount} modul) dari ${preview.deviceLabel} melalui Kode Penyandingan.`
  );

  return {
    totalRecords: preview.totalRecords,
    moduleCount: preview.moduleCount,
    schoolName: preview.schoolName,
    deviceLabel: preview.deviceLabel,
    bytesTransferred: preview.payloadBytes
  };
};

export const revokeAndCleanupPairingSession = async (
  session: Pick<ActivePairingSessionInfo, 'pairId' | 'chunkCount'>
): Promise<void> => {
  const user = ensureVerifiedAuth();
  try {
    const parentRef = doc(db, 'pairingSessions', session.pairId);
    const snap = await getDoc(parentRef);
    if (!snap.exists()) return;
    if (snap.data()?.ownerId !== user.uid) return;

    // Hapus seluruh potongan ciphertext + dokumen induk secara atomik via writeBatch
    const batch = writeBatch(db);
    for (let i = 0; i < session.chunkCount; i++) {
      batch.delete(doc(db, 'pairingSessions', session.pairId, 'chunks', `chunk_${i}`));
    }
    batch.delete(parentRef);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `pairingSessions/${session.pairId}`);
  }
};

export const formatBytesReadable = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};
