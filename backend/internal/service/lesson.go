package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"smartudy/backend/internal/aiservice"
	"smartudy/backend/internal/journey"
	"smartudy/backend/internal/store"
)

// lessonQuestion is one MCQ kept server-side (answer + explanation included).
type lessonQuestion struct {
	ID          string   `json:"id"`
	Prompt      string   `json:"prompt"`
	Options     []string `json:"options"`
	AnswerIndex int      `json:"answer_index"`
	Explanation string   `json:"explanation"`
}

// lessonContent is the generated_contents.content jsonb shape for a node lesson.
// Reading carries Passage; Listening carries AudioURL (set on the row too) and
// is otherwise identical — that's the only structural difference between skills.
type lessonContent struct {
	Skill     string                 `json:"skill"`
	Part      int                    `json:"part,omitempty"` // 5|6 for grammar
	Passage   string                 `json:"passage,omitempty"`
	AudioURL  string                 `json:"audio_url,omitempty"`
	Script    []aiservice.ScriptLine `json:"script,omitempty"`
	Questions []lessonQuestion       `json:"questions"`
}

// LessonQuestionView is the answer-free question sent to the client.
type LessonQuestionView struct {
	ID      string   `json:"id"`
	Prompt  string   `json:"prompt"`
	Options []string `json:"options"`
}

// LessonView is the GET /nodes/{id}/lesson payload.
type LessonView struct {
	Node   LessonNodeView `json:"node"`
	Lesson LessonBodyView `json:"lesson"`
}

type LessonNodeView struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Skill string `json:"skill"`          // skill code: reading | listening | grammar
	Type  string `json:"type"`           // node_type
	Part  int    `json:"part,omitempty"` // 5|6 for grammar
}

type LessonBodyView struct {
	Part       int                  `json:"part,omitempty"` // 5|6 for grammar
	Passage    string               `json:"passage,omitempty"`
	AudioURL   string               `json:"audio_url,omitempty"`
	Transcript string               `json:"transcript,omitempty"`
	Questions  []LessonQuestionView `json:"questions"`
}

// CheckParams is the POST /nodes/{id}/check request: reveal one question's verdict.
type CheckParams struct {
	QuestionID  string `json:"question_id"`
	ChoiceIndex int    `json:"choice_index"`
}

// CheckResult is the POST /nodes/{id}/check response for a single question.
type CheckResult struct {
	IsCorrect   bool   `json:"is_correct"`
	AnswerIndex int    `json:"answer_index"`
	Explanation string `json:"explanation"`
}

// questionsPerLesson is the default MCQ count for a plain lesson node. Per-node-
// type counts + difficulty come from the journey template (journey.SpecFor):
// checkpoint nodes have more questions, boss nodes are longer + harder. Kept as a
// fallback for node types the template doesn't recognize.
const questionsPerLesson = 5

// genSpec resolves the question count + difficulty for a node from the journey
// template's per-node-type spec (config-driven). Reward nodes carry no quiz.
func genSpec(nodeType string) (numQuestions int, difficulty string) {
	spec, ok := journey.SpecFor(nodeType)
	if !ok || spec.Questions == 0 {
		return questionsPerLesson, journey.DiffMedium
	}
	return spec.Questions, spec.Difficulty
}

// LessonService serves a node's lesson, generating + caching content on demand.
type LessonService struct {
	ai     aiGenerator
	store  *store.LessonStore
	ref    *store.ReferenceStore
	reward RewardConfig
}

func NewLessonService(ai aiGenerator, ls *store.LessonStore, ref *store.ReferenceStore, reward RewardConfig) *LessonService {
	return &LessonService{ai: ai, store: ls, ref: ref, reward: reward}
}

