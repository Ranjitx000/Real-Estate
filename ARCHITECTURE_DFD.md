# Real Estate Platform — 3-Level Data Flow Diagram (DFD) Architecture

This document provides a comprehensive, multi-level **Data Flow Diagram (DFD)** specification for the **EstateVault Real Estate Platform** architecture. It details data movements, external entities, boundary processes, and persistent data stores across **Level 0 (Context)**, **Level 1 (Subsystem Decomposition)**, and **Level 2 (Detailed Functional Workflows)**.

---

## 1. Architectural Architecture & Component Overview

| Component | Technology Stack | Role / Purpose |
| :--- | :--- | :--- |
| **Frontend Client** | React 18, Vite, Tailwind CSS, Lucide Icons | Responsive UI, Debounced Search, Theme Management, Admin Controls |
| **Backend API Gateway** | Node.js, Express.js (ES Modules) | RESTful API controllers, JWT authentication, data validation |
| **Database Tier** | MongoDB, Mongoose ODM | Document collections: Users, Properties, Inquiries, Visits |
| **Media Cloud CDN** | Cloudinary API | High-resolution image upload, CDN optimization, thumbnail delivery |
| **Email Service** | Nodemailer / SMTP | One-Time Passwords (OTP), password recovery, lead notifications |
| **Geolocation API** | OpenStreetMap / Nominatim Reverse Geocoding | Browser GPS coordinate resolution to municipal city/state |

---

## 2. Level 0 DFD: Context Diagram

The **Level 0 Context Diagram** represents the entire platform as a single centralized system process (`0.0`), interacting with external client roles and third-party utility APIs.

```mermaid
flowchart TD
    %% External Entities
    subgraph Users["Platform Stakeholders"]
        Buyer["Buyer / Tenant Client"]
        Owner["Property Owner / Agent"]
        Admin["Platform Administrator"]
    end

    subgraph ThirdParty["External Services"]
        Cloudinary["Cloudinary Cloud CDN"]
        Nominatim["OpenStreetMap / GPS Engine"]
        SMTP["SMTP Mail Provider"]
    end

    %% Central Process
    System(["0.0 EstateVault Real Estate Management System"])

    %% Data Flows: Buyer
    Buyer -->|"Search queries, GPS location, filters"| System
    Buyer -->|"Inquiry messages & site tour requests"| System
    Buyer -->|"Authentication & favorites"| System
    System -->|"Curated property listings & tour confirmations"| Buyer

    %% Data Flows: Owner / Agent
    Owner -->|"Property submission details & metadata"| System
    Owner -->|"Listing image assets"| System
    Owner -->|"Lead responses & visit status updates"| System
    System -->|"Assigned client leads & property live status"| Owner

    %% Data Flows: Admin
    Admin -->|"Listing approval/rejection decisions"| System
    Admin -->|"Bulk Excel/CSV listings upload"| System
    Admin -->|"User role modification & access toggles"| System
    System -->|"Platform analytics, KPI metrics & audit records"| Admin

    %% Data Flows: External Services
    System -->|"Image binary upload payload"| Cloudinary
    Cloudinary -->|"Secure CDN image URLs"| System

    System -->|"GPS latitude & longitude coordinates"| Nominatim
    Nominatim -->|"Resolved municipal city & state"| System

    System -->|"Email verification & reset tokens"| SMTP
    SMTP -->|"Dispatch status"| System
```

### Context Entity Dictionary
- **Buyer / Tenant**: Discovers listings using debounced search, geolocates current coordinates, submits lead inquiries, books site tours, and manages saved favorites.
- **Owner / Agent**: Registers properties for sale/rent, uploads documentation and photos, receives assigned client leads, and manages tour schedules.
- **Administrator**: Audits new submissions, manages user roles, bulk imports inventory via Excel, and monitors analytics (KPIs, views, pipeline).
- **External Utilities**:
  - **Cloudinary CDN**: Stores image files and delivers optimized responsive images.
  - **OpenStreetMap / Nominatim**: Converts GPS latitude/longitude into city/locality strings.
  - **SMTP Gateway**: Sends password recovery OTPs and system alerts.

---

## 3. Level 1 DFD: Subsystem Decomposition

