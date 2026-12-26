# SMOOTH production deployment (Cameroon)

This guide deploys the Phase 1 MVP for Cameroon: MongoDB Atlas, the Express API, and the bilingual React web app.

## 1. MongoDB Atlas

1. Create an Atlas cluster close to your users (for example AWS `eu-west-3` Paris or `af-south-1` Cape Town).
2. Create a database user and allow the API host IPs (or `0.0.0.0/0` only if the API uses TLS and a strong password).
3. Copy the SRV URI into `MONGODB_URI`.

## 2. Environment checklist

Copy `server/.env.example` and set at least:

| Variable | Notes |
|---|---|
| `NODE_ENV=production` | Required |
| `JWT_SECRET` | Long random string. The API refuses to boot without it. |
| `CORS_ORIGINS` | Exact web origins, comma-separated. Example: `https://smooth.cm,https://www.smooth.cm` |
| `FRONTEND_URL` | Public web origin used in password-reset emails |
| `PUBLIC_API_URL` | Public API origin, for example `https://YOUR_API_HOST`. Used to build the Orange Money callback URL when `ORANGE_MONEY_NOTIF_URL` is empty. |
| `MONGODB_URI` | Atlas URI |
| `PAYMENT_SANDBOX=false` | Live collections. Sandbox simulation stays off. |
| `PAYMENT_WEBHOOK_SECRET` | Shared HMAC fallback |
| `MTN_MOMO_*` | Collection subscription key, API user, API key, `mtncameroon` |
| `ORANGE_MONEY_*` | Client id/secret or auth header, merchant key, country `cm`. Set `ORANGE_MONEY_NOTIF_URL` to the public webhook URL. |
| `CAMPAY_*` | Username/password or permanent token, webhook secret |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Password-reset mail |
| `SUPPORT_AI_API_KEY`, `SUPPORT_AI_BASE_URL`, `SUPPORT_AI_MODEL` | Optional OpenAI-compatible Support AI. Empty keys keep the built-in EN/FR knowledge base. `OPENAI_API_KEY` or `XAI_API_KEY` are accepted fallbacks. |

Webhook URLs to register with providers:

- `https://YOUR_API_HOST/api/v1/payments/webhook/mtn_momo`
- `https://YOUR_API_HOST/api/v1/payments/webhook/orange_money`
- `https://YOUR_API_HOST/api/v1/payments/webhook/campay`

### Provider webhook authentication

Live callbacks fail closed. An unsigned or unverifiable webhook returns **401** and does not change payment state.

1. **HMAC (all providers).** Send an HMAC-SHA256 hex digest of the **raw** body in `X-Webhook-Signature` (or `X-Payment-Signature` / `X-Hub-Signature-256`). The digest must be even-length hex. Optional `X-Webhook-Timestamp` is checked against a 5-minute window. Use the provider secret (`MTN_MOMO_WEBHOOK_SECRET`, `ORANGE_MONEY_WEBHOOK_SECRET`, `CAMPAY_WEBHOOK_SECRET`) or the shared `PAYMENT_WEBHOOK_SECRET` fallback.
2. **Orange Money `notif_token`.** Orange WebPay returns a `notif_token` at payment initiation. The API stores that token on the payment record and never includes it in public JSON. An Orange callback to `/api/v1/payments/webhook/orange_money` is accepted when **either** the HMAC is valid **or** the body `notif_token` matches the stored value (constant-time compare). A missing or wrong token is rejected with **401**.
3. **Orange callback URL.** Set `ORANGE_MONEY_NOTIF_URL=https://YOUR_API_HOST/api/v1/payments/webhook/orange_money`, or set `PUBLIC_API_URL=https://YOUR_API_HOST` so the API can build that path. Do not rely on `FRONTEND_URL` for provider callbacks.
4. **Idempotency.** Duplicate deliveries of the same event are ignored. Concurrent webhooks use an atomic status/`eventId` update so a payment is credited and notified once.

If a live provider is called without credentials and `PAYMENT_SANDBOX=false`, the API returns **503**.

## 3. API on Render (or Docker)

### Render

1. Connect the repo and use `render.yaml`.
2. Set the secret env vars listed above.
3. Confirm `GET /api/v1/health` returns `{ "success": true }`.

### Docker + nginx

```bash
cd web && npm ci && npm run build
cd ../server && cp .env.example .env   # fill production values
docker compose -f docker-compose.prod.yml up --build -d
```

`nginx.conf` serves the SPA and proxies `/api` and `/uploads` to the API container. Keep KYC files off any public CDN path.

The API image runs as a non-root user and exposes a Docker healthcheck on `/api/v1/health`.

## 4. Web on Vercel

> **Before the first Vercel deploy:** open `web/vercel.json` and replace every `https://YOUR_API_HOST` value with the real public API origin (for example `https://smooth-api.onrender.com`). Leaving the placeholder in place will send `/api` and `/uploads` to a host that does not exist.

1. Set the Vercel project root to `web/`.
2. Build command: `npm run build`. Output: `dist`.
3. Edit `web/vercel.json` and replace `YOUR_API_HOST` with the Render/API hostname so `/api` and `/uploads` proxy to the backend.
4. Add the Vercel origin to `CORS_ORIGINS`.

If you prefer same-origin cookies later, keep the proxy. The current SPA stores the JWT in `localStorage` and calls `/api/v1`.

## 5. Post-deploy smoke tests

```bash
API=https://YOUR_API_HOST
WEB=https://YOUR_WEB_HOST

curl -fsS "$API/api/v1/health"
curl -fsS "$API/api/v1/docs.json" | head
curl -fsS -X POST "$API/api/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"pauline@smooth.cm","password":"Password123!"}'

# Unsigned webhook must fail closed
curl -i -X POST "$API/api/v1/payments/webhook/mtn_momo" \
  -H 'Content-Type: application/json' \
  -d '{"ref":"PAY-TEST","status":"SUCCESSFUL"}'

# Web app
curl -fsSI "$WEB/"
curl -fsSI "$WEB/checkout?amount=15000"
```

Then, in a browser:

1. Switch EN/FR and open a property, service, and concierge page. Confirm WhatsApp click-to-chat links.
2. Log in as a client, open Mobile Money checkout, and confirm Cameroon phone validation (`+237 6XX XXX XXX`).
3. Log in as admin and open Dashboard → KYC review. Preview a private document while authenticated.

Do not enable `PAYMENT_SANDBOX` in production unless you are intentionally running a closed sandbox.

## 6. Mobile release builds

Ship store builds against the public HTTPS API. Debug Android manifests may allow cleartext HTTP for local development; release manifests do not.

```bash
cd mobile
flutter pub get
flutter build appbundle --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
flutter build ipa --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
```

### Android

1. Create an upload keystore with `keytool` and keep it off the repo.
2. Add `mobile/android/key.properties` with `storePassword`, `keyPassword`, `keyAlias`, and `storeFile`.
3. Configure the `release` signing config in `mobile/android/app/build.gradle.kts` to use that keystore. The checked-in Gradle file still signs release with debug keys so `flutter run --release` works locally; replace that before Play upload.
4. Upload the `.aab` from `mobile/build/app/outputs/bundle/release/`. Application id: `cm.smooth.smooth_mobile`.

### iOS

1. Bundle identifier: `cm.smooth.smoothMobile`.
2. In Xcode, set the Apple Developer team, distribution certificate, and App Store provisioning profile on the Runner target.
3. Archive with `flutter build ipa --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1` and upload through Transporter or Xcode.

Release builds store the session JWT in the platform keystore. A keystore failure must surface as an error; the app does not keep the token in unencrypted memory in release mode.

