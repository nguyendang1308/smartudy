package service

import (
	"context"
	"errors"
	"math"
	"sort"
	"time"

	"smartudy/backend/internal/store"
)

// ----- progress payload (client shapes) -----

type ProgressOverview struct {
	Band            string  `json:"band"`
	Level           int     `json:"level"`
	XP              int     `json:"xp"`
	XPIntoLevel     int     `json:"xp_into_level"`
	XPToNext        int     `json:"xp_to_next"`
	LevelLabel      string  `json:"level_label"`
	Streak          int     `json:"streak"`
	LongestStreak   int     `json:"longest_streak"`
	LessonsDone     int     `json:"lessons_done"`
	TotalTimeMin    int     `json:"total_time_min"`
	OverallAccuracy float64 `json:"overall_accuracy"`
}

// AccuracyPoint is one day's accuracy per skill. reading/listening are null when
// that skill wasn't practised that day (FE skips null points on the chart).
type AccuracyPoint struct {
	Date      string   `json:"date"` // YYYY-MM-DD (UTC)
	Reading   *float64 `json:"reading"`
	Listening *float64 `json:"listening"`
}

type SkillStat struct {
	Skill       string  `json:"skill"`
	Attempts    int     `json:"attempts"`
	AvgAccuracy float64 `json:"avg_accuracy"`
}

type SessionView struct {
	AttemptID   string  `json:"attempt_id"`
	Date        string  `json:"date"` // RFC3339
	NodeTitle   string  `json:"node_title"`
	Skill       string  `json:"skill"`
	Score       float64 `json:"score"`
	Stars       int     `json:"stars"`
	Correct     int     `json:"correct"`
	Total       int     `json:"total"`
	DurationSec int     `json:"duration_sec"`
}

type BadgeProgress struct {
	Current int `json:"current"`
	Target  int `json:"target"`
}

