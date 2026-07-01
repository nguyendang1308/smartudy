package mailer

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"mime"
	"net/mail"
	"net/smtp"
	"strings"
	"time"

	"smartudy/backend/internal/config"
)

// SMTP sends mail through a standard SMTP server using PLAIN auth + STARTTLS
// (as negotiated by net/smtp.SendMail). Use a STARTTLS port (typically 587);
// implicit-TLS port 465 is NOT supported by net/smtp.SendMail.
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

func (s *SMTP) Send(to, subject, text, html string) error {
	if s.host == "" {
		return fmt.Errorf("smtp: SMTP_HOST is empty")
	}

	addr := s.host + ":" + s.port
	var auth smtp.Auth
	if s.user != "" {
		auth = smtp.PlainAuth("", s.user, s.pass, s.host)
	}

	msg := buildMessage(s.from, to, subject, text, html)
	return smtp.SendMail(addr, auth, envelopeAddr(s.from), []string{to}, msg)
}

// buildMessage assembles an RFC 5322 message. The Subject is RFC 2047
// encoded-word so non-ASCII (Vietnamese) renders correctly; bodies are base64
// so 8-bit UTF-8 survives any SMTP server. When html is non-empty the message
// is multipart/alternative (plain-text first, then HTML — clients render the
// last part they understand).
func buildMessage(from, to, subject, text, html string) []byte {
	fromHeader := from
	if a, err := mail.ParseAddress(from); err == nil {
		fromHeader = a.String() // RFC 2047-encodes the display name when needed
	}

	var b strings.Builder
	b.WriteString("From: ")
	b.WriteString(fromHeader)
	b.WriteString("\r\nTo: ")
	b.WriteString(to)
	b.WriteString("\r\nSubject: ")
	b.WriteString(mime.QEncoding.Encode("utf-8", subject))
	b.WriteString("\r\nDate: ")
	b.WriteString(time.Now().Format(time.RFC1123Z))
	b.WriteString("\r\nMIME-Version: 1.0\r\n")

	if html == "" {
		b.WriteString("Content-Type: text/plain; charset=\"UTF-8\"\r\n")
		b.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
		b.WriteString(wrap76(base64.StdEncoding.EncodeToString([]byte(text))))
		return []byte(b.String())
	}

	boundary := randomBoundary()
	b.WriteString("Content-Type: multipart/alternative; boundary=\"")
	b.WriteString(boundary)
	b.WriteString("\"\r\n\r\n")
	writePart := func(contentType, payload string) {
		b.WriteString("--")
		b.WriteString(boundary)
		b.WriteString("\r\nContent-Type: ")
		b.WriteString(contentType)
		b.WriteString("; charset=\"UTF-8\"\r\n")
		b.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
		b.WriteString(wrap76(base64.StdEncoding.EncodeToString([]byte(payload))))
		b.WriteString("\r\n")
	}
	writePart("text/plain", text)
	writePart("text/html", html)
	b.WriteString("--")
	b.WriteString(boundary)
	b.WriteString("--\r\n")
	return []byte(b.String())
}

// randomBoundary returns a MIME multipart boundary unlikely to collide with any
// body content.
func randomBoundary() string {
	var buf [12]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "smt_alt_boundary_fixed"
	}
	return "smt_" + hex.EncodeToString(buf[:])
}

// wrap76 splits a base64 blob into CRLF-terminated 76-char lines (RFC 2045).
func wrap76(s string) string {
	var b strings.Builder
	for i := 0; i < len(s); i += 76 {
		end := min(i+76, len(s))
		b.WriteString(s[i:end])
		b.WriteString("\r\n")
	}
	return b.String()
}

// envelopeAddr returns the bare address for the SMTP MAIL FROM command.
func envelopeAddr(from string) string {
	if a, err := mail.ParseAddress(from); err == nil {
		return a.Address
	}
	return from
}
