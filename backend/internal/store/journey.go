package store

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// NodeTemplate / UnitTemplate describe a journey scaffold to materialize.
type NodeTemplate struct {
	OrderIndex int
	SkillID    *string
	NodeType   string // lesson | checkpoint | boss | reward
	Part       *int   // 5|6 for grammar nodes, nil otherwise
	Title      string
	Topic      string // chapter theme; stored so the lesson flow can use it as the generation topic
}

type UnitTemplate struct {
	OrderIndex int
	Title      string
	LevelRange string
	Nodes      []NodeTemplate
}

// JourneyNode / JourneyUnit are materialized rows.
type JourneyNode struct {
	ID         string
	UnitID     string
	OrderIndex int
	SkillID    *string
	NodeType   string
	Part       *int // 5|6 for grammar nodes, nil otherwise
	Title      string
	Topic      string
}

type JourneyUnit struct {
	ID            string
	CertificateID string
	OrderIndex    int
	Title         string
	LevelRange    *string
	Nodes         []JourneyNode
}

// JourneyStore manages journey_units, journey_nodes, and user_node_progress.
type JourneyStore struct {
	db *pgxpool.Pool
}

func NewJourneyStore(db *pgxpool.Pool) *JourneyStore { return &JourneyStore{db: db} }

// ListUnits returns the certificate's units with their nodes, ordered.
func (s *JourneyStore) ListUnits(ctx context.Context, certID string) ([]JourneyUnit, error) {
	uRows, err := s.db.Query(ctx,
		`SELECT id, certificate_id, order_index, title, level_range
		 FROM journey_units WHERE certificate_id = $1 ORDER BY order_index`, certID)
	if err != nil {
		return nil, err
	}
	defer uRows.Close()

	var units []JourneyUnit
	idx := map[string]int{}
	for uRows.Next() {
		var u JourneyUnit
		if err := uRows.Scan(&u.ID, &u.CertificateID, &u.OrderIndex, &u.Title, &u.LevelRange); err != nil {
			return nil, err
		}
		idx[u.ID] = len(units)
		units = append(units, u)
	}
	if err := uRows.Err(); err != nil {
		return nil, err
	}
	if len(units) == 0 {
		return nil, nil
	}

	nRows, err := s.db.Query(ctx,
		`SELECT n.id, n.unit_id, n.order_index, n.skill_id, n.node_type, n.part, n.title, COALESCE(n.topic, '')
		 FROM journey_nodes n
		 JOIN journey_units u ON u.id = n.unit_id
		 WHERE u.certificate_id = $1
		 ORDER BY u.order_index, n.order_index`, certID)
	if err != nil {
		return nil, err
	}
	defer nRows.Close()
	for nRows.Next() {
		var n JourneyNode
		var part *int16
		if err := nRows.Scan(&n.ID, &n.UnitID, &n.OrderIndex, &n.SkillID, &n.NodeType, &part, &n.Title, &n.Topic); err != nil {
			return nil, err
		}
		if part != nil {
			v := int(*part)
			n.Part = &v
		}
		if i, ok := idx[n.UnitID]; ok {
			units[i].Nodes = append(units[i].Nodes, n)
		}
	}
	return units, nRows.Err()
}

// CreateJourney materializes the given unit/node templates for a certificate
// in a single transaction. Caller ensures the cert has no units yet.
func (s *JourneyStore) CreateJourney(ctx context.Context, certID string, units []UnitTemplate) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	for _, u := range units {
		var unitID string
		if err := tx.QueryRow(ctx,
			`INSERT INTO journey_units (certificate_id, order_index, title, level_range)
			 VALUES ($1, $2, $3, $4) RETURNING id`,
			certID, u.OrderIndex, u.Title, u.LevelRange).Scan(&unitID); err != nil {
			return err
		}
		for _, n := range u.Nodes {
			var topic any
			if n.Topic != "" {
				topic = n.Topic
			}
			var part any
			if n.Part != nil {
				part = *n.Part
			}
			if _, err := tx.Exec(ctx,
				`INSERT INTO journey_nodes (unit_id, order_index, skill_id, node_type, part, title, topic)
				 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
				unitID, n.OrderIndex, n.SkillID, n.NodeType, part, n.Title, topic); err != nil {
				return err
			}
		}
	}
	return tx.Commit(ctx)
}

// NodeProgress is a user's progress on one node.
type NodeProgress struct {
	Status string
	Stars  *int
}

// UserProgress returns the user's progress keyed by node id (all nodes the
// user has a progress row for).
func (s *JourneyStore) UserProgress(ctx context.Context, userID string) (map[string]NodeProgress, error) {
	rows, err := s.db.Query(ctx,
		`SELECT node_id, status, stars FROM user_node_progress WHERE user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string]NodeProgress)
	for rows.Next() {
		var nodeID string
		var p NodeProgress
		var stars *int16
		if err := rows.Scan(&nodeID, &p.Status, &stars); err != nil {
			return nil, err
		}
		if stars != nil {
			v := int(*stars)
			p.Stars = &v
		}
		out[nodeID] = p
	}
	return out, rows.Err()
}

// InitUserProgress seeds user_node_progress for the given ordered node ids:
// activeNodeID becomes 'active', the rest 'locked'. Idempotent — existing rows
// are left untouched (so re-running onboarding won't reset real progress).
func (s *JourneyStore) InitUserProgress(ctx context.Context, userID string, nodeIDs []string, activeNodeID string) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	for _, nid := range nodeIDs {
		status := "locked"
		if nid == activeNodeID {
			status = "active"
		}
		if _, err := tx.Exec(ctx,
			`INSERT INTO user_node_progress (user_id, node_id, status) VALUES ($1, $2, $3)
			 ON CONFLICT (user_id, node_id) DO NOTHING`,
			userID, nid, status); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}
