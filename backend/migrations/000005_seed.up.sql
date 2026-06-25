-- 000005_seed (up)
-- Seed data for reference tables + sample quests/badges. Idempotent via ON CONFLICT.

-- languages -----------------------------------------------------------------
INSERT INTO languages (code, name) VALUES
  ('en', 'Tiếng Anh')
ON CONFLICT (code) DO NOTHING;

-- certificates (TOEIC -> English) -------------------------------------------
INSERT INTO certificates (code, name, language_id)
  SELECT 'TOEIC', 'TOEIC', l.id FROM languages l WHERE l.code = 'en'
ON CONFLICT (code) DO NOTHING;

-- skills --------------------------------------------------------------------
INSERT INTO skills (code, name, active) VALUES
  ('reading',   'Đọc',  true),
  ('listening', 'Nghe', true),
  ('speaking',  'Nói',  false),
  ('writing',   'Viết', false)
ON CONFLICT (code) DO NOTHING;

-- toeic_bands ---------------------------------------------------------------
INSERT INTO toeic_bands (min_score, max_score, level_code, cefr, label) VALUES
  ( 10, 250, 'starter',            'A1',     'Starter'),
  (255, 450, 'elementary',         'A2',     'Elementary'),
  (455, 600, 'intermediate',       'B1',     'Intermediate'),
  (605, 780, 'upper_intermediate', 'B1+/B2', 'Upper-Intermediate'),
  (785, 900, 'advanced',           'B2/C1',  'Advanced'),
  (905, 990, 'proficient',         'C1',     'Proficient')
ON CONFLICT (level_code) DO NOTHING;

-- ai_companions (5 placeholders; persona/voice/topics to be filled later) ----
INSERT INTO ai_companions (slug, name, persona, voice_profile, avatar_url, specialty_topics, sort_order) VALUES
  ('luna',  'Luna',       'Dịu dàng, kiên nhẫn — hợp cho người mới bắt đầu.', '{}'::jsonb, NULL, '{}'::text[], 1),
  ('kai',   'Kai',        'Năng động, học qua tình huống hội thoại đời thường.', '{}'::jsonb, NULL, '{}'::text[], 2),
  ('anna',  'Ms. Anna',   'Nghiêm túc, chuẩn ngữ pháp và mẹo phòng thi.', '{}'::jsonb, NULL, '{}'::text[], 3),
  ('park',  'Prof. Park', 'Hài hước, dạy từ vựng bằng câu chuyện khó quên.', '{}'::jsonb, NULL, '{}'::text[], 4),
  ('grace', 'Grace',      'Ấm áp, nói chậm rõ — hợp khi mới luyện nghe.', '{}'::jsonb, NULL, '{}'::text[], 5)
ON CONFLICT (slug) DO NOTHING;

-- quests (2 sample daily quests) --------------------------------------------
INSERT INTO quests (code, title, description, type, target, reward_xp, active) VALUES
  ('daily_xp_50',     'Kiếm 50 XP hôm nay', 'Hoàn thành bài học để đạt 50 XP trong ngày.', 'daily', 50, 20, true),
  ('daily_lessons_3', 'Học 3 bài hôm nay',  'Hoàn thành 3 bài học bất kỳ trong ngày.',     'daily',  3, 30, true)
ON CONFLICT (code) DO NOTHING;

-- badges (3 sample badges) --------------------------------------------------
INSERT INTO badges (code, title, description, icon, criteria) VALUES
  ('first_lesson', 'Bước đầu tiên', 'Hoàn thành bài học đầu tiên.',  '🎯', '{"type":"lessons_completed","value":1}'::jsonb),
  ('streak_7',     'Lửa 7 ngày',    'Giữ streak 7 ngày liên tiếp.',  '🔥', '{"type":"streak","value":7}'::jsonb),
  ('xp_1000',      'Nghìn XP',      'Tích lũy tổng cộng 1000 XP.',   '⚡', '{"type":"total_xp","value":1000}'::jsonb)
ON CONFLICT (code) DO NOTHING;
