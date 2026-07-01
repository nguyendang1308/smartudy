package mailer

import "log"

// Console is a dev Mailer that prints messages to the log instead of sending
// them. Handy for reading OTP codes during local testing.
type Console struct{}

func NewConsole() *Console { return &Console{} }

func (c *Console) Send(to, subject, text, _ string) error {
	// Log the plain-text part — it carries the OTP and is readable in a terminal
	// (the HTML alternative is for real email clients).
	log.Printf("\n[mailer:console] ---------------------------------------------\n"+
		"To:      %s\n"+
		"Subject: %s\n\n%s\n"+
		"-----------------------------------------------------------------\n",
		to, subject, text)
	return nil
}
