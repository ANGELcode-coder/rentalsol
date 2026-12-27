# SMOOTH — API Contract (Phase 1 MVP)

Shared contract for **Backend (Express)**, **Frontend (React)**, and **Mobile (Flutter)** to build against the same shapes in parallel.

## Conventions
- Base URL: `/api/v1`
- **Auth:** `Authorization: Bearer <jwt>` for protected routes.
- **Roles:** `client`, `owner`, `agent`, `provider`, `employer`, `admin`.
- **Responses:** uniform envelope → `{ success: true, data, message?, meta? }` or `{ success: false, error: { code, message, fields? } }`.
- **Pagination:** request `?page=1&limit=10` → `meta: { page, limit, total, pages }`.
- **Search:** `?q=` (keyword over title/city/description).
- **Dates:** ISO 8601. **Money:** integers in FCFA (no decimals).
- **Language:** accept `Accept-Language: en|fr` where applicable.

---

## 1. Auth

### POST /auth/register
Body: `{ name, email, phone, password, role }` (role ∈ client|owner|agent|provider|employer)
Res 201: `{ token, user }`

### POST /auth/login
Body: `{ email, password }`
Res 200: `{ token, user }`
Suspended accounts receive 403. Owner/agent/provider/employer accounts start as `pending` and may log in to complete profile/KYC, but marketplace write actions stay blocked until an admin sets `status: active`.

### POST /auth/forgot-password
Body: `{ email }` → 200 `{ message }`

### POST /auth/reset-password
Body: `{ token, newPassword }` → 200

### GET /auth/me *(auth)*
Res 200: `{ user }`

---

## 2. Users

### GET /users/me *(auth)*
Res 200: `{ user }`

### PUT /users/me *(auth)*
Body: `{ name?, phone?, avatar?, language?, notifications? }`
Res 200: `{ user }`

### Admin
- `GET /admin/users?role=&status=` → `{ users[], meta }`
- `PUT /admin/users/:id/status` — body `{ status: active|suspended }`
- `PUT /admin/users/:id/verify` — body `{ verified, badge }`

---

## 3. Listings

### GET /listings (public, paginated)
Query: `q, city, neighbourhood, type, status(rent|sale|short|long), category, minPrice, maxPrice, minBeds, maxBeds, amenities[], featured, verified, sort(rent|newest|price_asc|price_desc), page, limit`
Res: `{ listings[], meta }`

### GET /listings/mine *(owner|agent)*
Own listings in any moderation state. Res: `{ listings[], meta }`

### GET /listings/enquiries/mine *(owner|agent)*
Incoming enquiries on the caller's listings. Res: `{ enquiries[] }`

### GET /listings/enquiries/submitted *(auth)*
Enquiries submitted by the caller. Res: `{ enquiries[] }`

### GET /listings/:id (public)
Res 200: `{ listing, owner }`

### POST /listings *(owner|agent)*
Body: `{ title, description, category, status, type, address, city, neighbourhood, size, bedrooms, bathrooms, amenities[], photos[], videos[], floorPlan, rent|price }`
Res 201: `{ listing }`

### PUT /listings/:id *(owner|agent of that listing)*
Body: partial of above → 200 `{ listing }`

### DELETE /listings/:id *(owner|agent)*
Res 200 `{ message }`

### POST /listings/:id/enquiry *(public)*
Body: `{ channel: whatsapp|phone|form, whatsappNumber?, phone?, message? }`
Res 201: `{ enquiry, contactInfo }`

### Owner stats
`GET /listings/mine/stats` *(owner|agent)* → `{ total, active, rented, views, leads }`

### Admin moderation
- `PUT /admin/listings/:id/status` — `{ status: pending|active|suspended|removed }`
- `PUT /admin/listings/:id/verify` — `{ verified: bool }`

---

## 4. Services & Providers

### GET /services/categories (public)
Res: `{ categories: [{ key, labelEn, labelFr, icon, unit, priceXaf, hourlyXaf, dailyXaf, currency }], conciergeCatalog: [{ type, priceXaf, requiresQuote, quoteStatus, currency }] }` — cleaning, caregiving, chef, driver, errand, travel, administrative, bills. Prices are authoritative XAF catalog rates.

### GET /services/providers (public, paginated)
Query: `type, city, verified, minRating, page, limit`
Res: `{ providers[], meta }` — each provider includes `rateXaf`, `rateUnit`, `rateSource`, and `catalogRateXaf`.

### GET /services/providers/:id (public)
Res: `{ provider }` including the same authoritative rate fields.

### POST /services/providers *(provider)*
Body: `{ type, skills[], experience, availability[], serviceAreas[], languages[], pricing, references[], bio }`
Res 201: `{ provider }`

### PUT /services/providers/me *(provider)*
Body: partial → 200 `{ provider }`

