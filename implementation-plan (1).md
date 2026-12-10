# TrustVault — Implementation Plan

Snovasys Fresher Hiring Challenge 2026 — Recruitment II
Deadline: **Friday 11 December 2026, 9:00 AM** (whatever is on the submission form at that moment is evaluated)
Plan written: Monday 7 December 2026 — status: **draft v1 (sections 1–8). Schema details, threat table and test matrix come in v2.**

---

## 1. Overview

### 1.1 What we are building

**TrustVault** is a secure document-sharing app. Owners upload private documents and share them with specific registered users at one of two levels, **view** or **download**. Access can be revoked at any time and must stop working immediately. Every security-relevant action goes into an append-only, tamper-evident audit trail.

### 1.2 What gets marked (and what fails us)

| Area | Marks |
| --- | --- |
| Security (what a tester can reach on the deployed system: G1, G2, G4) | 35 |
| Threat thinking (THREATS.md and tests that prove it) | 15 |
| Functionality (flows end to end) | 15 |
| AI-PROMPTS (honest PROMPTS.md) | 15 |
| Engineering (structure, tests, migrations, config) | 10 |
| Documentation, deployment, demo | 10 |

Pass mark is 70. **Failing any one hard gate fails the submission regardless of total: G1, G2, G4, G5.** G3 is tested as well.

### 1.3 The guarantees and how the design delivers each

| Guarantee | Design answer |
| --- | --- |
| **G1** No unauthorised access | One authorisation function (`authorize()`) used by every route handler. Deny by default. The bucket is private, files are only ever streamed through our server after a DB check, and no presigned URLs or public share links exist. Non-grantees get `404` so ids reveal nothing. |
| **G2** Revoke is immediate | Access is decided by a live SQL read of the `shares` table on every request (`revoked_at IS NULL`). No caching of grants anywhere. No bearer links, so there is no token that can outlive a revoke. |
| **G3** Permission levels | `view` and `download` are separate endpoints with separate checks. A view-only user calling `/download` gets `403`, enforced on the server. |
| **G4** Owners only | Share, revoke, change permission and delete require `owner` or `admin`, derived from the DB row, never from anything the client sends. |
| **G5** Tamper-evident audit | `audit_log` is insert-only (DB trigger blocks UPDATE, DELETE and TRUNCATE; the app role has only INSERT and SELECT). Rows are hash-chained. The audit row is written in the same DB transaction as the action, so every action produces exactly one entry and a failed action leaves none. A verify endpoint recomputes the chain. |

### 1.4 Architecture (Neon for everything except the web host)

| Concern | Service | Notes |
| --- | --- | --- |
| Web app and API | **Next.js (App Router) on Vercel**, function region **Singapore (`sin1`)** | Neon Functions cannot host websites, so Vercel hosts the app. |
| Database | **Neon Postgres 18**, region `aws-ap-southeast-1` | Postgres 18 is required by Realtime. |
| Authentication | **Neon Managed Better Auth** (`@neon/auth`) | Email and password, sessions and cookies handled server-side. |
| Object storage | **Neon Object Storage** (S3-compatible), private bucket | Replaces Vercel Blob. Accessed with the AWS S3 SDK from the server only. |
| Realtime | **Neon Realtime** (beta) | UI conveniences only (live audit log, live "Shared with me"). Never a security control. |

### 1.5 Decisions already agreed

1. Uploads go **through our server**, hard limit **4 MB** (Vercel request-body limit), counted server-side while streaming.
2. Realtime is used for the live audit log and the "Shared with me" list, with a polling fallback if it misbehaves. Sealed queries are built on the server from the verified session.
3. AES-256-GCM encryption of files is a **stretch goal**, built last if time allows.
4. The admin account is **seeded by SQL**. There is no signup path to admin.
5. Everything on Neon in Singapore; the Next.js app on Vercel.

### 1.6 Design rules (non-negotiable)

