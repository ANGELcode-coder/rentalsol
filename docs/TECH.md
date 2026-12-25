# SMOOTH — Technical Documentation

Technical reference for the SMOOTH platform: architecture, database design, and implementation status. Pairs with `SRS.md` (what we build) and `API.md` (the API contract).

---

## 1. System Architecture

**Monorepo layout:**
```
smooth/
├── server/   # Node.js + Express + MongoDB REST API (MERN backend)
├── web/      # React frontend (mobile-first, bilingual EN/FR)
├── mobile/   # Flutter app (Android + iOS)
├── docs/     # SRS.md, API.md, TRELLO.md, TECH.md (this file)
└── scripts/  # trello-create-board.mjs
```

- **API**: REST, base `/api/v1`, Express + Mongoose.
- **Database**: MongoDB (document store), collection `smooth`.
- **Mobile + Web share the same backend/API contract** (`docs/API.md`).
- **Payments**: MTN Mobile Money + Orange Money (in-app).
- **Contact**: WhatsApp + phone calling.

---

## 2. Database Design (MongoDB)

**12 collections**, wired by ObjectId references. `User` is the hub for all roles.

```
┌─────────────┐     ┌──────────────┐
│   User      │◄────┤  Listing     │  ownerId (owner/agent)
│ (all roles) │     ├──────────────┤
│             │     │ ServiceProvider│  userId
│             │◄────┤              │
└──┬──────┬──┘     └──────┬───────┘
   │      │               │
   │   ┌──▼────────────┐  │
   │   │ Listing (owner)│ │
   │   │ Booking (cust) │ │
   │   │ Concierge(user)│ │
   │   │ JobApp (seeker)│ │
   │   │ Payment(user)  │ │
   │   │ Review(user)   │ │
   │   │ Notification   │ │
   │   │ Ticket(user)   │ │
   └───┴────────────────┘ │
                          ▼
              ┌──────────────────────┐
              │  ServiceBooking       │  customerId → User
              │                       │  providerId → ServiceProvider
              │  ConciergeRequest     │  userId → User, assigneeId → Provider
              │  Payment              │  bookingRef / conciergeRef (string refs)
              │  Job / JobApplication │  employerId / seekerId → User
              │  Review (polymorphic) │  targetId + targetModel
              │  Enquiry              │  listingId → Listing, userId → User
              │  Notification         │  userId → User
              │  SupportTicket        │  userId → User
              └──────────────────────┘
```

### 2.1 Entity reference

| Model (file) | Purpose | Key relationships |
|---|---|---|
| **User** | All roles (client/owner/agent/provider/employer/admin) | referenced by most collections |
| **Listing** | Properties for rent/sale/short/long, 13 categories | `ownerId → User`; enquiry `listingId` |
| **ServiceProvider** | Provider profiles (janitor/caregiver/chef/driver/errand/...) | `userId → User`; bookings `providerId` |
| **ServiceBooking** | Unified service booking with status lifecycle | `customerId → User`, `providerId → ServiceProvider` |
| **ConciergeRequest** | Errands/delivery/airport/admin/travel/bill | `userId → User`, `assigneeId → ServiceProvider` |
| **Job** | Vacancies posted by employers | `employerId → User`; applications `jobId` |
| **JobApplication** | Applications with CV/certs | `jobId → Job`, `seekerId → User` (unique pair) |
| **Payment** | MTN/Orange payments + webhooks/refunds | `userId → User`, links via `bookingRef`/`conciergeRef` (string refs) |
| **Review** | Polymorphic ratings/reviews | `targetId` + `targetModel` (`Listing`/`ServiceProvider`/`User`) |
| **Notification** | In-app (+email/SMS/WhatsApp later) | `userId → User` |
| **Enquiry** | Listing contact/leads (whatsapp/phone/form) | `listingId → Listing`, `userId → User` |
| **SupportTicket** | Complaints/questions/refunds | `userId → User`, threaded messages |

### 2.2 Key design decisions

1. **Money = integers in XAF** — no floating-point currency bugs. `currency` field default `XAF`.
2. **Human-readable refs**: `SM-`, `BOK-`, `CON-`, `PAY-`, `TCK-` prefixes generated in `utils/generateRef.js`.
3. **Unified request status lifecycle** (shared in `config/constants.js`):
   `submitted → under_review → assigned → confirmed → in_progress → completed`, any → `cancelled`.
4. **Security-first fields**: `passwordHash`, `resetPasswordToken`, and `kycDocs` use `select: false`; stripped in `toJSON`, so they never leak in API responses. KYC docs stored privately (never public URLs/CDN).
5. **Indexes on hot query paths**: email unique, listing (city/status/state, price, createdAt, 2dsphere for geo), booking (customer/provider/status/date), payment (user/status/provider), job apps unique `(jobId, seekerId)`, reviews unique `(targetType, targetId, userId)`.
6. **Single source of truth for enums** in `config/constants.js` — shared across models and validation.

### 2.3 Status enums (reference)

| Domain | Values |
|---|---|
| User roles | `client, owner, agent, provider, employer, admin` |
| User status | `active, suspended, pending` |
| Listing status | `rent, sale, short, long` |
| Listing state | `pending, active, suspended, removed` |
| Request/booking status | `submitted, under_review, assigned, confirmed, in_progress, completed, cancelled` |
| Payment status | `pending, processing, success, completed, failed, expired, refunded` |
| Payment provider | `mtn, orange, mtn_momo, orange_money, campay` |
| KYC status | `none, pending, approved, rejected` |
| Booking payment | `unpaid, pending, paid, refunded` |
| Job status | `active, closed` |
| Application status | `pending, reviewed, shortlisted, rejected, accepted` |
| Review status | `active, hidden` |
| Ticket status | `open, in_progress, resolved, closed` |

