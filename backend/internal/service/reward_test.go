package service

import (
	"testing"
	"time"
)

func TestStarsFor(t *testing.T) {
	cases := []struct {
		score float64
		want  int
	}{
		{100, 3}, {90, 3}, {89.9, 2}, {70, 2}, {69.9, 1}, {0, 1},
	}
	for _, c := range cases {
		if got := StarsFor(c.score); got != c.want {
			t.Errorf("StarsFor(%v) = %d, want %d", c.score, got, c.want)
		}
	}
}

func TestXPForStars(t *testing.T) {
	cfg := RewardConfig{XPBase: 10, XPPerStar: 5}
	cases := map[int]int{1: 10, 2: 15, 3: 20}
	for stars, want := range cases {
		if got := cfg.XPForStars(stars); got != want {
			t.Errorf("XPForStars(%d) = %d, want %d", stars, got, want)
		}
	}
}

// grade() drives correct/total/stars together, mirroring the submit path.
func TestGradeStarsAndScore(t *testing.T) {
	questions := []lessonQuestion{
		{ID: "reading-1", AnswerIndex: 0, Explanation: "vì A đúng"},
		{ID: "reading-2", AnswerIndex: 1},
		{ID: "reading-3", AnswerIndex: 2},
		{ID: "reading-4", AnswerIndex: 3},
		{ID: "reading-5", AnswerIndex: 0},
	}

	t.Run("all correct -> 3 stars", func(t *testing.T) {
		correct, total, review := grade(questions, []SubmittedAnswer{
			{"reading-1", 0}, {"reading-2", 1}, {"reading-3", 2}, {"reading-4", 3}, {"reading-5", 0},
		})
		if correct != 5 || total != 5 {
			t.Fatalf("got %d/%d, want 5/5", correct, total)
		}
		if s := StarsFor(ScorePercent(correct, total)); s != 3 {
			t.Fatalf("stars = %d, want 3", s)
		}
		if len(review) != 5 || review[0].Explanation != "vì A đúng" || !review[0].IsCorrect {
			t.Fatalf("review malformed: %+v", review[0])
		}
	})

	t.Run("missing question is wrong with your_choice -1", func(t *testing.T) {
		correct, total, review := grade(questions, []SubmittedAnswer{{"reading-1", 0}})
		if correct != 1 || total != 5 {
			t.Fatalf("got %d/%d, want 1/5", correct, total)
		}
		// reading-2..5 unanswered
		if review[1].YourChoice != -1 || review[1].IsCorrect {
			t.Fatalf("unanswered review wrong: %+v", review[1])
		}
	})

	t.Run("70 percent -> 2 stars", func(t *testing.T) {
		// 4/5 = 80% -> 2 stars; 3/5 = 60% -> 1 star
		correct, total, _ := grade(questions, []SubmittedAnswer{
			{"reading-1", 0}, {"reading-2", 1}, {"reading-3", 2}, {"reading-4", 3}, {"reading-5", 9},
		})
		if s := StarsFor(ScorePercent(correct, total)); s != 2 {
			t.Fatalf("4/5 stars = %d, want 2", s)
		}
	})

	t.Run("duplicate answer ignored", func(t *testing.T) {
		correct, _, _ := grade(questions, []SubmittedAnswer{{"reading-1", 0}, {"reading-1", 9}})
		if correct != 1 {
			t.Fatalf("dup correct = %d, want 1", correct)
		}
	})
}

func TestLevelFromXP_RewardFlow(t *testing.T) {
	// Level 1 needs 100 XP. After earning 20 XP we are still level 1.
	if got := LevelFromXP(20).Level; got != 1 {
		t.Fatalf("20 xp level = %d, want 1", got)
	}
	// Crossing 100 -> level 2 (level_up).
	old := LevelFromXP(95).Level
	nw := LevelFromXP(95 + 20).Level
	if old != 1 || nw != 2 || !(nw > old) {
		t.Fatalf("expected level_up 1->2, got %d->%d", old, nw)
	}
}

func TestComputeStreak_Cases(t *testing.T) {
	today := time.Date(2026, 6, 26, 0, 0, 0, 0, time.UTC)
	yesterday := today.AddDate(0, 0, -1)
	gap := today.AddDate(0, 0, -3)

	if got := ComputeStreak(0, nil, today); got != 1 {
		t.Fatalf("no prior -> %d, want 1", got)
	}
	if got := ComputeStreak(5, &today, today); got != 5 {
		t.Fatalf("same day -> %d, want 5 (unchanged)", got)
	}
	if got := ComputeStreak(5, &yesterday, today); got != 6 {
		t.Fatalf("yesterday -> %d, want 6", got)
	}
	if got := ComputeStreak(5, &gap, today); got != 1 {
		t.Fatalf("gap -> %d, want 1 (reset)", got)
	}
}

func TestApplyQuest(t *testing.T) {
	t.Run("lessons quest +1", func(t *testing.T) {
		u := applyQuest("daily_lessons_3", 3, 30, 1, false, 15)
		if u.progress != 2 || u.completed || u.awardRewardXP != 0 {
			t.Fatalf("got %+v, want progress 2, not completed, no reward", u)
		}
	})

	t.Run("xp quest += lesson xp", func(t *testing.T) {
		u := applyQuest("daily_xp_50", 50, 20, 30, false, 15)
		if u.progress != 45 || u.completed {
			t.Fatalf("got %+v, want progress 45 not completed", u)
		}
	})

	t.Run("reaching target completes and awards reward once", func(t *testing.T) {
		u := applyQuest("daily_lessons_3", 3, 30, 2, false, 10)
		if !u.completed || u.progress != 3 || u.awardRewardXP != 30 {
			t.Fatalf("got %+v, want completed progress 3 reward 30", u)
		}
	})

	t.Run("already completed -> no second reward, progress capped", func(t *testing.T) {
		u := applyQuest("daily_lessons_3", 3, 30, 3, true, 10)
		if u.awardRewardXP != 0 {
			t.Fatalf("re-award reward_xp on completed quest: %+v", u)
		}
		if u.progress != 3 {
			t.Fatalf("progress should cap at target: %+v", u)
		}
	})

	t.Run("xp quest overshoot caps at target and awards once", func(t *testing.T) {
		u := applyQuest("daily_xp_50", 50, 20, 40, false, 20) // 40+20=60 -> cap 50
		if u.progress != 50 || !u.completed || u.awardRewardXP != 20 {
			t.Fatalf("got %+v, want progress 50 completed reward 20", u)
		}
	})

	t.Run("unknown quest unchanged", func(t *testing.T) {
		u := applyQuest("daily_mystery_9", 9, 5, 0, false, 100)
		if u.progress != 0 || u.completed {
			t.Fatalf("unknown quest advanced: %+v", u)
		}
	})
}
