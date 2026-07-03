package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Node is a single journey_nodes row plus the owning unit's level_range (needed
// for content generation). ContentID is nil until content is generated/linked.
type Node struct {
	ID         string
	UnitID     string
	OrderIndex int
	SkillID    *string
	ContentID  *string
	NodeType   string
	Part       *int // 5|6 for grammar nodes, nil otherwise
	Title      string
	Topic      string
	// From the owning unit:
	UnitOrderIndex int
	CertificateID  string
	LevelRange     string
}

// LessonStore reads/writes the tables behind the learning loop: journey_nodes,
// generated_contents, user_node_progress, user_attempts, user_stats, user_quests.
// Read helpers run on the pool; the PART-2 mutations take a pgx.Tx so the whole
// submit is one atomic transaction.
type LessonStore struct {
	db *pgxpool.Pool
}

func NewLessonStore(db *pgxpool.Pool) *LessonStore { return &LessonStore{db: db} }

// Pool exposes the underlying pool so the service can begin a transaction.
func (s *LessonStore) Pool() *pgxpool.Pool { return s.db }

// GetNode returns a node with its owning unit's certificate + level_range.
func (s *LessonStore) GetNode(ctx context.Context, nodeID string) (*Node, error) {
	return scanNode(s.db.QueryRow(ctx, nodeSelect+` WHERE n.id = $1`, nodeID))
}

const nodeSelect = `
	SELECT n.id, n.unit_id, n.order_index, n.skill_id, n.content_id, n.node_type, n.part, n.title, COALESCE(n.topic, ''),
	       u.order_index, u.certificate_id, COALESCE(u.level_range, '')
	FROM journey_nodes n
	JOIN journey_units u ON u.id = n.unit_id`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanNode(row rowScanner) (*Node, error) {
	var n Node
	var part *int16
	err := row.Scan(&n.ID, &n.UnitID, &n.OrderIndex, &n.SkillID, &n.ContentID, &n.NodeType, &part, &n.Title, &n.Topic,
		&n.UnitOrderIndex, &n.CertificateID, &n.LevelRange)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if part != nil {
		v := int(*part)
		n.Part = &v
	}
	return &n, nil
}

// NodeProgressRow is one user_node_progress row.
type NodeProgressRow struct {
	Status      string
	Stars       *int
	Score       *float64
	CompletedAt *time.Time
}

// GetProgress returns the user's progress on a node, or ErrNotFound if there is
// no row (i.e. the node isn't part of the user's journey / not yet unlocked).
func (s *LessonStore) GetProgress(ctx context.Context, userID, nodeID string) (*NodeProgressRow, error) {
	return scanProgress(s.db.QueryRow(ctx,
		`SELECT status, stars, score, completed_at FROM user_node_progress
		 WHERE user_id = $1 AND node_id = $2`, userID, nodeID))
}

func scanProgress(row rowScanner) (*NodeProgressRow, error) {
	var p NodeProgressRow
	var stars *int16
	err := row.Scan(&p.Status, &stars, &p.Score, &p.CompletedAt)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if stars != nil {
		v := int(*stars)
		p.Stars = &v
	}
	return &p, nil
}

// LanguageIDByCode returns a language id by code (e.g. "en").
func (s *LessonStore) LanguageIDByCode(ctx context.Context, code string) (string, error) {
	var id string
	err := s.db.QueryRow(ctx, `SELECT id FROM languages WHERE code = $1`, code).Scan(&id)
	if err == pgx.ErrNoRows {
		return "", ErrNotFound
	}
	return id, err
}

// GetContent returns a generated_contents row's content jsonb + audio_url by id.
func (s *LessonStore) GetContent(ctx context.Context, contentID string) (content []byte, audioURL string, err error) {
	var au *string
	err = s.db.QueryRow(ctx,
		`SELECT content, audio_url FROM generated_contents WHERE id = $1`, contentID).
		Scan(&content, &au)
	if err == pgx.ErrNoRows {
		return nil, "", ErrNotFound
	}
	if au != nil {
		audioURL = *au
	}
	return content, audioURL, err
}

