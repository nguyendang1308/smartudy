# 📋 Smartudy — Kiểm kê tiến độ

> Cập nhật: 2026-07-01 · Phương pháp: soi code thật trong repo (chỉ đọc, không suy đoán).
> Tổng quan: **~96% MVP hoàn thành**. Toàn bộ vòng học (onboarding → journey → làm bài → chấm/thưởng) đã nối API thật đầu-cuối. Còn vài mảng phụ dở dang.
>
> **Cập nhật 2026-07-01 (chiều):** Màn Tiến độ đã có API analytics thật + badge evaluator, đã bỏ mock (xem mục Frontend/Backend). Đã kiểm thử end-to-end.

Chú thích trạng thái: ✅ Xong · 🟡 Một phần · ❌ Chưa làm · ❓ Chưa rõ

---

## 🎨 Frontend (Next.js 14 App Router + TS + Tailwind + next-intl)

| Hạng mục | Trạng thái | Dẫn chứng | Ghi chú thiếu |
|---|---|---|---|
| Landing page | ✅ Xong | `app/page.tsx` (Hero, Features, FAQ…) | Tĩnh, không cần API |
| Đăng ký / Đăng nhập | ✅ Xong | `components/auth/AuthForm.tsx` → `apiLogin/apiRegister` (`lib/api.ts`) | Nối `POST /auth/*` thật |
| Xác thực OTP | ✅ Xong | `components/verify/VerifyOtp.tsx` → `verifyOtp/resendOtp` | Cooldown 60s + Turnstile |
| Onboarding 6 bước | ✅ Xong | `components/onboarding/OnboardingFlow.tsx` | ⚠️ Bước 2 (chọn kỹ năng) chưa gọi API riêng — chỉ giữ state, gộp vào self-assessment |
| Home + Journey Map | ✅ Xong | `components/home/HomeJourney.tsx` → `getHome/getJourney` | API thật (không mock) |
| Màn Reading | ✅ Xong | `components/lesson/ReadingLesson.tsx` + `LessonScreen.tsx` → `getNodeLesson`/`submitNode` | Đáp án server-side, review + giải thích |
| Màn Listening | ✅ Xong | `components/lesson/ListeningLesson.tsx` → `checkNodeAnswer`/`submitNode` | Player audio (0.75/1/1.25×), check-từng-câu, coach-mark Luna |
| Màn Tiến độ / huy hiệu | ✅ Xong | `components/progress/Progress.tsx` → `getProgress(range)` (`lib/api.ts`) | Nối `GET /progress` thật: overview, accuracy theo ngày, so sánh kỹ năng, huy hiệu (progress bar), lịch sử phiên. Có loading/empty(Luna+CTA)/error. Đã bỏ toàn bộ mock |
| Chọn nhân vật + nghe giọng | ✅ Xong | `lib/useVoicePreview.ts` → `GET /companions/{slug}/preview-voice` | Audio thật, không hardcode |
| Icon Lucide (bỏ emoji) | ✅ Xong | `lib/icons.ts` (19 icon) | Grep không còn emoji |
| i18n + Language Switcher | ✅ Xong | `components/LanguageSwitcher.tsx`, `messages/{vi,en}.json` | 2 file song song, đầy đủ |
| Turnstile ở form auth | ✅ Xong | `components/Captcha.tsx` (AuthForm + VerifyOtp) | `@marsidev/react-turnstile` |
| Guide Luna onboarding | ✅ Xong | `components/onboarding/LunaGuide.tsx` | Coach-mark thụ động, localStorage |

---

## ⚙️ Backend (Go 1.25 + chi + pgx + JWT)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| Scaffold + /health + Postgres/Redis | ✅ Xong | `cmd/server/main.go`, `handler/health.go` (ping cả 2 khi khởi động) |
| Migrations schema | ✅ Xong | 8 migration, ~20 bảng (users, email_otps, generated_contents, journey_units/nodes, user_attempts, user_stats, quests, badges…) |
| Đăng ký + OTP + Login | ✅ Xong | `service/auth.go`, `service/otp.go` — bcrypt cost 10, OTP lưu **hash** (không raw), gate email-verified |
| JWT + middleware bảo vệ route | ✅ Xong | `auth/jwt.go` (HS256), `middleware/auth.go` `RequireAuth()` |
| Rate-limit + Mailer SMTP | ✅ Xong | `ratelimit/` (Redis fixed-window), `mailer/` (SMTP + console adapter) |
| API Onboarding (9 endpoint) | ✅ Xong | `handler/onboarding.go` — target/status/options/self-assessment/placement-test(+submit)/skip-test/companion/complete |
| API Home + Journey + Quests | ✅ Xong | `handler/home.go` — `/home`, `/journey`, `/quests/today` |
| GET /nodes/{id}/lesson | ✅ Xong | `service/lesson.go` `Lesson()` — sinh lazy, cache `content_hash` UNIQUE, strip đáp án, fallback mẫu khi AI lỗi |
| POST /nodes/{id}/submit | ✅ Xong | `service/attempt.go` `Submit()` — chấm, XP, streak, quest, mở node kế (boss gating + reward auto-claim), transaction pgx, chống farm (LockProgress) |
| POST /nodes/{id}/check | ✅ Xong | verdict 1 câu, không thưởng |
| **GET /progress (analytics)** | ✅ Xong | `handler/progress.go`, `service/progress.go`, `store/analytics.go` — overview + accuracy theo ngày/kỹ năng + skill totals + 20 phiên gần nhất + badges; SQL aggregate (tránh N+1); `?range=` mặc định 14 |
| **Badge evaluator** | ✅ Xong | `service/badges.go` `BadgeService.Evaluate` — đọc `criteria` jsonb, cấp `user_badges` (ON CONFLICT DO NOTHING); gọi trong `attempt.Submit()` (mở khóa ngay, trong tx) + lazy backfill khi GET /progress |
| Template lộ trình theo band + builder | ✅ Xong | `journey/template.go` (6 band), `service/journey_template.go` `BuildJourneyForBand()` idempotent |
| Seed giọng + endpoint nghe thử | ✅ Xong | migration `000007`, `handler/companion.go` `PreviewVoice()` |
| TTS client | ✅ Xong | `tts/client.go` — POST `/tts` + `/tts/store`, degrade khi chưa cấu hình |
| Turnstile verify server | ✅ Xong | `captcha/captcha.go` — siteverify, **fail-closed** |
| Google OAuth | ❌ Chưa làm | Chỉ có cột `oauth_provider/oauth_id` (migration 000002). Không có handler/service/token-exchange |

