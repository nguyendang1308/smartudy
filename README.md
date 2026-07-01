# Smartudy

Web học **TOEIC bằng AI**. Monorepo gồm 3 service + hạ tầng dev bằng Docker.

> ⚠️ **Giai đoạn hiện tại = SCAFFOLD.** Chỉ có khung dự án, cấu hình và service chạy được
> (health check + stub endpoints). Chưa có logic nghiệp vụ.

## Cấu trúc thư mục

```
smartudy/
├─ frontend/            # Next.js 14 (App Router) + TypeScript + Tailwind
│  ├─ app/
│  │  ├─ api/health/route.ts   # GET /api/health -> {status:"ok"}
│  │  ├─ globals.css           # (trống — design token thêm sau)
│  │  ├─ layout.tsx            # next/font: Plus Jakarta Sans, Be Vietnam Pro, Space Grotesk
│  │  └─ page.tsx              # trang chủ placeholder
│  ├─ next.config.mjs · tailwind.config.ts · tsconfig.json · .eslintrc.json
│  ├─ Dockerfile · .env.example
│
├─ backend/             # Go (REST) — chi + pgx + go-redis
│  ├─ cmd/server/main.go       # khởi động: ping Postgres + Redis, GET /health
│  ├─ internal/
│  │  ├─ config/               # đọc env (.env)
│  │  ├─ handler/              # HTTP handlers (health)
│  │  ├─ middleware/           # CORS
│  │  ├─ service/              # (rỗng — use-case sẽ thêm sau)
│  │  └─ store/                # kết nối Postgres + Redis
│  ├─ migrations/              # golang-migrate (000001_init, trống)
│  ├─ Dockerfile · .env.example
│
├─ ai-service/          # Python + FastAPI — gateway STT/TTS/LLM
│  ├─ app/
│  │  ├─ main.py               # FastAPI app
│  │  ├─ config.py             # pydantic-settings (đọc env)
│  │  ├─ schemas.py            # Pydantic request/response
│  │  ├─ routers/              # /health /generate /tts /stt (stub)
│  │  └─ llm/                  # provider abstraction + gateway (local|gemini + fallback)
│  ├─ requirements.txt · Dockerfile · .env.example
│
├─ infra/
│  └─ docker-compose.yml       # Postgres + Redis + MinIO (app services để comment)
├─ .env.example               # tham chiếu env tổng (canonical)
├─ Makefile · .gitignore · README.md
```

## Yêu cầu môi trường

| Tool   | Version đề xuất |
|--------|-----------------|
| Node   | 18+ (LTS) — đã test trên 25 |
| Go     | 1.23+ |
| Python | 3.11+ |
| Docker | có Docker Compose v2 |
| make   | tùy chọn (mọi lệnh đều có bản thủ công bên dưới) |

## Cấu hình biến môi trường

Mỗi service đọc file `.env` **của riêng nó** (đặt cạnh nơi chạy). `.env.example` ở root là
bản tham chiếu tổng; copy bản con cho từng app:

```bash
cp backend/.env.example     backend/.env
cp ai-service/.env.example  ai-service/.env
cp frontend/.env.example    frontend/.env.local
```

> Đổi `LLM_LOCAL_BASE_URL`, `STT_BASE_URL`, `TTS_BASE_URL` (đang là `123.456.xxx.xxx`)
> sang IP server LLM thật khi cần.

## Thứ tự khởi động

1. **Hạ tầng trước** (Postgres/Redis/MinIO) — backend ping DB lúc khởi động nên phải có sẵn.
2. **backend** + **ai-service** (độc lập nhau).
3. **frontend** (gọi sang backend/ai).

### 1) Hạ tầng (Docker)

```bash
make infra-up
# hoặc:
docker compose -f infra/docker-compose.yml up -d
docker compose -f infra/docker-compose.yml ps      # xem trạng thái healthcheck
```

### 2) Backend (Go) → http://localhost:8080

```bash
cp backend/.env.example backend/.env     # nếu chưa làm
make backend
# hoặc:
cd backend && go run ./cmd/server
```

Log kỳ vọng: `postgres: connected`, `redis: connected`, `backend listening on :8080`.
Nếu DB chưa lên, service sẽ thoát với lỗi ping — đó là chủ đích (kiểm tra kết nối lúc khởi động).

### 3) AI service (FastAPI) → http://localhost:9000

```bash
# tạo venv + cài deps (một lần)
cd ai-service
python -m venv .venv
# Windows (PowerShell):  .venv\Scripts\Activate.ps1
# Windows (Git Bash):    source .venv/Scripts/activate
# macOS/Linux:           source .venv/bin/activate
pip install -r requirements.txt

# chạy
uvicorn app.main:app --reload --port 9000
# hoặc (khi venv đã activate): make ai
```

### 4) Frontend (Next.js) → http://localhost:3000

```bash
cd frontend
npm install            # hoặc: make frontend-setup
npm run dev            # hoặc: make frontend
```

## Cổng & Health check

| Service        | Port  | Health |
|----------------|-------|--------|
| frontend       | 3000  | `curl http://localhost:3000/api/health` → `{"status":"ok"}` |
| backend        | 8080  | `curl http://localhost:8080/health`     → `{"status":"ok"}` |
| ai-service     | 9000  | `curl http://localhost:9000/health`     → `{"status":"ok"}` |
| Postgres       | 5432  | `pg_isready` (healthcheck trong compose) |
| Redis          | 6379  | `redis-cli ping` |
| MinIO API      | 9000  | http://localhost:9000 |
| MinIO Console  | 9001  | http://localhost:9001 (minioadmin / minioadmin) |