The **Level 1 Diagram** breaks down process `0.0` into five primary sub-processes, establishing data interactions with persistent database collections (**D1 through D5**).

```mermaid
flowchart TD
    %% External Entities
    Client["Client / Buyer"]
    Agent["Agent / Owner"]
    AdminUser["Administrator"]
    CloudinarySvc["Cloudinary CDN"]
    SMTPSvc["SMTP Email Provider"]

    %% Processes
    P1(["1.0 Identity, Auth & Session Management"])
    P2(["2.0 Property Catalog & Search/Filter Engine"])
    P3(["3.0 Lead Inquiries & Visit Tour Booking"])
    P4(["4.0 Media Processing & Cloud Storage"])
    P5(["5.0 Admin Governance, Approval & Analytics"])

    %% Data Stores
    D1[("D1: Users Store")]
    D2[("D2: Properties Store")]
    D3[("D3: Inquiries Store")]
    D4[("D4: Site Visits Store")]
    D5[("D5: Cloudinary Image Storage")]

    %% P1 Flows
    Client -->|"Registration, login, OTP requests"| P1
    P1 -->|"JWT Token, user profile"| Client
    P1 <-->|"Read/write credentials & OTP hashes"| D1
    P1 -->|"Trigger OTP email payload"| SMTPSvc

    %% P2 Flows
    Client -->|"Search keywords, city, price range, type"| P2
    P2 -->|"Increment view counter"| D2
    D2 -->|"Filtered & paginated property records"| P2
    P2 -->|"Display listings & details view"| Client

    %% P3 Flows
    Client -->|"Submit lead inquiry & schedule visit"| P3
    P3 -->|"Save lead inquiry record"| D3
    P3 -->|"Save tour booking schedule"| D4
    D3 -->|"Lead updates & assigned inquiries"| P3
    D4 -->|"Scheduled visit dates & status"| P3
    P3 -->|"Inquiry notifications & tour schedules"| Agent

    %% P4 Flows
    Agent -->|"Upload property photos"| P4
    P4 -->|"Multi-part image binary stream"| CloudinarySvc
    CloudinarySvc -->|"Optimized asset URLs"| P4
    P4 -->|"Store image URLs in listing payload"| D2

    %% P5 Flows
    AdminUser -->|"Approve/reject listings, edit property"| P5
    AdminUser -->|"Bulk Excel/CSV upload"| P5
    AdminUser -->|"Manage user roles & access"| P5
    P5 <-->|"Read/write listing status & details"| D2
    P5 <-->|"Read/update user roles & status"| D1
    P5 <-->|"Read/update inquiry lead assignments"| D3
    P5 <-->|"Read/update tour appointment statuses"| D4
    P5 -->|"Aggregated KPI analytics & leaderboards"| AdminUser
```

### Data Store Mapping
- **D1: Users Store (`users` collection)**: User documents containing `name`, `email`, `passwordHash`, `role` (`user`, `agent`, `admin`), `favorites`, `resetPasswordToken`, `otpCode`.
- **D2: Properties Store (`properties` collection)**: Property documents containing `title`, `slug`, `price`, `status`, `propertyType`, `location` (street, city, state, zip), `bedrooms`, `bathrooms`, `areaSqft`, `images`, `approvalStatus` (`pending`, `approved`, `rejected`), `viewsCount`, `favoritesCount`.
- **D3: Inquiries Store (`inquiries` collection)**: Client lead entries linking `customer`, `property`, `assignedAgent`, `message`, `status` (`New`, `Contacted`, `Interested`, `Site Visit Scheduled`, `Closed`).
- **D4: Site Visits Store (`visits` collection)**: Appointment bookings linking `customer`, `property`, `agent`, `visitDate`, `status` (`Pending`, `Approved`, `Rescheduled`, `Completed`, `Cancelled`).
- **D5: Cloudinary Image Storage**: Cloud image binaries with transformed public URLs.

---

## 4. Level 2 DFD: Granular Functional Workflows

---

### 4.1 Level 2.1: Property Catalog, Search & Filter Engine (Decomposition of 2.0)

This subsystem details how client search input is debounced, resolved against geolocation, compiled into MongoDB query objects, and delivered with responsive pagination.

