# Security Specification (RBAC: Admin & Student Portals)

## 1. Data Invariants
1. **Verified Identity**: Every authenticated operation requires `request.auth != null && request.auth.token.email_verified == true`.
2. **No Self-Assigned Admin**: `isAdmin()` checks the verified bootstrapped admin email (`suman1123as@gmail.com`) OR existence of `/admins/$(request.auth.uid)`. Client writes to `/admins/{adminId}` are strictly forbidden (`allow write: if false`). User profiles do not store writable role fields.
3. **Strict Student PII Isolation**:
   - Admins (`isAdmin()`) have full CRUD over `/students`, `/rooms`, `/allocations`, and `/settings/examConfig`.
   - Students can ONLY `get` or `list` documents in `/students` where `resource.data.email == request.auth.token.email.lower()` (strictly enforced in rules, never delegated to client).
   - Students can ONLY `get` or `list` documents in `/allocations` where `resource.data.studentEmail == request.auth.token.email.lower()`.
   - Students have zero access to `/rooms` (protects invigilator phone numbers and room admin data).
4. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` are immutable on update. `createdAt == request.time` on create; `updatedAt == request.time` on create/update; `publishedAt == request.time` on allocation writes.
5. **Path & Schema Hardening**: Every single-document operation validates IDs against `^[a-zA-Z0-9_\-]+$` (`size() <= 128`). `create` enforces exact `hasAll` + `hasOnly` keys; `update` wraps with `isValid[Entity]` and enforces `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Student Privilege Escalation**: Student writes to `/admins/{studentUid}` -> `PERMISSION_DENIED`.
2. **Student Writing Student Roster**: Student attempts `create`/`update`/`delete` on `/students/std_1` -> `PERMISSION_DENIED`.
3. **Cross-Student PII Leak**: Student A attempts `get` or `list` on `/students` without matching `email` (or with Student B's email) -> `PERMISSION_DENIED`.
4. **Cross-Student Seat Leak**: Student A attempts `list` on `/allocations` for Student B's seat -> `PERMISSION_DENIED`.
5. **Student Reading Invigilator PII**: Student attempts `get` or `list` on `/rooms` -> `PERMISSION_DENIED`.
6. **Admin Email Spoof**: Unverified account (`email_verified: false`) with email `suman1123as@gmail.com` attempts admin write -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Admin creates a student with `{ isAdmin: true }` extra field -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Admin writes `/students/bad id!` or >128-char ID -> `PERMISSION_DENIED`.
9. **Path/Body ID Mismatch**: Admin writes `{ id: "other" }` at `/students/std_1` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Admin creates a student with a forged past `createdAt` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Admin updates `name` to a boolean or 500-char string -> `PERMISSION_DENIED`.
12. **Unbounded `blockedSeats`**: Admin creates a room with 250 `blockedSeats` -> `PERMISSION_DENIED`.
