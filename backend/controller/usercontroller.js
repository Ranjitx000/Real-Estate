import mongoose from "mongoose";
import Property from "../models/schema.js";
import Inquiry from "../models/Inquiry.js";
import Visit from "../models/Visit.js";
import slugify from "slugify";
import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import redisClient from "../config/redis.js";
import { buildPropertyFilter } from "../utils/propertyFilter.js";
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

    // Only admins can pre-approve or feature a listing at creation
    addproperty.approvalStatus =
      req.user.role === "admin" && ["pending", "approved", "rejected"].includes(body.approvalStatus)
        ? body.approvalStatus
        : "pending";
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

    // Invalidate cache
    try {
      await redisClient.del("property=list");
    } catch (cacheErr) {
      console.log("Redis cache invalidation failed:", cacheErr.message);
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

// LIST all property
export const listallproperty = async (req, res) => {
  try {
    const cashakey = "property=list";
    let cachedData = null;
    try {
      cachedData = await redisClient.get(cashakey);
    } catch (redisErr) {
      console.log("Redis get failed for listallproperty:", redisErr.message);
    }

    if (cachedData) {
      return res.status(200).json({
        source: "cache",
        data: JSON.parse(cachedData),
      });
    }

    const list = await Property.find({ approvalStatus: "approved" });
    if (!list || list.length === 0) {
      return res.status(404).json({ msg: "No property found" });
    }

    try {
      await redisClient.set(cashakey, JSON.stringify(list), { EX: 60 });
    } catch (redisErr) {
      console.log("Redis set failed for listallproperty:", redisErr.message);
    }

    res.status(200).json({ source: "db", data: list });
  } catch (error) {
    console.error("Redis/List error:", error);
    res.status(500).json({ message: error.message });
  }
};

// GET single property & increment view counter (supports both ObjectId and SEO slug)
export const getsingleproperty = async (req, res) => {
  try {
    const id = req.params.id;

    // Check if id is a 24-char ObjectId; if not, treat as SEO slug
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };

    // Atomically increment the view counter in MongoDB & populate agent
    let single = await Property.findOneAndUpdate(
      query,
      { $inc: { viewsCount: 1 } },
      { new: true }
    ).populate("agent", "name email phone");

    // Fallback: If ObjectId didn't match a document, check if slug matches the id string
    if (!single && mongoose.Types.ObjectId.isValid(id)) {
      single = await Property.findOneAndUpdate(
        { slug: id },
        { $inc: { viewsCount: 1 } },
        { new: true }
      ).populate("agent", "name email phone");
    }

    if (!single) {
      return res.status(404).json({ msg: "Property not found" });
    }

    // Restrict unapproved/rejected listings to admin or the listing's agent/owner
    const isAdmin = req.user?.role === "admin";
    const isCreator =
      req.user?._id &&
      (single.agent?._id?.toString() === req.user._id.toString() ||
        single.owner?.toString() === req.user._id.toString());
    if (single.approvalStatus !== "approved" && !isAdmin && !isCreator) {
      return res.status(404).json({ msg: "Property not found" });
    }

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

    // Invalidate cache
    try {
      await redisClient.del(`property:${id}`);
      await redisClient.del("property=list");
    } catch (cacheErr) {
      console.log("Redis cache invalidation failed:", cacheErr.message);
    }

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

    // Invalidate cache
    try {
      await redisClient.del(`property:${id}`);
      await redisClient.del("property=list");
    } catch (cacheErr) {
      console.log("Redis cache invalidation failed:", cacheErr.message);
    }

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
      latest: { createdAt: -1 },
    };
    const sortBy = sortOption[sort] || { createdAt: -1 };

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
      return res.status(200).json({
        source: "cache",
        ...JSON.parse(cachedData),
      });
    }

    // 6) Query MongoDB (use lean & select for fast payload & query performance)
    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select("title slug price currency location locationCity locationState propertyType status approvalStatus bedrooms bathrooms areaSqft images badge isFeatured createdAt")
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

    // 7) Store in Redis with TTL (seconds)
    try {
      await redisClient.set(cacheKey, JSON.stringify(responseData), { EX: 60 });
    } catch (redisErr) {
      console.log("Redis set failed for getFilteredproperty:", redisErr.message);
    }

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

    const visit = await Visit.findById(id);
    if (!visit) {
      return res.status(404).json({ success: false, message: "Visit not found" });
    }

    const isAssigned = visit.agent?.toString() === req.user._id.toString();
    if (req.user.role !== "admin" && !isAssigned) {
      return res.status(403).json({ success: false, message: "Access denied. Not your scheduled visit." });
    }

    visit.status = status;
    await visit.save();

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