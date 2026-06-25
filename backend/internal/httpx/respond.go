// Package httpx holds small HTTP helpers: consistent JSON responses and a
// stable error envelope { "error": <message>, "code": <machine-code> }.
package httpx

import (
	"encoding/json"
	"net/http"
)

// JSON writes v as a JSON response with the given status code.
func JSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// ErrorBody is the standard error envelope.
type ErrorBody struct {
	Error string `json:"error"`
	Code  string `json:"code"`
	// RetryAfter, when set, tells the client how many seconds to wait.
	RetryAfter int `json:"retry_after,omitempty"`
	// NeedVerify flags an unverified-email login so the FE can route to OTP.
	NeedVerify bool `json:"need_verify,omitempty"`
}

// Error writes a standard error envelope.
func Error(w http.ResponseWriter, status int, code, message string) {
	JSON(w, status, ErrorBody{Error: message, Code: code})
}

// ErrorWith writes an error envelope after applying optional mutators (e.g. to
// set RetryAfter or NeedVerify).
func ErrorWith(w http.ResponseWriter, status int, code, message string, opts ...func(*ErrorBody)) {
	body := ErrorBody{Error: message, Code: code}
	for _, o := range opts {
		o(&body)
	}
	JSON(w, status, body)
}

// WithRetryAfter sets the retry_after field (seconds) and the Retry-After header.
func WithRetryAfter(seconds int) func(*ErrorBody) {
	return func(b *ErrorBody) { b.RetryAfter = seconds }
}

// WithNeedVerify sets need_verify=true.
func WithNeedVerify() func(*ErrorBody) {
	return func(b *ErrorBody) { b.NeedVerify = true }
}