// resolveSkill picks the skill to generate/serve a node's quiz.
//   - lesson nodes carry an explicit skill_id (reading/listening).
//   - checkpoint/boss nodes carry NO skill_id (they "mix skills") but ARE quizzes:
//     default them to reading so they generate a review/challenge quiz.
//   - anything else (reward, or a lesson with no skill) is not a playable lesson.
func (s *LessonService) resolveSkill(ctx context.Context, node *store.Node) (string, *store.Skill, error) {
	if node.SkillID != nil {
		sk, err := s.ref.GetSkill(ctx, *node.SkillID)
		if err != nil {
			return "", nil, err
		}
		return sk.Code, sk, nil
	}
	if node.NodeType == "checkpoint" || node.NodeType == "boss" {
		sk, err := s.skillByCode(ctx, "reading")
		if err != nil {
			return "", nil, err
		}
		return sk.Code, sk, nil
	}
	return "", nil, ErrNotALesson
}

// skillByCode looks up a skill row by its code (e.g. "reading").
func (s *LessonService) skillByCode(ctx context.Context, code string) (*store.Skill, error) {
	skills, err := s.ref.ListSkills(ctx, false)
	if err != nil {
		return nil, err
	}
	for i := range skills {
		if skills[i].Code == code {
			return &skills[i], nil
		}
	}
	return nil, ErrNotALesson
}

// Lesson loads (and lazily generates) the lesson for a node, after verifying the
// node belongs to the user's journey and is accessible (active, or done for
// review). Answers/explanations are never included in the response.
func (s *LessonService) Lesson(ctx context.Context, userID, nodeID string) (*LessonView, error) {
	node, err := s.store.GetNode(ctx, nodeID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeNotFound
	}
	if err != nil {
		return nil, err
	}

	// Ownership + access: must have a progress row that is active or done.
	prog, err := s.store.GetProgress(ctx, userID, nodeID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeLocked
	}
	if err != nil {
		return nil, err
	}
	if prog.Status != "active" && prog.Status != "done" {
		return nil, ErrNodeLocked
	}

	skillCode, sk, err := s.resolveSkill(ctx, node)
	if err != nil {
		return nil, err
	}

	// Ensure content exists (generate + cache + link on first access).
	contentID := node.ContentID
	if contentID == nil {
		id, err := s.generateAndLink(ctx, node, sk)
		if err != nil {
			return nil, err
		}
		contentID = &id
	}

	raw, audioURL, err := s.store.GetContent(ctx, *contentID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoContent
	}
	if err != nil {
		return nil, err
	}
	var content lessonContent
	if err := json.Unmarshal(raw, &content); err != nil {
		return nil, err
	}
	// Listening: prefer the row's audio_url (the canonical location).
	if audioURL != "" {
		content.AudioURL = audioURL
	}

	// Listening: include the readable transcript so the FE can offer a
	// "view transcript" toggle (the FE gates display until after answering).
	// The audio already contains it, so this leaks no answers. Reading omits it.
	transcript := ""
	if skillCode == "listening" {
		transcript = scriptTranscript(content.Script)
	}

	part := 0
	if node.Part != nil {
		part = *node.Part
	}
	return &LessonView{
		Node: LessonNodeView{ID: node.ID, Title: node.Title, Skill: skillCode, Type: node.NodeType, Part: part},
		Lesson: LessonBodyView{
			Part:       part,
			Passage:    content.Passage,
			AudioURL:   content.AudioURL,
			Transcript: transcript,
			Questions:  clientQuestions(content.Questions),
		},
	}, nil
}

// scriptTranscript joins a listening script into readable "Speaker: text" lines.
// Returns "" when there is no script (e.g. reading, or audio without a script).
func scriptTranscript(script []aiservice.ScriptLine) string {
	if len(script) == 0 {
		return ""
	}
	lines := make([]string, 0, len(script))
	for _, l := range script {
		speaker := strings.TrimSpace(l.Speaker)
		text := strings.TrimSpace(l.Text)
		if speaker != "" {
			lines = append(lines, speaker+": "+text)
		} else {
			lines = append(lines, text)
		}
	}
	return strings.Join(lines, "\n")
}

