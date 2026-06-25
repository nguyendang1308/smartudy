package handler

import (
	"errors"
	"net/http"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// HomeHandler serves the Home, Journey, and daily-quests read endpoints.
type HomeHandler struct {
	home    *service.HomeService
	journey *service.JourneyService
}

func NewHomeHandler(home *service.HomeService, journey *service.JourneyService) *HomeHandler {
	return &HomeHandler{home: home, journey: journey}
}

// Home: GET /home
func (h *HomeHandler) Home(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	payload, err := h.home.Home(r.Context(), uid)
	if err != nil {
		writeHomeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, payload)
}

// Journey: GET /journey
func (h *HomeHandler) Journey(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	m, err := h.journey.Map(r.Context(), uid)
	if err != nil {
		writeHomeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, m)
}

// QuestsToday: GET /quests/today
func (h *HomeHandler) QuestsToday(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	quests, err := h.home.QuestsToday(r.Context(), uid)
	if err != nil {
		writeHomeError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"quests": quests})
}

func writeHomeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrNoTarget):
		httpx.Error(w, http.StatusConflict, "onboarding_required", "Bạn cần hoàn tất thiết lập lộ trình trước.")
	default:
		httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
	}
}
