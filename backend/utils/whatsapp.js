import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

const DEFAULT_MAIN_NUMBER = "9561249096";
const DEFAULT_COUNTRY_CODE = "91";
const REQUEST_TIMEOUT_MS = 4500;

// In-memory daily pacing safeguard to prevent accidental runaway loops
let pacingWindowStart = Date.now();
let pacingSentCount = 0;

function getConfig() {
  const url = String(process.env.OPENWA_URL || "").trim().replace(/\/+$/, "");
  const apiKey = String(process.env.OPENWA_API_KEY || "").trim();
  const sessionId = String(process.env.OPENWA_SESSION_ID || "").trim();
  const webhookSecret = String(process.env.OPENWA_WEBHOOK_SECRET || "").trim();
  const mainNumberRaw = String(
    process.env.OPENWA_MAIN_NUMBER || process.env.ADMIN_WHATSAPP_NUMBER || DEFAULT_MAIN_NUMBER
  ).trim();
  const safeDailyCap = Math.max(10, Number(process.env.OPENWA_SAFE_DAILY_CAP) || 150);
  const enabled = process.env.OPENWA_ENABLED !== "false" && Boolean(url && apiKey && sessionId);

  return {
    url,
    apiKey,
    sessionId,
    webhookSecret,
    mainNumberRaw,
    safeDailyCap,
    enabled,
  };
}

/**
 * Normalize phone numbers or JIDs into OpenWA chatId format (e.g. "919561249096@c.us")
 */
export function formatWhatsAppChatId(phoneOrJid) {
  if (!phoneOrJid) return null;
  const raw = String(phoneOrJid).trim();
  if (!raw) return null;

  if (raw.endsWith("@c.us") || raw.endsWith("@g.us") || raw.endsWith("@lid")) {
    return raw;
  }

  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  // Strip leading 0 on local numbers
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  // Prefix India country code for 10-digit mobile numbers
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  return `${digits}@c.us`;
}

export function getMainWhatsAppChatId() {
  const { mainNumberRaw } = getConfig();
  return formatWhatsAppChatId(mainNumberRaw);
}

export function getMaskedMainNumber() {
  const { mainNumberRaw } = getConfig();
  const digits = mainNumberRaw.replace(/\D/g, "");
  if (digits.length >= 10) {
    const tail = digits.slice(-10);
    return `+91 ${tail.slice(0, 5)} ${tail.slice(5)}`;
  }
  return mainNumberRaw || DEFAULT_MAIN_NUMBER;
}

function checkAndBumpDailyCap(cap) {
  const now = Date.now();
  if (now - pacingWindowStart > 24 * 60 * 60 * 1000) {
    pacingWindowStart = now;
    pacingSentCount = 0;
  }
  if (pacingSentCount >= cap) {
    return false;
  }
  pacingSentCount += 1;
  return true;
}

/**
 * Verify OpenWA webhook HMAC-SHA256 signature ("X-OpenWA-Signature: sha256=<hex>")
 */
export function verifyOpenWASignature(rawBody, signatureHeader) {
  const { webhookSecret } = getConfig();
  if (!webhookSecret) {
    return { valid: false, reason: "webhook_secret_not_configured" };
  }
  if (!signatureHeader || typeof signatureHeader !== "string") {
    return { valid: false, reason: "missing_signature" };
  }

  const parts = signatureHeader.split("=");
  const hexSig = parts.length === 2 ? parts[1].trim() : signatureHeader.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(hexSig)) {
    return { valid: false, reason: "invalid_signature_format" };
  }

  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody || "")
    .digest("hex");

  const actualBuf = Buffer.from(hexSig, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return { valid: false, reason: "signature_mismatch" };
  }

  return {
    valid: crypto.timingSafeEqual(actualBuf, expectedBuf),
    reason: "checked",
  };
}

/**
 * Send a text message through OpenWA REST API (safe, paced, non-throwing)
 */
