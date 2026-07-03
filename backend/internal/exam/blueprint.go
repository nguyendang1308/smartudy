// Package exam holds the static configuration for TOEIC L&R full mock tests:
// the section blueprint (how many questions per part, options, timing) and the
// score-estimation table. Everything here is pure config + pure functions — no
// DB, no HTTP — so it is trivially unit-testable and lives in ONE place that is
// easy to tune.
//
// Placed under internal/ to match the rest of the backend (e.g. internal/journey).
package exam

// Part describes one section of a TOEIC test.
//
//   - Skill    maps to skills.code ("listening" | "grammar" | "reading").
//   - PartNo   is the real TOEIC part number 1..7. It also decides the SCORING
//     bucket: parts 1-4 count toward Listening, parts 5-7 toward Reading (so the
//     grammar parts 5 & 6 are Reading-section questions, as in the real test).
//   - NumOptions is 3 for Part 2 (A/B/C, audio only) and 4 for every other part.
//   - GroupSize  is how many questions share one stimulus (audio clip / passage):
//     P3/P4 = 3, P6 = 4, P7 varies; standalone parts use 1.
//   - Enabled   lets us ship parts incrementally. Part 1 (Photographs) is a
//     reserved slot, disabled for now, so it is excluded from assembly & scoring.
type Part struct {
	Code         string // stable slug, e.g. "conversation"
	Skill        string // skills.code
	PartNo       int    // TOEIC part number 1..7
	NumQuestions int
	NumOptions   int  // 3 for Part 2; 4 otherwise
	Audio        bool // has an audio stimulus
	OnScreenText bool // has on-screen text (passage / question text)
	GroupSize    int  // questions per shared stimulus; 1 for standalone
	Enabled      bool
}

// ---------------------------------------------------------------------------
// Timing config (seconds). Real TOEIC L&R ≈ 45 min listening + 75 min reading.
// Tune here; TimeLimitSec sums the enabled halves so a disabled part naturally
// shortens the clock later if we choose to prorate.
// ---------------------------------------------------------------------------
const (
	// CHỈNH ĐƯỢC: thời lượng từng nửa (giây).
	listeningTimeSec = 2700 // ~45 min
	readingTimeSec   = 4500 // ~75 min
)

// ---------------------------------------------------------------------------
// Presets. "full" mirrors the real TOEIC L&R layout. To add "short" later, just
// register another slice here — all helpers below are preset-driven.
// CHỈNH ĐƯỢC: số câu / options / group size / enabled của từng part.
// ---------------------------------------------------------------------------

const PresetFull = "full"

var presets = map[string][]Part{
	PresetFull: {
		// --- Listening (Parts 1-4) ---
		{Code: "photo", Skill: "listening", PartNo: 1, NumQuestions: 6, NumOptions: 4, Audio: true, OnScreenText: false, GroupSize: 1, Enabled: false},             // reserved slot — làm sau
		{Code: "question_response", Skill: "listening", PartNo: 2, NumQuestions: 25, NumOptions: 3, Audio: true, OnScreenText: false, GroupSize: 1, Enabled: true}, // 3 lựa chọn A/B/C, audio-only
		{Code: "conversation", Skill: "listening", PartNo: 3, NumQuestions: 39, NumOptions: 4, Audio: true, OnScreenText: true, GroupSize: 3, Enabled: true},
		{Code: "talk", Skill: "listening", PartNo: 4, NumQuestions: 30, NumOptions: 4, Audio: true, OnScreenText: true, GroupSize: 3, Enabled: true},
		// --- Reading (Parts 5-7) — grammar skill covers Parts 5 & 6 ---
		{Code: "incomplete_sentences", Skill: "grammar", PartNo: 5, NumQuestions: 30, NumOptions: 4, Audio: false, OnScreenText: true, GroupSize: 1, Enabled: true},
		{Code: "text_completion", Skill: "grammar", PartNo: 6, NumQuestions: 16, NumOptions: 4, Audio: false, OnScreenText: true, GroupSize: 4, Enabled: true},
		{Code: "reading_comprehension", Skill: "reading", PartNo: 7, NumQuestions: 54, NumOptions: 4, Audio: false, OnScreenText: true, GroupSize: 1, Enabled: true},
	},
}

// isListening reports whether a part counts toward the Listening score (Parts 1-4).
func isListening(p Part) bool { return p.PartNo >= 1 && p.PartNo <= 4 }

// isReading reports whether a part counts toward the Reading score (Parts 5-7).
func isReading(p Part) bool { return p.PartNo >= 5 && p.PartNo <= 7 }

// Preset returns every part defined for a preset (including disabled ones), or
// nil if the preset is unknown.
func Preset(preset string) []Part {
	return presets[preset]
}

// EnabledParts returns only the parts that are currently enabled, in order.
// Disabled slots (e.g. Part 1) are excluded from assembly and scoring.
func EnabledParts(preset string) []Part {
	var out []Part
	for _, p := range presets[preset] {
		if p.Enabled {
			out = append(out, p)
		}
	}
	return out
}

// ListeningParts returns the enabled Listening parts (Parts 1-4) of a preset.
func ListeningParts(preset string) []Part {
	var out []Part
	for _, p := range EnabledParts(preset) {
		if isListening(p) {
			out = append(out, p)
		}
	}
	return out
}

// ReadingParts returns the enabled Reading parts (Parts 5-7) of a preset.
func ReadingParts(preset string) []Part {
	var out []Part
	for _, p := range EnabledParts(preset) {
		if isReading(p) {
			out = append(out, p)
		}
	}
	return out
}

// sumQuestions totals NumQuestions across a slice of parts.
func sumQuestions(parts []Part) int {
	n := 0
	for _, p := range parts {
		n += p.NumQuestions
	}
	return n
}

// TotalQuestions is the number of enabled questions in a preset.
func TotalQuestions(preset string) int { return sumQuestions(EnabledParts(preset)) }

// ListeningQuestions / ReadingQuestions are the per-section enabled question
// counts (also the denominators passed to EstimateScore).
func ListeningQuestions(preset string) int { return sumQuestions(ListeningParts(preset)) }
func ReadingQuestions(preset string) int   { return sumQuestions(ReadingParts(preset)) }

// TimeLimitSec returns the total time budget (seconds) for a preset. Unknown
// preset → 0.
func TimeLimitSec(preset string) int {
	if presets[preset] == nil {
		return 0
	}
	return listeningTimeSec + readingTimeSec
}
