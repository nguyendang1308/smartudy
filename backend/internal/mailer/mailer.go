// Package mailer abstracts sending transactional email.
//
// Two adapters are provided: a console adapter for development (prints the
// message — including the OTP — to the log) and an SMTP adapter for real
// delivery. Select via the MAILER env var.
package mailer

import (
	"fmt"
	"log"
	"strings"

	"smartudy/backend/internal/config"
)

// Mailer sends a single email message.
type Mailer interface {
	Send(to, subject, body string) error
}

// New builds a Mailer from config. Defaults to the console adapter.
func New(cfg config.Config) Mailer {
	var base Mailer
	switch cfg.Mailer {
	case "smtp":
		base = NewSMTP(cfg)
	default: // "console" / "" / unknown
		base = NewConsole()
	}
	// Guard against sending to RFC 2606/6761 reserved test domains (example.com,
	// *.test, *.invalid, localhost) — they always bounce, so just log them.
	return &guard{inner: base}
}

var reservedDomains = map[string]bool{
	"example.com": true, "example.net": true, "example.org": true,
	"example": true, "test": true, "invalid": true, "localhost": true,
}

func isReservedDomain(addr string) bool {
	at := strings.LastIndex(addr, "@")
	if at < 0 {
		return false
	}
	d := strings.ToLower(addr[at+1:])
	if reservedDomains[d] {
		return true
	}
	for _, suf := range []string{".test", ".invalid", ".localhost", ".example"} {
		if strings.HasSuffix(d, suf) {
			return true
		}
	}
	return false
}

// guard wraps a Mailer and drops (logs only) mail to non-deliverable test domains.
type guard struct{ inner Mailer }

func (g *guard) Send(to, subject, body string) error {
	if isReservedDomain(to) {
		log.Printf("[mailer] skip send to reserved/test domain: %s (subject=%q)", to, subject)
		return nil
	}
	return g.inner.Send(to, subject, body)
}

// OTPEmail renders the subject and body for a verification-code email (Vietnamese).
func OTPEmail(code string, ttlMinutes int) (subject, body string) {
	subject = "Mã xác thực Smartudy của bạn"
	body = fmt.Sprintf(`Xin chào,

Mã xác thực Smartudy của bạn là:

    %s

Mã có hiệu lực trong %d phút. Vui lòng không chia sẻ mã này với bất kỳ ai.

Nếu bạn không yêu cầu mã này, hãy bỏ qua email.

— Đội ngũ Smartudy`, code, ttlMinutes)
	return subject, body
}
