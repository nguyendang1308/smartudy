-- 000006_email_verification (down)

DROP TABLE IF EXISTS email_otps;

ALTER TABLE users
  DROP COLUMN IF EXISTS email_verified_at,
  DROP COLUMN IF EXISTS email_verified;