> ⚠️ **Trùng cổng 9000:** MinIO API và `AI_PORT` mặc định cùng = 9000. Nếu chạy
> đồng thời MinIO (Docker) và ai-service (local), hãy đổi 1 trong 2 — ví dụ đặt
> `AI_PORT=9100` và chạy `uvicorn ... --port 9100`. MinIO API giữ ở 9000 cho khớp `MINIO_ENDPOINT`.

## Stub endpoints của AI service

| Method | Path        | Mô tả (stub — trả mock, chưa gọi model thật) |
|--------|-------------|----------------------------------------------|
| GET    | `/health`   | `{"status":"ok"}` |
| POST   | `/generate` | LLM chat — body `{"messages":[{"role","content"}]}` → mock reply qua gateway |
| POST   | `/tts`      | Text→speech — body `{"text","voice?"}` → mock |
| POST   | `/stt`      | Speech→text — body `{"audio_url?"}` → mock |

**LLM gateway:** chọn provider qua `LLM_PROVIDER=local|gemini` (cả vLLM local lẫn Gemini đều
OpenAI-compatible). Khi `local`, gateway tự fallback sang Gemini nếu lỗi/timeout. Model thật
(Qwen2.5-7B-AWQ qua vLLM, faster-whisper, Kokoro) chạy trên **server LLM riêng (~15GB VRAM)**;
service này chỉ là gateway gọi tới chúng.

Thử nhanh:

```bash
curl -X POST http://localhost:9000/generate \
  -H 'Content-Type: application/json' \
  -d '{"messages":[{"role":"user","content":"Hello"}]}'
```

## Migrations (golang-migrate)

```bash
make migrate         # áp dụng (up)   — cần Postgres đang chạy
make migrate-down    # rollback 1 bước
```

`make migrate` dùng `go run github.com/golang-migrate/migrate/v4/cmd/migrate@latest`
(tải CLI lần đầu, cần mạng). File migration nằm ở `backend/migrations/`. Bản `000001_init`
hiện đang trống — schema thật thêm sau.

## Make targets

```
make infra-up | infra-down | infra-logs
make backend
make ai-setup | ai
make frontend-setup | frontend
make migrate | migrate-down
make help
```

## Placement test — contract (Reading + Listening)

`POST /onboarding/placement-test` sinh đề cho các kỹ năng đã chọn và trả về theo
**section** (đồng nhất cho mọi kỹ năng). Đáp án (`answer_index`) chỉ lưu server-side,
KHÔNG gửi cho client.

```jsonc
{
  "test_id": "uuid",
  "fallback_used": false,
  "sections": [
    { "skill": "reading",
      "passage": "…đoạn đọc…",
      "questions": [ { "id": "reading-1", "prompt": "…", "options": ["…","…","…","…"] } ] },
    { "skill": "listening",
      "audio_url": "https://minio/…clip.mp3",   // phát audio này rồi hiện câu hỏi như Reading
      "audio_error": false,                       // true => audio chưa tạo được, hiện "đang tạo audio, thử lại"
      "questions": [ { "id": "listening-1", "prompt": "…", "options": ["…","…","…","…"] } ] }
  ]
}
```

- Mỗi lần gọi `/generate` (tối đa 6 câu) tạo **một section**; band cao (>6 câu/kỹ năng)
  sẽ có nhiều section cùng kỹ năng, mỗi section một passage/audio riêng.
- **Listening**: ai-service `POST /generate (skill=listening)` tự sinh script rồi gọi
  TTS (`{TTS_BASE_URL}/tts/store`, giọng `TTS_DEFAULT_VOICE`) gắn vào `audio_url`. TTS lỗi
  → `audio_url=null` + `audio_error=true`, KHÔNG làm sập request.
- **FE**: section listening phát `audio_url` (thẻ `<audio controls>`) rồi hiện trắc nghiệm
  giống Reading; nếu `audio_error` thì hiện thông báo tạo audio.

`POST /onboarding/placement-test/submit` nhận `answers: [{question_id, choice_index}]`
(gộp mọi section), chấm theo % tổng tất cả câu (Reading + Listening), map ra band
(≥70% giữ band dự kiến, <70% hạ 1 bậc) và cập nhật `user_profiles.current_band`.

ai-service env liên quan: `TTS_BASE_URL`, `TTS_DEFAULT_VOICE` (mặc định `af_heart`),
`TTS_TIMEOUT_MS`.

## Tiêu chí hoàn thành (self-check)

- [x] `docker compose -f infra/docker-compose.yml up -d` → Postgres + Redis + MinIO.
- [x] `frontend/` `npm run dev` → localhost:3000, `/api/health` ok (build verified).
- [x] `backend/` `go run ./cmd/server` → `/health` ok + ping Postgres & Redis (build/vet verified).
- [x] `ai-service/` `uvicorn` → `/health` ok; `/generate` `/tts` `/stt` trả mock (verified).
- [x] `git init` + `.gitignore` (node_modules, .env, bin, __pycache__, .next, ...).