// UpsertContentParams is a new generated content payload to cache.
type UpsertContentParams struct {
	CertificateID string
	SkillID       string
	LanguageID    string
	LevelRange    string
	Topic         string
	Content       []byte // jsonb (includes answers/explanations — server-side only)
	ContentHash   string
	AudioURL      string
}

// UpsertContent inserts a generated_contents row, or REUSES the existing row
// when content_hash already exists (content cache). Returns the row id.
func (s *LessonStore) UpsertContent(ctx context.Context, p UpsertContentParams) (string, error) {
	var audio any
	if p.AudioURL != "" {
		audio = p.AudioURL
	}
	var id string
	// ON CONFLICT bumps updated_at and RETURNS the existing id (cache hit).
	err := s.db.QueryRow(ctx,
		`INSERT INTO generated_contents
		   (certificate_id, skill_id, language_id, level_range, topic, content, content_hash, audio_url)
		 VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
		 ON CONFLICT (content_hash) DO UPDATE SET updated_at = now()
		 RETURNING id`,
		p.CertificateID, p.SkillID, p.LanguageID, p.LevelRange, p.Topic,
		string(p.Content), p.ContentHash, audio).Scan(&id)
	return id, err
}

// LinkNodeContent sets journey_nodes.content_id (no-op if already set elsewhere).
func (s *LessonStore) LinkNodeContent(ctx context.Context, nodeID, contentID string) error {
	_, err := s.db.Exec(ctx,
		`UPDATE journey_nodes SET content_id = $2 WHERE id = $1`, nodeID, contentID)
	return err
}

// ---------------------------------------------------------------------------
// Transactional helpers for POST /submit (all run inside one pgx.Tx).
// ---------------------------------------------------------------------------

// LockProgress reads the user's progress row FOR UPDATE inside the tx. This row
// lock is the anti-double-submit / first-transition-to-done guard.
func (s *LessonStore) LockProgress(ctx context.Context, tx pgx.Tx, userID, nodeID string) (*NodeProgressRow, error) {
	return scanProgress(tx.QueryRow(ctx,
		`SELECT status, stars, score, completed_at FROM user_node_progress
		 WHERE user_id = $1 AND node_id = $2 FOR UPDATE`, userID, nodeID))
}

// InsertAttempt records a user_attempts row.
func (s *LessonStore) InsertAttempt(ctx context.Context, tx pgx.Tx, userID, contentID, nodeID string, answers []byte, correct, total int, score float64, durationSec int) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO user_attempts (user_id, content_id, node_id, answers, correct, total, score, duration_sec)
		 VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)`,
		userID, contentID, nodeID, string(answers), correct, total, score, durationSec)
	return err
}

// MarkDone sets the node 'done', raises (never lowers) best stars/score, and
// stamps completed_at on the first completion.
func (s *LessonStore) MarkDone(ctx context.Context, tx pgx.Tx, userID, nodeID string, stars int, score float64) error {
	_, err := tx.Exec(ctx,
		`UPDATE user_node_progress
		   SET status = 'done',
		       stars = GREATEST(COALESCE(stars, 0), $3),
		       score = GREATEST(COALESCE(score, 0), $4),
		       completed_at = COALESCE(completed_at, now())
		 WHERE user_id = $1 AND node_id = $2`,
		userID, nodeID, int16(stars), score)
	return err
}

// AllChapterLessonsDone reports whether every 'lesson'-type node in the given
// unit (chapter) is 'done' for the user. Used to gate boss unlocking: a boss
// becomes active only when all of its chapter's lessons are complete.
// checkpoint/boss/reward nodes are NOT counted as gating lessons.
func (s *LessonStore) AllChapterLessonsDone(ctx context.Context, tx pgx.Tx, userID, unitID string) (bool, error) {
	var pending int
	err := tx.QueryRow(ctx,
		`SELECT COUNT(*)
		   FROM journey_nodes n
		   LEFT JOIN user_node_progress p
		     ON p.node_id = n.id AND p.user_id = $1
		  WHERE n.unit_id = $2
		    AND n.node_type = 'lesson'
		    AND COALESCE(p.status, 'locked') <> 'done'`,
		userID, unitID).Scan(&pending)
	if err != nil {
		return false, err
	}
	return pending == 0, nil
}

// UnlockNode flips a 'locked' progress row to 'active' (creating it if missing).
// No-op if the row is already active/done.
func (s *LessonStore) UnlockNode(ctx context.Context, tx pgx.Tx, userID, nodeID string) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO user_node_progress (user_id, node_id, status) VALUES ($1, $2, 'active')
		 ON CONFLICT (user_id, node_id) DO UPDATE SET status = 'active'
		 WHERE user_node_progress.status = 'locked'`,
		userID, nodeID)
	return err
}

