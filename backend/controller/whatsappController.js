import Property from "../models/schema.js";
import redisClient from "../config/redis.js";
import { getAiMatchedProperties } from "../utils/recommender.js";
import {
  verifyOpenWASignature,
  sendWhatsAppMessage,
  getOpenWAStatus,
  getMainWhatsAppChatId,
} from "../utils/whatsapp.js";

const CATALOG_PROJECTION =
  "title slug description status approvalStatus isFeatured propertyType price currency bedrooms bathrooms areaSqft parking location amenities tags viewsCount favoritesCount images createdAt";

// Simple per-sender cooldown & message dedup to prevent webhook loops
const recentSenderReplies = new Map();
const processedMessageIds = new Set();

function trimCooldownMaps() {
  const now = Date.now();
  for (const [k, ts] of recentSenderReplies.entries()) {
    if (now - ts > 60000) recentSenderReplies.delete(k);
  }
  if (processedMessageIds.size > 500) {
    processedMessageIds.clear();
  }
}

async function loadApprovedCatalog() {
  const cacheKey = "recommendations:catalog:v1";
  const cached = await redisClient.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const catalog = await Property.find({ approvalStatus: "approved" })
    .select(CATALOG_PROJECTION)
    .sort({ isFeatured: -1, createdAt: -1 })
    .lean();

  await redisClient.set(cacheKey, JSON.stringify(catalog), { EX: 90 });
  return catalog;
}

function formatPriceINR(price, currency = "INR") {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return "Price on request";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * FEATURE 3: Two-Way WhatsApp AI Property Matchmaker Webhook
 * POST /api/v1/webhooks/openwa
 */
export const handleOpenWAWebhook = async (req, res) => {
  try {
    const signatureHeader = req.headers["x-openwa-signature"];
    const sigCheck = verifyOpenWASignature(req.rawBody, signatureHeader);

    if (!sigCheck.valid) {
      const statusCode = sigCheck.reason === "webhook_secret_not_configured" ? 503 : 401;
      return res.status(statusCode).json({
        success: false,
        message: "Webhook signature verification failed",
        reason: sigCheck.reason,
      });
    }

    const headerEvent = req.headers["x-openwa-event"];
    const payload = req.body || {};
    const eventName = String(payload.event || headerEvent || "").toLowerCase();

    if (eventName && eventName !== "message.received") {
      return res.status(200).json({ success: true, ignored: true, reason: "non_inbound_event" });
    }

    const msgData = payload.data || payload;
    const from = String(msgData.from || msgData.chatId || "").trim();
    const rawBody = String(msgData.body || msgData.text || "").trim();
    const messageId = msgData.id || msgData.messageId || null;
    const isFromMe = Boolean(msgData.fromMe);
    const isGroup = from.endsWith("@g.us") || Boolean(msgData.isGroup);

    if (!from || !rawBody || isFromMe || from === "status@broadcast") {
      return res.status(200).json({ success: true, ignored: true });
    }

    // In group chats, only respond when explicitly addressed
    if (isGroup && !/^(@estatevault|\/find|!find)\b/i.test(rawBody)) {
      return res.status(200).json({ success: true, ignored: true, reason: "group_unaddressed" });
    }

    trimCooldownMaps();
    if (messageId) {
      if (processedMessageIds.has(messageId)) {
        return res.status(200).json({ success: true, ignored: true, reason: "duplicate_message" });
      }
      processedMessageIds.add(messageId);
    }

    // 3-second anti-loop cooldown per sender
    const lastReplyAt = recentSenderReplies.get(from) || 0;
    if (Date.now() - lastReplyAt < 3000) {
      return res.status(200).json({ success: true, ignored: true, reason: "sender_cooldown" });
    }
    recentSenderReplies.set(from, Date.now());

    const cleanQuery = rawBody.replace(/^(@estatevault|\/find|!find)\s*/i, "").trim();
    const frontendBase = (process.env.FRONTEND_URL || "https://preview-o7g5--estatevault-web.amplify.app").replace(/\/+$/, "");

    if (/^(hi|hello|hey|help|menu|start)$/i.test(cleanQuery)) {
      const welcome = [
        `👋 *Welcome to EstateVault AI Property Assistant!*`,
        `Send what you're looking for in plain English, for example:`,
        `• _"3BHK villa in Hyderabad under 3 Cr"_`,
        `• _"Apartment for rent with parking"_`,
        `• _"4BHK house with pool"_`,
        `Browse all verified homes: ${frontendBase}/Listing`,
      ].join("\n");

      await sendWhatsAppMessage({ to: from, text: welcome });
      return res.status(200).json({ success: true, replied: "welcome" });
    }

    const catalog = await loadApprovedCatalog();
    const result = getAiMatchedProperties(cleanQuery, catalog, 3);
    const matches = result.matches || [];

    let replyText;
    if (matches.length === 0) {
      replyText = `Sorry, I couldn't find matching verified listings right now for "${cleanQuery}".\nBrowse all homes here: ${frontendBase}/Listing`;
    } else {
      const lines = [
        `🏡 *Top ${matches.length} EstateVault Matches for You*`,
        `Query: _"${cleanQuery}"_`,
        ``,
      ];

      matches.forEach(({ property: p, score, reasons }, idx) => {
        const city = p?.location?.city || p?.locationCity || "India";
        const slugOrId = p?.slug || p?._id;
        lines.push(
          `*${idx + 1}. ${p.title}* (${score}% Match)`,
          `   💰 ${formatPriceINR(p.price, p.currency)} • 🛏 ${p.bedrooms || 0} BHK • 📍 ${city}`,
          reasons?.[0] ? `   ✓ ${reasons[0]}` : null,
          `   🔗 ${frontendBase}/property/${encodeURIComponent(slugOrId)}`,
          ``
        );
      });

      lines.push(`More listings: ${frontendBase}/Listing`);
      replyText = lines.filter((l) => l !== null).join("\n");
    }

    const sendRes = await sendWhatsAppMessage({ to: from, text: replyText });
    return res.status(200).json({
      success: true,
      matchedCount: matches.length,
      delivery: sendRes,
    });
  } catch (error) {
    console.error("OpenWA webhook error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ── ADMIN: Check OpenWA Gateway Status ───────────────────────────────────────
export const getWhatsAppStatusHandler = async (_req, res) => {
  try {
    const status = await getOpenWAStatus();
    return res.status(200).json({ success: true, data: status });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// ── ADMIN: Send Test WhatsApp Message ────────────────────────────────────────
export const sendTestWhatsAppHandler = async (req, res) => {
  try {
    const recipient = req.body?.to || getMainWhatsAppChatId();
    const text =
      req.body?.message ||
      "✅ EstateVault OpenWA test message successful! Lead alerts, tour updates, and AI Matchmaker replies are wired up.";

    const result = await sendWhatsAppMessage({ to: recipient, text });
    if (!result.sent) {
      return res.status(400).json({
        success: false,
        message:
          result.reason === "openwa_not_configured"
            ? "OpenWA gateway environment variables (OPENWA_URL, OPENWA_API_KEY, OPENWA_SESSION_ID) are not configured on the backend yet."
            : `Failed to send WhatsApp message: ${result.reason}`,
        data: result,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Test WhatsApp message sent!",
      data: result,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
