-- 000010_mock_tests (up)
-- Phase 1 data foundation for the TOEIC L&R full mock test:
--   * mock_tests: one attempt at a full/short test (sections + server-side answers
--     in `payload`, scored result in `result`).
--   * generated_contents: tag existing items so the exam bank can reuse the cache
--     instead of a separate item table.
--
-- NOTE: migration 000009 added `part` to journey_nodes only. generated_contents
-- did NOT have `part`, so we add it here (needed to pick exam items by TOEIC part).

-- 1a. mock_tests ------------------------------------------------------------
CREATE TABLE mock_tests (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preset         text NOT NULL DEFAULT 'full',
  status         text NOT NULL DEFAULT 'in_progress',
  payload        jsonb NOT NULL,             -- sections + item refs + server-side answers
  started_at     timestamptz NOT NULL DEFAULT now(),
  time_limit_sec int NOT NULL,
  deadline_at    timestamptz NOT NULL,
  submitted_at   timestamptz,
  result         jsonb,                       -- {raw_*, scaled_*, total, per_part[], duration_sec}
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mock_tests_status_check
    CHECK (status IN ('in_progress', 'submitted', 'expired'))
);

CREATE INDEX idx_mock_tests_user_created ON mock_tests(user_id, created_at DESC);

-- 1b. Tag the item bank on generated_contents (reuse the cache table) --------
ALTER TABLE generated_contents
  ADD COLUMN IF NOT EXISTS part smallint
    CONSTRAINT generated_contents_part_check CHECK (part IS NULL OR part BETWEEN 1 AND 7),
  ADD COLUMN IF NOT EXISTS group_key text,            -- groups items sharing one audio/passage (P3/P4/P6/P7)
  ADD COLUMN IF NOT EXISTS is_exam_item boolean NOT NULL DEFAULT false;

-- Fast item pickup for exam assembly: filter by skill + part + band, exam items only.
CREATE INDEX idx_generated_contents_exam
  ON generated_contents(skill_id, part, level_range)
  WHERE is_exam_item;