// CheckAnswer reveals one question's verdict + explanation WITHOUT any write,
// reward, or progress change. It enforces the same node-access check as the
// lesson flow (node must belong to the user's journey and be active or done),
// then loads the real answers from the node's generated content. This is a pure
// read/preview that powers the per-question "check as you go" UX.
func (s *LessonService) CheckAnswer(ctx context.Context, userID, nodeID string, p CheckParams) (*CheckResult, error) {
	if p.ChoiceIndex < 0 || p.ChoiceIndex > 3 {
		return nil, ErrBadSubmission
	}

	node, err := s.store.GetNode(ctx, nodeID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeNotFound
	}
	if err != nil {
		return nil, err
	}

	// Ownership + access: must have a progress row that is active or done.
	prog, err := s.store.GetProgress(ctx, userID, nodeID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNodeLocked
	}
	if err != nil {
		return nil, err
	}
	if prog.Status != "active" && prog.Status != "done" {
		return nil, ErrNodeLocked
	}

	// The lesson (and its content) must already have been fetched/generated.
	if node.ContentID == nil {
		return nil, ErrNoContent
	}
	raw, _, err := s.store.GetContent(ctx, *node.ContentID)
	if errors.Is(err, store.ErrNotFound) {
		return nil, ErrNoContent
	}
	if err != nil {
		return nil, err
	}
	var content lessonContent
	if err := json.Unmarshal(raw, &content); err != nil {
		return nil, err
	}

	q, ok := findQuestion(content.Questions, p.QuestionID)
	if !ok {
		return nil, ErrQuestionNotFound
	}
	return &CheckResult{
		IsCorrect:   p.ChoiceIndex == q.AnswerIndex,
		AnswerIndex: q.AnswerIndex,
		Explanation: q.Explanation,
	}, nil
}

// findQuestion returns the question with the given id (and whether it was found).
func findQuestion(qs []lessonQuestion, id string) (lessonQuestion, bool) {
	for _, q := range qs {
		if q.ID == id {
			return q, true
		}
	}
	return lessonQuestion{}, false
}

// clientQuestions strips answer_index + explanation.
func clientQuestions(qs []lessonQuestion) []LessonQuestionView {
	out := make([]LessonQuestionView, len(qs))
	for i, q := range qs {
		out[i] = LessonQuestionView{ID: q.ID, Prompt: q.Prompt, Options: q.Options}
	}
	return out
}

// generateAndLink calls the ai-service, persists/caches the content, and links
// it to the node. Returns the generated_contents id. AI failure -> ErrAIUnavailable.
func (s *LessonService) generateAndLink(ctx context.Context, node *store.Node, sk *store.Skill) (string, error) {
	if !s.ai.Configured() {
		// Fallback so the FE isn't stuck when ai-service is disabled in dev.
		return s.persistFallback(ctx, node, sk)
	}

	topic := topicFor(sk.Code, node.Topic, node.Title)
	cert, err := s.ref.GetCertificate(ctx, node.CertificateID)
	if err != nil {
		return "", err
	}
	numQuestions, difficulty := genSpec(node.NodeType)
	part := 0
	if node.Part != nil {
		part = *node.Part
	}
	if sk.Code == "grammar" {
		// Part 6 (cloze) is short (3-4 blanks); Part 5 (sentences) a bit longer.
		if part == 6 {
			numQuestions = 4
		} else {
			numQuestions = 6
		}
	}
	res, err := s.ai.Generate(ctx, aiservice.GenerateParams{
		Cert:         cert.Code,
		Skill:        sk.Code,
		Part:         node.Part,
		LevelRange:   node.LevelRange,
		Topic:        topic,
		NumQuestions: numQuestions,
		Difficulty:   difficulty,
	})
	if err != nil {
		return "", ErrAIUnavailable
	}

	qs := make([]lessonQuestion, 0, len(res.Questions()))
	for _, q := range res.Questions() {
		qs = append(qs, lessonQuestion{
			ID: q.ID, Prompt: q.Prompt, Options: q.Options,
			AnswerIndex: q.AnswerIndex, Explanation: q.Explanation,
		})
	}
	content := lessonContent{Skill: sk.Code, Part: part, Questions: qs}
	audioURL := ""
	if sk.Code == "listening" {
		// Listening: ai-service attaches audio_url; that's the only difference.
		audioURL = res.AudioURL()
		content.AudioURL = audioURL
		content.Script = res.Content.Script // store the script so /lesson can build a transcript
	} else {
		// Reading passage, or (grammar Part 6) the cloze passage with blanks.
		content.Passage = res.Passage()
	}

	hash := res.ContentHash
	if hash == "" {
		hash = node.ID // fallback so the unique constraint still holds per-node
	}
	return s.persist(ctx, node, sk, content, hash, topic, audioURL)
}

