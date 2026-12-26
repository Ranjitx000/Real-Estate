/**
 * Hybrid Multi-Factor Property Recommendation & NLP Intent Engine
 *
 * Powers:
 *  1. Similar properties ranking for Property Details
 *  2. Personalized "For You" recommendations from user browsing/favorites/searches
 *  3. Natural-language AI Matchmaker query parsing and scoring
 */

const KNOWN_TYPES = ["villa", "apartment", "house", "condo", "penthouse", "townhouse", "land"];
const AMENITY_SYNONYMS = {
  pool: ["pool", "swimming", "infinity pool"],
  garden: ["garden", "lawn", "backyard", "terrace", "park"],
  parking: ["parking", "garage", "carport"],
  gym: ["gym", "fitness", "clubhouse"],
  security: ["security", "gated", "24/7", "cctv"],
  view: ["sea view", "ocean view", "lake view", "hill view", "skyline"],
};

function toNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeCity(prop) {
  return String(prop?.location?.city || prop?.locationCity || "").trim().toLowerCase();
}

function normalizeState(prop) {
  return String(prop?.location?.state || prop?.locationState || "").trim().toLowerCase();
}

function extractTokens(prop) {
  const tokens = new Set();
  const addWords = (text) => {
    if (!text) return;
    String(text)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
      .forEach((w) => tokens.add(w));
  };

  if (Array.isArray(prop?.amenities)) {
    prop.amenities.forEach((a) => addWords(typeof a === "string" ? a : a?.label));
  }
  if (Array.isArray(prop?.tags)) {
    prop.tags.forEach(addWords);
  }
  addWords(prop?.title);
  addWords(prop?.description);
  if (prop?.parking) addWords(prop.parking);
  return tokens;
}

function parseAmountToInr(rawAmount, unit = "") {
  const num = parseFloat(rawAmount);
  if (!Number.isFinite(num)) return null;
  const u = unit.toLowerCase();
  if (u.startsWith("cr")) return num * 10000000;
  if (u.startsWith("l")) return num * 100000;
  if (u === "k") return num * 1000;
  return num >= 1000 ? num : num * 100000;
}

/**
 * Parse natural-language search queries like:
 *  "3BHK villa with pool in Hyderabad under 3 Cr"
 *  "apartment for rent between 40 lakh and 90 lakh in Mumbai"
 */
