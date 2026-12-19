import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import morgan from "morgan";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import redis from "./config/redis.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import { authLimiter } from "./middlewares/rateLimitMiddleware.js";
import { errorHandler } from "./middlewares/errorMiddleware.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000;
let isShuttingDown = false;

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()) || false }));
app.use(express.json({ limit: "10kb" }));
app.use((req, res, next) => {
  req.id = req.get("x-request-id")?.slice(0, 100) || randomUUID();
  res.setHeader("X-Request-ID", req.id);
  next();
});
morgan.token("request-id", (req) => req.id);
app.use(morgan(':method :url :status :response-time ms request_id=:request-id'));

app.get("/", (req, res) => {
  res.json({ message: "Express Redis Starter API" });
});
app.get("/health/live", (req, res) => res.json({ status: "ok" }));
app.get("/health/ready", async (req, res) => {
  if (isShuttingDown || mongoose.connection.readyState !== 1) {
    return res.status(503).json({ status: "not ready" });
  }
  try {
    await Promise.race([
      mongoose.connection.db.admin().ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Database health check timed out")), 1500)),
    ]);
    return res.json({ status: "ready" });
  } catch {
    return res.status(503).json({ status: "not ready" });
  }
});

app.use("/api/v1/auth", authLimiter, authRoutes);
app.use("/api/v1/users", userRoutes);
app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use(errorHandler);

const startServer = async () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 characters");
  }
  await connectDB();
  // Redis is an optimization; API reads and writes continue through MongoDB if it is down.
  try {
    await redis.ping();
    console.log("✅ Connected to Redis");
  } catch (error) {
    console.warn(`⚠️ Redis unavailable; continuing without cache: ${error.message}`);
  }
  const httpServer = app.listen(PORT, () => console.log(`🚀 Server listening on port ${PORT}`));
  const shutdown = (signal) => {
    isShuttingDown = true;
    console.log(`${signal} received; shutting down`);
    httpServer.close(async () => {
      await Promise.allSettled([mongoose.disconnect(), redis.quit()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
};

startServer().catch((error) => {
  console.error("❌ Server startup error:", error.message);
  process.exit(1);
});
