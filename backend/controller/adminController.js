import User from "../models/User.js";
import Property from "../models/schema.js";
import Inquiry from "../models/Inquiry.js";
import Visit from "../models/Visit.js";
import slugify from "slugify";
import cloudinary from "../config/cloudinary.js";
import { invalidatePropertyCaches } from "../config/redis.js";
import {
  notifyAgentPropertyModeration,
  notifyVisitStatusUpdate,
} from "../utils/whatsapp.js";

async function generateUniqueSlug(title, details = {}, existingId = null) {
  const parts = [];

  if (details.propertyType) {
    parts.push(details.propertyType);
  }

  if (details.bedrooms && Number(details.bedrooms) > 0) {
    parts.push(`${details.bedrooms}bhk`);
  }

  if (title) {
    parts.push(title);
  }

  if (details.city) {
    parts.push(details.city);
  }

  const rawBase = parts.length > 0 ? parts.join(" ") : (title || "luxury-property");

  let base = slugify(rawBase, {
    lower: true,
    strict: true,
    trim: true,
    remove: /[*+~.()'"!:@\/\\#?%&=]/g,
  });

  if (!base || base.length < 3) {
    base = `property-${Date.now().toString(36)}`;
  }

  if (base.length > 80) {
    base = base.substring(0, 80).replace(/-+$/, "");
  }

  let slug = base;
  let i = 0;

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


// @desc    Get all users
// @route   GET /api/v1/admin/users
// @access  Private/Admin
export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}).select("-password");
    res.json({ success: true, count: users.length, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a user
// @route   DELETE /api/v1/admin/users/:id
// @access  Private/Admin
export const deleteUser = async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: "Cannot delete your own admin account" });
    }
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: "User removed successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all properties (including pending/rejected)
// @route   GET /api/v1/admin/properties
// @access  Private/Admin
export const getAllProperties = async (req, res) => {
  try {
    const { approvalStatus } = req.query;
    const filter = {};
    if (approvalStatus) filter.approvalStatus = approvalStatus;

    const properties = await Property.find(filter)
      .populate("agent", "name email phone")
      .populate("owner", "name email phone")
      .sort({ createdAt: -1 });
    res.json({ success: true, count: properties.length, data: properties });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Approve or reject a property
// @route   PATCH /api/v1/admin/properties/:id/status
// @access  Private/Admin
export const updatePropertyStatus = async (req, res) => {
  try {
    const { approvalStatus } = req.body;
    if (!["pending", "approved", "rejected"].includes(approvalStatus)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const property = await Property.findByIdAndUpdate(
      req.params.id,
      { approvalStatus },
      { new: true }
    );

    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }

    await invalidatePropertyCaches(req.params.id, property.slug);
    if (property.agent && ["approved", "rejected"].includes(approvalStatus)) {
      User.findById(property.agent, "phone")
        .lean()
        .then((agentDoc) =>
          notifyAgentPropertyModeration({
            property,
            agentPhone: agentDoc?.phone,
            approvalStatus,
            frontendUrl: req.headers.origin,
          })
        )
        .catch(() => {});
    }
    res.json({ success: true, data: property });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete a property (fake listing)
// @route   DELETE /api/v1/admin/properties/:id
// @access  Private/Admin
export const deleteProperty = async (req, res) => {
  try {
    const property = await Property.findByIdAndDelete(req.params.id);
    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }
    await invalidatePropertyCaches(req.params.id, property.slug);
    res.json({ success: true, message: "Property removed successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Analytics Dashboard Data
// @route   GET /api/v1/admin/analytics
// @access  Private/Admin
export const getAnalytics = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalAgents = await User.countDocuments({ role: "agent" });
    const totalOwners = await User.countDocuments({ role: "owner" });
    const totalBuyers = await User.countDocuments({ role: "user" });

    const totalProperties = await Property.countDocuments();
    const approvedProperties = await Property.countDocuments({ approvalStatus: "approved" });
    const pendingProperties = await Property.countDocuments({ approvalStatus: "pending" });
    const rejectedProperties = await Property.countDocuments({ approvalStatus: "rejected" });

    // Aggregate total views & favorites across all listings
    const viewsAgg = await Property.aggregate([
      {
        $group: {
          _id: null,
          totalViews: { $sum: "$viewsCount" },
          totalFavorites: { $sum: "$favoritesCount" },
        },
      },
    ]);
    const totalViews = viewsAgg[0]?.totalViews || 0;
    const totalFavorites = viewsAgg[0]?.totalFavorites || 0;

    // Inquiries stats
    const totalInquiries = await Inquiry.countDocuments();
    const newInquiries = await Inquiry.countDocuments({ status: "New" });

    // Visits stats
    const totalVisits = await Visit.countDocuments();
    const pendingVisits = await Visit.countDocuments({ status: "Pending" });

    // Top 5 viewed properties
    const topViewedProperties = await Property.find({})
      .sort({ viewsCount: -1 })
      .limit(5)
      .select("title viewsCount favoritesCount price currency location images status approvalStatus");

    const propertiesByStatus = await Property.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } }
    ]);

    res.json({
      success: true,
      data: {
        users: { total: totalUsers, agents: totalAgents, owners: totalOwners, buyers: totalBuyers },
        properties: {
          total: totalProperties,
          approved: approvedProperties,
          pending: pendingProperties,
          rejected: rejectedProperties,
          byStatus: propertiesByStatus,
        },
        engagement: {
          totalViews,
          totalFavorites,
          totalInquiries,
          newInquiries,
          totalVisits,
          pendingVisits,
        },
        topViewedProperties,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update User (role, isBlocked)
// @route   PATCH /api/v1/admin/users/:id
// @access  Private/Admin
export const updateUser = async (req, res) => {
  try {
    const { role, isBlocked } = req.body;
    const isSelf = req.params.id === req.user._id.toString();
    const updateData = {};

    if (role !== undefined) {
      if (!["user", "agent", "owner", "admin"].includes(role)) {
        return res.status(400).json({ success: false, message: "Invalid role" });
      }
      if (isSelf && role !== "admin") {
        return res.status(400).json({ success: false, message: "Cannot demote your own admin account" });
      }
      updateData.role = role;
    }

    if (isBlocked !== undefined) {
      if (typeof isBlocked !== "boolean") {
        return res.status(400).json({ success: false, message: "isBlocked must be a boolean" });
      }
      if (isSelf && isBlocked) {
        return res.status(400).json({ success: false, message: "Cannot block your own admin account" });
      }
      updateData.isBlocked = isBlocked;
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).select("-password");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update Property Details (isFeatured, status, etc)
// @route   PATCH /api/v1/admin/properties/:id
// @access  Private/Admin
export const updatePropertyGeneral = async (req, res) => {
  try {
    const allowedFields = [
      "title", "description", "status", "approvalStatus", "isFeatured",
      "propertyType", "price", "currency", "rentFrequency", "hoaFees",
      "taxesAnnual", "isNegotiable", "bedrooms", "bathrooms", "areaSqft",
      "lotSize", "parking", "yearBuilt", "floors", "ownershipType",
      "location", "videoUrl", "virtualTourUrl", "amenities", "tags", "neighborhood"
    ];
    const updateData = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    const property = await Property.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    );
    if (!property) return res.status(404).json({ success: false, message: "Property not found" });

    await invalidatePropertyCaches(req.params.id, property.slug);
    if (req.body.approvalStatus && property.agent && ["approved", "rejected"].includes(req.body.approvalStatus)) {
      User.findById(property.agent, "phone")
        .lean()
        .then((agentDoc) =>
          notifyAgentPropertyModeration({
            property,
            agentPhone: agentDoc?.phone,
            approvalStatus: req.body.approvalStatus,
            frontendUrl: req.headers.origin,
          })
        )
        .catch(() => {});
    }
    res.json({ success: true, data: property });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all inquiries
// @route   GET /api/v1/admin/inquiries
// @access  Private/Admin
export const getAllInquiries = async (req, res) => {
  try {
    const inquiries = await Inquiry.find()
      .populate("customer", "name email phone")
      .populate("property", "title price location")
      .populate("assignedAgent", "name email phone")
      .sort({ createdAt: -1 });
    res.json({ success: true, count: inquiries.length, data: inquiries });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update inquiry (assign agent, change status)
// @route   PATCH /api/v1/admin/inquiries/:id
// @access  Private/Admin
export const updateInquiry = async (req, res) => {
  try {
    const updateData = {};
    if (req.body.status !== undefined) updateData.status = req.body.status;
    if (req.body.assignedAgent !== undefined) updateData.assignedAgent = req.body.assignedAgent;
    if (req.body.message !== undefined) updateData.message = req.body.message;

    const inquiry = await Inquiry.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .populate("customer", "name email phone")
      .populate("property", "title price location")
      .populate("assignedAgent", "name email phone");
    
    if (!inquiry) return res.status(404).json({ success: false, message: "Inquiry not found" });

    res.json({ success: true, data: inquiry });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all visits
// @route   GET /api/v1/admin/visits
// @access  Private/Admin
export const getAllVisits = async (req, res) => {
  try {
    const visits = await Visit.find()
      .populate("customer", "name email phone")
      .populate("property", "title location price")
      .populate("agent", "name email phone")
      .sort({ visitDate: -1, createdAt: -1 });
    res.json({ success: true, count: visits.length, data: visits });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update visit (status, reschedule)
// @route   PATCH /api/v1/admin/visits/:id
// @access  Private/Admin
export const updateVisit = async (req, res) => {
  try {
    const updateData = {};
    if (req.body.status !== undefined) updateData.status = req.body.status;
    if (req.body.visitDate !== undefined) updateData.visitDate = req.body.visitDate;
    if (req.body.agent !== undefined) updateData.agent = req.body.agent;
    if (req.body.notes !== undefined) updateData.notes = req.body.notes;

    const visit = await Visit.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    )
      .populate("customer", "name email phone")
      .populate("property", "title location price slug")
      .populate("agent", "name email phone");
      
    if (!visit) return res.status(404).json({ success: false, message: "Visit not found" });

    if (req.body.status && ["Approved", "Cancelled", "Rescheduled"].includes(req.body.status)) {
      notifyVisitStatusUpdate({
        property: visit.property,
        visit,
        status: req.body.status,
        frontendUrl: req.headers.origin,
      }).catch(() => {});
    }

    res.json({ success: true, data: visit });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};


function isSafePublicHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "::1" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^0\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// @desc    Bulk import properties
// @route   POST /api/v1/admin/properties/bulk
// @access  Private/Admin
export const bulkImportProperties = async (req, res) => {
  try {
    const { properties } = req.body;
    
    if (!properties || !Array.isArray(properties)) {
      return res.status(400).json({ success: false, message: "Properties array is required." });
    }
    if (properties.length > 100) {
      return res.status(400).json({ success: false, message: "Maximum 100 properties per bulk import request." });
    }

    const results = {
      success: [],
      failed: []
    };

    for (let index = 0; index < properties.length; index++) {
      const propData = properties[index];
      const rowNum = propData._rowNum || (index + 1);
      
      try {
        // Validation: required fields
        if (!propData.title || !propData.price || !propData.propertyType || !propData.bedrooms || !propData.bathrooms || !propData.areaSqft) {
            throw new Error("Missing required fields (title, price, propertyType, bedrooms, bathrooms, areaSqft).");
        }
        
        // Invalid price
        if (isNaN(Number(propData.price)) || Number(propData.price) <= 0) {
            throw new Error("Invalid price.");
        }

        // Missing coordinates
        if (!propData.lng || !propData.lat || isNaN(Number(propData.lng)) || isNaN(Number(propData.lat))) {
            throw new Error("Missing or invalid coordinates (lng, lat).");
        }

        // Validate email format if provided
        if (propData.email) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(propData.email)) {
                throw new Error("Wrong email format.");
            }
        }
        
        // Validate phone number if provided
        if (propData.phone) {
            const phoneRegex = /^[0-9\-\+\s\(\)]{10,15}$/; // basic validation
            if (!phoneRegex.test(propData.phone)) {
                throw new Error("Invalid phone number.");
            }
        }

        // Duplicate property title check
        const existingTitle = await Property.findOne({ title: propData.title });
        if (existingTitle) {
            throw new Error("Duplicate property title.");
        }

        // Address check duplicate
        if (propData.street && propData.city) {
            const existingAddress = await Property.findOne({ 
                "location.street": propData.street,
                "location.city": propData.city
            });
            if (existingAddress) {
                throw new Error("Duplicate property address.");
            }
        }

        // Image Auto Import (https-only public URLs, capped at 10 per property)
        let images = [];
        if (typeof propData.imageUrls === "string" && propData.imageUrls.trim()) {
            const urls = propData.imageUrls.split(',').map(u => u.trim()).filter(Boolean).slice(0, 10);
            for (let i = 0; i < urls.length; i++) {
                if (!isSafePublicHttpsUrl(urls[i])) {
                    console.log("Blocked unsafe image URL in bulk import:", urls[i]);
                    continue;
                }
                try {
                    const result = await cloudinary.uploader.upload(urls[i], {
                        folder: "property",
                        resource_type: "image",
                    });
                    images.push({
                        url: result.secure_url,
                        isFeatured: i === 0,
                        order: i,
                    });
                } catch (imgErr) {
                    console.log("Image upload failed for URL:", urls[i], imgErr.message);
                }
            }
        }

        // Validate property type
        const validTypes = ["house", "apartment", "condo", "penthouse", "villa", "townhouse", "land"];
        let pType = propData.propertyType.toLowerCase();
        if (!validTypes.includes(pType)) {
            pType = "house"; // fallback or throw error, let's fallback
        }

        // Generate keyword-rich SEO slug
        const slug = await generateUniqueSlug(propData.title, {
          propertyType: pType,
          bedrooms: propData.bedrooms,
          city: propData.city
        });

        const newPropData = {
            title: propData.title,
            slug,
            description: propData.description || "",
            status: propData.status || "for_sale",
            approvalStatus: "approved", 
            propertyType: pType,
            price: Number(propData.price),
            bedrooms: Number(propData.bedrooms),
            bathrooms: Number(propData.bathrooms),
            areaSqft: Number(propData.areaSqft),
            location: {
                street: propData.street || "",
                city: propData.city || "",
                state: propData.state || "",
                zip: propData.zip || "",
                country: propData.country || "India",
                coordinates: {
                    type: "Point",
                    coordinates: [Number(propData.lng), Number(propData.lat)]
                }
            },
            images: images,
            agent: req.user._id // current admin
        };

        const newProperty = new Property(newPropData);
        await newProperty.save();

        results.success.push({ rowNum, title: propData.title });

      } catch (err) {
        results.failed.push({ rowNum, error: err.message, title: propData.title || "Unknown" });
      }
    }

    await invalidatePropertyCaches();
    res.status(200).json({ success: true, results });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Backfill SEO Slugs for all existing properties
// @route   POST /api/v1/admin/properties/backfill-slugs
// @access  Private/Admin
export const backfillSlugs = async (req, res) => {
  try {
    const properties = await Property.find();
    let updatedCount = 0;

    for (const prop of properties) {
      const city = prop.location?.city || '';
      const richSlug = await generateUniqueSlug(
        prop.title,
        {
          propertyType: prop.propertyType,
          bedrooms: prop.bedrooms,
          city,
        },
        prop._id
      );

      if (prop.slug !== richSlug) {
        prop.slug = richSlug;
        await prop.save();
        updatedCount++;
      }
    }

    res.json({
      success: true,
      message: `Successfully backfilled ${updatedCount} properties with keyword-rich SEO slugs`,
      total: properties.length,
      updated: updatedCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

