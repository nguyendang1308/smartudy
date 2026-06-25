package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"

	"smartudy/backend/internal/auth"
	"smartudy/backend/internal/config"
	"smartudy/backend/internal/handler"
	"smartudy/backend/internal/mailer"
	"smartudy/backend/internal/middleware"
	"smartudy/backend/internal/ratelimit"
	"smartudy/backend/internal/service"
	"smartudy/backend/internal/store"
)

func main() {
	cfg := config.Load()
	ctx := context.Background()

	// --- Postgres: connect + ping on startup ---
	pg, err := store.NewPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("postgres: %v", err)
	}
	defer pg.Close()
	log.Println("postgres: connected")

	// --- Redis: connect + ping on startup ---
	rdb, err := store.NewRedis(ctx, cfg.RedisURL)
	if err != nil {
		log.Fatalf("redis: %v", err)
	}
	defer func() { _ = rdb.Close() }()
	log.Println("redis: connected")

	// --- Wiring: stores, services, auth/JWT, mailer, rate limiter ---
	userStore := store.NewUserStore(pg)
	otpStore := store.NewOTPStore(pg)
	mail := mailer.New(cfg)
	jwtSvc := auth.NewJWT(cfg.JWTSecret, cfg.JWTTTL)
	limiter := ratelimit.New(rdb)

	otpSvc := service.NewOTPService(otpStore, mail, service.OTPConfig{
		TTL:         cfg.OTPTTL,
		MaxAttempts: cfg.OTPMaxAttempts,
	}, time.Now)
	authSvc := service.NewAuthService(userStore, otpStore, otpSvc, jwtSvc, limiter, service.AuthConfig{
		ResendCooldown: cfg.OTPResendCooldown,
		MaxResendPerHr: cfg.OTPMaxResendPerHr,
	}, time.Now)
	authHandler := handler.NewAuthHandler(authSvc)

	log.Printf("mailer: %s", cfg.Mailer)

	// --- Router ---
	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(middleware.CORS(cfg.WebOrigin))

	r.Get("/health", handler.Health)

	// --- Auth routes (per-IP rate limited) ---
	r.Route("/auth", func(ar chi.Router) {
		ar.With(middleware.RateLimitByIP(limiter, "register", 10, time.Hour)).
			Post("/register", authHandler.Register)
		ar.With(middleware.RateLimitByIP(limiter, "verify", 20, 10*time.Minute)).
			Post("/verify-otp", authHandler.VerifyOTP)
		ar.With(middleware.RateLimitByIP(limiter, "resend", 10, time.Hour)).
			Post("/resend-otp", authHandler.ResendOTP)
		ar.With(middleware.RateLimitByIP(limiter, "login", 20, 10*time.Minute)).
			Post("/login", authHandler.Login)
	})

	addr := ":" + cfg.APIPort
	srv := &http.Server{
		Addr:         addr,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("backend listening on %s (env=%s)", addr, cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server: %v", err)
		}
	}()

	// --- Graceful shutdown ---
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

	log.Println("shutting down...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown: %v", err)
	}
}
