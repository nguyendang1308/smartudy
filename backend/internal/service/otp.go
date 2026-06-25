package service

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"time"

	"golang.org/x/crypto/bcrypt"

	"smartudy/backend/internal/mailer"
	"smartudy/backend/internal/store"
)

// PurposeRegister is the OTP purpose for email-verification at sign-up.
const PurposeRegister = "register"

// Clock returns the current time. Injected so tests can control it.
type Clock func() time.Time

// OTPService generates, sends, and verifies email one-time codes.
type OTPService struct {
	otps   OTPRepo
	mail   mailer.Mailer
	now    Clock
	ttl    time.Duration
	maxTry int
}

// OTPConfig carries the tunables OTPService needs.
type OTPConfig struct {
	TTL         time.Duration
	MaxAttempts int
}

func NewOTPService(otps OTPRepo, mail mailer.Mailer, cfg OTPConfig, now Clock) *OTPService {
	if now == nil {
		now = time.Now
	}
	return &OTPService{otps: otps, mail: mail, now: now, ttl: cfg.TTL, maxTry: cfg.MaxAttempts}
}

// generateCode returns a uniformly-random 6-digit string using crypto/rand.
func generateCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// Issue creates a fresh OTP for the user, invalidating any prior live codes,
// and emails it. The raw code is never persisted or returned.
func (s *OTPService) Issue(ctx context.Context, userID, email, purpose string) error {
	if err := s.otps.InvalidateLive(ctx, userID, purpose); err != nil {
		return err
	}

	code, err := generateCode()
	if err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	expiresAt := s.now().Add(s.ttl)
	if _, err := s.otps.Create(ctx, userID, string(hash), purpose, expiresAt); err != nil {
		return err
	}

	subject, body := mailer.OTPEmail(code, int(s.ttl.Minutes()))
	return s.mail.Send(email, subject, body)
}

// Verify checks a submitted code against the latest live OTP for the user.
// Returns nil on success (and consumes the code). Maps failures to the
// sentinel errors so the caller can choose status codes.
func (s *OTPService) Verify(ctx context.Context, userID, purpose, code string) error {
	otp, err := s.otps.LatestLive(ctx, userID, purpose)
	if errors.Is(err, store.ErrNotFound) {
		return ErrNoActiveCode
	}
	if err != nil {
		return err
	}

	if s.now().After(otp.ExpiresAt) {
		return ErrCodeExpired
	}
	if otp.Attempts >= s.maxTry {
		return ErrTooManyAttempts
	}

	// bcrypt.CompareHashAndPassword is constant-time.
	if bcrypt.CompareHashAndPassword([]byte(otp.CodeHash), []byte(code)) != nil {
		attempts, incErr := s.otps.IncrementAttempts(ctx, otp.ID)
		if incErr != nil {
			return incErr
		}
		if attempts >= s.maxTry {
			return ErrTooManyAttempts
		}
		return ErrCodeMismatch
	}

	return s.otps.Consume(ctx, otp.ID)
}
