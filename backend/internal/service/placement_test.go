package service

import "testing"

func TestGradeAnswers(t *testing.T) {
	questions := []storedQuestion{
		{ID: "reading-1", AnswerIndex: 0},
		{ID: "reading-2", AnswerIndex: 2},
		{ID: "listening-1", AnswerIndex: 1},
		{ID: "listening-2", AnswerIndex: 3},
	}

	t.Run("all correct", func(t *testing.T) {
		correct, total := gradeAnswers(questions, []SubmittedAnswer{
			{"reading-1", 0}, {"reading-2", 2}, {"listening-1", 1}, {"listening-2", 3},
		})
		if correct != 4 || total != 4 {
			t.Fatalf("got %d/%d, want 4/4", correct, total)
		}
	})

	t.Run("some wrong", func(t *testing.T) {
		correct, total := gradeAnswers(questions, []SubmittedAnswer{
			{"reading-1", 0}, {"reading-2", 0}, {"listening-1", 1}, {"listening-2", 0},
		})
		if correct != 2 || total != 4 {
			t.Fatalf("got %d/%d, want 2/4", correct, total)
		}
	})

	t.Run("missing answers count as wrong", func(t *testing.T) {
		correct, total := gradeAnswers(questions, []SubmittedAnswer{{"reading-1", 0}})
		if correct != 1 || total != 4 {
			t.Fatalf("got %d/%d, want 1/4", correct, total)
		}
	})

	t.Run("duplicate answer ignored", func(t *testing.T) {
		correct, total := gradeAnswers(questions, []SubmittedAnswer{
			{"reading-1", 0}, {"reading-1", 0}, // duplicate must not double-count
		})
		if correct != 1 || total != 4 {
			t.Fatalf("got %d/%d, want 1/4", correct, total)
		}
	})

	t.Run("unknown question id ignored", func(t *testing.T) {
		correct, total := gradeAnswers(questions, []SubmittedAnswer{{"ghost-9", 0}})
		if correct != 0 || total != 4 {
			t.Fatalf("got %d/%d, want 0/4", correct, total)
		}
	})
}

// End-to-end-ish: 7/10 correct at intermediate -> stays; 6/10 -> drops a band.
func TestGradeThenBand(t *testing.T) {
	questions := make([]storedQuestion, 10)
	for i := range questions {
		questions[i] = storedQuestion{ID: itoaTest(i), AnswerIndex: 0}
	}
	answer := func(correct int) []SubmittedAnswer {
		out := make([]SubmittedAnswer, 10)
		for i := range out {
			choice := 0
			if i >= correct {
				choice = 1 // wrong
			}
			out[i] = SubmittedAnswer{QuestionID: itoaTest(i), ChoiceIndex: choice}
		}
		return out
	}

	c, total := gradeAnswers(questions, answer(7))
	if got := FinalBand("intermediate", ScorePercent(c, total)); got != "intermediate" {
		t.Fatalf("7/10 -> %s, want intermediate", got)
	}
	c, total = gradeAnswers(questions, answer(6))
	if got := FinalBand("intermediate", ScorePercent(c, total)); got != "elementary" {
		t.Fatalf("6/10 -> %s, want elementary", got)
	}
}

func itoaTest(n int) string {
	return "q" + string(rune('0'+n))
}
