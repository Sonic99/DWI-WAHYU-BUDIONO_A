# Security Specification (Phase 0 TDD) — SIP-TU SMAN 9 Surabaya Repository

## 1. Data Invariants
1. **Strict Owner Isolation**: Every `/repositories/{repoOwnerId}` vault and its subcollections (`modules`, `presensiArchives`, `activityLogs`) belong strictly to `request.auth.uid == repoOwnerId` with `request.auth.token.email_verified == true`.
2. **Atomic Master Gate on Subcollections**: `create` and `update` on `modules`, `presensiArchives`, and `activityLogs` MUST verify parent ownership atomically via `getAfter(/databases/$(database)/documents/repositories/$(repoOwnerId)).data.ownerId == request.auth.uid` (supporting batched root + subcollection writes without orphaned records).
3. **Zero-Trust Query & Read Isolation**: Every `list` rule MUST bind BOTH `isOwner(repoOwnerId)` and `existing().ownerId == request.auth.uid` without delegating query filtering to the client. Every `get` and `delete` rule MUST bind `isValidId()` + `isOwner(repoOwnerId)`.
4. **Immutable Identity & Creation Timestamp**: `ownerId`, document key (`moduleKey` / `archiveId` / `logId`), and `createdAt` cannot change after creation.
5. **Server Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Strict Key, Payload & Scalar Boundaries**: `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, bounded map keys (`<= 40`), bounded strings, and bounded numeric ranges (`year` 2000–2100, `month` 1–12, counts `>= 0`).

## 2. Adversarial Payloads ("Dirty Dozen") Tested Against Rules
1. Unauthenticated `get` / `list` / `write` to `/repositories/uid1` or any subcollection -> **DENIED** (`request.auth != null` fails).
2. Unverified email user (`email_verified: false`) attempting read or write -> **DENIED**.
3. Cross-user access (`auth.uid = uid2` attempting `get`/`list`/`write` on `/repositories/uid1/modules/...`, `presensiArchives/...`, or `activityLogs/...`) -> **DENIED**.
4. Ghost/shadow field injection (`{ ..., isAdmin: true }`) on create or update across meta, module, archive, or log -> **DENIED** (`hasOnly` rejects).
5. Owner spoofing on create (`repoOwnerId = uid1`, `ownerId = uid2`) -> **DENIED**.
6. Changing immutable `ownerId`, `moduleKey`, `archiveId`, `logId`, or `createdAt` on update -> **DENIED**.
7. Forged client `createdAt` or `updatedAt` timestamp (not `request.time`) -> **DENIED**.
8. Resource exhaustion via >128-char or non-alphanumeric ID (`../evil`, 2KB string) -> **DENIED** (`isValidId` rejects).
9. Orphaned subcollection write without parent `/repositories/{repoOwnerId}` in current DB or same `writeBatch` -> **DENIED** (`ownsParentRepoAfter` `getAfter()` fails).
10. Out-of-bounds scalar fields (`month: 13`, `year: 1800`, `totalRecords: -1`, or `action.size() > 80`) -> **DENIED**.
11. Unbounded `list` scraping across `/repositories/uid1/activityLogs` by another signed-in user -> **DENIED** (`isOwner(repoOwnerId) && existing().ownerId == request.auth.uid` rejects).
12. Modifying `updatedAtMs` to a non-integer or negative value -> **DENIED**.

## 3. Device Pairing Relay Invariants (`/pairingSessions/{pairId}` & `/chunks/{chunkId}`)
- `pairId` is a 128-bit SHA-256 prefix of a CSPRNG 8-character code (`XXXX-XXXX`), never the plaintext code.
- End-to-end AES-256-GCM encryption client-side via PBKDF2-SHA256 (100,000 iterations, random salt & IV).
- Zero PII stored in `pairingSessions` (no `ownerEmail`).
- `allow list` strictly restricted to `existing().ownerId == request.auth.uid`.
- Terminal state lock: only `status == 'ready'` may transition once to `'claimed'` or `'revoked'`.
- Encrypted `chunks` are strictly immutable (`allow update: if false;`) and guarded atomically by `ownsPairingParentAfter(pairId)`.

## 4. Realtime Geolocation Presensi Invariants (`/repositories/{repoOwnerId}/realtimePresensiLogs/{logId}`)
- Strictly isolated to verified owner (`isVerifiedUser() && isOwner(repoOwnerId)`) with `existing().ownerId == request.auth.uid` on `list`.
- Validated by `isValidRealtimePresensiLog(incoming(), logId)` enforcing `entityType in ['guru', 'kepala_sekolah', 'tendik', 'siswa']`, `groupType in ['gtk', 'siswa']`, `lastActionType in ['datang', 'pulang']`, `tanggal.matches('^\\d{4}-\\d{2}-\\d{2}$')`, bounded GPS coordinates (`latitude` -90..90, `longitude` -180..180, `distanceMeters >= 0`), strict `hasAll` + `hasOnly` key allowlists, server `request.time` timestamps, and atomic parent ownership via `ownsParentRepoAfter(repoOwnerId)`.

