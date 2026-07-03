// Command examgen pre-generates the TOEIC mock-test item bank (offline job).
//
// For each enabled blueprint part (2..7) and each target band it tops up
// generated_contents (is_exam_item=true) to K items, calling the ai-service
// /generate?exam=true with bounded concurrency so the small local LLM + TTS on a
// single GPU are not overwhelmed. It is idempotent (dedup by content_hash) and
// resilient (a failed item is logged and skipped, never aborting the run).
//
//	go run ./cmd/examgen --band=intermediate --part=all --count=8
//	go run ./cmd/examgen --band=all --part=7 --count=6 --concurrency=2
package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"golang.org/x/sync/errgroup"

	"smartudy/backend/internal/aiservice"
	"smartudy/backend/internal/config"
	"smartudy/backend/internal/exam"
	"smartudy/backend/internal/store"
)

// ---------------------------------------------------------------------------
// Config knobs (one place; CHỈNH ĐƯỢC via flags below).
// ---------------------------------------------------------------------------
const (
	certCode        = "TOEIC"
	languageCode    = "en"
	defaultTargetK  = 8 // items per (part, band) — enough to assemble a few non-repeating tests
	defaultParallel = 2 // simultaneous /generate calls (keep low for a 4B LLM + TTS on 15GB GPU)
	defaultTimeout  = 240 * time.Second
)

// numQuestionsFor hints the generator per part (models enforce the real bounds).
func numQuestionsFor(part int) int {
	switch part {
	case 2:
		return 1 // one question-response
	case 3, 4:
		return 3 // 3 questions per cluster
	case 5:
		return 6 // Part 5 grammar batch
	case 6:
		return 4 // Part 6 cloze blanks
	case 7:
		return 4 // multi-passage questions
	default:
		return 3
	}
}

// topicsByPart rotates realistic contexts so generated items vary.
var topicsByPart = map[int][]string{
	2: {"office small talk", "scheduling a meeting", "asking for directions", "a phone call", "at a store"},
	3: {"an office conversation", "hotel check-in", "planning a project", "a customer complaint", "arranging travel"},
	4: {"a public announcement", "a voicemail message", "a company briefing", "a tour guide talk", "a radio ad"},
	5: {"business correspondence", "office procedures", "finance and budgets", "travel arrangements", "product descriptions"},
	6: {"a business email", "a company memo", "a job posting", "a customer notice", "a press release"},
	7: {"email and schedule", "notice and reply", "advertisement and order", "itinerary and confirmation", "invoice and memo"},
}

func topicFor(part, i int) string {
	ts := topicsByPart[part]
	if len(ts) == 0 {
		return "general business English"
	}
	return ts[i%len(ts)]
}

// job is one /generate exam call.
type job struct {
	part       exam.Part
	bandCode   string
	levelRange string
	skillID    string
	seed       int
	topic      string
}

