-- 000010_mock_tests (down)
DROP INDEX IF EXISTS idx_generated_contents_exam;
ALTER TABLE generated_contents
  DROP COLUMN IF EXISTS is_exam_item,
  DROP COLUMN IF EXISTS group_key,
  DROP CONSTRAINT IF EXISTS generated_contents_part_check;
ALTER TABLE generated_contents
  DROP COLUMN IF EXISTS part;

DROP TABLE IF EXISTS mock_tests;
