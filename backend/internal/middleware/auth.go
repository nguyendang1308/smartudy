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

// RequireAuth verifies the Bearer access token and stashes the claims in the
// request context. Responds 401 when the token is missing or invalid.
func RequireAuth(j *auth.JWT) func(http.Handler) http.Handler {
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
