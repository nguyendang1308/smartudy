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
	"strings"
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
// questions plus their source context (reading passage or listening script),
// so the client can show what each question refers to.
type lessonContent struct {
	Questions []Question   `json:"questions"`
	Passage   string       `json:"passage"`
	Script    []ScriptLine `json:"script"`
}

// GenerateParams is the POST /generate request body (matches LessonParams).
type GenerateParams struct {
	Cert         string `json:"cert"`
	Skill        string `json:"skill"`
	LevelRange   string `json:"level_range"`
	Topic        string `json:"topic"`
	NumQuestions int    `json:"num_questions"`
	Seed         *int   `json:"seed,omitempty"`
}

// GenerateResult is the parsed /generate response.
type GenerateResult struct {
	ContentHash  string        `json:"content_hash"`
	Provider     string        `json:"provider"`
	FallbackUsed bool          `json:"fallback_used"`
	Content      lessonContent `json:"content"`
}

// Questions returns the generated questions from a result.
func (r *GenerateResult) Questions() []Question { return r.Content.Questions }

// Context returns the source material the questions refer to: the reading
// passage, or the listening dialogue rendered as "Speaker: line" rows.
func (r *GenerateResult) Context() string {
	if r.Content.Passage != "" {
		return r.Content.Passage
	}
	if len(r.Content.Script) > 0 {
		var b strings.Builder
		for _, l := range r.Content.Script {
			b.WriteString(l.Speaker)
			b.WriteString(": ")
			b.WriteString(l.Text)
			b.WriteString("\n")
		}
		return strings.TrimRight(b.String(), "\n")
	}
	return ""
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

	var out GenerateResult
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("aiservice: decode body: %w", err)
	}
	if len(out.Content.Questions) == 0 {
		return nil, fmt.Errorf("aiservice: no questions in response")
	}
	return &out, nil
}
