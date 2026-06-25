package service

import "testing"

func TestExpectedBand(t *testing.T) {
	cases := []struct {
		self     int
		level    string
		qps      int
		needTest bool
	}{
		{0, "starter", 0, false},
		{1, "starter", 0, false},
		{2, "elementary", 6, true},
		{3, "intermediate", 10, true},
		{4, "upper_intermediate", 15, true},
		{5, "advanced", 15, true},
		{7, "advanced", 15, true}, // clamps above 5
	}
	for _, c := range cases {
		got := ExpectedBand(c.self)
		if got.LevelCode != c.level || got.QuestionsPerSkill != c.qps || got.NeedTest != c.needTest {
			t.Errorf("ExpectedBand(%d) = %+v, want {%s %d %v}", c.self, got, c.level, c.qps, c.needTest)
		}
	}
}

func TestScorePercent(t *testing.T) {
	cases := []struct {
		correct, total int
		want           float64
	}{
		{0, 0, 0},
		{7, 10, 70},
		{6, 10, 60},
		{20, 20, 100},
		{15, 20, 75},
	}
	for _, c := range cases {
		if got := ScorePercent(c.correct, c.total); got != c.want {
			t.Errorf("ScorePercent(%d,%d) = %v, want %v", c.correct, c.total, got, c.want)
		}
	}
}

func TestFinalBand(t *testing.T) {
	cases := []struct {
		expected string
		pct      float64
		want     string
	}{
		{"intermediate", 70, "intermediate"},   // exactly threshold -> keep
		{"intermediate", 85, "intermediate"},   // above -> keep
		{"intermediate", 69.9, "elementary"},   // just below -> drop one
		{"intermediate", 0, "elementary"},      // far below -> drop one
		{"elementary", 50, "starter"},          // drop to floor
		{"starter", 10, "starter"},             // already floor -> stays
		{"advanced", 60, "upper_intermediate"}, // drop one
		{"unknown", 10, "unknown"},             // unknown passes through
	}
	for _, c := range cases {
		if got := FinalBand(c.expected, c.pct); got != c.want {
			t.Errorf("FinalBand(%s, %.1f) = %s, want %s", c.expected, c.pct, got, c.want)
		}
	}
}
