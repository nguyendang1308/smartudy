// Package mailer abstracts sending transactional email.
//
// Two adapters are provided: a console adapter for development (prints the
// message — including the OTP — to the log) and an SMTP adapter for real
// delivery. Select via the MAILER env var.
package mailer

import (
	"fmt"
	"log"
	"strconv"
	"strings"

	"smartudy/backend/internal/config"
)

// Mailer sends a single email message. text is the plain-text body (always
// sent); html is an optional richer alternative — when non-empty the message
// goes out as multipart/alternative so clients pick the best they can render.
type Mailer interface {
	Send(to, subject, text, html string) error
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

func (g *guard) Send(to, subject, text, html string) error {
	if isReservedDomain(to) {
		log.Printf("[mailer] skip send to reserved/test domain: %s (subject=%q)", to, subject)
		return nil
	}
	return g.inner.Send(to, subject, text, html)
}

// OTPEmail renders the subject, plain-text body and HTML body for a
// verification-code email (Vietnamese). The text part is the deliverability
// fallback; the HTML part is the branded version most clients will show.
func OTPEmail(code string, ttlMinutes int) (subject, text, html string) {
	subject = "Mã xác thực Smartudy của bạn"
	text = fmt.Sprintf(`Xin chào,

Mã xác thực Smartudy của bạn là:

    %s

Mã có hiệu lực trong %d phút. Vui lòng không chia sẻ mã này với bất kỳ ai.

Nếu bạn không yêu cầu mã này, hãy bỏ qua email.

— Đội ngũ Smartudy`, code, ttlMinutes)
	html = otpHTML(code, ttlMinutes)
	return subject, text, html
}

// otpHTML builds an email-safe (inline-styled, table-based) branded OTP email.
// Gmail/Outlook strip <style>/<head> and won't load web fonts, so everything is
// inline with system-font stacks and a solid-color fallback under the gradient.
func otpHTML(code string, ttlMinutes int) string {
	tpl := `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1eefb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f1eefb;">Mã xác thực Smartudy của bạn là {{CODE}} — hết hạn sau {{TTL}} phút.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1eefb;">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0" style="width:480px;max-width:100%;background:#ffffff;border-radius:22px;overflow:hidden;box-shadow:0 14px 44px rgba(45,26,98,.14);">
<tr><td style="background-color:#6F4FE3;background-image:linear-gradient(120deg,#6F4FE3 0%,#8C6FEA 52%,#E0529C 100%);padding:26px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><div style="width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,.18);text-align:center;line-height:40px;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:22px;color:#ffffff;">S</div></td>
<td style="vertical-align:middle;padding-left:12px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-weight:700;font-size:21px;color:#ffffff;letter-spacing:-.3px;">Smartudy</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 36px 6px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<div style="font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#8C6FEA;">Xác thực email</div>
<h1 style="margin:8px 0 10px;font-size:22px;line-height:1.25;color:#1c1340;font-weight:800;">Mã xác thực của bạn</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#5b5470;">Nhập mã bên dưới để hoàn tất đăng ký Smartudy và bắt đầu hành trình TOEIC cùng Luna nhé.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:#f5f2ff;border:1px solid #e7e0fb;border-radius:16px;padding:20px 12px;">
<div style="font-family:'SFMono-Regular',Menlo,Consolas,'Courier New',monospace;font-size:40px;font-weight:700;letter-spacing:12px;color:#3a2a7a;text-indent:12px;">{{CODE}}</div>
</td></tr></table>
<p style="margin:18px 0 0;font-size:13.5px;line-height:1.6;color:#6b6480;">⏱️ Mã hết hạn sau <strong style="color:#1c1340;">{{TTL}} phút</strong>. 🔒 Tuyệt đối không chia sẻ mã này với bất kỳ ai — kể cả người tự xưng là Smartudy.</p>
<p style="margin:14px 0 26px;font-size:13.5px;line-height:1.6;color:#9690ab;">Nếu bạn không yêu cầu mã này, hãy bỏ qua email — tài khoản của bạn vẫn an toàn.</p>
</td></tr>
<tr><td style="padding:18px 36px 28px;border-top:1px solid #efecf7;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<p style="margin:0;font-size:12.5px;color:#a8a2bd;">© Smartudy · Học TOEIC cùng AI</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
	tpl = strings.ReplaceAll(tpl, "{{CODE}}", code)
	tpl = strings.ReplaceAll(tpl, "{{TTL}}", strconv.Itoa(ttlMinutes))
	return tpl
}
