# Deployment & Security Learning Notes

This guide explains the security hardening applied to this project and how to deploy it using the **Full-Stack Cloud Stack** (Vercel + Render + MongoDB Atlas + Upstash Redis).

---

## Part 1: Security Concepts & Fixes Applied

### 1. Mass Assignment Prevention (`backend/controller/usercontroller.js`)
- **What was the risk?** `updateproperty` previously spread the entire request body (`{ ...req.body }`) into `Property.findByIdAndUpdate()`. An agent or owner could send `approvalStatus: "approved"`, `isFeatured: true`, or `viewsCount: 9999` to bypass admin moderation or tamper with metrics.
- **What we did:** Created an explicit `allowedFields` whitelist so only editable property fields can be updated. `approvalStatus` and `isFeatured` are only allowed if `req.user.role === "admin"`. Also enabled `runValidators: true` so Mongoose schema rules run on updates.
- **Takeaway:** Never pass raw `req.body` directly into database `.create()` or `.findByIdAndUpdate()`.

### 2. Rate Limiting on Auth Routes (`backend/routes/auth.routes.js`)
- **What was the risk?** `/login` and `/register` had no rate limiters, allowing automated password brute-forcing or registration/email spam.
- **What we did:** Added `loginLimiter` and `registerLimiter` (10 requests per 15 minutes per IP) using `express-rate-limit`.
- **Takeaway:** Every authentication endpoint (login, register, OTP, password reset) should be rate-limited.

### 3. Security Headers with Helmet & `trust proxy` (`backend/app.js`)
- **What was the risk?** Missing HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, etc.) and inaccurate IP detection behind cloud reverse proxies.
- **What we did:**
  - Enabled `app.use(helmet())` to set standard protective HTTP headers.
  - Added `app.set("trust proxy", 1)` so Express reads the real client IP from `X-Forwarded-For` when hosted behind Render, Vercel, or Nginx (otherwise `express-rate-limit` would count all users under one proxy IP).

### 4. Safer File Upload Filtering (`backend/middleware/upload.js`)
- **What was the risk?** `file.mimetype.startsWith("image/")` allowed `image/svg+xml`, and SVG files can contain `<script>` tags (Stored XSS if served inline).
- **What we did:** Restricted uploads to an explicit allowlist: `image/jpeg`, `image/png`, `image/webp`, `image/gif`.

### 5. Dependency Auditing (`npm audit`)
- Always run `npm audit --omit=dev` in both `backend/` and `frontend/` before deploying to catch known CVEs in third-party packages.

### 6. Additional Pre-Deployment Hardening Applied (Post-Audit)
- **Property Creation & Public Visibility (`backend/controller/usercontroller.js`, `backend/app.js`):** Added an explicit field whitelist to `Addproperty` (forcing `approvalStatus: "pending"`, `isFeatured: false`, `viewsCount: 0`, `favoritesCount: 0` for non-admins), restricted public listings/search/`sitemap.xml` and lead creation (`createInquiry`, `createVisit`) to `approvalStatus: "approved"`, and locked `/sitemap.xml` & `/robots.txt` host resolution to `FRONTEND_URL` or `ALLOWED_ORIGINS`.
- **Admin Endpoints & Seeder (`backend/controller/adminController.js`, `backend/seedAdmin.js`):** Added field whitelists and `runValidators: true` to admin `PATCH` endpoints, added self-demotion/self-deletion guards, enforced `https:` public URL validation + batch caps (`<= 100` rows, `<= 10` URLs/row) in `bulkImportProperties`, and updated `seedAdmin.js` to require `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD` from env instead of hardcoded credentials.
- **Auth & Query Safety (`backend/middleware/auth.js`, `backend/controller/authController.js`, `backend/utils/`):** Enforced `isBlocked`/`isVerified` in `optionalAuth`, blocked password reset on deactivated accounts, prevented unverified account overwrites across different emails/phones in `register`, HTML-escaped email template names, fixed `TWILIO_PHONE_NUMBER` env var + lazy init in `sms.js`, added `typeof === "string"` guards in `propertyFilter.js`, allowlisted Redis cache query keys, and rate-limited lead/favorite endpoints.
- **Frontend Safety (`frontend/src/components/BulkImport.jsx`, `frontend/src/pages/AgentDashboardPage.jsx`):** Added a 5MB / 100-row cap and column whitelist to `BulkImport`, and sanitized `tel:` / `mailto:` hrefs in `AgentDashboardPage`.

---

## Part 2: Full-Stack Cloud Deployment Guide

### Architecture Overview
```text
Browser ──► Vercel (React/Vite Static Site)
               │
               │ HTTPS API calls (VITE_API_URL)
               ▼
            Render (Node.js / Express API)
               ├──► MongoDB Atlas (Database)
               ├──► Upstash Redis (Cache)
               └──► Cloudinary (Image Storage)
```

### Step 1: Database & Cache
1. **MongoDB Atlas (Free M0):**
   - Create a cluster → **Network Access** → allow `0.0.0.0/0` (Render uses dynamic IPs).
   - Copy the connection string for `MONGODBURL`.
2. **Upstash Redis (Free Tier):**
   - Create a Redis database → copy the TLS URL (`rediss://...`) for `REDIS_URL`.

### Step 2: Deploy Backend (`backend/`) on Render
1. Push your code to GitHub (never commit `.env` files).
2. Create a **New Web Service** on Render:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start` (now runs `node app.js`)
3. Add these **Environment Variables** in Render:
   - `NODE_ENV=production`
   - `MONGODBURL=<your Atlas URI>`
   - `REDIS_URL=<your Upstash rediss:// URI>`
   - `JWT_SECRET=<long random string>`
   - `JWT_EXPIRES_IN=7d`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `EMAIL_SERVICE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` (or `SMTP_*`)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
   - `ALLOWED_ORIGINS=http://localhost:5173` *(update in Step 4)*
4. Verify by opening `https://<your-render-app>.onrender.com/` — you should see `{"status":"ok", ...}`.

### Step 3: Deploy Frontend (`frontend/`) on Vercel
1. Import the same GitHub repo in Vercel:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
2. Add **Environment Variable** in Vercel:
   - `VITE_API_URL=https://<your-render-app>.onrender.com` *(no trailing slash)*
3. `frontend/vercel.json` is already added so refreshing React Router pages (`/Listing`, `/property/:id`, `/admin`) serves `index.html` instead of `404`.

### Step 4: Connect CORS & Sitemap
In Render → **Environment Variables**, update:
- `ALLOWED_ORIGINS=https://<your-vercel-app>.vercel.app`
- `FRONTEND_URL=https://<your-vercel-app>.vercel.app`

---

## Part 3: Pre-Push Checklist
- [ ] `backend/.env` and `frontend/.env` are NOT tracked in Git (`git status`).
- [ ] `VITE_API_URL` is set in Vercel (not left as `https://your-production-api.com`).
- [ ] `ALLOWED_ORIGINS` and `FRONTEND_URL` in Render match your exact Vercel domain (with `https://`, no trailing slash).
- [ ] `NODE_ENV=production` is set in Render so stack traces are hidden in error responses.
