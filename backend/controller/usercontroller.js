import mongoose from "mongoose";
import Property from "../models/schema.js";
import Inquiry from "../models/Inquiry.js";
import Visit from "../models/Visit.js";
import User from "../models/User.js";
import UserBehavior from "../models/UserBehavior.js";
import slugify from "slugify";
import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import redisClient, { invalidatePropertyCaches } from "../config/redis.js";
import { buildPropertyFilter } from "../utils/propertyFilter.js";
import {
  getSimilarProperties,
  getPersonalizedRecommendations,
  getAiMatchedProperties,
} from "../utils/recommender.js";
import {
  notifyLeadInquiry,
  notifyTourBooking,
  notifyVisitStatusUpdate,
  notifyAdminNewPendingProperty,
} from "../utils/whatsapp.js";
import qs from "qs";
// Generate an SEO-optimized keyword-rich unique slug
// Example: "3bhk-luxury-apartment-bandra-mumbai" or "villa-sunset-paradise-goa"
export async function generateUniqueSlug(title, details = {}, existingId = null) {
  const parts = [];

  // 1. Property Type (villa, apartment, house, penthouse, etc.)
  if (details.propertyType) {
    parts.push(details.propertyType);
  }

  // 2. Bedrooms / Configuration (e.g. 3bhk)
  if (details.bedrooms && Number(details.bedrooms) > 0) {
    parts.push(`${details.bedrooms}bhk`);
  }

  // 3. Core Title / Name
  if (title) {
    parts.push(title);
  }

  // 4. Locality / City
  if (details.city) {
    parts.push(details.city);
  }

  const rawBase = parts.length > 0 ? parts.join(" ") : (title || "luxury-property");

  // Clean, lowercase, strict alphanumeric slug
  let base = slugify(rawBase, {
    lower: true,
    strict: true,
    trim: true,
    remove: /[*+~.()'"!:@\/\\#?%&=]/g,
  });

  if (!base || base.length < 3) {
    base = `property-${Date.now().toString(36)}`;
  }

  // Keep slug clean and bounded for SEO best practices (<80 chars)
  if (base.length > 80) {
    base = base.substring(0, 80).replace(/-+$/, "");
  }

  let slug = base;
  let i = 0;

  // Ensure uniqueness in DB (excluding current property if updating)
  while (true) {
    const query = { slug };
    if (existingId) {
      query._id = { $ne: existingId };
    }
    const exists = await Property.exists(query);
    if (!exists) break;

    i += 1;
    slug = `${base}-${Date.now().toString(36).slice(-4)}${i}`;
    if (i > 10) break;
  }

  return slug;
}

// Helper to upload one buffer to Cloudinary
function uploadBufferToCloudinary(buffer, folder = "property", maxRetries = 2) {
  return new Promise((resolve, reject) => {
    const attempt = (retriesLeft) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder, resource_type: "image", timeout: 60000 },
        (error, result) => {
          if (error) {
            if (retriesLeft > 0 && (error.http_code === 502 || error.http_code === 499 || error.name === "UnexpectedResponse")) {
              console.warn(`Cloudinary upload returned ${error.http_code || error.message}, retrying (${retriesLeft} left)...`);
              return setTimeout(() => attempt(retriesLeft - 1), 1500);
            }
            return reject(error);
          }
          return resolve(result);
        }
      );
      uploadStream.end(buffer);
    };
    attempt(maxRetries);
  });
}

