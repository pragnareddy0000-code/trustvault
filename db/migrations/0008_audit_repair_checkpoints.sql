-- Allow 'audit_repaired' entries and record append-only integrity checkpoints
-- without relaxing audit_log immutability triggers.

DO $$
DECLARE
  con RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'public.audit_log'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%audit_repaired%'
  ) THEN
    FOR con IN
      SELECT conname
        FROM pg_constraint
       WHERE conrelid = 'public.audit_log'::regclass
         AND contype = 'c'
         AND pg_get_constraintdef(oid) LIKE '%action%'
    LOOP
      EXECUTE format('ALTER TABLE audit_log DROP CONSTRAINT %I', con.conname);
    END LOOP;

    ALTER TABLE audit_log
      ADD CONSTRAINT audit_log_action_check CHECK (
        action IN (
          'login',
          'logout',
          'login_failed',
          'upload',
          'view',
          'download',
          'share',
          'revoke',
          'delete',
          'access_denied',
          'password_changed',
          'sessions_revoked',
          'audit_repaired'
        )
      );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS audit_checkpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anchored_seq BIGINT NOT NULL,
  anchored_hash TEXT NOT NULL,
  previous_broken_seq BIGINT,
  previous_reason TEXT,
  repaired_by_id TEXT REFERENCES profiles(id),
  repaired_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'trustvault_app') THEN
    GRANT SELECT, INSERT ON audit_checkpoints TO trustvault_app;
  END IF;
END
$$;
