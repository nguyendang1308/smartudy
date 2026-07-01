package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Querier is the subset of pgx shared by *pgxpool.Pool and pgx.Tx. It lets the
// badge evaluator run either standalone (lazy backfill on GET /progress) or
// inside the submit transaction, without duplicating queries.
type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// AnalyticsStore backs the Progress screen: attempt/stat aggregates + badges.
// The read helpers run on the pool; the badge helpers take a Querier so they can
// also run inside the submit tx.
type AnalyticsStore struct {
	db *pgxpool.Pool
}

func NewAnalyticsStore(db *pgxpool.Pool) *AnalyticsStore { return &AnalyticsStore{db: db} }

// Pool exposes the underlying pool for lazy (non-tx) badge evaluation.
func (s *AnalyticsStore) Pool() *pgxpool.Pool { return s.db }

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

// Overview aggregates lifetime totals for the overview cards.
//   - lessonsDone: distinct 'lesson' nodes marked done
//   - totalTimeMin: sum(duration_sec)/60 over all attempts
//   - correctSum/totalSum: over graded attempts (total>0), for overall accuracy
func (s *AnalyticsStore) Overview(ctx context.Context, userID string) (lessonsDone, totalTimeMin, correctSum, totalSum int, err error) {
	err = s.db.QueryRow(ctx,
		`SELECT
		   (SELECT COUNT(*) FROM user_node_progress p
		      JOIN journey_nodes n ON n.id = p.node_id
		     WHERE p.user_id = $1 AND p.status = 'done' AND n.node_type = 'lesson'),
		   (SELECT COALESCE(SUM(duration_sec), 0) / 60 FROM user_attempts WHERE user_id = $1),
		   (SELECT COALESCE(SUM(correct), 0) FROM user_attempts WHERE user_id = $1 AND total > 0),
		   (SELECT COALESCE(SUM(total), 0)   FROM user_attempts WHERE user_id = $1 AND total > 0)`,
		userID).Scan(&lessonsDone, &totalTimeMin, &correctSum, &totalSum)
	return
}

// ---------------------------------------------------------------------------
// Accuracy series (per day, per skill)
// ---------------------------------------------------------------------------

// DailySkillAcc is one (date, skill) accuracy bucket from graded attempts.
type DailySkillAcc struct {
	Date    time.Time
	Skill   string
	Correct int
	Total   int
}

