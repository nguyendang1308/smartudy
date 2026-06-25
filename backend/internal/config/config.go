package config

import (
	"log"
	"os"
	"strconv"
	"time"

	"github.com/joho/godotenv"
)

// Config holds runtime configuration loaded from the environment.
type Config struct {
	AppEnv      string
	APIPort     string
	WebOrigin   string
	DatabaseURL string
	RedisURL    string

	MinioEndpoint  string
	MinioAccessKey string
	MinioSecretKey string

	// AI service (lesson / placement generation)
	AIServiceURL     string
	AIServiceTimeout time.Duration
	// Max simultaneous /generate calls when building a placement test. Keep at
	// 1 unless the model server has context headroom per parallel slot
	// (e.g. llama-server -c 16384 -np 4); otherwise concurrent calls 502.
	AIGenerateConcurrency int

	// Auth / JWT
	JWTSecret string
	JWTTTL    time.Duration

	// OTP
	OTPTTL            time.Duration
	OTPResendCooldown time.Duration
	OTPMaxAttempts    int
	OTPMaxResendPerHr int

	// Mailer
	Mailer   string // "console" | "smtp"
	SMTPHost string
	SMTPPort string
	SMTPUser string
	SMTPPass string
	SMTPFrom string
}

// Load reads config from .env (if present) and the process environment.
// Real environment variables always take precedence over .env values.
func Load() Config {
	if err := godotenv.Load(); err != nil {
		log.Println("config: no .env file found, using process environment")
	}

	return Config{
		AppEnv:      getEnv("APP_ENV", "development"),
		APIPort:     getEnv("API_PORT", "8080"),
		WebOrigin:   getEnv("WEB_ORIGIN", "http://localhost:3000"),
		DatabaseURL: getEnv("DATABASE_URL", "postgres://smartudy:smartudy@localhost:5432/smartudy?sslmode=disable"),
		RedisURL:    getEnv("REDIS_URL", "redis://localhost:6379"),

		MinioEndpoint:  getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinioAccessKey: getEnv("MINIO_ACCESS_KEY", "minioadmin"),
		MinioSecretKey: getEnv("MINIO_SECRET_KEY", "minioadmin"),

		// Unset -> default; set to "" -> explicitly disabled (placement falls
		// back to a built-in sample question bank).
		AIServiceURL:          lookupEnv("AI_SERVICE_URL", "http://localhost:9000"),
		AIServiceTimeout:      getDuration("AI_SERVICE_TIMEOUT", 60*time.Second),
		AIGenerateConcurrency: getInt("AI_GENERATE_CONCURRENCY", 1),

		JWTSecret: getEnv("JWT_SECRET", "dev-insecure-change-me"),
		JWTTTL:    getDuration("JWT_TTL", 24*time.Hour),

		OTPTTL:            getDuration("OTP_TTL", 10*time.Minute),
		OTPResendCooldown: getDuration("OTP_RESEND_COOLDOWN", 60*time.Second),
		OTPMaxAttempts:    getInt("OTP_MAX_ATTEMPTS", 5),
		OTPMaxResendPerHr: getInt("OTP_MAX_RESEND_PER_HOUR", 5),

		Mailer:   getEnv("MAILER", "console"),
		SMTPHost: getEnv("SMTP_HOST", ""),
		SMTPPort: getEnv("SMTP_PORT", "587"),
		SMTPUser: getEnv("SMTP_USER", ""),
		SMTPPass: getEnv("SMTP_PASS", ""),
		SMTPFrom: getEnv("SMTP_FROM", "Smartudy <no-reply@smartudy.app>"),
	}
}

func getEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

// lookupEnv honors an explicitly-set empty value (returns "") and only uses the
// fallback when the variable is entirely unset. Useful for optional URLs that
// can be disabled by setting them blank.
func lookupEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok {
		return v
	}
	return fallback
}

func getDuration(key string, fallback time.Duration) time.Duration {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			return d
		}
		log.Printf("config: invalid duration for %s=%q, using default %s", key, v, fallback)
	}
	return fallback
}

func getInt(key string, fallback int) int {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
		log.Printf("config: invalid int for %s=%q, using default %d", key, v, fallback)
	}
	return fallback
}
