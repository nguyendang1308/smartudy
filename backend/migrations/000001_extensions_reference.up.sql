-- 000001_extensions_reference (up)
-- Extensions, shared trigger, and reference / lookup tables.

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS citext;     -- case-insensitive text (emails, ...)

-- Reusable trigger to keep updated_at fresh on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- languages -----------------------------------------------------------------
CREATE TABLE languages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_languages_updated_at BEFORE UPDATE ON languages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- certificates --------------------------------------------------------------
CREATE TABLE certificates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  name        text NOT NULL,
  language_id uuid NOT NULL REFERENCES languages(id) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_certificates_language_id ON certificates(language_id);
CREATE TRIGGER trg_certificates_updated_at BEFORE UPDATE ON certificates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- skills --------------------------------------------------------------------
CREATE TABLE skills (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,
  name       text NOT NULL,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_skills_updated_at BEFORE UPDATE ON skills
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- toeic_bands ---------------------------------------------------------------
CREATE TABLE toeic_bands (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_score  int NOT NULL,
  max_score  int NOT NULL,
  level_code text NOT NULL UNIQUE,
  cefr       text,
  label      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT toeic_bands_score_range CHECK (max_score >= min_score)
);
CREATE TRIGGER trg_toeic_bands_updated_at BEFORE UPDATE ON toeic_bands
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ai_companions -------------------------------------------------------------
CREATE TABLE ai_companions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE,
  name             text NOT NULL,
  persona          text,
  voice_profile    jsonb,
  avatar_url       text,
  specialty_topics text[],
  sort_order       int NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_ai_companions_updated_at BEFORE UPDATE ON ai_companions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
