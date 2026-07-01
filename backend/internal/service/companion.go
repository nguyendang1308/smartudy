package service

import (
	"context"
	"errors"
	"strings"

	"smartudy/backend/internal/store"
	"smartudy/backend/internal/tts"
)

// CompanionService backs the companion list + voice-preview endpoints and
// resolves the voice for a user's chosen companion (for real Listening audio).
type CompanionService struct {
	ref             *store.ReferenceStore
	profiles        *store.ProfileStore
	tts             *tts.Client
	previewSentence string
}

func NewCompanionService(ref *store.ReferenceStore, profiles *store.ProfileStore, ttsClient *tts.Client, previewSentence string) *CompanionService {
	if previewSentence == "" {
		previewSentence = "Hi! I'm {name}. Let's learn English together."
	}
	return &CompanionService{ref: ref, profiles: profiles, tts: ttsClient, previewSentence: previewSentence}
}

// List returns the public companion info for the chooser screen (no secrets —
// voice_profile is never included in store.Companion).
func (s *CompanionService) List(ctx context.Context) ([]store.Companion, error) {
	return s.ref.ListCompanions(ctx)
}

// PreviewVoice synthesizes the fixed sample sentence in the companion's voice
// and returns the audio bytes + content type (streamed to the FE to play).
func (s *CompanionService) PreviewVoice(ctx context.Context, slug string) (audio []byte, contentType string, err error) {
	c, vp, err := s.ref.GetCompanionBySlug(ctx, slug)
	if errors.Is(err, store.ErrNotFound) {
		return nil, "", ErrCompanionNotFound
	}
	if err != nil {
		return nil, "", err
	}
	if vp == nil {
		return nil, "", ErrVoiceNotConfigured
	}
	if !s.tts.Configured() {
		return nil, "", ErrTTSUnavailable
	}

	sentence := strings.ReplaceAll(s.previewSentence, "{name}", c.Name)
	audio, contentType, err = s.tts.Synthesize(ctx, sentence, vp.Voice, vp.Speed)
	if err != nil {
		// Transport/TTS failure (e.g. phonemizer error on British voices when
		// espeak-ng is missing on the TTS host) -> surface as TTS-unavailable.
		return nil, "", ErrTTSUnavailable
	}
	return audio, contentType, nil
	// NOTE: the sample line is fixed per companion, so it could be cached once via
	// tts.SynthesizeStore and served by URL instead of re-synthesized each call.
}

// VoiceForUser returns the voice profile of the companion the user has chosen
// (user_profiles.companion_id). Used by the real Listening pipeline later.
func (s *CompanionService) VoiceForUser(ctx context.Context, userID string) (*store.VoiceProfile, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if err != nil {
		return nil, err
	}
	if prof.CompanionID == nil {
		return nil, ErrCompanionNotFound
	}
	_, vp, err := s.ref.GetCompanionVoice(ctx, *prof.CompanionID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrCompanionNotFound
	}
	if err != nil {
		return nil, err
	}
	if vp == nil {
		return nil, ErrVoiceNotConfigured
	}
	return vp, nil
}
