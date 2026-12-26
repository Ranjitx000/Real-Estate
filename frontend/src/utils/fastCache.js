import { API } from "../config/api";

const CLIENT_CACHE_TTL_MS = 45 * 1000;
const MAX_CACHE_ENTRIES = 120;

const responseCache = new Map();
const inflightRequests = new Map();
const prefetchedIds = new Set();

function trimCacheIfNeeded() {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest !== undefined) responseCache.delete(oldest);
  }
}

/**
 * Fast client-side cached fetch with in-flight deduplication and optional background refresh.
 */
export async function cachedFetch(url, options = {}) {
  const {
    method = "GET",
    headers,
    body,
    ttlMs = CLIENT_CACHE_TTL_MS,
    force = false,
    signal,
  } = options;

  const cacheKey = method === "GET" ? url : `${method}:${url}:${typeof body === "string" ? body : ""}`;

  if (!force) {
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }
  }

  // Deduplicate concurrent identical requests unless caller attached a custom AbortSignal
  if (!signal && inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  const requestPromise = (async () => {
    const res = await fetch(url, { method, headers, body, signal });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data?.message || data?.msg || "Request failed");
      err.status = res.status;
      throw err;
    }
    trimCacheIfNeeded();
    responseCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + ttlMs,
    });
    return data;
  })();

  if (!signal) {
    inflightRequests.set(cacheKey, requestPromise);
  }

  try {
    return await requestPromise;
  } finally {
    if (!signal) {
      inflightRequests.delete(cacheKey);
    }
  }
}

export function invalidateClientCache(prefix = "") {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.includes(prefix)) {
      responseCache.delete(key);
    }
  }
}

/**
 * Warm both the property detail and similar recommendations on hover/focus
 * so opening a property page feels instantaneous.
 */
export function prefetchProperty(slugOrId) {
  if (!slugOrId || prefetchedIds.has(slugOrId)) return;
  prefetchedIds.add(slugOrId);

  cachedFetch(API.properties.detail(slugOrId), { ttlMs: 30000 }).catch(() => {
    prefetchedIds.delete(slugOrId);
  });
  cachedFetch(API.recommendations.similar(slugOrId, 3), { ttlMs: 60000 }).catch(() => {});
}
