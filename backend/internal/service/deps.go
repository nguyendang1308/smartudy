package service

import (
	"context"
	"time"

	"smartudy/backend/internal/store"
)

// The service layer depends on these narrow interfaces rather than the
// concrete stores/limiter, so logic can be unit-tested with in-memory fakes.
// The production *store.UserStore, *store.OTPStore and *ratelimit.Limiter all
// satisfy them.

// UserRepo is the subset of the users store the auth service needs.
type UserRepo interface {
	FindByEmail(ctx context.Context, email string) (*store.User, error)
	Create(ctx context.Context, email, passwordHash, name string) (*store.User, error)
	MarkEmailVerified(ctx context.Context, userID string) error
}

// OTPRepo is the subset of the OTP store the services need.
type OTPRepo interface {
	Create(ctx context.Context, userID, codeHash, purpose string, expiresAt time.Time) (*store.EmailOTP, error)
	LatestLive(ctx context.Context, userID, purpose string) (*store.EmailOTP, error)
	IncrementAttempts(ctx context.Context, id string) (int, error)
	Consume(ctx context.Context, id string) error
	InvalidateLive(ctx context.Context, userID, purpose string) error
	CountSince(ctx context.Context, userID, purpose string, since time.Time) (int, error)
}

// Limiter is the subset of the rate limiter the auth service needs.
type Limiter interface {
	Cooldown(ctx context.Context, key string, d time.Duration) (allowed bool, remaining time.Duration)
}
