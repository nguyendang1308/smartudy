package mailer

import "log"

// Console is a dev Mailer that prints messages to the log instead of sending
// them. Handy for reading OTP codes during local testing.
type Console struct{}

func NewConsole() *Console { return &Console{} }

func (c *Console) Send(to, subject, body string) error {
	log.Printf("\n[mailer:console] ---------------------------------------------\n"+
		"To:      %s\n"+
		"Subject: %s\n\n%s\n"+
		"-----------------------------------------------------------------\n",
		to, subject, body)
	return nil
}
