package store

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Certificate is a row in certificates.
type Certificate struct {
	ID         string `json:"id"`
	Code       string `json:"code"`
	Name       string `json:"name"`
	LanguageID string `json:"language_id"`
}

// Skill is a row in skills.
type Skill struct {
	ID     string `json:"id"`
	Code   string `json:"code"`
	Name   string `json:"name"`
	Active bool   `json:"active"`
}

// Companion is a row in ai_companions (the public fields onboarding needs).
// voice_profile is intentionally NOT here so it never leaks via JSON responses;
// read it via the *Voice lookups below.
type Companion struct {
	ID        string  `json:"id"`
	Slug      string  `json:"slug"`
	Name      string  `json:"name"`
	Persona   *string `json:"persona"`
	AvatarURL *string `json:"avatar_url"`
	SortOrder int     `json:"sort_order"`
}

// VoiceProfile is the parsed ai_companions.voice_profile jsonb
// ({engine, voice, lang, speed}). Speed defaults to 1.0 when missing.
type VoiceProfile struct {
	Engine string  `json:"engine"`
	Voice  string  `json:"voice"`
	Lang   string  `json:"lang"`
	Speed  float64 `json:"speed"`
}

// parseVoiceProfile turns the jsonb column into a *VoiceProfile, returning nil
// for NULL / empty / "{}" / unparseable / voiceless values (i.e. "not seeded").
func parseVoiceProfile(raw []byte) *VoiceProfile {
	if len(raw) == 0 {
		return nil
	}
	var vp VoiceProfile
	if err := json.Unmarshal(raw, &vp); err != nil {
		return nil
	}
	if vp.Voice == "" {
		return nil
	}
	if vp.Speed == 0 {
		vp.Speed = 1.0
	}
	return &vp
}

// Band is a row in toeic_bands.
type Band struct {
	ID        string
	MinScore  int
	MaxScore  int
	LevelCode string
	CEFR      *string
	Label     *string
}

// ReferenceStore reads the lookup tables (certificates, skills, companions, bands).
type ReferenceStore struct {
	db *pgxpool.Pool
}

func NewReferenceStore(db *pgxpool.Pool) *ReferenceStore { return &ReferenceStore{db: db} }

func (s *ReferenceStore) ListCertificates(ctx context.Context) ([]Certificate, error) {
	rows, err := s.db.Query(ctx, `SELECT id, code, name, language_id FROM certificates ORDER BY code`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Certificate
	for rows.Next() {
		var c Certificate
		if err := rows.Scan(&c.ID, &c.Code, &c.Name, &c.LanguageID); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *ReferenceStore) GetCertificate(ctx context.Context, id string) (*Certificate, error) {
	var c Certificate
	err := s.db.QueryRow(ctx, `SELECT id, code, name, language_id FROM certificates WHERE id = $1`, id).
		Scan(&c.ID, &c.Code, &c.Name, &c.LanguageID)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// ListSkills returns skills; when activeOnly is true only active ones.
func (s *ReferenceStore) ListSkills(ctx context.Context, activeOnly bool) ([]Skill, error) {
	q := `SELECT id, code, name, active FROM skills`
	if activeOnly {
		q += ` WHERE active = true`
	}
	q += ` ORDER BY code`
	rows, err := s.db.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Skill
	for rows.Next() {
		var sk Skill
		if err := rows.Scan(&sk.ID, &sk.Code, &sk.Name, &sk.Active); err != nil {
			return nil, err
		}
		out = append(out, sk)
	}
	return out, rows.Err()
}

func (s *ReferenceStore) GetSkill(ctx context.Context, id string) (*Skill, error) {
	var sk Skill
	err := s.db.QueryRow(ctx, `SELECT id, code, name, active FROM skills WHERE id = $1`, id).
		Scan(&sk.ID, &sk.Code, &sk.Name, &sk.Active)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &sk, nil
}

func (s *ReferenceStore) ListCompanions(ctx context.Context) ([]Companion, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id, slug, name, persona, avatar_url, sort_order FROM ai_companions ORDER BY sort_order, name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Companion
	for rows.Next() {
		var c Companion
		if err := rows.Scan(&c.ID, &c.Slug, &c.Name, &c.Persona, &c.AvatarURL, &c.SortOrder); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (s *ReferenceStore) GetCompanion(ctx context.Context, id string) (*Companion, error) {
	var c Companion
	err := s.db.QueryRow(ctx,
		`SELECT id, slug, name, persona, avatar_url, sort_order FROM ai_companions WHERE id = $1`, id).
		Scan(&c.ID, &c.Slug, &c.Name, &c.Persona, &c.AvatarURL, &c.SortOrder)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// GetCompanionBySlug returns a companion + its parsed voice profile (nil if the
// voice hasn't been seeded) by slug.
func (s *ReferenceStore) GetCompanionBySlug(ctx context.Context, slug string) (*Companion, *VoiceProfile, error) {
	return s.companionWithVoice(ctx, `WHERE slug = $1`, slug)
}

// GetCompanionVoice returns a companion + its parsed voice profile by id.
func (s *ReferenceStore) GetCompanionVoice(ctx context.Context, id string) (*Companion, *VoiceProfile, error) {
	return s.companionWithVoice(ctx, `WHERE id = $1`, id)
}

func (s *ReferenceStore) companionWithVoice(ctx context.Context, where, arg string) (*Companion, *VoiceProfile, error) {
	var c Companion
	var vpRaw []byte
	err := s.db.QueryRow(ctx,
		`SELECT id, slug, name, persona, avatar_url, sort_order, voice_profile FROM ai_companions `+where, arg).
		Scan(&c.ID, &c.Slug, &c.Name, &c.Persona, &c.AvatarURL, &c.SortOrder, &vpRaw)
	if err == pgx.ErrNoRows {
		return nil, nil, ErrNotFound
	}
	if err != nil {
		return nil, nil, err
	}
	return &c, parseVoiceProfile(vpRaw), nil
}

// GetBandByMinMax looks up a band by its exact score range.
func (s *ReferenceStore) GetBandByMinMax(ctx context.Context, min, max int) (*Band, error) {
	var b Band
	err := s.db.QueryRow(ctx,
		`SELECT id, min_score, max_score, level_code, cefr, label FROM toeic_bands WHERE min_score = $1 AND max_score = $2`, min, max).
		Scan(&b.ID, &b.MinScore, &b.MaxScore, &b.LevelCode, &b.CEFR, &b.Label)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &b, nil
}

// ListBands returns all TOEIC bands ordered by ascending score.
func (s *ReferenceStore) ListBands(ctx context.Context) ([]Band, error) {
	rows, err := s.db.Query(ctx,
		`SELECT id, min_score, max_score, level_code, cefr, label FROM toeic_bands ORDER BY min_score`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Band
	for rows.Next() {
		var b Band
		if err := rows.Scan(&b.ID, &b.MinScore, &b.MaxScore, &b.LevelCode, &b.CEFR, &b.Label); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (s *ReferenceStore) GetBandByLevelCode(ctx context.Context, code string) (*Band, error) {
	var b Band
	err := s.db.QueryRow(ctx,
		`SELECT id, min_score, max_score, level_code, cefr, label FROM toeic_bands WHERE level_code = $1`, code).
		Scan(&b.ID, &b.MinScore, &b.MaxScore, &b.LevelCode, &b.CEFR, &b.Label)
	if err == pgx.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &b, nil
}