// CREATE property
export const Addproperty = async (req, res) => {
  try {
    // Whitelist allowed creation fields to prevent mass assignment of
    // approvalStatus, viewsCount, favoritesCount, agent, or owner
    const body = req.body || {};
    const addproperty = {};
    const creatableFields = [
      "title",
      "description",
      "status",
      "propertyType",
      "price",
      "currency",
      "rentFrequency",
      "hoaFees",
      "taxesAnnual",
      "isNegotiable",
      "bedrooms",
      "bathrooms",
      "areaSqft",
      "lotSize",
      "parking",
      "yearBuilt",
      "floors",
      "ownershipType",
      "location",
      "videoUrl",
      "virtualTourUrl",
      "amenities",
      "tags",
      "neighborhood",
      "slug",
    ];
    for (const field of creatableFields) {
      if (body[field] !== undefined) {
        addproperty[field] = body[field];
      }
    }

    addproperty.agent = req.user._id;
    if (req.user.role === "owner") {
      addproperty.owner = req.user._id;
    }

    // Admins publish straight to approved unless explicitly overridden; agents/owners start in pending review
    if (req.user.role === "admin") {
      addproperty.approvalStatus = ["pending", "approved", "rejected"].includes(body.approvalStatus)
        ? body.approvalStatus
        : "approved";
    } else {
      addproperty.approvalStatus = "pending";
    }
    addproperty.isFeatured =
      req.user.role === "admin"
        ? body.isFeatured === "true" || body.isFeatured === true
        : false;
    addproperty.viewsCount = 0;
    addproperty.favoritesCount = 0;

    // ── Reconstruct nested location from flat FormData fields ─────────────
    // Multer does NOT auto-parse bracket notation (location[city] stays as
    // literal key).  Frontend sends flat keys: locationCity, locationStreet…
    if (body.locationCity || body.locationStreet || body.locationState) {
      addproperty.location = {
        street:  body.locationStreet  || '',
        city:    body.locationCity    || '',
        state:   body.locationState   || '',
        zip:     body.locationZip     || '',
        country: body.locationCountry || 'India',
      };
    }

    // ── Parse amenities — frontend sends a JSON string ────────────────────
    if (typeof addproperty.amenities === 'string') {
      try {
        addproperty.amenities = JSON.parse(addproperty.amenities);
      } catch {
        addproperty.amenities = [];
      }
    }

    ['price','bedrooms','bathrooms','areaSqft','lotSize','yearBuilt','floors']
      .forEach(k => {
        if (addproperty[k] !== undefined && addproperty[k] !== '')
          addproperty[k] = Number(addproperty[k]);
      });

    // If slug not provided, generate rich SEO slug
    if (!addproperty.slug) {
      const city = addproperty.location?.city || body.locationCity || '';
      addproperty.slug = await generateUniqueSlug(addproperty.title, {
        propertyType: addproperty.propertyType,
        bedrooms: addproperty.bedrooms,
        city: city,
      });
    }

    // Handle images from multer (req.files)
    const files = req.files || [];
    if (files.length) {
      const uploads = await Promise.all(
        files.map((file) => uploadBufferToCloudinary(file.buffer, "property"))
      );

      // Match your mediaSchema: only url, isFeatured, caption, order
      addproperty.images = uploads.map((u, index) => ({
        url: u.secure_url,
        isFeatured: index === 0, // first one featured
        caption: "",
        order: index,
      }));
    }

    const newProperty = new Property(addproperty);
    const saved = await newProperty.save();

    // Invalidate caches
    await invalidatePropertyCaches(saved._id?.toString(), saved.slug);

    if (saved.approvalStatus === "pending") {
      notifyAdminNewPendingProperty({
        property: saved,
        creator: req.user,
        frontendUrl: req.headers.origin,
      }).catch(() => {});
    }

    res.status(201).json({
      success: true,
      message: "Property created successfully",
      data: saved,
    });
  } catch (error) {
    console.error("Error creating property:", error);

    // Duplicate key (e.g., slug unique)
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate key error",
        error: error.keyValue,
      });
    }

    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Lightweight cached catalog helper for recommendation & summary endpoints
const CATALOG_PROJECTION =
  "title slug description status approvalStatus isFeatured propertyType price currency bedrooms bathrooms areaSqft parking location amenities tags viewsCount favoritesCount images createdAt";

async function getApprovedCatalog() {
  const cacheKey = "recommendations:catalog:v1";
  const cached = await redisClient.get(cacheKey);
  if (cached) {
    return { source: "cache", catalog: JSON.parse(cached) };
  }

  const catalog = await Property.find({ approvalStatus: "approved" })
    .select(CATALOG_PROJECTION)
    .sort({ isFeatured: -1, createdAt: -1 })
    .lean();

  await redisClient.set(cacheKey, JSON.stringify(catalog), { EX: 90 });
  return { source: "db", catalog };
}

