# Backend (Go) — multi-stage build producing a small static binary.
# Not used in this phase (compose service is commented out); run `go run ./cmd/server` locally.
FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/server ./cmd/server

FROM alpine:3.20
RUN adduser -D -u 10001 appuser
WORKDIR /app
COPY --from=builder /out/server /app/server
COPY --from=builder /src/migrations /app/migrations
USER appuser
EXPOSE 8080
ENTRYPOINT ["/app/server"]
