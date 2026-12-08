function escapeRegExp(string = "") {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function asString(val) {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return "";
}

export const buildPropertyFilter = (query = {}) => {
  const {
    minPrice,
    maxPrice,
    price,
    bedrooms,
    minArea,
    maxArea,
  } = query;

  const city = asString(query.city);
  const state = asString(query.state);
  const status = asString(query.status);
  const propertyType = asString(query.propertyType);
  const amenities = asString(query.amenities);
  const tags = asString(query.tags);
  const parking = asString(query.parking);
  const search = asString(query.search);

  const filter = {};

  // City / State (case-insensitive substring match)
  if (city) {
    const cleanCity = city.split(',')[0].trim();
    const safe = escapeRegExp(cleanCity);
    filter["location.city"] = new RegExp(safe, "i");
  }
  if (state) {
    const cleanState = state.split(',')[0].trim();
    const safe = escapeRegExp(cleanState);
    filter["location.state"] = new RegExp(safe, "i");
  }

  // Exact price override (if provided)
  if (price !== undefined) {
    const p = Number(price);
    if (!isNaN(p)) filter.price = p;
  }

  // Status & property type
  if (status) filter.status = status;
  if (propertyType) filter.propertyType = propertyType;

  // Bedrooms (integer)
  if (bedrooms !== undefined) {
    const b = Number(bedrooms);
    if (!isNaN(b)) filter.bedrooms = b;
  }

  // Parking — treat as string (e.g. "2-car garage")
  if (parking) filter.parking = parking;

  // Price range
  if (minPrice !== undefined || maxPrice !== undefined) {
    const min = Number(minPrice);
    const max = Number(maxPrice);
    filter.price = filter.price || {}; // merge with exact price if set earlier
    if (!isNaN(min)) filter.price.$gte = min;
    if (!isNaN(max)) filter.price.$lte = max;

    // If price ended up empty (both invalid), delete it
    if (Object.keys(filter.price).length === 0) delete filter.price;
  }

  // Area range (sqft)
  if (minArea !== undefined || maxArea !== undefined) {
    const min = Number(minArea);
    const max = Number(maxArea);
    filter.areaSqft = {};
    if (!isNaN(min)) filter.areaSqft.$gte = min;
    if (!isNaN(max)) filter.areaSqft.$lte = max;
    if (Object.keys(filter.areaSqft).length === 0) delete filter.areaSqft;
  }

  // Amenities (property must include ALL listed amenities)
  if (amenities) {
    const arr = amenities
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (arr.length) filter["amenities.label"] = { $all: arr };
  }

  // Tags (at least one)
  if (tags) {
    const arr = tags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (arr.length) filter.tags = { $in: arr };
  }

  // Text search (title, description, city, or street)
  if (search) {
    const s = escapeRegExp(search.trim());
    if (s.length) {
      filter.$or = [
        { title: { $regex: s, $options: "i" } },
        { description: { $regex: s, $options: "i" } },
        { "location.city": { $regex: s, $options: "i" } },
        { "location.street": { $regex: s, $options: "i" } },
      ];
    }
  }

  return filter;
};
