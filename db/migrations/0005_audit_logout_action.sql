-- Allow explicit 'logout' events in the append-only audit_log table
-- without downgrading constraints applied by later migrations.

DO $$
DECLARE
  con RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'public.audit_log'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%logout%'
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
          'sessions_revoked'
        )
      );
  END IF;
END
$$;
