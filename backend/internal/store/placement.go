package store

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PlacementStore manages placement_tests. The full test (questions + correct
// answers) lives in payload (jsonb); the client never sees the answers.
type PlacementStore struct {
	db *pgxpool.Pool
}

func NewPlacementStore(db *pgxpool.Pool) *PlacementStore { return &PlacementStore{db: db} }

// PlacementRow is a stored placement test.
type PlacementRow struct {
	ID         string
	UserID     string
	Payload    []byte
	ResultBand *string
}

// Create inserts a new placement test with its server-side payload and returns its id.
func (s *PlacementStore) Create(ctx context.Context, userID string, payload []byte) (string, error) {
	var id string
	err := s.db.QueryRow(ctx,
		`INSERT INTO placement_tests (user_id, payload) VALUES ($1, $2::jsonb) RETURNING id`,
		userID, string(payload)).Scan(&id)
	return id, err
}

// Get returns a placement test scoped to its owner.
func (s *PlacementStore) Get(ctx context.Context, id, userID string) (*PlacementRow, error) {
	var r PlacementRow
	err := s.db.QueryRow(ctx,
		`SELECT id, user_id, payload, result_band FROM placement_tests WHERE id = $1 AND user_id = $2`,
		id, userID).Scan(&r.ID, &r.UserID, &r.Payload, &r.ResultBand)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &r, nil
}

// LatestUnsubmitted returns the user's most recent placement test that hasn't
// been graded yet (result_band IS NULL), or ErrNotFound if none.
func (s *PlacementStore) LatestUnsubmitted(ctx context.Context, userID string) (*PlacementRow, error) {
	var r PlacementRow
	err := s.db.QueryRow(ctx,
		`SELECT id, user_id, payload, result_band FROM placement_tests
		 WHERE user_id = $1 AND result_band IS NULL
		 ORDER BY created_at DESC LIMIT 1`, userID).
		Scan(&r.ID, &r.UserID, &r.Payload, &r.ResultBand)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &r, nil
}

// SetResult records the graded band + score.
func (s *PlacementStore) SetResult(ctx context.Context, id, resultBand string, score float64) error {
	tag, err := s.db.Exec(ctx,
		`UPDATE placement_tests SET result_band = $2, score = $3 WHERE id = $1`, id, resultBand, score)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
