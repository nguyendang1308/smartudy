package service

import (
	"testing"

	"smartudy/backend/internal/journey"
	"smartudy/backend/internal/store"
)

// TestBuildBandUnits_Conversion verifies the pure template->store conversion:
// chapter/node counts match the template, skill codes resolve to ids, reward/
// checkpoint/boss carry no skill, topic is carried, and level_range is stamped.
func TestBuildBandUnits_Conversion(t *testing.T) {
	skillIDs := map[string]string{
		journey.SkillReading:   "rid",
		journey.SkillListening: "lid",
	}
	const lr = "455-600"

	for _, band := range []string{"starter", "elementary", "intermediate", "upper_intermediate", "advanced", "proficient"} {
		tmpl := journey.TemplateForBand(band)
		units := buildBandUnits(band, lr, skillIDs)

		if len(units) != len(tmpl.Chapters) {
			t.Fatalf("%s: units = %d, want %d", band, len(units), len(tmpl.Chapters))
		}
		for ci, u := range units {
			if u.LevelRange != lr {
				t.Errorf("%s ch%d: level_range = %q, want %q", band, ci, u.LevelRange, lr)
			}
			if u.OrderIndex != ci+1 {
				t.Errorf("%s ch%d: order = %d, want %d", band, ci, u.OrderIndex, ci+1)
			}
			if len(u.Nodes) != len(tmpl.Chapters[ci].Nodes) {
				t.Fatalf("%s ch%d: nodes = %d, want %d", band, ci, len(u.Nodes), len(tmpl.Chapters[ci].Nodes))
			}
			for ni, n := range u.Nodes {
				tn := tmpl.Chapters[ci].Nodes[ni]
				if n.NodeType != tn.NodeType || n.Title != tn.Title || n.Topic != tn.Topic {
					t.Errorf("%s ch%d n%d: %+v != template %+v", band, ci, ni, n, tn)
				}
				switch tn.SkillCode {
				case journey.SkillReading:
					if n.SkillID == nil || *n.SkillID != "rid" {
						t.Errorf("%s ch%d n%d: reading skill id not resolved", band, ci, ni)
					}
				case journey.SkillListening:
					if n.SkillID == nil || *n.SkillID != "lid" {
						t.Errorf("%s ch%d n%d: listening skill id not resolved", band, ci, ni)
					}
				default: // checkpoint/boss/reward
					if n.SkillID != nil {
						t.Errorf("%s ch%d n%d: %s should have nil skill, got %v", band, ci, ni, n.NodeType, *n.SkillID)
					}
				}
			}
		}
	}
}

// TestBuildBandUnits_MissingSkill leaves a node's skill nil when its code is not
// in the active-skill map (rather than panicking).
func TestBuildBandUnits_MissingSkill(t *testing.T) {
	units := buildBandUnits("starter", "10-250", map[string]string{}) // no skills seeded
	for _, u := range units {
		for _, n := range u.Nodes {
			if n.SkillID != nil {
				t.Errorf("expected nil skill when no skills resolve, got %v", *n.SkillID)
			}
		}
	}
}

// nodeSpec is a compact node descriptor for planUnlock tests.
type nodeSpec struct{ typ, unit string }

// flat builds a flat node list (ids a, b, c, ...) from compact specs.
func flat(specs ...nodeSpec) []store.JourneyNode {
	out := make([]store.JourneyNode, len(specs))
	for i, s := range specs {
		out[i] = store.JourneyNode{ID: string(rune('a' + i)), UnitID: s.unit, NodeType: s.typ, Title: s.typ}
	}
	return out
}

func TestPlanUnlock_LessonUnlocksNext(t *testing.T) {
	nodes := flat(
		nodeSpec{"lesson", "u1"},
		nodeSpec{"lesson", "u1"},
	)
	gate := func(string) bool { t.Fatal("boss gate should not be called"); return false }
	plan := planUnlock(nodes, nodes[0].ID, gate)
	if plan.Next == nil || plan.Next.ID != nodes[1].ID {
		t.Fatalf("expected next = node b, got %+v", plan.Next)
	}
	if len(plan.AutoClaimRewards) != 0 {
		t.Errorf("no rewards expected, got %d", len(plan.AutoClaimRewards))
	}
}

func TestPlanUnlock_RewardAutoClaimThenNext(t *testing.T) {
	nodes := flat(
		nodeSpec{"checkpoint", "u1"}, // just completed
		nodeSpec{"reward", "u1"},     // auto-claim
		nodeSpec{"lesson", "u1"},     // becomes next
	)
	gate := func(string) bool { return true }
	plan := planUnlock(nodes, nodes[0].ID, gate)
	if len(plan.AutoClaimRewards) != 1 || plan.AutoClaimRewards[0].ID != nodes[1].ID {
		t.Fatalf("expected reward node auto-claimed, got %+v", plan.AutoClaimRewards)
	}
	if plan.Next == nil || plan.Next.ID != nodes[2].ID {
		t.Fatalf("expected next = lesson after reward, got %+v", plan.Next)
	}
}

func TestPlanUnlock_BossGated(t *testing.T) {
	nodes := flat(
		nodeSpec{"lesson", "u1"}, // just completed
		nodeSpec{"boss", "u1"},   // next, but gated
	)

	// Gate closed: boss stays locked, no Next.
	plan := planUnlock(nodes, nodes[0].ID, func(string) bool { return false })
	if plan.Next != nil {
		t.Errorf("boss should stay locked when chapter lessons not done, got next %+v", plan.Next)
	}

	// Gate open: boss becomes Next.
	plan = planUnlock(nodes, nodes[0].ID, func(unit string) bool {
		if unit != "u1" {
			t.Errorf("gate called with unit %q, want u1", unit)
		}
		return true
	})
	if plan.Next == nil || plan.Next.NodeType != "boss" {
		t.Fatalf("boss should unlock when gate open, got %+v", plan.Next)
	}
}

func TestPlanUnlock_EndOfJourney(t *testing.T) {
	nodes := flat(nodeSpec{"boss", "u1"})
	plan := planUnlock(nodes, nodes[0].ID, func(string) bool { return true })
	if plan.Next != nil || len(plan.AutoClaimRewards) != 0 {
		t.Errorf("end of journey should yield empty plan, got %+v", plan)
	}
}
