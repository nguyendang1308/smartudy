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

// storedQuestion is one MCQ with its correct answer (kept server-side, never
// sent to the client during a test).
type storedQuestion struct {
	ID          string   `json:"id"`
	Prompt      string   `json:"prompt"`
	Options     []string `json:"options"`
	AnswerIndex int      `json:"answer_index"`
}

// storedSection groups the questions from one /generate batch with their source
// material: a reading passage, or (for listening) the synthesized audio_url.
type storedSection struct {
	Skill      string           `json:"skill"`    // "reading" | "listening"
	SkillID    string           `json:"skill_id"` // reference skill id
	Passage    string           `json:"passage,omitempty"`
	AudioURL   string           `json:"audio_url,omitempty"`
	AudioError bool             `json:"audio_error,omitempty"`
	Questions  []storedQuestion `json:"questions"`
}

type placementPayload struct {
	BandLevelCode string          `json:"band_level_code"`
	LevelRange    string          `json:"level_range"`
	Sections      []storedSection `json:"sections"`
}

// ----- answer-free client view (grouped into sections) -----

// ClientQuestion is the answer-free shape returned to the browser.
type ClientQuestion struct {
	ID      string   `json:"id"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}

// ClientSection is one section as the client sees it: a passage (reading) or an
// audio_url (listening) plus its answer-free questions.
type ClientSection struct {
	Skill      string           `json:"skill"`
	Passage    string           `json:"passage,omitempty"`
	AudioURL   string           `json:"audio_url,omitempty"`
	AudioError bool             `json:"audio_error,omitempty"`
	Questions  []ClientQuestion `json:"questions"`
}

// PlacementTest is the GenerateTest result (client-facing).
type PlacementTest struct {
	TestID       string
	Sections     []ClientSection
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
// Each batch becomes one section in the test.
type genJob struct {
	skillIdx int
	skill    store.Skill
	n        int
	seed     int
	topic    string
}

// GenerateTest assembles a placement test for the chosen skills at the expected
// band, persists it (with answers) and returns the answer-free sections.
//
// Each skill needs questionsPerSkill questions; since /generate caps at 6 per
// call, the work is split into batch jobs that run with bounded concurrency
// (s.concurrency). Each batch yields one section carrying its own source
// material — a reading passage, or a synthesized listening audio_url.
func (s *PlacementService) GenerateTest(
	ctx context.Context,
	userID, certCode, levelRange, bandLevelCode string,
	skills []store.Skill,
	questionsPerSkill int,
) (*PlacementTest, error) {
	// Fallback: no ai-service configured -> instant sample bank, no LLM/TTS calls.
	if !s.ai.Configured() {
		var sections []storedSection
		for _, sk := range skills {
			stored := make([]storedQuestion, 0, questionsPerSkill)
			for n, q := range fallbackQuestions(sk.Code, questionsPerSkill) {
				stored = append(stored, storedQuestion{
					ID:          fmt.Sprintf("%s-%d", sk.Code, n+1),
					Prompt:      q.Prompt,
					Options:     q.Options,
					AnswerIndex: q.AnswerIndex,
				})
			}
			sec := storedSection{Skill: sk.Code, SkillID: sk.ID, Questions: stored}
			// Sample bank has no passage/audio; flag listening so the client can
			// show "audio unavailable" rather than a broken player.
			if sk.Code == "listening" {
				sec.AudioError = true
			}
			sections = append(sections, sec)
		}
		return s.persist(ctx, userID, bandLevelCode, levelRange, sections, true)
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

	// Run jobs with bounded concurrency; results indexed by job order.
	results := make([]*aiservice.GenerateResult, len(jobs))
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(s.concurrency)
	for i := range jobs {
		i, jb := i, jobs[i]
		g.Go(func() error {
			res, err := s.oneBatch(gctx, certCode, jb.skill.Code, levelRange, jb.n, jb.seed, jb.topic)
			if err != nil {
				return err
			}
			results[i] = res
			return nil
		})
	}
	if err := g.Wait(); err != nil {
		return nil, ErrAIUnavailable
	}

	// One section per batch (job order preserved). Question ids continue per
	// skill across its batches (reading-1..reading-10); trim to the target.
	perSkill := make([]int, len(skills))
	var sections []storedSection
	for i, jb := range jobs {
		res := results[i]
		need := questionsPerSkill - perSkill[jb.skillIdx]
		if need <= 0 {
			continue
		}
		qs := res.Questions()
		if len(qs) > need {
			qs = qs[:need]
		}
		stored := make([]storedQuestion, 0, len(qs))
		for _, q := range qs {
			perSkill[jb.skillIdx]++
			stored = append(stored, storedQuestion{
				ID:          fmt.Sprintf("%s-%d", jb.skill.Code, perSkill[jb.skillIdx]),
				Prompt:      q.Prompt,
				Options:     q.Options,
				AnswerIndex: q.AnswerIndex,
			})
		}
		sec := storedSection{Skill: jb.skill.Code, SkillID: jb.skill.ID, Questions: stored}
		if jb.skill.Code == "listening" {
			sec.AudioURL = res.AudioURL()
			sec.AudioError = res.AudioError()
		} else {
			sec.Passage = res.Passage()
		}
		sections = append(sections, sec)
	}
	return s.persist(ctx, userID, bandLevelCode, levelRange, sections, false)
}

// oneBatch makes a single /generate call (one retry, then give up -> 502).
func (s *PlacementService) oneBatch(ctx context.Context, certCode, skillCode, levelRange string, n, seed int, topic string) (*aiservice.GenerateResult, error) {
	sd := seed
	params := aiservice.GenerateParams{
		Cert: certCode, Skill: skillCode, LevelRange: levelRange,
		Topic: topic, NumQuestions: n, Seed: &sd,
	}
	res, err := s.ai.Generate(ctx, params)
	if err != nil {
		if res, err = s.ai.Generate(ctx, params); err != nil {
			return nil, err
		}
	}
	return res, nil
}

// persist stores the test payload (with answers) and returns the answer-free view.
func (s *PlacementService) persist(ctx context.Context, userID, bandLevelCode, levelRange string, sections []storedSection, fallbackUsed bool) (*PlacementTest, error) {
	payload := placementPayload{BandLevelCode: bandLevelCode, LevelRange: levelRange, Sections: sections}
	blob, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	testID, err := s.placement.Create(ctx, userID, blob)
	if err != nil {
		return nil, err
	}
	return &PlacementTest{TestID: testID, Sections: clientSections(sections), FallbackUsed: fallbackUsed}, nil
}

// clientSections strips the answers, keeping the per-section source material.
func clientSections(sections []storedSection) []ClientSection {
	out := make([]ClientSection, len(sections))
	for i, sec := range sections {
		cq := make([]ClientQuestion, len(sec.Questions))
		for j, q := range sec.Questions {
			cq[j] = ClientQuestion{ID: q.ID, Prompt: q.Prompt, Options: q.Options}
		}
		out[i] = ClientSection{
			Skill:      sec.Skill,
			Passage:    sec.Passage,
			AudioURL:   sec.AudioURL,
			AudioError: sec.AudioError,
			Questions:  cq,
		}
	}
	return out
}

// ExistingTest returns the user's latest un-submitted test if it still matches
// the expected band AND the exact set of skills to test (so re-entering the step
// doesn't spam the LLM/TTS). Returns nil — meaning "generate a fresh one" — when
// there is none, the band changed, or the chosen skills changed (e.g. the user
// lowered a skill below the test threshold).
func (s *PlacementService) ExistingTest(ctx context.Context, userID, bandLevelCode string, wantSkills []string) (*PlacementTest, error) {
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
	if payload.BandLevelCode != bandLevelCode || len(payload.Sections) == 0 {
		return nil, nil // band changed or old/empty payload -> regenerate
	}
	if !sameSkillSet(payload.Sections, wantSkills) {
		return nil, nil // skill selection changed -> regenerate
	}
	return &PlacementTest{TestID: row.ID, Sections: clientSections(payload.Sections), FallbackUsed: false}, nil
}

// sameSkillSet reports whether the distinct skills across the stored sections
// equal the wanted skill set (order-independent).
func sameSkillSet(sections []storedSection, want []string) bool {
	have := map[string]bool{}
	for _, sec := range sections {
		have[sec.Skill] = true
	}
	if len(have) != len(uniqueStrings(want)) {
		return false
	}
	for _, w := range want {
		if !have[w] {
			return false
		}
	}
	return true
}

func uniqueStrings(xs []string) map[string]bool {
	m := make(map[string]bool, len(xs))
	for _, x := range xs {
		m[x] = true
	}
	return m
}

// gradeAnswers counts correct answers against the stored questions. total is the
// number of questions in the test (unanswered/extra answers count as wrong);
// duplicate answers for the same question are ignored after the first.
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

// ScoreTest grades a submission against the stored answers (across all sections)
// and persists the result band + score. Returns the placed band details.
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

	// Grade every question across both Reading and Listening sections.
	var all []storedQuestion
	for _, sec := range payload.Sections {
		all = append(all, sec.Questions...)
	}

	correct, total := gradeAnswers(all, answers)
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
