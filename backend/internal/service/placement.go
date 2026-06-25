package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"golang.org/x/sync/errgroup"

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
	// Context is the reading passage / listening transcript the question refers
	// to (shared across the questions generated together).
	Context string `json:"context"`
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
	Context string   `json:"context"` // passage / transcript the question is about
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
	ai          aiGenerator
	placement   *store.PlacementStore
	ref         *store.ReferenceStore
	concurrency int // max simultaneous /generate calls (1 = sequential)
}

func NewPlacementService(ai aiGenerator, placement *store.PlacementStore, ref *store.ReferenceStore, concurrency int) *PlacementService {
	if concurrency < 1 {
		concurrency = 1
	}
	return &PlacementService{ai: ai, placement: placement, ref: ref, concurrency: concurrency}
}

var placementTopics = map[string][]string{
	"reading":   {"At the office", "A business email", "A product notice", "Travel itinerary", "A job advertisement"},
	"listening": {"Hotel check-in", "A phone message", "An office conversation", "A public announcement", "Ordering at a restaurant"},
}

const maxGenCalls = 6 // safety cap on /generate calls per skill

// genJob is a single /generate call (one batch of questions for one skill).
type genJob struct {
	skillIdx int
	skill    store.Skill
	n        int
	seed     int
	topic    string
}

// GenerateTest assembles a placement test for the chosen skills at the expected
// band, persists it (with answers) and returns the answer-free questions.
//
// Each skill needs questionsPerSkill questions; since /generate caps at 6 per
// call, the work is split into batch jobs that run with bounded concurrency
// (s.concurrency). Total latency drops from sum-of-calls toward slowest-call.
func (s *PlacementService) GenerateTest(
	ctx context.Context,
	userID, certCode, levelRange, bandLevelCode string,
	skills []store.Skill,
	questionsPerSkill int,
) (*PlacementTest, error) {
	// Fallback: no ai-service configured -> instant sample bank, no LLM calls.
	if !s.ai.Configured() {
		var stored []storedQuestion
		for _, sk := range skills {
			for n, q := range fallbackQuestions(sk.Code, questionsPerSkill) {
				stored = append(stored, newStored(sk, n, q, ""))
			}
		}
		return s.persist(ctx, userID, bandLevelCode, levelRange, stored, true)
	}

	// Build batch jobs across all skills.
	var jobs []genJob
	for si, sk := range skills {
		topics := placementTopics[sk.Code]
		if len(topics) == 0 {
			topics = []string{"General English"}
		}
		remaining := questionsPerSkill
		for call := 0; remaining > 0 && call < maxGenCalls; call++ {
			batch := max(min(remaining, 6), 3) // ai-service wants 3..6; surplus trimmed later
			jobs = append(jobs, genJob{skillIdx: si, skill: sk, n: batch, seed: call + 1, topic: topics[call%len(topics)]})
			remaining -= batch
		}
	}

	// Run jobs with bounded concurrency; results indexed by job order. Each job
	// yields its questions and the shared context (passage/transcript) they came
	// from.
	type batchResult struct {
		questions []aiservice.Question
		context   string
	}
	results := make([]batchResult, len(jobs))
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(s.concurrency)
	for i := range jobs {
		i, jb := i, jobs[i]
		g.Go(func() error {
			qs, qctx, err := s.oneBatch(gctx, certCode, jb.skill.Code, levelRange, jb.n, jb.seed, jb.topic)
			if err != nil {
				return err
			}
			results[i] = batchResult{questions: qs, context: qctx}
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return nil, ErrAIUnavailable
	}

	// Reassemble per skill (job order preserved), trim to target, number ids.
	type qWithCtx struct {
		q   aiservice.Question
		ctx string
	}
	bySkill := make([][]qWithCtx, len(skills))
	for i, jb := range jobs {
		for _, q := range results[i].questions {
			bySkill[jb.skillIdx] = append(bySkill[jb.skillIdx], qWithCtx{q: q, ctx: results[i].context})
		}
	}
	var stored []storedQuestion
	for si, sk := range skills {
		items := bySkill[si]
		if len(items) > questionsPerSkill {
			items = items[:questionsPerSkill]
		}
		for n, it := range items {
			stored = append(stored, newStored(sk, n, it.q, it.ctx))
		}
	}
	return s.persist(ctx, userID, bandLevelCode, levelRange, stored, false)
}

func newStored(sk store.Skill, n int, q aiservice.Question, context string) storedQuestion {
	return storedQuestion{
		ID:          fmt.Sprintf("%s-%d", sk.Code, n+1),
		SkillID:     sk.ID,
		SkillCode:   sk.Code,
		Prompt:      q.Prompt,
		Options:     q.Options,
		AnswerIndex: q.AnswerIndex,
		Context:     context,
	}
}

// oneBatch makes a single /generate call (one retry, then give up -> 502).
// Returns the questions plus their shared source context.
func (s *PlacementService) oneBatch(ctx context.Context, certCode, skillCode, levelRange string, n, seed int, topic string) ([]aiservice.Question, string, error) {
	sd := seed
	params := aiservice.GenerateParams{
		Cert: certCode, Skill: skillCode, LevelRange: levelRange,
		Topic: topic, NumQuestions: n, Seed: &sd,
	}
	res, err := s.ai.Generate(ctx, params)
	if err != nil {
		if res, err = s.ai.Generate(ctx, params); err != nil {
			return nil, "", err
		}
	}
	return res.Questions(), res.Context(), nil
}

// persist stores the test payload (with answers) and returns the answer-free view.
func (s *PlacementService) persist(ctx context.Context, userID, bandLevelCode, levelRange string, stored []storedQuestion, fallbackUsed bool) (*PlacementTest, error) {
	payload := placementPayload{BandLevelCode: bandLevelCode, LevelRange: levelRange, Questions: stored}
	blob, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	testID, err := s.placement.Create(ctx, userID, blob)
	if err != nil {
		return nil, err
	}
	return &PlacementTest{TestID: testID, Questions: clientQuestions(stored), FallbackUsed: fallbackUsed}, nil
}

// clientQuestions strips the answers, keeping the context the question refers to.
func clientQuestions(stored []storedQuestion) []ClientQuestion {
	client := make([]ClientQuestion, len(stored))
	for i, q := range stored {
		client[i] = ClientQuestion{ID: q.ID, SkillID: q.SkillID, Prompt: q.Prompt, Options: q.Options, Context: q.Context}
	}
	return client
}

// ExistingTest returns the user's latest un-submitted test if it matches the
// expected band (so re-entering the step doesn't spam the LLM). Returns nil
// when there is none or the band changed (caller should generate a fresh one).
func (s *PlacementService) ExistingTest(ctx context.Context, userID, bandLevelCode string) (*PlacementTest, error) {
	row, err := s.placement.LatestUnsubmitted(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var payload placementPayload
	if err := json.Unmarshal(row.Payload, &payload); err != nil {
		return nil, nil // corrupt -> regenerate
	}
	if payload.BandLevelCode != bandLevelCode {
		return nil, nil // self-assessment changed -> regenerate
	}
	return &PlacementTest{TestID: row.ID, Questions: clientQuestions(payload.Questions), FallbackUsed: false}, nil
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
