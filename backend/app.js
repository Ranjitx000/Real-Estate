import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import mongoose from "mongoose";
import Property from "./models/schema.js";
import propertyRoutes from "./routes/userRoutes.js";
import authRoutesrouter from "./routes/auth.routes.js";
import adminRoutes from "./routes/adminRoutes.js";

// Load environment variables first
dotenv.config();

const app = express();

// Trust first proxy (Render / Vercel / Nginx) so rate limiters use real client IP
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// ── CORS — restrict to allowed origins from .env ──────────────────────────────
// Dev:  ALLOWED_ORIGINS=http://localhost:5173
// Prod: ALLOWED_ORIGINS=https://your-frontend.com,https://www.your-frontend.com
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map(o => o.trim());

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman, mobile apps)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: Origin "${origin}" is not allowed`));
  },
  credentials: true,
}));

app.use(compression());
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// ── MongoDB connection ─────────────────────────────────────────────────────────
if (!process.env.MONGODBURL) {
  console.error("❌ MONGODBURL is missing in backend/.env");
} else {
  mongoose
    .connect(process.env.MONGODBURL, {
      serverSelectionTimeoutMS: 5000,
    })
    .then(() => console.log("✅ MongoDB Connected"))
    .catch((err) => {
      console.error("❌ MongoDB Error:", err.message);
      if (err.message.includes("ENOTFOUND")) {
        console.error("👉 The MongoDB Atlas cluster hostname could not be resolved. Verify your cluster URL in .env, or use local MongoDB (mongodb://127.0.0.1:27017/estate).");
      }
    });
}

// Health-check route
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    env:  process.env.NODE_ENV || "development",
    message: "Real Estate API is running ✔",
  });
});

const resolveFrontendBaseUrl = (req) => {
  if (process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL.replace(/\/+$/, "");
  }
  const reqOrigin = req.headers.origin;
  if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, "");
  }
  return (allowedOrigins[0] || "http://localhost:5173").replace(/\/+$/, "");
};

const escapeXml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

// ── SEO: Dynamic XML Sitemap ──────────────────────────────────────────────────
app.get("/sitemap.xml", async (req, res) => {
  try {
    const frontendBaseUrl = escapeXml(resolveFrontendBaseUrl(req));

    // Fetch approved properties for search engine crawling
    const properties = await Property.find(
      { approvalStatus: "approved" },
      "slug _id updatedAt createdAt"
    ).lean();

    const staticRoutes = [
      { url: "/", changefreq: "daily", priority: "1.0" },
      { url: "/Listing", changefreq: "hourly", priority: "0.9" },
    ];

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n`;
    xml += `        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n`;
    xml += `        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">\n`;

    const now = new Date().toISOString().split("T")[0];

    // Static high-priority pages
    for (const route of staticRoutes) {
      xml += `  <url>\n`;
      xml += `    <loc>${frontendBaseUrl}${route.url}</loc>\n`;
      xml += `    <lastmod>${now}</lastmod>\n`;
      xml += `    <changefreq>${route.changefreq}</changefreq>\n`;
      xml += `    <priority>${route.priority}</priority>\n`;
      xml += `  </url>\n`;
    }

    // Dynamic individual property detail pages
    for (const prop of properties) {
      const slugOrId = prop.slug || prop._id;
      const lastModDate = prop.updatedAt || prop.createdAt || new Date();
      const lastmod = new Date(lastModDate).toISOString().split("T")[0];

      xml += `  <url>\n`;
      xml += `    <loc>${frontendBaseUrl}/property/${encodeURIComponent(slugOrId)}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>daily</changefreq>\n`;
      xml += `    <priority>0.8</priority>\n`;
      xml += `  </url>\n`;
    }

    xml += `</urlset>`;

    res.header("Content-Type", "application/xml; charset=utf-8");
    res.header("Cache-Control", "public, max-age=3600"); // Cache 1 hr
    return res.status(200).send(xml);
  } catch (error) {
    console.error("Sitemap generation error:", error);
    return res.status(500).send("Error generating sitemap");
  }
});

// ── SEO: Dynamic robots.txt ───────────────────────────────────────────────────
app.get("/robots.txt", (req, res) => {
  const hostUrl = resolveFrontendBaseUrl(req);

  const robots = `# EstateVault Search Engine Crawler Directives
User-agent: *
Allow: /
Allow: /Listing
Allow: /property/
Disallow: /admin
Disallow: /login
Disallow: /register
Disallow: /forgot-password
Disallow: /api/

Sitemap: ${hostUrl}/sitemap.xml
`;
  res.header("Content-Type", "text/plain; charset=utf-8");
  return res.status(200).send(robots);
});

// ── API Routes ────────────────────────────────────────────────────────────────
app.use("/api/v1", propertyRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/auth",   authRoutesrouter);

// ── Start server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "0.0.0.0";
app.listen(PORT, HOST, () =>
  console.log(`🚀 Server running on ${HOST}:${PORT} [${process.env.NODE_ENV || 'development'}]`)
);

// ── Global Error Handler ───────────────────────────────────────────────────────
// Ensures all errors (Multer, Mongoose, custom) return JSON, never HTML
app.use((err, req, res, next) => {
  console.error("⛔ Global Error Handler:", err.stack);
  
  // Handle Multer errors specifically if needed
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: "File too large (max 5MB)" });
  }

  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: err.message || "Internal Server Error",
    // Only include stack in dev
    error: process.env.NODE_ENV === 'development' ? err : {},
  });
});







