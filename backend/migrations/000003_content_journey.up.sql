-- 000003_content_journey (up)
-- AI-generated content cache + the learning journey structure.

-- generated_contents --------------------------------------------------------
-- content_hash UNIQUE de-duplicates / caches generated items.
CREATE TABLE generated_contents (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id uuid NOT NULL REFERENCES certificates(id) ON DELETE RESTRICT,
  skill_id       uuid NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
  language_id    uuid NOT NULL REFERENCES languages(id) ON DELETE RESTRICT,
  level_range    text,
  topic          text,
  content        jsonb NOT NULL,
  content_hash   text NOT NULL UNIQUE,
  audio_url      text,
  status         text NOT NULL DEFAULT 'ready',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_generated_contents_skill_level ON generated_contents(skill_id, level_range);
CREATE INDEX idx_generated_contents_certificate_id ON generated_contents(certificate_id);
CREATE INDEX idx_generated_contents_language_id ON generated_contents(language_id);
CREATE TRIGGER trg_generated_contents_updated_at BEFORE UPDATE ON generated_contents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- journey_units -------------------------------------------------------------
CREATE TABLE journey_units (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_id uuid NOT NULL REFERENCES certificates(id) ON DELETE CASCADE,
  order_index    int NOT NULL,
  title          text NOT NULL,
  level_range    text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_journey_units_cert_order UNIQUE (certificate_id, order_index)
);
CREATE INDEX idx_journey_units_certificate_id ON journey_units(certificate_id);
CREATE TRIGGER trg_journey_units_updated_at BEFORE UPDATE ON journey_units
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- journey_nodes -------------------------------------------------------------
-- skill/content nullable so checkpoint/boss nodes need neither.
CREATE TABLE journey_nodes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id     uuid NOT NULL REFERENCES journey_units(id) ON DELETE CASCADE,
  order_index int NOT NULL,
  skill_id    uuid REFERENCES skills(id) ON DELETE RESTRICT,
  content_id  uuid REFERENCES generated_contents(id) ON DELETE SET NULL,
  node_type   text NOT NULL DEFAULT 'lesson',
  title       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT journey_nodes_type_check CHECK (node_type IN ('lesson','checkpoint','boss')),
  CONSTRAINT uq_journey_nodes_unit_order UNIQUE (unit_id, order_index)
);
CREATE INDEX idx_journey_nodes_unit_id ON journey_nodes(unit_id);
CREATE INDEX idx_journey_nodes_skill_id ON journey_nodes(skill_id);
CREATE INDEX idx_journey_nodes_content_id ON journey_nodes(content_id);
CREATE TRIGGER trg_journey_nodes_updated_at BEFORE UPDATE ON journey_nodes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
