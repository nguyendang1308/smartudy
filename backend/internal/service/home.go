package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"golang.org/x/sync/errgroup"

	"smartudy/backend/internal/store"
)

// ----- home payload (client shapes) -----

type CompanionView struct {
	Name      string  `json:"name"`
	AvatarURL *string `json:"avatar_url"`
	Greeting  string  `json:"greeting"`
}

type HomeProfileView struct {
	CurrentBand string `json:"current_band"`
	LevelLabel  string `json:"level_label"`
}

type StatsView struct {
	XP          int `json:"xp"`
	Level       int `json:"level"`
	XPIntoLevel int `json:"xp_into_level"`
	XPToNext    int `json:"xp_to_next"`
	Streak      int `json:"streak"`
}

type DailyGoalView struct {
	TargetMin   int `json:"target_min"`
	ProgressMin int `json:"progress_min"`
}

type HomePayload struct {
	Companion   CompanionView   `json:"companion"`
	Profile     HomeProfileView `json:"profile"`
	Stats       StatsView       `json:"stats"`
	DailyGoal   DailyGoalView   `json:"daily_goal"`
	QuestsToday []QuestView     `json:"quests_today"`
	NextLesson  *NextLesson     `json:"next_lesson"`
}

// HomeService aggregates the Home screen payload from several stores. The
// independent reads run concurrently to keep latency low and avoid N+1.
type HomeService struct {
	profiles *store.ProfileStore
	ref      *store.ReferenceStore
	stats    *store.StatsStore
	quests   *QuestsService
	journey  *JourneyService
	now      func() time.Time
}

func NewHomeService(p *store.ProfileStore, ref *store.ReferenceStore, st *store.StatsStore, q *QuestsService, j *JourneyService, now func() time.Time) *HomeService {
	if now == nil {
		now = time.Now
	}
	return &HomeService{profiles: p, ref: ref, stats: st, quests: q, journey: j, now: now}
}

func greeting(streak int) string {
	switch {
	case streak <= 0:
		return "Sẵn sàng học chưa? 🌙"
	case streak == 1:
		return "Bắt đầu chuỗi học hôm nay nào! 🔥"
	default:
		return fmt.Sprintf("Chuỗi %d ngày rồi, giữ vững nhé! 🔥", streak)
	}
}

func parseRange(rangeStr string) (min, max int, ok bool) {
	if _, err := fmt.Sscanf(rangeStr, "%d-%d", &min, &max); err != nil {
		return 0, 0, false
	}
	return min, max, true
}

// Home builds the Home payload. Reads after the profile run concurrently.
func (s *HomeService) Home(ctx context.Context, userID string) (*HomePayload, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoTarget
	}
	if err != nil {
		return nil, err
	}

	var (
		st        *store.Stats
		quests    []QuestView
		studyMin  int
		next      *NextLesson
		companion CompanionView
		levelLbl  string
	)

	// Concurrent, independent reads.
	g, gctx := errgroup.WithContext(ctx)

	g.Go(func() error {
		v, err := s.stats.Get(gctx, userID)
		if errors.Is(err, store.ErrNotFound) {
			st = &store.Stats{Level: 1} // not initialized yet -> defaults
			return nil
		}
		st = v
		return err
	})

	g.Go(func() error {
		v, err := s.quests.Today(gctx, userID)
		quests = v
		return err
	})

	g.Go(func() error {
		y, m, d := s.now().UTC().Date()
		start := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
		v, err := s.stats.StudyMinutesBetween(gctx, userID, start, start.Add(24*time.Hour))
		studyMin = v
		return err
	})

	g.Go(func() error {
		v, err := s.journey.Current(gctx, userID)
		next = v
		return err
	})

	g.Go(func() error {
		companion = s.companionView(gctx, prof.CompanionID)
		return nil
	})

	g.Go(func() error {
		if prof.CurrentBand == nil {
			return nil
		}
		if min, max, ok := parseRange(*prof.CurrentBand); ok {
			if b, err := s.ref.GetBandByMinMax(gctx, min, max); err == nil && b.Label != nil {
				levelLbl = *b.Label
			}
		}
		return nil
	})

	if err := g.Wait(); err != nil {
		return nil, err
	}

	lvl := LevelFromXP(st.XP)
	// Streak comes straight from stored stats (read-only on Home).
	companion.Greeting = greeting(st.Streak)

	currentBand := ""
	if prof.CurrentBand != nil {
		currentBand = *prof.CurrentBand
	}

	return &HomePayload{
		Companion: companion,
		Profile:   HomeProfileView{CurrentBand: currentBand, LevelLabel: levelLbl},
		Stats: StatsView{
			XP:          st.XP,
			Level:       lvl.Level,
			XPIntoLevel: lvl.IntoLevel,
			XPToNext:    lvl.ToNext,
			Streak:      st.Streak,
		},
		DailyGoal:   DailyGoalView{TargetMin: prof.DailyGoalMin, ProgressMin: studyMin},
		QuestsToday: quests,
		NextLesson:  next,
	}, nil
}

// companionView loads the chosen companion, defaulting to Luna when unset.
func (s *HomeService) companionView(ctx context.Context, companionID *string) CompanionView {
	if companionID == nil {
		return CompanionView{Name: "Luna"}
	}
	c, err := s.ref.GetCompanion(ctx, *companionID)
	if err != nil {
		return CompanionView{Name: "Luna"}
	}
	return CompanionView{Name: c.Name, AvatarURL: c.AvatarURL}
}

// QuestsToday exposes the daily quests for the standalone endpoint.
func (s *HomeService) QuestsToday(ctx context.Context, userID string) ([]QuestView, error) {
	return s.quests.Today(ctx, userID)
}
