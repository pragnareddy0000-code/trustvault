-- Stores encrypted temporary credentials for in-progress email-verified signups
-- until the user completes password creation.

CREATE TABLE IF NOT EXISTS pending_signups (
  email TEXT PRIMARY KEY,
  encrypted_payload TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON pending_signups TO trustvault_app;