// LIST all property (fast projected & optionally limited/featured)
export const listallproperty = async (req, res) => {
  try {
    const limitNum = req.query.limit ? Math.min(Math.max(Number(req.query.limit) || 0, 1), 100) : 0;
    const featuredOnly = req.query.featured === "true";
    const cashakey = `properties:list:limit=${limitNum}:featured=${featuredOnly}`;

    const cachedData = await redisClient.get(cashakey);
    if (cachedData) {
      res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
      return res.status(200).json({
        source: "cache",
        data: JSON.parse(cachedData),
      });
    }

    const queryFilter = { approvalStatus: "approved" };
    if (featuredOnly) {
      queryFilter.status = { $nin: ["sold", "off_market"] };
    }

    let dbQuery = Property.find(queryFilter)
      .select(CATALOG_PROJECTION)
      .sort({ isFeatured: -1, createdAt: -1 });

    if (limitNum > 0) {
      dbQuery = dbQuery.limit(limitNum);
    }

    const list = await dbQuery.lean();
    if (!list || list.length === 0) {
      return res.status(404).json({ msg: "No property found" });
    }

    await redisClient.set(cashakey, JSON.stringify(list), { EX: 60 });
    res.set("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.status(200).json({ source: "db", data: list });
  } catch (error) {
    console.error("Redis/List error:", error);
    res.status(500).json({ message: error.message });
  }
};

// GET single property & increment view counter (cached read + non-blocking view counter)
export const getsingleproperty = async (req, res) => {
  try {
    const id = req.params.id;
    const cacheKey = `property:${id}`;
    const isAdmin = req.user?.role === "admin";

    // Fast cache path for public/approved properties
    const cachedRaw = await redisClient.get(cacheKey);
    if (cachedRaw && !isAdmin) {
      const cachedProp = JSON.parse(cachedRaw);
      if (cachedProp.approvalStatus === "approved") {
        Property.updateOne({ _id: cachedProp._id }, { $inc: { viewsCount: 1 } }).catch(() => {});
        res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=30");
        return res.status(200).json({ source: "cache", data: cachedProp });
      }
    }

    // Check if id is a 24-char ObjectId; if not, treat as SEO slug
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };

    let single = await Property.findOne(query)
      .populate("agent", "name email phone")
      .lean();

    if (!single && mongoose.Types.ObjectId.isValid(id)) {
      single = await Property.findOne({ slug: id })
        .populate("agent", "name email phone")
        .lean();
    }

    if (!single) {
      return res.status(404).json({ msg: "Property not found" });
    }

    // Restrict unapproved/rejected listings to admin or the listing's agent/owner
    const isCreator =
      req.user?._id &&
      (single.agent?._id?.toString() === req.user._id.toString() ||
        single.owner?.toString() === req.user._id.toString());
    if (single.approvalStatus !== "approved" && !isAdmin && !isCreator) {
      return res.status(404).json({ msg: "Property not found" });
    }

    // Increment view counter asynchronously so response stays fast
    Property.updateOne({ _id: single._id }, { $inc: { viewsCount: 1 } }).catch(() => {});

    if (single.approvalStatus === "approved") {
      await redisClient.set(`property:${single._id}`, JSON.stringify(single), { EX: 45 });
      if (single.slug) {
        await redisClient.set(`property:${single.slug}`, JSON.stringify(single), { EX: 45 });
      }
    }

    res.set("Cache-Control", "private, max-age=15, stale-while-revalidate=30");
    res.status(200).json({ source: "db", data: single });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CREATE Inquiry (from buyer)
export const createInquiry = async (req, res) => {
  try {
    const { propertyId, message, name, email, phone } = req.body;

    if (!propertyId || !message) {
      return res.status(400).json({ success: false, message: "Property ID and message are required" });
    }

    let property = null;
    if (mongoose.Types.ObjectId.isValid(propertyId)) {
      property = await Property.findById(propertyId);
    }
    if (!property) {
      property = await Property.findOne({ slug: propertyId });
    }
    if (!property || property.approvalStatus !== "approved") {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    const cleanEmail = typeof email === "string" ? email.trim() : "";
    const cleanPhone = typeof phone === "string" ? phone.trim() : "";
    if (cleanEmail && !/^[^\s@?#&]+@[^\s@?#&]+\.[^\s@?#&]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }
    if (cleanPhone && !/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)) {
      return res.status(400).json({ success: false, message: "Invalid phone number format" });
    }

    const inquiryData = {
      property: property._id,
      message,
      customerName: name || req.user?.name || "Guest Buyer",
      customerEmail: cleanEmail || req.user?.email || "",
      customerPhone: cleanPhone || req.user?.phone || "",
      assignedAgent: property.agent || property.owner,
      status: "New",
    };

    if (req.user?._id) {
      inquiryData.customer = req.user._id;
    }

    const inquiry = new Inquiry(inquiryData);
    await inquiry.save();

    if (req.body?.visitorId || req.user?._id) {
      const vId = String(req.body?.visitorId || `user:${req.user._id}`).slice(0, 80);
      UserBehavior.findOneAndUpdate(
        { visitorId: vId },
        {
          ...(req.user?._id ? { $set: { user: req.user._id, lastActiveAt: new Date() } } : { $set: { lastActiveAt: new Date() } }),
          $push: { interactions: { $each: [{ propertyId: property._id, action: "inquiry", dwellSeconds: 0, createdAt: new Date() }], $slice: -40 } },
        },
        { upsert: true }
      ).catch(() => {});
    }

    // Non-blocking WhatsApp notification to agent/main number + opted-in buyer
    (async () => {
      const agentDoc = property.agent ? await User.findById(property.agent, "phone").lean().catch(() => null) : null;
      await notifyLeadInquiry({
        property,
        inquiry,
        agentPhone: agentDoc?.phone,
        buyerNotifyOptIn: Boolean(req.body?.whatsappOptIn),
        frontendUrl: req.headers.origin,
      });
    })().catch(() => {});

    res.status(201).json({
      success: true,
      message: "Your inquiry has been submitted! An agent will contact you shortly.",
      data: inquiry,
    });
  } catch (error) {
    console.error("Create inquiry error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// CREATE Visit / Tour Booking (from buyer)
export const createVisit = async (req, res) => {
  try {
    const { propertyId, visitDate, notes, name, email, phone } = req.body;

    if (!propertyId || !visitDate) {
      return res.status(400).json({ success: false, message: "Property ID and visit date are required" });
    }

    let property = null;
    if (mongoose.Types.ObjectId.isValid(propertyId)) {
      property = await Property.findById(propertyId);
    }
    if (!property) {
      property = await Property.findOne({ slug: propertyId });
    }
    if (!property || property.approvalStatus !== "approved") {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    const cleanEmail = typeof email === "string" ? email.trim() : "";
    const cleanPhone = typeof phone === "string" ? phone.trim() : "";
    if (cleanEmail && !/^[^\s@?#&]+@[^\s@?#&]+\.[^\s@?#&]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: "Invalid email format" });
    }
    if (cleanPhone && !/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)) {
      return res.status(400).json({ success: false, message: "Invalid phone number format" });
    }

    const visitData = {
      property: property._id,
      visitDate: new Date(visitDate),
      notes: notes || "",
      customerName: name || req.user?.name || "Guest Buyer",
      customerEmail: cleanEmail || req.user?.email || "",
      customerPhone: cleanPhone || req.user?.phone || "",
      agent: property.agent || property.owner,
      status: "Pending",
    };

    if (req.user?._id) {
      visitData.customer = req.user._id;
    }

    const visit = new Visit(visitData);
    await visit.save();

    if (req.body?.visitorId || req.user?._id) {
      const vId = String(req.body?.visitorId || `user:${req.user._id}`).slice(0, 80);
      UserBehavior.findOneAndUpdate(
        { visitorId: vId },
        {
          ...(req.user?._id ? { $set: { user: req.user._id, lastActiveAt: new Date() } } : { $set: { lastActiveAt: new Date() } }),
          $push: { interactions: { $each: [{ propertyId: property._id, action: "visit", dwellSeconds: 0, createdAt: new Date() }], $slice: -40 } },
        },
        { upsert: true }
      ).catch(() => {});
    }

    // Non-blocking WhatsApp notification to agent/main number + opted-in buyer
    (async () => {
      const agentDoc = property.agent ? await User.findById(property.agent, "phone").lean().catch(() => null) : null;
      await notifyTourBooking({
        property,
        visit,
        agentPhone: agentDoc?.phone,
        buyerNotifyOptIn: Boolean(req.body?.whatsappOptIn),
        frontendUrl: req.headers.origin,
      });
    })().catch(() => {});

    res.status(201).json({
      success: true,
      message: "Tour scheduled successfully! The agent will confirm your appointment.",
      data: visit,
    });
  } catch (error) {
    console.error("Create visit error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// TOGGLE Favorite (increment/decrement favoritesCount - supports ObjectId and slug)
export const toggleFavorite = async (req, res) => {
  try {
    const id = req.params.id;
    const { isFavorite } = req.body; // true = add favorite, false = remove

    const increment = isFavorite ? 1 : -1;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };

    let updated = await Property.findOneAndUpdate(
      query,
      { $inc: { favoritesCount: increment } },
      { new: true }
    );

    if (!updated && mongoose.Types.ObjectId.isValid(id)) {
      updated = await Property.findOneAndUpdate(
        { slug: id },
        { $inc: { favoritesCount: increment } },
        { new: true }
      );
    }

    if (!updated) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    if (updated.favoritesCount < 0) {
      updated.favoritesCount = 0;
      await updated.save();
    }

    res.status(200).json({ success: true, favoritesCount: updated.favoritesCount });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// UPDATE property
export const updateproperty = async (req, res) => {
  try {
    const id = req.params.id;

    const existing = await Property.findById(id);
    if (!existing) {
      return res.status(404).json({ msg: "Property not found" });
    }
    // Allow if user is ADMIN -OR- user is the creator (Agent/Owner)
    const isCreator = 
        existing.agent?.toString() === req.user._id.toString() || 
        existing.owner?.toString() === req.user._id.toString();

    if (req.user.role !== "admin" && !isCreator) {
      return res.status(403).json({ 
        msg: "Access denied. You can only update your own properties." 
      });
    }

    // Whitelist updatable fields to prevent mass assignment of protected fields
    // (such as approvalStatus, agent, owner, viewsCount, favoritesCount)
    const allowedFields = [
      "title",
      "description",
      "status",
      "propertyType",
      "price",
      "currency",
      "rentFrequency",
      "hoaFees",
      "taxesAnnual",
      "isNegotiable",
      "bedrooms",
      "bathrooms",
      "areaSqft",
      "lotSize",
      "parking",
      "yearBuilt",
      "floors",
      "ownershipType",
      "location",
      "videoUrl",
      "virtualTourUrl",
      "amenities",
      "tags",
      "neighborhood",
      "slug",
    ];
    if (req.user.role === "admin") {
      allowedFields.push("approvalStatus", "isFeatured");
    }

    const updateData = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    const city = updateData.location?.city || req.body.locationCity || existing.location?.city || '';
    const title = updateData.title || existing.title;
    const propertyType = updateData.propertyType || existing.propertyType;
    const bedrooms = updateData.bedrooms ?? existing.bedrooms;

    if (!existing.slug || (updateData.title && updateData.title !== existing.title && !updateData.slug)) {
      updateData.slug = await generateUniqueSlug(title, { propertyType, bedrooms, city }, existing._id);
    }

    const updated = await Property.findByIdAndUpdate(id, { $set: updateData }, {
      new: true,
      runValidators: true,
    });

    // Invalidate caches
    await invalidatePropertyCaches(id, updated?.slug || existing.slug);

    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};



// DELETE property
export const deleteproperty = async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await Property.findById(id);

    if (!existing) {
      return res.status(404).json({ msg: "Property not found" });
    }

     // Allow if user is ADMIN -OR- user is the creator
    const isCreator = 
        existing.agent?.toString() === req.user._id.toString() || 
        existing.owner?.toString() === req.user._id.toString();

    if (req.user.role !== "admin" && !isCreator) {
        return res.status(403).json({ 
            msg: "Access denied. You can only delete your own properties." 
        });
    }

    const deleted = await Property.findByIdAndDelete(id);

    // Invalidate caches
    await invalidatePropertyCaches(id, existing.slug);

    res.status(200).json({
      msg: "Property deleted successfully",
      data: deleted,
    });
  } catch (error) {
    res.status(500).json({ msg: error.message });
  }
};



//filter Serch property
export const getFilteredproperty = async (req, res) => {
  try {
    // 1) Build filter from query (enforce approved-only on public search)
    const filter = buildPropertyFilter(req.query);
    filter.approvalStatus = "approved";

    // 2) Pagination & limits (explicit numbers)
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 10, 100);
    const skip = (page - 1) * limit;

    // 3) Sorting
    const sort = req.query.sort || "latest";
    const sortOption = {
      price_low: { price: 1 },
      price_high: { price: -1 },
      popular: { favoritesCount: -1, viewsCount: -1, createdAt: -1 },
      latest: { isFeatured: -1, createdAt: -1 },
    };
    const sortBy = sortOption[sort] || { isFeatured: -1, createdAt: -1 };

    // 4) Build a stable cache key using only allowlisted query parameters
    const allowedCacheParams = [
      "city", "state", "minPrice", "maxPrice", "status", "propertyType",
      "price", "bedrooms", "amenities", "tags", "parking", "minArea",
      "maxArea", "search",
    ];
    const cacheQuery = {};
    for (const key of allowedCacheParams) {
      if (req.query[key] !== undefined && typeof req.query[key] === "string") {
        cacheQuery[key] = req.query[key];
      }
    }
    const queryString = qs.stringify(cacheQuery, { sort: (a, b) => a.localeCompare(b) });
    const cacheKey = `properties:filter:${queryString}:page=${page}:limit=${limit}:sort=${sort}`;

    // 5) Check cache first
    let cachedData = null;
    try {
      cachedData = await redisClient.get(cacheKey);
    } catch (redisErr) {
      console.log("Redis get failed for getFilteredproperty:", redisErr.message);
    }
    
    if (cachedData) {
      res.set("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
      return res.status(200).json({
        source: "cache",
        ...JSON.parse(cachedData),
      });
    }

    // 6) Query MongoDB (use lean & select for fast payload & query performance)
    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select("title slug price currency location locationCity locationState propertyType status approvalStatus bedrooms bathrooms areaSqft images badge isFeatured tags viewsCount favoritesCount createdAt")
        .sort(sortBy)
        .skip(skip)
        .limit(limit)
        .lean(),
      Property.countDocuments(filter),
    ]);

    const responseData = {
      success: true,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      totalResults: total,
      properties,
    };

    // 7) Store in cache with TTL (seconds)
    await redisClient.set(cacheKey, JSON.stringify(responseData), { EX: 60 });

    res.set("Cache-Control", "public, max-age=20, stale-while-revalidate=60");
    res.status(200).json({
      source: "database",
      ...responseData,
    });
  } catch (error) {
    console.error("getFilteredproperty error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── GET Agent Dashboard (Summary, My Properties, My Inquiries, My Visits) ───
export const getAgentDashboard = async (req, res) => {
  try {
    const userId = req.user._id;

    // Agent/Owner can see their own properties; Admin can see all
    const propertyQuery = req.user.role === "admin" 
      ? {} 
      : { $or: [{ agent: userId }, { owner: userId }] };

    const inquiryQuery = req.user.role === "admin"
      ? {}
      : { assignedAgent: userId };

    const visitQuery = req.user.role === "admin"
      ? {}
      : { agent: userId };

    const [properties, inquiries, visits] = await Promise.all([
      Property.find(propertyQuery).sort({ createdAt: -1 }),
      Inquiry.find(inquiryQuery).populate("property", "title price location images slug status").sort({ createdAt: -1 }),
      Visit.find(visitQuery).populate("property", "title price location images slug status").sort({ visitDate: -1 }),
    ]);

    const stats = {
      totalProperties: properties.length,
      activeApproved: properties.filter((p) => p.approvalStatus === "approved").length,
      pendingApproval: properties.filter((p) => p.approvalStatus === "pending").length,
      soldOrRented: properties.filter((p) => p.status === "sold" || p.status === "off_market").length,
      totalInquiries: inquiries.length,
      newInquiries: inquiries.filter((i) => i.status === "New").length,
      totalVisits: visits.length,
      pendingVisits: visits.filter((v) => v.status === "Pending").length,
    };

    res.status(200).json({
      success: true,
      stats,
      properties,
      inquiries,
      visits,
    });
  } catch (error) {
    console.error("getAgentDashboard error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── UPDATE Agent Inquiry Status ──────────────────────────────────────────────
export const updateAgentInquiryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ["New", "Contacted", "Interested", "Site Visit Scheduled", "Closed"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid inquiry status" });
    }

    const inquiry = await Inquiry.findById(id);
    if (!inquiry) {
      return res.status(404).json({ success: false, message: "Inquiry not found" });
    }

    // Ensure only assigned agent or admin can update
    const isAssigned = inquiry.assignedAgent?.toString() === req.user._id.toString();
    if (req.user.role !== "admin" && !isAssigned) {
      return res.status(403).json({ success: false, message: "Access denied. Not your inquiry." });
    }

    inquiry.status = status;
    await inquiry.save();

    res.status(200).json({
      success: true,
      message: "Inquiry status updated",
      data: inquiry,
    });
  } catch (error) {
    console.error("updateAgentInquiryStatus error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── UPDATE Agent Visit Status ────────────────────────────────────────────────
export const updateAgentVisitStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ["Pending", "Approved", "Cancelled", "Rescheduled", "Completed"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid visit status" });
    }

    const visit = await Visit.findById(id).populate("property", "title slug");
    if (!visit) {
      return res.status(404).json({ success: false, message: "Visit not found" });
    }

    const isAssigned = visit.agent?.toString() === req.user._id.toString();
    if (req.user.role !== "admin" && !isAssigned) {
      return res.status(403).json({ success: false, message: "Access denied. Not your scheduled visit." });
    }

    visit.status = status;
    await visit.save();

    if (["Approved", "Cancelled", "Rescheduled"].includes(status)) {
      notifyVisitStatusUpdate({
        property: visit.property,
        visit,
        status,
        frontendUrl: req.headers.origin,
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: "Visit status updated",
      data: visit,
    });
  } catch (error) {
    console.error("updateAgentVisitStatus error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── RECOMMENDATIONS: Similar Properties for a Listing ─────────────────────────
export const getSimilarPropertiesHandler = async (req, res) => {
  try {
    const id = req.params.id;
    const limit = Math.min(Math.max(Number(req.query.limit) || 3, 1), 12);
    const cacheKey = `recommendations:similar:${id}:limit=${limit}`;

    const cached = await redisClient.get(cacheKey);
    if (cached) {
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
      return res.status(200).json({ source: "cache", ...JSON.parse(cached) });
    }

    const { catalog } = await getApprovedCatalog();
    const target = catalog.find(
      (p) => String(p._id) === id || (p.slug && p.slug === id)
    );

    if (!target) {
      return res.status(200).json({
        success: true,
        source: "db",
        data: catalog.slice(0, limit),
      });
    }

    const similar = getSimilarProperties(target, catalog, limit);
    const payload = { success: true, data: similar };
    await redisClient.set(cacheKey, JSON.stringify(payload), { EX: 60 });

    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=120");
    return res.status(200).json({ source: "engine", ...payload });
  } catch (error) {
    console.error("getSimilarPropertiesHandler error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── BEHAVIOR TRACKING: Record Search Queries, Filters & Property Interactions ─
export const trackBehaviorEvent = async (req, res) => {
  try {
    const { visitorId: rawVisitorId, type, search, interaction } = req.body || {};
    const visitorId = String(rawVisitorId || (req.user?._id ? `user:${req.user._id}` : "")).trim().slice(0, 80);

    if (!visitorId) {
      return res.status(400).json({ success: false, message: "visitorId is required" });
    }

    if (type === "clear") {
      await UserBehavior.findOneAndUpdate(
        { visitorId },
        { $set: { searches: [], interactions: [], lastActiveAt: new Date() } }
      );
      return res.status(200).json({ success: true, cleared: true });
    }

    const updateDoc = {
      $set: {
        lastActiveAt: new Date(),
        ...(req.user?._id ? { user: req.user._id } : {}),
      },
    };

    if (type === "search" && search && typeof search === "object") {
      const cleanSearch = {
        query: String(search.query || "").trim().slice(0, 200),
        city: String(search.city || "").trim().slice(0, 80),
        propertyType: String(search.propertyType || "").trim().slice(0, 40),
        status: String(search.status || "").trim().slice(0, 20),
        minPrice: Number.isFinite(Number(search.minPrice)) && Number(search.minPrice) > 0 ? Number(search.minPrice) : null,
        maxPrice: Number.isFinite(Number(search.maxPrice)) && Number(search.maxPrice) > 0 ? Number(search.maxPrice) : null,
        bedrooms: Number.isFinite(Number(search.bedrooms)) && Number(search.bedrooms) > 0 ? Number(search.bedrooms) : null,
        amenities: Array.isArray(search.amenities)
          ? search.amenities.map((a) => String(a).trim().toLowerCase()).filter(Boolean).slice(0, 10)
          : [],
        source: ["hero", "listings_filter", "quick_chip", "ai_matchmaker"].includes(search.source)
          ? search.source
          : "listings_filter",
        createdAt: new Date(),
      };

      const hasContent =
        cleanSearch.query ||
        cleanSearch.city ||
        cleanSearch.propertyType ||
        cleanSearch.status ||
        cleanSearch.maxPrice ||
        cleanSearch.bedrooms ||
        cleanSearch.amenities.length > 0;

      if (!hasContent) {
        return res.status(200).json({ success: true, ignored: true });
      }

      updateDoc.$push = { searches: { $each: [cleanSearch], $slice: -25 } };
    } else if (type === "interaction" && interaction && typeof interaction === "object") {
      const rawPid = String(interaction.propertyId || "").trim();
      let resolvedId = mongoose.Types.ObjectId.isValid(rawPid) ? rawPid : null;

      if (!resolvedId && rawPid) {
        const found = await Property.findOne({ slug: rawPid }, "_id").lean();
        if (found?._id) resolvedId = String(found._id);
      }

      if (!resolvedId) {
        return res.status(200).json({ success: true, ignored: true });
      }

      const allowedActions = ["view", "click", "favorite", "inquiry", "visit"];
      const action = allowedActions.includes(interaction.action) ? interaction.action : "view";
      const dwellSeconds = Math.min(Math.max(Number(interaction.dwellSeconds) || 0, 0), 3600);

      updateDoc.$push = {
        interactions: {
          $each: [{ propertyId: resolvedId, action, dwellSeconds, createdAt: new Date() }],
          $slice: -40,
        },
      };
    } else {
      return res.status(400).json({ success: false, message: "Invalid tracking event" });
    }

    await UserBehavior.findOneAndUpdate({ visitorId }, updateDoc, { upsert: true });
    return res.status(202).json({ success: true });
  } catch (error) {
    console.error("trackBehaviorEvent error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Build collaborative co-visitation map from recent user behavior sessions (cached 60s)
async function getCollaborativeCoViewScores(activeSeedIds = [], visitorId = null) {
  if (!activeSeedIds.length) return null;
  const seedSet = new Set(activeSeedIds.map(String));

  let recentPeers = null;
  const peerCacheKey = "recommendations:peers:v1";
  const cachedPeers = await redisClient.get(peerCacheKey);
  if (cachedPeers) {
    recentPeers = JSON.parse(cachedPeers);
  } else {
    recentPeers = await UserBehavior.find({}, "visitorId interactions.propertyId")
      .sort({ lastActiveAt: -1 })
      .limit(80)
      .lean();
    await redisClient.set(peerCacheKey, JSON.stringify(recentPeers), { EX: 60 });
  }

  const coScores = new Map();
  for (const peer of recentPeers) {
    if (visitorId && peer.visitorId === visitorId) continue;
    const peerIds = (peer.interactions || []).map((x) => String(x.propertyId));
    const overlap = peerIds.filter((pid) => seedSet.has(pid)).length;
    if (overlap === 0) continue;

    for (const pid of peerIds) {
      if (!seedSet.has(pid)) {
        coScores.set(pid, (coScores.get(pid) || 0) + overlap);
      }
    }
  }
  return coScores.size > 0 ? coScores : null;
}

// ── RECOMMENDATIONS: Personalized "For You" Feed ─────────────────────────────
export const getPersonalizedRecommendationsHandler = async (req, res) => {
  try {
    const signals = req.body || {};
    const limit = Math.min(Math.max(Number(signals.limit) || 6, 1), 12);
    const visitorId = signals.visitorId ? String(signals.visitorId).trim().slice(0, 80) : null;

    const behaviorQuery = visitorId
      ? { visitorId }
      : req.user?._id
      ? { user: req.user._id }
      : null;

    const [{ source, catalog }, storedBehavior] = await Promise.all([
      getApprovedCatalog(),
      behaviorQuery ? UserBehavior.findOne(behaviorQuery).lean() : Promise.resolve(null),
    ]);

    const mergedSearches = [
      ...(Array.isArray(signals.recentSearches) ? signals.recentSearches : []),
      ...((storedBehavior?.searches || []).slice().reverse()),
    ];

    const mergedInteractions = [
      ...(Array.isArray(signals.interactions) ? signals.interactions : []),
      ...((storedBehavior?.interactions || []).slice().reverse()),
    ];

    const seedIds = Array.from(
      new Set([
        ...(Array.isArray(signals.viewedIds) ? signals.viewedIds.map(String) : []),
        ...(Array.isArray(signals.favoriteIds) ? signals.favoriteIds.map(String) : []),
        ...mergedInteractions.map((x) => String(x.propertyId)),
      ])
    ).slice(0, 15);

    const coViewScores = await getCollaborativeCoViewScores(seedIds, visitorId);

    const result = getPersonalizedRecommendations(
      {
        ...signals,
        recentSearches: mergedSearches,
        interactions: mergedInteractions,
      },
      catalog,
      limit,
      coViewScores
    );

    return res.status(200).json({
      success: true,
      source,
      personalized: result.personalized,
      signalsUsed: {
        searches: mergedSearches.length,
        interactions: mergedInteractions.length,
        collaborativeBoosts: coViewScores ? coViewScores.size : 0,
      },
      data: result.recommendations,
    });
  } catch (error) {
    console.error("getPersonalizedRecommendationsHandler error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── RECOMMENDATIONS: AI Natural-Language Property Matchmaker ───────────────────
export const getAiRecommendationsHandler = async (req, res) => {
  try {
    const { query = "", limit: rawLimit = 4 } = req.body || {};
    const cleanQuery = String(query).trim();
    if (!cleanQuery) {
      return res.status(400).json({ success: false, message: "Search query is required" });
    }

    const limit = Math.min(Math.max(Number(rawLimit) || 4, 1), 12);
    const cacheKey = `recommendations:ai:${cleanQuery.toLowerCase()}:limit=${limit}`;

    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return res.status(200).json({ source: "cache", ...JSON.parse(cached) });
    }

    const { catalog } = await getApprovedCatalog();
    const result = getAiMatchedProperties(cleanQuery, catalog, limit);
    const payload = {
      success: true,
      intent: result.intent,
      totalScanned: result.totalScanned,
      matches: result.matches,
    };

    await redisClient.set(cacheKey, JSON.stringify(payload), { EX: 60 });
    return res.status(200).json({ source: "engine", ...payload });
  } catch (error) {
    console.error("getAiRecommendationsHandler error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};