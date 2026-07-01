package middleware

import (
	"context"
	"net/http"
	"strings"

	"smartudy/backend/internal/auth"
	"smartudy/backend/internal/httpx"
)

type ctxKey string

const claimsKey ctxKey = "claims"

// UserChecker reports whether an authenticated user id still exists. Lets the
// middleware reject a validly-signed token whose user was deleted (e.g. a DB
// reset in dev) instead of treating it as a logged-in, un-onboarded session.
type UserChecker interface {
	Exists(ctx context.Context, id string) (bool, error)
}

// RequireAuth verifies the Bearer access token, confirms the user still exists,
// and stashes the claims in the request context. Responds 401 when the token is
// missing/invalid or the user no longer exists.
func RequireAuth(j *auth.JWT, users UserChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := r.Header.Get("Authorization")
			token, ok := strings.CutPrefix(h, "Bearer ")
			if !ok || strings.TrimSpace(token) == "" {
				httpx.Error(w, http.StatusUnauthorized, "unauthorized", "Thiếu hoặc sai token xác thực.")
				return
			}
			claims, err := j.Parse(strings.TrimSpace(token))
			if err != nil {
				httpx.Error(w, http.StatusUnauthorized, "unauthorized", "Token không hợp lệ hoặc đã hết hạn.")
				return
			}
			exists, err := users.Exists(r.Context(), claims.Subject)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "internal_error", "Lỗi xác thực, vui lòng thử lại.")
				return
			}
			if !exists {
				httpx.Error(w, http.StatusUnauthorized, "unauthorized", "Tài khoản không còn tồn tại, vui lòng đăng nhập lại.")
				return
			}
			ctx := context.WithValue(r.Context(), claimsKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// ClaimsFrom extracts the auth claims stored by RequireAuth, if present.
func ClaimsFrom(ctx context.Context) (*auth.Claims, bool) {
	c, ok := ctx.Value(claimsKey).(*auth.Claims)
	return c, ok
}