export function parseNaturalQuery(rawQuery = "", knownCities = []) {
  const q = String(rawQuery).trim().toLowerCase();
  if (!q) {
    return { status: null, minBudget: null, maxBudget: null, desiredBeds: null, propertyType: null, city: null, amenities: [], keywords: [] };
  }

  let status = null;
  if (/\b(rent|lease|rental|tenant|monthly)\b/i.test(q)) status = "for_rent";
  else if (/\b(buy|sale|purchase|invest|own)\b/i.test(q)) status = "for_sale";

  let minBudget = null;
  let maxBudget = null;

  // Range: "between 80 lakh and 1.5 cr" or "80L - 1.5Cr"
  const rangeMatch = q.match(
    /(?:between|from)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)?\s*(?:and|to|-|–)\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i
  );
  if (rangeMatch) {
    const firstUnit = rangeMatch[2] || rangeMatch[4] || "";
    minBudget = parseAmountToInr(rangeMatch[1], firstUnit);
    maxBudget = parseAmountToInr(rangeMatch[3], rangeMatch[4]);
  } else {
    const aboveMatch = q.match(/(?:above|over|min|minimum|at least|more than)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i);
    const underMatch = q.match(/(?:under|below|max|within|upto|up to|less than)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i);
    const singleMatch = q.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs)/i);

    if (aboveMatch) minBudget = parseAmountToInr(aboveMatch[1], aboveMatch[2]);
    if (underMatch) maxBudget = parseAmountToInr(underMatch[1], underMatch[2]);
    if (!aboveMatch && !underMatch && singleMatch) {
      const approx = parseAmountToInr(singleMatch[1], singleMatch[2]);
      if (approx) {
        if (/\b(around|approx|near|about)\b/i.test(q)) {
          minBudget = Math.round(approx * 0.75);
          maxBudget = Math.round(approx * 1.25);
        } else {
          maxBudget = approx;
        }
      }
    }
  }

  let desiredBeds = null;
  const bedMatch = q.match(/(\d+)\s*(?:\+\s*)?(?:bhk|bed|beds|bedroom|bedrooms)\b/i);
  if (bedMatch) desiredBeds = parseInt(bedMatch[1], 10);

  let propertyType = KNOWN_TYPES.find((t) => new RegExp(`\\b${t}s?\\b`, "i").test(q)) || null;
  if (!propertyType && /\bflat\b/i.test(q)) propertyType = "apartment";

  const cityPool = Array.from(
    new Set([
      ...knownCities.map((c) => String(c).toLowerCase().trim()).filter(Boolean),
      "hyderabad", "mumbai", "bangalore", "bengaluru", "pune", "delhi", "chennai", "kolkata", "goa", "noida", "gurgaon", "ahmedabad", "jaipur",
    ])
  );
  const matchedCity = cityPool.find((c) => q.includes(c)) || null;

  const matchedAmenities = [];
  for (const [key, terms] of Object.entries(AMENITY_SYNONYMS)) {
    if (terms.some((term) => q.includes(term))) {
      matchedAmenities.push(key);
    }
  }

  const stopWords = new Set([
    "find", "looking", "want", "need", "show", "give", "with", "under", "below", "above",
    "between", "from", "near", "around", "luxury", "home", "homes", "property", "properties",
    "for", "the", "and", "that", "have", "has", "crore", "crores", "lakh", "lakhs", "lac",
    "bhk", "bed", "beds", "bedroom", "bedrooms", "rent", "buy", "sale", "lease",
    ...(matchedCity ? [matchedCity] : []),
    ...(propertyType ? [propertyType] : []),
  ]);
  const keywords = q
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w) && !/^\d+$/.test(w));

  return {
    status,
    minBudget,
    maxBudget,
    desiredBeds,
    propertyType,
    city: matchedCity,
    amenities: matchedAmenities,
    keywords,
  };
}

function popularityBoost(prop) {
  const views = toNumber(prop?.viewsCount, 0);
  const favs = toNumber(prop?.favoritesCount, 0);
  const featured = prop?.isFeatured ? 5 : 0;
  return Math.min(10, Math.log10(1 + views + favs * 3) * 3 + featured);
}

/**
 * Score candidate property against a target property (for Similar Homes)
 */
