package service

import "strings"

// RewardConfig holds the lesson XP constants (sourced from internal/config so
// they live in ONE place). Defaults match the spec: 1★=10, 2★=15, 3★=20.
type RewardConfig struct {
	XPBase    int
	XPPerStar int
	// XPReward is granted on entering a reward node (no quiz; auto-claimed).
	// XPBossBonus is added on top of the graded lesson XP for clearing a boss.
	XPReward    int
	XPBossBonus int
}

// StarsFor maps a percentage score (0..100) to stars: >=90 ->3, >=70 ->2, else 1.
func StarsFor(score float64) int {
	switch {
	case score >= 90:
		return 3
	case score >= 70:
		return 2
	default:
		return 1
	}
}

// XPForStars returns the lesson XP for a star rating: base + (stars-1)*perStar.
func (c RewardConfig) XPForStars(stars int) int {
	if stars < 1 {
		stars = 1
	}
	return c.XPBase + (stars-1)*c.XPPerStar
}

// QuestKind classifies a quest by its code so the reward logic knows how to
// advance it. Extension point: add new prefixes here as quests are added.
type QuestKind int

const (
	QuestOther   QuestKind = iota
	QuestLessons           // "complete N lessons"  (+1 per lesson)
	QuestXP                // "earn X XP today"      (+= lesson xp)
)

// classifyQuest maps a quest code to its kind. Seed codes: daily_lessons_3,
// daily_xp_50. Matching is prefix-based so the target count can vary.
func classifyQuest(code string) QuestKind {
	switch {
	case strings.HasPrefix(code, "daily_lessons_"):
		return QuestLessons
	case strings.HasPrefix(code, "daily_xp_"):
		return QuestXP
	default:
		return QuestOther
	}
}

// questDelta is how much a quest's progress advances for one completed lesson.
//   - lessons quest: +1
//   - xp quest:      += the lesson XP earned (NOT quest-reward XP, to avoid loops)
func questDelta(kind QuestKind, lessonXP int) int {
	switch kind {
	case QuestLessons:
		return 1
	case QuestXP:
		return lessonXP
	default:
		return 0
	}
}

// questUpdate is the computed new state for one quest after a lesson.
type questUpdate struct {
	progress      int
	completed     bool
	awardRewardXP int // reward_xp to add to user_stats THIS time (only on the completing transition)
}

// applyQuest computes the new quest state. It returns whether the quest's
// reward_xp should be awarded now (only the first time it reaches target).
func applyQuest(code string, target, rewardXP, progress int, completed bool, lessonXP int) questUpdate {
	delta := questDelta(classifyQuest(code), lessonXP)
	newProgress := progress + delta
	if target > 0 && newProgress > target {
		newProgress = target
	}
	u := questUpdate{progress: newProgress, completed: completed}
	if !completed && target > 0 && newProgress >= target {
		u.completed = true
		u.awardRewardXP = rewardXP
	}
	return u
}
