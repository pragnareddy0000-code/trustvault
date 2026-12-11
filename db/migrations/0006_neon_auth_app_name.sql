-- Update Neon Auth's stored application name from 'my-first-project' to 'Trust Vault'
-- when neon_auth.project_config exists and is writable by the migration role.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'neon_auth'
      AND table_name = 'project_config'
      AND column_name = 'name'
  ) THEN
    UPDATE neon_auth.project_config
    SET name = 'Trust Vault'
    WHERE name IS DISTINCT FROM 'Trust Vault';
  END IF;
EXCEPTION
  WHEN insufficient_privilege OR undefined_table OR undefined_column THEN
    NULL;
END
$$;
