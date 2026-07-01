package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrNotFound is returned when a row lookup yields nothing.
var ErrNotFound = errors.New("not found")

// User mirrors a row in the users table.
type User struct {
	ID              string
	Email           string
	PasswordHash    *string
	Name            string
	AvatarURL       *string
	EmailVerified   bool
	EmailVerifiedAt *time.Time
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// UserStore provides access to the users table.
type UserStore struct {
	db *pgxpool.Pool
}

func NewUserStore(db *pgxpool.Pool) *UserStore { return &UserStore{db: db} }

const userColumns = `id, email, password_hash, name, avatar_url, email_verified, email_verified_at, created_at, updated_at`

func scanUser(row pgx.Row) (*User, error) {
	var u User
	err := row.Scan(
		&u.ID, &u.Email, &u.PasswordHash, &u.Name, &u.AvatarURL,
		&u.EmailVerified, &u.EmailVerifiedAt, &u.CreatedAt, &u.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// FindByEmail returns the user with the given email (citext, case-insensitive).
func (s *UserStore) FindByEmail(ctx context.Context, email string) (*User, error) {
	row := s.db.QueryRow(ctx, `SELECT `+userColumns+` FROM users WHERE email = $1`, email)
	return scanUser(row)
}

// Create inserts a new (unverified) user and returns it.
func (s *UserStore) Create(ctx context.Context, email, passwordHash, name string) (*User, error) {
	row := s.db.QueryRow(ctx,
		`INSERT INTO users (email, password_hash, name)
		 VALUES ($1, $2, $3)
		 RETURNING `+userColumns,
		email, passwordHash, name,
	)
	return scanUser(row)
}

// Exists reports whether a user row with the given id is present. Used by auth
// middleware to reject tokens for users that no longer exist (e.g. after a DB
// reset), so a stale JWT logs out instead of looking authenticated.
func (s *UserStore) Exists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.db.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE id = $1)`, id).Scan(&exists)
	return exists, err
}

// MarkEmailVerified flips email_verified to true and stamps the time.
func (s *UserStore) MarkEmailVerified(ctx context.Context, userID string) error {
	_, err := s.db.Exec(ctx,
		`UPDATE users SET email_verified = true, email_verified_at = now() WHERE id = $1`,
		userID,
	)
	return err
}
