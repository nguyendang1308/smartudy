package service

import "time"

// XP / level curve. The XP required to advance from level L to L+1 grows
// linearly: base + (L-1)*step. This makes early levels quick and later levels
// progressively longer (a gentle ramp).
const (
	xpLevelBase = 100
	xpLevelStep = 50
)

// xpForLevel is the XP needed to go from `level` to `level+1`.
func xpForLevel(level int) int {
	if level < 1 {
		level = 1
	}
	return xpLevelBase + (level-1)*xpLevelStep
}

// LevelInfo is the resolved level for a given total XP.
type LevelInfo struct {
	Level     int
	IntoLevel int // XP accumulated within the current level
	ToNext    int // XP still required to reach the next level
}

// LevelFromXP resolves total XP into a level plus the progress within that
// level (for drawing the XP bar). Level starts at 1.
func LevelFromXP(xp int) LevelInfo {
	if xp < 0 {
		xp = 0
	}
	level := 1
	rem := xp
	for {
		req := xpForLevel(level)
		if rem < req {
			return LevelInfo{Level: level, IntoLevel: rem, ToNext: req - rem}
		}
		rem -= req
		level++
	}
}

// dayDiff returns the number of whole days from a to b (b - a), comparing the
// calendar date only (both are normalized to UTC midnight first).
func dayDiff(a, b time.Time) int {
	ay, am, ad := a.Date()
	by, bm, bd := b.Date()
	au := time.Date(ay, am, ad, 0, 0, 0, 0, time.UTC)
	bu := time.Date(by, bm, bd, 0, 0, 0, 0, time.UTC)
	return int(bu.Sub(au).Hours() / 24)
}

// ComputeStreak returns the streak after activity on `today`:
//   - no prior activity        -> 1
//   - already active today      -> unchanged (min 1)
//   - active yesterday          -> current + 1
//   - gap (or clock went back)  -> reset to 1
//
// This is the read-only rule; the attempts module persists the result.
func ComputeStreak(current int, last *time.Time, today time.Time) int {
	if last == nil {
		return 1
	}
	switch dayDiff(*last, today) {
	case 0:
		if current < 1 {
			return 1
		}
		return current
	case 1:
		return current + 1
	default:
		return 1
	}
}
