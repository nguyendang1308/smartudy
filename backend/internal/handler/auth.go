package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/service"
	"smartudy/backend/internal/store"
)

// AuthHandler exposes the registration / OTP / login endpoints.
type AuthHandler struct {
	auth *service.AuthService
}

func NewAuthHandler(auth *service.AuthService) *AuthHandler {
	return &AuthHandler{auth: auth}
}

// userDTO is the public shape of a user in responses.
type userDTO struct {
	ID            string `json:"id"`
	Email         string `json:"email"`
	Name          string `json:"name"`
	EmailVerified bool   `json:"email_verified"`
}

func toUserDTO(u *store.User) userDTO {
	return userDTO{ID: u.ID, Email: u.Email, Name: u.Name, EmailVerified: u.EmailVerified}
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		httpx.Error(w, http.StatusBadRequest, "bad_request", "Dữ liệu gửi lên không hợp lệ.")
		return false
	}
	return true
}

type registerReq struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

// Register handles POST /auth/register.
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerReq
	if !decode(w, r, &req) {
		return
	}
	email, err := h.auth.Register(r.Context(), req.Email, req.Password, req.Name)
	if err != nil {
		writeAuthError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"message": "Đã gửi mã xác thực tới email của bạn.",
		"email":   email,
	})
}

type verifyReq struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

// VerifyOTP handles POST /auth/verify-otp.
func (h *AuthHandler) VerifyOTP(w http.ResponseWriter, r *http.Request) {
	var req verifyReq
	if !decode(w, r, &req) {
		return
	}
	res, err := h.auth.VerifyOTP(r.Context(), req.Email, req.Code)
	if err != nil {
		writeAuthError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"token": res.Token,
		"user":  toUserDTO(res.User),
	})
}

type emailReq struct {
	Email string `json:"email"`
}

// ResendOTP handles POST /auth/resend-otp.
func (h *AuthHandler) ResendOTP(w http.ResponseWriter, r *http.Request) {
	var req emailReq
	if !decode(w, r, &req) {
		return
	}
	remaining, err := h.auth.ResendOTP(r.Context(), req.Email)
	switch {
	case errors.Is(err, service.ErrResendCooldown):
		secs := int(remaining.Seconds())
		w.Header().Set("Retry-After", strconv.Itoa(secs))
		httpx.ErrorWith(w, http.StatusTooManyRequests, "resend_cooldown",
			"Vui lòng đợi trước khi yêu cầu mã mới.", httpx.WithRetryAfter(secs))
		return
	case errors.Is(err, service.ErrResendLimit):
		httpx.Error(w, http.StatusTooManyRequests, "resend_limit",
			"Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau.")
		return
	case err != nil:
		writeAuthError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"message": "Nếu email hợp lệ, mã xác thực mới đã được gửi.",
	})
}

type loginReq struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// Login handles POST /auth/login.
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginReq
	if !decode(w, r, &req) {
		return
	}
	res, err := h.auth.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		writeAuthError(w, err)
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{
		"token": res.Token,
		"user":  toUserDTO(res.User),
	})
}

// writeAuthError maps service sentinel errors to HTTP responses.
func writeAuthError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrInvalidInput):
		httpx.Error(w, http.StatusBadRequest, "invalid_input",
			"Email hoặc mật khẩu không hợp lệ (mật khẩu tối thiểu 8 ký tự).")
	case errors.Is(err, service.ErrEmailTaken):
		httpx.Error(w, http.StatusConflict, "email_taken", "Email này đã được đăng ký.")
	case errors.Is(err, service.ErrInvalidCreds):
		httpx.Error(w, http.StatusUnauthorized, "invalid_credentials", "Email hoặc mật khẩu không đúng.")
	case errors.Is(err, service.ErrNotVerified):
		httpx.ErrorWith(w, http.StatusForbidden, "email_not_verified",
			"Email chưa được xác thực.", httpx.WithNeedVerify())
	case errors.Is(err, service.ErrNoActiveCode):
		httpx.Error(w, http.StatusBadRequest, "no_active_code",
			"Không có mã xác thực hợp lệ. Vui lòng yêu cầu gửi lại mã.")
	case errors.Is(err, service.ErrCodeExpired):
		httpx.Error(w, http.StatusBadRequest, "code_expired", "Mã xác thực đã hết hạn. Vui lòng gửi lại mã.")
	case errors.Is(err, service.ErrCodeMismatch):
		httpx.Error(w, http.StatusBadRequest, "code_mismatch", "Mã xác thực không đúng.")
	case errors.Is(err, service.ErrTooManyAttempts):
		httpx.Error(w, http.StatusTooManyRequests, "too_many_attempts",
			"Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.")
	default:
		// Resend throttling (cooldown/limit) is handled inline in ResendOTP
		// where the remaining duration is known.
		httpx.Error(w, http.StatusInternalServerError, "internal_error", "Đã có lỗi xảy ra, vui lòng thử lại.")
	}
}
