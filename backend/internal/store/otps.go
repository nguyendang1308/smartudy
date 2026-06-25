package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// EmailOTP mirrors a row in the email_otps table. The raw code is never
// stored — only CodeHash.
type EmailOTP struct {
	ID         string
	UserID     string
	CodeHash   string
	Purpose    string
	ExpiresAt  time.Time
	ConsumedAt *time.Time
	Attempts   int
	CreatedAt  time.Time
}

// OTPStore provides access to the email_otps table.
type OTPStore struct {
	db *pgxpool.Pool
}

func NewOTPStore(db *pgxpool.Pool) *OTPStore { return &OTPStore{db: db} }

const otpColumns = `id, user_id, code_hash, purpose, expires_at, consumed_at, attempts, created_at`

func scanOTP(row pgx.Row) (*EmailOTP, error) {
	var o EmailOTP
	err := row.Scan(
		&o.ID, &o.UserID, &o.CodeHash, &o.Purpose,
		&o.ExpiresAt, &o.ConsumedAt, &o.Attempts, &o.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &o, nil
}

// Create inserts a new OTP record.
func (s *OTPStore) Create(ctx context.Context, userID, codeHash, purpose string, expiresAt time.Time) (*EmailOTP, error) {
	row := s.db.QueryRow(ctx,
		`INSERT INTO email_otps (user_id, code_hash, purpose, expires_at)
		 VALUES ($1, $2, $3, $4)
		 RETURNING `+otpColumns,
		userID, codeHash, purpose, expiresAt,
	)
	return scanOTP(row)
}

// LatestLive returns the most recent non-consumed OTP for a user+purpose,
// regardless of expiry (the caller decides what to do with an expired one).
func (s *OTPStore) LatestLive(ctx context.Context, userID, purpose string) (*EmailOTP, error) {
	row := s.db.QueryRow(ctx,
		`SELECT `+otpColumns+`
		 FROM email_otps
		 WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
		 ORDER BY created_at DESC
		 LIMIT 1`,
		userID, purpose,
	)
	return scanOTP(row)
}

// IncrementAttempts bumps the attempt counter and returns the new value.
func (s *OTPStore) IncrementAttempts(ctx context.Context, id string) (int, error) {
	var attempts int
	err := s.db.QueryRow(ctx,
		`UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts`,
		id,
	).Scan(&attempts)
	return attempts, err
}

// Consume marks an OTP as used.
func (s *OTPStore) Consume(ctx context.Context, id string) error {
	_, err := s.db.Exec(ctx, `UPDATE email_otps SET consumed_at = now() WHERE id = $1`, id)
	return err
}

// InvalidateLive consumes any outstanding live OTPs for a user+purpose so a
// freshly-issued code is the only valid one.
func (s *OTPStore) InvalidateLive(ctx context.Context, userID, purpose string) error {
	_, err := s.db.Exec(ctx,
		`UPDATE email_otps SET consumed_at = now()
		 WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
		userID, purpose,
	)
	return err
}

// CountSince returns how many OTPs were created for a user+purpose since `since`
// (used for the per-hour resend ceiling as a DB-backed backstop to Redis).
func (s *OTPStore) CountSince(ctx context.Context, userID, purpose string, since time.Time) (int, error) {
	var n int
	err := s.db.QueryRow(ctx,
		`SELECT count(*) FROM email_otps
		 WHERE user_id = $1 AND purpose = $2 AND created_at >= $3`,
		userID, purpose, since,
	).Scan(&n)
	return n, err
}
