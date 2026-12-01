# Security Specification (Phase 0 TDD) — SIP-TU SMAN 9 Surabaya Repository

## 1. Data Invariants
1. **Strict Owner Isolation**: Every `/repositories/{repoOwnerId}` vault and `/repositories/{repoOwnerId}/modules/{moduleKey}` document belongs strictly to `request.auth.uid == repoOwnerId`, with `request.auth.token.email_verified == true`.
2. **Master Gate on Subcollections**: Access (`get`, `create`, `update`, `delete`) to `/repositories/{repoOwnerId}/modules/{moduleKey}` MUST verify parent ownership via `get(/databases/$(database)/documents/repositories/$(repoOwnerId)).data.ownerId == request.auth.uid`.
3. **Immutable Identity & Creation Timestamp**: `ownerId`, `moduleKey`, and `createdAt` cannot be modified after creation.
4. **Server Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Strict Key & Size Boundaries**: No unvalidated or shadow fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. Adversarial Payloads ("Dirty Dozen") Tested Against Rules
1. Unauthenticated read/write to `/repositories/uid1` -> **DENIED** (`request.auth != null` fails).
2. Unverified email user (`email_verified: false`) attempting write -> **DENIED**.
3. Cross-user read/write (`auth.uid = uid2` accessing `/repositories/uid1`) -> **DENIED**.
4. Ghost/shadow field injection (`{ ..., isAdmin: true }`) on create or update -> **DENIED** (`hasOnly` rejects).
5. Owner spoofing on create (`repoOwnerId = uid1`, `ownerId = uid2`) -> **DENIED**.
6. Changing immutable `ownerId` or `moduleKey` on update -> **DENIED**.
7. Forged client `createdAt` or `updatedAt` timestamp (not `request.time`) -> **DENIED**.
8. Resource exhaustion via 2KB document ID string -> **DENIED** (`isValidId` rejects > 128 chars or non-alphanumeric).
9. Orphaned module write without existing parent `/repositories/{repoOwnerId}` -> **DENIED** (`ownsParentRepo` `get()` fails).
10. Negative `totalRecords` or `recordCount` (`-1`) -> **DENIED**.
11. Unbounded `list` scraping without `resource.data.ownerId == request.auth.uid` -> **DENIED**.
12. Modifying `createdAt` on update -> **DENIED**.