---

## 5. Bookings

### POST /bookings *(client)*
Body: `{ serviceType, providerId?, listingId?, location, city, date, time, duration?, requirements }`
Client-supplied `price` is ignored. The server stores a positive XAF `price` from the provider's verified rate (hourly/daily × validated duration) or the catalog rate. Duration bounds: integer hours `1..24` or days `1..30`.
Res 201: `{ booking, ref, paymentIntent? }` — ref e.g. `SM-XXXXXX`

### GET /bookings/:ref *(owner of booking)*
Res 200: `{ booking }`

### GET /bookings/mine *(client)* — list & track
Query: `status, page, limit`

### GET /bookings/providers/mine *(provider)*
Query: `status, page, limit`

### PUT /bookings/:ref/status
Roles & transitions:
- provider/owner: `under_review`, `assigned`, `confirmed`, `in_progress`, `completed`, `cancelled`
- client: `cancelled`
Body: `{ status }` → 200 `{ booking }`

Status enum: `submitted → under_review → assigned → confirmed → in_progress → completed`, any → `cancelled`.

---

## 6. Concierge

### GET /concierge/catalog (public)
Res: `{ catalog: [{ type, priceXaf, requiresQuote, quoteStatus, currency }] }`

### POST /concierge *(client)*
Body: `{ type: errand|delivery|airport|admin|travel|bill, details, location, date, time }`
Client-supplied `cost` is ignored. Standard types receive the catalog `cost` and `quoteStatus: quoted`. Custom types (`admin`, `travel`) are stored with `cost: 0` and `quoteStatus: pending_quote`. Documents created before `quoteStatus` existed are treated as `quoted` when `cost > 0`, and as `pending_quote` when `cost <= 0`.
Res 201: `{ request, ref }`

### GET /concierge/mine *(client)* — list & track; query `status, page, limit`
### GET /concierge/providers/mine *(provider)*
### GET /concierge/:ref *(owner|assignee|admin)*
### PUT /concierge/:ref/status *(admin|provider)*
Body `{ status, assigneeId? }` (same status enum as bookings)

---

## 7. Jobs

### GET /jobs (public, paginated)
Query: `q, category, location, type, status, page, limit`
Res: `{ jobs[], meta }`

### GET /jobs/:id (public)
Res: `{ job, employer }`

### POST /jobs *(employer)*
Body: `{ title, category, location, description, requirements, type, salary, featured }`
Res 201: `{ job }`

### PUT /jobs/:id, DELETE /jobs/:id *(employer of that job)*

### POST /jobs/:id/apply *(seeker)*
Body: `{ cvUrl, certificates?, coverLetter? }`
Local upload references in `cvUrl` / `certificates` must belong to the applicant and use purpose `cv` or `certificate`.
Res 201: `{ application }`

### GET /jobs/mine *(employer)* — own postings
### GET /jobs/mine/applications *(seeker)* — track
### GET /jobs/:id/applications *(employer)* — review candidates

---

## 8. Payments (MTN + Orange)

### POST /payments/initiate *(auth)*
Body: `{ provider: mtn_momo|orange_money|campay|mtn|orange, amount, phone, bookingRef?, conciergeRef?, description }`
Phone must be a Cameroon mobile number (`+237 6XX XXX XXX`).
When `bookingRef` or `conciergeRef` is set, the charged amount is the linked record's server `price`/`cost`. If that amount is `<= 0` (unquoted concierge), the API fails closed with 400 and never falls back to the client `amount`.
Res 201: `{ paymentRef, provider, status: pending, redirect? }`
Sandbox simulation runs only when `PAYMENT_SANDBOX=true`. Live providers without credentials fail closed with 503.

### POST /payments/confirm *(auth)*
Body: `{ paymentRef, otp }` *(flows per provider gateway; adjust to actual gateway API)*
Res 200: `{ payment, status }`
Sandbox/manual confirmation is allowed only when `PAYMENT_SANDBOX=true` or the caller is an admin. In production this endpoint is locked unless sandbox is explicitly enabled; live confirmation is webhook-driven.

### POST /payments/webhook *(provider → platform)*
### POST /payments/webhook/:provider *(mtn_momo|orange_money|campay)*
Provider-signed callback; no JWT. The raw body must be HMAC-SHA256 signed with the provider webhook secret (or `PAYMENT_WEBHOOK_SECRET`) and sent as even-length hex in `X-Webhook-Signature` (or `X-Payment-Signature` / `X-Hub-Signature-256`). Optional `X-Webhook-Timestamp` is rejected outside a 5-minute window. Orange Money callbacks may alternatively present the `notif_token` issued at initiation; the API compares it to the stored token and never returns that token in public JSON. Unsigned or invalid credentials return 401. Transitions are idempotent and atomic: `pending` → `completed` | `failed` | `expired`. A completed payment is never downgraded or credited twice.
Res 200: `{ received: true }`

