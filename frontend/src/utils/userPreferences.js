import { API } from "../config/api";

const STORAGE_KEY = "ev_user_prefs_v1";
const VISITOR_KEY = "ev_visitor_id_v1";

const DEFAULT_PREFS = {
  viewedIds: [],
  favoriteIds: [],
  recentCities: [],
  preferredTypes: [],
  preferredStatus: null,
  maxBudget: null,
  desiredBeds: null,
  recentSearches: [],
  interactions: [],
};

let lastSearchFingerprint = "";

export function getVisitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "ev_anon";
  }
}

function readPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      viewedIds: Array.isArray(parsed.viewedIds) ? parsed.viewedIds : [],
      favoriteIds: Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : [],
      recentCities: Array.isArray(parsed.recentCities) ? parsed.recentCities : [],
      preferredTypes: Array.isArray(parsed.preferredTypes) ? parsed.preferredTypes : [],
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : [],
      interactions: Array.isArray(parsed.interactions) ? parsed.interactions : [],
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function writePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent("ev:prefs-updated", { detail: prefs }));
  } catch {
    // Ignore storage quota errors
  }
}

function pushUniqueFront(arr, item, maxLen) {
  if (!item) return arr;
  const clean = String(item).trim();
  if (!clean) return arr;
  return [clean, ...arr.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, maxLen);
}

function sendBehaviorToServer(payload) {
  try {
    const token = localStorage.getItem("token");
    fetch(API.recommendations.track, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        visitorId: getVisitorId(),
        ...payload,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Non-blocking analytics
  }
}

export function isPropertyFavorited(propertyId) {
  if (!propertyId) return false;
  const prefs = readPrefs();
  return prefs.favoriteIds.includes(String(propertyId));
}

export function toggleFavoritePreference(property) {
  const id = String(property?._id || property?.id || "");
  if (!id) return false;

  const prefs = readPrefs();
  const exists = prefs.favoriteIds.includes(id);
  prefs.favoriteIds = exists
    ? prefs.favoriteIds.filter((x) => x !== id)
    : [id, ...prefs.favoriteIds].slice(0, 30);

  if (!exists) {
    const city = property?.location?.city || property?.locationCity;
    if (city) prefs.recentCities = pushUniqueFront(prefs.recentCities, city, 6);
    if (property?.propertyType) {
      prefs.preferredTypes = pushUniqueFront(prefs.preferredTypes, property.propertyType, 5);
    }
    if (property?.status === "for_sale" || property?.status === "for_rent") {
      prefs.preferredStatus = property.status;
    }
    prefs.interactions = [
      { propertyId: id, action: "favorite", dwellSeconds: 0, createdAt: new Date().toISOString() },
      ...prefs.interactions,
    ].slice(0, 30);
    sendBehaviorToServer({
      type: "interaction",
      interaction: { propertyId: id, action: "favorite", dwellSeconds: 0 },
    });
  }

  writePrefs(prefs);
  return !exists;
}

export function recordPropertyView(property) {
  const id = String(property?._id || property?.id || "");
  if (!id) return;

  const prefs = readPrefs();
  prefs.viewedIds = [id, ...prefs.viewedIds.filter((x) => x !== id)].slice(0, 15);

  const city = property?.location?.city || property?.locationCity;
  if (city) prefs.recentCities = pushUniqueFront(prefs.recentCities, city, 6);
  if (property?.propertyType) {
    prefs.preferredTypes = pushUniqueFront(prefs.preferredTypes, property.propertyType, 5);
  }
  if (property?.status === "for_sale" || property?.status === "for_rent") {
    prefs.preferredStatus = property.status;
  }

  prefs.interactions = [
    { propertyId: id, action: "view", dwellSeconds: 0, createdAt: new Date().toISOString() },
    ...prefs.interactions,
  ].slice(0, 30);

  writePrefs(prefs);
  sendBehaviorToServer({
    type: "interaction",
    interaction: { propertyId: id, action: "view", dwellSeconds: 0 },
  });
}

export function recordPropertyInteraction(propertyOrId, action = "click", dwellSeconds = 0) {
  const id = String(
    typeof propertyOrId === "string"
      ? propertyOrId
      : propertyOrId?._id || propertyOrId?.id || ""
  );
  if (!id) return;

  const cleanDwell = Math.min(Math.max(Math.round(Number(dwellSeconds) || 0), 0), 3600);
  const prefs = readPrefs();
  prefs.interactions = [
    { propertyId: id, action, dwellSeconds: cleanDwell, createdAt: new Date().toISOString() },
    ...prefs.interactions,
  ].slice(0, 30);
  writePrefs(prefs);

  sendBehaviorToServer({
    type: "interaction",
    interaction: { propertyId: id, action, dwellSeconds: cleanDwell },
  });
}

export function recordSearchSignals({
  query = "",
  city = "",
  propertyType = "",
  status = "",
  minPrice = null,
  maxPrice = null,
  bedrooms = null,
  amenities = [],
  source = "listings_filter",
} = {}) {
  const cleanQuery = String(query || "").trim();
  const cleanCity = String(city || "").trim();
  const cleanType = propertyType && propertyType !== "Any type" ? String(propertyType).toLowerCase().trim() : "";
  const cleanStatus = status === "for_sale" || status === "for_rent" ? status : "";
  const parsedMin = Number(minPrice) > 0 ? Number(minPrice) : null;
  const parsedMax = Number(maxPrice) > 0 ? Number(maxPrice) : null;
  const parsedBeds = Number(String(bedrooms || "").match(/\d+/)?.[0]) || null;
  const cleanAmenities = Array.isArray(amenities)
    ? amenities.map((a) => String(a).toLowerCase().trim()).filter(Boolean)
    : [];

  if (!cleanQuery && !cleanCity && !cleanType && !cleanStatus && !parsedMax && !parsedBeds && cleanAmenities.length === 0) {
    return;
  }

  const fingerprint = JSON.stringify([cleanQuery, cleanCity, cleanType, cleanStatus, parsedMin, parsedMax, parsedBeds, cleanAmenities, source]);
  if (fingerprint === lastSearchFingerprint) return;
  lastSearchFingerprint = fingerprint;

  const prefs = readPrefs();
  if (cleanCity) prefs.recentCities = pushUniqueFront(prefs.recentCities, cleanCity, 6);
  if (cleanType) prefs.preferredTypes = pushUniqueFront(prefs.preferredTypes, cleanType, 5);
  if (cleanStatus) prefs.preferredStatus = cleanStatus;
  if (parsedMax) prefs.maxBudget = parsedMax;
  if (parsedBeds) prefs.desiredBeds = parsedBeds;

  const searchEvent = {
    query: cleanQuery,
    city: cleanCity,
    propertyType: cleanType,
    status: cleanStatus,
    minPrice: parsedMin,
    maxPrice: parsedMax,
    bedrooms: parsedBeds,
    amenities: cleanAmenities,
    source,
    createdAt: new Date().toISOString(),
  };

  prefs.recentSearches = [searchEvent, ...prefs.recentSearches].slice(0, 15);
  writePrefs(prefs);
  sendBehaviorToServer({ type: "search", search: searchEvent });
}

export function getRecommendationSignals() {
  return {
    visitorId: getVisitorId(),
    ...readPrefs(),
  };
}

export function clearRecommendationHistory() {
  lastSearchFingerprint = "";
  writePrefs({ ...DEFAULT_PREFS });
  sendBehaviorToServer({ type: "clear" });
}
