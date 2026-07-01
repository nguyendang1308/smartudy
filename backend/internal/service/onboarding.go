package service

import (
	"context"
	"errors"
	"fmt"

	"smartudy/backend/internal/store"
)

// OnboardingService orchestrates the onboarding flow across profiles, the
// placement test, and the initial journey scaffold. All steps are idempotent
// and the flow can be resumed via Status.
type OnboardingService struct {
	profiles  *store.ProfileStore
	ref       *store.ReferenceStore
	journey   *store.JourneyStore
	placement *PlacementService
}

func NewOnboardingService(p *store.ProfileStore, ref *store.ReferenceStore, j *store.JourneyStore, pl *PlacementService) *OnboardingService {
	return &OnboardingService{profiles: p, ref: ref, journey: j, placement: pl}
}

// ----- result types -----

type BandInfo struct {
	LevelCode string `json:"level_code"`
	Range     string `json:"range"` // "min-max"
	Label     string `json:"label"`
	CEFR      string `json:"cefr"`
}

type OnboardingStatus struct {
	Step          string                 `json:"step"`
	Onboarded     bool                   `json:"onboarded"`
	CertificateID *string                `json:"certificate_id"`
	CertMode      int                    `json:"cert_mode"`
	Self          []store.SelfAssessment `json:"self_assessments"`
	NeedTest      bool                   `json:"need_test"`
	ExpectedBand  *BandInfo              `json:"expected_band,omitempty"`
	CurrentBand   *string                `json:"current_band"`
	CompanionID   *string                `json:"companion_id"`
}

type OnboardingOptions struct {
	Certificates []store.Certificate `json:"certificates"`
	Skills       []store.Skill       `json:"skills"`
	Companions   []store.Companion   `json:"companions"`
}

type SelfAssessmentResult struct {
	NeedTest          bool     `json:"need_test"`
	ExpectedBand      BandInfo `json:"expected_band"`
	QuestionsPerSkill int      `json:"questions_per_skill"`
}

type CompanionInfo struct {
	ID   string `json:"id"`
	Slug string `json:"slug"`
	Name string `json:"name"`
}

type NodeInfo struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	NodeType string `json:"node_type"`
}

type CompleteResult struct {
	Band      BandInfo      `json:"band"`
	Companion CompanionInfo `json:"companion"`
	FirstNode NodeInfo      `json:"first_node"`
}

func (s *OnboardingService) bandInfo(ctx context.Context, levelCode string) (BandInfo, error) {
	b, err := s.ref.GetBandByLevelCode(ctx, levelCode)
	if err != nil {
		return BandInfo{}, err
	}
	info := BandInfo{LevelCode: b.LevelCode, Range: fmt.Sprintf("%d-%d", b.MinScore, b.MaxScore)}
	if b.Label != nil {
		info.Label = *b.Label
	}
	if b.CEFR != nil {
		info.CEFR = *b.CEFR
	}
	return info, nil
}

// Options returns the choices for the onboarding screens.
func (s *OnboardingService) Options(ctx context.Context) (*OnboardingOptions, error) {
	certs, err := s.ref.ListCertificates(ctx)
	if err != nil {
		return nil, err
	}
	skills, err := s.ref.ListSkills(ctx, true)
	if err != nil {
		return nil, err
	}
	companions, err := s.ref.ListCompanions(ctx)
	if err != nil {
		return nil, err
	}
	return &OnboardingOptions{Certificates: certs, Skills: skills, Companions: companions}, nil
}