export function getSimilarProperties(target, candidates = [], limit = 3) {
  const targetId = String(target?._id || "");
  const targetCity = normalizeCity(target);
  const targetState = normalizeState(target);
  const targetType = String(target?.propertyType || "").toLowerCase();
  const targetStatus = target?.status || "";
  const targetPrice = toNumber(target?.price, 0);
  const targetBeds = toNumber(target?.bedrooms, 0);
  const targetSqft = toNumber(target?.areaSqft, 0);
  const targetTokens = extractTokens(target);

  const scored = [];
  for (const cand of candidates) {
    if (String(cand?._id || "") === targetId) continue;
    if (cand?.status === "sold" || cand?.approvalStatus === "sold") continue;

    let score = 35;
    const reasons = [];

    const candCity = normalizeCity(cand);
    const candState = normalizeState(cand);
    if (targetCity && candCity === targetCity) {
      score += 24;
      reasons.push(`In ${cand.location?.city || cand.locationCity}`);
    } else if (targetState && candState === targetState) {
      score += 10;
      reasons.push(`Same state (${cand.location?.state || cand.locationState})`);
    }

    if (targetType && String(cand?.propertyType || "").toLowerCase() === targetType) {
      score += 18;
      reasons.push(`Matching ${cand.propertyType} style`);
    }

    if (targetStatus && cand?.status === targetStatus) {
      score += 12;
    }

    const candPrice = toNumber(cand?.price, 0);
    if (targetPrice > 0 && candPrice > 0) {
      const diffRatio = Math.abs(candPrice - targetPrice) / targetPrice;
      if (diffRatio <= 0.15) {
        score += 16;
        reasons.push("Very similar price");
      } else if (diffRatio <= 0.35) {
        score += 10;
        reasons.push("Similar budget band");
      } else if (diffRatio <= 0.6) {
        score += 4;
      } else {
        score -= 6;
      }
    }

    const candBeds = toNumber(cand?.bedrooms, 0);
    if (targetBeds > 0 && candBeds > 0) {
      const bedDiff = Math.abs(candBeds - targetBeds);
      if (bedDiff === 0) {
        score += 10;
        reasons.push(`${candBeds} BHK layout`);
      } else if (bedDiff === 1) {
        score += 5;
      }
    }

    const candSqft = toNumber(cand?.areaSqft, 0);
    if (targetSqft > 0 && candSqft > 0) {
      const areaDiff = Math.abs(candSqft - targetSqft) / targetSqft;
      if (areaDiff <= 0.25) score += 6;
    }

    const candTokens = extractTokens(cand);
    let overlap = 0;
    for (const t of candTokens) {
      if (targetTokens.has(t)) overlap += 1;
    }
    if (overlap >= 2) {
      score += Math.min(8, overlap * 2);
      reasons.push("Shared amenities & features");
    }

    score += popularityBoost(cand) * 0.4;

    if (reasons.length === 0 && cand?.isFeatured) {
      reasons.push("Featured verified estate");
    }

    scored.push({
      ...cand,
      matchScore: Math.min(99, Math.max(55, Math.round(score))),
      matchReasons: reasons.slice(0, 3),
    });
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || toNumber(b.viewsCount) - toNumber(a.viewsCount));
  return scored.slice(0, limit);
}

/**
 * Personalized "For You" hybrid recommendations using user browsing/favorite/search signals
 */
