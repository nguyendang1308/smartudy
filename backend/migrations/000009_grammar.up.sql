-- 000009_grammar (up)
-- Adds the TOEIC grammar/vocabulary skill (Part 5/6) + a `part` column on
-- journey_nodes so a grammar node knows which part to generate.

-- New skill: grammar (active so it's picked up by the journey builder + progress).
INSERT INTO skills (code, name, active) VALUES ('grammar', 'Ngữ pháp', true)
ON CONFLICT (code) DO NOTHING;

-- Part is NULL for reading/listening/checkpoint/boss/reward nodes; 5 or 6 for
-- grammar nodes (Incomplete Sentences vs Text Completion).
ALTER TABLE journey_nodes ADD COLUMN IF NOT EXISTS part smallint
  CONSTRAINT journey_nodes_part_check CHECK (part IS NULL OR part IN (5, 6));