// persistFallback stores a built-in sample lesson (ai-service not configured).
func (s *LessonService) persistFallback(ctx context.Context, node *store.Node, sk *store.Skill) (string, error) {
	numQuestions, _ := genSpec(node.NodeType)
	part := 0
	if node.Part != nil {
		part = *node.Part
	}
	if sk.Code == "grammar" {
		if part == 6 {
			numQuestions = 4
		} else {
			numQuestions = 6
		}
	}
	qs := make([]lessonQuestion, 0, numQuestions)
	// grammar reuses the reading fill-in bank (prompts already contain "____").
	bankCode := sk.Code
	if sk.Code == "grammar" {
		bankCode = "reading"
	}
	for i, q := range fallbackQuestions(bankCode, numQuestions) {
		qs = append(qs, lessonQuestion{
			ID:          sk.Code + "-" + strconv.Itoa(i+1),
			Prompt:      q.Prompt,
			Options:     q.Options,
			AnswerIndex: q.AnswerIndex,
			Explanation: q.Explanation,
		})
	}
	content := lessonContent{Skill: sk.Code, Part: part, Questions: qs}
	if sk.Code == "grammar" && part == 6 {
		// Cloze passage with one numbered blank per question (sample).
		p := "Thông báo mẫu (ai-service chưa cấu hình). "
		for i := 1; i <= numQuestions; i++ {
			p += fmt.Sprintf("Sentence %d ___(%d)___ here. ", i, i)
		}
		content.Passage = p
	} else if sk.Code != "listening" {
		content.Passage = "Sample passage (ai-service chưa cấu hình)."
	}
	// Per-node hash so the unique constraint holds without colliding cache rows.
	return s.persist(ctx, node, sk, content, "fallback-"+node.ID, topicFor(sk.Code, node.Topic, node.Title), "")
}

func (s *LessonService) persist(ctx context.Context, node *store.Node, sk *store.Skill, content lessonContent, hash, topic, audioURL string) (string, error) {
	blob, err := json.Marshal(content)
	if err != nil {
		return "", err
	}
	langID, err := s.store.LanguageIDByCode(ctx, "en")
	if err != nil {
		return "", err
	}
	contentID, err := s.store.UpsertContent(ctx, store.UpsertContentParams{
		CertificateID: node.CertificateID,
		SkillID:       sk.ID,
		LanguageID:    langID,
		LevelRange:    node.LevelRange,
		Topic:         topic,
		Content:       blob,
		ContentHash:   hash,
		AudioURL:      audioURL,
	})
	if err != nil {
		return "", err
	}
	if err := s.store.LinkNodeContent(ctx, node.ID, contentID); err != nil {
		return "", err
	}
	return contentID, nil
}

// ---- topic derivation (extension point) ----

// topicBank is a per-skill TOEIC topic list. Extension point: swap for a
// per-band bank or a topic table keyed on the node's level_range.
var topicBank = map[string][]string{
	"reading":   {"At the office", "A business email", "A product notice", "Travel itinerary", "A job advertisement"},
	"listening": {"Hotel check-in", "A phone message", "An office conversation", "A public announcement", "Ordering at a restaurant"},
}

// topicFor derives a TOEIC topic for a node. It prefers the node's stored topic
// (the chapter theme from the structured journey template), then the node title,
// then the per-skill topic bank.
func topicFor(skillCode, nodeTopic, nodeTitle string) string {
	if t := strings.TrimSpace(nodeTopic); t != "" {
		return t
	}
	if t := strings.TrimSpace(nodeTitle); t != "" {
		return t
	}
	if bank := topicBank[skillCode]; len(bank) > 0 {
		return bank[0]
	}
	return "General English"
}
