-- 0000_init.sql: Core TrustVault schema (Postgres 18) + safe merge with pre-existing tables

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'full_name'
  ) THEN
    EXECUTE 'UPDATE profiles SET name = COALESCE(name, full_name) WHERE name IS NULL';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL REFERENCES profiles(id),
  title TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 4194304),
  sha256 TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  deleted_at TIMESTAMPTZ,
  deleted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE documents ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS original_filename TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS mime_type TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS size_bytes INTEGER;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS sha256 TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS object_key TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS deleted_by TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Safely backfill object_key and metadata columns from any pre-existing schema without losing rows
DO $$
DECLARE
  legacy_col TEXT;
BEGIN
  FOREACH legacy_col IN ARRAY ARRAY['storage_key', 's3_key', 'file_key', 'blob_key', 'key', 'object_path', 'file_path', 'path']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = legacy_col
    ) THEN
      EXECUTE format('UPDATE documents SET object_key = COALESCE(object_key, %I::text) WHERE object_key IS NULL', legacy_col);
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'filename'
  ) THEN
    EXECUTE 'UPDATE documents SET original_filename = COALESCE(original_filename, filename), title = COALESCE(title, filename) WHERE original_filename IS NULL OR title IS NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'content_type'
  ) THEN
    EXECUTE 'UPDATE documents SET mime_type = COALESCE(mime_type, content_type) WHERE mime_type IS NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'documents' AND column_name = 'size'
  ) THEN
    EXECUTE 'UPDATE documents SET size_bytes = COALESCE(size_bytes, size) WHERE size_bytes IS NULL';
  END IF;

  UPDATE documents
     SET object_key = COALESCE(object_key, 'legacy/' || id::text),
         original_filename = COALESCE(original_filename, title, 'document'),
         title = COALESCE(title, original_filename, 'Untitled document'),
         mime_type = COALESCE(mime_type, 'application/octet-stream'),
         size_bytes = COALESCE(size_bytes, 1),
         sha256 = COALESCE(sha256, repeat('0', 64))
   WHERE object_key IS NULL
      OR original_filename IS NULL
      OR title IS NULL
      OR mime_type IS NULL
      OR size_bytes IS NULL
      OR sha256 IS NULL;
END
$$;

ALTER TABLE documents ALTER COLUMN title SET NOT NULL;
ALTER TABLE documents ALTER COLUMN original_filename SET NOT NULL;
ALTER TABLE documents ALTER COLUMN mime_type SET NOT NULL;
ALTER TABLE documents ALTER COLUMN size_bytes SET NOT NULL;
ALTER TABLE documents ALTER COLUMN sha256 SET NOT NULL;
ALTER TABLE documents ALTER COLUMN object_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS documents_object_key_unique_idx
  ON documents (object_key);

CREATE INDEX IF NOT EXISTS documents_owner_active_idx
  ON documents (owner_id, deleted_at);

CREATE TABLE IF NOT EXISTS shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id),
  grantee_id TEXT NOT NULL REFERENCES profiles(id),
  permission TEXT NOT NULL CHECK (permission IN ('view', 'view_once', 'download')),
  granted_by TEXT NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  revoked_by TEXT
);

DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'public.shares'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%permission%'
  LOOP
    EXECUTE format('ALTER TABLE shares DROP CONSTRAINT %I', con.conname);
  END LOOP;

  ALTER TABLE shares
    ADD CONSTRAINT shares_permission_check
    CHECK (permission IN ('view', 'view_once', 'download'));
END
$$;

ALTER TABLE shares ADD COLUMN IF NOT EXISTS grantee_id TEXT;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS permission TEXT;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS granted_by TEXT;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE shares ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE shares ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;
ALTER TABLE shares ADD COLUMN IF NOT EXISTS revoked_by TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'shares' AND column_name = 'user_id'
  ) THEN
    EXECUTE 'UPDATE shares SET grantee_id = COALESCE(grantee_id, user_id::text) WHERE grantee_id IS NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'shares' AND column_name = 'recipient_id'
  ) THEN
    EXECUTE 'UPDATE shares SET grantee_id = COALESCE(grantee_id, recipient_id::text) WHERE grantee_id IS NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'shares' AND column_name = 'level'
  ) THEN
    EXECUTE 'UPDATE shares SET permission = COALESCE(permission, level) WHERE permission IS NULL';
  END IF;

  UPDATE shares s
     SET granted_by = d.owner_id
    FROM documents d
   WHERE s.document_id = d.id
     AND s.granted_by IS NULL;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS shares_active_unique_idx
  ON shares (document_id, grantee_id)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS shares_grantee_active_idx
  ON shares (grantee_id, revoked_at);

-- audit_log intentionally has NO foreign keys so cascading deletes or
-- ON DELETE SET NULL can never attempt an UPDATE on this append-only table.
CREATE TABLE IF NOT EXISTS audit_log (
  seq BIGSERIAL PRIMARY KEY,
  id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  actor_id TEXT,
  actor_email TEXT,
  action TEXT NOT NULL CHECK (
    action IN (
      'login',
      'login_failed',
      'upload',
      'view',
      'download',
      'share',
      'revoke',
      'delete',
      'access_denied'
    )
  ),
  document_id UUID,
  share_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash TEXT NOT NULL DEFAULT '',
  entry_hash TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS seq BIGSERIAL;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS actor_id TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS actor_email TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS action TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS document_id UUID;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS share_id UUID;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS prev_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS entry_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS audit_log_document_seq_idx
  ON audit_log (document_id, seq);

CREATE INDEX IF NOT EXISTS audit_log_action_seq_idx
  ON audit_log (action, seq);

CREATE TABLE IF NOT EXISTS session_seen (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Drop NOT NULL constraints on any extra legacy columns (e.g. documents.storage_key)
-- that are not in the current Drizzle schema so new inserts never fail with 23502,
-- while keeping all existing column data intact.
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT table_name, column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND is_nullable = 'NO'
       AND (
         (table_name = 'profiles' AND column_name NOT IN ('id', 'email', 'name', 'role', 'created_at', 'updated_at'))
         OR (table_name = 'documents' AND column_name NOT IN ('id', 'owner_id', 'title', 'original_filename', 'mime_type', 'size_bytes', 'sha256', 'object_key', 'deleted_at', 'deleted_by', 'created_at'))
         OR (table_name = 'shares' AND column_name NOT IN ('id', 'document_id', 'grantee_id', 'permission', 'granted_by', 'created_at', 'updated_at', 'revoked_at', 'revoked_by'))
         OR (table_name = 'audit_log' AND column_name NOT IN ('seq', 'id', 'actor_id', 'actor_email', 'action', 'document_id', 'share_id', 'metadata', 'prev_hash', 'entry_hash', 'created_at'))
       )
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL', rec.table_name, rec.column_name);
  END LOOP;
END
$$;
