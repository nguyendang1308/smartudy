package exam

// TOEIC score estimation.
//
// Real TOEIC L&R gives each section a scaled score of 5–495 (steps of 5) for a
// total of 10–990. The official raw→scaled conversion table is NOT public, so we
// use an APPROXIMATE anchor table and treat every result as a "projected" score.
//
// Because Part 1 is disabled, the Listening section has fewer raw questions than
// a real test (94 vs 100). We therefore score by ACCURACY RATIO (raw/available)
// per section rather than by absolute raw count, so the estimate stays sane no
// matter how many parts are enabled.
//
// Everything here is a pure function (no DB) for easy unit testing.

// ScoreResult is the estimated (projected) TOEIC scaled score.
type ScoreResult struct {
	ScaledListening int `json:"scaled_listening"` // 5..495, step 5
	ScaledReading   int `json:"scaled_reading"`   // 5..495, step 5
	Total           int `json:"total"`            // 10..990
}

// anchor maps an accuracy ratio p (0..1) to an approximate scaled section score.
type anchor struct {
	p      float64
	scaled float64
}

// scaleAnchors — ƯỚC LƯỢNG, CÓ THỂ TINH CHỈNH. Monotonic, ascending in p.
// The curve is deliberately concave: early correct answers move the score fast,
// the last stretch (0.8→1.0) is worth relatively less, matching how TOEIC scaled
// scores behave near the ceiling.
var scaleAnchors = []anchor{
	{p: 0.00, scaled: 5},
	{p: 0.25, scaled: 130},
	{p: 0.50, scaled: 250},
	{p: 0.65, scaled: 320},
	{p: 0.80, scaled: 400},
	{p: 0.90, scaled: 450},
	{p: 1.00, scaled: 495},
}

const (
	sectionMin = 5
	sectionMax = 495
	totalMin   = 10
	totalMax   = 990
)

// scaleSection maps an accuracy ratio to a scaled section score in [5,495],
// rounded to the nearest multiple of 5, by linear interpolation between anchors.
func scaleSection(p float64) int {
	if p <= 0 {
		return sectionMin
	}
	if p >= 1 {
		return sectionMax
	}
	// Find the bracketing anchors and interpolate linearly between them.
	var raw float64
	for i := 1; i < len(scaleAnchors); i++ {
		lo, hi := scaleAnchors[i-1], scaleAnchors[i]
		if p <= hi.p {
			span := hi.p - lo.p
			frac := 0.0
			if span > 0 {
				frac = (p - lo.p) / span
			}
			raw = lo.scaled + frac*(hi.scaled-lo.scaled)
			break
		}
	}
	return clampInt(roundTo5(raw), sectionMin, sectionMax)
}

// ratio returns raw/available, clamped to [0,1]; 0 when available <= 0.
func ratio(raw, available int) float64 {
	if available <= 0 {
		return 0
	}
	p := float64(raw) / float64(available)
	if p < 0 {
		return 0
	}
	if p > 1 {
		return 1
	}
	return p
}

// EstimateScore converts per-section raw correct counts into an approximate
// TOEIC scaled score. availL / availR are the number of AVAILABLE (enabled)
// questions in each section (e.g. from ListeningQuestions/ReadingQuestions).
func EstimateScore(rawL, availL, rawR, availR int) ScoreResult {
	sl := scaleSection(ratio(rawL, availL))
	sr := scaleSection(ratio(rawR, availR))
	return ScoreResult{
		ScaledListening: sl,
		ScaledReading:   sr,
		Total:           clampInt(sl+sr, totalMin, totalMax),
	}
}

// roundTo5 rounds to the nearest multiple of 5 (round half up).
func roundTo5(x float64) int {
	return int((x+2.5)/5) * 5
}

func clampInt(v, lo, hi int) int {
	if v < lo {
		return lo
	}
	if v > hi {
		return hi
	}
	return v
}
