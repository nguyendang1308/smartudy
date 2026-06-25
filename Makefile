.PHONY: help infra-up infra-down infra-logs backend ai ai-setup frontend frontend-setup migrate migrate-up migrate-down migrate-create

DATABASE_URL ?= postgres://smartudy:smartudy@localhost:5432/smartudy?sslmode=disable
COMPOSE := docker compose -f infra/docker-compose.yml
MIGRATE := go run -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest

help:
	@echo "Smartudy — make targets"
	@echo "  make infra-up      - start Postgres + Redis + MinIO (docker compose)"
	@echo "  make infra-down    - stop infra (keeps volumes)"
	@echo "  make infra-logs    - tail infra logs"
	@echo "  make backend       - run Go backend            -> http://localhost:8080"
	@echo "  make ai-setup      - create ai-service venv + install deps"
	@echo "  make ai            - run FastAPI AI service     -> http://localhost:9000"
	@echo "  make frontend-setup- npm install for frontend"
	@echo "  make frontend      - run Next.js dev server     -> http://localhost:3000"
	@echo "  make migrate-up    - apply all DB migrations"
	@echo "  make migrate-down  - roll back the last migration"
	@echo "  make migrate-create name=<n> - scaffold a new migration pair"

infra-up:
	$(COMPOSE) up -d

infra-down:
	$(COMPOSE) down

infra-logs:
	$(COMPOSE) logs -f

backend:
	cd backend && go run ./cmd/server

ai-setup:
	cd ai-service && python -m venv .venv
	@echo "Now activate the venv and run: pip install -r ai-service/requirements.txt"

ai:
	cd ai-service && uvicorn app.main:app --reload --host 0.0.0.0 --port 9000

frontend-setup:
	cd frontend && npm install

frontend:
	cd frontend && npm run dev

migrate-up:
	$(MIGRATE) -path backend/migrations -database "$(DATABASE_URL)" up

# alias kept for convenience
migrate: migrate-up

migrate-down:
	$(MIGRATE) -path backend/migrations -database "$(DATABASE_URL)" down 1

migrate-create:
	@test -n "$(name)" || (echo "Usage: make migrate-create name=<migration_name>"; exit 1)
	$(MIGRATE) create -ext sql -dir backend/migrations -seq $(name)