- **Server decides.** No access decision is ever made from client state, hidden buttons, or request fields such as `ownerId` or `role`.
- **Deny by default.** `authorize()` returns `none` unless a rule explicitly grants access.
- **Defence in depth.** Middleware / `proxy.ts` is only a first filter. Every route handler re-checks the session and the document permission itself.
- **Same transaction.** The action and its audit row commit together or not at all.
- **Parameterised SQL only.** No string interpolation of user input, including in Realtime queries.
- **No hard deletes of evidence.** Documents are soft-deleted so the audit trail keeps meaning. `audit_log` has **no foreign keys** to other tables, because `ON DELETE SET NULL` would try to UPDATE an append-only table.
- **Files are named by random keys**, never by user-supplied filenames.

### 1.7 Open decisions (confirm before Phase 3)

1. **Denied attempts:** record them as extra `access_denied` audit entries? Recommended yes, as a distinct action type, so the "exactly one entry per action" rule still holds for the listed actions.
2. **What "view" means:** inline display in the browser for safe types (PDF, PNG, JPEG, plain text), served with `Content-Disposition: inline`, `X-Content-Type-Options: nosniff` and a locked-down CSP. Other types are download-only. Note for THREATS.md: a viewer can always screenshot what they can see, and no web app can prevent that.
3. **Failed logins:** log `login_failed` (extra action type) or only successful `login`? Recommended: both.
4. **Deadline time zone:** confirm it is IST. Plan assumes we freeze on the evening of **10 December** to leave a safety margin.

---

## 2. Environment variables (`.env.example`)

Commit this file with **empty values**. Real values go in `.env.local` (git-ignored) and in the Vercel project settings.

```bash
# ---------- Neon Postgres (project in aws-ap-southeast-1, Postgres 18) ----------
# Runtime role: INSERT/SELECT only on audit_log (see Phase 1)
DATABASE_URL=
# Owner role, used only by migrations and seeding. Never set on Vercel runtime if avoidable.
MIGRATION_DATABASE_URL=

# ---------- Neon Managed Better Auth ----------
NEON_AUTH_BASE_URL=
# generate with: openssl rand -base64 32  (at least 32 characters)
NEON_AUTH_COOKIE_SECRET=

# ---------- Neon Realtime (beta) ----------
NEON_REALTIME_URL=
NEON_REALTIME_SECRET=          # server only, never expose to the browser
NEXT_PUBLIC_NEON_REALTIME_URL= # same value as NEON_REALTIME_URL

# ---------- Neon Object Storage (S3-compatible, private bucket) ----------
# Exact variable names and values come from the storage quickstart / `neon deploy`.
# Verify in Phase 0 and rename here to match.
S3_ENDPOINT=
S3_REGION=ap-southeast-1
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_BUCKET=trustvault-docs

# ---------- App ----------
APP_URL=http://localhost:3000   # production: the Vercel URL
MAX_UPLOAD_BYTES=4194304        # 4 MB, enforced server-side while streaming

# ---------- Stretch goal: encryption at rest ----------
# FILE_ENCRYPTION_KEY=          # 32 bytes, base64. Only if the stretch phase is built.
```

Rules:
- Only `NEXT_PUBLIC_NEON_REALTIME_URL` is browser-visible. `NEON_REALTIME_SECRET`, S3 keys, `DATABASE_URL` and the cookie secret must never get a `NEXT_PUBLIC_` prefix.
- The production domain must be added as a **trusted origin** in Neon Auth, and as an allowed origin for Realtime, otherwise sign-in fails with `Invalid origin` and subscriptions are refused.
- Each Neon branch has its own `NEON_AUTH_BASE_URL`. Use the one for the branch production runs on.

---

## 3. Packages to install

### 3.1 Scaffold

```bash
npx create-next-app@latest trustvault --typescript --tailwind --app --eslint --yes
cd trustvault
```

### 3.2 Runtime dependencies

```bash
npm install @neon/auth @neon/realtime @neon/realtime-react @neon/realtime-drizzle \
            drizzle-orm pg @aws-sdk/client-s3 zod
```

| Package | Purpose |
| --- | --- |
| `@neon/auth` | Managed Better Auth: `createNeonAuth`, `auth.handler()`, `auth.middleware()`, `auth.getSession()` |
| `@neon/realtime`, `@neon/realtime-react`, `@neon/realtime-drizzle` | Seal live queries on the server; `useLiveQuery` in the browser; Drizzle adapter |
| `drizzle-orm`, `pg` | Typed SQL and the node-postgres driver (Drizzle is also what the Realtime adapter expects) |
| `@aws-sdk/client-s3` | Talk to Neon Object Storage (`PutObject`, `GetObject`, `DeleteObject`). `s3-request-presigner` is deliberately **not** installed, because presigned URLs would outlive a revoke. |
| `zod` | Validate every request body, query string and route param |

