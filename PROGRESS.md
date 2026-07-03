# 📋 Smartudy — Kiểm kê tiến độ

> Cập nhật: **2026-07-03** · Phương pháp: soi code thật trong repo (chỉ đọc, không suy đoán, trích dẫn file/hàm/endpoint/migration).
> Tổng quan: **~97% MVP hoàn thành**. Toàn bộ vòng học (onboarding → journey → làm bài → chấm/thưởng) nối API thật đầu-cuối. Đã bổ sung: **Ngữ pháp Part 5/6**, **game juice (âm thanh + ăn mừng)**, **màn Nhân vật + Hồ sơ**. Còn dở: Google OAuth, /tts & /stt (stub), và **toàn bộ hạ tầng cho Speaking/Writing** (xem mục 🎤 cuối trang).
>
> **Mới từ lần trước (2026-07-01 → 2026-07-03):** grammar Part 5/6 (AI + backend + FE), hệ SFX + popup ăn mừng có queue, màn Nhân vật/Hồ sơ nối API, thêm padding dưới cho journey map.

Chú thích trạng thái: ✅ Xong · 🟡 Một phần · ❌ Chưa làm · ❓ Chưa rõ

---

## 🎨 Frontend (Next.js 14 App Router + TS + Tailwind + next-intl)

| Hạng mục | Trạng thái | Dẫn chứng | Ghi chú |
|---|---|---|---|
| Landing page | ✅ Xong | `app/page.tsx` (Nav/Hero/HowItWorks/Features/Characters/GameStrip/Faq/CtaBand/Footer) | Tĩnh, không cần API |
| Đăng ký / Đăng nhập | ✅ Xong | `components/auth/AuthForm.tsx` → `apiLogin` (`:91`), `apiRegister` (`:96`) → `/auth/login`, `/auth/register` | `saveSession` khi thành công |
| Xác thực OTP | ✅ Xong | `components/verify/VerifyOtp.tsx` → `verifyOtp` (`:94`), `resendOtp` (`:162`) | Cooldown + Turnstile |
| Onboarding 6 bước | ✅ Xong | `components/onboarding/OnboardingFlow.tsx` → `/onboarding/*` (target/self-assessment/placement/skip/companion/complete) | ⚠️ Bước chọn kỹ năng chỉ giữ state, gộp vào self-assessment |
| Home + Journey Map (data-driven) | ✅ Xong | `components/home/HomeJourney.tsx` → `Promise.all([getHome, getJourney])` (`:545`); layout `lib/journeyLayout.ts` | Serpentine theo số node thật; `BOTTOM_PAD=72` (đã thêm padding dưới) |
| Màn Reading | ✅ Xong | `app/lesson/[nodeId]/page.tsx` → `LessonScreen` → `ReadingLesson.tsx` (`getNodeLesson`, `submitNode :75`) | Đáp án server-side, review + giải thích |
| Màn Listening | ✅ Xong | `ListeningLesson.tsx` → `checkNodeAnswer` (`:100`), `submitNode` (`:115`) | Player audio, check-từng-câu, coach-mark |
| **Màn Ngữ pháp (P5/P6)** | ✅ Xong | `ReadingLesson.tsx` nhánh `data.node.skill==="grammar"` → badge "Ngữ pháp" (Icon.Brain); render câu có `___`/passage P6 | Dùng lại khung Reading; `lib/api.ts` có `node.part`/`lesson.part` |
| Màn Tiến độ / huy hiệu | ✅ Xong | `components/progress/Progress.tsx` → `getProgress(range)` (`:118`) → `/progress?range=` | overview, accuracy theo ngày, so sánh kỹ năng (có ring grammar), huy hiệu, phiên gần đây. Bỏ mock |
| **Game juice — SFX + mute** | ✅ Xong | `lib/sfx.ts`: `playSound` (`correct/incorrect/quest/achievement/levelup`), `isSoundMuted/setSoundMuted`, key `smartudy_sound_muted`; file `.mp3` hoặc Web Audio synth fallback | Toggle trong `components/profile/Profile.tsx` `toggleSound` (`:121`) |
| **Game juice — popup ăn mừng (queue)** | ✅ Xong | `components/celebration/Celebration.tsx` — kind `levelup/badge/quest`, hàng đợi FIFO 1-cái-một-lúc; provider ở `app/layout.tsx:53`. Trigger ở `components/lesson/LessonResult.tsx:37-46` đọc `level_up`/`badges`/`quests[].just_completed` | Mỗi kind gắn `playSound` riêng |
| **Màn Nhân vật** | ✅ Xong | `app/character/page.tsx` (AuthGuard) → `components/character/Characters.tsx`; đổi companion `changeCompanion(id)` (`:118`), nghe giọng `new Audio(.../preview-voice)` (`:101`) | |
| **Màn Hồ sơ** | ✅ Xong | `app/profile/page.tsx` (AuthGuard) → `components/profile/Profile.tsx` | 5 hành động ở bảng dưới |
| Chọn nhân vật + nghe giọng | ✅ Xong | `lib/useVoicePreview.ts` + `companionPreviewVoiceUrl` (api.ts:310) → `/companions/{slug}/preview-voice` | |
| Icon Lucide | ✅ Xong | `lib/icons.ts` (Flame, Zap, Award, Trophy, Mic, Headphones… → `Icon.*`) | |
| i18n vi/en + switcher | ✅ Xong | `messages/{vi,en}.json`, `i18n/request.ts`, `app/actions/locale.ts` (cookie) | |
| Turnstile ở form auth | ✅ Xong | `components/Captcha.tsx` (`@marsidev/react-turnstile`), AuthForm `:230`, VerifyOtp `:296` | |
| Guide Luna onboarding | ✅ Xong | `components/onboarding/LunaGuide.tsx`, key `smartudy_luna_guide_done` | |
| Responsive shell (BottomNav <lg) | ✅ Xong | `components/Sidebar.tsx` (`Sidebar`+`BottomNav`), `app/globals.css` `@media(max-width:1023px)` | Hết scroll ngang 320→1440px |

