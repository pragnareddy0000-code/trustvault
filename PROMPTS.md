# TrustVault — AI Prompt & Engineering Decision Log (`PROMPTS.md`)

> Honest log of AI-assisted design decisions, corrections made against official Neon/Next.js documentation, and security verifications.

---

## Entry 1 — 2026-12-10 — Analyzing Implementation Plan v1 & Resolving Neon SDK Discrepancies

- **Topic:** Environment variables, Neon Object Storage, Neon Auth, Neon Realtime, and Next.js 16 `proxy.ts`.
- **What the draft plan assumed vs. what we verified:**
  1. **Object Storage env vars:** Draft v1 listed `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Checking Neon's Object Storage documentation showed `neon deploy` / `neon env pull` injects `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`, and requires `forcePathStyle: true` on `S3Client`. **Fix:** Updated `.env.example` and `lib/storage/s3.ts` to prefer `AWS_*` variables with `S3_*` fallbacks and `forcePathStyle: true`.
  2. **Neon Auth (`@neon/auth`):** Verified `createNeonAuth({ baseUrl, cookies: { secret } })` from `@neon/auth/next/server`, `auth.handler()` returning `{ GET, POST }`, `auth.getSession()` returning `{ data, error }`, and `createAuthClient()` from `@neon/auth/next`. Also verified `neon.ts` uses `defineConfig` from `@neon/config/v1` with `auth: true`, `buckets`, and `preview.realtime.allowedOrigins`.
  3. **Next.js 16 `proxy.ts`:** Confirmed `proxy.ts` replaces `middleware.ts` in Next.js 16; exported both named `proxy` and default export wrapping `auth.middleware({ loginUrl: "/auth/sign-in" })`.

## Entry 2 — 2026-12-10 — Better Auth User ID Shape & Authorization Schema Design (G1–G4)

- **Topic:** Access Control & Database Schema (`db/schema.ts`, `lib/authz/authorize.ts`).
- **Unsafe assumption caught:** Using `uuid` for `profiles.id`, `documents.owner_id`, and `shares.grantee_id` could cause Postgres cast errors if Neon Managed Better Auth issues non-UUID string identifiers.
- **Fix:** Modeled external auth user IDs (`profiles.id`, `documents.owner_id`, `shares.grantee_id`, `audit_log.actor_id`) as `text`, while internal document and share primary keys (`documents.id`, `shares.id`) remain `uuid` (`gen_random_uuid()`).
- **Authorization invariant:** Built `authorize(userId, documentId)` in `lib/authz/authorize.ts` as a single live SQL query joining `documents` (`deleted_at IS NULL`), `profiles` (`role`), and `shares` (`revoked_at IS NULL`). Returns `none` (mapped to `404` by `requireDocumentAccess()`) for both missing and unauthorized documents so private UUIDs never leak existence, and `403` only when a visible grantee attempts an operation above their grant (e.g. `view` -> `/download`). Added static test `tests/route-authz-guard.test.ts` verifying every route under `app/api/documents/[id]/**` calls `requireDocumentAccess()`.

## Entry 3 — 2026-12-10 — Tamper-Evident Audit Hash Chain Canonicalization (G5)

- **Topic:** Audit Trail Integrity (`db/migrations/0001_audit_append_only.sql`, `lib/audit/verify.ts`).
- **Subtle bug caught early:** Hashing `NEW.metadata::text` inside a Postgres trigger and comparing it against `JSON.stringify(row.metadata)` in Node.js would cause false-positive hash mismatches because Postgres `jsonb::text` inserts spaces after colons/commas and sorts keys by length-then-lexicographical order, whereas `JSON.stringify` does not.
- **Fix:** The Postgres `BEFORE INSERT` trigger (`trustvault_audit_before_insert`) serializes concurrent inserts using `pg_advisory_xact_lock(948271625)`, chains `prev_hash`, formats `created_at` in UTC (`YYYY-MM-DD"T"HH24:MI:SS.US"Z"`), and hashes `metadata::text` with built-in Postgres `sha256()`. `verifyAuditChain()` in `lib/audit/verify.ts` selects `metadata::text` and `created_at_utc` directly and independently recomputes every SHA-256 digest in Node.js `crypto` while checking `seq` continuity and `prev_hash` linkage. Any row modification, deletion, or gap breaks verification immediately.

## Entry 4 — 2026-12-10 — Auth Audit Capture on Direct Auth Endpoint Calls

- **Topic:** Auditing `login` and `login_failed` even if callers hit `/api/auth/[...path]` directly instead of UI server actions.
- **Fix:** Wrapped `auth.handler()` in `app/api/auth/[...path]/route.ts` to inspect sign-in/sign-up responses and record `login` or `login_failed`, backed by an idempotent `session_seen` table in `syncProfileAndAuditLogin()` (`lib/auth/current-user.ts`) so every new authenticated session produces exactly one `login` entry without duplicates.

## Entry 5 — 2026-12-10 — Upload Stream Limits & Inline XSS Prevention

- **Topic:** Server-side upload validation & inline rendering (`lib/upload/limits.ts`, `lib/upload/types.ts`, `lib/http/headers.ts`).
- **Mitigation:** Never trust `Content-Length` or browser-supplied file extensions. `readStreamWithLimit()` counts bytes chunk-by-chunk and aborts above 4 MB (`413`). `validateMimeAndMagicBytes()` validates allow-listed MIME types against magic bytes (`%PDF-`, PNG, JPEG, ZIP/OOXML, non-binary text). Inline `/view` is strictly restricted to safe types with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and `Content-Security-Policy: default-src 'none'; script-src 'none'; ...`.

## Entry 6 — 2026-12-10 — Database-Clock Share Expiry Without Cron Jobs

- **Topic:** Time-bounded share grants (`db/migrations/0003_share_expiry.sql`, `lib/authz/authorize.ts`, `lib/validation/expiry.ts`, `app/api/documents/[id]/shares/**`).
- **Pitfalls avoided:**
  1. **Using `now()` inside a partial unique index:** Putting `WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())` in a Postgres partial unique index fails because `now()` is `STABLE`, not `IMMUTABLE`. **Fix:** Kept `shares_active_unique_idx` solely on `WHERE revoked_at IS NULL`, added a composite index on `(document_id, grantee_id, revoked_at, expires_at)`, and handled re-sharing to a user whose previous non-revoked grant is already expired by updating that existing `shares` row in-place inside `withTransaction` (`POST /api/documents/[id]/shares`).
  2. **Validating expiry against the app/client clock:** Comparing `expiresAt` against `Date.now()` in Node.js or trusting browser timers risks clock skew and client clock spoofing. **Fix:** Validated future/365-day bounds (`lib/validation/expiry.ts`) and active access (`lib/authz/authorize.ts`) strictly against Postgres `now()`, while using client timers solely to hide expired rows and show `"This share has expired"` on an already-open viewer page.
  3. **Realtime live queries cannot use `now()`:** `sealSharedWithMeQuery` selects `shares.expires_at` without filtering by `now()`, and `SharedWithMePage` hides expired rows client-side with capped timers plus focus/live-event refetches while the server enforces `404`.
- **Verification:** Covered by `tests/share-expiry.test.ts`.

## Entry 7 — 2026-12-10 — Profile Page Security, Neon Auth Session Methods & Cookie Cache

- **Topic:** Safer password change, display-name sync, active sessions, activity feed, stats, and rate limiting (`app/dashboard/profile/**`, `app/api/me/**`, `lib/profile/service.ts`, `db/migrations/0004_profile_security.sql`).
- **SDK verification before coding:** Inspected `@neon/auth` typings (`node_modules/@neon/auth/dist/types.d.ts`, `better-auth/dist/api/routes/update-user.d.mts`, `session.d.mts`) and `node_modules/@neon/auth/dist/server.js`:
  1. Verified exact server methods returning `{ data, error }`: `auth.changePassword({ currentPassword, newPassword, revokeOtherSessions })`, `auth.updateUser({ name })`, `auth.listSessions()`, `auth.revokeSession({ token })`, `auth.revokeOtherSessions()`.
  2. **Important gotcha caught in SDK source (`@neon/auth/dist/server.js` line 1080):** `auth.getSession()` checks `data?.query?.disableCookieCache === "true"` strictly against the string `"true"`, and otherwise serves the signed `session_data` cookie cache (300s TTL), which would let a revoked session remain accepted for up to 5 minutes. Also `revokeSession` takes `{ token }` rather than `{ id }`. **Fix:** `requireUser()` passes `disableCookieCache: "true"` so revoked sessions fail immediately with `401`, and `GET /api/me/sessions` strips `token` and `ipAddress` from responses while `DELETE /api/me/sessions/[sessionId]` looks up `token` server-side from `listSessions()`.
  3. **Audit constraint update:** `db/migrations/0004_profile_security.sql` extends `audit_log_action_check` with `'password_changed'` and `'sessions_revoked'` and adds SQL-backed `password_change_attempts` for the 5-attempt/15-minute lockout (`429`).
- **Verification:** Covered by `tests/profile-security.test.ts`.

## Entry 8 — 2026-12-11 — Atomic `view_once` Shares, Append-Only Audit Repair & Signup Email Gate

- **Topic:** `view_once` permission enforcement, non-destructive audit checkpoints, and verified sign-up gating (`0a31e3f`).
- **Key decisions & fixes:**
  1. **Preventing `view_once` prefetch burn (`app/api/documents/[id]/view/route.ts`, `lib/authz/policy.ts`):** Browser prefetching or link scanners hitting `GET /view` could silently consume a one-time share. **Fix:** `GET /api/documents/[id]/view` returns `405 Method Not Allowed` (`Allow: POST`) for `view_once`; only a same-origin `POST /view` (`assertSameOriginPost`) atomically sets `shares.revoked_at = now()` inside `withTransaction()`, and subsequent metadata calls return `403 VIEW_ONCE_CONSUMED` while subsequent `/view` requests return `404` (`tests/view-once.test.ts`).
  2. **Append-only audit chain repair (`db/migrations/0008_audit_repair_checkpoints.sql`, `app/api/audit/repair/route.ts`, `lib/audit/verify.ts`):** Rather than disabling or loosening the `audit_log` immutability triggers (`0001_audit_append_only.sql`, `0009_audit_trigger_cleanup.sql`), `POST /api/audit/repair` (admin-only) inserts an append-only `audit_checkpoints` record (`SELECT, INSERT` only for `trustvault_app`) and an `audit_repaired` event so verification resumes cleanly from the acknowledged checkpoint (`tests/audit-repair.test.ts`).
  3. **Email verification gate & domain genuineness (`db/migrations/0007_pending_signups.sql`, `lib/auth/pending-signup.ts`, `lib/auth/verify-email-address.ts`, `app/auth/sign-up/actions.ts`):** Account creation requires completing Neon Auth email OTP/link verification against AES-256-GCM encrypted `pending_signups` state before setting a password. `verifyGenuineEmail()` blocks disposable providers, placeholder/local domains, RFC 7505 null-MX domains, and non-existent domains via live DNS MX / DoH / A / AAAA checks (`tests/signup-email-gate.test.ts`, `tests/signup-single-email.test.ts`, `tests/email-verification.test.ts`).

## Entry 9 — 2026-12-11 — Owner-Scoped Folders & Isolated Shadow-DOM Office Previews

- **Topic:** Folder isolation and client-side Office document rendering (`b61602d`, `0a31e3f`).
- **Key decisions & fixes:**
  1. **Owner-scoped folders (`db/migrations/0010_folders.sql`, `db/migrations/0011_perf_indexes.sql`, `app/api/folders/**`):** Added hierarchical `folders` with partial unique indexes on `lower(name)` for active folders. Every folder read/rename/delete and document move filters by `folders.ownerId = user.id` and `isNull(folders.deletedAt)`, returning `404` on other users' folder UUIDs (`tests/folders.test.ts`).
  2. **Shadow-DOM Office preview (`components/preview/PreviewViews.tsx`, `components/preview/officeDom.ts`, `app/api/documents/[id]/view/route.ts`):** `.pptx` and `.xlsx` files are streamed from `/view` as `application/octet-stream` and rendered locally inside an isolated Shadow DOM using `pptx-preview` and `@js-preview/excel`, with `validateMimeAndMagicBytes()` enforcing ZIP/PK signatures to block renamed HTML/JS payloads (`tests/office-preview-security.test.ts`, `tests/office-preview-layout.test.ts`).

## Entry 10 — 2026-12-12 — MP4 Video Support, Compact File Badges & Serverless SSE Rotation

- **Topic:** Adding `.mp4` upload/playback, fixing table/overview file icon badges, and eliminating Vercel 300s SSE function timeouts (`1ce5c34`, `097ae10`).
- **Key decisions & fixes:**
  1. **MP4 validation & inline `<video>` preview (`lib/upload/types.ts`, `components/preview/PreviewViews.tsx`, `lib/http/headers.ts`, `next.config.ts`):** Added `video/mp4` (and `application/mp4` alias) with `hasMp4FtypSignature()` verifying ISO BMFF `ftyp` headers (rejecting QuickTime `qt  `). Added `media-src 'self' blob:` to inline and document-page CSPs, and fetched video previews as a single `blob:` URL rendered in `<video controls playsInline controlsList="nodownload">` so seeking and Safari/mobile playback work without triggering duplicate `Range` audit `view` events (`tests/upload-limits.test.ts`).
  2. **Consistent compact file badges (`lib/utils/format.ts`, `components/DocumentTable.tsx`, `components/OverviewCards.tsx`):** Replaced raw extension labels (`.markdown` overflowing as `MARKDOWN`) and category-slice labels (`"Image"` slicing to `IMA` instead of `PNG`) with a shared `getFileBadgeText()` helper returning 2–4 character codes (`MD`, `PNG`, `JPG`, `MP4`, `DOCX`).
  3. **Graceful SSE rotation & hidden-tab pause (`app/api/realtime/events/route.ts`, `components/RealtimeProvider.tsx`):** Long-lived `/api/realtime/events` connections triggered `Task timed out after 300 seconds` on Vercel. Added server-side stream rotation (`STREAM_MAX_AGE_MS = 45_000`, `maxDuration = 60`, `event: rotate`) and client-side visibility handling that closes the `EventSource` when the tab is hidden and reconnects seamlessly on `rotate` or when the tab becomes visible (`tests/live-events.test.ts`).

## Entry 11 — 2026-12-12 — Persistent DB Avatars, Password-Reuse Prevention & Login Deduplication

- **Topic:** Cross-browser avatar persistence with magic-byte validation, scrypt password-reuse blocking, and canonical session login auditing (`e629898`).
- **Key decisions & fixes:**
  1. **Server-validated DB avatars (`db/migrations/0012_profile_avatar.sql`, `app/api/me/avatar/route.ts`, `lib/profile/avatar-validation.ts`):** Replaced browser-only `localStorage` avatar storage with `profiles.avatar_data_url`. `validateAndNormalizeAvatarDataUrl()` enforces `data:image/(jpeg|png|webp);base64,...`, a 512 KB decoded cap, and JPEG/PNG/WebP magic-byte verification to block SVG/XSS payloads (`tests/profile-avatar.test.ts`).
  2. **Password-reuse check without OTP oracle (`app/auth/reset-password/actions.ts`, `lib/auth/password-reuse.ts`):** `resetPasswordAction()` verifies the OTP/token first and then checks Better Auth `salt:hex` `scrypt` password hashes so users cannot reuse their current password while invalid OTPs never leak whether a password matched (`tests/reset-password-reuse.test.ts`).
  3. **Canonical `neon_auth.session.id` deduplication (`lib/auth/current-user.ts`):** `resolveSessionIdByToken()` resolves Better Auth session tokens to `neon_auth.session.id` UUIDs before inserting into `session_seen`, ensuring one `login` audit entry per session across server actions, `/api/auth/[...path]`, and `requireUser()` (`tests/login-dedup.test.ts`).

## Entry 12 — 2026-12-12 — Vercel Deployment Auth Origins & Threat Model Sync

- **Topic:** Neon Auth per-branch Trusted Domains, Vercel `NEXT_PUBLIC_NEON_REALTIME_URL` config, and `THREATS.md` update.
- **Deployment findings verified:**
  1. **Neon Auth `Invalid callbackURL` / `Invalid origin`:** `resolveAppOrigin()` (`lib/auth/origin.ts`) forwards the deployed `Origin` and `callbackURL` to `NEON_AUTH_BASE_URL`. Neon Managed Better Auth validates origins per Neon branch against **Neon Auth → Configuration → Domains** rather than Vercel's `APP_URL` environment variable; switching Neon branches requires re-registering the Vercel domain on the new branch.
  2. **Vercel `NEXT_PUBLIC_NEON_REALTIME_URL`:** Must be stored in Vercel as **Config** (not **Secret**, which cannot be converted in-place and is disallowed for `NEXT_PUBLIC_*` prefixes) pointing to the active branch's `wss://` endpoint.
- **Documentation sync:** Updated `THREATS.md` (T1–T12 and Residual Risks) to match all implemented controls and test suites (`tests/*.test.ts`).