type BadgeView struct {
	Code        string         `json:"code"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Icon        string         `json:"icon"`
	Earned      bool           `json:"earned"`
	EarnedAt    *string        `json:"earned_at"`
	Progress    *BadgeProgress `json:"progress"`
}

type ProgressPayload struct {
	Overview ProgressOverview `json:"overview"`
	Accuracy []AccuracyPoint  `json:"accuracy"`
	Skills   []SkillStat      `json:"skills"`
	Sessions []SessionView    `json:"sessions"`
	Badges   []BadgeView      `json:"badges"`
}

// The active skills the Progress screen always reports (0 if unpractised).
var progressSkills = []string{"reading", "listening", "grammar"}

// ProgressService assembles the Progress screen payload from analytics + badges.
type ProgressService struct {
	analytics *store.AnalyticsStore
	profiles  *store.ProfileStore
	ref       *store.ReferenceStore
	badges    *BadgeService
	now       func() time.Time
}

func NewProgressService(a *store.AnalyticsStore, p *store.ProfileStore, ref *store.ReferenceStore, b *BadgeService, now func() time.Time) *ProgressService {
	if now == nil {
		now = time.Now
	}
	return &ProgressService{analytics: a, profiles: p, ref: ref, badges: b, now: now}
}

// Progress builds the full Progress payload. rangeDays bounds the accuracy series.
func (s *ProgressService) Progress(ctx context.Context, userID string, rangeDays int) (*ProgressPayload, error) {
	if rangeDays < 1 {
		rangeDays = 14
	}
	if rangeDays > 90 {
		rangeDays = 90
	}

	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoTarget
	}
	if err != nil {
		return nil, err
	}

	// Lazy badge backfill: grant anything the user already qualifies for but that
	// wasn't awarded yet (e.g. criteria added after the fact). Best-effort — a
	// grant failure shouldn't block the read.
	pool := s.analytics.Pool()
	_, _ = s.badges.Evaluate(ctx, pool, userID)

	// Overview totals.
	lessonsDone, timeMin, correctSum, totalSum, err := s.analytics.Overview(ctx, userID)
	if err != nil {
		return nil, err
	}

	// Stats (xp/streak) — may be absent for a brand-new user.
	xp, streak, longest := 0, 0, 0
	if st, err := s.analytics.Pool().Query(ctx, `SELECT xp, streak, longest_streak FROM user_stats WHERE user_id=$1`, userID); err == nil {
		defer st.Close()
		if st.Next() {
			_ = st.Scan(&xp, &streak, &longest)
		}
	}
	lvl := LevelFromXP(xp)

	overview := ProgressOverview{
		Band:            deref(prof.CurrentBand),
		Level:           lvl.Level,
		XP:              xp,
		XPIntoLevel:     lvl.IntoLevel,
		XPToNext:        lvl.ToNext,
		LevelLabel:      s.bandLabel(ctx, prof.CurrentBand),
		Streak:          streak,
		LongestStreak:   longest,
		LessonsDone:     lessonsDone,
		TotalTimeMin:    timeMin,
		OverallAccuracy: roundPct(correctSum, totalSum),
	}

	// Accuracy series over the requested range.
	start := s.rangeStart(rangeDays)
	accRows, err := s.analytics.AccuracySeries(ctx, userID, start)
	if err != nil {
		return nil, err
	}
	accuracy := buildAccuracySeries(accRows, start, rangeDays)

	// Skill comparison (lifetime).
	skillRows, err := s.analytics.SkillTotals(ctx, userID)
	if err != nil {
		return nil, err
	}
	skills := buildSkillStats(skillRows)

	// Recent sessions.
	sessRows, err := s.analytics.RecentSessions(ctx, userID, 20)
	if err != nil {
		return nil, err
	}
	sessions := make([]SessionView, 0, len(sessRows))
	for _, r := range sessRows {
		sessions = append(sessions, SessionView{
			AttemptID:   r.AttemptID,
			Date:        r.Date.UTC().Format(time.RFC3339),
			NodeTitle:   r.NodeTitle,
			Skill:       r.Skill,
			Score:       roundScore(r.Score),
			Stars:       StarsFor(r.Score),
			Correct:     r.Correct,
			Total:       r.Total,
			DurationSec: r.DurationSec,
		})
	}

	// Badges (all, earned + progress toward un-earned).
	badgeViews, err := s.buildBadges(ctx, userID)
	if err != nil {
		return nil, err
	}

	return &ProgressPayload{
		Overview: overview,
		Accuracy: accuracy,
		Skills:   skills,
		Sessions: sessions,
		Badges:   badgeViews,
	}, nil
}

// rangeStart returns UTC midnight `days-1` days before today (inclusive window).
func (s *ProgressService) rangeStart(days int) time.Time {
	y, m, d := s.now().UTC().Date()
	today := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
	return today.AddDate(0, 0, -(days - 1))
}

// bandLabel resolves the human label for a "min-max" band, "" if unknown.
func (s *ProgressService) bandLabel(ctx context.Context, band *string) string {
	if band == nil {
		return ""
	}
	if min, max, ok := parseRange(*band); ok {
		if b, err := s.ref.GetBandByMinMax(ctx, min, max); err == nil && b.Label != nil {
			return *b.Label
		}
	}
	return ""
}

// buildBadges lists every badge with earned state + progress for un-earned ones.
func (s *ProgressService) buildBadges(ctx context.Context, userID string) ([]BadgeView, error) {
	pool := s.analytics.Pool()
	catalog, err := s.analytics.AllBadges(ctx, pool)
	if err != nil {
		return nil, err
	}
	earned, err := s.analytics.EarnedBadges(ctx, pool, userID)
	if err != nil {
		return nil, err
	}
	metrics, err := s.analytics.BadgeMetrics(ctx, pool, userID)
	if err != nil {
		return nil, err
	}
	out := make([]BadgeView, 0, len(catalog))
	for _, b := range catalog {
		v := BadgeView{Code: b.Code, Title: b.Title, Description: b.Description, Icon: b.Icon}
		if at, ok := earned[b.ID]; ok {
			v.Earned = true
			iso := at.UTC().Format(time.RFC3339)
			v.EarnedAt = &iso
		} else {
			current, target := evalBadge(b.Criteria, metrics)
			if target > 0 {
				if current > target {
					current = target
				}
				v.Progress = &BadgeProgress{Current: current, Target: target}
			}
		}
		out = append(out, v)
	}
	return out, nil
}

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested)
// ---------------------------------------------------------------------------

// roundPct = correct/total*100 rounded to 1 decimal (0 when no graded answers).
func roundPct(correct, total int) float64 {
	if total <= 0 {
		return 0
	}
	return math.Round(float64(correct)/float64(total)*1000) / 10
}

// roundScore rounds a stored score to 1 decimal for display.
func roundScore(score float64) float64 { return math.Round(score*10) / 10 }

// buildAccuracySeries turns per-(day,skill) sums into one point per day across
// the [start, start+days) window, with null for skills not practised that day.
func buildAccuracySeries(rows []store.DailySkillAcc, start time.Time, days int) []AccuracyPoint {
	type acc struct{ correct, total int }
	byDaySkill := make(map[string]map[string]acc)
	for _, r := range rows {
		key := r.Date.UTC().Format("2006-01-02")
		if byDaySkill[key] == nil {
			byDaySkill[key] = map[string]acc{}
		}
		a := byDaySkill[key][r.Skill]
		a.correct += r.Correct
		a.total += r.Total
		byDaySkill[key][r.Skill] = a
	}
	out := make([]AccuracyPoint, 0, days)
	for i := 0; i < days; i++ {
		day := start.AddDate(0, 0, i)
		key := day.Format("2006-01-02")
		p := AccuracyPoint{Date: key}
		if m, ok := byDaySkill[key]; ok {
			if a, ok := m["reading"]; ok && a.total > 0 {
				v := roundPct(a.correct, a.total)
				p.Reading = &v
			}
			if a, ok := m["listening"]; ok && a.total > 0 {
				v := roundPct(a.correct, a.total)
				p.Listening = &v
			}
		}
		out = append(out, p)
	}
	return out
}

// buildSkillStats returns reading+listening always (0 if unpractised), in that order.
func buildSkillStats(rows []store.SkillAgg) []SkillStat {
	byCode := make(map[string]store.SkillAgg, len(rows))
	for _, r := range rows {
		byCode[r.Skill] = r
	}
	out := make([]SkillStat, 0, len(progressSkills))
	for _, code := range progressSkills {
		if r, ok := byCode[code]; ok {
			out = append(out, SkillStat{Skill: code, Attempts: r.Attempts, AvgAccuracy: roundPct(r.Correct, r.Total)})
		} else {
			out = append(out, SkillStat{Skill: code, Attempts: 0, AvgAccuracy: 0})
		}
	}
	// Keep any extra skills (speaking/writing) after the primaries, stable —
	// excluding the ones already emitted from progressSkills (avoids duplicates).
	primary := make(map[string]bool, len(progressSkills))
	for _, code := range progressSkills {
		primary[code] = true
	}
	extra := make([]SkillStat, 0)
	for _, r := range rows {
		if !primary[r.Skill] {
			extra = append(extra, SkillStat{Skill: r.Skill, Attempts: r.Attempts, AvgAccuracy: roundPct(r.Correct, r.Total)})
		}
	}
	sort.Slice(extra, func(i, j int) bool { return extra[i].Skill < extra[j].Skill })
	return append(out, extra...)
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
