-- seed/admin.sql: Promote an existing registered user to admin (run manually via MIGRATION_DATABASE_URL)
-- Usage: replace the email below and execute against the target Neon branch.

UPDATE profiles
   SET role = 'admin',
       updated_at = now()
 WHERE lower(email) = lower('admin@trustvault.example');

