package service

import "errors"

// Sentinel errors returned by the auth/OTP services. Handlers map these to
// HTTP status codes + stable error codes in the JSON body.
var (
	ErrEmailTaken      = errors.New("email already registered")
	ErrInvalidInput    = errors.New("invalid input")
	ErrInvalidCreds    = errors.New("invalid credentials")
	ErrNotVerified     = errors.New("email not verified")
	ErrNoActiveCode    = errors.New("no active code")
	ErrCodeExpired     = errors.New("code expired")
	ErrCodeMismatch    = errors.New("code mismatch")
	ErrTooManyAttempts = errors.New("too many attempts")
	ErrResendCooldown  = errors.New("resend cooldown")
	ErrResendLimit     = errors.New("resend limit reached")
)
