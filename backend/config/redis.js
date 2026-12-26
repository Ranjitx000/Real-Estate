import { createClient } from "redis";
import dotenv from "dotenv";

dotenv.config();

let url = process.env.REDIS_URL;
let isRedisReady = false;
let client = null;

if (url) {
  if (!url.startsWith("redis://") && !url.startsWith("rediss://")) {
    url = `redis://${url}`;
  }

  client = createClient({
    url,
    pingInterval: 15000,
    socket: {
      connectTimeout: 4000,
      keepAlive: 5000,
      reconnectStrategy: (retries) => {
        if (retries >= 3) {
          return new Error("Redis reconnect limit reached; falling back to MongoDB.");
        }
        return Math.min((retries + 1) * 300, 1500);
      },
    },
  });

  client.on("ready", () => {
    isRedisReady = true;
    console.log("⚡ Redis Client Connected & Ready");
  });

  client.on("end", () => {
    isRedisReady = false;
  });

  client.on("error", (error) => {
    isRedisReady = false;
    if (error.code === "ECONNRESET" || error.message.includes("ECONNRESET")) {
      return;
    }
    if (!error.message.includes("NOAUTH")) {
      console.error("❌ Redis Client Error:", error.message);
    }
  });

  // Connect in background so Express startup is never blocked if Redis is unreachable
  client.connect().catch((error) => {
    isRedisReady = false;
    console.warn("⚠️ Redis Connection Failed:", error.message, "- running without Redis cache.");
    try {
      client.disconnect().catch(() => {});
    } catch (_) {}
    client = null;
  });
} else {
  console.log("ℹ️ No REDIS_URL provided. Running without Redis cache.");
}

// Safe wrapper to prevent crashing or throwing when Redis is disabled/unauthenticated
const safeRedisClient = {
  get: async (key) => {
    if (!isRedisReady || !client) return null;
    try {
      return await client.get(key);
    } catch {
      return null;
    }
  },
  set: async (key, val, opts) => {
    if (!isRedisReady || !client) return null;
    try {
      return await client.set(key, val, opts);
    } catch {
      return null;
    }
  },
  del: async (key) => {
    if (!isRedisReady || !client) return null;
    try {
      return await client.del(key);
    } catch {
      return null;
    }
  },
  isOpen: () => isRedisReady,
  rawClient: () => client,
};

export default safeRedisClient;
