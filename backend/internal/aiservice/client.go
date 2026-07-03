// Package aiservice is a thin HTTP client for the Python ai-service
// (POST /generate). Used by the placement-test flow to source questions.
package aiservice

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Question mirrors a single generated MCQ. answer_index is the correct option
// (0..3) and is kept server-side — never sent to the client during a test.
type Question struct {
	ID          string   `json:"id"`
	Type        string   `json:"type"`
	Prompt      string   `json:"prompt"`
	Options     []string `json:"options"`
	AnswerIndex int      `json:"answer_index"`
	Explanation string   `json:"explanation"`
}

// ScriptLine is one line of a listening dialogue.
type ScriptLine struct {
	Speaker string `json:"speaker"`
	Text    string `json:"text"`
}

// lessonContent is the subset of a generated lesson we use for placement: the
// questions plus their source material — a reading passage, or (for listening)
// the dialogue script and the synthesized audio_url the client plays.
type lessonContent struct {
	Questions []Question   `json:"questions"`
	Passage   string       `json:"passage"`
	Script    []ScriptLine `json:"script"`
	AudioURL  string       `json:"audio_url"`
}

// GenerateParams is the POST /generate request body (matches LessonParams).
type GenerateParams struct {
	Cert  string `json:"cert"`
	Skill string `json:"skill"`
	// Part is required when Skill == "grammar" (5 = Incomplete Sentences,
	// 6 = Text Completion) and for exam items (2..7). Omitted otherwise.
	Part         *int   `json:"part,omitempty"`
	LevelRange   string `json:"level_range"`
	Topic        string `json:"topic"`
	NumQuestions int    `json:"num_questions"`
	// Difficulty hints the generator (easy|medium|hard). Driven by node type:
	// lessons=medium, checkpoints=medium, bosses=hard. Omitted when empty.
	Difficulty string `json:"difficulty,omitempty"`
	Seed       *int   `json:"seed,omitempty"`
	// Exam selects the exam item-bank models (parts 2..7). Count is an optional
	// quantity hint; the endpoint still returns one item per call.
	Exam  bool `json:"exam,omitempty"`
	Count *int `json:"count,omitempty"`
}

// GenerateResult is the parsed /generate response.
type GenerateResult struct {
	ContentHash  string        `json:"content_hash"`
	Provider     string        `json:"provider"`
	FallbackUsed bool          `json:"fallback_used"`
	AudioErr     bool          `json:"audio_error"`
	Content      lessonContent `json:"content"`
}

// Questions returns the generated questions from a result.
func (r *GenerateResult) Questions() []Question { return r.Content.Questions }

// Passage returns the reading passage (empty for listening lessons).
func (r *GenerateResult) Passage() string { return r.Content.Passage }

// AudioURL returns the synthesized listening audio (empty if none/failed).
func (r *GenerateResult) AudioURL() string { return r.Content.AudioURL }

// AudioError reports that a listening lesson came back without usable audio
// (either the service flagged it, or a script exists but no URL was produced).
func (r *GenerateResult) AudioError() bool {
	return r.AudioErr || (len(r.Content.Script) > 0 && r.Content.AudioURL == "")
}

// Client calls the ai-service.
type Client struct {
	baseURL string
	http    *http.Client
}

// New builds a Client. baseURL like "http://localhost:9000". An empty baseURL
// yields a client whose Configured() reports false (callers fall back).
func New(baseURL string, timeout time.Duration) *Client {
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	return &Client{baseURL: baseURL, http: &http.Client{Timeout: timeout}}
}

// Configured reports whether an ai-service URL was provided.
func (c *Client) Configured() bool { return c.baseURL != "" }

// Generate calls POST /generate and returns the parsed lesson. Any transport
// error, non-2xx status, or malformed body is returned as an error so the
// caller can map it to a 502.
func (c *Client) Generate(ctx context.Context, p GenerateParams) (*GenerateResult, error) {
	raw, err := c.post(ctx, p)
	if err != nil {
		return nil, err
	}
	var out GenerateResult
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("aiservice: decode body: %w", err)
	}
	if len(out.Content.Questions) == 0 {
		return nil, fmt.Errorf("aiservice: no questions in response")
	}
	return &out, nil
}

// ExamResult is a /generate response for an exam item. Content is kept raw so it
// can be stored verbatim in generated_contents; item shapes differ per part
// (Part 2 has no questions[] array, only options).
type ExamResult struct {
	ContentHash  string          `json:"content_hash"`
	Provider     string          `json:"provider"`
	FallbackUsed bool            `json:"fallback_used"`
	AudioErr     bool            `json:"audio_error"`
	Content      json.RawMessage `json:"content"`
}

// AudioURL extracts audio_url from the raw exam content (empty if none).
func (r *ExamResult) AudioURL() string {
	var c struct {
		AudioURL string `json:"audio_url"`
	}
	_ = json.Unmarshal(r.Content, &c)
	return c.AudioURL
}

// GenerateExam calls POST /generate with exam=true and returns the raw item.
// Unlike Generate it does NOT require a questions[] array (Part 2 has none).
func (c *Client) GenerateExam(ctx context.Context, p GenerateParams) (*ExamResult, error) {
	p.Exam = true
	raw, err := c.post(ctx, p)
	if err != nil {
		return nil, err
	}
	var out ExamResult
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("aiservice: decode body: %w", err)
	}
	if out.ContentHash == "" || len(out.Content) == 0 {
		return nil, fmt.Errorf("aiservice: empty exam item in response")
	}
	return &out, nil
}

// post sends the request and returns the raw response body (validated 2xx).
func (c *Client) post(ctx context.Context, p GenerateParams) ([]byte, error) {
	if !c.Configured() {
		return nil, fmt.Errorf("aiservice: not configured")
	}
	body, err := json.Marshal(p)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/generate", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("aiservice: request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, fmt.Errorf("aiservice: read body: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("aiservice: status %d: %s", resp.StatusCode, string(raw))
	}
	return raw, nil
}
