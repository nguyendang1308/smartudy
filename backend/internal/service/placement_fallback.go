package service

import (
	"fmt"

	"smartudy/backend/internal/aiservice"
)

// Built-in sample questions used only when the ai-service is not configured
// (AI_SERVICE_URL empty), so the placement flow still works in bare dev setups.
// These are intentionally simple TOEIC-style items with known answers.

var fallbackBank = map[string][]aiservice.Question{
	"reading": {
		{Prompt: "The meeting has been ____ until next Monday.", Options: []string{"postponed", "post", "posting", "posts"}, AnswerIndex: 0},
		{Prompt: "Please ____ the attached document before the call.", Options: []string{"review", "reviewed", "reviewing", "reviews"}, AnswerIndex: 0},
		{Prompt: "Our office is located ____ the third floor.", Options: []string{"on", "in", "at", "to"}, AnswerIndex: 0},
		{Prompt: "The new policy will take ____ next month.", Options: []string{"effect", "affect", "effort", "effects"}, AnswerIndex: 0},
		{Prompt: "She is responsible ____ the marketing team.", Options: []string{"for", "to", "with", "of"}, AnswerIndex: 0},
		{Prompt: "We look forward to ____ from you soon.", Options: []string{"hearing", "hear", "heard", "hears"}, AnswerIndex: 0},
	},
	"listening": {
		{Prompt: "What does the speaker ask the listener to do?", Options: []string{"Send a report", "Call a client", "Book a room", "Print a file"}, AnswerIndex: 0},
		{Prompt: "Where most likely are the speakers?", Options: []string{"At a hotel", "At a bank", "At an airport", "At a school"}, AnswerIndex: 0},
		{Prompt: "When will the event begin?", Options: []string{"At 9 a.m.", "At noon", "At 3 p.m.", "In the evening"}, AnswerIndex: 0},
		{Prompt: "Why is the woman calling?", Options: []string{"To confirm a reservation", "To cancel an order", "To ask for directions", "To apply for a job"}, AnswerIndex: 0},
		{Prompt: "What problem does the man mention?", Options: []string{"A delayed shipment", "A broken printer", "A missed flight", "A wrong invoice"}, AnswerIndex: 0},
		{Prompt: "What will the listener probably do next?", Options: []string{"Check their email", "Leave the office", "Make a payment", "Sign a contract"}, AnswerIndex: 0},
	},
}

func fallbackQuestions(skillCode string, n int) []aiservice.Question {
	bank := fallbackBank[skillCode]
	if len(bank) == 0 {
		bank = fallbackBank["reading"]
	}
	out := make([]aiservice.Question, 0, n)
	for i := range n {
		base := bank[i%len(bank)]
		q := base // copy
		// keep prompts distinct across repeats
		if i >= len(bank) {
			q.Prompt = fmt.Sprintf("%s (#%d)", base.Prompt, i+1)
		}
		q.Explanation = "Câu hỏi mẫu (ai-service chưa cấu hình)."
		out = append(out, q)
	}
	return out
}