### 3.3 Dev dependencies

```bash
npm install -D drizzle-kit @types/pg @neon/config vitest tsx
# optional, for browser-level tests of the demo flows:
npm install -D @playwright/test
```

### 3.4 Global CLIs

```bash
npm install -g neon vercel
neon login        # browser sign-in
neon init         # link/create the Neon project
```

Use Node.js 22.20 or newer (needed by the Neon skills tooling; the CLI itself runs on 20.19+).

---

## 4. Full project directory

```text
trustvault/
├── .env.example
├── .gitignore
├── .github/
│   └── workflows/
│       └── ci.yml                      # lint + typecheck + vitest on a Neon test branch
├── README.md                           # setup, run, test, deploy, demo script
├── THREATS.md                          # threats, mitigations, and the tests that prove them
├── PROMPTS.md                          # written as we go: dated AI entries, wrong answers, fixes, commit links
├── implementation-plan.md              # this file
├── neon.ts                             # backend as code: auth, realtime, storage bucket
├── vercel.json                         # { "regions": ["sin1"] }
├── drizzle.config.ts
├── next.config.ts                      # security headers, body-size settings
├── proxy.ts                            # (Next 16) first-filter route protection; middleware.ts on older Next
├── package.json
├── tsconfig.json
│
├── db/
│   ├── schema.ts                       # Drizzle tables (profiles, documents, shares, audit_log, session_seen)
│   ├── client.ts                       # pg Pool + drizzle instance (runtime role)
│   └── migrations/
│       ├── 0000_init.sql
│       ├── 0001_audit_append_only.sql  # triggers, REVOKEs, hash-chain function, advisory lock
│       ├── 0002_roles_and_grants.sql   # trustvault_app role, minimal grants
│       └── seed/
│           └── admin.sql               # promotes a named user to admin (run manually)
│
├── lib/
│   ├── auth/
│   │   ├── server.ts                   # createNeonAuth(...)
│   │   ├── client.ts                   # createAuthClient()
│   │   └── current-user.ts             # requireUser(): session -> {id,email,role}, throws 401
│   ├── authz/
│   │   ├── authorize.ts                # THE access decision: owner | admin | download | view | none
│   │   ├── policy.ts                   # which action needs which level
│   │   └── errors.ts                   # 401/403/404 error types -> HTTP mapping
│   ├── audit/
│   │   ├── record.ts                   # recordAudit(tx, {...}) inside the caller's transaction
│   │   ├── verify.ts                   # recompute hash chain, report first break
│   │   └── actions.ts                  # the allowed action names (enum)
│   ├── storage/
│   │   ├── s3.ts                       # S3 client for Neon Object Storage
│   │   └── files.ts                    # putObject / getObjectStream / deleteObject by random key
│   ├── realtime/
│   │   ├── server.ts                   # createRealtime(...) + seal helpers
│   │   └── queries.ts                  # live queries built from the verified user id only
│   ├── upload/
│   │   ├── limits.ts                   # streaming byte counter, 4 MB cap
│   │   └── types.ts                    # allowed MIME types, inline-safe types, magic-byte check
│   ├── validation/
│   │   └── schemas.ts                  # zod schemas for every endpoint
│   ├── http/
│   │   ├── respond.ts                  # consistent JSON errors, no stack traces
│   │   └── headers.ts                  # nosniff, CSP, Cache-Control: private, no-store
│   └── utils/
│       └── ids.ts                      # uuid validation
│
├── app/
│   ├── layout.tsx
│   ├── page.tsx                        # landing / redirect
│   ├── auth/
│   │   ├── sign-up/{page.tsx,actions.ts}
│   │   └── sign-in/{page.tsx,actions.ts}   # actions also write the audit `login` entry
│   ├── dashboard/
│   │   ├── layout.tsx
│   │   ├── page.tsx                    # overview
│   │   ├── my-documents/page.tsx       # documents I own (+ upload form)
│   │   ├── shared-with-me/page.tsx     # documents shared with me (live)
│   │   ├── documents/[id]/page.tsx     # detail: view/download, sharing panel (owner), trail
│   │   └── audit/page.tsx              # admin: global trail (live)
│   └── api/
│       ├── auth/[...path]/route.ts     # Neon Auth handler (wrapped to audit sign-ins)
│       ├── health/route.ts
│       ├── documents/
│       │   ├── route.ts                # GET list, POST upload
│       │   └── [id]/
│       │       ├── route.ts            # GET metadata, DELETE
│       │       ├── view/route.ts       # GET inline stream
│       │       ├── download/route.ts   # GET attachment stream
│       │       ├── audit/route.ts      # GET trail for this document
│       │       └── shares/
│       │           ├── route.ts        # GET list, POST grant
│       │           └── [shareId]/route.ts  # PATCH change level, DELETE revoke
│       ├── audit/
│       │   ├── route.ts                # GET global trail (admin)
│       │   └── verify/route.ts         # GET hash-chain verification (admin)
│       └── realtime/
│           ├── audit/route.ts          # POST -> sealed live query (audit trail)
│           └── shared/route.ts         # POST -> sealed live query (shared with me)
│
├── components/
│   ├── UploadForm.tsx
│   ├── DocumentTable.tsx
│   ├── SharePanel.tsx
│   ├── AuditTable.tsx                  # useLiveQuery with polling fallback
│   └── RealtimeProvider.tsx            # one client per app
│
├── tests/
│   ├── helpers/
│   │   ├── users.ts                    # create alice / bob / mallory / admin sessions
│   │   └── api.ts                      # call the real route handlers or deployed URL
│   ├── g1-no-unauthorised-access.test.ts
│   ├── g2-immediate-revoke.test.ts
│   ├── g3-permission-levels.test.ts
│   ├── g4-owner-only.test.ts
│   ├── g5-audit-integrity.test.ts      # exactly-one-entry, UPDATE/DELETE blocked, chain verifies, tamper detected
│   ├── upload-limits.test.ts
│   └── input-validation.test.ts
│
└── scripts/
    ├── tamper-check.ts                 # demo: try to edit audit rows, show it fails / chain breaks
    └── attack-own-app.ts               # scripted attacker session against the deployed URL
```