```mermaid
flowchart TD
    %% Entity
    UserApp["Client Browser / Mobile UI"]

    %% Sub-processes of 2.0
    P21(["2.1 GPS Geolocation Resolver"])
    P22(["2.2 Input Debounce Handler (400ms)"])
    P23(["2.3 Query Compiler & Filter Builder"])
    P24(["2.4 MongoDB Index Scanner & Aggregator"])
    P25(["2.5 View & Favorite Metrics Tracker"])

    %% Data Stores
    D2Store[("D2: Properties Store")]
    D1Store[("D1: Users Store")]
    NominatimAPI["OpenStreetMap Nominatim"]

    %% Process Flows
    UserApp -->|"GPS Lat/Long coordinates"| P21
    P21 -->|"Reverse geocode HTTP request"| NominatimAPI
    NominatimAPI -->|"Municipal city/town name"| P21
    P21 -->|"Populate location input"| UserApp

    UserApp -->|"Keystrokes: city, keyword, min/max price"| P22
    P22 -->|"Debounced parameters after 400ms delay"| P23
    UserApp -->|"Instant parameters: type, beds, status, sort"| P23

    P23 -->|"Constructs MongoDB Filter: $regex, $gte, $lte, $all"| P24
    P24 <-->|"Executes indexed search with pagination skip/limit"| D2Store
    P24 -->|"Deliver JSON listing payload {properties, totalPages}"| UserApp

    UserApp -->|"Open Property Details View"| P25
    P25 -->|"$inc viewsCount by +1"| D2Store
    UserApp -->|"Toggle Favorite Heart"| P25
    P25 -->|"$addToSet / $pull favorites"| D1Store
    P25 -->|"$inc / $dec favoritesCount"| D2Store
```

---

### 4.2 Level 2.2: Lead Inquiries & Visit Tour Booking Pipeline (Decomposition of 3.0)

This subsystem tracks how customer requests are validated, scheduled, assigned to certified agents, and kept synchronized between parties.

```mermaid
flowchart TD
    %% Entities
    ClientUser["Buyer / Tenant Client"]
    AgentUser["Assigned Agent / Seller"]
    AdminUser["System Administrator"]

    %% Sub-processes of 3.0
    P31(["3.1 Lead Ingestion & Form Validator"])
    P32(["3.2 Agent Assignment Engine"])
    P33(["3.3 Visit Date & Slot Scheduler"])
    P34(["3.4 Lead Pipeline State Manager"])

    %% Data Stores
    D1Users[("D1: Users Store")]
    D2Props[("D2: Properties Store")]
    D3Inqs[("D3: Inquiries Store")]
    D4Visits[("D4: Site Visits Store")]

    %% Process Flows
    ClientUser -->|"Send message inquiry (name, phone, note)"| P31
    P31 -->|"Verify listing exists"| D2Props
    P31 -->|"Write inquiry with status: 'New'"| D3Inqs

    P31 -->|"Notify assignment engine"| P32
    P32 -->|"Identify listing agent/owner"| D2Props
    P32 -->|"Assign inquiry to agent ID"| D3Inqs
    P32 -->|"Deliver new lead details"| AgentUser

    ClientUser -->|"Submit site tour request (date, timeSlot)"| P33
    P33 -->|"Record visit with status: 'Pending'"| D4Visits
    P33 -->|"Send appointment alert"| AgentUser

    AgentUser -->|"Update inquiry state (Contacted, Interested, Closed)"| P34
    AdminUser -->|"Reassign inquiry agent or override status"| P34
    P34 -->|"Persist updated lead status"| D3Inqs

    AgentUser -->|"Confirm or reschedule site visit"| P34
    P34 -->|"Persist updated tour status (Approved, Cancelled)"| D4Visits
    P34 -->|"Deliver confirmation update"| ClientUser
```

---

### 4.3 Level 2.3: Admin Governance, Bulk Import & Analytics (Decomposition of 5.0)

This subsystem explains how platform administrators supervise inventory, parse bulk Excel data, and generate real-time operational analytics.

