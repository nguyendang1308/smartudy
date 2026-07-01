package handler

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// CompanionHandler exposes the public companion list + voice preview used by the
// onboarding companion-chooser. These are intentionally unauthenticated so the
// FE can play the preview directly via an <audio> element.
type CompanionHandler struct {
	svc *service.CompanionService
}

func NewCompanionHandler(svc *service.CompanionService) *CompanionHandler {
	return &CompanionHandler{svc: svc}
}

// List: GET /companions
func (h *CompanionHandler) List(w http.ResponseWriter, r *http.Request) {
	companions, err := h.svc.List(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "internal_error", "Không tải được danh sách bạn đồng hành.")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"companions": companions})
}

// PreviewVoice: GET|POST /companions/{slug}/preview-voice → streams WAV audio.
func (h *CompanionHandler) PreviewVoice(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if slug == "" {
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Thiếu slug nhân vật.")
		return
	}

	audio, contentType, err := h.svc.PreviewVoice(r.Context(), slug)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrCompanionNotFound):
			httpx.Error(w, http.StatusNotFound, "companion_not_found", "Không tìm thấy bạn đồng hành.")
		case errors.Is(err, service.ErrVoiceNotConfigured):
			httpx.Error(w, http.StatusNotFound, "voice_not_configured", "Nhân vật này chưa có giọng đọc.")
		case errors.Is(err, service.ErrTTSUnavailable):
			httpx.Error(w, http.StatusBadGateway, "tts_unavailable", "Không tạo được giọng đọc lúc này, vui lòng thử lại.")
		default:
			httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
		}
		return
	}

	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "public, max-age=86400") // fixed line per voice
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(audio)
}