---

## 5. Build phases

Today is 7 December. The plan below fits four working days and leaves 10 December for freeze, deployment checks and documentation. **Commit after every step with a clear message; the history is read by the evaluators.** `PROMPTS.md` is updated as we go, not at the end.

### Phase 0 — Environment and accounts (Mon 7 Dec, ~2 h)
- Create the Neon project in **`aws-ap-southeast-1`** on **Postgres 18**; install the CLI; `neon login`; `neon init`.
- Declare auth, realtime and the storage bucket in `neon.ts`; run `neon deploy`; pull env vars with `neon env pull`.
- Create the private bucket. Confirm the exact S3 environment variable names and update `.env.example`.
- Scaffold Next.js, install packages, push an empty first commit to a **private** GitHub repo.
- Link Vercel; set `vercel.json` region to `sin1`; add the Vercel domain as a trusted origin (Auth) and allowed origin (Realtime).
- **Verify and note in PROMPTS.md:** the shape of the Better Auth user id, whether `auth.getSession()` exposes a session id, the Next.js version (`proxy.ts` vs `middleware.ts`), and the object-storage env names.
- Exit check: deployed "hello" page on Vercel, sign-up works on the live URL.

### Phase 1 — Database, migrations, append-only audit (Mon–Tue)
- Tables: `profiles`, `documents`, `shares`, `audit_log` (and `session_seen` if needed; see Phase 2). Full column design lands in plan v2.
- `audit_log`: `seq bigserial`, `prev_hash`, `entry_hash`, actor, action, document id, metadata `jsonb`, `created_at`. **No foreign keys.**
- Triggers: `BEFORE UPDATE OR DELETE` and `BEFORE TRUNCATE` raise an exception.
- Roles: create `trustvault_app` with `INSERT, SELECT` on `audit_log` only; runtime `DATABASE_URL` uses this role; migrations use the owner role.
- A SQL function computes `entry_hash = sha256(prev_hash || canonical row data)` under an advisory lock so concurrent inserts chain correctly.
- Leave RLS **off** on tables read by live queries (Realtime rejects tables with RLS).
- Tests written first: UPDATE and DELETE on `audit_log` fail even through the runtime role.

