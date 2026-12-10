# TrustVault

**TrustVault** is a zero-link, deny-by-default confidential document vault and sharing platform built with **Next.js 16**, **Neon Postgres 18**, **Neon Managed Better Auth**, **Neon Realtime**, and **Neon Object Storage**.

Documents are stored in a private S3-compatible bucket with no presigned URLs or public links. Every metadata lookup, inline preview, download, share update, revocation, and audit read is authorized live against Postgres on every request and recorded atomically inside an append-only, SHA-256 hash-chained audit log.

---

## Key Features

- **Deny-by-Default Document Access (`lib/authz/authorize.ts`)**
  - Single authoritative SQL query checks live ownership, `profiles.role`, `documents.deleted_at IS NULL`, `shares.revoked_at IS NULL`, and database-clock expiry (`shares.expires_at IS NULL OR expires_at > now()`).
  - Unauthorized and nonexistent document UUIDs both return `404` so document existence is never leaked.
- **Granular Share Permissions & Expiry**
  - Permission levels (`lib/authz/policy.ts`): `view_once`, `view`, and `download` (alongside `owner` and `admin`).
  - **View Once:** Atomically consumed inside the database transaction on the first `/view` request; subsequent reloads or visits deny access.
  - **Timed Share Expiry:** Optional UTC `expires_at` (`TIMESTAMPTZ`) enforced strictly against Postgres `now()`, supporting creation (`POST`), extending/shortening/clearing (`PATCH`), and immediate revocation (`DELETE`).
- **Safe Uploads & In-Browser Previews**
  - Hard **4 MB** (`4,194,304` bytes) streaming upload cap enforced server-side (`lib/upload/limits.ts`) with SHA-256 hashing and MIME + magic-byte validation (`lib/upload/types.ts`).
  - Allowed upload formats: `PDF`, `PNG`, `JPEG`, `PPT`, `PPTX`, `XLS`, `XLSX`, `DOC`, `DOCX`, `TXT`, `CSV`, `JSON`, `MD`, and `ZIP`.
  - **Client-side isolated previews (`components/preview/PreviewPane.tsx`):** `.pptx` (`pptx-preview`) and `.xlsx` (`@js-preview/excel`) render directly in the browser from a single authorized `GET /api/documents/:id/view` fetch without sending bytes to third-party viewers. Native inline preview is enabled for `PDF`, `PNG`, `JPEG`, `TXT`, `CSV`, `JSON`, and `MD`; legacy `.ppt`/`.xls`, `.doc`/`.docx`, and `.zip` are download-only.
- **Tamper-Evident Append-Only Audit Trail**
  - `audit_log` has no foreign keys, blocks `UPDATE`, `DELETE`, and `TRUNCATE` via Postgres triggers (`db/migrations/0001_audit_append_only.sql`), restricts the runtime `trustvault_app` role to `SELECT, INSERT` (`db/migrations/0002_roles_and_grants.sql`), and chains `prev_hash` → `entry_hash` with SHA-256 under `pg_advisory_xact_lock`.
  - Tracks `login`, `login_failed`, `upload`, `view`, `download`, `share`, `revoke`, `delete`, `access_denied`, `password_changed`, and `sessions_revoked` (`lib/audit/actions.ts`).
  - Dedicated `/dashboard/audit` page with admin SHA-256 hash-chain verification (`GET /api/audit/verify`).
- **Account Security, Verification & Live Updates**
  - Sign in, registration, email verification (`/auth/verify-email`), and password reset (`/auth/forgot-password`).
  - **Profile & Sessions (`/dashboard/profile`):** Name updates, current-password verified password changes with SQL-backed rate limiting (`password_change_attempts`, 5 failed attempts / 15 min → `429`), active session listing & revocation, storage/share stats (`GET /api/me/stats`), personal activity log (`GET /api/me/activity`), and last-login tracking.
  - **Realtime:** Server-sealed Neon Realtime channels (`/api/realtime/shared`, `/api/realtime/audit`) scoped by verified session identity.

---

## Project Structure

