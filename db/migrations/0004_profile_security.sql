-- 0004_profile_security.sql: Extra audit actions (password_changed, sessions_revoked)
-- and SQL-backed rate limiting table for failed password change attempts.

DO $$
DECLARE
  con RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'public.audit_log'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%sessions_revoked%'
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
      ADD CONSTRAINT audit_log_action_check
      CHECK (
        action IN (
          'login',
          'login_failed',
          'upload',
          'view',
          'download',
          'share',
          'revoke',
          'delete',
          'access_denied',
          'password_changed',
          'sessions_revoked'
        )
      );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS password_change_attempts (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id),
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS password_change_attempts_user_time_idx
  ON password_change_attempts (user_id, attempted_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'trustvault_app') THEN
    GRANT SELECT, INSERT ON password_change_attempts TO trustvault_app;
    GRANT USAGE, SELECT ON SEQUENCE password_change_attempts_id_seq TO trustvault_app;
  END IF;
END
$$;
