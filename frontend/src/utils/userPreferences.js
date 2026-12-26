const STORAGE_KEY = "ev_user_prefs_v1";

const DEFAULT_PREFS = {
  viewedIds: [],
  favoriteIds: [],
  recentCities: [],
  preferredTypes: [],
  preferredStatus: null,
  maxBudget: null,
  desiredBeds: null,
};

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

  writePrefs(prefs);
}

export function recordSearchSignals({ city, propertyType, status, maxPrice, bedrooms } = {}) {
  const prefs = readPrefs();
  let changed = false;

  if (city && String(city).trim()) {
    prefs.recentCities = pushUniqueFront(prefs.recentCities, city, 6);
    changed = true;
  }
  if (propertyType && propertyType !== "Any type") {
    prefs.preferredTypes = pushUniqueFront(prefs.preferredTypes, propertyType.toLowerCase(), 5);
    changed = true;
  }
  if (status === "for_sale" || status === "for_rent") {
    prefs.preferredStatus = status;
    changed = true;
  }
  const parsedBudget = Number(maxPrice);
  if (Number.isFinite(parsedBudget) && parsedBudget > 0) {
    prefs.maxBudget = parsedBudget;
    changed = true;
  }
  const parsedBeds = Number(String(bedrooms || "").match(/\d+/)?.[0]);
  if (Number.isFinite(parsedBeds) && parsedBeds > 0) {
    prefs.desiredBeds = parsedBeds;
    changed = true;
  }

  if (changed) writePrefs(prefs);
}

export function getRecommendationSignals() {
  return readPrefs();
}

export function clearRecommendationHistory() {
  writePrefs({ ...DEFAULT_PREFS });
}
