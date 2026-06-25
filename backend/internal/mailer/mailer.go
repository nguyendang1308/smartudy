// Package mailer abstracts sending transactional email.
//
// Two adapters are provided: a console adapter for development (prints the
// message — including the OTP — to the log) and an SMTP adapter for real
// delivery. Select via the MAILER env var.
package mailer

import (
	"fmt"

	"smartudy/backend/internal/config"
)

// Mailer sends a single email message.
type Mailer interface {
	Send(to, subject, body string) error
}

// New builds a Mailer from config. Defaults to the console adapter.
func New(cfg config.Config) Mailer {
	switch cfg.Mailer {
	case "smtp":
		return NewSMTP(cfg)
	case "console", "":
		return NewConsole()
	default:
		return NewConsole()
	}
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
