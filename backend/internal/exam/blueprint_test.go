package exam

import "testing"

func TestEnabledParts_ExcludesPart1(t *testing.T) {
	for _, p := range EnabledParts(PresetFull) {
		if p.PartNo == 1 {
			t.Fatalf("EnabledParts(full) must not include Part 1 (photo), it is a reserved slot")
		}
	}
	// Sanity: Part 1 exists in the raw preset but is disabled.
	var sawP1 bool
	for _, p := range Preset(PresetFull) {
		if p.PartNo == 1 {
			sawP1 = true
			if p.Enabled {
				t.Fatalf("Part 1 should be Enabled=false in the preset")
			}
		}
	}
	if !sawP1 {
		t.Fatalf("Part 1 slot missing from the full preset")
	}
}

func TestFullPresetTotals(t *testing.T) {
	if got := TotalQuestions(PresetFull); got != 194 {
		t.Errorf("TotalQuestions(full)=%d, want 194", got)
	}
	if got := ListeningQuestions(PresetFull); got != 94 {
		t.Errorf("ListeningQuestions(full)=%d, want 94", got)
	}
	if got := ReadingQuestions(PresetFull); got != 100 {
		t.Errorf("ReadingQuestions(full)=%d, want 100", got)
	}
}

func TestPart2Is3Options(t *testing.T) {
	for _, p := range EnabledParts(PresetFull) {
		if p.PartNo == 2 {
			if p.NumOptions != 3 {
				t.Errorf("Part 2 must have 3 options (A/B/C), got %d", p.NumOptions)
			}
			if p.OnScreenText {
				t.Errorf("Part 2 is audio-only, OnScreenText must be false")
			}
		} else if p.NumOptions != 4 {
			t.Errorf("Part %d must have 4 options, got %d", p.PartNo, p.NumOptions)
		}
	}
}

func TestReadingIncludesGrammarParts(t *testing.T) {
	// Parts 5 & 6 are grammar-skill but must count toward the Reading section.
	var got []int
	for _, p := range ReadingParts(PresetFull) {
		got = append(got, p.PartNo)
	}
	want := map[int]bool{5: true, 6: true, 7: true}
	if len(got) != 3 {
		t.Fatalf("ReadingParts(full)=%v, want parts 5,6,7", got)
	}
	for _, n := range got {
		if !want[n] {
			t.Errorf("unexpected reading part %d", n)
		}
	}
}

func TestTimeLimit(t *testing.T) {
	if got := TimeLimitSec(PresetFull); got != listeningTimeSec+readingTimeSec {
		t.Errorf("TimeLimitSec(full)=%d, want %d", got, listeningTimeSec+readingTimeSec)
	}
}

func TestUnknownPreset(t *testing.T) {
	if Preset("nope") != nil {
		t.Error("Preset(unknown) should be nil")
	}
	if EnabledParts("nope") != nil {
		t.Error("EnabledParts(unknown) should be nil")
	}
	if TotalQuestions("nope") != 0 {
		t.Error("TotalQuestions(unknown) should be 0")
	}
	if TimeLimitSec("nope") != 0 {
		t.Error("TimeLimitSec(unknown) should be 0")
	}
}
