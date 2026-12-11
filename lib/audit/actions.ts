export const AUDIT_ACTIONS = [
  "login",
  "logout",
  "login_failed",
  "upload",
  "view",
  "download",
  "share",
  "revoke",
  "delete",
  "access_denied",
  "password_changed",
  "sessions_revoked",
  "audit_repaired",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];
