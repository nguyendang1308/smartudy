// Package ratelimit provides small Redis-backed limiters: a fixed-window
// counter and a cooldown lock. Both fail OPEN — if Redis is unreachable the
// request is allowed, so a cache outage never locks users out (the DB-backed
// resend ceiling still applies as a backstop).
package ratelimit

import (
	"context"
	"time"

	"github.com/redis/go-redis/v9"
)

const keyPrefix = "rl:"

// Limiter wraps a redis client.
type Limiter struct {
	rdb *redis.Client
}

func New(rdb *redis.Client) *Limiter { return &Limiter{rdb: rdb} }

// FixedWindow increments a counter for `key` within `window` and reports
// whether the count is still within `limit`. Returns the seconds until the
// window resets when the limit is exceeded.
func (l *Limiter) FixedWindow(ctx context.Context, key string, limit int, window time.Duration) (allowed bool, retryAfter time.Duration) {
	if l == nil || l.rdb == nil {
		return true, 0
	}
	k := keyPrefix + key
	count, err := l.rdb.Incr(ctx, k).Result()
	if err != nil {
		return true, 0 // fail open
	}
	if count == 1 {
		_ = l.rdb.Expire(ctx, k, window).Err()
	}
	if int(count) > limit {
		ttl, err := l.rdb.TTL(ctx, k).Result()
		if err != nil || ttl < 0 {
			ttl = window
		}
		return false, ttl
	}
	return true, 0
}

// Cooldown returns (true, 0) and arms a lock of duration `d` if no lock is
// currently held for `key`. If a lock is held it returns (false, remaining).
func (l *Limiter) Cooldown(ctx context.Context, key string, d time.Duration) (allowed bool, remaining time.Duration) {
	if l == nil || l.rdb == nil {
		return true, 0
	}
	k := keyPrefix + "cd:" + key
	ok, err := l.rdb.SetNX(ctx, k, "1", d).Result()
	if err != nil {
		return true, 0 // fail open
	}
	if ok {
		return true, 0
	}
	ttl, err := l.rdb.TTL(ctx, k).Result()
	if err != nil || ttl < 0 {
		ttl = d
	}
	return false, ttl
}