// AccuracySeries returns per-day, per-skill sums since `since` (inclusive, UTC).
// Only graded attempts (total>0) count. The caller fills gaps + computes %.
func (s *AnalyticsStore) AccuracySeries(ctx context.Context, userID string, since time.Time) ([]DailySkillAcc, error) {
	rows, err := s.db.Query(ctx,
		`SELECT (a.created_at AT TIME ZONE 'UTC')::date AS d, sk.code,
		        SUM(a.correct), SUM(a.total)
		   FROM user_attempts a
		   JOIN generated_contents gc ON gc.id = a.content_id
		   JOIN skills sk ON sk.id = gc.skill_id
		  WHERE a.user_id = $1 AND a.total > 0 AND a.created_at >= $2
		  GROUP BY d, sk.code
		  ORDER BY d`,
		userID, since)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []DailySkillAcc
	for rows.Next() {
		var r DailySkillAcc
		if err := rows.Scan(&r.Date, &r.Skill, &r.Correct, &r.Total); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// ---------------------------------------------------------------------------
// Skill totals (lifetime)
// ---------------------------------------------------------------------------

// SkillAgg is lifetime attempt totals for one skill.
type SkillAgg struct {
	Skill    string
	Attempts int
	Correct  int
	Total    int
}

// SkillTotals aggregates graded attempts per skill over all history.
func (s *AnalyticsStore) SkillTotals(ctx context.Context, userID string) ([]SkillAgg, error) {
	rows, err := s.db.Query(ctx,
		`SELECT sk.code, COUNT(*), COALESCE(SUM(a.correct),0), COALESCE(SUM(a.total),0)
		   FROM user_attempts a
		   JOIN generated_contents gc ON gc.id = a.content_id
		   JOIN skills sk ON sk.id = gc.skill_id
		  WHERE a.user_id = $1 AND a.total > 0
		  GROUP BY sk.code`,
		userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SkillAgg
	for rows.Next() {
		var a SkillAgg
		if err := rows.Scan(&a.Skill, &a.Attempts, &a.Correct, &a.Total); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// ---------------------------------------------------------------------------
// Recent sessions
// ---------------------------------------------------------------------------

// SessionRow is one attempt for the history list (newest first).
type SessionRow struct {
	AttemptID   string
	Date        time.Time
	NodeTitle   string
	Skill       string
	Score       float64
	Correct     int
	Total       int
	DurationSec int
}

// RecentSessions returns the newest `limit` attempts with node title + skill.
func (s *AnalyticsStore) RecentSessions(ctx context.Context, userID string, limit int) ([]SessionRow, error) {
	rows, err := s.db.Query(ctx,
		`SELECT a.id, a.created_at, COALESCE(n.title, ''), sk.code,
		        COALESCE(a.score, 0), COALESCE(a.correct, 0), COALESCE(a.total, 0),
		        COALESCE(a.duration_sec, 0)
		   FROM user_attempts a
		   JOIN generated_contents gc ON gc.id = a.content_id
		   JOIN skills sk ON sk.id = gc.skill_id
		   LEFT JOIN journey_nodes n ON n.id = a.node_id
		  WHERE a.user_id = $1
		  ORDER BY a.created_at DESC
		  LIMIT $2`,
		userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SessionRow
	for rows.Next() {
		var r SessionRow
		if err := rows.Scan(&r.AttemptID, &r.Date, &r.NodeTitle, &r.Skill,
			&r.Score, &r.Correct, &r.Total, &r.DurationSec); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

// BadgeRow is a badges catalog row (criteria is raw jsonb).
type BadgeRow struct {
	ID          string
	Code        string
	Title       string
	Description string
	Icon        string
	Criteria    []byte
}

// AllBadges returns the full badge catalog in stable order.
func (s *AnalyticsStore) AllBadges(ctx context.Context, q Querier) ([]BadgeRow, error) {
	rows, err := q.Query(ctx,
		`SELECT id, code, title, COALESCE(description,''), COALESCE(icon,''), COALESCE(criteria,'{}'::jsonb)
		   FROM badges ORDER BY created_at, code`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []BadgeRow
	for rows.Next() {
		var b BadgeRow
		if err := rows.Scan(&b.ID, &b.Code, &b.Title, &b.Description, &b.Icon, &b.Criteria); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

// EarnedBadges returns the user's earned badges keyed by badge_id -> earned_at.
func (s *AnalyticsStore) EarnedBadges(ctx context.Context, q Querier, userID string) (map[string]time.Time, error) {
	rows, err := q.Query(ctx,
		`SELECT badge_id, earned_at FROM user_badges WHERE user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]time.Time)
	for rows.Next() {
		var id string
		var at time.Time
		if err := rows.Scan(&id, &at); err != nil {
			return nil, err
		}
		out[id] = at
	}
	return out, rows.Err()
}

// GrantBadge inserts a user_badges row (idempotent). Reports whether it inserted.
func (s *AnalyticsStore) GrantBadge(ctx context.Context, q Querier, userID, badgeID string) (bool, error) {
	tag, err := q.Exec(ctx,
		`INSERT INTO user_badges (user_id, badge_id) VALUES ($1, $2)
		 ON CONFLICT (user_id, badge_id) DO NOTHING`,
		userID, badgeID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// BadgeMetrics is the snapshot the evaluator checks criteria against.
type BadgeMetrics struct {
	XP             int
	LongestStreak  int
	CurrentStreak  int
	LessonsDone    int
	PerfectLessons int
	SkillLessons   map[string]int // skill code -> distinct done lesson nodes
}

// BadgeMetrics gathers everything the badge criteria can reference, via `q` so it
// reflects in-tx state when called from submit.
func (s *AnalyticsStore) BadgeMetrics(ctx context.Context, q Querier, userID string) (BadgeMetrics, error) {
	m := BadgeMetrics{SkillLessons: map[string]int{}}

	// Stats (may not exist yet -> zeros).
	err := q.QueryRow(ctx,
		`SELECT COALESCE(xp,0), COALESCE(longest_streak,0), COALESCE(streak,0)
		   FROM user_stats WHERE user_id = $1`, userID).
		Scan(&m.XP, &m.LongestStreak, &m.CurrentStreak)
	if err != nil && err != pgx.ErrNoRows {
		return m, err
	}

	// Perfect lessons: graded attempts scoring 100.
	if err := q.QueryRow(ctx,
		`SELECT COUNT(*) FROM user_attempts WHERE user_id = $1 AND score >= 100`, userID).
		Scan(&m.PerfectLessons); err != nil {
		return m, err
	}

	// Done lesson nodes per skill (+ total).
	rows, err := q.Query(ctx,
		`SELECT sk.code, COUNT(*)
		   FROM user_node_progress p
		   JOIN journey_nodes n ON n.id = p.node_id
		   JOIN skills sk ON sk.id = n.skill_id
		  WHERE p.user_id = $1 AND p.status = 'done' AND n.node_type = 'lesson'
		  GROUP BY sk.code`, userID)
	if err != nil {
		return m, err
	}
	defer rows.Close()
	for rows.Next() {
		var code string
		var n int
		if err := rows.Scan(&code, &n); err != nil {
			return m, err
		}
		m.SkillLessons[code] = n
		m.LessonsDone += n
	}
	return m, rows.Err()
}
