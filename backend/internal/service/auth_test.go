package service

import (
	"context"
	"errors"
	"regexp"
	"sync"
	"testing"
	"time"

	authpkg "smartudy/backend/internal/auth"
	"smartudy/backend/internal/store"
)

// ---- in-memory fakes -------------------------------------------------------

type fakeUserRepo struct {
	mu     sync.Mutex
	byID   map[string]*store.User
	nextID int
}

func newFakeUserRepo() *fakeUserRepo {
	return &fakeUserRepo{byID: map[string]*store.User{}}
}

func (f *fakeUserRepo) FindByEmail(_ context.Context, email string) (*store.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, u := range f.byID {
		if u.Email == email {
			cp := *u
			return &cp, nil
		}
	}
	return nil, store.ErrNotFound
}

func (f *fakeUserRepo) Create(_ context.Context, email, hash, name string) (*store.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.nextID++
	id := "user-" + itoa(f.nextID)
	u := &store.User{ID: id, Email: email, PasswordHash: &hash, Name: name}
	f.byID[id] = u
	cp := *u
	return &cp, nil
}

func (f *fakeUserRepo) MarkEmailVerified(_ context.Context, userID string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if u, ok := f.byID[userID]; ok {
		u.EmailVerified = true
		now := time.Now()
		u.EmailVerifiedAt = &now
	}
	return nil
}

type fakeOTPRepo struct {
	mu     sync.Mutex
	rows   map[string]*store.EmailOTP
	nextID int
}

func newFakeOTPRepo() *fakeOTPRepo { return &fakeOTPRepo{rows: map[string]*store.EmailOTP{}} }

func (f *fakeOTPRepo) Create(_ context.Context, userID, codeHash, purpose string, expiresAt time.Time) (*store.EmailOTP, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.nextID++
	o := &store.EmailOTP{
		ID: "otp-" + itoa(f.nextID), UserID: userID, CodeHash: codeHash,
		Purpose: purpose, ExpiresAt: expiresAt, CreatedAt: time.Now().Add(time.Duration(f.nextID) * time.Millisecond),
	}
	f.rows[o.ID] = o
	cp := *o
	return &cp, nil
}

func (f *fakeOTPRepo) LatestLive(_ context.Context, userID, purpose string) (*store.EmailOTP, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var latest *store.EmailOTP
	for _, o := range f.rows {
		if o.UserID == userID && o.Purpose == purpose && o.ConsumedAt == nil {
			if latest == nil || o.CreatedAt.After(latest.CreatedAt) {
				latest = o
			}
		}
	}
	if latest == nil {
		return nil, store.ErrNotFound
	}
	cp := *latest
	return &cp, nil
}

func (f *fakeOTPRepo) IncrementAttempts(_ context.Context, id string) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	o := f.rows[id]
	o.Attempts++
	return o.Attempts, nil
}

func (f *fakeOTPRepo) Consume(_ context.Context, id string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	now := time.Now()
	f.rows[id].ConsumedAt = &now
	return nil
}

func (f *fakeOTPRepo) InvalidateLive(_ context.Context, userID, purpose string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	now := time.Now()
	for _, o := range f.rows {
		if o.UserID == userID && o.Purpose == purpose && o.ConsumedAt == nil {
			o.ConsumedAt = &now
		}
	}
	return nil
}

func (f *fakeOTPRepo) CountSince(_ context.Context, userID, purpose string, since time.Time) (int, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	n := 0
	for _, o := range f.rows {
		if o.UserID == userID && o.Purpose == purpose && !o.CreatedAt.Before(since) {
			n++
		}
	}
	return n, nil
}

// captureMailer records the last sent body so tests can extract the OTP code.
type captureMailer struct {
	mu       sync.Mutex
	lastBody string
	sends    int
}

func (m *captureMailer) Send(_, _, text, _ string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.lastBody = text
	m.sends++
	return nil
}

var codeRe = regexp.MustCompile(`\b(\d{6})\b`)

func (m *captureMailer) code() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	return codeRe.FindString(m.lastBody)
}

// fakeLimiter lets tests force a cooldown block.
type fakeLimiter struct {
	block     bool
	remaining time.Duration
}

func (l *fakeLimiter) Cooldown(_ context.Context, _ string, _ time.Duration) (bool, time.Duration) {
	if l.block {
		return false, l.remaining
	}
	return true, 0
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}

// ---- harness ---------------------------------------------------------------

type harness struct {
	auth    *AuthService
	otp     *OTPService
	users   *fakeUserRepo
	otps    *fakeOTPRepo
	mail    *captureMailer
	limiter *fakeLimiter
	now     func() time.Time
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	clock := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	nowFn := func() time.Time { return clock }

	users := newFakeUserRepo()
	otps := newFakeOTPRepo()
	mail := &captureMailer{}
	limiter := &fakeLimiter{}
	jwt := authpkg.NewJWT("test-secret", time.Hour)

	otpSvc := NewOTPService(otps, mail, OTPConfig{TTL: 10 * time.Minute, MaxAttempts: 5}, nowFn)
	authSvc := NewAuthService(users, otps, otpSvc, jwt, limiter,
		AuthConfig{ResendCooldown: 60 * time.Second, MaxResendPerHr: 5}, nowFn)

	return &harness{auth: authSvc, otp: otpSvc, users: users, otps: otps, mail: mail, limiter: limiter, now: nowFn}
}

// ---- tests -----------------------------------------------------------------

