import rateLimit from "express-rate-limit";
import redis from "../config/redis.js";

// Redis shares auth limits across API replicas. If Redis is unavailable, a local
// fallback preserves basic protection while keeping authentication available.
class RedisWithLocalFallbackStore {
  constructor() {
    this.local = new Map();
    this.windowMs = 15 * 60 * 1000;
    this.prefix = "rate-limit:auth:";
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  async increment(key) {
    try {
      const result = await redis.eval(
        "local hits = redis.call('INCR', KEYS[1]); if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; local ttl = redis.call('PTTL', KEYS[1]); return {hits, ttl}",
        1,
        `${this.prefix}${key}`,
        this.windowMs
      );
      return { totalHits: Number(result[0]), resetTime: new Date(Date.now() + Number(result[1])) };
    } catch {
      const now = Date.now();
      let entry = this.local.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { totalHits: 0, resetAt: now + this.windowMs };
        this.local.set(key, entry);
      }
      entry.totalHits += 1;
      return { totalHits: entry.totalHits, resetTime: new Date(entry.resetAt) };
    }
  }

  async decrement(key) {
    try {
      await redis.decr(`${this.prefix}${key}`);
    } catch {
      const entry = this.local.get(key);
      if (entry) entry.totalHits = Math.max(0, entry.totalHits - 1);
    }
  }

  async resetKey(key) {
    this.local.delete(key);
    try {
      await redis.del(`${this.prefix}${key}`);
    } catch {
      // The key will expire; local protection remains available.
    }
  }
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  store: new RedisWithLocalFallbackStore(),
  message: { message: "Too many authentication attempts. Try again later." },
});
