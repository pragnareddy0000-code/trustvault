-- 0003_share_expiry.sql: Optional share expiration enforced by DB clock (now())

ALTER TABLE shares
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'public.shares'::regclass
       AND conname = 'shares_expires_at_after_created_at'
  ) THEN
    ALTER TABLE shares DROP CONSTRAINT shares_expires_at_after_created_at;
  END IF;

  ALTER TABLE shares
    ADD CONSTRAINT shares_expires_at_after_created_at
    CHECK (expires_at IS NULL OR expires_at > created_at);
END
$$;

-- Note: Keep shares_active_unique_idx on (document_id, grantee_id) WHERE revoked_at IS NULL.
-- Do NOT put now() in a partial index predicate (now() is STABLE, not IMMUTABLE).
CREATE INDEX IF NOT EXISTS shares_doc_grantee_active_expiry_idx
  ON shares (document_id, grantee_id, revoked_at, expires_at);
