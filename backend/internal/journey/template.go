// Package journey holds the STRUCTURED TOEIC JOURNEY TEMPLATE: a fixed, data-
// driven skeleton (chapters + ordered node patterns per band). The skeleton is
// NOT LLM-generated — the LLM only fills each node's CONTENT later (GET /lesson).
//
// Everything tunable lives in this file as commented constants/tables so the
// number of chapters, the node pattern, themes, question counts, and difficulty
// can be changed WITHOUT touching builder logic.
//
// HOW TO TUNE
//   - Chapters per band:     bandChapterCount
//   - Default node pattern:  defaultPattern  (overridable per band via bandPattern)
//   - Chapter themes:        bandThemes      (one theme = one TOEIC topic per chapter)
//   - Skill rotation:        the R/L letters in the pattern decide reading vs listening
//   - Question count + diff:  NodeSpec (QuestionsFor / DifficultyFor) below
//   - Reward XP:             RewardXP / BossBonusXP (sourced from config at call site)
//
// MVP = 2 skills (reading, listening). To add speaking/writing later, add their
// skill codes here and extend the pattern letters — the builder is skill-agnostic.
//
// TODO(adaptive): a later "adaptive layer" may insert extra REVIEW nodes based on
// a learner's weaknesses. It MUST write those nodes into this structured journey
// (new journey_nodes with order_index/type/skill/topic) — it must NOT let the LLM
// redraw the map. The fixed skeleton here stays the source of truth.
package journey

import "strings"

// ---- Skills (MVP: reading + listening, interleaved) ----------------------

const (
	SkillReading   = "reading"
	SkillListening = "listening"
	SkillGrammar   = "grammar"
)

// ---- Node types ----------------------------------------------------------

const (
	NodeLesson     = "lesson"     // one Reading or Listening item
	NodeCheckpoint = "checkpoint" // mid-chapter test, more questions, mixes skills
	NodeBoss       = "boss"       // end-of-chapter challenge, unlocks after all lessons done
	NodeReward     = "reward"     // no quiz: entering grants XP then auto-unlocks next
)

// ---- Pattern letters -----------------------------------------------------
// A pattern is an ordered list of these. R/L are lesson nodes with a skill;
// C/B/W are checkpoint/boss/reward. Add S/Wr for speaking/writing later.
const (
	pR  = "R"  // reading lesson
	pL  = "L"  // listening lesson
	pG5 = "G5" // grammar lesson — Part 5 (Incomplete Sentences)
	pG6 = "G6" // grammar lesson — Part 6 (Text Completion)
	pC  = "C"  // checkpoint
	pB  = "B"  // boss
	pW  = "W"  // reward ("win")
)

// defaultPattern: [ R, grammar(P5), L, checkpoint, reward, grammar(P6), R, L, boss ]
// (~9 nodes). Grammar sits between skill lessons; boss is ALWAYS last. Tunable.
var defaultPattern = []string{pR, pG5, pL, pC, pW, pG6, pR, pL, pB}

// bandPattern overrides defaultPattern for specific bands (denser/longer at
// higher bands). Bands not listed use defaultPattern. Tunable.
var bandPattern = map[string][]string{
	// Higher bands get a longer chapter with an extra grammar + skill pass.
	"advanced":   {pR, pG5, pL, pC, pW, pG6, pR, pG5, pL, pR, pB},
	"proficient": {pR, pG5, pL, pC, pW, pG6, pR, pG5, pL, pR, pB},
}

// bandChapterCount: chapters per band, denser at higher bands. Tunable.
var bandChapterCount = map[string]int{
	"starter":            2,
	"elementary":         3,
	"intermediate":       3,
	"upper_intermediate": 4,
	"advanced":           4,
	"proficient":         3,
}

// defaultChapterCount is used for any band not in bandChapterCount.
const defaultChapterCount = 3

// bandThemes: ordered real-TOEIC topics, one assigned per chapter. Higher bands
// reach further into the list (more advanced/specialized themes). Tunable — add
// or reorder freely; only the first N (N = chapter count) are used per band.
var bandThemes = map[string][]string{
	"starter":            {"Foundation & vocabulary", "Office & work"},
	"elementary":         {"Office & work", "Email & messages", "Shopping"},
	"intermediate":       {"Meetings", "Travel & airport", "Restaurant & dining"},
	"upper_intermediate": {"Finance & banking", "Health & appointments", "Announcements & schedules", "Contracts & negotiation"},
	"advanced":           {"Marketing & advertising", "Corporate finance", "Logistics & manufacturing", "Legal & compliance"},
	"proficient":         {"Mergers & acquisitions", "Economic policy", "Technical reports"},
}

// fallbackThemes is the master list used when a band's themes run short.
var fallbackThemes = []string{
	"Foundation & vocabulary", "Office & work", "Email & messages", "Meetings",
	"Travel & airport", "Restaurant & dining", "Shopping", "Finance & banking",
	"Health & appointments", "Announcements & schedules",
}

// ---- Difficulty ----------------------------------------------------------

// Difficulty levels passed through to the ai-service /generate call.
const (
	DiffEasy   = "easy"
	DiffMedium = "medium"
	DiffHard   = "hard"
)

// NodeSpec is the per-node-type generation tuning: how many questions and at
// what difficulty. checkpoint/boss are longer + harder. Tunable.
type NodeSpec struct {
	Questions  int
	Difficulty string
}

