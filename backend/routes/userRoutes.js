import express from "express";
import rateLimit from "express-rate-limit";
import {
  Addproperty,
  deleteproperty,
  getsingleproperty,
  listallproperty,
  updateproperty,
  getFilteredproperty,
  createInquiry,
  createVisit,
  toggleFavorite,
  getAgentDashboard,
  updateAgentInquiryStatus,
  updateAgentVisitStatus,
  getSimilarPropertiesHandler,
  getPersonalizedRecommendationsHandler,
  getAiRecommendationsHandler,
  trackBehaviorEvent,
} from "../controller/usercontroller.js";
import { handleOpenWAWebhook } from "../controller/whatsappController.js";
import upload from "../middleware/upload.js";
import { authorize, protect, optionalAuth } from "../middleware/auth.js";

const propertyRoutes = express.Router();

const leadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: "Too many requests from this IP. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Property CRUD
propertyRoutes.post(
  "/create-property",
  protect,
  authorize("admin", "agent", "owner"),
  upload.array("images", 5),
  Addproperty
);
propertyRoutes.get("/listall-properties", listallproperty);
propertyRoutes.get("/getuserbyid/:id", optionalAuth, getsingleproperty);
propertyRoutes.delete(
  "/delete-property/:id",
  protect,
  authorize("admin", "agent", "owner"),
  deleteproperty
);
propertyRoutes.put(
  "/update-property/:id",
  protect,
  authorize("admin", "agent", "owner"),
  updateproperty
);
propertyRoutes.get("/filter-property", getFilteredproperty);

const behaviorLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 120,
  message: { success: false, message: "Too many tracking events." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Fast Recommendation, Behavior Tracking & AI Matching Engine
propertyRoutes.get("/recommendations/similar/:id", getSimilarPropertiesHandler);
propertyRoutes.post("/recommendations/for-you", optionalAuth, getPersonalizedRecommendationsHandler);
propertyRoutes.post("/recommendations/ai-match", getAiRecommendationsHandler);
propertyRoutes.post("/recommendations/track", behaviorLimiter, optionalAuth, trackBehaviorEvent);

// Lead capture & Engagement (Inquiries, Visits, Favorites)
propertyRoutes.post("/inquiry", leadLimiter, optionalAuth, createInquiry);
propertyRoutes.post("/visit", leadLimiter, optionalAuth, createVisit);
propertyRoutes.post("/property/:id/favorite", leadLimiter, optionalAuth, toggleFavorite);

// OpenWA WhatsApp AI Matchmaker Webhook (HMAC-verified inside handler)
propertyRoutes.post("/webhooks/openwa", handleOpenWAWebhook);

// Agent Dashboard & Lead Management
propertyRoutes.get(
  "/agent/dashboard",
  protect,
  authorize("admin", "agent", "owner"),
  getAgentDashboard
);
propertyRoutes.patch(
  "/agent/inquiry/:id",
  protect,
  authorize("admin", "agent", "owner"),
  updateAgentInquiryStatus
);
propertyRoutes.patch(
  "/agent/visit/:id",
  protect,
  authorize("admin", "agent", "owner"),
  updateAgentVisitStatus
);

export default propertyRoutes;
