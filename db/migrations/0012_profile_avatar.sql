-- 0012_profile_avatar.sql: Persist user profile photos in Postgres across browsers

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS avatar_data_url TEXT NULL;
