/**
 * Hybrid Multi-Algorithm Property Recommendation & Search Intent Engine
 *
 * Combines:
 *  1. Exponential Time-Decayed Behavioral Profiling (views + dwell time, clicks, favorites, inquiries/visits, search queries)
 *  2. TF-Weighted Sparse Feature Vector Cosine Similarity (Content-Based Filtering)
 *  3. Gaussian Continuous Proximity Scoring (price & sqft) + Search Query/Amenity Affinity
 *  4. Co-Occurrence / Collaborative Signal + Log Popularity Boost
 *  5. Maximal Marginal Relevance (MMR) Diversity Re-Ranking so top picks span relevant variety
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

const ACTION_BASE_WEIGHTS = {
  visit: 5.0,
  inquiry: 4.5,
  favorite: 3.5,
  click: 1.4,
  view: 1.2,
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

function getAmenityLabels(prop) {
  if (!Array.isArray(prop?.amenities)) return [];
  return prop.amenities
    .map((a) => (typeof a === "string" ? a : a?.label))
    .filter(Boolean)
    .map((s) => s.toLowerCase().trim());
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

  getAmenityLabels(prop).forEach(addWords);
  if (Array.isArray(prop?.tags)) prop.tags.forEach(addWords);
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
 * Exponential decay based on event age in hours (half-life ~ 7 days)
 */
function timeDecayWeight(timestamp) {
  if (!timestamp) return 1;
  const ts = new Date(timestamp).getTime();
  if (!Number.isFinite(ts)) return 1;
  const ageHours = Math.max(0, (Date.now() - ts) / 3600000);
  return Math.exp(-0.004 * ageHours);
}

/**
 * Smooth Gaussian similarity in [0, 1] for continuous numeric attributes (price, sqft)
 */
function gaussianSimilarity(a, b, toleranceRatio = 0.35) {
  if (!(a > 0) || !(b > 0)) return 0;
  const sigma = Math.max(a, b) * toleranceRatio;
  const diff = a - b;
  return Math.exp(-(diff * diff) / (2 * sigma * sigma));
}

/**
 * Build sparse TF-weighted feature map for a property (used for Cosine Similarity)
 */
function buildPropertyFeatureVector(prop) {
  const vec = new Map();
  const add = (key, weight) => {
    if (!key || !Number.isFinite(weight) || weight === 0) return;
    vec.set(key, (vec.get(key) || 0) + weight);
  };

  const city = normalizeCity(prop);
  const state = normalizeState(prop);
  const pType = String(prop?.propertyType || "").toLowerCase();
  const status = String(prop?.status || "").toLowerCase();
  const beds = toNumber(prop?.bedrooms, 0);
  const price = toNumber(prop?.price, 0);

  if (city) add(`city:${city}`, 3.0);
  if (state) add(`state:${state}`, 1.2);
  if (pType) add(`type:${pType}`, 2.6);
  if (status) add(`status:${status}`, 1.8);
  if (beds > 0) add(`beds:${beds}`, 1.8);

  if (price > 0) {
    // Log-price bucket (smoothly spans lakh to multi-crore ranges)
    const logBucket = Math.round(Math.log10(price) * 4);
    add(`pband:${logBucket}`, 2.0);
    add(`pband:${logBucket - 1}`, 0.8);
    add(`pband:${logBucket + 1}`, 0.8);
  }

  getAmenityLabels(prop).forEach((label) => {
    add(`amenity:${label}`, 1.3);
    for (const [canonical, syns] of Object.entries(AMENITY_SYNONYMS)) {
      if (syns.some((s) => label.includes(s))) {
        add(`amenity_cat:${canonical}`, 1.5);
      }
    }
  });

  if (prop?.parking && String(prop.parking).toLowerCase() !== "none") {
    add("amenity_cat:parking", 1.2);
  }

  if (Array.isArray(prop?.tags)) {
    prop.tags.forEach((t) => add(`tag:${String(t).toLowerCase().trim()}`, 1.4));
  }

  extractTokens(prop).forEach((tok) => add(`kw:${tok}`, 0.45));
  return vec;
}

function addVectorScaled(targetVec, sourceVec, scale) {
  for (const [k, v] of sourceVec.entries()) {
    targetVec.set(k, (targetVec.get(k) || 0) + v * scale);
  }
}