---

## 🤖 AI Service (Python FastAPI)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| Scaffold + endpoints | ✅ Xong | `app/main.py`: `/health`, `/generate`, `/tts`, `/stt` |
| LLM provider abstraction | ✅ Xong | `app/llm/{base,gateway,openai_compatible,mock}.py` — local (vLLM, `Qwen2.5-7B-Instruct-AWQ`) + fallback Gemini (`gemini-2.0-flash`), đọc env |
| Sinh bài (pydantic + validate + retry + hash) | ✅ Xong | `app/lessons/{models,prompt,generator}.py` — ReadingLesson/ListeningLesson, `_BAD_PROMPT_PATTERNS` chặn câu suy biến, retry ×2 (đổi seed), `content_hash` sha256 |
| Listening: tự gắn audio_url qua TTS | ✅ Xong | `routers/generate.py:35-36` → `app/lessons/audio.py` (gán giọng theo speaker, TTS từng câu, ghép WAV, upload MinIO) |
| /tts và /stt endpoint | 🟡 Stub | `routers/tts.py`, `routers/stt.py` — trả mock, TODO proxy sang `TTS_BASE_URL`/`STT_BASE_URL` |
| Cache content_hash bền vững | 🟡 Một phần | `app/lessons/cache.py` — chỉ in-memory, chưa nối Postgres `generated_contents` |

> ⚠️ Model trong code là **Qwen2.5-7B-Instruct-AWQ** (không phải Qwen3.5-4B) và fallback **gemini-2.0-flash**.

---

## 🐳 Infra (docker-compose)

| Hạng mục | Trạng thái | Dẫn chứng |
|---|---|---|
| docker-compose (PG/Redis/MinIO) | ✅ Xong | `infra/docker-compose.yml`: postgres:16, redis:7, minio + minio-init + migrate one-shot + 3 app service |
| Dockerfile (3 service) | ✅ Xong | frontend (node:20, **có NEXT_PUBLIC_* build args**), backend (go1.25 multi-stage), ai-service (py3.12) |
| .env.example | ✅ Xong | 4 file (root + 3 service), ~40 biến |
| TTS server (Kokoro) đa giọng + MinIO | 🟡 Một phần | Không có container Kokoro trong compose — chạy ngoài trên LLM server (`TTS_BASE_URL`). Code backend/ai-service đã sẵn sàng gọi; ai-service `/tts` vẫn là stub |

---

## 🔴 Điểm còn MOCK / TODO / rủi ro

1. ~~**Màn Tiến độ (Progress.tsx)** — hardcode; chưa có API analytics.~~ ✅ **Đã xong 2026-07-01**: `GET /progress` + badge evaluator, FE bỏ mock. *Còn nhỏ:* tiêu đề/mô tả huy hiệu lấy từ DB (seed VI) nên hiển thị tiếng Việt kể cả khi UI đang EN (giống `node_title` do backend sinh) — localize sau nếu cần.
2. **Google OAuth** — schema sẵn (cột oauth) nhưng **chưa có luồng đăng nhập nào**.
3. **/tts & /stt trong ai-service** — stub; phụ thuộc Kokoro/STT chạy ngoài (không containerized). Nếu `TTS_BASE_URL` chưa trỏ đúng → listening không có audio (degrade `None`).
4. **Onboarding bước 2 (chọn kỹ năng)** — FE chỉ giữ state, không có API riêng (có thể có chủ đích, cần xác nhận).
5. **Cache AI in-memory** — mất khi restart ai-service; dedup thật dựa vào `content_hash` UNIQUE ở Postgres (đã có), nhưng lớp cache Python chưa nối DB.
6. **Rủi ro vận hành** — backend chạy HTTP trần (cần reverse-proxy TLS ở prod); log stdlib chưa structured.

---

## 🗺️ Hạn chế đã biết

- ~~**Journey map** layout cố định (14 slot / 3 vùng), chưa render trung thực lộ trình N-chương.~~ ✅ **Đã xong 2026-07-01**: map render data-driven từ `/journey` (`lib/journeyLayout.ts` + `components/home/HomeJourney.tsx`), serpentine theo số node thật, nhóm theo chương, icon lesson theo `skill` (đã thêm field `skill` vào `/journey`).
- ~~Responsive shell mobile (<~900px) gây scroll ngang.~~ ✅ **Đã xong 2026-07-01**: app shell responsive — `<lg` (1024px) sidebar → **BottomNav** cố định (`components/Sidebar.tsx`), right rail xếp chồng full-width, grid Progress co lại; **hết scroll ngang 320→1440px**. Desktop giữ nguyên 3 cột.
