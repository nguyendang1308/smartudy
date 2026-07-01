package service

import (
	"context"
	"encoding/json"

	"smartudy/backend/internal/store"
)

// badgeCriteria is the parsed form of badges.criteria (jsonb). The seed uses
// {"type","value"}; the spec also mentions {"type","target"} and a "skill"
// qualifier — we accept both key spellings and map synonyms to one type set.
type badgeCriteria struct {
	Type   string `json:"type"`
	Value  *int   `json:"value"`
	Target *int   `json:"target"`
	Skill  string `json:"skill"`
}

// target resolves the threshold from either "value" or "target".
func (c badgeCriteria) target() int {
	if c.Value != nil {
		return *c.Value
	}
	if c.Target != nil {
		return *c.Target
	}
	return 0
}

// evalBadge is the pure criteria check: given a metrics snapshot, return the
// user's current progress toward the badge and its target. earned = current >=
// target (target > 0). Unknown criteria types yield (0, 0) -> never earned.
func evalBadge(raw []byte, m store.BadgeMetrics) (current, target int) {
	var c badgeCriteria
	if err := json.Unmarshal(raw, &c); err != nil {
		return 0, 0
	}
	target = c.target()
	switch c.Type {
	case "lessons_completed", "lessons":
		current = m.LessonsDone
	case "skill_lessons":
		current = m.SkillLessons[c.Skill]
	case "streak", "streak_days":
		// Longest streak ever reached — a streak badge, once earned, stays earned
		// even if the current streak later lapses.
		current = m.LongestStreak
	case "total_xp", "xp_total":
		current = m.XP
	case "perfect_lessons":
		current = m.PerfectLessons
	default:
		return 0, 0
	}
	return current, target
}

// EarnedBadge is a badge the evaluator just granted (for the submit result).
type EarnedBadge struct {
	Code  string `json:"code"`
	Title string `json:"title"`
	Icon  string `json:"icon"`
}

// BadgeService evaluates badge criteria and grants newly-earned badges. It is
// idempotent (grants use ON CONFLICT DO NOTHING) and runs against either the
// pool (lazy backfill on GET /progress) or a submit tx (unlock immediately).
type BadgeService struct {
	analytics *store.AnalyticsStore
}

func NewBadgeService(a *store.AnalyticsStore) *BadgeService { return &BadgeService{analytics: a} }

// Evaluate checks every badge for the user and grants any newly met, un-earned
// ones. Returns the list of badges granted in THIS call.
func (s *BadgeService) Evaluate(ctx context.Context, q store.Querier, userID string) ([]EarnedBadge, error) {
	badges, err := s.analytics.AllBadges(ctx, q)
	if err != nil {
		return nil, err
	}
	if len(badges) == 0 {
		return nil, nil
	}
	earned, err := s.analytics.EarnedBadges(ctx, q, userID)
	if err != nil {
		return nil, err
	}
	metrics, err := s.analytics.BadgeMetrics(ctx, q, userID)
	if err != nil {
		return nil, err
	}

	var granted []EarnedBadge
	for _, b := range badges {
		if _, has := earned[b.ID]; has {
			continue
		}
		current, target := evalBadge(b.Criteria, metrics)
		if target <= 0 || current < target {
			continue
		}
		inserted, err := s.analytics.GrantBadge(ctx, q, userID, b.ID)
		if err != nil {
			return nil, err
		}
		if inserted {
			granted = append(granted, EarnedBadge{Code: b.Code, Title: b.Title, Icon: b.Icon})
		}
	}
	return granted, nil
}