func TestRegisterThenVerifySucceeds(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()

	if _, err := h.auth.Register(ctx, "Alice@Example.com", "supersecret", "Alice"); err != nil {
		t.Fatalf("register: %v", err)
	}
	if h.mail.sends != 1 {
		t.Fatalf("expected 1 email, got %d", h.mail.sends)
	}
	code := h.mail.code()
	if len(code) != 6 {
		t.Fatalf("expected 6-digit code in email, got %q", code)
	}

	res, err := h.auth.VerifyOTP(ctx, "alice@example.com", code)
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if res.Token == "" {
		t.Fatal("expected a token on successful verify")
	}
	if !res.User.EmailVerified {
		t.Fatal("user should be marked verified")
	}
}

func TestVerifyWrongCode(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "bob@example.com", "supersecret", "Bob"); err != nil {
		t.Fatalf("register: %v", err)
	}

	_, err := h.auth.VerifyOTP(ctx, "bob@example.com", "000000")
	if !errors.Is(err, ErrCodeMismatch) {
		t.Fatalf("expected ErrCodeMismatch, got %v", err)
	}
}

func TestVerifyExpiredCode(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "carol@example.com", "supersecret", "Carol"); err != nil {
		t.Fatalf("register: %v", err)
	}
	code := h.mail.code()

	// Advance the clock past TTL by swapping the OTP service's clock.
	future := h.now().Add(11 * time.Minute)
	h.otp.now = func() time.Time { return future }

	_, err := h.auth.VerifyOTP(ctx, "carol@example.com", code)
	if !errors.Is(err, ErrCodeExpired) {
		t.Fatalf("expected ErrCodeExpired, got %v", err)
	}
}

func TestVerifyTooManyAttempts(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "dan@example.com", "supersecret", "Dan"); err != nil {
		t.Fatalf("register: %v", err)
	}

	// 5 wrong attempts → on the 5th the counter hits max.
	for range 5 {
		_, _ = h.auth.VerifyOTP(ctx, "dan@example.com", "111111")
	}
	// The next attempt (even with a correct-shaped code) must be locked out.
	_, err := h.auth.VerifyOTP(ctx, "dan@example.com", "222222")
	if !errors.Is(err, ErrTooManyAttempts) {
		t.Fatalf("expected ErrTooManyAttempts, got %v", err)
	}
}

func TestResendCooldown(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "erin@example.com", "supersecret", "Erin"); err != nil {
		t.Fatalf("register: %v", err)
	}

	h.limiter.block = true
	h.limiter.remaining = 42 * time.Second

	remaining, err := h.auth.ResendOTP(ctx, "erin@example.com")
	if !errors.Is(err, ErrResendCooldown) {
		t.Fatalf("expected ErrResendCooldown, got %v", err)
	}
	if remaining != 42*time.Second {
		t.Fatalf("expected 42s remaining, got %v", remaining)
	}
}

func TestResendPerHourLimit(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "fred@example.com", "supersecret", "Fred"); err != nil {
		t.Fatalf("register: %v", err)
	}
	// Register already created 1 OTP. Cooldown is open (fake), so resend until
	// the per-hour ceiling (5) trips.
	var lastErr error
	for range 6 {
		_, lastErr = h.auth.ResendOTP(ctx, "fred@example.com")
	}
	if !errors.Is(lastErr, ErrResendLimit) {
		t.Fatalf("expected ErrResendLimit, got %v", lastErr)
	}
}

func TestRegisterDuplicateVerified(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "gwen@example.com", "supersecret", "Gwen"); err != nil {
		t.Fatalf("register: %v", err)
	}
	code := h.mail.code()
	if _, err := h.auth.VerifyOTP(ctx, "gwen@example.com", code); err != nil {
		t.Fatalf("verify: %v", err)
	}
	// Re-registering a verified email must 409.
	_, err := h.auth.Register(ctx, "gwen@example.com", "supersecret", "Gwen")
	if !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("expected ErrEmailTaken, got %v", err)
	}
}

func TestLoginUnverified(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "hugo@example.com", "supersecret", "Hugo"); err != nil {
		t.Fatalf("register: %v", err)
	}
	_, err := h.auth.Login(ctx, "hugo@example.com", "supersecret")
	if !errors.Is(err, ErrNotVerified) {
		t.Fatalf("expected ErrNotVerified, got %v", err)
	}
}

func TestLoginAfterVerify(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "ivy@example.com", "supersecret", "Ivy"); err != nil {
		t.Fatalf("register: %v", err)
	}
	code := h.mail.code()
	if _, err := h.auth.VerifyOTP(ctx, "ivy@example.com", code); err != nil {
		t.Fatalf("verify: %v", err)
	}
	res, err := h.auth.Login(ctx, "ivy@example.com", "supersecret")
	if err != nil {
		t.Fatalf("login: %v", err)
	}
	if res.Token == "" {
		t.Fatal("expected token on login")
	}
	if _, err := h.auth.Login(ctx, "ivy@example.com", "wrongpass"); !errors.Is(err, ErrInvalidCreds) {
		t.Fatalf("expected ErrInvalidCreds for wrong password, got %v", err)
	}
}

func TestRegisterValidation(t *testing.T) {
	h := newHarness(t)
	ctx := context.Background()
	if _, err := h.auth.Register(ctx, "not-an-email", "supersecret", "X"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for bad email, got %v", err)
	}
	if _, err := h.auth.Register(ctx, "ok@example.com", "short", "X"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for short password, got %v", err)
	}
}
