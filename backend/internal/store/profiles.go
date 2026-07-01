package store

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Profile mirrors a row in user_profiles.
type Profile struct {
	UserID              string
	TargetLanguageID    *string
	TargetCertificateID *string
	CertMode            int
	CurrentBand         *string
	CompanionID         *string
	NativeLang          string
	Onboarded           bool
	DailyGoalMin        int
}

// SelfAssessment is a (skill, score) self-rating.
type SelfAssessment struct {
	SkillID string `json:"skill_id"`
	Score   int    `json:"score"`
}

// ProfileStore manages user_profiles, self_assessments, and user_stats.
type ProfileStore struct {
	db *pgxpool.Pool
}

func NewProfileStore(db *pgxpool.Pool) *ProfileStore { return &ProfileStore{db: db} }

// Get returns the profile for a user, or ErrNotFound if none exists yet.
func (s *ProfileStore) Get(ctx context.Context, userID string) (*Profile, error) {
	var p Profile
	err := s.db.QueryRow(ctx,
		`SELECT user_id, target_language_id, target_certificate_id, cert_mode,
		        current_band, companion_id, native_lang, onboarded, daily_goal_min
		 FROM user_profiles WHERE user_id = $1`, userID).
		Scan(&p.UserID, &p.TargetLanguageID, &p.TargetCertificateID, &p.CertMode,
			&p.CurrentBand, &p.CompanionID, &p.NativeLang, &p.Onboarded, &p.DailyGoalMin)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// UpsertTarget creates or updates the user's target certificate/language + mode.
func (s *ProfileStore) UpsertTarget(ctx context.Context, userID, certificateID, languageID string, certMode int) error {
	_, err := s.db.Exec(ctx,
		`INSERT INTO user_profiles (user_id, target_certificate_id, target_language_id, cert_mode)
		 VALUES ($1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE
		   SET target_certificate_id = EXCLUDED.target_certificate_id,
		       target_language_id     = EXCLUDED.target_language_id,
		       cert_mode              = EXCLUDED.cert_mode,
		       updated_at             = now()`,
		userID, certificateID, languageID, certMode)
	return err
}

// SetCurrentBand updates the user's placed band ("min-max").
func (s *ProfileStore) SetCurrentBand(ctx context.Context, userID, band string) error {
	tag, err := s.db.Exec(ctx,
		`UPDATE user_profiles SET current_band = $2, updated_at = now() WHERE user_id = $1`, userID, band)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// SetCompanion sets the chosen AI companion.
func (s *ProfileStore) SetCompanion(ctx context.Context, userID, companionID string) error {
	tag, err := s.db.Exec(ctx,
		`UPDATE user_profiles SET companion_id = $2, updated_at = now() WHERE user_id = $1`, userID, companionID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// SetDailyGoal updates the user's daily study-time goal (minutes).
func (s *ProfileStore) SetDailyGoal(ctx context.Context, userID string, minutes int) error {
	tag, err := s.db.Exec(ctx,
		`UPDATE user_profiles SET daily_goal_min = $2, updated_at = now() WHERE user_id = $1`, userID, minutes)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// SetOnboarded marks onboarding complete.
func (s *ProfileStore) SetOnboarded(ctx context.Context, userID string) error {
	tag, err := s.db.Exec(ctx,
		`UPDATE user_profiles SET onboarded = true, updated_at = now() WHERE user_id = $1`, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ReplaceSelfAssessments idempotently sets the user's self-ratings (delete + insert in a tx).
func (s *ProfileStore) ReplaceSelfAssessments(ctx context.Context, userID string, items []SelfAssessment) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM self_assessments WHERE user_id = $1`, userID); err != nil {
		return err
	}
	for _, it := range items {
		if _, err := tx.Exec(ctx,
			`INSERT INTO self_assessments (user_id, skill_id, score) VALUES ($1, $2, $3)`,
			userID, it.SkillID, it.Score); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// MaxSelfScore returns the highest self-rating and whether any exist.
func (s *ProfileStore) MaxSelfScore(ctx context.Context, userID string) (int, bool, error) {
	var max *int
	if err := s.db.QueryRow(ctx,
		`SELECT max(score) FROM self_assessments WHERE user_id = $1`, userID).Scan(&max); err != nil {
		return 0, false, err
	}
	if max == nil {
		return 0, false, nil
	}
	return *max, true, nil
}

// ListSelfAssessments returns the user's self-ratings (skill_id + score).
func (s *ProfileStore) ListSelfAssessments(ctx context.Context, userID string) ([]SelfAssessment, error) {
	rows, err := s.db.Query(ctx,
		`SELECT skill_id, score FROM self_assessments WHERE user_id = $1 ORDER BY created_at`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []SelfAssessment
	for rows.Next() {
		var a SelfAssessment
		if err := rows.Scan(&a.SkillID, &a.Score); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// InitStats creates the user's stats row (xp=0, level=1, streak=0) if absent.
func (s *ProfileStore) InitStats(ctx context.Context, userID string) error {
	_, err := s.db.Exec(ctx,
		`INSERT INTO user_stats (user_id, xp, level, streak) VALUES ($1, 0, 1, 0)
		 ON CONFLICT (user_id) DO NOTHING`, userID)
	return err
}