export async function sendWhatsAppMessage({ to, text }) {
  const cfg = getConfig();
  if (!cfg.enabled) {
    return { sent: false, reason: "openwa_not_configured" };
  }

  const chatId = formatWhatsAppChatId(to);
  if (!chatId) {
    return { sent: false, reason: "invalid_recipient" };
  }

  const cleanText = String(text || "").trim().slice(0, 4000);
  if (!cleanText) {
    return { sent: false, reason: "empty_message" };
  }

  if (!checkAndBumpDailyCap(cfg.safeDailyCap)) {
    console.warn("⚠️ OpenWA daily safety cap reached; skipping outbound message.");
    return { sent: false, reason: "daily_cap_reached" };
  }

  try {
    const res = await fetch(`${cfg.url}/api/sessions/${encodeURIComponent(cfg.sessionId)}/messages/send-text`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": cfg.apiKey,
      },
      body: JSON.stringify({ chatId, text: cleanText }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`⚠️ OpenWA send failed (${res.status}):`, errText.slice(0, 200));
      return { sent: false, status: res.status, reason: "gateway_error" };
    }

    const data = await res.json().catch(() => ({}));
    return { sent: true, chatId, data };
  } catch (err) {
    console.warn("⚠️ OpenWA send error:", err.message);
    return { sent: false, reason: err.message };
  }
}

