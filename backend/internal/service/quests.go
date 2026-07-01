package service

import (
	"context"
	"time"

	"smartudy/backend/internal/store"
)

// QuestView is the client shape for a daily quest. Code lets the client pick a
// per-quest-type icon (e.g. daily_lessons_* → book, daily_xp_* → bolt).
type QuestView struct {
	Code      string `json:"code"`
	Title     string `json:"title"`
	RewardXP  int    `json:"reward_xp"`
	Progress  int    `json:"progress"`
	Target    int    `json:"target"`
	Completed bool   `json:"completed"`
}

// QuestsService lazily provisions and reads a user's daily quests.
type QuestsService struct {
	store *store.QuestStore
	now   func() time.Time
}

func NewQuestsService(qs *store.QuestStore, now func() time.Time) *QuestsService {
	if now == nil {
		now = time.Now
	}
	return &QuestsService{store: qs, now: now}
}

// today returns the current date at UTC midnight (matches the for_date column).
func (s *QuestsService) today() time.Time {
	y, m, d := s.now().UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// Today lazily creates the user's daily quests (if missing) and returns them
// with progress. Resets implicitly each day via the for_date key.
func (s *QuestsService) Today(ctx context.Context, userID string) ([]QuestView, error) {
	day := s.today()
	if err := s.store.EnsureDaily(ctx, userID, day); err != nil {
		return nil, err
	}
	rows, err := s.store.ListForDate(ctx, userID, day)
	if err != nil {
		return nil, err
	}
	out := make([]QuestView, len(rows))
	for i, r := range rows {
		out[i] = QuestView{Code: r.Code, Title: r.Title, RewardXP: r.RewardXP, Progress: r.Progress, Target: r.Target, Completed: r.Completed}
	}
	return out, nil
}
