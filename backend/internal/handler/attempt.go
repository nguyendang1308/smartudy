package handler

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
)

// AttemptHandler serves POST /nodes/{node_id}/submit.
type AttemptHandler struct {
	svc *service.AttemptService
}

func NewAttemptHandler(svc *service.AttemptService) *AttemptHandler {
	return &AttemptHandler{svc: svc}
}

// Submit: POST /nodes/{node_id}/submit
func (h *AttemptHandler) Submit(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	nodeID := chi.URLParam(r, "node_id")
	if nodeID == "" {
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Thiếu node_id.")
		return
	}
	var req service.SubmitParams
	if !decode(w, r, &req) {
		return
	}
	res, err := h.svc.Submit(r.Context(), uid, nodeID, req)
	if err != nil {
		writeLessonError(w, err) // shared error mapping with the lesson handler
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}
