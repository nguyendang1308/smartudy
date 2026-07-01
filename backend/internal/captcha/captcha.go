// Package captcha verifies Cloudflare Turnstile tokens server-side.
//
// The browser solves a Turnstile challenge and sends the resulting token with
// the request; the server confirms it with Cloudflare's siteverify endpoint
// before doing any work. Tokens are single-use and short-lived — we only
// verify, never cache a pass. Network/timeout failures fail CLOSED (reject).
package captcha

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const siteverifyURL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

// Verifier checks tokens against Cloudflare using a shared secret.
type Verifier struct {
	secret string
	http   *http.Client
}

func New(secret string) *Verifier {
	return &Verifier{secret: secret, http: &http.Client{Timeout: 5 * time.Second}}
}

type siteverifyResp struct {
	Success    bool     `json:"success"`
	ErrorCodes []string `json:"error-codes"`
}

// Verify reports whether the token is valid. remoteIP is optional (Cloudflare
// uses it for extra signal). Any transport/timeout/decode error returns
// (false, err) so callers reject — fail closed.
func (v *Verifier) Verify(ctx context.Context, token, remoteIP string) (bool, error) {
	form := url.Values{}
	form.Set("secret", v.secret)
	form.Set("response", token)
	if remoteIP != "" {
		form.Set("remoteip", remoteIP)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, siteverifyURL, strings.NewReader(form.Encode()))
	if err != nil {
		return false, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := v.http.Do(req)
	if err != nil {
		return false, fmt.Errorf("captcha: siteverify request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	if err != nil {
		return false, fmt.Errorf("captcha: read body: %w", err)
	}
	var out siteverifyResp
	if err := json.Unmarshal(raw, &out); err != nil {
		return false, fmt.Errorf("captcha: decode body: %w", err)
	}
	if !out.Success {
		return false, fmt.Errorf("captcha: rejected: %v", out.ErrorCodes)
	}
	return true, nil
}