function cosineSimilarity(vecA, vecB) {
  if (!vecA.size || !vecB.size) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const v of vecA.values()) normA += v * v;
  for (const v of vecB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;

  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [k, v] of smaller.entries()) {
    const other = larger.get(k);
    if (other) dot += v * other;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Parse natural-language search queries like:
 *  "3BHK villa with pool in Hyderabad under 3 Cr"
 *  "apartment for rent between 40 lakh and 90 lakh in Mumbai"
 */
export function parseNaturalQuery(rawQuery = "", knownCities = []) {
  const q = String(rawQuery).trim().toLowerCase();
  if (!q) {
    return {
      status: null,
      minBudget: null,
      maxBudget: null,
      desiredBeds: null,
      propertyType: null,
      city: null,
      amenities: [],
      keywords: [],
    };
  }

  let status = null;
  if (/\b(rent|lease|rental|tenant|monthly)\b/i.test(q)) status = "for_rent";
  else if (/\b(buy|sale|purchase|invest|own)\b/i.test(q)) status = "for_sale";

  let minBudget = null;
  let maxBudget = null;

  const rangeMatch = q.match(
    /(?:between|from)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)?\s*(?:and|to|-|–)\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i
  );
  if (rangeMatch) {
    const firstUnit = rangeMatch[2] || rangeMatch[4] || "";
    minBudget = parseAmountToInr(rangeMatch[1], firstUnit);
    maxBudget = parseAmountToInr(rangeMatch[3], rangeMatch[4]);
  } else {
    const aboveMatch = q.match(
      /(?:above|over|min|minimum|at least|more than)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i
    );
    const underMatch = q.match(
      /(?:under|below|max|within|upto|up to|less than)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)/i
    );
    const singleMatch = q.match(
      /(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(cr|crore|crores|l|lac|lacs|lakh|lakhs)/i
    );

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
  const featured = prop?.isFeatured ? 4 : 0;
  return Math.min(10, Math.log10(1 + views + favs * 3.5) * 3.2 + featured);
}

/**
 * Maximal Marginal Relevance (MMR) re-ranking for relevant + diverse top results
 */
function mmrRerank(scoredCandidates, limit, lambda = 0.78) {
  if (scoredCandidates.length <= 2) return scoredCandidates.slice(0, limit);

  const selected = [];
  const remaining = [...scoredCandidates];

  // Always pick highest-scoring candidate first
  selected.push(remaining.shift());

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let maxSimToSelected = 0;
      for (const chosen of selected) {
        const sim = cosineSimilarity(cand._vec, chosen._vec);
        if (sim > maxSimToSelected) maxSimToSelected = sim;
      }
      const normRelevance = cand.matchScore / 100;
      const mmrScore = lambda * normRelevance - (1 - lambda) * maxSimToSelected;
      if (mmrScore > bestMmr) {
        bestMmr = mmrScore;
        bestIdx = i;
      }
    }

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  return selected.map(({ _vec, ...rest }) => rest);
}

/**
 * Score candidate property against a target property (for Similar Homes)
 */
export function getSimilarProperties(target, candidates = [], limit = 3) {
  const targetId = String(target?._id || "");
  const targetVec = buildPropertyFeatureVector(target);
  const targetCity = normalizeCity(target);
  const targetType = String(target?.propertyType || "").toLowerCase();
  const targetPrice = toNumber(target?.price, 0);
  const targetBeds = toNumber(target?.bedrooms, 0);
  const targetSqft = toNumber(target?.areaSqft, 0);

  const scored = [];
  for (const cand of candidates) {
    if (String(cand?._id || "") === targetId) continue;
    if (cand?.status === "sold" || cand?.approvalStatus === "sold") continue;

    const candVec = buildPropertyFeatureVector(cand);
    const cosSim = cosineSimilarity(targetVec, candVec); // [0..1]

    let score = 38 + cosSim * 38;
    const reasons = [];

    const candCity = normalizeCity(cand);
    if (targetCity && candCity === targetCity) {
      reasons.push(`In ${cand.location?.city || cand.locationCity}`);
    }
    if (targetType && String(cand?.propertyType || "").toLowerCase() === targetType) {
      reasons.push(`Matching ${cand.propertyType} style`);
    }

    const priceSim = gaussianSimilarity(toNumber(cand?.price, 0), targetPrice, 0.25);
    score += priceSim * 14;
    if (priceSim >= 0.72) reasons.push("Very similar price");
    else if (priceSim >= 0.35) reasons.push("Comparable budget");

    const areaSim = gaussianSimilarity(toNumber(cand?.areaSqft, 0), targetSqft, 0.3);
    score += areaSim * 6;

    const candBeds = toNumber(cand?.bedrooms, 0);
    if (targetBeds > 0 && candBeds === targetBeds) {
      reasons.push(`${candBeds} BHK layout`);
    }

    score += popularityBoost(cand) * 0.35;
    if (reasons.length === 0 && cand?.isFeatured) reasons.push("Featured verified estate");

    scored.push({
      ...cand,
      _vec: candVec,
      matchScore: Math.min(99, Math.max(55, Math.round(score))),
      matchReasons: reasons.slice(0, 3),
    });
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || toNumber(b.viewsCount) - toNumber(a.viewsCount));
  return mmrRerank(scored, limit, 0.85);
}

