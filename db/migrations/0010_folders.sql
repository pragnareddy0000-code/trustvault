-- 0010_folders.sql: User-owned folders for organizing documents in My Documents

CREATE TABLE IF NOT EXISTS folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL REFERENCES profiles(id),
  parent_id UUID REFERENCES folders(id),
  name TEXT NOT NULL,
  deleted_at TIMESTAMPTZ,
  deleted_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS folders_owner_parent_active_idx
  ON folders (owner_id, parent_id, deleted_at);

CREATE UNIQUE INDEX IF NOT EXISTS folders_owner_root_name_unique_idx
  ON folders (owner_id, lower(name))
  WHERE parent_id IS NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS folders_owner_parent_name_unique_idx
  ON folders (owner_id, parent_id, lower(name))
  WHERE parent_id IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS folder_id UUID REFERENCES folders(id);

CREATE INDEX IF NOT EXISTS documents_owner_folder_active_idx
  ON documents (owner_id, folder_id, deleted_at);

GRANT SELECT, INSERT, UPDATE ON folders TO trustvault_app;
