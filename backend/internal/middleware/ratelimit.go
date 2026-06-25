package middleware

import (
	"net/http"
	"strconv"
	"time"

	"smartudy/backend/internal/httpx"
	"smartudy/backend/internal/ratelimit"
)

// RateLimitByIP returns middleware that allows up to `limit` requests per
// `window` per client IP, within the named bucket. Exceeding it yields 429
// with a Retry-After hint.
func RateLimitByIP(l *ratelimit.Limiter, bucket string, limit int, window time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := bucket + ":ip:" + clientIP(r)
			allowed, retryAfter := l.FixedWindow(r.Context(), key, limit, window)
			if !allowed {
				secs := int(retryAfter.Seconds())
				w.Header().Set("Retry-After", strconv.Itoa(secs))
				httpx.ErrorWith(w, http.StatusTooManyRequests, "rate_limited",
					"Bạn thao tác quá nhanh, vui lòng thử lại sau.", httpx.WithRetryAfter(secs))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// clientIP uses chi's RealIP-populated RemoteAddr (host:port → host).
func clientIP(r *http.Request) string {
	addr := r.RemoteAddr
	for i := len(addr) - 1; i >= 0; i-- {
		if addr[i] == ':' {
			return addr[:i]
		}
	}
	return addr
}
