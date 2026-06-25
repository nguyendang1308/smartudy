-- 000002_users_onboarding (up)
-- Accounts, profile, and onboarding inputs.

-- users ---------------------------------------------------------------------
CREATE TABLE users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          citext NOT NULL UNIQUE,
  password_hash  text,
  name           text NOT NULL,
  avatar_url     text,
  oauth_provider text,
  oauth_id       text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
-- one account per (provider, external id)
CREATE UNIQUE INDEX uq_users_oauth ON users(oauth_provider, oauth_id)
  WHERE oauth_provider IS NOT NULL AND oauth_id IS NOT NULL;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- user_profiles -------------------------------------------------------------
-- target_*/companion nullable so a profile can exist mid-onboarding.
CREATE TABLE user_profiles (
  user_id               uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target_language_id    uuid REFERENCES languages(id) ON DELETE RESTRICT,
  target_certificate_id uuid REFERENCES certificates(id) ON DELETE RESTRICT,
  cert_mode             smallint NOT NULL DEFAULT 0,
  current_band          text,
  companion_id          uuid REFERENCES ai_companions(id) ON DELETE SET NULL,
  native_lang           text NOT NULL DEFAULT 'vi',
  onboarded             boolean NOT NULL DEFAULT false,
  daily_goal_min        int NOT NULL DEFAULT 10,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_profiles_target_language_id ON user_profiles(target_language_id);
CREATE INDEX idx_user_profiles_target_certificate_id ON user_profiles(target_certificate_id);
CREATE INDEX idx_user_profiles_companion_id ON user_profiles(companion_id);
CREATE TRIGGER trg_user_profiles_updated_at BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- self_assessments ----------------------------------------------------------
CREATE TABLE self_assessments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id   uuid NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
  score      smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT self_assessments_score_range CHECK (score BETWEEN 0 AND 5)
);
CREATE INDEX idx_self_assessments_user_id ON self_assessments(user_id);
CREATE INDEX idx_self_assessments_skill_id ON self_assessments(skill_id);

-- placement_tests -----------------------------------------------------------
CREATE TABLE placement_tests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload     jsonb,
  result_band text,
  score       numeric,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_placement_tests_user_id ON placement_tests(user_id);