```mermaid
flowchart TD
    %% Entity
    AdminUI["Admin Dashboard Client"]

    %% Sub-processes of 5.0
    P51(["5.1 Moderation & Property Approval Engine"])
    P52(["5.2 Property General Editor"])
    P53(["5.3 Bulk Excel / CSV Parser & Validator"])
    P54(["5.4 User Role & Account Supervisor"])
    P55(["5.5 Multi-Dimension Analytics Aggregator"])

    %% Stores
    D1U[("D1: Users Store")]
    D2P[("D2: Properties Store")]
    D3I[("D3: Inquiries Store")]
    D4V[("D4: Site Visits Store")]

    %% Flows: Moderation
    AdminUI -->|"Toggle status (approved, pending, rejected)"| P51
    P51 -->|"Update approvalStatus & trigger live publishing"| D2P

    %% Flows: Edit
    AdminUI -->|"Edit title, price, specs, address, description"| P52
    P52 -->|"Patch property document fields"| D2P

    %% Flows: Bulk Import
    AdminUI -->|"Upload .xlsx / .csv spreadsheet file"| P53
    P53 -->|"Parse rows, validate schema & auto-generate slugs"| P53
    P53 -->|"Batch insert approved properties"| D2P
    P53 -->|"Return import summary & error logs"| AdminUI

    %% Flows: User Control
    AdminUI -->|"Change role (user, agent, admin) or block"| P54
    P54 -->|"Update user role and active status"| D1U

    %% Flows: Analytics
    AdminUI -->|"Request dashboard analytics"| P55
    P55 <-->|"Aggregate total views, favorites & top 5 listings"| D2P
    P55 <-->|"Aggregate for_sale vs for_rent inventory distribution"| D2P
    P55 <-->|"Count total users by role (buyers, agents, owners)"| D1U
    P55 <-->|"Count total and new inquiries"| D3I
    P55 <-->|"Count total and pending site visits"| D4V
    P55 -->|"Deliver KPI cards, charts & urgent actions banner"| AdminUI
```

---

## 5. Comprehensive Data Flow Dictionary

| Flow Label | Source | Destination | Data Structure / Key Attributes |
| :--- | :--- | :--- | :--- |
| **User Credentials** | Buyer / Agent | Process 1.0 | `email`, `password`, `name`, `phone` |
| **Auth Token** | Process 1.0 | Client Browser | `JWT Bearer Token`, User object (`_id`, `role`, `name`) |
| **Debounced Search Query** | Client Browser | Process 2.2 / 2.3 | `search`, `city`, `minPrice`, `maxPrice`, `propertyType`, `bedrooms`, `status`, `page`, `limit`, `sort` |
| **Property Result Set** | Process 2.4 | Client Browser | `{ success: true, count, totalPages, totalResults, properties: [...] }` |
| **Inquiry Payload** | Client Browser | Process 3.1 | `{ customer: userId, property: propertyId, message, phone, email }` |
| **Site Tour Request** | Client Browser | Process 3.3 | `{ customer: userId, property: propertyId, visitDate: ISODate, timeSlot, notes }` |
| **Media Upload Stream** | Agent / Owner | Process 4.0 / Cloudinary | `multipart/form-data` binary image streams (JPEG, PNG, WebP) |
| **CDN Asset URL** | Cloudinary | Process 4.0 / D2 Store | `{ public_id, url: "https://res.cloudinary.com/..." }` |
| **Listing Moderation** | Admin Dashboard | Process 5.1 | `{ propertyId, approvalStatus: "approved" \| "rejected" \| "pending" }` |
| **Property Edit Payload** | Admin Dashboard | Process 5.2 | `{ title, price, status, propertyType, bedrooms, bathrooms, areaSqft, location: { street, city, state, zip } }` |
| **Analytics Metrics** | Process 5.5 | Admin Dashboard | `{ properties: { total, approved, pending, rejected, byStatus }, engagement: { totalViews, totalFavorites, totalInquiries, newInquiries, totalVisits, pendingVisits }, topViewedProperties: [...] }` |

---

## 6. Architecture Verification Summary
- **Level 0 (Context)** demonstrates clear boundaries between user archetypes, core server, and third-party SaaS APIs.
- **Level 1 (Subsystems)** outlines separation of concerns across authentication, discovery, leads, media, and administration.
- **Level 2 (Detailed)** maps specific features including **400ms debounced search filtering**, **reverse GPS mapping**, **agent assignment**, **bulk Excel ingest**, and **real-time analytics aggregation**.
