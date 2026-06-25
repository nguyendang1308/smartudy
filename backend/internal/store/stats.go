package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Stats mirrors a row in user_stats.
type Stats struct {
	XP             int
	Level          int
	Streak         int
	LongestStreak  int
	LastActiveDate *time.Time
}

// StatsStore reads user_stats and derived activity metrics.
type StatsStore struct {
	db *pgxpool.Pool
}

func NewStatsStore(db *pgxpool.Pool) *StatsStore { return &StatsStore{db: db} }

// Get returns the user's stats, or ErrNotFound if no row exists yet.
func (s *StatsStore) Get(ctx context.Context, userID string) (*Stats, error) {
	var st Stats
	err := s.db.QueryRow(ctx,
		`SELECT xp, level, streak, longest_streak, last_active_date
		 FROM user_stats WHERE user_id = $1`, userID).
		Scan(&st.XP, &st.Level, &st.Streak, &st.LongestStreak, &st.LastActiveDate)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &st, nil
}

// StudyMinutesBetween sums attempt durations in [start, end) and returns whole minutes.
func (s *StatsStore) StudyMinutesBetween(ctx context.Context, userID string, start, end time.Time) (int, error) {
	var sec int
	err := s.db.QueryRow(ctx,
		`SELECT COALESCE(SUM(duration_sec), 0) FROM user_attempts
		 WHERE user_id = $1 AND created_at >= $2 AND created_at < $3`,
		userID, start, end).Scan(&sec)
	if err != nil {
		return 0, err
	}
	return sec / 60, nil
}

// SetStreak persists an updated streak + last_active_date (and bumps
// longest_streak). Intended for the attempts module; /home only reads.
func (s *StatsStore) SetStreak(ctx context.Context, userID string, streak int, day time.Time) error {
	_, err := s.db.Exec(ctx,
		`UPDATE user_stats
		   SET streak = $2,
		       longest_streak = GREATEST(longest_streak, $2),
		       last_active_date = $3,
		       updated_at = now()
		 WHERE user_id = $1`,
		userID, streak, day)
	return err
}
