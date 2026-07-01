package handler

import (
	"errors"
	"net/http"
	"strconv"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// ProgressHandler serves the analytics screen (GET /progress).
type ProgressHandler struct {
	progress *service.ProgressService
}

func NewProgressHandler(p *service.ProgressService) *ProgressHandler {
	return &ProgressHandler{progress: p}
}

// Progress: GET /progress?range=14
func (h *ProgressHandler) Progress(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	rangeDays := 14
	if q := r.URL.Query().Get("range"); q != "" {
		if v, err := strconv.Atoi(q); err == nil && v > 0 {
			rangeDays = v
		}
	}
	payload, err := h.progress.Progress(r.Context(), uid, rangeDays)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrNoTarget):
			httpx.Error(w, http.StatusConflict, "onboarding_required", "Bạn cần hoàn tất thiết lập lộ trình trước.")
		default:
			httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
		}
		return
	}
	httpx.JSON(w, http.StatusOK, payload)
}