// Status reports the resume point and chosen data.
func (s *OnboardingService) Status(ctx context.Context, userID string) (*OnboardingStatus, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return &OnboardingStatus{Step: "target", Self: []store.SelfAssessment{}}, nil
	}
	if err != nil {
		return nil, err
	}

	st := &OnboardingStatus{
		Onboarded:     prof.Onboarded,
		CertificateID: prof.TargetCertificateID,
		CertMode:      prof.CertMode,
		CurrentBand:   prof.CurrentBand,
		CompanionID:   prof.CompanionID,
		Self:          []store.SelfAssessment{},
	}

	self, err := s.profiles.ListSelfAssessments(ctx, userID)
	if err != nil {
		return nil, err
	}
	st.Self = self

	maxScore, hasSelf, err := s.profiles.MaxSelfScore(ctx, userID)
	if err != nil {
		return nil, err
	}
	if hasSelf {
		plan := ExpectedBand(maxScore)
		st.NeedTest = plan.NeedTest
		eb, err := s.bandInfo(ctx, plan.LevelCode)
		if err != nil {
			return nil, err
		}
		st.ExpectedBand = &eb
	}

	switch {
	case prof.TargetCertificateID == nil:
		st.Step = "target"
	case !hasSelf:
		st.Step = "self_assessment"
	case prof.CurrentBand == nil:
		st.Step = "placement_test" // need_test flag tells the client test vs skip
	case prof.CompanionID == nil:
		st.Step = "companion"
	case !prof.Onboarded:
		st.Step = "complete"
	default:
		st.Step = "done"
	}
	return st, nil
}

// SetTarget upserts the target certificate + cert mode.
func (s *OnboardingService) SetTarget(ctx context.Context, userID, certificateID string, certMode int) error {
	if certMode != 2 && certMode != 4 {
		return ErrInvalidCertMode
	}
	cert, err := s.ref.GetCertificate(ctx, certificateID)
	if errors.Is(err, store.ErrNotFound) {
		return ErrCertNotFound
	}
	if err != nil {
		return err
	}
	return s.profiles.UpsertTarget(ctx, userID, cert.ID, cert.LanguageID, certMode)
}

// SubmitSelfAssessment validates + stores ratings and returns the placement plan.
func (s *OnboardingService) SubmitSelfAssessment(ctx context.Context, userID string, items []store.SelfAssessment) (*SelfAssessmentResult, error) {
	if len(items) == 0 {
		return nil, ErrInvalidInput
	}
	for _, it := range items {
		if it.Score < 0 || it.Score > 5 {
			return nil, ErrInvalidInput
		}
		sk, err := s.ref.GetSkill(ctx, it.SkillID)
		if errors.Is(err, store.ErrNotFound) {
			return nil, ErrSkillNotFound
		}
		if err != nil {
			return nil, err
		}
		if !sk.Active {
			return nil, ErrSkillNotFound
		}
	}
	if err := s.profiles.ReplaceSelfAssessments(ctx, userID, items); err != nil {
		return nil, err
	}

	maxScore := 0
	for _, it := range items {
		if it.Score > maxScore {
			maxScore = it.Score
		}
	}
	plan := ExpectedBand(maxScore)
	eb, err := s.bandInfo(ctx, plan.LevelCode)
	if err != nil {
		return nil, err
	}
	return &SelfAssessmentResult{NeedTest: plan.NeedTest, ExpectedBand: eb, QuestionsPerSkill: plan.QuestionsPerSkill}, nil
}

// chosenSkills returns the active skills the user self-rated at or above the
// test threshold (MinSelfScoreForTest). Skills rated below it are skipped, so a
// learner who rates Reading 0 and Listening 3 only gets a Listening mini-test.
func (s *OnboardingService) chosenSkills(ctx context.Context, userID string) ([]store.Skill, error) {
	self, err := s.profiles.ListSelfAssessments(ctx, userID)
	if err != nil {
		return nil, err
	}
	var skills []store.Skill
	for _, a := range self {
		if a.Score < MinSelfScoreForTest {
			continue // self-rated too low → no mini-test for this skill
		}
		sk, err := s.ref.GetSkill(ctx, a.SkillID)
		if err != nil {
			continue
		}
		if sk.Active {
			skills = append(skills, *sk)
		}
	}
	return skills, nil
}

