package service

import (
	"context"
	"errors"

	"smartudy/backend/internal/store"
)

// ProfileService backs the user-editable profile settings (Profile screen).
type ProfileService struct {
	profiles *store.ProfileStore
}

func NewProfileService(p *store.ProfileStore) *ProfileService {
	return &ProfileService{profiles: p}
}

// daily-goal bounds (minutes). Keeps a stray client value from persisting.
const (
	minDailyGoal = 1
	maxDailyGoal = 240
)

// SetDailyGoal validates + persists the user's daily study-time goal.
func (s *ProfileService) SetDailyGoal(ctx context.Context, userID string, minutes int) error {
	if minutes < minDailyGoal || minutes > maxDailyGoal {
		return ErrInvalidInput
	}
	if err := s.profiles.SetDailyGoal(ctx, userID, minutes); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return ErrNoTarget
		}
		return err
	}
	return nil
}