/**
 * Personalized "For You" hybrid recommendations using:
 *  - Time-decayed property interactions (views + dwellSeconds, clicks, favorites, inquiries, visits)
 *  - Rich search behavior events (search queries, cities, filters, budgets, beds, amenities)
 *  - Cosine Similarity against User Preference Centroid + Gaussian Price/Area Fit + Collaborative Boost + MMR Diversity
 */
export function getPersonalizedRecommendations(signals = {}, candidates = [], limit = 6, coViewScores = null) {
  const viewedIds = Array.isArray(signals.viewedIds) ? signals.viewedIds.map(String) : [];
  const favoriteIds = Array.isArray(signals.favoriteIds) ? signals.favoriteIds.map(String) : [];
  const recentCities = Array.isArray(signals.recentCities)
    ? signals.recentCities.map((c) => String(c).toLowerCase().trim()).filter(Boolean)
    : [];
  const preferredTypes = Array.isArray(signals.preferredTypes)
    ? signals.preferredTypes.map((t) => String(t).toLowerCase().trim()).filter(Boolean)
    : [];
  const preferredStatus = signals.preferredStatus ? String(signals.preferredStatus).toLowerCase() : null;
  const recentSearches = Array.isArray(signals.recentSearches) ? signals.recentSearches : [];
  const interactions = Array.isArray(signals.interactions) ? signals.interactions : [];
  const excludeIds = new Set(Array.isArray(signals.excludeIds) ? signals.excludeIds.map(String) : []);

  const byId = new Map(candidates.map((p) => [String(p._id), p]));
  const knownCities = candidates.map((c) => normalizeCity(c)).filter(Boolean);

  // User Preference Centroid Vector (TF-weighted across interactions & searches)
  const userCentroid = new Map();
  const searchKeywords = new Map();
  const searchAmenities = new Set();
  const priceSamples = [];
  const bedSamples = [];

  // 1) Absorb rich timestamped interactions (views w/ dwell time, clicks, favorites, inquiries, visits)
  const interactedIdSet = new Set();
  interactions.forEach((evt) => {
    const pid = String(evt?.propertyId || "");
    const prop = byId.get(pid);
    if (!prop) return;
    interactedIdSet.add(pid);

    const baseW = ACTION_BASE_WEIGHTS[evt.action] || 1.0;
    const dwellBonus = evt.action === "view" ? Math.min(2.0, toNumber(evt.dwellSeconds, 0) / 45) : 0;
    const w = (baseW + dwellBonus) * timeDecayWeight(evt.createdAt);

    addVectorScaled(userCentroid, buildPropertyFeatureVector(prop), w);
    if (toNumber(prop.price) > 0) priceSamples.push({ price: toNumber(prop.price), weight: w });
    if (toNumber(prop.bedrooms) > 0) bedSamples.push({ beds: toNumber(prop.bedrooms), weight: w });
  });

  // 2) Fallback/augment from client favoriteIds & viewedIds
  favoriteIds.forEach((id) => {
    const prop = byId.get(id);
    if (!prop) return;
    if (!interactedIdSet.has(id)) {
      addVectorScaled(userCentroid, buildPropertyFeatureVector(prop), 3.2);
      if (toNumber(prop.price) > 0) priceSamples.push({ price: toNumber(prop.price), weight: 3.2 });
      if (toNumber(prop.bedrooms) > 0) bedSamples.push({ beds: toNumber(prop.bedrooms), weight: 3.2 });
    }
  });

  viewedIds.forEach((id, idx) => {
    const prop = byId.get(id);
    if (!prop || interactedIdSet.has(id)) return;
    const w = Math.max(0.6, 1.5 - idx * 0.14);
    addVectorScaled(userCentroid, buildPropertyFeatureVector(prop), w);
    if (toNumber(prop.price) > 0) priceSamples.push({ price: toNumber(prop.price), weight: w });
    if (toNumber(prop.bedrooms) > 0) bedSamples.push({ beds: toNumber(prop.bedrooms), weight: w });
  });

  // 3) Absorb rich search history (natural queries, filters, budgets, amenities)
  recentSearches.slice(0, 15).forEach((s, idx) => {
    const decay = s?.createdAt ? timeDecayWeight(s.createdAt) : Math.max(0.6, 1.4 - idx * 0.12);
    const w = (s?.source === "ai_matchmaker" ? 2.2 : 1.7) * decay;

    if (s?.city) {
      addVectorScaled(userCentroid, new Map([[`city:${String(s.city).toLowerCase().trim()}`, 3.0]]), w);
    }
    if (s?.propertyType && s.propertyType !== "Any type") {
      addVectorScaled(userCentroid, new Map([[`type:${String(s.propertyType).toLowerCase()}`, 2.6]]), w);
    }
    if (s?.status === "for_sale" || s?.status === "for_rent") {
      addVectorScaled(userCentroid, new Map([[`status:${s.status}`, 1.8]]), w);
    }
    if (toNumber(s?.bedrooms) > 0) {
      bedSamples.push({ beds: toNumber(s.bedrooms), weight: w });
      addVectorScaled(userCentroid, new Map([[`beds:${toNumber(s.bedrooms)}`, 1.8]]), w);
    }
    if (Array.isArray(s?.amenities)) {
      s.amenities.forEach((am) => {
        const cleanAm = String(am).toLowerCase().trim();
        searchAmenities.add(cleanAm);
        addVectorScaled(userCentroid, new Map([[`amenity_cat:${cleanAm}`, 1.6]]), w);
      });
    }

    const parsedBudget = toNumber(s?.maxPrice) > 0 ? toNumber(s.maxPrice) : null;
    if (parsedBudget) {
      const targetP = toNumber(s?.minPrice) > 0 ? (toNumber(s.minPrice) + parsedBudget) / 2 : parsedBudget * 0.85;
      priceSamples.push({ price: targetP, weight: w });
    }

    // Also parse free-text search query / AI query
    if (s?.query) {
      const parsedQ = parseNaturalQuery(s.query, knownCities);
      if (parsedQ.city) addVectorScaled(userCentroid, new Map([[`city:${parsedQ.city}`, 3.0]]), w);
      if (parsedQ.propertyType) addVectorScaled(userCentroid, new Map([[`type:${parsedQ.propertyType}`, 2.6]]), w);
      if (parsedQ.status) addVectorScaled(userCentroid, new Map([[`status:${parsedQ.status}`, 1.8]]), w);
      if (parsedQ.desiredBeds) bedSamples.push({ beds: parsedQ.desiredBeds, weight: w });
      if (parsedQ.maxBudget) {
        const avgP = parsedQ.minBudget ? (parsedQ.minBudget + parsedQ.maxBudget) / 2 : parsedQ.maxBudget * 0.85;
        priceSamples.push({ price: avgP, weight: w });
      }
      parsedQ.amenities.forEach((am) => {
        searchAmenities.add(am);
        addVectorScaled(userCentroid, new Map([[`amenity_cat:${am}`, 1.6]]), w);
      });
      parsedQ.keywords.forEach((kw) => {
        searchKeywords.set(kw, (searchKeywords.get(kw) || 0) + w);
        addVectorScaled(userCentroid, new Map([[`kw:${kw}`, 0.9]]), w);
      });
    }
  });

  // 4) Legacy / lightweight search arrays
  recentCities.forEach((c, idx) => {
    const w = Math.max(0.7, 1.5 - idx * 0.2);
    addVectorScaled(userCentroid, new Map([[`city:${c}`, 2.6]]), w);
  });
  preferredTypes.forEach((t, idx) => {
    const w = Math.max(0.7, 1.4 - idx * 0.2);
    addVectorScaled(userCentroid, new Map([[`type:${t}`, 2.2]]), w);
  });
  if (preferredStatus) {
    addVectorScaled(userCentroid, new Map([[`status:${preferredStatus}`, 1.5]]), 1.2);
  }

  const hasSignals = userCentroid.size > 0 || priceSamples.length > 0 || bedSamples.length > 0;

  let targetAvgPrice = null;
  if (priceSamples.length > 0) {
    const totalW = priceSamples.reduce((acc, x) => acc + x.weight, 0);
    targetAvgPrice = priceSamples.reduce((acc, x) => acc + x.price * x.weight, 0) / totalW;
  } else if (toNumber(signals.maxBudget) > 0) {
    targetAvgPrice = toNumber(signals.maxBudget) * 0.82;
  }

  let targetBeds = null;
  if (bedSamples.length > 0) {
    const totalW = bedSamples.reduce((acc, x) => acc + x.weight, 0);
    targetBeds = Math.round(bedSamples.reduce((acc, x) => acc + x.beds * x.weight, 0) / totalW);
  } else if (toNumber(signals.desiredBeds) > 0) {
    targetBeds = toNumber(signals.desiredBeds);
  }

  const favSet = new Set(favoriteIds);
  const viewedSet = new Set(viewedIds);
  const scored = [];

  for (const cand of candidates) {
    const cid = String(cand._id);
    if (excludeIds.has(cid)) continue;
    if (cand.status === "sold" || cand.approvalStatus === "sold") continue;

    const candVec = buildPropertyFeatureVector(cand);
    const reasons = [];

    let score = 0;
    if (hasSignals) {
      const cosSim = cosineSimilarity(userCentroid, candVec); // [0..1]
      score = 46 + cosSim * 34;

      const cCity = normalizeCity(cand);
      const cType = String(cand.propertyType || "").toLowerCase();
      if (cCity && userCentroid.has(`city:${cCity}`)) {
        reasons.push(`Matches your ${cand.location?.city || cand.locationCity} search`);
      }
      if (cType && userCentroid.has(`type:${cType}`)) {
        reasons.push(`Matches your ${cand.propertyType} interest`);
      }

      if (targetAvgPrice && toNumber(cand.price) > 0) {
        const pSim = gaussianSimilarity(toNumber(cand.price), targetAvgPrice, 0.35);
        score += pSim * 12;
        if (pSim >= 0.72) reasons.push("Fits your target budget");
      }

      if (targetBeds && toNumber(cand.bedrooms) > 0) {
        const bDiff = Math.abs(toNumber(cand.bedrooms) - targetBeds);
        if (bDiff === 0) {
          score += 6;
          reasons.push(`${targetBeds} BHK match`);
        } else if (bDiff === 1) {
          score += 2.5;
        }
      }

      // Direct match to searched keywords or amenities
      if (searchKeywords.size > 0 || searchAmenities.size > 0) {
        const candTokens = extractTokens(cand);
        let kwHits = 0;
        for (const kw of searchKeywords.keys()) {
          if (candTokens.has(kw)) kwHits += 1;
        }
        if (kwHits > 0) {
          score += Math.min(6, kwHits * 2.5);
          reasons.unshift("Matches your search keywords");
        }
        for (const am of searchAmenities) {
          if (candVec.has(`amenity_cat:${am}`)) {
            score += 4;
            reasons.push(`Includes searched ${am}`);
            break;
          }
        }
      }

      // Collaborative / co-view boost from backend behavioral graph
      if (coViewScores && coViewScores.has(cid)) {
        const collabBoost = Math.min(7, coViewScores.get(cid) * 2);
        score += collabBoost;
        if (collabBoost >= 3 && reasons.length < 2) {
          reasons.push("Popular with similar searchers");
        }
      }

      // Discovery boost for unviewed properties
      if (!viewedSet.has(cid)) score += 3;
      if (favSet.has(cid)) reasons.unshift("In your saved favorites");
    } else {
      score = 62 + popularityBoost(cand) * 2.6;
      if (cand.isFeatured) reasons.push("Featured luxury pick");
      else if (toNumber(cand.viewsCount) >= 5) reasons.push("Trending with buyers");
      else reasons.push("Verified portfolio listing");
    }

    score += popularityBoost(cand) * 0.45;
    if (reasons.length === 0) {
      reasons.push(cand.isFeatured ? "Featured verified pick" : "High relevance score");
    }

    scored.push({
      ...cand,
      _vec: candVec,
      matchScore: Math.min(99, Math.max(58, Math.round(score))),
      matchReasons: reasons.slice(0, 3),
    });
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || toNumber(b.favoritesCount) - toNumber(a.favoritesCount));
  const diversified = mmrRerank(scored, limit, 0.78);

  return {
    personalized: hasSignals,
    recommendations: diversified,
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

    let score = 54;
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
      ...getAmenityLabels(cand),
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
      _vec: buildPropertyFeatureVector(cand),
      score: Math.min(99, Math.max(45, Math.round(score))),
      matchScore: Math.min(99, Math.max(45, Math.round(score))),
      reasons: reasons.length > 0 ? reasons.slice(0, 3) : ["Verified portfolio match"],
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return {
    intent,
    totalScanned: candidates.length,
    matches: scored.slice(0, limit).map(({ _vec, matchScore, ...rest }) => rest),
  };
}
