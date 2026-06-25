package handler

import (
	"errors"
	"net/http"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/middleware"
	"smartudy/backend/internal/service"
	"smartudy/backend/internal/store"
)

// OnboardingHandler exposes the /onboarding endpoints (all require auth).
type OnboardingHandler struct {
	svc *service.OnboardingService
}

func NewOnboardingHandler(svc *service.OnboardingService) *OnboardingHandler {
	return &OnboardingHandler{svc: svc}
}

// userID pulls the authenticated user id from the JWT claims; writes 401 if absent.
func userID(w http.ResponseWriter, r *http.Request) (string, bool) {
	claims, ok := middleware.ClaimsFrom(r.Context())
	if !ok || claims.Subject == "" {
		httpx.Error(w, http.StatusUnauthorized, "unauthorized", "Cần đăng nhập.")
		return "", false
	}
	return claims.Subject, true
}

// Status: GET /onboarding/status
func (h *OnboardingHandler) Status(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	st, err := h.svc.Status(r.Context(), uid)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, st)
}

// Options: GET /onboarding/options
func (h *OnboardingHandler) Options(w http.ResponseWriter, r *http.Request) {
	if _, ok := userID(w, r); !ok {
		return
	}
	opts, err := h.svc.Options(r.Context())
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, opts)
}

type targetReq struct {
	CertificateID string `json:"certificate_id"`
	CertMode      int    `json:"cert_mode"`
}

// SetTarget: POST /onboarding/target
func (h *OnboardingHandler) SetTarget(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	var req targetReq
	if !decode(w, r, &req) {
		return
	}
	if err := h.svc.SetTarget(r.Context(), uid, req.CertificateID, req.CertMode); err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true})
}

type selfAssessmentReq struct {
	Assessments []struct {
		SkillID string `json:"skill_id"`
		Score   int    `json:"score"`
	} `json:"assessments"`
}

// SubmitSelfAssessment: POST /onboarding/self-assessment
func (h *OnboardingHandler) SubmitSelfAssessment(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	var req selfAssessmentReq
	if !decode(w, r, &req) {
		return
	}
	items := make([]store.SelfAssessment, len(req.Assessments))
	for i, a := range req.Assessments {
		items[i] = store.SelfAssessment{SkillID: a.SkillID, Score: a.Score}
	}
	res, err := h.svc.SubmitSelfAssessment(r.Context(), uid, items)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// GeneratePlacement: POST /onboarding/placement-test
func (h *OnboardingHandler) GeneratePlacement(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	test, err := h.svc.GeneratePlacement(r.Context(), uid)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"test_id":       test.TestID,
		"questions":     test.Questions,
		"fallback_used": test.FallbackUsed,
	})
}

type submitTestReq struct {
	TestID  string                    `json:"test_id"`
	Answers []service.SubmittedAnswer `json:"answers"`
}

// SubmitPlacement: POST /onboarding/placement-test/submit
func (h *OnboardingHandler) SubmitPlacement(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	var req submitTestReq
	if !decode(w, r, &req) {
		return
	}
	if req.TestID == "" {
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Thiếu test_id.")
		return
	}
	res, err := h.svc.SubmitPlacement(r.Context(), uid, req.TestID, req.Answers)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"band":        res.LevelCode,
		"level_label": res.Label,
		"cefr":        res.CEFR,
		"range":       res.BandRange,
		"correct":     res.Correct,
		"total":       res.Total,
	})
}

// SkipTest: POST /onboarding/skip-test
func (h *OnboardingHandler) SkipTest(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	band, err := h.svc.SkipTest(r.Context(), uid)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"band":        band.LevelCode,
		"level_label": band.Label,
		"cefr":        band.CEFR,
		"range":       band.Range,
	})
}

type companionReq struct {
	CompanionID string `json:"companion_id"`
}

// SetCompanion: POST /onboarding/companion
func (h *OnboardingHandler) SetCompanion(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	var req companionReq
	if !decode(w, r, &req) {
		return
	}
	if err := h.svc.SetCompanion(r.Context(), uid, req.CompanionID); err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"ok": true})
}

// Complete: POST /onboarding/complete
func (h *OnboardingHandler) Complete(w http.ResponseWriter, r *http.Request) {
	uid, ok := userID(w, r)
	if !ok {
		return
	}
	res, err := h.svc.Complete(r.Context(), uid)
	if err != nil {
		writeOnboardingError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// writeOnboardingError maps onboarding service errors to HTTP responses.
func writeOnboardingError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "invalid_input", "Dữ liệu không hợp lệ.")
	case errors.Is(err, service.ErrInvalidCertMode):
		httpx.Error(w, http.StatusBadRequest, "invalid_cert_mode", "Chế độ chứng chỉ phải là 2 hoặc 4.")
	case errors.Is(err, service.ErrCertNotFound):
		httpx.Error(w, http.StatusBadRequest, "certificate_invalid", "Chứng chỉ không hợp lệ.")
	case errors.Is(err, service.ErrSkillNotFound):
		httpx.Error(w, http.StatusBadRequest, "skill_invalid", "Kỹ năng không hợp lệ hoặc chưa mở.")
	case errors.Is(err, service.ErrCompanionNotFound):
		httpx.Error(w, http.StatusBadRequest, "companion_invalid", "Bạn đồng hành không hợp lệ.")
	case errors.Is(err, service.ErrNoTarget):
		httpx.Error(w, http.StatusConflict, "no_target", "Bạn cần chọn mục tiêu trước.")
	case errors.Is(err, service.ErrNoAssessment):
		httpx.Error(w, http.StatusConflict, "no_assessment", "Bạn cần hoàn thành tự đánh giá trước.")
	case errors.Is(err, service.ErrTestNotAllowed):
		httpx.Error(w, http.StatusConflict, "test_not_applicable", "Trình độ này không cần làm bài test.")
	case errors.Is(err, service.ErrSkipNotAllowed):
		httpx.Error(w, http.StatusConflict, "skip_not_allowed", "Trình độ này cần làm bài test, không thể bỏ qua.")
	case errors.Is(err, service.ErrPlacementNotFound):
		httpx.Error(w, http.StatusNotFound, "placement_not_found", "Không tìm thấy bài test.")
	case errors.Is(err, service.ErrIncompleteOnboarding):
		httpx.Error(w, http.StatusConflict, "incomplete", "Bạn chưa hoàn thành đủ các bước.")
	case errors.Is(err, service.ErrAIUnavailable):
		httpx.Error(w, http.StatusBadGateway, "ai_unavailable", "Không tạo được bài test lúc này, vui lòng thử lại.")
	default:
		httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
	}
}
