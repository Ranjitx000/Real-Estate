import { createClient } from "redis";
import dotenv from "dotenv";

dotenv.config();

let url = process.env.REDIS_URL;
let isRedisReady = false;
let client = null;

// Bounded L1 in-memory LRU/TTL fallback cache for sub-millisecond reads
// Works standalone when REDIS_URL is absent/unreachable and accelerates hot keys when Redis is active.
const MAX_L1_ENTRIES = 300;
const memoryCache = new Map();

function memGet(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh LRU order
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry.value;
}

function memSet(key, value, ttlSeconds = 60) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_L1_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
  });
}

function memDel(key) {
  memoryCache.delete(key);
}

function memDelByPrefix(prefix) {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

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
          return new Error("Redis reconnect limit reached; falling back to MongoDB + L1 cache.");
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
    console.warn("⚠️ Redis Connection Failed:", error.message, "- using L1 in-memory cache.");
    try {
      client.disconnect().catch(() => {});
    } catch (_) {}
    client = null;
  });
} else {
  console.log("ℹ️ No REDIS_URL provided. Using fast L1 in-memory cache.");
}

const safeRedisClient = {
  get: async (key) => {
    const localHit = memGet(key);
    if (localHit !== null) return localHit;
    if (!isRedisReady || !client) return null;
    try {
      const remote = await client.get(key);
      if (remote !== null) {
        memSet(key, remote, 20);
      }
      return remote;
    } catch {
      return null;
    }
  },
  set: async (key, val, opts = {}) => {
    const ttl = Number(opts?.EX) || 60;
    // Keep L1 cache warm (capped at 30s when backed by Redis so multi-instance nodes stay fresh)
    memSet(key, val, isRedisReady ? Math.min(ttl, 30) : ttl);
    if (!isRedisReady || !client) return "L1_OK";
    try {
      return await client.set(key, val, opts);
    } catch {
      return "L1_OK";
    }
  },
  del: async (key) => {
    memDel(key);
    if (!isRedisReady || !client) return null;
    try {
      return await client.del(key);
    } catch {
      return null;
    }
  },
  delByPrefix: async (prefix) => {
    memDelByPrefix(prefix);
    if (!isRedisReady || !client) return null;
    try {
      const keys = [];
      for await (const key of client.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) {
        keys.push(key);
      }
      if (keys.length > 0) {
        await client.del(keys);
      }
      return keys.length;
    } catch {
      return null;
    }
  },
  isOpen: () => isRedisReady,
  rawClient: () => client,
};

export async function invalidatePropertyCaches(propertyId = null, slug = null) {
  const ops = [
    safeRedisClient.del("property=list"),
    safeRedisClient.delByPrefix("properties:"),
    safeRedisClient.delByPrefix("recommendations:"),
  ];
  if (propertyId) ops.push(safeRedisClient.del(`property:${propertyId}`));
  if (slug) ops.push(safeRedisClient.del(`property:${slug}`));
  await Promise.allSettled(ops);
}

export default safeRedisClient;
