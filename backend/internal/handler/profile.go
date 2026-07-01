package handler

import (
	"errors"
	"net/http"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// ProfileHandler serves user-editable profile settings (Profile screen).
type ProfileHandler struct {
	profile *service.ProfileService
}

func NewProfileHandler(p *service.ProfileService) *ProfileHandler {
	return &ProfileHandler{profile: p}
}

type dailyGoalReq struct {
	Minutes int `json:"minutes"`
}

// SetDailyGoal: POST /me/daily-goal
func (h *ProfileHandler) SetDailyGoal(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	var req dailyGoalReq
	if !decode(w, r, &req) {
		return
	}
	if err := h.profile.SetDailyGoal(r.Context(), uid, req.Minutes); err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidInput):
			httpx.Error(w, http.StatusBadRequest, "invalid_input", "Mục tiêu không hợp lệ.")
		case errors.Is(err, service.ErrNoTarget):
			httpx.Error(w, http.StatusConflict, "onboarding_required", "Bạn cần hoàn tất thiết lập lộ trình trước.")
		default:
			httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
		}
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true, "minutes": req.Minutes})
}
