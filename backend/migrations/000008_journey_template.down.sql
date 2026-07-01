-- 000008_journey_template (down)

ALTER TABLE journey_nodes DROP COLUMN IF EXISTS topic;

ALTER TABLE journey_nodes DROP CONSTRAINT IF EXISTS journey_nodes_type_check;
ALTER TABLE journey_nodes
  ADD CONSTRAINT journey_nodes_type_check
  CHECK (node_type IN ('lesson','checkpoint','boss'));
