-- Revert seeded companion voices.
UPDATE ai_companions SET voice_profile = NULL WHERE slug IN ('luna', 'kai', 'anna', 'park', 'grace');
