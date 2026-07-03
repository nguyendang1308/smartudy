package journey

import "testing"

// TestTemplateForBand_Counts verifies each band produces the right number of
// chapters and nodes per the tunable config tables.
func TestTemplateForBand_Counts(t *testing.T) {
	cases := []struct {
		band         string
		wantChapters int
		nodesPerChap int // pattern length for that band
	}{
		{"starter", 2, len(defaultPattern)},
		{"elementary", 3, len(defaultPattern)},
		{"intermediate", 3, len(defaultPattern)},
		{"upper_intermediate", 4, len(defaultPattern)},
		{"advanced", 4, len(bandPattern["advanced"])},
		{"proficient", 3, len(bandPattern["proficient"])},
	}
	for _, c := range cases {
		tmpl := TemplateForBand(c.band)
		if len(tmpl.Chapters) != c.wantChapters {
			t.Errorf("%s: chapters = %d, want %d", c.band, len(tmpl.Chapters), c.wantChapters)
		}
		for _, ch := range tmpl.Chapters {
			if len(ch.Nodes) != c.nodesPerChap {
				t.Errorf("%s chapter %d: nodes = %d, want %d", c.band, ch.OrderIndex, len(ch.Nodes), c.nodesPerChap)
			}
		}
		if got, want := tmpl.NodeCount(), c.wantChapters*c.nodesPerChap; got != want {
			t.Errorf("%s: NodeCount = %d, want %d", c.band, got, want)
		}
	}
}

// TestTemplateForBand_Structure verifies the per-chapter invariants:
// first node is a reading lesson, boss is always last, exactly one reward and
// one checkpoint, order indexes are 1..N, and every node carries the theme.
func TestTemplateForBand_Structure(t *testing.T) {
	for _, band := range []string{"starter", "elementary", "intermediate", "upper_intermediate", "advanced", "proficient"} {
		tmpl := TemplateForBand(band)
		if len(tmpl.Chapters) == 0 {
			t.Fatalf("%s: no chapters", band)
		}
		for _, ch := range tmpl.Chapters {
			nodes := ch.Nodes
			if nodes[0].NodeType != NodeLesson || nodes[0].SkillCode != SkillReading {
				t.Errorf("%s ch%d: first node = %s/%s, want lesson/reading", band, ch.OrderIndex, nodes[0].NodeType, nodes[0].SkillCode)
			}
			if last := nodes[len(nodes)-1]; last.NodeType != NodeBoss {
				t.Errorf("%s ch%d: last node = %s, want boss", band, ch.OrderIndex, last.NodeType)
			}
			rewards, checkpoints, bosses := 0, 0, 0
			for i, n := range nodes {
				if n.OrderIndex != i+1 {
					t.Errorf("%s ch%d node %d: order_index = %d, want %d", band, ch.OrderIndex, i, n.OrderIndex, i+1)
				}
				if n.Topic != ch.Theme {
					t.Errorf("%s ch%d node %d: topic = %q, want theme %q", band, ch.OrderIndex, i, n.Topic, ch.Theme)
				}
				switch n.NodeType {
				case NodeReward:
					rewards++
					if n.SkillCode != "" {
						t.Errorf("%s ch%d: reward node has skill %q, want none", band, ch.OrderIndex, n.SkillCode)
					}
				case NodeCheckpoint:
					checkpoints++
				case NodeBoss:
					bosses++
				case NodeLesson:
					switch n.SkillCode {
					case SkillReading, SkillListening:
						// ok — no part
					case SkillGrammar:
						if n.Part != 5 && n.Part != 6 {
							t.Errorf("%s ch%d: grammar lesson part = %d, want 5 or 6", band, ch.OrderIndex, n.Part)
						}
					default:
						t.Errorf("%s ch%d: lesson skill = %q", band, ch.OrderIndex, n.SkillCode)
					}
				}
			}
			if rewards != 1 {
				t.Errorf("%s ch%d: rewards = %d, want 1", band, ch.OrderIndex, rewards)
			}
			if checkpoints != 1 {
				t.Errorf("%s ch%d: checkpoints = %d, want 1", band, ch.OrderIndex, checkpoints)
			}
			if bosses != 1 {
				t.Errorf("%s ch%d: bosses = %d, want 1", band, ch.OrderIndex, bosses)
			}
		}
	}
}

// TestNormalizeBand accepts labels and level codes interchangeably.
func TestNormalizeBand(t *testing.T) {
	cases := map[string]string{
		"Upper-Intermediate": "upper_intermediate",
		"upper_intermediate": "upper_intermediate",
		"Starter":            "starter",
		"  Advanced  ":       "advanced",
	}
	for in, want := range cases {
		if got := normalizeBand(in); got != want {
			t.Errorf("normalizeBand(%q) = %q, want %q", in, got, want)
		}
	}
	// A label and its level_code must produce identical templates.
	a := TemplateForBand("Upper-Intermediate")
	b := TemplateForBand("upper_intermediate")
	if a.NodeCount() != b.NodeCount() || len(a.Chapters) != len(b.Chapters) {
		t.Errorf("label vs level_code mismatch: %d/%d vs %d/%d", len(a.Chapters), a.NodeCount(), len(b.Chapters), b.NodeCount())
	}
}

// TestSpecFor verifies per-node-type generation tuning: checkpoint > lesson,
// boss hardest, reward has no quiz.
func TestSpecFor(t *testing.T) {
	ls, _ := SpecFor(NodeLesson)
	cp, _ := SpecFor(NodeCheckpoint)
	bs, _ := SpecFor(NodeBoss)
	if !(cp.Questions > ls.Questions) {
		t.Errorf("checkpoint questions (%d) should exceed lesson (%d)", cp.Questions, ls.Questions)
	}
	if !(bs.Questions >= cp.Questions) || bs.Difficulty != DiffHard {
		t.Errorf("boss spec = %+v, want >= checkpoint count and hard", bs)
	}
	if _, ok := SpecFor(NodeReward); ok {
		t.Errorf("reward node should have no quiz spec")
	}
	// Unknown node type falls back to the lesson spec.
	if got, ok := SpecFor("mystery"); !ok || got != ls {
		t.Errorf("unknown type fallback = %+v ok=%v, want lesson spec", got, ok)
	}
}