func main() {
	bandFlag := flag.String("band", "all", "band level_code (e.g. intermediate) or 'all'")
	partFlag := flag.String("part", "all", "TOEIC part 2..7 or 'all'")
	count := flag.Int("count", defaultTargetK, "target inventory K per (part, band)")
	parallel := flag.Int("concurrency", defaultParallel, "max simultaneous /generate calls")
	timeout := flag.Duration("timeout", defaultTimeout, "per-call ai-service timeout")
	delay := flag.Duration("delay", 0, "small pause before each call (e.g. 200ms) to ease GPU load")
	flag.Parse()

	if *parallel < 1 {
		*parallel = 1
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg := config.Load()
	pool, err := store.NewPostgres(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("examgen: db: %v", err)
	}
	defer pool.Close()

	ai := aiservice.New(cfg.AIServiceURL, *timeout)
	if !ai.Configured() {
		log.Fatalf("examgen: AI_SERVICE_URL not set — cannot generate items")
	}

	ref := store.NewReferenceStore(pool)
	examStore := store.NewExamStore(pool)
	lessons := store.NewLessonStore(pool)

	// Resolve reference ids.
	certID, err := certificateID(ctx, ref)
	if err != nil {
		log.Fatalf("examgen: certificate %s: %v", certCode, err)
	}
	langID, err := lessons.LanguageIDByCode(ctx, languageCode)
	if err != nil {
		log.Fatalf("examgen: language %s: %v", languageCode, err)
	}
	skillIDByCode, err := skillMap(ctx, ref)
	if err != nil {
		log.Fatalf("examgen: skills: %v", err)
	}
	bands, err := resolveBands(ctx, ref, *bandFlag)
	if err != nil {
		log.Fatalf("examgen: bands: %v", err)
	}
	parts, err := resolveParts(*partFlag)
	if err != nil {
		log.Fatalf("examgen: parts: %v", err)
	}

	// Plan: how many items to generate per (part, band) to reach K.
	seedBase := int(time.Now().UnixNano() % 1_000_000) // vary content across runs
	var jobs []job
	for _, b := range bands {
		lr := levelRange(b)
		for _, p := range parts {
			skillID, ok := skillIDByCode[p.Skill]
			if !ok {
				log.Printf("examgen: skip part %d — skill %q not found", p.PartNo, p.Skill)
				continue
			}
			have, err := examStore.CountItems(ctx, p.PartNo, lr)
			if err != nil {
				log.Printf("examgen: count P%d %s: %v", p.PartNo, b.LevelCode, err)
				continue
			}
			missing := *count - have
			log.Printf("plan  P%d %-20s %s: have=%d target=%d -> generate=%d",
				p.PartNo, b.LevelCode, lr, have, *count, maxInt(missing, 0))
			for i := 0; i < missing; i++ {
				jobs = append(jobs, job{
					part: p, bandCode: b.LevelCode, levelRange: lr, skillID: skillID,
					seed: seedBase + len(jobs), topic: topicFor(p.PartNo, have+i),
				})
			}
		}
	}

	if len(jobs) == 0 {
		log.Printf("examgen: nothing to generate — bank already at target")
		return
	}
	log.Printf("examgen: %d item(s) to generate, concurrency=%d", len(jobs), *parallel)

	// Run with bounded concurrency. Per-item failures are logged and skipped;
	// they never abort the run (g.Go always returns nil).
	var mu sync.Mutex
	inserted, dup, failed := 0, 0, 0
	g, gctx := errgroup.WithContext(ctx)
	g.SetLimit(*parallel)
	for i := range jobs {
		jb := jobs[i]
		g.Go(func() error {
			if *delay > 0 {
				time.Sleep(*delay)
			}
			ok, isDup, err := generateOne(gctx, ai, examStore, certID, jb.skillID, langID, jb)
			mu.Lock()
			switch {
			case err != nil:
				failed++
			case isDup:
				dup++
			case ok:
				inserted++
			}
			mu.Unlock()
			if err != nil {
				log.Printf("  fail  P%d %s (seed=%d): %v", jb.part.PartNo, jb.bandCode, jb.seed, err)
			}
			return nil
		})
	}
	_ = g.Wait()

	log.Printf("examgen done: inserted=%d duplicate=%d failed=%d", inserted, dup, failed)

	// Final inventory per (part, band).
	for _, b := range bands {
		lr := levelRange(b)
		for _, p := range parts {
			if n, err := examStore.CountItems(ctx, p.PartNo, lr); err == nil {
				log.Printf("stock P%d %-20s: %d", p.PartNo, b.LevelCode, n)
			}
		}
	}
}

// generateOne generates one exam item and stores it. Returns (stored, duplicate, err).
func generateOne(ctx context.Context, ai *aiservice.Client, examStore *store.ExamStore,
	certID, skillID, langID string, jb job) (bool, bool, error) {
	part := jb.part.PartNo
	seed := jb.seed
	res, err := ai.GenerateExam(ctx, aiservice.GenerateParams{
		Cert:         certCode,
		Skill:        jb.part.Skill,
		Part:         &part,
		LevelRange:   jb.levelRange,
		Topic:        jb.topic,
		NumQuestions: numQuestionsFor(part),
		Seed:         &seed,
	})
	if err != nil {
		return false, false, err
	}
	ins, err := examStore.InsertItem(ctx, store.ExamItemParams{
		CertificateID: certID,
		SkillID:       skillID,
		LanguageID:    langID,
		LevelRange:    jb.levelRange,
		Topic:         jb.topic,
		Part:          part,
		Content:       res.Content,
		ContentHash:   res.ContentHash,
		AudioURL:      res.AudioURL(),
	})
	if err != nil {
		return false, false, err
	}
	return ins, !ins, nil
}
