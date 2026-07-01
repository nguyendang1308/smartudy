package service

import (
	"testing"

	"smartudy/backend/internal/store"
)

func TestEvalBadge(t *testing.T) {
	m := store.BadgeMetrics{
		XP:             1200,
		LongestStreak:  9,
		CurrentStreak:  2,
		LessonsDone:    5,
		PerfectLessons: 3,
		SkillLessons:   map[string]int{"reading": 4, "listening": 1},
	}

	cases := []struct {
		name        string
		criteria    string
		wantCurrent int
		wantTarget  int
		wantEarned  bool
	}{
		// Seed formats ({"type","value"}).
		{"lessons_completed met", `{"type":"lessons_completed","value":1}`, 5, 1, true},
		{"lessons_completed not met", `{"type":"lessons_completed","value":10}`, 5, 10, false},
		{"streak met (uses longest)", `{"type":"streak","value":7}`, 9, 7, true},
		{"streak not met", `{"type":"streak","value":30}`, 9, 30, false},
		{"total_xp met", `{"type":"total_xp","value":1000}`, 1200, 1000, true},
		{"total_xp not met", `{"type":"total_xp","value":5000}`, 1200, 5000, false},
		// Spec-mentioned synonyms + "target" key.
		{"lessons synonym + target key", `{"type":"lessons","target":5}`, 5, 5, true},
		{"streak_days synonym", `{"type":"streak_days","target":9}`, 9, 9, true},
		{"xp_total synonym", `{"type":"xp_total","target":1300}`, 1200, 1300, false},
		{"skill_lessons reading met", `{"type":"skill_lessons","skill":"reading","target":4}`, 4, 4, true},
		{"skill_lessons listening not met", `{"type":"skill_lessons","skill":"listening","target":5}`, 1, 5, false},
		{"perfect_lessons met", `{"type":"perfect_lessons","value":3}`, 3, 3, true},
		// Robustness.
		{"unknown type never earns", `{"type":"phase_of_moon","value":1}`, 0, 0, false},
		{"malformed json never earns", `not json`, 0, 0, false},
		{"zero target never earns", `{"type":"total_xp","value":0}`, 1200, 0, false},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			current, target := evalBadge([]byte(c.criteria), m)
			if current != c.wantCurrent || target != c.wantTarget {
				t.Errorf("evalBadge = (%d,%d), want (%d,%d)", current, target, c.wantCurrent, c.wantTarget)
			}
			earned := target > 0 && current >= target
			if earned != c.wantEarned {
				t.Errorf("earned = %v, want %v", earned, c.wantEarned)
			}
		})
	}
}
