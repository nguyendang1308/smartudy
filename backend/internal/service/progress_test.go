package service

import (
	"testing"
	"time"

	"smartudy/backend/internal/store"
)

func TestRoundPct(t *testing.T) {
	cases := []struct {
		correct, total int
		want           float64
	}{
		{0, 0, 0},     // no graded answers -> 0
		{3, 4, 75},    // 75%
		{1, 3, 33.3},  // rounds to 1 decimal
		{2, 3, 66.7},  // rounds to 1 decimal
		{10, 10, 100}, // perfect
	}
	for _, c := range cases {
		if got := roundPct(c.correct, c.total); got != c.want {
			t.Errorf("roundPct(%d,%d) = %v, want %v", c.correct, c.total, got, c.want)
		}
	}
}

func TestBuildAccuracySeries(t *testing.T) {
	d := func(y int, m time.Month, day int) time.Time {
		return time.Date(y, m, day, 0, 0, 0, 0, time.UTC)
	}
	start := d(2026, 6, 1)
	rows := []store.DailySkillAcc{
		{Date: d(2026, 6, 1), Skill: "reading", Correct: 3, Total: 4},   // day 0 reading 75
		{Date: d(2026, 6, 3), Skill: "listening", Correct: 1, Total: 2}, // day 2 listening 50
		{Date: d(2026, 6, 3), Skill: "reading", Correct: 2, Total: 2},   // day 2 reading 100
	}
	out := buildAccuracySeries(rows, start, 4)

	if len(out) != 4 {
		t.Fatalf("want 4 points, got %d", len(out))
	}
	// Day 0: reading 75, listening nil.
	if out[0].Date != "2026-06-01" {
		t.Errorf("day0 date = %s", out[0].Date)
	}
	if out[0].Reading == nil || *out[0].Reading != 75 {
		t.Errorf("day0 reading = %v, want 75", out[0].Reading)
	}
	if out[0].Listening != nil {
		t.Errorf("day0 listening = %v, want nil", *out[0].Listening)
	}
	// Day 1: nothing practised -> both nil.
	if out[1].Reading != nil || out[1].Listening != nil {
		t.Errorf("day1 should be empty, got r=%v l=%v", out[1].Reading, out[1].Listening)
	}
	// Day 2: reading 100, listening 50.
	if out[2].Reading == nil || *out[2].Reading != 100 {
		t.Errorf("day2 reading = %v, want 100", out[2].Reading)
	}
	if out[2].Listening == nil || *out[2].Listening != 50 {
		t.Errorf("day2 listening = %v, want 50", out[2].Listening)
	}
	// Day 3: outside data -> empty.
	if out[3].Reading != nil || out[3].Listening != nil {
		t.Errorf("day3 should be empty")
	}
}

func TestBuildAccuracySeriesMergesSameDay(t *testing.T) {
	// Two reading buckets on the same day must aggregate before computing %.
	d := time.Date(2026, 6, 10, 0, 0, 0, 0, time.UTC)
	rows := []store.DailySkillAcc{
		{Date: d, Skill: "reading", Correct: 1, Total: 2},
		{Date: d, Skill: "reading", Correct: 3, Total: 4},
	}
	out := buildAccuracySeries(rows, d, 1)
	// (1+3)/(2+4) = 4/6 = 66.7
	if out[0].Reading == nil || *out[0].Reading != 66.7 {
		t.Fatalf("merged reading = %v, want 66.7", out[0].Reading)
	}
}

func TestBuildSkillStats(t *testing.T) {
	// Only reading practised -> listening + grammar still present with zeros, order stable.
	rows := []store.SkillAgg{
		{Skill: "reading", Attempts: 3, Correct: 6, Total: 8},
	}
	out := buildSkillStats(rows)
	if len(out) != 3 {
		t.Fatalf("want 3 skills, got %d", len(out))
	}
	if out[0].Skill != "reading" || out[1].Skill != "listening" || out[2].Skill != "grammar" {
		t.Errorf("order = %s,%s,%s want reading,listening,grammar", out[0].Skill, out[1].Skill, out[2].Skill)
	}
	if out[0].Attempts != 3 || out[0].AvgAccuracy != 75 {
		t.Errorf("reading = %+v", out[0])
	}
	if out[1].Attempts != 0 || out[1].AvgAccuracy != 0 {
		t.Errorf("listening should be zeroed, got %+v", out[1])
	}
}