// GeneratePlacement builds the placement test for the user's chosen skills.
func (s *OnboardingService) GeneratePlacement(ctx context.Context, userID string) (*PlacementTest, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) || (prof != nil && prof.TargetCertificateID == nil) {
		return nil, ErrNoTarget
	}
	if err != nil {
		return nil, err
	}

	maxScore, hasSelf, err := s.profiles.MaxSelfScore(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !hasSelf {
		return nil, ErrNoAssessment
	}
	plan := ExpectedBand(maxScore)
	if !plan.NeedTest {
		return nil, ErrTestNotAllowed
	}

	cert, err := s.ref.GetCertificate(ctx, *prof.TargetCertificateID)
	if err != nil {
		return nil, err
	}
	band, err := s.ref.GetBandByLevelCode(ctx, plan.LevelCode)
	if err != nil {
		return nil, err
	}
	levelRange := fmt.Sprintf("%d-%d", band.MinScore, band.MaxScore)

	// Only skills self-rated at/above the test threshold are tested.
	skills, err := s.chosenSkills(ctx, userID)
	if err != nil {
		return nil, err
	}
	if len(skills) == 0 {
		return nil, ErrNoAssessment
	}
	skillCodes := make([]string, len(skills))
	for i, sk := range skills {
		skillCodes[i] = sk.Code
	}

	// Reuse an un-submitted test only if both the band AND the skill set still
	// match (avoids spamming the LLM/TTS on re-entry, but regenerates when the
	// learner changed their self-assessment).
	if existing, err := s.placement.ExistingTest(ctx, userID, plan.LevelCode, skillCodes); err != nil {
		return nil, err
	} else if existing != nil {
		return existing, nil
	}

	return s.placement.GenerateTest(ctx, userID, cert.Code, levelRange, plan.LevelCode, skills, plan.QuestionsPerSkill)
}

// SubmitPlacement grades the test and persists the placed band on the profile.
func (s *OnboardingService) SubmitPlacement(ctx context.Context, userID, testID string, answers []SubmittedAnswer) (*PlacementResult, error) {
	res, err := s.placement.ScoreTest(ctx, userID, testID, answers)
	if err != nil {
		return nil, err
	}
	if err := s.profiles.SetCurrentBand(ctx, userID, res.BandRange); err != nil {
		return nil, err
	}
	return res, nil
}

// SkipTest is valid only when the self-assessment is below the test threshold
// (max score < 2). Sets the band to Starter.
func (s *OnboardingService) SkipTest(ctx context.Context, userID string) (*BandInfo, error) {
	maxScore, hasSelf, err := s.profiles.MaxSelfScore(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !hasSelf {
		return nil, ErrNoAssessment
	}
	if ExpectedBand(maxScore).NeedTest {
		return nil, ErrSkipNotAllowed
	}
	info, err := s.bandInfo(ctx, "starter")
	if err != nil {
		return nil, err
	}
	if err := s.profiles.SetCurrentBand(ctx, userID, info.Range); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, ErrNoTarget
		}
		return nil, err
	}
	return &info, nil
}

// SetCompanion sets the chosen AI companion.
func (s *OnboardingService) SetCompanion(ctx context.Context, userID, companionID string) error {
	if _, err := s.ref.GetCompanion(ctx, companionID); errors.Is(err, store.ErrNotFound) {
		return ErrCompanionNotFound
	} else if err != nil {
		return err
	}
	if err := s.profiles.SetCompanion(ctx, userID, companionID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return ErrNoTarget
		}
		return err
	}
	return nil
}

// Complete finalizes onboarding: marks onboarded, inits stats, and scaffolds
// the initial journey with the first node active.
func (s *OnboardingService) Complete(ctx context.Context, userID string) (*CompleteResult, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoTarget
	}
	if err != nil {
		return nil, err
	}
	if prof.TargetCertificateID == nil {
		return nil, ErrNoTarget
	}
	if prof.CurrentBand == nil || prof.CompanionID == nil {
		return nil, ErrIncompleteOnboarding
	}

	if err := s.profiles.SetOnboarded(ctx, userID); err != nil {
		return nil, err
	}
	if err := s.profiles.InitStats(ctx, userID); err != nil {
		return nil, err
	}

	firstNode, err := s.BuildJourneyForBand(ctx, userID, *prof.TargetCertificateID, *prof.CurrentBand)
	if err != nil {
		return nil, err
	}

	band, err := s.bandInfoByRange(ctx, *prof.CurrentBand)
	if err != nil {
		// current_band stores a range; if the lookup fails, fall back to range only.
		band = BandInfo{Range: *prof.CurrentBand}
	}

	comp, err := s.ref.GetCompanion(ctx, *prof.CompanionID)
	if err != nil {
		return nil, err
	}

	return &CompleteResult{
		Band:      band,
		Companion: CompanionInfo{ID: comp.ID, Slug: comp.Slug, Name: comp.Name},
		FirstNode: firstNode,
	}, nil
}
