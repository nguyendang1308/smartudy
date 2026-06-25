package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// UserQuestView is a daily quest joined with its definition + the user's progress.
type UserQuestView struct {
	QuestID   string
	Code      string
	Title     string
	RewardXP  int
	Target    int
	Progress  int
	Completed bool
}

// QuestStore manages quests + user_quests (daily quest instances).
type QuestStore struct {
	db *pgxpool.Pool
}

func NewQuestStore(db *pgxpool.Pool) *QuestStore { return &QuestStore{db: db} }

// EnsureDaily lazily materializes a user_quests row for each active quest on the
// given date. Idempotent via the (user_id, quest_id, for_date) unique index.
func (s *QuestStore) EnsureDaily(ctx context.Context, userID string, day time.Time) error {
	_, err := s.db.Exec(ctx,
		`INSERT INTO user_quests (user_id, quest_id, for_date)
		 SELECT $1, id, $2 FROM quests WHERE active = true
		 ON CONFLICT (user_id, quest_id, for_date) DO NOTHING`,
		userID, day)
	return err
}

// ListForDate returns the user's active daily quests for a date with progress.
func (s *QuestStore) ListForDate(ctx context.Context, userID string, day time.Time) ([]UserQuestView, error) {
	rows, err := s.db.Query(ctx,
		`SELECT q.id, q.code, q.title, COALESCE(q.reward_xp, 0), COALESCE(q.target, 0),
		        uq.progress, uq.completed
		 FROM user_quests uq
		 JOIN quests q ON q.id = uq.quest_id
		 WHERE uq.user_id = $1 AND uq.for_date = $2 AND q.active = true
		 ORDER BY q.code`,
		userID, day)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []UserQuestView
	for rows.Next() {
		var v UserQuestView
		if err := rows.Scan(&v.QuestID, &v.Code, &v.Title, &v.RewardXP, &v.Target, &v.Progress, &v.Completed); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
