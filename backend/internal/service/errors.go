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

	// Onboarding
	ErrCertNotFound         = errors.New("certificate not found")
	ErrSkillNotFound        = errors.New("skill not found or inactive")
	ErrCompanionNotFound    = errors.New("companion not found")
	ErrInvalidCertMode      = errors.New("invalid cert mode")
	ErrNoTarget             = errors.New("target certificate not set")
	ErrNoAssessment         = errors.New("self-assessment not completed")
	ErrTestNotAllowed       = errors.New("placement test not applicable")
	ErrSkipNotAllowed       = errors.New("skip-test not allowed at this level")
	ErrPlacementNotFound    = errors.New("placement test not found")
	ErrIncompleteOnboarding = errors.New("onboarding steps incomplete")
	ErrAIUnavailable        = errors.New("ai service unavailable")

	// Companion voice
	ErrVoiceNotConfigured = errors.New("companion has no voice profile")
	ErrTTSUnavailable     = errors.New("tts service unavailable")

	// Learning loop (lesson / attempt)
	ErrNodeNotFound     = errors.New("node not found")
	ErrNodeLocked       = errors.New("node not accessible")  // no progress row or locked
	ErrNotALesson       = errors.New("node is not a lesson") // checkpoint/boss have no content yet
	ErrNoContent        = errors.New("node has no generated content")
	ErrBadSubmission    = errors.New("invalid submission")
	ErrQuestionNotFound = errors.New("question not found in lesson")
)
