package service

import (
	"context"
	"fmt"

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

// buildJourneyTemplate produces the initial journey scaffold: 3 short units of
// lesson nodes (skills assigned round-robin from the active skills) plus a
// checkpoint/boss capstone each. Content is attached later by the lesson flow.
func buildJourneyTemplate(levelRange string, skills []store.Skill) []store.UnitTemplate {
	skillAt := func(i int) *string {
		if len(skills) == 0 {
			return nil
		}
		id := skills[i%len(skills)].ID
		return &id
	}

	type unitSpec struct {
		title   string
		lessons []string
		cap     string // capstone node type: checkpoint | boss
		capName string
	}
	specs := []unitSpec{
		{title: "Khởi động", lessons: []string{"Từ vựng nền tảng", "Ngữ pháp cơ bản", "Nghe hiểu", "Đọc hiểu"}, cap: "checkpoint", capName: "Ôn tập chương"},
		{title: "Nền tảng", lessons: []string{"Từ vựng chủ đề", "Ngữ pháp ứng dụng", "Nghe hội thoại", "Đọc đoạn văn"}, cap: "boss", capName: "Thử thách chương"},
		{title: "Tăng tốc", lessons: []string{"Từ vựng nâng cao", "Cấu trúc câu", "Nghe bài giảng", "Đọc hiểu nâng cao"}, cap: "boss", capName: "Thử thách chương"},
	}

	var units []store.UnitTemplate
	skillCursor := 0
	for ui, sp := range specs {
		u := store.UnitTemplate{OrderIndex: ui + 1, Title: sp.title, LevelRange: levelRange}
		order := 1
		for _, title := range sp.lessons {
			u.Nodes = append(u.Nodes, store.NodeTemplate{
				OrderIndex: order, SkillID: skillAt(skillCursor), NodeType: "lesson", Title: title,
			})
			order++
			skillCursor++
		}
		u.Nodes = append(u.Nodes, store.NodeTemplate{OrderIndex: order, SkillID: nil, NodeType: sp.cap, Title: sp.capName})
		units = append(units, u)
	}
	return units
}

// scaffoldJourney ensures the certificate has a journey (idempotent at the
// certificate level), then seeds the user's per-node progress with the first
// node active. Returns the first node.
func (s *OnboardingService) scaffoldJourney(ctx context.Context, userID, certID, bandRange string) (NodeInfo, error) {
	units, err := s.journey.ListUnits(ctx, certID)
	if err != nil {
		return NodeInfo{}, err
	}
	if len(units) == 0 {
		skills, err := s.ref.ListSkills(ctx, true)
		if err != nil {
			return NodeInfo{}, err
		}
		if err := s.journey.CreateJourney(ctx, certID, buildJourneyTemplate(bandRange, skills)); err != nil {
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
