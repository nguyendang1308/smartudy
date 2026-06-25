-- 000005_seed (down) — remove only the seeded rows (children before parents).
DELETE FROM badges WHERE code IN ('first_lesson','streak_7','xp_1000');
DELETE FROM quests WHERE code IN ('daily_xp_50','daily_lessons_3');
DELETE FROM ai_companions WHERE slug IN ('luna','kai','anna','park','grace');
DELETE FROM toeic_bands WHERE level_code IN ('starter','elementary','intermediate','upper_intermediate','advanced','proficient');
DELETE FROM skills WHERE code IN ('reading','listening','speaking','writing');
DELETE FROM certificates WHERE code = 'TOEIC';
DELETE FROM languages WHERE code = 'en';