// nodeSpecs maps a node type to its generation spec. Reward has no quiz so it is
// absent here. Tunable — the single source of truth for question counts.
var nodeSpecs = map[string]NodeSpec{
	NodeLesson:     {Questions: 5, Difficulty: DiffMedium},
	NodeCheckpoint: {Questions: 8, Difficulty: DiffMedium},
	NodeBoss:       {Questions: 10, Difficulty: DiffHard},
}

// SpecFor returns the generation spec for a node type, defaulting to the lesson
// spec for unknown types. The bool is false for reward (no quiz).
func SpecFor(nodeType string) (NodeSpec, bool) {
	if nodeType == NodeReward {
		return NodeSpec{}, false
	}
	if s, ok := nodeSpecs[nodeType]; ok {
		return s, true
	}
	return nodeSpecs[NodeLesson], true
}

// ---- Reward XP (defaults; overridable from config at the call site) -------

const (
	// RewardXP is granted when a learner enters a reward node (auto-claimed).
	RewardXP = 20
	// BossBonusXP is added on top of the graded lesson XP for clearing a boss.
	BossBonusXP = 30
)

// ---- Template model -------------------------------------------------------

// NodeTemplate is one node in a chapter (the topic-aware journey scaffold).
type NodeTemplate struct {
	OrderIndex int
	NodeType   string // lesson | checkpoint | boss | reward
	SkillCode  string // reading | listening | grammar | "" for checkpoint/boss/reward
	Part       int    // 5 or 6 for grammar nodes; 0 otherwise
	Title      string
	Topic      string // chapter theme; used as the ai-service generation topic
}

// ChapterTemplate is one chapter (journey_unit) with an ordered node list.
type ChapterTemplate struct {
	OrderIndex int
	Title      string
	Theme      string
	Nodes      []NodeTemplate
}

// Template is a band's full journey skeleton.
type Template struct {
	Band     string
	Chapters []ChapterTemplate
}

// ---- Title helpers (display only; tunable) --------------------------------

func nodeTitle(nodeType, skillCode string, part int, theme string) string {
	switch nodeType {
	case NodeCheckpoint:
		return "Checkpoint: " + theme
	case NodeBoss:
		return "Boss: " + theme
	case NodeReward:
		return "Reward: " + theme
	default: // lesson
		switch skillCode {
		case SkillReading:
			return "Reading — " + theme
		case SkillListening:
			return "Listening — " + theme
		case SkillGrammar:
			if part == 6 {
				return "Điền đoạn văn — " + theme
			}
			return "Ngữ pháp & từ vựng — " + theme
		default:
			return theme
		}
	}
}

// patternToken decodes one pattern letter to (nodeType, skillCode, part).
func patternToken(tok string) (nodeType, skillCode string, part int) {
	switch tok {
	case pR:
		return NodeLesson, SkillReading, 0
	case pL:
		return NodeLesson, SkillListening, 0
	case pG5:
		return NodeLesson, SkillGrammar, 5
	case pG6:
		return NodeLesson, SkillGrammar, 6
	case pC:
		return NodeCheckpoint, "", 0
	case pB:
		return NodeBoss, "", 0
	case pW:
		return NodeReward, "", 0
	default:
		return NodeLesson, SkillReading, 0
	}
}

// ---- Lookups --------------------------------------------------------------

func chapterCount(band string) int {
	if n, ok := bandChapterCount[band]; ok {
		return n
	}
	return defaultChapterCount
}

func patternFor(band string) []string {
	if p, ok := bandPattern[band]; ok {
		return p
	}
	return defaultPattern
}

// themeFor returns the theme for chapter i (0-based) of a band, falling back to
// the master list (and finally a generic theme) when a band runs short.
func themeFor(band string, i int) string {
	if ts := bandThemes[band]; i < len(ts) {
		return ts[i]
	}
	if i < len(fallbackThemes) {
		return fallbackThemes[i]
	}
	return "General business English"
}

// normalizeBand maps a band label or level_code to the internal level_code key
// used by the tables above (e.g. "Upper-Intermediate" -> "upper_intermediate").
func normalizeBand(band string) string {
	b := strings.ToLower(strings.TrimSpace(band))
	b = strings.ReplaceAll(b, "-", "_")
	b = strings.ReplaceAll(b, " ", "_")
	return b
}

// TemplateForBand builds the full structured template for a band. `band` may be
// a level_code ("upper_intermediate") or a label ("Upper-Intermediate"). The
// result is deterministic and side-effect free — pure data.
func TemplateForBand(band string) Template {
	key := normalizeBand(band)
	pattern := patternFor(key)
	n := chapterCount(key)

	t := Template{Band: key, Chapters: make([]ChapterTemplate, 0, n)}
	for ci := 0; ci < n; ci++ {
		theme := themeFor(key, ci)
		ch := ChapterTemplate{
			OrderIndex: ci + 1,
			Title:      theme,
			Theme:      theme,
			Nodes:      make([]NodeTemplate, 0, len(pattern)),
		}
		for ni, tok := range pattern {
			nodeType, skillCode, part := patternToken(tok)
			ch.Nodes = append(ch.Nodes, NodeTemplate{
				OrderIndex: ni + 1,
				NodeType:   nodeType,
				SkillCode:  skillCode,
				Part:       part,
				Title:      nodeTitle(nodeType, skillCode, part, theme),
				Topic:      theme,
			})
		}
		t.Chapters = append(t.Chapters, ch)
	}
	return t
}

// NodeCount returns the total number of nodes in a template.
func (t Template) NodeCount() int {
	c := 0
	for _, ch := range t.Chapters {
		c += len(ch.Nodes)
	}
	return c
}