### Phase 2 — Authentication (Tue, ~3 h)
- `lib/auth/server.ts`, the `/api/auth/[...path]` handler, `proxy.ts` protecting `/dashboard/*`, sign-up and sign-in pages using server actions.
- `profiles` row is upserted on sign-up and sign-in (email, name), so sharing can look users up by email.
- **Audit `login` for every successful sign-in, including direct calls to the exposed Neon Auth endpoint.** Plan: wrap the catch-all handler and write the audit entry when a sign-in request succeeds. Fallback if the wrapper is unreliable: record a `login` the first time a session id is seen (`session_seen` with a unique session id).
- `requireUser()` returns `{ id, email, role }`; `role` is read from the DB (`profiles.role`), never from a cookie or token claim we do not control.

### Phase 3 — Authorisation core (Tue, ~3 h) — **the most important phase**
- Build `authorize(userId, documentId)` as one SQL query that returns `owner`, `admin`, `download`, `view` or `none`, based on `documents.owner_id`, the caller's role and `shares` rows where `revoked_at IS NULL` and the document is not deleted.
- `policy.ts` maps each operation to the minimum level: view, download, share, revoke, change level, delete, read trail.
- Missing document and no access both return `404` (no existence leak); insufficient level on a visible document returns `403`.
- Write the G1, G3 and G4 tests **before** wiring routes. Every route handler must call `authorize()` first. A lint-style test greps `app/api/documents/**` to confirm no handler skips it.

### Phase 4 — Upload and listing (Wed)
- `POST /api/documents`: multipart upload, streamed with a byte counter that aborts above 4 MB (never trust `Content-Length`), MIME allow-list plus magic-byte check, random object key, SHA-256 stored.
- In one DB transaction: insert the `documents` row and the `upload` audit entry. If storage fails, nothing is committed; if the DB commit fails, the orphan object is deleted.
- `GET /api/documents?scope=owned|shared` with pages for My Documents and Shared with me.

### Phase 5 — Share and revoke (Wed)
- Grant by the recipient's **email** (registered users only). One active grant per user per document; changing the level is a `PATCH`.
- Revoke sets `revoked_at` (and `revoked_by`); it does not delete, so history is preserved.
- Each of share and revoke writes exactly one audit entry in the same transaction.
- G2 test: grant, confirm access, revoke, then confirm every route returns `404` for that user at once, including the old direct download URL.

### Phase 6 — View and download (Wed–Thu)
- `GET /view` and `GET /download` call `authorize()` with the required level, write the `view` or `download` audit entry, then stream from the private bucket.
- Headers: `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition` as appropriate, restrictive CSP on inline responses.
- Known limit to record in THREATS.md: a stream that has already started cannot be cut off by a later revoke; with a 4 MB cap this window is a fraction of a second.

### Phase 7 — Audit views and verification (Thu)
- `GET /api/documents/:id/audit` for owners and admins; `GET /api/audit` for admins; `GET /api/audit/verify` recomputes the chain and reports the first break.
- Nothing in the app can edit or delete an audit entry: there is no such endpoint, and the DB would refuse it anyway.

### Phase 8 — Realtime UI (Thu)
- `POST /api/realtime/audit` and `POST /api/realtime/shared` authenticate the caller, build the query from the **session user id only**, seal it, and return it. Parameters are never taken from the request body.
- The client renews sealed queries before they expire (about 60 seconds) via a Route Handler, and does a full page load on any session change.
- The shared-with-me live query joins `shares` with `revoked_at IS NULL`, so a revoked document drops out of the list live.
- Polling fallback on the same endpoints if the subscription errors. The UI must work without Realtime.

### Phase 9 — Security hardening, THREATS.md, attack pass (Thu–Fri)
- Run `scripts/attack-own-app.ts` against the deployed URL: id guessing, direct API calls, view-to-download escalation, non-owner share/revoke/delete, replaying old URLs after revoke, malformed ids, oversized uploads, tampering with the audit table.
- Write `THREATS.md`: each way in, what stops it, and the exact test that proves it.
- Security headers, error responses with no stack traces or internal details, rate-limit sign-in attempts if time allows.

