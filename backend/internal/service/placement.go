package service

import (
	"context"
	"encoding/json"
	"fmt"

	"smartudy/backend/internal/aiservice"
	"smartudy/backend/internal/store"
)

// ----- placement payload (persisted server-side, includes answers) -----

type storedQuestion struct {
	ID          string   `json:"id"`
	SkillID     string   `json:"skill_id"`
	SkillCode   string   `json:"skill_code"`
	Prompt      string   `json:"prompt"`
	Options     []string `json:"options"`
	AnswerIndex int      `json:"answer_index"`
}

type placementPayload struct {
	BandLevelCode string           `json:"band_level_code"`
	LevelRange    string           `json:"level_range"`
	Questions     []storedQuestion `json:"questions"`
}

// ClientQuestion is the answer-free shape returned to the browser.
type ClientQuestion struct {
	ID      string   `json:"id"`
	SkillID string   `json:"skill_id"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}

// PlacementTest is the GenerateTest result.
type PlacementTest struct {
	TestID       string
	Questions    []ClientQuestion
	FallbackUsed bool
}

// SubmittedAnswer is one client answer.
type SubmittedAnswer struct {
	QuestionID  string `json:"question_id"`
	ChoiceIndex int    `json:"choice_index"`
}

// PlacementResult is the graded outcome.
type PlacementResult struct {
	LevelCode string
	Label     string
	CEFR      string
	BandRange string // "min-max"
	Correct   int
	Total     int
}

// aiGenerator is the slice of the ai-service client placement needs (also lets
// tests inject a stub).
type aiGenerator interface {
	Configured() bool
	Generate(ctx context.Context, p aiservice.GenerateParams) (*aiservice.GenerateResult, error)
}

// PlacementService builds and grades placement tests.
type PlacementService struct {
	ai        aiGenerator
	placement *store.PlacementStore
	ref       *store.ReferenceStore
}

func NewPlacementService(ai aiGenerator, placement *store.PlacementStore, ref *store.ReferenceStore) *PlacementService {
	return &PlacementService{ai: ai, placement: placement, ref: ref}
}

var placementTopics = map[string][]string{
	"reading":   {"At the office", "A business email", "A product notice", "Travel itinerary", "A job advertisement"},
	"listening": {"Hotel check-in", "A phone message", "An office conversation", "A public announcement", "Ordering at a restaurant"},
}

const maxGenCalls = 6 // safety cap on /generate calls per skill

// GenerateTest assembles a placement test for the chosen skills at the expected
// band, persists it (with answers) and returns the answer-free questions.
func (s *PlacementService) GenerateTest(
	ctx context.Context,
	userID, certCode, levelRange, bandLevelCode string,
	skills []store.Skill,
	questionsPerSkill int,
) (*PlacementTest, error) {
	var stored []storedQuestion
	fallbackUsed := false

	for _, sk := range skills {
		qs, fb, err := s.questionsForSkill(ctx, certCode, sk.Code, levelRange, questionsPerSkill)
		if err != nil {
			return nil, err
		}
		fallbackUsed = fallbackUsed || fb
		for n, q := range qs {
			stored = append(stored, storedQuestion{
				ID:          fmt.Sprintf("%s-%d", sk.Code, n+1),
				SkillID:     sk.ID,
				SkillCode:   sk.Code,
				Prompt:      q.Prompt,
				Options:     q.Options,
				AnswerIndex: q.AnswerIndex,
			})
		}
	}

	payload := placementPayload{BandLevelCode: bandLevelCode, LevelRange: levelRange, Questions: stored}
	blob, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	testID, err := s.placement.Create(ctx, userID, blob)
	if err != nil {
		return nil, err
	}

	client := make([]ClientQuestion, len(stored))
	for i, q := range stored {
		client[i] = ClientQuestion{ID: q.ID, SkillID: q.SkillID, Prompt: q.Prompt, Options: q.Options}
	}
	return &PlacementTest{TestID: testID, Questions: client, FallbackUsed: fallbackUsed}, nil
}

// questionsForSkill sources n questions for one skill. Uses the ai-service when
// configured (multiple /generate calls, since each caps at 6 questions); falls
// back to a sample bank only when the ai-service is not configured.
func (s *PlacementService) questionsForSkill(ctx context.Context, certCode, skillCode, levelRange string, n int) ([]aiservice.Question, bool, error) {
	if !s.ai.Configured() {
		return fallbackQuestions(skillCode, n), true, nil
	}

	topics := placementTopics[skillCode]
	if len(topics) == 0 {
		topics = []string{"General English"}
	}

	var out []aiservice.Question
	for call := 0; len(out) < n && call < maxGenCalls; call++ {
		remaining := n - len(out)
		// ai-service requires 3..6 questions/lesson; trim any surplus below.
		batch := max(min(remaining, 6), 3)
		seed := call + 1
		params := aiservice.GenerateParams{
			Cert:         certCode,
			Skill:        skillCode,
			LevelRange:   levelRange,
			Topic:        topics[call%len(topics)],
			NumQuestions: batch,
			Seed:         &seed,
		}
		res, err := s.ai.Generate(ctx, params)
		if err != nil {
			// one retry, then give up -> 502
			res, err = s.ai.Generate(ctx, params)
			if err != nil {
				return nil, false, ErrAIUnavailable
			}
		}
		out = append(out, res.Questions()...)
	}
	if len(out) > n {
		out = out[:n]
	}
	return out, false, nil
}

// gradeAnswers counts correct answers against the stored questions. total is
// the number of questions in the test (unanswered/extra answers count as
// wrong); duplicate answers for the same question are ignored after the first.
func gradeAnswers(questions []storedQuestion, answers []SubmittedAnswer) (correct, total int) {
	answerByID := make(map[string]int, len(questions))
	for _, q := range questions {
		answerByID[q.ID] = q.AnswerIndex
	}
	total = len(questions)
	seen := map[string]bool{}
	for _, a := range answers {
		if seen[a.QuestionID] {
			continue
		}
		seen[a.QuestionID] = true
		if want, ok := answerByID[a.QuestionID]; ok && want == a.ChoiceIndex {
			correct++
		}
	}
	return correct, total
}

// ScoreTest grades a submission against the stored answers and persists the
// result band + score. Returns the placed band details.
func (s *PlacementService) ScoreTest(ctx context.Context, userID, testID string, answers []SubmittedAnswer) (*PlacementResult, error) {
	row, err := s.placement.Get(ctx, testID, userID)
	if err == store.ErrNotFound {
		return nil, ErrPlacementNotFound
	}
	if err != nil {
		return nil, err
	}

	var payload placementPayload
	if err := json.Unmarshal(row.Payload, &payload); err != nil {
		return nil, err
	}

	correct, total := gradeAnswers(payload.Questions, answers)
	pct := ScorePercent(correct, total)
	finalLevel := FinalBand(payload.BandLevelCode, pct)

	band, err := s.ref.GetBandByLevelCode(ctx, finalLevel)
	if err != nil {
		return nil, err
	}
	if err := s.placement.SetResult(ctx, testID, finalLevel, pct); err != nil {
		return nil, err
	}

	res := &PlacementResult{
		LevelCode: finalLevel,
		BandRange: fmt.Sprintf("%d-%d", band.MinScore, band.MaxScore),
		Correct:   correct,
		Total:     total,
	}
	if band.Label != nil {
		res.Label = *band.Label
	}
	if band.CEFR != nil {
		res.CEFR = *band.CEFR
	}
	return res, nil
}
