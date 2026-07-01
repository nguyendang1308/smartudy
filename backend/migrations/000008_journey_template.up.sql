-- 000008_journey_template (up)
-- Structured TOEIC journey template support:
--   1. Extend journey_nodes.node_type CHECK to allow 'reward' nodes.
--   2. Add journey_nodes.topic so each node carries the chapter theme used as
--      the generation topic by the lesson flow (content stays lazily generated).

ALTER TABLE journey_nodes DROP CONSTRAINT IF EXISTS journey_nodes_type_check;
ALTER TABLE journey_nodes
  ADD CONSTRAINT journey_nodes_type_check
  CHECK (node_type IN ('lesson','checkpoint','boss','reward'));

ALTER TABLE journey_nodes ADD COLUMN IF NOT EXISTS topic text;