---

## 3. Implementation Status

| Module | Status | Files |
|---|---|---|
| **Database models** | ✅ COMPLETE (Trello DB-1..DB-11 in DONE) | `server/src/models/*.js`, `config/constants.js`, `utils/generateRef.js`, `src/seed/seed.js` |
| Backend API | ✅ COMPLETE (BE-1..BE-18) | `server/src/routes\|controllers\|middleware\|utils\|spec/` |
| Web frontend | ⬜ Pending (FE-1..FE-19) | `web/src/` |
| Mobile app | ⬜ Pending (MO-1..MO-15) | `mobile/lib/` |
| Integration & QA | ⬜ Pending (QA-1..QA-9) | — |

### Backend endpoints (all mounted in `server/src/app.js`)

| Route group | Notes |
|---|---|
| `/api/v1/auth` | register, login, me, forgot/reset password (rate-limited 15/15min) |
| `/api/v1/users` | profile get/update |
| `/api/v1/admin` | users, listings, reviews, tickets moderation + stats (overview/revenue/listings) |
| `/api/v1/listings` | browse/filters, CRUD (owner/agent), `/stats/mine`, `/enquiry` |
| `/api/v1/services` | `/categories` (bilingual), providers browse + own profile |
| `/api/v1/bookings` | create (BOK ref), status lifecycle, `/mine`, `/providers/mine` |
| `/api/v1/concierge` | create (CON ref), `/mine`, `/providers/mine`, `GET /:ref`, status/assign |
| `/api/v1/jobs` | browse/post, apply, applications + status (employer) |
| `/api/v1/payments` | MTN MoMo / Orange Money / Campay adapters, signed `/webhook/:provider`, receipts |
| `/api/v1/reviews` | create, `/target/:type/:id` w/ aggregated avg, `/mine` |
| `/api/v1/notifications` | list, unread-count, mark read / read-all |
| `/api/v1/tickets` | create (TCK ref), thread replies, admin status |
| `/api/v1/uploads` | multipart upload; public images at `/uploads/public`; KYC/CV/PDF via authorized `GET /uploads/:id` |
| `/api/v1/docs.json` | OpenAPI 3.0 spec for Postman/Swagger import |

### Verified
- ✅ Server boots (Express on :5000). MongoDB connection failure exits the process outside test mode.
- ✅ CI (`.github/workflows/ci.yml`) runs server lint/tests and web lint/build on PRs and pushes to `dev` and `main`.
- ✅ Models import & compile (`model.init()` clean), including private `Upload` records.
- ✅ Web production build passes (`npm run build`).
- ✅ All 18 BE controllers/routes import clean; unauthenticated hits return 401 envelope; injected `$` operators sanitized (NoSQL injection neutralized).
- ✅ Helmet security headers, global + auth + strict rate limits, uniform error envelope.
- ✅ Dependencies: express, mongoose@9, cors, dotenv, bcryptjs, jsonwebtoken, express-rate-limit, helmet, express-mongo-sanitize, multer, cloudinary.

---

## 4. Getting Started (dev)

```bash
# Server
cd server
npm install
cp .env.example .env     # set MONGODB_URI, JWT_SECRET, CORS_ORIGINS, PAYMENT_WEBHOOK_SECRET
npm run seed             # load sample data
npm run lint             # ESLint
npm test                 # node:test suite (in-memory MongoDB)
npm run dev              # start API on :5000

# Web
cd web
npm install
npm run dev              # start on :3000, proxies /api -> :5000

# Mobile (Flutter)
cd mobile
flutter pub get
flutter run
```

**Seed accounts** (password for all: `Password123!`):
- `admin@smooth.cm`
- owners: `jean@smooth.cm`, `claire@smooth.cm`
- agent: `agent@smooth.cm`
- clients: `pauline@smooth.cm`, `marc@smooth.cm`
- providers: `martine@smooth.cm`, `etienne@smooth.cm`, `amadou@smooth.cm`
- employer: `hr@kamga.cm`
- seeker: `sonia@smooth.cm` (role `client`)
- Sample data: 4 listings (Douala/Yaoundé/Buea), 3 providers, 2 bookings, 2 concierge requests, 2 jobs + 1 application, 1 payment, 2 reviews, notifications, enquiries, tickets.
- Seed lives at `server/src/seed/seed.js` and refuses to wipe collections when `NODE_ENV=production` unless `SEED_ALLOW_PRODUCTION=true` or `--allow-production` is passed.

---

## 5. Team Workflow Notes (Trello)

Board: `https://trello.com/b/5WXH30Mr` (lists: Database, Backend, Frontend, Mobile, Integration & QA, ✅ DONE).
- Both devs self-assign cards; ⚠️ never duplicate an in-progress card.
- Backend contract is `docs/API.md` — any change: update API.md + announce on Trello.
- Database layer is done → Backend (BE-1..BE-18) is the current active front-runner (BE-1..BE-9 = API core + main marketplaces; BE-10..BE-18 = jobs/payments/reviews/notifications/security/upload).