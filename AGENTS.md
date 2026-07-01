# Smartudy — AGENTS.md

Monorepo: AI-powered TOEIC learning web app. 3 services, each with own `.env`, Dockerfile, and entrypoint.

## Architecture

```
frontend/  →  backend/:8080 (REST)  →  ai-service/:9000 (LLM/STT/TTS gateway)
                                              ↘  LLM server (Qwen2.5-7B, Kokoro, faster-whisper)
```

- **No message queue** — synchronous request/response through the chain.
- **Backend (Go):** chi router, pgx (Postgres), go-redis. Entrypoint: `backend/cmd/server/main.go`.
- **ai-service (Python):** FastAPI thin gateway only — no models loaded. Provider abstraction in `app/llm/`.
- **Frontend (Next.js 14 App Router):** TypeScript, Tailwind (CSS custom properties as source of truth), next-intl i18n.
- **Backing services:** Postgres, Redis, MinIO (audio storage) via Docker Compose.

## Dev commands

```powershell
make infra-up                     # Postgres + Redis + MinIO
make backend                      # Go backend on :8080
make ai                           # FastAPI on :9000 (activate venv first)
cd frontend && npm run dev        # Next.js on :3000
make migrate                      # apply DB migrations (needs Postgres running)
```

### ai-service setup (one-time)

```powershell
cd ai-service
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Testing

```powershell
cd backend && go test ./...                     # all Go tests (use in-memory fakes, no DB needed)
cd ai-service && python -m pytest tests/ -v     # uses mock LLM provider
cd frontend && npm run lint                      # Next.js lint
```

- Go tests in `internal/service/` use in-memory fakes, not a real DB.
- Python tests in `ai-service/tests/` pass `Settings(llm_provider="mock")` to the gateway.
- No frontend test framework installed yet (just lint).

## Key env quirks

| Quirk | Detail |
|---|---|
| **Port 9000 conflict** | MinIO API and `AI_PORT` both default to 9000. Running both locally → set `AI_PORT=9100` in `ai-service/.env`. |
| **.env per service** | Each service reads its own `.env` (or `.env.local` for frontend). Root `.env.example` is reference only. |
| **Backend dies on DB miss** | Intentionally `log.Fatalf` if Postgres/Redis unreachable at startup. |
| **Dev without LLM** | Set `LLM_PROVIDER=mock` in `ai-service/.env` to skip the model server. |
| **Placement test fallback** | Set `AI_SERVICE_URL=""` to use built-in sample question bank (no LLM/TTS). |
| **OTP bypass** | Set `OTP_TEST_EMAILS` + `OTP_TEST_CODE` in `backend/.env` to skip email (dev). |
| **Captcha skip** | Set `CAPTCHA_ENABLED=false` in `backend/.env` to skip Turnstile. |
| **NEXT_PUBLIC_* baked at build** | Frontend Docker build inlines `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_AI_BASE_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` — build args override `.env`. |
| **Concurrent LLM calls** | `AI_GENERATE_CONCURRENCY` (default 1) controls parallel placement test generation. Keep at 1 unless model server has slot headroom. |

## Important conventions

- **Go backend** uses `smartudy/backend` module path, absolutely no external framework beyond chi + pgx + go-redis. No ORM.
- **ai-service** uses pydantic-settings, httpx (async HTTP client), OpenAI-compatible provider interface.
- **Error responses** use Vietnamese messages (`"Cần đăng nhập."`, `"Dữ liệu không hợp lệ."`).
- **Answer indices** are stored server-side only (`storedQuestion.AnswerIndex`) — never sent to client.
- **Listening sections** with missing TTS audio return `audio_url=null, audio_error=true` instead of failing.
- **Frontend design tokens** live in `app/globals.css` (`:root` vars) — `tailwind.config.ts` maps them; never duplicate values.

## API flow at a glance

1. **Auth** — register → verify-otp → (login) → JWT in Authorization header
2. **Onboarding** — status → options → set-target → self-assessment → placement-test/submit → set-companion → complete
3. **Journey** — GET /journey returns 3 chapters × 8 nodes; first node active
4. **Learning loop** — GET /nodes/{id}/lesson → POST /nodes/{id}/submit → graded, XP/star awarded
5. **Companion** — GET /companions, GET /companions/{slug}/preview-voice (TTS audio, public endpoint)

## Stub / not-yet-implemented

- **ai-service TTS** (`/tts`) and **STT** (`/stt`) routers return placeholder responses (audio pipeline in `app/lessons/audio.py` is coded but unused).
- **Refresh token rotation** — `JWT_REFRESH_TTL` and refresh endpoint are noted but not built.