```text
app/
  api/
    audit/                 # Audit listing & admin hash-chain verification (/verify)
    documents/             # Upload, list, metadata, /view, /download, /shares
    health/                # Database health check (GET /api/health)
    me/                    # Own activity (/activity) and account stats (/stats)
    realtime/              # Server-sealed Neon Realtime query endpoints
  auth/                    # Sign-in, sign-up, verify-email, forgot-password
  dashboard/               # Overview, My Documents, Shared with me, Audit, Profile, Document view
components/
  preview/                 # Isolated PPTX/XLSX/PDF/image/text preview renderer
db/
  migrations/              # SQL migrations (audit triggers, roles, share expiry, profile security)
  schema.ts                # Drizzle ORM schema (profiles, documents, shares, audit_log, etc.)
lib/
  audit/                   # Audit action types, transactional logger, chain verifier
  auth/                    # Neon Auth helpers & server requireUser()
  authz/                   # Authoritative authorize() & permission hierarchy
  http/                    # Safe streaming headers & error responses
  profile/                 # Stats, activity, and session management services
  realtime/                # Realtime event helpers
  storage/                 # Private S3-compatible Neon Object Storage client
  upload/                  # Streaming 4 MB cap & MIME/magic-byte validator
  validation/              # Zod request schemas & filename sanitization
scripts/
  migrate.ts               # Applies SQL migrations in db/migrations/
  verify-db.ts             # Verifies expected database tables and columns
  tamper-check.ts          # Verifies audit_log immutability triggers and hash chain
  attack-own-app.ts        # Security probe script against a running deployment
tests/                     # Vitest suites (G1-G5, share expiry, upload limits, profile security)
```

---

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4
- **Database & ORM:** Neon Postgres 18, Drizzle ORM, `pg`
- **Auth & Realtime:** `@neon/auth`, `@neon/realtime`, `@neon/realtime-drizzle`, `@neon/realtime-react`
- **Object Storage:** Neon Object Storage (`@aws-sdk/client-s3`)
- **Client Previews:** `pptx-preview`, `@js-preview/excel`
- **Validation & Testing:** `zod`, `vitest`, `eslint`, `tsx`

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` (or pull via Neon CLI with `npx neon init`, `npx neon deploy`, and `npx neon env pull`):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Runtime Postgres connection string (use least-privilege `trustvault_app` role in production) |
| `MIGRATION_DATABASE_URL` | Owner Postgres connection string used only by `db:migrate` |
| `NEON_AUTH_BASE_URL` | Neon Managed Better Auth base URL |
| `NEON_AUTH_COOKIE_SECRET` | Cookie signing secret (at least 32 characters) |
| `NEON_REALTIME_URL`, `NEXT_PUBLIC_NEON_REALTIME_URL` | Neon Realtime endpoints |
| `NEON_REALTIME_SECRET`, `NEON_REALTIME_DB` | Neon Realtime sealing secret and database name |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Neon Object Storage S3 endpoint and region |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET` | Private bucket credentials and bucket name (default `trustvault-docs`) |
| `APP_URL`, `MAX_UPLOAD_BYTES` | App base URL (`http://localhost:3000`) and upload cap (`4194304`) |

### 3. Apply Migrations & Verify Schema

```bash
npm run db:migrate
npm run db:verify
```

### 4. Start the Development Server

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint across the repository |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run all Vitest tests once (`vitest run`) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Apply SQL migrations in `db/migrations/` |
| `npm run db:verify` | Verify expected tables and columns exist in Postgres |
| `npm run tamper-check` | Verify audit hash chain and confirm `UPDATE`/`DELETE`/`TRUNCATE` are blocked |
| `npm run attack-check` | Run live authorization probes against `APP_URL` |

---

## Security & Verification

- **Automated Tests (`tests/`):** Covers G1 (`g1-no-unauthorised-access.test.ts`), G2 (`g2-immediate-revoke.test.ts`), G3 (`g3-permission-levels.test.ts`), G4 (`g4-owner-only.test.ts`), G5 (`g5-audit-integrity.test.ts`), route guards (`route-authz-guard.test.ts`), upload caps/types (`upload-limits.test.ts`, `input-validation.test.ts`), share expiry (`share-expiry.test.ts`), and profile/session hardening (`profile-security.test.ts`).
- **Share Expiry Demo Check:** Share a document with a 1-minute expiry, open it as the grantee, wait past expiry, refresh to observe `404` / expired status, then use **Extend** as the owner to restore access.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Configured for manual `workflow_dispatch` runs so pushes do not trigger automated CI checks automatically.
- **Threat Model & Engineering Log:** See [`THREATS.md`](./THREATS.md) for the full `T1`–`T11` threat matrix and architectural boundaries, and [`PROMPTS.md`](./PROMPTS.md) for development notes.