// StatsRow is the subset of user_stats the reward logic needs.
type StatsRow struct {
	XP             int
	Level          int
	Streak         int
	LongestStreak  int
	LastActiveDate *time.Time
}

// LockStats reads (and creates if missing) the user_stats row FOR UPDATE.
func (s *LessonStore) LockStats(ctx context.Context, tx pgx.Tx, userID string) (*StatsRow, error) {
	// Ensure a row exists, then lock it.
	if _, err := tx.Exec(ctx,
		`INSERT INTO user_stats (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, userID); err != nil {
		return nil, err
	}
	var st StatsRow
	err := tx.QueryRow(ctx,
		`SELECT xp, level, streak, longest_streak, last_active_date
		 FROM user_stats WHERE user_id = $1 FOR UPDATE`, userID).
		Scan(&st.XP, &st.Level, &st.Streak, &st.LongestStreak, &st.LastActiveDate)
	if err != nil {
		return nil, err
	}
	return &st, nil
}

// SaveStats writes xp/level/streak/longest_streak/last_active_date back.
func (s *LessonStore) SaveStats(ctx context.Context, tx pgx.Tx, userID string, xp, level, streak, longest int, day time.Time) error {
	_, err := tx.Exec(ctx,
		`UPDATE user_stats
		   SET xp = $2, level = $3, streak = $4, longest_streak = $5, last_active_date = $6, updated_at = now()
		 WHERE user_id = $1`,
		userID, xp, level, streak, longest, day)
	return err
}

// QuestRow is an active quest joined to the user's daily instance.
type QuestRow struct {
	UserQuestID string
	QuestID     string
	Code        string
	Title       string
	Target      int
	RewardXP    int
	Progress    int
	Completed   bool
}

// EnsureDailyTx lazily materializes today's user_quests rows inside the tx.
func (s *LessonStore) EnsureDailyTx(ctx context.Context, tx pgx.Tx, userID string, day time.Time) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO user_quests (user_id, quest_id, for_date)
		 SELECT $1, id, $2 FROM quests WHERE active = true
		 ON CONFLICT (user_id, quest_id, for_date) DO NOTHING`,
		userID, day)
	return err
}

// LockDailyQuests returns the user's active quests for the day, locking the
// user_quests rows FOR UPDATE so concurrent submits can't double-count.
func (s *LessonStore) LockDailyQuests(ctx context.Context, tx pgx.Tx, userID string, day time.Time) ([]QuestRow, error) {
	rows, err := tx.Query(ctx,
		`SELECT uq.id, q.id, q.code, q.title, COALESCE(q.target,0), COALESCE(q.reward_xp,0),
		        uq.progress, uq.completed
		 FROM user_quests uq
		 JOIN quests q ON q.id = uq.quest_id
		 WHERE uq.user_id = $1 AND uq.for_date = $2 AND q.active = true
		 ORDER BY q.code
		 FOR UPDATE OF uq`,
		userID, day)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []QuestRow
	for rows.Next() {
		var q QuestRow
		if err := rows.Scan(&q.UserQuestID, &q.QuestID, &q.Code, &q.Title, &q.Target, &q.RewardXP, &q.Progress, &q.Completed); err != nil {
			return nil, err
		}
		out = append(out, q)
	}
	return out, rows.Err()
}

// SaveQuest persists a user_quests row's progress + completed flag.
func (s *LessonStore) SaveQuest(ctx context.Context, tx pgx.Tx, userQuestID string, progress int, completed bool) error {
	_, err := tx.Exec(ctx,
		`UPDATE user_quests SET progress = $2, completed = $3, updated_at = now() WHERE id = $1`,
		userQuestID, progress, completed)
	return err
}
