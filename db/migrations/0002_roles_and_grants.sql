-- 0002_roles_and_grants.sql: Least-privilege runtime role for TrustVault

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'trustvault_app') THEN
    CREATE ROLE trustvault_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO trustvault_app;

-- Application tables
GRANT SELECT, INSERT, UPDATE ON profiles TO trustvault_app;
GRANT SELECT, INSERT, UPDATE ON documents TO trustvault_app;
GRANT SELECT, INSERT, UPDATE ON shares TO trustvault_app;
GRANT SELECT, INSERT ON session_seen TO trustvault_app;

-- Append-only audit log: SELECT and INSERT only, never UPDATE/DELETE/TRUNCATE
REVOKE ALL ON audit_log FROM PUBLIC;
REVOKE ALL ON audit_log FROM trustvault_app;
GRANT SELECT, INSERT ON audit_log TO trustvault_app;
GRANT USAGE, SELECT ON SEQUENCE audit_log_seq_seq TO trustvault_app;

-- Note for Neon deployment:
-- Create a login role in Neon Console (or with password via psql), e.g.:
--   CREATE ROLE trustvault_runtime LOGIN PASSWORD '<strong-random-password>';
--   GRANT trustvault_app TO trustvault_runtime;
-- Use that role's connection string as DATABASE_URL on Vercel.