### Phase 10 — Deployment, docs, demo (Fri 11 Dec before 9:00 AM; aim to finish 10 Dec)
- Production deploy on Vercel; open the URL in a private window on another device.
- `README.md` with setup, test and demo steps; seed the admin; create demo users and documents.
- Fill the submission form (both links, six questions); tick **"I am done"**.
- Make the repo **public only after the deadline**, then add the link.
- Final check of `PROMPTS.md`: at least five dated entries, at least two about authorisation, access control or the audit trail, each with a commit link.

### Stretch — Encryption at rest (only if all phases pass)
- AES-256-GCM per file with a random 96-bit IV and auth tag, encrypted in memory before upload and decrypted when streamed. Key from `FILE_ENCRYPTION_KEY`. This is not graded, so it comes last.

### Daily rhythm
- Start of day: pull, run tests. End of day: commit, update `PROMPTS.md`, deploy.
- Each time the AI gives a wrong or unsafe suggestion about auth, access control or audit, write it down immediately with the fix and the commit.

---

## 6. Source links

**Hackathon**
- Instructions: https://hackathon.snovasys.com/event/5/instruction
- Event page: https://hackathon.snovasys.com/event/5

**Neon documentation used for this plan**
- Docs index: https://neon.com/docs
- Agent setup prompt (reference only): https://neon.com/prompts/agent-setup.md
- Managed Better Auth with Next.js (API methods): https://neon.com/docs/auth/quick-start/nextjs-api-only.md
- Object Storage overview: https://neon.com/docs/storage/overview.md
- Realtime overview: https://neon.com/docs/realtime/overview.md
- Realtime: defining and sealing queries: https://neon.com/docs/realtime/guides/queries
- Realtime agent skill: https://neon.com/docs/ai/skills/neon-realtime/SKILL.md
- Neon Functions overview (notes that functions do not host websites): https://neon.com/docs/compute/functions/overview.md
- Full backend quickstart (Next.js, Postgres, Object Storage): https://neon.com/docs/get-started/full-backend-quickstart

**Pages to read during Phase 0** (linked from the Neon docs index; not yet read in detail)
- Object Storage quickstart, buckets and objects: https://neon.com/docs/storage/get-started.md, https://neon.com/docs/storage/buckets.md, https://neon.com/docs/storage/objects.md
- Auth production checklist and trusted domains: https://neon.com/docs/auth/production-checklist.md
- Connecting Next.js to Neon: https://neon.com/docs/guides/nextjs.md
- Drizzle with Neon: https://neon.com/docs/guides/drizzle.md
- Realtime Next.js example: https://neon.com/docs/realtime/examples/nextjs.md

---

## 7. API routing and endpoints

### 7.1 Conventions

- Base path `/api`. JSON in and out except uploads (`multipart/form-data`) and file streams.
- **Every endpoint except `/api/health` and the Neon Auth handler requires a valid session.** No session returns `401`.
- Ids are UUIDs, validated with zod before any DB call; a malformed id returns `400`.
- The authenticated user always comes from the session on the server. No endpoint accepts `userId`, `ownerId` or `role` from the client.
- Error shape: `{ "error": { "code": "NOT_FOUND", "message": "Not found" } }`. No stack traces or SQL text.

| Status | Meaning here |
| --- | --- |
| `400` | Malformed id or body |
| `401` | No or invalid session |
| `403` | Document is visible to the caller but the level is not enough (for example a view-only user calling `/download`, or a non-owner who can view trying to share) |
| `404` | Document does not exist, is deleted, or the caller has no access at all (same response, so ids reveal nothing) |
| `409` | Conflict, for example an active grant already exists |
| `413` | Upload larger than 4 MB |
| `415` | File type not allowed |
| `422` | Valid JSON but invalid values (for example sharing with an unknown email) |

### 7.2 Authentication

| Method | Path | Who | What |
| --- | --- | --- | --- |
| `ANY` | `/api/auth/[...path]` | Public | Neon Managed Better Auth handler (sign-up, sign-in, sign-out, session). Wrapped so a successful sign-in writes the `login` audit entry. |

Sign-up and sign-in pages use server actions (`signUpWithEmail`, `signInWithEmail`) and are not separate REST endpoints.

### 7.3 Documents

