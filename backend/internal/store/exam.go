package store

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ExamStore manages the mock-test item bank, stored as tagged rows on
// generated_contents (is_exam_item=true, part set). It reuses the content cache
// table rather than a separate table (see migration 000010).
type ExamStore struct {
	db *pgxpool.Pool
}

func NewExamStore(db *pgxpool.Pool) *ExamStore { return &ExamStore{db: db} }

// CountItems returns how many exam items exist for a (part, level_range).
func (s *ExamStore) CountItems(ctx context.Context, part int, levelRange string) (int, error) {
	var n int
	err := s.db.QueryRow(ctx,
		`SELECT count(*) FROM generated_contents
		 WHERE is_exam_item = true AND part = $1 AND level_range = $2`,
		int16(part), levelRange).Scan(&n)
	return n, err
}

// ExamItemParams is one exam item to store.
type ExamItemParams struct {
	CertificateID string
	SkillID       string
	LanguageID    string
	LevelRange    string
	Topic         string
	Part          int
	Content       []byte // jsonb (full item incl. answers — server-side only)
	ContentHash   string
	AudioURL      string
}

// InsertItem stores an exam item. It is IDEMPOTENT: a duplicate content_hash is
// skipped (inserted=false) rather than overwritten, so re-running the generator
// never double-counts inventory.
func (s *ExamStore) InsertItem(ctx context.Context, p ExamItemParams) (inserted bool, err error) {
	var audio any
	if p.AudioURL != "" {
		audio = p.AudioURL
	}
	var id string
	err = s.db.QueryRow(ctx,
		`INSERT INTO generated_contents
		   (certificate_id, skill_id, language_id, level_range, topic,
		    content, content_hash, audio_url, part, is_exam_item)
		 VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, true)
		 ON CONFLICT (content_hash) DO NOTHING
		 RETURNING id`,
		p.CertificateID, p.SkillID, p.LanguageID, p.LevelRange, p.Topic,
		string(p.Content), p.ContentHash, audio, int16(p.Part)).Scan(&id)
	if err == pgx.ErrNoRows {
		return false, nil // duplicate hash — already in the bank
	}
	if err != nil {
		return false, err
	}
	return true, nil
}
