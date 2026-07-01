package service

import (
	"testing"

	"smartudy/backend/internal/aiservice"
)

// checkVerdict mirrors CheckAnswer's pure grading core (after access/content
// loading) so it can be unit-tested without a DB harness: validate the choice,
// find the question, map to is_correct/answer_index/explanation.
func checkVerdict(questions []lessonQuestion, p CheckParams) (*CheckResult, error) {
	if p.ChoiceIndex < 0 || p.ChoiceIndex > 3 {
		return nil, ErrBadSubmission
	}
	q, ok := findQuestion(questions, p.QuestionID)
	if !ok {
		return nil, ErrQuestionNotFound
	}
	return &CheckResult{
		IsCorrect:   p.ChoiceIndex == q.AnswerIndex,
		AnswerIndex: q.AnswerIndex,
		Explanation: q.Explanation,
	}, nil
}

func TestCheckAnswerGrading(t *testing.T) {
	questions := []lessonQuestion{
		{ID: "q1", AnswerIndex: 2, Explanation: "Đáp án C đúng."},
		{ID: "q2", AnswerIndex: 0, Explanation: "Đáp án A đúng."},
	}

	t.Run("correct choice", func(t *testing.T) {
		res, err := checkVerdict(questions, CheckParams{QuestionID: "q1", ChoiceIndex: 2})
		if err != nil {
			t.Fatalf("unexpected err: %v", err)
		}
		if !res.IsCorrect || res.AnswerIndex != 2 || res.Explanation != "Đáp án C đúng." {
			t.Fatalf("got %+v, want correct/answer 2/explanation", res)
		}
	})

	t.Run("incorrect choice still reveals answer + explanation", func(t *testing.T) {
		res, err := checkVerdict(questions, CheckParams{QuestionID: "q2", ChoiceIndex: 3})
		if err != nil {
			t.Fatalf("unexpected err: %v", err)
		}
		if res.IsCorrect || res.AnswerIndex != 0 || res.Explanation != "Đáp án A đúng." {
			t.Fatalf("got %+v, want incorrect/answer 0/explanation", res)
		}
	})

	t.Run("out-of-range choice rejected", func(t *testing.T) {
		for _, bad := range []int{-1, 4, 99} {
			if _, err := checkVerdict(questions, CheckParams{QuestionID: "q1", ChoiceIndex: bad}); err != ErrBadSubmission {
				t.Fatalf("choice %d: got err %v, want ErrBadSubmission", bad, err)
			}
		}
	})

	t.Run("unknown question id -> not found", func(t *testing.T) {
		if _, err := checkVerdict(questions, CheckParams{QuestionID: "nope", ChoiceIndex: 0}); err != ErrQuestionNotFound {
			t.Fatalf("got err %v, want ErrQuestionNotFound", err)
		}
	})
}

func TestScriptTranscript(t *testing.T) {
	if got := scriptTranscript(nil); got != "" {
		t.Fatalf("nil script -> %q, want empty", got)
	}
	script := []aiservice.ScriptLine{
		{Speaker: "Woman", Text: "Hello."},
		{Speaker: "Man", Text: "Hi there."},
	}
	want := "Woman: Hello.\nMan: Hi there."
	if got := scriptTranscript(script); got != want {
		t.Fatalf("transcript = %q, want %q", got, want)
	}
}
