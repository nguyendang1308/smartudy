-- 000004_attempts_gamification (up)
-- Per-user progress, attempts, stats, quests, badges.

-- user_node_progress --------------------------------------------------------
CREATE TABLE user_node_progress (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  node_id      uuid NOT NULL REFERENCES journey_nodes(id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'locked',
  stars        smallint,
  score        numeric,
  completed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_node_progress_status_check CHECK (status IN ('locked','active','done')),
  CONSTRAINT user_node_progress_stars_range CHECK (stars IS NULL OR stars BETWEEN 0 AND 3),
  CONSTRAINT uq_user_node_progress UNIQUE (user_id, node_id)
);
CREATE INDEX idx_user_node_progress_user_id ON user_node_progress(user_id);
CREATE INDEX idx_user_node_progress_node_id ON user_node_progress(node_id);
CREATE TRIGGER trg_user_node_progress_updated_at BEFORE UPDATE ON user_node_progress
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- user_attempts -------------------------------------------------------------
-- content_id RESTRICT so attempt history isn't lost if content is deleted.
CREATE TABLE user_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_id   uuid NOT NULL REFERENCES generated_contents(id) ON DELETE RESTRICT,
  node_id      uuid REFERENCES journey_nodes(id) ON DELETE SET NULL,
  answers      jsonb,
  correct      int,
  total        int,
  score        numeric,
  duration_sec int,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_attempts_user_id ON user_attempts(user_id);
CREATE INDEX idx_user_attempts_content_id ON user_attempts(content_id);
CREATE INDEX idx_user_attempts_node_id ON user_attempts(node_id);

-- user_stats ----------------------------------------------------------------
CREATE TABLE user_stats (
  user_id          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp               int NOT NULL DEFAULT 0,
  level            int NOT NULL DEFAULT 1,
  streak           int NOT NULL DEFAULT 0,
  longest_streak   int NOT NULL DEFAULT 0,
  last_active_date date,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_user_stats_updated_at BEFORE UPDATE ON user_stats
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- quests --------------------------------------------------------------------
CREATE TABLE quests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  title       text NOT NULL,
  description text,
  type        text,
  target      int,
  reward_xp   int,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_quests_updated_at BEFORE UPDATE ON quests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- user_quests ---------------------------------------------------------------
CREATE TABLE user_quests (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id   uuid NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  for_date   date NOT NULL,
  progress   int NOT NULL DEFAULT 0,
  completed  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_quests UNIQUE (user_id, quest_id, for_date)
);
CREATE INDEX idx_user_quests_user_id ON user_quests(user_id);
CREATE INDEX idx_user_quests_for_date ON user_quests(for_date);
CREATE TRIGGER trg_user_quests_updated_at BEFORE UPDATE ON user_quests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- badges --------------------------------------------------------------------
CREATE TABLE badges (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE,
  title       text NOT NULL,
  description text,
  icon        text,
  criteria    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_badges_updated_at BEFORE UPDATE ON badges
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- user_badges ---------------------------------------------------------------
CREATE TABLE user_badges (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_id  uuid NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  earned_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_badges UNIQUE (user_id, badge_id)
);
CREATE INDEX idx_user_badges_user_id ON user_badges(user_id);
