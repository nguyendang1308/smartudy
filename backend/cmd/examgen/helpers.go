package main

import (
	"context"
	"fmt"
	"strconv"

	"smartudy/backend/internal/exam"
	"smartudy/backend/internal/store"
)

// certificateID resolves the TOEIC certificate id.
func certificateID(ctx context.Context, ref *store.ReferenceStore) (string, error) {
	certs, err := ref.ListCertificates(ctx)
	if err != nil {
		return "", err
	}
	for _, c := range certs {
		if c.Code == certCode {
			return c.ID, nil
		}
	}
	return "", fmt.Errorf("certificate %q not found", certCode)
}

// skillMap builds a code -> id map of all skills.
func skillMap(ctx context.Context, ref *store.ReferenceStore) (map[string]string, error) {
	skills, err := ref.ListSkills(ctx, false)
	if err != nil {
		return nil, err
	}
	m := make(map[string]string, len(skills))
	for _, s := range skills {
		m[s.Code] = s.ID
	}
	return m, nil
}

// resolveBands returns the target bands ("all" -> every band, else one level_code).
func resolveBands(ctx context.Context, ref *store.ReferenceStore, sel string) ([]store.Band, error) {
	if sel == "all" || sel == "" {
		return ref.ListBands(ctx)
	}
	b, err := ref.GetBandByLevelCode(ctx, sel)
	if err != nil {
		return nil, fmt.Errorf("band %q: %w", sel, err)
	}
	return []store.Band{*b}, nil
}

// resolveParts returns the enabled blueprint parts to build ("all" -> every
// enabled part, else the single requested part — which must be enabled).
func resolveParts(sel string) ([]exam.Part, error) {
	enabled := exam.EnabledParts(exam.PresetFull)
	if sel == "all" || sel == "" {
		return enabled, nil
	}
	n, err := strconv.Atoi(sel)
	if err != nil {
		return nil, fmt.Errorf("invalid part %q", sel)
	}
	for _, p := range enabled {
		if p.PartNo == n {
			return []exam.Part{p}, nil
		}
	}
	return nil, fmt.Errorf("part %d is not an enabled blueprint part", n)
}

// levelRange formats a band as the "min-max" string used in generated_contents.
func levelRange(b store.Band) string {
	return fmt.Sprintf("%d-%d", b.MinScore, b.MaxScore)
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
