import dotenv from "dotenv";
import Redis from "ioredis";

dotenv.config();

const redis = new Redis(process.env.REDIS_URL || "redis://127.0.0.1:6379", {
  connectTimeout: 1000,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: (attempt) => Math.min(attempt * 250, 2000),
});

redis.on("error", (error) => {
  console.error("❌ Redis connection error:", error.message);
});

export const invalidateUsersCache = async () => {
  try {
    // Bump a generation key instead of scanning; old page keys expire naturally.
    await redis.incr("users:list:version");
  } catch (error) {
    console.warn(`⚠️ Could not invalidate Redis user cache: ${error.message}`);
  }
};

export default redis;
