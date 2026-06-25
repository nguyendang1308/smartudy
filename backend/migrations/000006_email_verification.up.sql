-- 000006_email_verification (up)
-- Email verification state on users + OTP codes for register/login flows.

-- users: verification flags -------------------------------------------------
ALTER TABLE users
  ADD COLUMN email_verified    boolean     NOT NULL DEFAULT false,
  ADD COLUMN email_verified_at timestamptz;

-- email_otps ----------------------------------------------------------------
-- Stores only a HASH of the 6-digit code, never the raw value.
CREATE TABLE email_otps (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   text NOT NULL,
  purpose     text NOT NULL DEFAULT 'register',
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  attempts    int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_email_otps_user_purpose ON email_otps(user_id, purpose);
-- fast lookup of the latest live code for a user+purpose
CREATE INDEX idx_email_otps_live ON email_otps(user_id, purpose, created_at DESC)
  WHERE consumed_at IS NULL;
