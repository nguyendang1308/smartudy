package service

// Band-placement business rules. Pure functions, unit-tested in bands_test.go.

// BandOrder is the canonical TOEIC progression (low → high). Matches the
// level_code values seeded into toeic_bands. Used for downgrade steps.
var BandOrder = []string{"starter", "elementary", "intermediate", "upper_intermediate", "advanced", "proficient"}

// PassThreshold is the % correct needed to keep the expected band.
const PassThreshold = 70.0

// MinSelfScoreForTest is the per-skill self-assessment score (0..5) at or above
// which that skill gets a placement mini-test. Skills rated below it (e.g. a
// "mất gốc" skill at 0–1) are skipped entirely — only the skills the learner
// claims some ability in are tested.
const MinSelfScoreForTest = 2

// BandPlan is the placement plan derived from a learner's self-assessment.
type BandPlan struct {
	LevelCode         string
	QuestionsPerSkill int
	NeedTest          bool
}

// ExpectedBand maps the highest self-assessment score (0..5) to an expected
// band, the per-skill question count, and whether a placement test is needed.
//
//	0–1 -> Starter            (no test)
//	2   -> Elementary         (6 q/skill)
//	3   -> Intermediate       (10 q/skill)
//	4   -> Upper-Intermediate (15 q/skill)
//	5   -> Advanced           (15 q/skill)
func ExpectedBand(maxSelf int) BandPlan {
	switch {
	case maxSelf <= 1:
		return BandPlan{LevelCode: "starter", QuestionsPerSkill: 0, NeedTest: false}
	case maxSelf == 2:
		return BandPlan{LevelCode: "elementary", QuestionsPerSkill: 6, NeedTest: true}
	case maxSelf == 3:
		return BandPlan{LevelCode: "intermediate", QuestionsPerSkill: 10, NeedTest: true}
	case maxSelf == 4:
		return BandPlan{LevelCode: "upper_intermediate", QuestionsPerSkill: 15, NeedTest: true}
	default: // 5 and above
		return BandPlan{LevelCode: "advanced", QuestionsPerSkill: 15, NeedTest: true}
	}
}

// ScorePercent returns correct/total as a percentage (0 when total <= 0).
func ScorePercent(correct, total int) float64 {
	if total <= 0 {
		return 0
	}
	return float64(correct) / float64(total) * 100
}

// FinalBand applies the scoring rule: >= 70% keeps the expected band, otherwise
// it drops one step (floored at the lowest band). Unknown codes pass through.
func FinalBand(expectedLevelCode string, pct float64) string {
	idx := -1
	for i, code := range BandOrder {
		if code == expectedLevelCode {
			idx = i
			break
		}
	}
	if idx < 0 {
		return expectedLevelCode
	}
	if pct >= PassThreshold {
		return expectedLevelCode
	}
	if idx == 0 {
		return BandOrder[0]
	}
	return BandOrder[idx-1]
}
