// Package tts is a thin HTTP client for the external TTS service (Kokoro on the
// LLM server). The service auto-detects the accent region from the voice name
// (af/am = American, bf/bm = British) and exposes:
//
//	POST /tts        {text, voice, speed} -> WAV audio (binary)
//	POST /tts/store  {text, voice, speed} -> {"url": ...} (stored in MinIO, cached)
//
// Base address comes from TTS_BASE_URL.
package tts

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Client calls the TTS service.
type Client struct {
	baseURL string
	http    *http.Client
}

// New builds a Client. An empty baseURL yields a client whose Configured()
// reports false (callers can degrade gracefully).
func New(baseURL string, timeout time.Duration) *Client {
	if timeout <= 0 {
		timeout = 30 * time.Second
	}
	return &Client{baseURL: baseURL, http: &http.Client{Timeout: timeout}}
}

// Configured reports whether a TTS URL was provided.
func (c *Client) Configured() bool { return c.baseURL != "" }

type ttsRequest struct {
	Text  string  `json:"text"`
	Voice string  `json:"voice"`
	Speed float64 `json:"speed"`
}

func req(text, voice string, speed float64) ttsRequest {
	if speed <= 0 {
		speed = 1.0
	}
	return ttsRequest{Text: text, Voice: voice, Speed: speed}
}

// Synthesize calls POST /tts and returns the raw audio bytes plus the
// response Content-Type (e.g. "audio/wav").
func (c *Client) Synthesize(ctx context.Context, text, voice string, speed float64) ([]byte, string, error) {
	if !c.Configured() {
		return nil, "", fmt.Errorf("tts: not configured")
	}
	resp, err := c.post(ctx, "/tts", req(text, voice, speed))
	if err != nil {
		return nil, "", err
	}
	defer func() { _ = resp.Body.Close() }()

	// Cap at 25 MiB — a short sample clip is well under that.
	audio, err := io.ReadAll(io.LimitReader(resp.Body, 25<<20))
	if err != nil {
		return nil, "", fmt.Errorf("tts: read audio: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", fmt.Errorf("tts: status %d: %s", resp.StatusCode, string(audio))
	}
	ct := resp.Header.Get("Content-Type")
	if ct == "" {
		ct = "audio/wav"
	}
	return audio, ct, nil
}

// SynthesizeStore calls POST /tts/store and returns the stored audio URL. Used
// for cacheable, reusable clips (e.g. fixed voice previews, listening lessons).
func (c *Client) SynthesizeStore(ctx context.Context, text, voice string, speed float64) (string, error) {
	if !c.Configured() {
		return "", fmt.Errorf("tts: not configured")
	}
	resp, err := c.post(ctx, "/tts/store", req(text, voice, speed))
	if err != nil {
		return "", err
	}
	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", fmt.Errorf("tts: read body: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("tts: status %d: %s", resp.StatusCode, string(raw))
	}
	var out struct {
		URL string `json:"url"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", fmt.Errorf("tts: decode body: %w", err)
	}
	if out.URL == "" {
		return "", fmt.Errorf("tts: response missing url")
	}
	return out.URL, nil
}

func (c *Client) post(ctx context.Context, path string, body ttsRequest) (*http.Response, error) {
	buf, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, bytes.NewReader(buf))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	resp, err := c.http.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("tts: request failed: %w", err)
	}
	return resp, nil
}
