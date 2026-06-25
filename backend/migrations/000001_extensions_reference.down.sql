-- 000001_extensions_reference (down)
DROP TABLE IF EXISTS ai_companions;
DROP TABLE IF EXISTS toeic_bands;
DROP TABLE IF EXISTS skills;
DROP TABLE IF EXISTS certificates;
DROP TABLE IF EXISTS languages;

DROP FUNCTION IF EXISTS set_updated_at();

DROP EXTENSION IF EXISTS citext;
DROP EXTENSION IF EXISTS pgcrypto;
