package service

import (
	"testing"
	"time"
)

func TestLevelFromXP(t *testing.T) {
	// Per-level requirements: L1->2 = 100, L2->3 = 150, L3->4 = 200, ...
	cases := []struct {
		xp        int
		level     int
		intoLevel int
		toNext    int
	}{
		{0, 1, 0, 100},
		{50, 1, 50, 50},
		{99, 1, 99, 1},
		{100, 2, 0, 150}, // exactly reaches level 2
		{249, 2, 149, 1}, // 100 + 149
		{250, 3, 0, 200}, // 100 + 150
		{449, 3, 199, 1}, // 100 + 150 + 199
		{450, 4, 0, 250}, // 100 + 150 + 200
		{-5, 1, 0, 100},  // negative clamps to 0
	}
	for _, c := range cases {
		got := LevelFromXP(c.xp)
		if got.Level != c.level || got.IntoLevel != c.intoLevel || got.ToNext != c.toNext {
			t.Errorf("LevelFromXP(%d) = %+v, want {L%d into%d next%d}", c.xp, got, c.level, c.intoLevel, c.toNext)
		}
	}
}

func TestLevelFromXPInvariant(t *testing.T) {
	// IntoLevel + ToNext must equal that level's requirement, for many XP values.
	for xp := 0; xp < 5000; xp += 7 {
		info := LevelFromXP(xp)
		req := xpForLevel(info.Level)
		if info.IntoLevel+info.ToNext != req {
			t.Fatalf("xp=%d level=%d into+next=%d, want %d", xp, info.Level, info.IntoLevel+info.ToNext, req)
		}
		if info.IntoLevel < 0 || info.ToNext <= 0 {
			t.Fatalf("xp=%d gave non-positive bounds %+v", xp, info)
		}
	}
}

func TestComputeStreak(t *testing.T) {
	today := time.Date(2026, 6, 25, 9, 0, 0, 0, time.UTC)
	day := func(y int, m time.Month, d int) *time.Time {
		t := time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
		return &t
	}

	cases := []struct {
		name    string
		current int
		last    *time.Time
		want    int
	}{
		{"no prior activity", 0, nil, 1},
		{"same day keeps", 5, day(2026, 6, 25), 5},
		{"same day but zero -> 1", 0, day(2026, 6, 25), 1},
		{"yesterday increments", 5, day(2026, 6, 24), 6},
		{"two-day gap resets", 5, day(2026, 6, 23), 1},
		{"week gap resets", 9, day(2026, 6, 18), 1},
		{"future last resets", 5, day(2026, 6, 26), 1},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := ComputeStreak(c.current, c.last, today); got != c.want {
				t.Errorf("ComputeStreak(%d, %v) = %d, want %d", c.current, c.last, got, c.want)
			}
		})
	}
}