export async function getOpenWAStatus() {
  const cfg = getConfig();
  const baseInfo = {
    configured: cfg.enabled,
    mainNumberMasked: getMaskedMainNumber(),
    sessionId: cfg.sessionId ? `${cfg.sessionId.slice(0, 4)}...` : null,
    webhookSecretConfigured: Boolean(cfg.webhookSecret),
    dailySentCount: pacingSentCount,
    safeDailyCap: cfg.safeDailyCap,
  };

  if (!cfg.enabled) {
    return { ...baseInfo, connected: false, state: "not_configured" };
  }

  try {
    const res = await fetch(`${cfg.url}/api/sessions/${encodeURIComponent(cfg.sessionId)}`, {
      method: "GET",
      headers: { "X-API-Key": cfg.apiKey },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      return { ...baseInfo, connected: false, state: `http_${res.status}` };
    }
    const data = await res.json().catch(() => ({}));
    const rawState = String(data?.status || data?.state || data?.data?.status || "unknown").toLowerCase();
    return {
      ...baseInfo,
      connected: ["connected", "ready", "working", "open"].includes(rawState),
      state: rawState,
    };
  } catch (err) {
    return { ...baseInfo, connected: false, state: "unreachable", error: err.message };
  }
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

function buildPropertyUrl(property, frontendUrl) {
  const base = (frontendUrl || process.env.FRONTEND_URL || "https://preview-o7g5--estatevault-web.amplify.app").replace(/\/+$/, "");
  const slugOrId = property?.slug || property?._id || "";
  return slugOrId ? `${base}/property/${encodeURIComponent(slugOrId)}` : base;
}

// ── FEATURE 1: Instant Lead & Tour WhatsApp Alerts ────────────────────────────
export async function notifyLeadInquiry({ property, inquiry, agentPhone, buyerNotifyOptIn = false, frontendUrl }) {
  const url = buildPropertyUrl(property, frontendUrl);
  const priceText = formatPriceINR(property?.price, property?.currency);
  const city = property?.location?.city || property?.locationCity || "India";
  const agentRecipient = formatWhatsAppChatId(agentPhone) || getMainWhatsAppChatId();

  const tasks = [];

  if (agentRecipient) {
    const adminText = [
      `🏡 *New EstateVault Inquiry*`,
      `*Property:* ${property?.title || "Listing"} (${priceText})`,
      `*Location:* ${city}`,
      `*Buyer:* ${inquiry?.customerName || "Guest Buyer"}`,
      inquiry?.customerPhone ? `*Phone:* ${inquiry.customerPhone}` : null,
      inquiry?.customerEmail ? `*Email:* ${inquiry.customerEmail}` : null,
      `*Message:* ${inquiry?.message || ""}`,
      `*Link:* ${url}`,
    ]
      .filter(Boolean)
      .join("\n");

    tasks.push(sendWhatsAppMessage({ to: agentRecipient, text: adminText }));
  }

  if (buyerNotifyOptIn && inquiry?.customerPhone) {
    const buyerText = [
      `✅ *Inquiry Received — EstateVault*`,
      `Hi ${inquiry?.customerName || "there"}, we shared your inquiry for *${property?.title || "this property"}* (${priceText}, ${city}) with the listing agent.`,
      `View details: ${url}`,
    ].join("\n\n");

    tasks.push(sendWhatsAppMessage({ to: inquiry.customerPhone, text: buyerText }));
  }

  await Promise.allSettled(tasks);
}

export async function notifyTourBooking({ property, visit, agentPhone, buyerNotifyOptIn = false, frontendUrl }) {
  const url = buildPropertyUrl(property, frontendUrl);
  const priceText = formatPriceINR(property?.price, property?.currency);
  const city = property?.location?.city || property?.locationCity || "India";
  const dateLabel = visit?.visitDate
    ? new Date(visit.visitDate).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Requested date";
  const agentRecipient = formatWhatsAppChatId(agentPhone) || getMainWhatsAppChatId();

  const tasks = [];

  if (agentRecipient) {
    const agentText = [
      `📅 *New Property Tour Request*`,
      `*Property:* ${property?.title || "Listing"} (${priceText}, ${city})`,
      `*Requested For:* ${dateLabel}`,
      `*Visitor:* ${visit?.customerName || "Guest Buyer"}`,
      visit?.customerPhone ? `*Phone:* ${visit.customerPhone}` : null,
      visit?.notes ? `*Notes:* ${visit.notes}` : null,
      `*Manage / View:* ${url}`,
    ]
      .filter(Boolean)
      .join("\n");

    tasks.push(sendWhatsAppMessage({ to: agentRecipient, text: agentText }));
  }

  if (buyerNotifyOptIn && visit?.customerPhone) {
    const buyerText = [
      `📅 *Tour Request Submitted — EstateVault*`,
      `Hi ${visit?.customerName || "there"}, your tour request for *${property?.title || "the property"}* on *${dateLabel}* has been sent to the agent.`,
      `We will notify you here once confirmed. Listing: ${url}`,
    ].join("\n\n");

    tasks.push(sendWhatsAppMessage({ to: visit.customerPhone, text: buyerText }));
  }

  await Promise.allSettled(tasks);
}

export async function notifyVisitStatusUpdate({ property, visit, status, frontendUrl }) {
  if (!visit?.customerPhone) return;
  const url = buildPropertyUrl(property, frontendUrl);
  const dateLabel = visit?.visitDate
    ? new Date(visit.visitDate).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "";

  const statusEmoji = status === "Approved" ? "✅" : status === "Cancelled" ? "❌" : "🔄";
  const text = [
    `${statusEmoji} *Tour ${status} — EstateVault*`,
    `Hi ${visit.customerName || "there"}, your visit for *${property?.title || "the property"}*${dateLabel ? ` (${dateLabel})` : ""} is now *${status}*.`,
    `Listing: ${url}`,
  ].join("\n\n");

  await sendWhatsAppMessage({ to: visit.customerPhone, text });
}

// ── FEATURE 2: Property Moderation & Seller/Admin Alerts ─────────────────────
export async function notifyAdminNewPendingProperty({ property, creator, frontendUrl }) {
  const mainChat = getMainWhatsAppChatId();
  if (!mainChat) return;

  const base = (frontendUrl || process.env.FRONTEND_URL || "https://preview-o7g5--estatevault-web.amplify.app").replace(/\/+$/, "");
  const text = [
    `⏳ *New Listing Pending Approval*`,
    `*Title:* ${property?.title || "Untitled"}`,
    `*Type:* ${property?.propertyType || "Property"} • *Price:* ${formatPriceINR(property?.price, property?.currency)}`,
    `*Location:* ${property?.location?.city || property?.locationCity || "India"}`,
    `*Submitted By:* ${creator?.name || "Agent"} (${creator?.email || ""})`,
    `Approve in Admin Portal: ${base}/admin`,
  ].join("\n");

  await sendWhatsAppMessage({ to: mainChat, text });
}

export async function notifyAgentPropertyModeration({ property, agentPhone, approvalStatus, frontendUrl }) {
  const recipient = formatWhatsAppChatId(agentPhone);
  if (!recipient) return;

  const url = buildPropertyUrl(property, frontendUrl);
  const approved = approvalStatus === "approved";
  const text = approved
    ? `🎉 *Listing Approved & Live — EstateVault*\nYour property *${property?.title || "Listing"}* is now approved and visible to buyers.\nView: ${url}`
    : `⚠️ *Listing Status Updated (${approvalStatus}) — EstateVault*\nYour property *${property?.title || "Listing"}* was marked *${approvalStatus}*. Please check your Agent Panel for details.`;

  await sendWhatsAppMessage({ to: recipient, text });
}
