package service

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"smartudy/backend/internal/store"
)

// SubmitParams is the POST /nodes/{id}/submit request.
type SubmitParams struct {
	Answers     []SubmittedAnswer `json:"answers"`
	DurationSec int               `json:"duration_sec"`
}

// ReviewItem reveals the correct answer + explanation for one question. Returned
// ONLY in the submit response (never in GET /lesson).
type ReviewItem struct {
	QuestionID  string `json:"question_id"`
	YourChoice  int    `json:"your_choice"`
	AnswerIndex int    `json:"answer_index"`
	IsCorrect   bool   `json:"is_correct"`
	Explanation string `json:"explanation"`
}

// SubmitQuestView is a quest's state in the submit response.
type SubmitQuestView struct {
	Code      string `json:"code"`
	Title     string `json:"title"`
	Progress  int    `json:"progress"`
	Target    int    `json:"target"`
	Completed bool   `json:"completed"`
	// JustCompleted is true only when THIS submission transitioned the quest to
	// completed (so the client fires the "quest done" celebration once).
	JustCompleted bool `json:"just_completed"`
	RewardXP      int  `json:"reward_xp"`
}

// NextNodeView is the unlocked next node (nil if the journey is finished).
type NextNodeView struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

// SubmitResult is the POST /submit response.
type SubmitResult struct {
	Correct  int               `json:"correct"`
	Total    int               `json:"total"`
	Score    float64           `json:"score"`
	Stars    int               `json:"stars"`
	XPEarned int               `json:"xp_earned"`
	XPTotal  int               `json:"xp_total"`
	Level    int               `json:"level"`
	LevelUp  bool              `json:"level_up"`
	Streak   int               `json:"streak"`
	Quests   []SubmitQuestView `json:"quests"`
	NextNode *NextNodeView     `json:"next_node"`
	Review   []ReviewItem      `json:"review"`
	// Badges newly earned by this submission (shown on the result screen). Empty
	// when nothing new was unlocked.
	Badges []EarnedBadge `json:"badges"`
}

// AttemptService grades + rewards a lesson submission in one transaction.
type AttemptService struct {
	store   *store.LessonStore
	journey *store.JourneyStore
	badges  *BadgeService
	reward  RewardConfig
	now     func() time.Time
}

func NewAttemptService(ls *store.LessonStore, js *store.JourneyStore, badges *BadgeService, reward RewardConfig, now func() time.Time) *AttemptService {
	if now == nil {
		now = time.Now
	}
	return &AttemptService{store: ls, journey: js, badges: badges, reward: reward, now: now}
}

