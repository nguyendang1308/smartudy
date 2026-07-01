package service

import (
	"context"
	"errors"
	"fmt"

	"smartudy/backend/internal/store"
)

// JourneyNodeView is a node in the journey map (client shape).
type JourneyNodeView struct {
	NodeID    string `json:"node_id"`
	Title     string `json:"title"`
	Type      string `json:"type"`
	Skill     string `json:"skill"` // "reading" | "listening" | "" (checkpoint/boss/reward)
	Order     int    `json:"order"`
	Status    string `json:"status"`
	Stars     *int   `json:"stars"`
	IsCurrent bool   `json:"is_current"`
}

// ChapterView is a journey unit with its nodes (client shape).
type ChapterView struct {
	UnitID          string            `json:"unit_id"`
	Title           string            `json:"title"`
	LevelRange      string            `json:"level_range"`
	Order           int               `json:"order"`
	ChapterProgress string            `json:"chapter_progress"`
	Nodes           []JourneyNodeView `json:"nodes"`
}

// JourneyMapView is the GET /journey payload.
type JourneyMapView struct {
	Chapters      []ChapterView `json:"chapters"`
	CurrentNodeID *string       `json:"current_node_id"`
}

// NextLesson is the "Học tiếp" target on the home screen.
type NextLesson struct {
	NodeID  string `json:"node_id"`
	Title   string `json:"title"`
	Skill   string `json:"skill"`
	Chapter string `json:"chapter"`
	Label   string `json:"label"`
}

// JourneyService reads a user's journey + progress.
type JourneyService struct {
	profiles *store.ProfileStore
	journey  *store.JourneyStore
	ref      *store.ReferenceStore
}

func NewJourneyService(p *store.ProfileStore, j *store.JourneyStore, ref *store.ReferenceStore) *JourneyService {
	return &JourneyService{profiles: p, journey: j, ref: ref}
}

func (s *JourneyService) certID(ctx context.Context, userID string) (string, error) {
	prof, err := s.profiles.Get(ctx, userID)
	if errors.Is(err, store.ErrNotFound) {
		return "", ErrNoTarget
	}
	if err != nil {
		return "", err
	}
	if prof.TargetCertificateID == nil {
		return "", ErrNoTarget
	}
	return *prof.TargetCertificateID, nil
}

func nodeStatus(progress map[string]store.NodeProgress, nodeID string) (string, *int) {
	if p, ok := progress[nodeID]; ok {
		return p.Status, p.Stars
	}
	return "locked", nil
}

// pickCurrent returns the node id the user should resume at: the active node,
// else the first node that isn't done, else the last node. Empty if no nodes.
func pickCurrent(units []store.JourneyUnit, progress map[string]store.NodeProgress) string {
	var firstNotDone, last string
	for _, u := range units {
		for _, n := range u.Nodes {
			last = n.ID
			status, _ := nodeStatus(progress, n.ID)
			if status == "active" {
				return n.ID
			}
			if firstNotDone == "" && status != "done" {
				firstNotDone = n.ID
			}
		}
	}
	if firstNotDone != "" {
		return firstNotDone
	}
	return last
}

// Map builds the full journey map for the user.
func (s *JourneyService) Map(ctx context.Context, userID string) (*JourneyMapView, error) {
	certID, err := s.certID(ctx, userID)
	if err != nil {
		return nil, err
	}
	units, err := s.journey.ListUnits(ctx, certID)
	if err != nil {
		return nil, err
	}
	progress, err := s.journey.UserProgress(ctx, userID)
	if err != nil {
		return nil, err
	}
	currentID := pickCurrent(units, progress)

	// skill id -> code ("reading"/"listening") so the FE can pick the node icon.
	skills, err := s.ref.ListSkills(ctx, false)
	if err != nil {
		return nil, err
	}
	skillCode := make(map[string]string, len(skills))
	for _, sk := range skills {
		skillCode[sk.ID] = sk.Code
	}

	chapters := make([]ChapterView, 0, len(units))
	for _, u := range units {
		done := 0
		nodes := make([]JourneyNodeView, 0, len(u.Nodes))
		for _, n := range u.Nodes {
			status, stars := nodeStatus(progress, n.ID)
			if status == "done" {
				done++
			}
			skill := ""
			if n.SkillID != nil {
				skill = skillCode[*n.SkillID]
			}
			nodes = append(nodes, JourneyNodeView{
				NodeID:    n.ID,
				Title:     n.Title,
				Type:      n.NodeType,
				Skill:     skill,
				Order:     n.OrderIndex,
				Status:    status,
				Stars:     stars,
				IsCurrent: n.ID == currentID,
			})
		}
		lr := ""
		if u.LevelRange != nil {
			lr = *u.LevelRange
		}
		chapters = append(chapters, ChapterView{
			UnitID:          u.ID,
			Title:           u.Title,
			LevelRange:      lr,
			Order:           u.OrderIndex,
			ChapterProgress: fmt.Sprintf("%d/%d", done, len(u.Nodes)),
			Nodes:           nodes,
		})
	}

	var current *string
	if currentID != "" {
		current = &currentID
	}
	return &JourneyMapView{Chapters: chapters, CurrentNodeID: current}, nil
}

func nodeTypeLabel(t string) string {
	switch t {
	case "checkpoint":
		return "Ôn tập chương"
	case "boss":
		return "Thử thách chương"
	case "reward":
		return "Phần thưởng"
	default:
		return "Bài học"
	}
}

// Current resolves the user's next lesson (the "Học tiếp" target).
func (s *JourneyService) Current(ctx context.Context, userID string) (*NextLesson, error) {
	certID, err := s.certID(ctx, userID)
	if err != nil {
		return nil, err
	}
	units, err := s.journey.ListUnits(ctx, certID)
	if err != nil {
		return nil, err
	}
	if len(units) == 0 {
		return nil, nil
	}
	progress, err := s.journey.UserProgress(ctx, userID)
	if err != nil {
		return nil, err
	}
	currentID := pickCurrent(units, progress)
	if currentID == "" {
		return nil, nil
	}

	// skill id -> name (for display)
	skills, err := s.ref.ListSkills(ctx, false)
	if err != nil {
		return nil, err
	}
	skillName := make(map[string]string, len(skills))
	for _, sk := range skills {
		skillName[sk.ID] = sk.Name
	}

	for _, u := range units {
		for _, n := range u.Nodes {
			if n.ID != currentID {
				continue
			}
			skill := ""
			if n.SkillID != nil {
				skill = skillName[*n.SkillID]
			}
			return &NextLesson{
				NodeID:  n.ID,
				Title:   n.Title,
				Skill:   skill,
				Chapter: u.Title,
				Label:   nodeTypeLabel(n.NodeType),
			}, nil
		}
	}
	return nil, nil
}
