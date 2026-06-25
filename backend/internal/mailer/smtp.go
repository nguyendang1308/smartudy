package mailer

import (
	"fmt"
	"net/smtp"
	"strings"

	"smartudy/backend/internal/config"
)

// SMTP sends mail through a standard SMTP server using PLAIN auth + STARTTLS
// (as negotiated by net/smtp.SendMail).
type SMTP struct {
	host string
	port string
	user string
	pass string
	from string
}

func NewSMTP(cfg config.Config) *SMTP {
	return &SMTP{
		host: cfg.SMTPHost,
		port: cfg.SMTPPort,
		user: cfg.SMTPUser,
		pass: cfg.SMTPPass,
		from: cfg.SMTPFrom,
	}
}

func (s *SMTP) Send(to, subject, body string) error {
	if s.host == "" {
		return fmt.Errorf("smtp: SMTP_HOST is empty")
	}

	addr := s.host + ":" + s.port
	var auth smtp.Auth
	if s.user != "" {
		auth = smtp.PlainAuth("", s.user, s.pass, s.host)
	}

	msg := buildMessage(s.from, to, subject, body)
	return smtp.SendMail(addr, auth, extractAddr(s.from), []string{to}, msg)
}

// buildMessage assembles a minimal RFC 5322 message with UTF-8 headers.
func buildMessage(from, to, subject, body string) []byte {
	var b strings.Builder
	b.WriteString("From: ")
	b.WriteString(from)
	b.WriteString("\r\nTo: ")
	b.WriteString(to)
	b.WriteString("\r\nSubject: ")
	b.WriteString(subject)
	b.WriteString("\r\nMIME-Version: 1.0\r\n")
	b.WriteString("Content-Type: text/plain; charset=\"UTF-8\"\r\n")
	b.WriteString("\r\n")
	b.WriteString(body)
	return []byte(b.String())
}

// extractAddr pulls the bare address out of a "Name <addr>" From header.
func extractAddr(from string) string {
	if i := strings.LastIndex(from, "<"); i >= 0 {
		if j := strings.LastIndex(from, ">"); j > i {
			return from[i+1 : j]
		}
	}
	return from
}
