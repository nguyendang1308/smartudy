package handler

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// LessonHandler serves GET /nodes/{node_id}/lesson.
type LessonHandler struct {
	svc *service.LessonService
}

func NewLessonHandler(svc *service.LessonService) *LessonHandler {
	return &LessonHandler{svc: svc}
}

// Lesson: GET /nodes/{node_id}/lesson
func (h *LessonHandler) Lesson(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	nodeID := chi.URLParam(r, "node_id")
	if nodeID == "" {
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Thiếu node_id.")
		return
	}
	view, err := h.svc.Lesson(r.Context(), uid, nodeID)
	if err != nil {
		writeLessonError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, view)
}

// Check: POST /nodes/{node_id}/check
// Reveals one question's verdict + explanation (pure preview, no writes/reward).
func (h *LessonHandler) Check(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	nodeID := chi.URLParam(r, "node_id")
	if nodeID == "" {
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Thiếu node_id.")
		return
	}
	var req service.CheckParams
	if !decode(w, r, &req) {
		return
	}
	res, err := h.svc.CheckAnswer(r.Context(), uid, nodeID, req)
	if err != nil {
		writeLessonError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// writeLessonError maps lesson/attempt service errors to HTTP responses.
func writeLessonError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrNodeNotFound):
		httpx.Error(w, http.StatusNotFound, "node_not_found", "Không tìm thấy bài học.")
	case errors.Is(err, service.ErrNodeLocked):
		httpx.Error(w, http.StatusForbidden, "node_locked", "Bài học chưa được mở khóa.")
	case errors.Is(err, service.ErrNotALesson):
		httpx.Error(w, http.StatusBadRequest, "not_a_lesson", "Nút này không phải bài học.")
	case errors.Is(err, service.ErrNoContent):
		httpx.Error(w, http.StatusConflict, "no_content", "Bài học chưa có nội dung, vui lòng tải lại.")
	case errors.Is(err, service.ErrQuestionNotFound):
		httpx.Error(w, http.StatusNotFound, "question_not_found", "Không tìm thấy câu hỏi.")
	case errors.Is(err, service.ErrBadSubmission):
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Bài nộp không hợp lệ.")
	case errors.Is(err, service.ErrAIUnavailable):
		httpx.Error(w, http.StatusBadGateway, "ai_unavailable", "Không tạo được bài học lúc này, vui lòng thử lại.")
	default:
		httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
	}
}
