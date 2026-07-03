package exam

import "testing"

func TestEstimateScore_Extremes(t *testing.T) {
	// Zero correct → each section floors at 5, total floors at 10.
	zero := EstimateScore(0, 94, 0, 100)
	if zero.ScaledListening != 5 || zero.ScaledReading != 5 {
		t.Fatalf("zero: got L=%d R=%d, want 5/5", zero.ScaledListening, zero.ScaledReading)
	}
	if zero.Total != 10 {
		t.Fatalf("zero total: got %d, want 10 (clamped)", zero.Total)
	}

	// All correct → each section 495, total 990.
	full := EstimateScore(94, 94, 100, 100)
	if full.ScaledListening != 495 || full.ScaledReading != 495 {
		t.Fatalf("full: got L=%d R=%d, want 495/495", full.ScaledListening, full.ScaledReading)
	}
	if full.Total != 990 {
		t.Fatalf("full total: got %d, want 990", full.Total)
	}
}

func TestEstimateScore_Half(t *testing.T) {
	// 50% accuracy → mid-range (~250 per the anchor table).
	half := EstimateScore(47, 94, 50, 100)
	if half.ScaledListening != 250 || half.ScaledReading != 250 {
		t.Fatalf("half: got L=%d R=%d, want ~250/250", half.ScaledListening, half.ScaledReading)
	}
	if half.Total != 500 {
		t.Fatalf("half total: got %d, want 500", half.Total)
	}
	// A half score must sit strictly between the extremes.
	if half.Total <= 10 || half.Total >= 990 {
		t.Fatalf("half total %d not between extremes", half.Total)
	}
}

func TestEstimateScore_TotalClamp(t *testing.T) {
	r := EstimateScore(1000, 94, 1000, 100) // raw > available → ratio clamps to 1
	if r.Total != 990 {
		t.Fatalf("over-max total: got %d, want 990", r.Total)
	}
	z := EstimateScore(-5, 94, -5, 100) // negative → ratio clamps to 0
	if z.Total != 10 {
		t.Fatalf("under-min total: got %d, want 10", z.Total)
	}
}

func TestEstimateScore_ZeroAvailable(t *testing.T) {
	// Disabled section (available == 0) must not divide by zero; scores floor.
	r := EstimateScore(0, 0, 50, 100)
	if r.ScaledListening != 5 {
		t.Fatalf("zero-available listening: got %d, want 5", r.ScaledListening)
	}
}

func TestScaleSection_RoundedAndMonotonic(t *testing.T) {
	prev := -1
	for i := 0; i <= 100; i++ {
		p := float64(i) / 100
		s := scaleSection(p)
		if s%5 != 0 {
			t.Fatalf("scaleSection(%.2f)=%d not a multiple of 5", p, s)
		}
		if s < 5 || s > 495 {
			t.Fatalf("scaleSection(%.2f)=%d out of [5,495]", p, s)
		}
		if s < prev {
			t.Fatalf("scaleSection not monotonic at p=%.2f: %d < %d", p, s, prev)
		}
		prev = s
	}
}

func TestRoundTo5(t *testing.T) {
	cases := map[float64]int{0: 0, 2.4: 0, 2.5: 5, 7.4: 5, 7.5: 10, 252.5: 255, 252.4: 250}
	for in, want := range cases {
		if got := roundTo5(in); got != want {
			t.Errorf("roundTo5(%.1f)=%d, want %d", in, got, want)
		}
	}
}