**Màn Hồ sơ — 5 hành động:**

| Hành động | Trạng thái | Dẫn chứng |
|---|---|---|
| Đổi companion | ✅ | `Characters.tsx:118` → `changeCompanion(id)` (api.ts:329) → `POST /onboarding/companion` + invalidate `/home` |
| Đổi ngôn ngữ | ✅ | `Profile.tsx:113` `changeLang` → `setLocale(code)` server action (cookie) + `router.refresh()` — không phải REST (chủ đích) |
| Đặt daily_goal | ✅ | `Profile.tsx:127` `chooseGoal` → `setDailyGoal(g)` (api.ts:495) → `POST /me/daily-goal` |
| Đăng xuất | ✅ | `Profile.tsx:148` `logout` → `clearSession()` → `router.replace("/")` — **client-side** (không revoke server) |
| Reset guide | ✅ | `Profile.tsx:140` `resetGuide` → `localStorage.removeItem("smartudy_luna_guide_done")` — client-side |

> Ghi chú: "Đổi mật khẩu" và "Thông báo" trong Profile là **stub** (toast `comingSoon`, `:333-341`).

---

## ⚙️ Backend (Go 1.25 + chi + pgx + JWT)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| Scaffold + /health + PG/Redis | ✅ Xong | `cmd/server/main.go`, `handler/health.go` |
| Đăng ký + OTP + Login | ✅ Xong | `service/auth.go`, `service/otp.go` — bcrypt, OTP lưu hash, gate email-verified |
| JWT + middleware bảo vệ | ✅ Xong | `auth/jwt.go` (HS256), `middleware/auth.go` `RequireAuth` |
| Rate-limit + Mailer | ✅ Xong | `ratelimit/` (Redis), `mailer/` (SMTP + console) |
| API Onboarding (9 endpoint) | ✅ Xong | `handler/onboarding.go` — status/options/target/self-assessment/placement(+submit)/skip-test/companion/complete |
| API Home + Journey + Quests | ✅ Xong | `handler/home.go` — `/home`, `/journey`, `/quests/today` |
| GET /nodes/{id}/lesson | ✅ Xong | `service/lesson.go` `Lesson()` — sinh lazy, cache `content_hash` UNIQUE, strip đáp án, fallback mẫu |
| POST /nodes/{id}/submit | ✅ Xong | `service/attempt.go` `Submit()` — chấm, XP, streak, quest, mở node kế, tx pgx, LockProgress |
| POST /nodes/{id}/check | ✅ Xong | verdict 1 câu, không thưởng |
| **Submit trả tín hiệu juice** | ✅ Xong | `attempt.go` `SubmitResult` (`:50-66`): `Badges []EarnedBadge` json `badges` (`:65`, KHÔNG phải `newly_earned_badges`), `LevelUp bool` (`:58`), `Quests[].JustCompleted` (`:39`). Badge cấp trong tx qua `badges.Evaluate` |
| **Grammar vào lộ trình** | ✅ Xong | `journey/template.go`: `SkillGrammar` (`:33`), token `pG5/pG6`, `defaultPattern` chèn G5/G6 (`:60`), `NodeTemplate.Part` (`:155`). `service/lesson.go` truyền `Part` sang AI (`:347`), P6=4 câu / P5=6 câu (`:336-343`) |
| GET /progress (analytics) | ✅ Xong | `handler/progress.go`, `service/progress.go`, `store/analytics.go` — overview + accuracy/ngày + skill totals + 20 phiên + badges; SQL aggregate |
| Badge evaluator | ✅ Xong | `service/badges.go` `Evaluate` — đọc `criteria` jsonb, `user_badges` ON CONFLICT; gọi trong `Submit()` + lazy backfill GET /progress |
| Template lộ trình + builder | ✅ Xong | `journey/template.go` (6 band), `service/journey_template.go` idempotent |
| POST /me/daily-goal | ✅ Xong | `handler/profile.go`, `service/profile.go` `SetDailyGoal` (giới hạn 1-240'), `store/profiles.go` |
| Seed giọng + nghe thử | ✅ Xong | migration `000007`, `handler/companion.go` `PreviewVoice` |
| TTS client | ✅ Xong | `tts/client.go` — `/tts`, `/tts/store`, degrade khi chưa cấu hình |
| Turnstile verify | ✅ Xong | `captcha/captcha.go` — siteverify, fail-closed |
| Đổi companion sau onboarding | 🟡 Một phần | Chỉ có `POST /onboarding/companion` (`main.go:150`); FE gọi lại endpoint này, **chưa có endpoint /me riêng** |
| Đổi ngôn ngữ (server) | ❌ Chưa làm | Chỉ seed `en`; `LanguageIDByCode(ctx,"en")` hardcode (`lesson.go:432`). FE đổi bằng cookie |
| Logout / refresh-token server | ❌ Chưa làm | JWT stateless, không có route revoke/blacklist |
| GET /me (đọc hồ sơ) | ❌ Chưa làm | Hồ sơ lấy qua `/home` + `/progress` |
| Google OAuth | ❌ Chưa làm | Chỉ cột `oauth_provider/oauth_id` (migration `000002:11-18`). Grep `oauth/google/callback` → **chỉ 4 dòng migration**, không handler/service/callback/token-exchange |

---

## 🤖 AI Service (Python FastAPI)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| Endpoints | ✅ Xong | `app/main.py:15-22`: `/health`, `/generate`, `/tts`, `/stt` |
| LLM provider abstraction | ✅ Xong | `app/llm/{base,gateway,openai_compatible,mock}.py` — kinds `mock/local/gemini`; fallback Gemini khi provider=local |
| Sinh bài (Reading/Listening) | ✅ Xong | `app/lessons/{models,prompt,generator}.py` — `Question` ép đúng 4 options + `answer_index`, validator chặn prompt suy biến, retry ×2 đổi seed, `content_hash` sha256 |
| **Ngữ pháp Part 5 (GrammarLesson)** | ✅ Xong | `models.py:79-98` — `skill="grammar"`, `part=5`, `focus`, 5-8 câu, validator `_each_has_one_blank` (mỗi câu có `___`); prompt `_grammar_p5_prompt` (`prompt.py:124`) |
| **Ngữ pháp Part 6 (ClozeLesson)** | ✅ Xong | `models.py:101-124` — `part=6`, `passage`, 3-4 câu, `_blanks_match_questions` (số blank == số câu); prompt `_grammar_p6_prompt` (`prompt.py:152`); dispatch `lesson_model_for(skill,part)` (`:155`) |
| Listening tự gắn audio_url | ✅ Xong | `routers/generate.py:33-36` → `app/lessons/audio.py` `synthesize_script` (TTS từng câu, ghép WAV, upload MinIO, degrade `None`) |
| `/tts` endpoint | 🟡 Stub | `routers/tts.py:14-18` trả `audio_url=None`. **Lưu ý:** `TTS_BASE_URL` VẪN được dùng thật — nhưng bởi `audio.py` (pipeline listening), không phải router `/tts` |
| `/stt` endpoint | ❌ Stub | `routers/stt.py:14-18` trả `"[mock transcription]"`. Không có Whisper/faster-whisper (không trong `requirements.txt`). `STT_BASE_URL` có trong config/`.env` nhưng **không code nào dùng** |
| Chấm mở / rubric | ❌ Chưa làm | Grep `rubric/score/speaking/writing/essay/feedback` trong `app/` → **0 kết quả**. Chỉ sinh trắc nghiệm 4 đáp án |
| Cache content_hash | 🟡 In-memory | `app/lessons/cache.py` — dict RAM, chưa nối Postgres `generated_contents` |

> ⚠️ Model: mặc định code `Qwen2.5-7B-Instruct-AWQ` (`config.py:17`) + `gemini-2.0-flash` (`:20`), nhưng `.env` thật đang override → `Qwen_Qwen3.5-4B-Q4_K_M` + `gemma-4-31b-it`.
> ✅ Bảo mật: `backend/.env` và `ai-service/.env` **đã gitignore** (đã kiểm `git ls-files` → không track). Khóa thật chỉ nằm ở bản local, không lộ trong repo.

---

## 🐳 Infra (docker-compose)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| docker-compose | ✅ Xong | `infra/docker-compose.yml`: postgres:16, redis:7, minio(+minio-init), migrate one-shot, ai-service, backend, frontend |
| Dockerfile (3 service) | ✅ Xong | frontend (Next standalone, `NODE_ENV=production`), backend (go multi-stage), ai-service (py) |
| Frontend chạy production build | ✅ Xong | `NODE_ENV=production` (compose `:183`), Dockerfile `COPY .next/standalone` + `CMD node server.js` — **không phải next dev** (sửa source cần rebuild image) |
| .env.example | ✅ Xong | 4 file (root + 3 service). ⚠️ `backend/.env.example` **thiếu `STT_BASE_URL`** (chỉ có trong root + ai-service) |
| Migrations | ✅ Xong | **9 migration** (18 file up/down), mới nhất `000009_grammar` |
| Bucket MinIO | 🟡 Một phần | Chỉ tạo `smartudy-audio` (public download, cho TTS output) — `docker-compose.yml:82-87`. **Không có bucket cho user recording** |
| TTS Kokoro / STT Whisper (container) | ❌ Chưa có | Không có service Kokoro/Whisper trong compose. TTS/STT là HTTP ngoài (`TTS_BASE_URL`/`STT_BASE_URL`). "kokoro" chỉ là giá trị `voice_profile.engine` trong seed 000007 |

**Danh sách migration (đầy đủ):**
1. `000001_extensions_reference` — extensions, `set_updated_at()`, bảng tham chiếu (languages, certificates, **skills**, toeic_bands, ai_companions)
2. `000002_users_onboarding` — users (+cột `oauth_provider/oauth_id`), user_profiles, self_assessments, placement_tests
3. `000003_content_journey` — generated_contents (content_hash UNIQUE), journey_units, journey_nodes (`node_type` CHECK lesson/checkpoint/boss)
4. `000004_attempts_gamification` — user_node_progress, **user_attempts**, user_stats, quests, user_quests, badges, user_badges
5. `000005_seed` — seed languages(en), TOEIC, **skills** (reading/listening active; speaking/writing **inactive**), bands, 5 companions, quests, badges
6. `000006_email_verification` — users.email_verified + bảng email_otps
7. `000007_seed_companion_voices` — UPDATE voice_profile (kokoro) 5 companion
8. `000008_journey_template` — node_type thêm `'reward'`; thêm `journey_nodes.topic`
9. `000009_grammar` — skill `grammar` (active) + `journey_nodes.part` smallint (CHECK NULL/5/6)

---

## 🔴 Điểm còn MOCK / TODO / rủi ro

1. **/tts & /stt trong ai-service** — `/tts` stub (nhưng listening vẫn có audio nhờ `audio.py` gọi `TTS_BASE_URL` trực tiếp); **`/stt` stub hoàn toàn**, `STT_BASE_URL` khai báo nhưng chưa code nào dùng.
2. **Google OAuth** — chỉ có cột DB, chưa có luồng đăng nhập.
3. **Cache AI in-memory** — mất khi restart; dedup thật dựa `content_hash` UNIQUE ở Postgres (đã có) nhưng lớp Python chưa nối DB.
4. **Grammar chưa vào biểu đồ accuracy theo ngày** — `AccuracyPoint` (`progress.go:33-34`) chỉ có `reading`/`listening`; grammar CÓ trong skill totals (lifetime) nhưng KHÔNG trong time-series ngày.
5. **Hồ sơ**: logout/reset-guide/đổi ngôn ngữ là client-side; chưa có `GET /me` và endpoint đổi companion riêng (đang dùng lại `/onboarding/companion`).
6. **Onboarding bước chọn kỹ năng** — FE chỉ giữ state, gộp self-assessment (có thể chủ đích).
7. **Vận hành** — backend HTTP trần (cần reverse-proxy TLS prod); log stdlib chưa structured.
8. **i18n nội dung động** — tiêu đề node/huy hiệu seed tiếng Việt, hiển thị VI kể cả UI EN.

---

## 🗺️ Hạn chế đã biết (đã khắc phục trước đó)

- ✅ Journey map data-driven (`lib/journeyLayout.ts` + `HomeJourney.tsx`), serpentine N-chương, icon theo `skill`; đã thêm padding dưới (`BOTTOM_PAD=72`).
- ✅ Responsive shell (`<lg` → BottomNav, hết scroll ngang 320→1440px).
- ✅ Màn Tiến độ nối `GET /progress` thật + badge evaluator (bỏ mock).

---

## 🎤 Sẵn sàng cho Speaking & Writing (phần sắp làm)

> Tổng hợp theo bằng chứng: **cái gì tái dùng được / cái gì còn thiếu / phải đụng đâu**. Kết luận: khung học + gamification tái dùng tốt, nhưng **thu âm, lưu trữ recording, STT, và chấm mở (rubric) đều là net-new** — cả 4 tầng (FE/BE/AI/Infra) đều thiếu.

### ✅ Tái dùng được

| Thành phần | Bằng chứng | Vì sao dùng lại được |
|---|---|---|
| Skill code speaking/writing đã seed | `migrations/000005_seed.up.sql:18-19` (`speaking`/`writing`, active=**false**) | Chỉ cần flip `active=true` — không đổi schema cho bản thân skill |
| `skill` là code (không phải enum cứng) | `journey_nodes.skill_id → skills(id)`; `skills.code` text UNIQUE (`000001`, `000003:47`) | Thêm skill = thêm row, không ALTER TYPE |
| Builder lộ trình skill-agnostic | `journey/template.go:18` ("skill-agnostic"), `:48` ("add S/Wr later") | Chỉ cần thêm token pattern + case title |
| `user_attempts.answers` là jsonb tự do | `migrations/000004:26-40` (answers jsonb, correct/total/score) | Có thể chứa câu trả lời mở + điểm rubric **không cần đổi bảng** (nhưng cần thêm cột phụ, xem dưới) |
| Cấu trúc "bài nhiều phần" của placement | `service/placement.go` (`placementPayload.Sections []storedSection`), `store/placement.go`, grade cả bài (`PlacementResult`), batch `/generate` bounded-concurrency | **Điểm tái dùng chính** cho "thi thử full-test" nhiều part |
| Pipeline TTS + upload MinIO | `ai-service app/lessons/audio.py` (`_upload`, prefix `tts/`) | Mẫu upload S3/MinIO có sẵn để nhân cho user recording |
| Gamification (XP/badge/quest/level-up) | `service/attempt.go` `Submit()` + `SubmitResult` | Không phụ thuộc loại câu hỏi — dùng lại cho speaking/writing |
| Cấu hình STT/TTS | `ai-service/app/config.py:34-35` (`STT_BASE_URL`, `TTS_BASE_URL`) | Env đã có sẵn khung |

### ❌ Còn thiếu (net-new)

| Thiếu | Bằng chứng "không tìm thấy" |
|---|---|
| **Thu âm phía người dùng** (MediaRecorder/getUserMedia) | Grep FE `app/`,`components/`,`lib/` → **không có**; chỉ có `new Audio()` để phát |
| **Ô trả lời tự do** (`<textarea>`) | Grep FE → không có; toàn bộ là trắc nghiệm `options[]` + `choice_index` |
| **Upload audio** (FormData/multipart) | FE `lib/api.ts request()` chỉ gửi JSON; backend không có route multipart/upload |
| **STT thật** | `ai-service routers/stt.py` = stub `"[mock transcription]"`; không Whisper/faster-whisper; `STT_BASE_URL` chưa dùng; backend không có `STT_BASE_URL` |
| **Chấm mở theo rubric (LLM)** | Grep ai-service `rubric/score/speaking/writing/essay/feedback` → 0; generator chỉ trắc nghiệm |
| **Bucket MinIO cho recording** | `docker-compose.yml:82-87` chỉ tạo `smartudy-audio` (TTS output). MinIO ở backend "reserved, not used yet" (`backend/.env.example:11`) |
| **Cột attempt cho chấm mở** | `user_attempts` (`000004`) không có `audio_url`/free-text/`rubric_score`/`feedback`/grading-status |
| **Container STT/TTS** | Không có Kokoro/Whisper trong compose |

### 🔧 Muốn thêm Speaking/Writing thì phải đụng đâu

**Backend (Go)**
- Bật skill: seed migration mới `UPDATE skills SET active=true WHERE code IN ('speaking','writing')`.
- `journey/template.go`: thêm hằng `SkillSpeaking/SkillWriting` + token pattern + case trong `patternToken`/`nodeTitle` (builder không phải sửa — skill-agnostic).
- **Schema**: migration mới thêm cột vào `user_attempts` (hoặc bảng phụ `open_attempts`): `audio_url text`, `answer_text text`, `rubric jsonb`, `ai_feedback text`, `grading_status`. `answers jsonb` hiện tại có thể chứa nhưng nên có cột chuẩn hóa để query/hiển thị.
- **Grading path mới**: `service/attempt.go` `grade()` hiện so `choice_index == answer_index` (`:303-327`) — cần nhánh chấm mở (gọi AI chấm rubric), vì không có `AnswerIndex` cho câu tự do.
- **Endpoint upload**: route multipart nhận audio người dùng → lưu MinIO (backend MinIO client hiện "reserved") → trả `audio_url`.
- `service/progress.go`: `progressSkills` (`:79`) + `AccuracyPoint` (`:33`, đang chỉ reading/listening) mở rộng cho speaking/writing/grammar.

**AI-service (Python)**
- `routers/stt.py`: thay stub bằng proxy tới `STT_BASE_URL` (Whisper/faster-whisper) — env đã có (`config.py:34`).
- `app/lessons/models.py` + `prompt.py` + `generator.py`: thêm model dạng mở (đề speaking/writing) + prompt chấm rubric (trả điểm + feedback theo tiêu chí), tương tự cách grammar đã mở rộng `lesson_model_for`.

**Frontend (Next.js)**
- Component thu âm (MediaRecorder) + upload; component nhập `<textarea>` cho writing.
- `lib/api.ts`: hàm upload audio (FormData) + type kết quả chấm rubric; màn kết quả hiển thị điểm + feedback (thay vì chỉ đúng/sai trắc nghiệm).

**Infra**
- `docker-compose.yml`: thêm bucket user-recording trong `minio-init`; (tuỳ chọn) thêm container Whisper/Kokoro hoặc trỏ `STT_BASE_URL`/`TTS_BASE_URL` ra server ngoài.
- Bổ sung `STT_BASE_URL` vào `backend/.env.example` nếu backend sẽ gọi STT.

**Thi thử full-test (nhiều part)**: chưa có bảng exam riêng — chỉ node lẻ + `placement_tests`. Tái dùng cấu trúc `placementPayload.Sections` (`service/placement.go`) làm nền cho "bài thi nhiều part" thay vì dựng mới từ đầu.
