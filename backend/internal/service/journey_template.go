package service

import (
	"context"
	"fmt"

	"smartudy/backend/internal/journey"
	"smartudy/backend/internal/store"
)

// bandInfoByRange resolves a "min-max" range string to full band info.
func (s *OnboardingService) bandInfoByRange(ctx context.Context, rangeStr string) (BandInfo, error) {
	var min, max int
	if _, err := fmt.Sscanf(rangeStr, "%d-%d", &min, &max); err != nil {
		return BandInfo{}, err
	}
	b, err := s.ref.GetBandByMinMax(ctx, min, max)
	if err != nil {
		return BandInfo{}, err
	}
	info := BandInfo{LevelCode: b.LevelCode, Range: rangeStr}
	if b.Label != nil {
		info.Label = *b.Label
	}
	if b.CEFR != nil {
		info.CEFR = *b.CEFR
	}
	return info, nil
}

// buildBandUnits converts the structured journey TEMPLATE for a band into
// store.UnitTemplate rows ready to materialize. Skill codes from the template
// are resolved to skill ids via skillIDByCode; reward/checkpoint/boss nodes
// carry no skill. Each node also carries its chapter theme as `topic`, which the
// lesson flow uses as the ai-service generation topic. levelRange is stamped on
// every unit (the band's "min-max"). All structure/tuning lives in package
// internal/journey — this function is pure glue.
func buildBandUnits(band, levelRange string, skillIDByCode map[string]string) []store.UnitTemplate {
	tmpl := journey.TemplateForBand(band)
	skillAt := func(code string) *string {
		if code == "" {
			return nil
		}
		if id, ok := skillIDByCode[code]; ok {
			return &id
		}
		return nil // skill not active/seeded -> leave null (lesson flow guards on it)
	}

	units := make([]store.UnitTemplate, 0, len(tmpl.Chapters))
	for _, ch := range tmpl.Chapters {
		u := store.UnitTemplate{OrderIndex: ch.OrderIndex, Title: ch.Title, LevelRange: levelRange}
		for _, n := range ch.Nodes {
			var part *int
			if n.Part != 0 {
				p := n.Part
				part = &p
			}
			u.Nodes = append(u.Nodes, store.NodeTemplate{
				OrderIndex: n.OrderIndex,
				SkillID:    skillAt(n.SkillCode),
				NodeType:   n.NodeType,
				Part:       part,
				Title:      n.Title,
				Topic:      n.Topic,
			})
		}
		units = append(units, u)
	}
	return units
}

// BuildJourneyForBand materializes the structured journey for the user's placed
// band and seeds their per-node progress (first node active, rest locked).
// Idempotent: the journey is created once per certificate (guarded by ListUnits)
// and InitUserProgress only inserts missing rows, so a re-run never duplicates a
// journey or resets real progress. Returns the first node. Replaces the old
// minimal builder.
func (s *OnboardingService) BuildJourneyForBand(ctx context.Context, userID, certID, bandRange string) (NodeInfo, error) {
	units, err := s.journey.ListUnits(ctx, certID)
	if err != nil {
		return NodeInfo{}, err
	}
	if len(units) == 0 {
		// Resolve the band label/level_code from the placed score range.
		bandKey := bandRange
		if info, err := s.bandInfoByRange(ctx, bandRange); err == nil && info.LevelCode != "" {
			bandKey = info.LevelCode
		}

		skills, err := s.ref.ListSkills(ctx, true)
		if err != nil {
			return NodeInfo{}, err
		}
		skillIDByCode := make(map[string]string, len(skills))
		for _, sk := range skills {
			skillIDByCode[sk.Code] = sk.ID
		}

		if err := s.journey.CreateJourney(ctx, certID, buildBandUnits(bandKey, bandRange, skillIDByCode)); err != nil {
			return NodeInfo{}, err
		}
		units, err = s.journey.ListUnits(ctx, certID)
		if err != nil {
			return NodeInfo{}, err
		}
	}

	var nodeIDs []string
	var first *store.JourneyNode
	for ui := range units {
		for ni := range units[ui].Nodes {
			n := units[ui].Nodes[ni]
			nodeIDs = append(nodeIDs, n.ID)
			if first == nil {
				first = &n
			}
		}
	}
	if first == nil {
		return NodeInfo{}, fmt.Errorf("journey has no nodes")
	}
	if err := s.journey.InitUserProgress(ctx, userID, nodeIDs, first.ID); err != nil {
		return NodeInfo{}, err
	}
	return NodeInfo{ID: first.ID, Title: first.Title, NodeType: first.NodeType}, nil
}