export function getPersonalizedRecommendations(signals = {}, candidates = [], limit = 6) {
  const viewedIds = Array.isArray(signals.viewedIds) ? signals.viewedIds.map(String) : [];
  const favoriteIds = Array.isArray(signals.favoriteIds) ? signals.favoriteIds.map(String) : [];
  const recentCities = Array.isArray(signals.recentCities) ? signals.recentCities.map((c) => String(c).toLowerCase().trim()).filter(Boolean) : [];
  const preferredTypes = Array.isArray(signals.preferredTypes) ? signals.preferredTypes.map((t) => String(t).toLowerCase().trim()).filter(Boolean) : [];
  const preferredStatus = signals.preferredStatus ? String(signals.preferredStatus).toLowerCase() : null;
  const excludeIds = new Set(Array.isArray(signals.excludeIds) ? signals.excludeIds.map(String) : []);

  const byId = new Map(candidates.map((p) => [String(p._id), p]));

  const cityWeights = new Map();
  const typeWeights = new Map();
  const statusWeights = new Map();
  const tokenWeights = new Map();
  const priceSamples = [];
  const bedSamples = [];

  const absorbProperty = (prop, weight) => {
    if (!prop) return;
    const c = normalizeCity(prop);
    if (c) cityWeights.set(c, (cityWeights.get(c) || 0) + weight);
    const t = String(prop.propertyType || "").toLowerCase();
    if (t) typeWeights.set(t, (typeWeights.get(t) || 0) + weight);
    if (prop.status) statusWeights.set(prop.status, (statusWeights.get(prop.status) || 0) + weight);
    if (toNumber(prop.price) > 0) priceSamples.push({ price: toNumber(prop.price), weight });
    if (toNumber(prop.bedrooms) > 0) bedSamples.push({ beds: toNumber(prop.bedrooms), weight });
    extractTokens(prop).forEach((tok) => tokenWeights.set(tok, (tokenWeights.get(tok) || 0) + weight * 0.35));
  };

  favoriteIds.forEach((id) => absorbProperty(byId.get(id), 2.5));
  viewedIds.forEach((id, idx) => absorbProperty(byId.get(id), Math.max(0.6, 1.5 - idx * 0.15)));
  recentCities.forEach((c, idx) => cityWeights.set(c, (cityWeights.get(c) || 0) + Math.max(0.8, 1.8 - idx * 0.2)));
  preferredTypes.forEach((t, idx) => typeWeights.set(t, (typeWeights.get(t) || 0) + Math.max(0.8, 1.6 - idx * 0.2)));
  if (preferredStatus) statusWeights.set(preferredStatus, (statusWeights.get(preferredStatus) || 0) + 1.5);

  const hasSignals = cityWeights.size > 0 || typeWeights.size > 0 || priceSamples.length > 0;

  let targetAvgPrice = null;
  if (priceSamples.length > 0) {
    const totalW = priceSamples.reduce((acc, x) => acc + x.weight, 0);
    targetAvgPrice = priceSamples.reduce((acc, x) => acc + x.price * x.weight, 0) / totalW;
  } else if (toNumber(signals.maxBudget) > 0) {
    targetAvgPrice = toNumber(signals.maxBudget) * 0.8;
  }

  let targetBeds = null;
  if (bedSamples.length > 0) {
    const totalW = bedSamples.reduce((acc, x) => acc + x.weight, 0);
    targetBeds = Math.round(bedSamples.reduce((acc, x) => acc + x.beds * x.weight, 0) / totalW);
  } else if (toNumber(signals.desiredBeds) > 0) {
    targetBeds = toNumber(signals.desiredBeds);
  }

  const scored = [];
  const favSet = new Set(favoriteIds);
  const viewedSet = new Set(viewedIds);

  for (const cand of candidates) {
    const cid = String(cand._id);
    if (excludeIds.has(cid)) continue;
    if (cand.status === "sold" || cand.approvalStatus === "sold") continue;

    let score = hasSignals ? 50 : 62;
    const reasons = [];

    const cCity = normalizeCity(cand);
    const cType = String(cand.propertyType || "").toLowerCase();

    if (cCity && cityWeights.has(cCity)) {
      const w = Math.min(3, cityWeights.get(cCity));
      score += 12 * (w / 2);
      reasons.push(`Popular in ${cand.location?.city || cand.locationCity}`);
    }

    if (cType && typeWeights.has(cType)) {
      const w = Math.min(3, typeWeights.get(cType));
      score += 10 * (w / 2);
      reasons.push(`Matches your ${cand.propertyType} interest`);
    }

    if (cand.status && statusWeights.has(cand.status)) {
      score += 8;
    }

    const cPrice = toNumber(cand.price, 0);
    if (targetAvgPrice && cPrice > 0) {
      const ratio = Math.abs(cPrice - targetAvgPrice) / targetAvgPrice;
      if (ratio <= 0.25) {
        score += 14;
        reasons.push("Fits your price preference");
      } else if (ratio <= 0.5) {
        score += 6;
      } else {
        score -= 5;
      }
    }

    const cBeds = toNumber(cand.bedrooms, 0);
    if (targetBeds && cBeds > 0) {
      if (cBeds === targetBeds) {
        score += 8;
        reasons.push(`${cBeds} BHK match`);
      } else if (Math.abs(cBeds - targetBeds) === 1) {
        score += 4;
      }
    }

    if (tokenWeights.size > 0) {
      let tokenHits = 0;
      extractTokens(cand).forEach((t) => {
        if (tokenWeights.has(t)) tokenHits += 1;
      });
      if (tokenHits >= 3) {
        score += Math.min(8, tokenHits * 1.5);
      }
    }

    // Small freshness + popularity boost, while keeping unviewed picks slightly prioritized for discovery
    score += popularityBoost(cand);
    if (!viewedSet.has(cid) && hasSignals) {
      score += 4;
    }
    if (favSet.has(cid)) {
      reasons.unshift("In your saved favorites");
    }

    if (reasons.length === 0) {
      if (cand.isFeatured) reasons.push("Featured luxury pick");
      else if (toNumber(cand.viewsCount) >= 5) reasons.push("Trending with buyers");
      else reasons.push("Verified portfolio listing");
    }

    scored.push({
      ...cand,
      matchScore: Math.min(99, Math.max(58, Math.round(score))),
      matchReasons: reasons.slice(0, 3),
    });
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || toNumber(b.favoritesCount) - toNumber(a.favoritesCount));
  return {
    personalized: hasSignals,
    recommendations: scored.slice(0, limit),
  };
}