### GET /payments/:ref *(auth)*
Res 200: `{ payment, receiptUrl? }`

### GET /payments/mine *(auth)* — query `page, limit`
### Admin
`GET /admin/payments?status=&provider=` → data for revenue/commissions/reports.

Status enum: `pending → processing → completed | failed | expired | refunded` (`success` remains accepted as a paid alias).

---

## 9. Reviews

### POST /reviews *(auth, verified booking or purchase)*
Body: `{ targetType: listing|agent|provider|employer, targetId, rating(1-5), comment }`
Res 201: `{ review }`

### GET /reviews?targetType=&targetId= (public, paginated)
Res: `{ reviews[], meta, averageRating, count }`

### Admin moderation
`PUT /admin/reviews/:id/status` — `{ status: active|hidden }`

---

## 10. Notifications

### GET /notifications *(auth)* — query `page, limit`
Res: `{ notifications[], meta, unreadCount }`
Shape: `{ id, type, title, message, link, read, createdAt }`

### PUT /notifications/:id/read *(auth)*
### PUT /notifications/read-all *(auth)*

---

## 11. Support Tickets

### POST /support/chat
Public, rate-limited Support AI.
Body: `{ message, language?: en|fr, history?: [{ role: user|assistant, content }] }`
Res 200: `{ reply, topic, source, language, contact: { name, phone, whatsapp, email } }`
Empty or overly long messages return **400**. When no `SUPPORT_AI_API_KEY` / `OPENAI_API_KEY` / `XAI_API_KEY` is configured, the built-in EN/FR knowledge base answers. Complex support and project questions hand off to Angel on WhatsApp `+237 681 286 500` or `ngohangelzee@gmail.com`.

### POST /tickets *(auth)*
Body: `{ subject, message, category }`
Res 201: `{ ticket, ref }`

### GET /tickets/mine *(auth)* — query `status, page, limit`
### PUT /tickets/:id/status *(admin)* — `{ status }`; reply via `POST /tickets/:id/reply`

---

## 12. Uploads

### POST /uploads (multipart) *(auth)*
Accept: irrelevant but interact with restricted mime types for images/videos/docs.
Body: `file: File`, optional `purpose` (`listing|avatar|kyc|cv|certificate|document`) and `visibility` (`public|private`)
Res 200: `{ id, url, provider, size, visibility }`
- Public bucket: only when `purpose` is `listing`, `avatar`, or `public`. Served from `/uploads/public/...`.
- **Private by default:** images without an explicit public purpose stay private, so KYC/CV photos cannot leak through `/uploads/public`.
- **Private bucket:** identity/CV documents (KYC, passport, certificates, PDFs) — never served from public URLs. Fetch via `GET /uploads/:id` as the owner, an admin, or the employer who owns a job that received that CV.

---

## 13. Admin Dashboard

- `GET /admin/stats/overview` → platform headline numbers
- `GET /admin/listings` / `PUT /admin/listings/:id/status` / `PUT /admin/listings/:id/verify`
- `GET /admin/providers` / `PUT /admin/providers/:id/verify`
- `GET /admin/concierge` — concierge oversight
- `PATCH /admin/concierge/:id/quote` — `{ cost, quoteNotes? }` sets a positive integer XAF `cost` and `quoteStatus: quoted`. Admin only. Rejects `cancelled`, `rejected`, or `completed` requests, and rejects a new quote while a linked payment is `pending`. Legacy records that predate `quoteStatus` and already have `cost > 0` are treated as `quoted`.
- `GET /admin/kyc?status=pending|approved|rejected|all` — KYC review queue
- `PATCH /admin/kyc/:userId` — `{ status: approved|rejected, note?, activateAccount? }`. Approving KYC sets `verified: true`. When `activateAccount` is omitted, a `pending` account is moved to `active`.
- `GET /admin/tickets` / `PUT /admin/tickets/:ref/status`
- `GET /admin/reports?range=weekly|monthly` → CSV/JSON.

---

## Error Codes (subset)
| Code | Meaning |
|------|---------|
| UNAUTHORIZED | missing/invalid token |
| FORBIDDEN | role not permitted |
| NOT_FOUND | resource missing |
| VALIDATION | bad input (`fields` detail) |
| CONFLICT | e.g. duplicate email, listing with active booking |
| RATE_LIMITED | too many requests |
| PAYMENT_FAILED | transaction declined/expired |

---

## Versioning & Change Control
- Additive changes only within `v1`.
- Any breaking change → bump to `v2` and document migration.
- Update this file first, then announce on Trello so BE/FE/Mobile stay in sync.