func (s *AttemptService) today() time.Time {
	y, m, d := s.now().UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// Submit grades the submission against the server-side answers and applies all
// rewards atomically. Any error rolls back the whole transaction.
func (s *AttemptService) Submit(ctx context.Context, userID, nodeID string, p SubmitParams) (*SubmitResult, error) {
	// Validate choice_index range up front (0..3). Missing questions are treated
	// as wrong during grading, not rejected.
	for _, a := range p.Answers {
		if a.ChoiceIndex < 0 || a.ChoiceIndex > 3 {
			return nil, ErrBadSubmission
		}
	}

	node, err := s.store.GetNode(ctx, nodeID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeNotFound
	}
	if err != nil {
		return nil, err
	}
	if node.ContentID == nil {
		return nil, ErrNoContent // lesson must be fetched (generated) before submit
	}

	// Load server-side answers (outside the tx; immutable cache content).
	raw, _, err := s.store.GetContent(ctx, *node.ContentID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoContent
	}
	if err != nil {
		return nil, err
	}
	var content lessonContent
	if err := json.Unmarshal(raw, &content); err != nil {
		return nil, err
	}

	tx, err := s.store.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	committed := false
	defer func() {
		if !committed {
			_ = tx.Rollback(ctx)
		}
	}()

	res, err := s.submitTx(ctx, tx, userID, node, &content, p)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	committed = true
	return res, nil
}

func (s *AttemptService) submitTx(ctx context.Context, tx pgx.Tx, userID string, node *store.Node, content *lessonContent, p SubmitParams) (*SubmitResult, error) {
	// Lock the progress row: this is the first-transition-to-done / double-submit guard.
	prog, err := s.store.LockProgress(ctx, tx, userID, node.ID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeLocked
	}
	if err != nil {
		return nil, err
	}
	if prog.Status != "active" && prog.Status != "done" {
		return nil, ErrNodeLocked
	}
	alreadyDone := prog.Status == "done"

	// Grade.
	correct, total, review := grade(content.Questions, p.Answers)
	score := ScorePercent(correct, total)
	stars := StarsFor(score)

	// 3. Record the attempt.
	ansBlob, err := json.Marshal(p.Answers)
	if err != nil {
		return nil, err
	}
	if err := s.store.InsertAttempt(ctx, tx, userID, *node.ContentID, node.ID, ansBlob, correct, total, score, p.DurationSec); err != nil {
		return nil, err
	}

	// 4. Mark done + raise best stars/score.
	if err := s.store.MarkDone(ctx, tx, userID, node.ID, stars, score); err != nil {
		return nil, err
	}

	result := &SubmitResult{
		Correct: correct, Total: total, Score: score, Stars: stars, Review: review,
	}

	if alreadyDone {
		// Redo for practice: best score/stars already raised; no XP/quests/streak/unlock.
		st, err := s.store.LockStats(ctx, tx, userID)
		if err != nil {
			return nil, err
		}
		result.XPEarned = 0
		result.XPTotal = st.XP
		result.Level = LevelFromXP(st.XP).Level
		result.Streak = st.Streak
		result.Quests = s.questViewsReadonly(ctx, tx, userID)
		result.NextNode = s.nextNodeView(ctx, userID, node)
		return result, nil
	}

	// ---- FIRST completion: rewards ----

	// 5. Unlock the next node, honoring boss gating + reward auto-claim. May grant
	//    extra XP (reward nodes the unlock cascades through).
	nextView, rewardXP, err := s.unlockChain(ctx, tx, userID, node)
	if err != nil {
		return nil, err
	}
	result.NextNode = nextView

	// 6. XP + level + streak + quests.
	//    Lesson XP is graded by stars; clearing a boss adds a fixed bonus on top;
	//    reward nodes auto-claimed during the unlock cascade add their flat XP.
	lessonXP := s.reward.XPForStars(stars)
	if node.NodeType == "boss" {
		lessonXP += s.reward.XPBossBonus
	}

	st, err := s.store.LockStats(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	oldLevel := LevelFromXP(st.XP).Level

	newXP := st.XP + lessonXP + rewardXP

	// Streak (this is the write site).
	day := s.today()
	newStreak := ComputeStreak(st.Streak, st.LastActiveDate, day)
	newLongest := st.LongestStreak
	if newStreak > newLongest {
		newLongest = newStreak
	}

	// Quests: lazy-create today's, then advance + award reward_xp once.
	if err := s.store.EnsureDailyTx(ctx, tx, userID, day); err != nil {
		return nil, err
	}
	quests, err := s.store.LockDailyQuests(ctx, tx, userID, day)
	if err != nil {
		return nil, err
	}
	views := make([]SubmitQuestView, 0, len(quests))
	for _, q := range quests {
		u := applyQuest(q.Code, q.Target, q.RewardXP, q.Progress, q.Completed, lessonXP)
		if u.progress != q.Progress || u.completed != q.Completed {
			if err := s.store.SaveQuest(ctx, tx, q.UserQuestID, u.progress, u.completed); err != nil {
				return nil, err
			}
		}
		// Quest reward XP is added on top of lesson XP, but does NOT feed the XP quest.
		newXP += u.awardRewardXP
		views = append(views, SubmitQuestView{
			Code: q.Code, Title: q.Title, Progress: u.progress, Target: q.Target,
			Completed: u.completed, JustCompleted: !q.Completed && u.completed, RewardXP: q.RewardXP,
		})
	}

	newLevelInfo := LevelFromXP(newXP)
	if err := s.store.SaveStats(ctx, tx, userID, newXP, newLevelInfo.Level, newStreak, newLongest, day); err != nil {
		return nil, err
	}

	result.XPEarned = lessonXP + rewardXP
	result.XPTotal = newXP
	result.Level = newLevelInfo.Level
	result.LevelUp = newLevelInfo.Level > oldLevel
	result.Streak = newStreak
	result.Quests = views

	// Badges: evaluate against the just-updated (in-tx) state so any newly-earned
	// badge unlocks in the same transaction and shows on the result screen.
	if s.badges != nil {
		earned, err := s.badges.Evaluate(ctx, tx, userID)
		if err != nil {
			return nil, err
		}
		result.Badges = earned
	}

	return result, nil
}

// questViewsReadonly reads (without mutating) today's quests for the redo path.
func (s *AttemptService) questViewsReadonly(ctx context.Context, tx pgx.Tx, userID string) []SubmitQuestView {
	day := s.today()
	if err := s.store.EnsureDailyTx(ctx, tx, userID, day); err != nil {
		return nil
	}
	quests, err := s.store.LockDailyQuests(ctx, tx, userID, day)
	if err != nil {
		return nil
	}
	views := make([]SubmitQuestView, 0, len(quests))
	for _, q := range quests {
		views = append(views, SubmitQuestView{
			Code: q.Code, Title: q.Title, Progress: q.Progress, Target: q.Target,
			Completed: q.Completed, RewardXP: q.RewardXP,
		})
	}
	return views
}

// grade compares answers to the stored questions and builds the review list.
// Missing questions count as wrong (your_choice = -1); duplicates keep the first.
func grade(questions []lessonQuestion, answers []SubmittedAnswer) (correct, total int, review []ReviewItem) {
	chosen := make(map[string]int, len(answers))
	for _, a := range answers {
		if _, ok := chosen[a.QuestionID]; !ok {
			chosen[a.QuestionID] = a.ChoiceIndex
		}
	}
	total = len(questions)
	review = make([]ReviewItem, 0, len(questions))
	for _, q := range questions {
		your, answered := chosen[q.ID]
		if !answered {
			your = -1
		}
		isCorrect := answered && your == q.AnswerIndex
		if isCorrect {
			correct++
		}
		review = append(review, ReviewItem{
			QuestionID: q.ID, YourChoice: your, AnswerIndex: q.AnswerIndex,
			IsCorrect: isCorrect, Explanation: q.Explanation,
		})
	}
	return correct, total, review
}

// flatNodes returns the certificate's nodes in journey order (unit then node).
func (s *AttemptService) flatNodes(ctx context.Context, certID string) []store.JourneyNode {
	units, err := s.journey.ListUnits(ctx, certID)
	if err != nil {
		return nil
	}
	var flat []store.JourneyNode
	for _, u := range units {
		flat = append(flat, u.Nodes...)
	}
	return flat
}

// nextNode finds the node after `node` in journey order: the next node in the
// same unit, else the first node of the next unit. Returns nil at journey end.
func (s *AttemptService) nextNode(ctx context.Context, userID string, node *store.Node) *store.JourneyNode {
	flat := s.flatNodes(ctx, node.CertificateID)
	for i, n := range flat {
		if n.ID == node.ID && i+1 < len(flat) {
			next := flat[i+1]
			return &next
		}
	}
	return nil
}

// unlockChain unlocks the node(s) that follow the just-completed `node`, applying
// the structured-journey UNLOCK RULES:
//
//   - lesson/checkpoint: unlock the next node by order_index.
//   - boss (as the NEXT node): only activate it once ALL lessons in its chapter
//     are 'done'; otherwise leave it locked (it will be unlocked by the last
//     lesson's submit, which re-runs this check).
//   - reward (as the NEXT node): there is NO quiz. We auto-claim it right here —
//     mark it 'done' and grant its flat reward XP — then continue the chain to
//     unlock the node AFTER it. This is the "auto-claim during unlock" approach
//     (chosen over a dedicated submit path so the FE never has to POST a reward).
//
// Returns the next *actionable* node for the client (the first node left in
// 'active' state, i.e. not an auto-claimed reward) and the total reward XP
// granted by any reward nodes the chain auto-claimed.
func (s *AttemptService) unlockChain(ctx context.Context, tx pgx.Tx, userID string, node *store.Node) (*NextNodeView, int, error) {
	flat := s.flatNodes(ctx, node.CertificateID)

	// bossGate is the (DB-backed) predicate the pure planner consults for boss
	// nodes: are all of the boss's chapter lessons done?
	var gateErr error
	bossGate := func(unitID string) bool {
		ok, err := s.store.AllChapterLessonsDone(ctx, tx, userID, unitID)
		if err != nil {
			gateErr = err
			return false
		}
		return ok
	}

	plan := planUnlock(flat, node.ID, bossGate)
	if gateErr != nil {
		return nil, 0, gateErr
	}

	rewardXP := 0
	for _, a := range plan.AutoClaimRewards {
		if err := s.store.UnlockNode(ctx, tx, userID, a.ID); err != nil {
			return nil, rewardXP, err
		}
		if err := s.store.MarkDone(ctx, tx, userID, a.ID, 0, 0); err != nil {
			return nil, rewardXP, err
		}
		rewardXP += s.reward.XPReward
	}
	if plan.Next != nil {
		if err := s.store.UnlockNode(ctx, tx, userID, plan.Next.ID); err != nil {
			return nil, rewardXP, err
		}
		return &NextNodeView{ID: plan.Next.ID, Title: plan.Next.Title}, rewardXP, nil
	}
	return nil, rewardXP, nil
}

// unlockPlan is the pure outcome of walking the journey forward from a completed
// node: which reward nodes to auto-claim, and the next actionable node to leave
// active (nil if none / boss is still gated).
type unlockPlan struct {
	AutoClaimRewards []store.JourneyNode
	Next             *store.JourneyNode
}

// planUnlock computes the UNLOCK RULES purely (no DB): walk forward from doneID.
// reward nodes are collected for auto-claim and skipped past; a boss is the next
// node only if bossGate(unitID) is true, else the walk stops with no Next (boss
// stays locked). lesson/checkpoint nodes become Next immediately. bossGate is
// the "all chapter lessons done?" predicate, injected so this stays unit-testable.
func planUnlock(flat []store.JourneyNode, doneID string, bossGate func(unitID string) bool) unlockPlan {
	var plan unlockPlan
	idx := -1
	for i, n := range flat {
		if n.ID == doneID {
			idx = i
			break
		}
	}
	if idx < 0 {
		return plan
	}
	for i := idx + 1; i < len(flat); i++ {
		next := flat[i]
		switch next.NodeType {
		case "boss":
			if !bossGate(next.UnitID) {
				return plan // boss gated -> stays locked
			}
			n := next
			plan.Next = &n
			return plan
		case "reward":
			plan.AutoClaimRewards = append(plan.AutoClaimRewards, next)
			continue
		default: // lesson / checkpoint
			n := next
			plan.Next = &n
			return plan
		}
	}
	return plan
}

// nextNodeView returns the next node (for the redo path) without unlocking it.
func (s *AttemptService) nextNodeView(ctx context.Context, userID string, node *store.Node) *NextNodeView {
	n := s.nextNode(ctx, userID, node)
	if n == nil {
		return nil
	}
	return &NextNodeView{ID: n.ID, Title: n.Title}
}
