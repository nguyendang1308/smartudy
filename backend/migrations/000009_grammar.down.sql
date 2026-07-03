-- 000009_grammar (down)
ALTER TABLE journey_nodes DROP CONSTRAINT IF EXISTS journey_nodes_part_check;
ALTER TABLE journey_nodes DROP COLUMN IF EXISTS part;
-- Remove the grammar skill only if nothing references it (best-effort in dev).
DELETE FROM skills WHERE code = 'grammar'
  AND NOT EXISTS (SELECT 1 FROM journey_nodes n WHERE n.skill_id = skills.id)
  AND NOT EXISTS (SELECT 1 FROM generated_contents c WHERE c.skill_id = skills.id);
