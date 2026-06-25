package service

import (
	"context"
	"errors"
	"net/mail"
	"strings"
	"time"

	"smartudy/backend/internal/auth"
	"smartudy/backend/internal/store"
)

const minPasswordLen = 8

// AuthService orchestrates registration, OTP verification, resend, and login.
type AuthService struct {
	users   UserRepo
	otps    OTPRepo
	otp     *OTPService
	jwt     *auth.JWT
	limiter Limiter
	now     Clock

	resendCooldown time.Duration
	maxResendPerHr int
}

// AuthConfig carries AuthService tunables.
type AuthConfig struct {
	ResendCooldown time.Duration
	MaxResendPerHr int
}

func NewAuthService(
	users UserRepo,
	otps OTPRepo,
	otp *OTPService,
	jwt *auth.JWT,
	limiter Limiter,
	cfg AuthConfig,
	now Clock,
) *AuthService {
	if now == nil {
		now = time.Now
	}
	return &AuthService{
		users: users, otps: otps, otp: otp, jwt: jwt, limiter: limiter, now: now,
		resendCooldown: cfg.ResendCooldown,
		maxResendPerHr: cfg.MaxResendPerHr,
	}
}

// AuthResult is returned on successful verify/login.
type AuthResult struct {
	Token string
	User  *store.User
}

func normalizeEmail(email string) string {
	return strings.ToLower(strings.TrimSpace(email))
}

func validRegisterInput(email, password, name string) error {
	if _, err := mail.ParseAddress(email); err != nil {
		return ErrInvalidInput
	}
	if len(password) < minPasswordLen {
		return ErrInvalidInput
	}
	if strings.TrimSpace(name) == "" {
		return ErrInvalidInput
	}
	return nil
}

// Register creates an unverified user and emails an OTP. If the email already
// exists but is unverified, it re-issues a code instead of creating a duplicate.
// Returns the (normalized) email on success.
func (s *AuthService) Register(ctx context.Context, email, password, name string) (string, error) {
	email = normalizeEmail(email)
	if err := validRegisterInput(email, password, name); err != nil {
		return "", err
	}

	existing, err := s.users.FindByEmail(ctx, email)
	switch {
	case err == nil && existing.EmailVerified:
		return "", ErrEmailTaken
	case err == nil && !existing.EmailVerified:
		// Re-issue rather than duplicate; subject to resend throttling.
		if _, rErr := s.throttledIssue(ctx, existing); rErr != nil {
			return "", rErr
		}
		return email, nil
	case errors.Is(err, store.ErrNotFound):
		// fall through to create
	default:
		return "", err
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return "", err
	}
	user, err := s.users.Create(ctx, email, hash, strings.TrimSpace(name))
	if err != nil {
		return "", err
	}
	if err := s.otp.Issue(ctx, user.ID, user.Email, PurposeRegister); err != nil {
		return "", err
	}
	return email, nil
}

// VerifyOTP checks the submitted code and, on success, marks the email verified
// and issues an access token (auto-login).
func (s *AuthService) VerifyOTP(ctx context.Context, email, code string) (*AuthResult, error) {
	email = normalizeEmail(email)
	user, err := s.users.FindByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoActiveCode // neutral: don't reveal account existence
	}
	if err != nil {
		return nil, err
	}

	if err := s.otp.Verify(ctx, user.ID, PurposeRegister, strings.TrimSpace(code)); err != nil {
		return nil, err
	}
	if err := s.users.MarkEmailVerified(ctx, user.ID); err != nil {
		return nil, err
	}
	user.EmailVerified = true

	return s.issueToken(user)
}

// ResendOTP re-issues a code for an unverified account, enforcing a cooldown
// and a per-hour ceiling. Returns the remaining wait when throttled.
//
// To avoid leaking whether an email exists, unknown or already-verified
// accounts return (0, nil) — the same shape as a successful resend.
func (s *AuthService) ResendOTP(ctx context.Context, email string) (time.Duration, error) {
	email = normalizeEmail(email)
	user, err := s.users.FindByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	if user.EmailVerified {
		return 0, nil
	}
	return s.throttledIssue(ctx, user)
}

// throttledIssue applies the resend cooldown + per-hour cap, then issues.
func (s *AuthService) throttledIssue(ctx context.Context, user *store.User) (time.Duration, error) {
	if ok, remaining := s.limiter.Cooldown(ctx, "resend:"+user.Email, s.resendCooldown); !ok {
		return remaining, ErrResendCooldown
	}

	// Per-hour ceiling — DB-backed so it survives a Redis flush.
	since := s.now().Add(-time.Hour)
	count, err := s.otps.CountSince(ctx, user.ID, PurposeRegister, since)
	if err != nil {
		return 0, err
	}
	if count >= s.maxResendPerHr {
		return time.Hour, ErrResendLimit
	}

	if err := s.otp.Issue(ctx, user.ID, user.Email, PurposeRegister); err != nil {
		return 0, err
	}
	return 0, nil
}

// Login authenticates by password. Unverified accounts get ErrNotVerified so
// the handler can return need_verify=true.
func (s *AuthService) Login(ctx context.Context, email, password string) (*AuthResult, error) {
	email = normalizeEmail(email)
	user, err := s.users.FindByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrInvalidCreds
	}
	if err != nil {
		return nil, err
	}
	if user.PasswordHash == nil || !auth.CheckPassword(*user.PasswordHash, password) {
		return nil, ErrInvalidCreds
	}
	if !user.EmailVerified {
		return nil, ErrNotVerified
	}
	return s.issueToken(user)
}

func (s *AuthService) issueToken(user *store.User) (*AuthResult, error) {
	token, err := s.jwt.Issue(user.ID, user.Email, user.Name, s.now())
	if err != nil {
		return nil, err
	}
	return &AuthResult{Token: token, User: user}, nil
}
