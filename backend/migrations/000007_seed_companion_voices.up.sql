-- Seed voice_profile (jsonb {engine, voice, lang, speed}) for the 5 onboarding
-- companions. The rows themselves are created in 000005_seed; here we only
-- UPDATE by slug, so this is idempotent (re-running re-sets the same JSON) and
-- never inserts duplicates. If a slug doesn't exist yet the UPDATE is a no-op.
--
-- Voice naming follows the TTS service convention (a*/af/am = American,
-- b*/bf/bm = British); lang "a" = American English, "b" = British English.

UPDATE ai_companions SET voice_profile = '{"engine":"kokoro","voice":"af_heart","lang":"a","speed":1.0}'::jsonb  WHERE slug = 'luna';
UPDATE ai_companions SET voice_profile = '{"engine":"kokoro","voice":"am_puck","lang":"a","speed":1.05}'::jsonb WHERE slug = 'kai';
UPDATE ai_companions SET voice_profile = '{"engine":"kokoro","voice":"bf_emma","lang":"b","speed":1.0}'::jsonb  WHERE slug = 'anna';
UPDATE ai_companions SET voice_profile = '{"engine":"kokoro","voice":"bm_george","lang":"b","speed":0.95}'::jsonb WHERE slug = 'park';
UPDATE ai_companions SET voice_profile = '{"engine":"kokoro","voice":"bf_alice","lang":"b","speed":0.9}'::jsonb  WHERE slug = 'grace';