| Method | Path | Required level | Audit action | What |
| --- | --- | --- | --- | --- |
| `GET` | `/api/documents?scope=owned\|shared` | Signed in | none | List documents I own, or documents shared with me (active grants only) |
| `POST` | `/api/documents` | Signed in | `upload` | Upload one file (max 4 MB). Private by default: only the owner can reach it |
| `GET` | `/api/documents/:id` | view or higher | none | Metadata (name, size, type, owner, my level) |
| `GET` | `/api/documents/:id/view` | view or higher | `view` | Stream inline (safe types only) |
| `GET` | `/api/documents/:id/download` | **download** or owner/admin | `download` | Stream as attachment |
| `DELETE` | `/api/documents/:id` | owner or admin | `delete` | Soft-delete and remove the stored object |

### 7.4 Sharing

| Method | Path | Required level | Audit action | What |
| --- | --- | --- | --- | --- |
| `GET` | `/api/documents/:id/shares` | owner or admin | none | List active (and optionally revoked) grants |
| `POST` | `/api/documents/:id/shares` | owner or admin | `share` | Body `{ "email": "...", "permission": "view" \| "download" }` |
| `PATCH` | `/api/documents/:id/shares/:shareId` | owner or admin | `share` (metadata notes the change) | Body `{ "permission": "view" \| "download" }` |
| `DELETE` | `/api/documents/:id/shares/:shareId` | owner or admin | `revoke` | Revoke immediately. Every path for that user is refused from this moment |

### 7.5 Audit trail

| Method | Path | Who | What |
| --- | --- | --- | --- |
| `GET` | `/api/documents/:id/audit` | Owner or admin | Trail for one document (read-only, paged) |
| `GET` | `/api/audit` | Admin | Global trail, including login events (read-only, paged, filterable) |
| `GET` | `/api/audit/verify` | Admin | Recompute the hash chain; returns `{ ok: true }` or the first broken `seq` |

There are **no** `POST`, `PUT`, `PATCH` or `DELETE` routes for the audit log, and the database blocks them as well.

### 7.6 Realtime (UI convenience only)

| Method | Path | Who | What |
| --- | --- | --- | --- |
| `POST` | `/api/realtime/audit` | Owner (own documents) or admin (all) | Returns a sealed live query; also used to renew it |
| `POST` | `/api/realtime/shared` | Signed in | Returns a sealed live query for my active shared-with-me list |

The request body is empty or contains only a validated page size. The user id inside the sealed query always comes from the session. Sealed queries are bearer tokens: sent over HTTPS only, never put in URLs or logs, never stored in the browser.

### 7.7 Utility

| Method | Path | Who | What |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "ok": true }` plus a DB ping, with no internal details |

### 7.8 Pages (for reference)

| Route | Purpose |
| --- | --- |
| `/auth/sign-up`, `/auth/sign-in` | Account pages |
| `/dashboard` | Overview |
| `/dashboard/my-documents` | Owned documents and upload |
| `/dashboard/shared-with-me` | Shared with me (live) |
| `/dashboard/documents/[id]` | Detail, sharing panel (owner only), trail |
| `/dashboard/audit` | Admin global trail (live) |

Page-level guards are for usability only. The API checks above are the real access control.

---

## 8. Definition of done (before submitting)

- [ ] G1: a second user cannot reach any document by id, URL or direct API call (tests prove it)
- [ ] G2: after revoke, view, download and every earlier URL return `404` immediately
- [ ] G3: a view-only user gets `403` on `/download`
- [ ] G4: non-owners get `403` or `404` on share, revoke, change level and delete
- [ ] G5: every listed action writes exactly one entry; UPDATE and DELETE on `audit_log` fail; `/api/audit/verify` passes, and fails when a row is tampered with in a test branch
- [ ] Deployed on Vercel (Singapore) and reachable in a private window on another device
- [ ] `THREATS.md`, `PROMPTS.md` (5+ dated entries, 2+ on authz or audit), `README.md` complete
- [ ] Private repo with real commit history; public only after the deadline
- [ ] Submission form saved and "I am done" ticked before **11 Dec 2026, 9:00 AM**

---

*Next (v2): column-level schema and SQL for the migrations, the exact `authorize()` query, the audit hash-chain function, the THREATS.md table, and the test matrix.*