/**
 * Natural-language AI Matchmaker scorer across all approved properties
 */
export function getAiMatchedProperties(rawQuery, candidates = [], limit = 6) {
  const knownCities = candidates.map((c) => normalizeCity(c)).filter(Boolean);
  const intent = parseNaturalQuery(rawQuery, knownCities);

  const scored = [];
  for (const cand of candidates) {
    if (cand.status === "sold" || cand.approvalStatus === "sold") continue;

    let score = 55;
    const reasons = [];
    const cType = String(cand.propertyType || "").toLowerCase();
    const cCity = normalizeCity(cand);
    const cState = normalizeState(cand);
    const cPrice = toNumber(cand.price, 0);
    const cBeds = toNumber(cand.bedrooms, 0);
    const haystack = [
      cand.title,
      cand.description,
      cand.parking,
      ...(Array.isArray(cand.tags) ? cand.tags : []),
      ...(Array.isArray(cand.amenities) ? cand.amenities.map((a) => (typeof a === "string" ? a : a?.label)) : []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (intent.propertyType) {
      if (cType === intent.propertyType) {
        score += 18;
        reasons.push(`Exact ${cand.propertyType} match`);
      } else {
        score -= 8;
      }
    }

    if (intent.desiredBeds) {
      if (cBeds === intent.desiredBeds) {
        score += 16;
        reasons.push(`${cBeds} BHK layout match`);
      } else if (Math.abs(cBeds - intent.desiredBeds) === 1) {
        score += 5;
      } else {
        score -= 6;
      }
    }

    if (intent.minBudget || intent.maxBudget) {
      const aboveMin = !intent.minBudget || cPrice >= intent.minBudget;
      const belowMax = !intent.maxBudget || cPrice <= intent.maxBudget;
      if (aboveMin && belowMax && cPrice > 0) {
        score += 18;
        if (intent.maxBudget) {
          reasons.push(`Within budget (${Math.round((cPrice / intent.maxBudget) * 100)}% of cap)`);
        } else {
          reasons.push("Meets budget requirement");
        }
      } else if (intent.maxBudget && cPrice <= intent.maxBudget * 1.15) {
        score += 4;
        reasons.push("Close to your budget");
      } else {
        score -= 18;
      }
    }

    if (intent.city) {
      if (cCity.includes(intent.city) || cState.includes(intent.city)) {
        score += 18;
        reasons.push(`Located in ${cand.location?.city || cand.locationCity}`);
      } else {
        score -= 10;
      }
    }

    if (intent.status) {
      if (cand.status === intent.status) {
        score += 12;
        reasons.push(intent.status === "for_rent" ? "Available for rent" : "Available to buy");
      } else {
        score -= 12;
      }
    }

    for (const am of intent.amenities) {
      const terms = AMENITY_SYNONYMS[am] || [am];
      if (terms.some((t) => haystack.includes(t))) {
        score += 8;
        reasons.push(`Includes ${am}`);
      }
    }

    let kwMatches = 0;
    for (const kw of intent.keywords) {
      if (haystack.includes(kw)) kwMatches += 1;
    }
    if (kwMatches > 0) {
      score += Math.min(10, kwMatches * 4);
      reasons.push("Matches lifestyle keywords");
    }

    score += popularityBoost(cand) * 0.5;

    scored.push({
      property: cand,
      score: Math.min(99, Math.max(45, Math.round(score))),
      reasons: reasons.length > 0 ? reasons.slice(0, 3) : ["Verified portfolio match"],
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    intent,
    totalScanned: candidates.length,
    matches: scored.slice(0, limit),
  };
}
