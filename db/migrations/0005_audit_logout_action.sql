-- Allow explicit 'logout' events in the append-only audit_log table.

ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_action_check;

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
