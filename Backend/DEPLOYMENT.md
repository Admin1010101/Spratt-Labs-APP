# Spratt — Deployment & Remaining Setup

What ships in this package vs. what needs Harold's accounts.

## Run locally (2 terminals)

```
npm install
npm start                       # API + device WebSocket on :4000
```
Pair a bed (POST /devices/pair with a user JWT), then:
```
DEVICE_TOKEN=<token> npm run sim   # fake Spratt Bed connects & reports telemetry
```

## ✅ Now provided in this package

| Item | Status |
|---|---|
| Backend | Express REST API (`index.js`) — auth, profiles, schedules, devices, catalog, orders, subscriptions, history |
| Database | SQLite via built-in `node:sqlite` (`schema.sql`) — zero native deps; same schema ports to Postgres for production |
| Authentication | Email + password (bcrypt) with JWT bearer tokens; device auth via per-bed tokens |
| Payment gateway | Stripe PaymentIntents wired via REST — set `STRIPE_SECRET_KEY` and it's live; without a key it runs in TEST mode. Webhook handler at `/stripe/webhook` (add signature verification with `STRIPE_WEBHOOK_SECRET` before launch) |
| Hardware communication | WebSocket protocol at `/device` + a full **bed simulator** (`device-sim.js`) so app/backend/firmware teams can work in parallel. Firmware implements the same JSON messages |
| Push notifications | `sendPush()` hook already fires on low cartridge — swap the console line for an FCM v1 `messages:send` call (details below) |

## ❌ Needs Harold's accounts (checklist)

**Payments — Stripe (~30 min)**
1. Create account at stripe.com → get test + live secret keys
2. Set `STRIPE_SECRET_KEY` env var on the server
3. Add webhook endpoint `<api-url>/stripe/webhook` in the Stripe dashboard, subscribe to `payment_intent.succeeded`, set `STRIPE_WEBHOOK_SECRET`
4. In the app, confirm the returned `clientSecret` with Stripe's React SDK (Payment Sheet gives Apple Pay for free)

**Cloud infrastructure (~1 hr)**
1. Host the API on Railway, Render, or Fly.io (all support WebSockets; a $5–10/mo instance is plenty for launch)
2. Swap SQLite for managed Postgres when you outgrow one box (schema is compatible; change the driver)
3. Point `api.spratt.com` (or similar) at it; TLS is automatic on those hosts
4. Set `JWT_SECRET` to a long random string in production

**Push notifications — Firebase (~1 hr)**
1. Create a Firebase project (free) → enables FCM for Android AND iOS (via APNs key uploaded to Firebase)
2. App registers its token to `POST /me/push-token` (endpoint exists)
3. Replace the body of `sendPush()` in `index.js` with an FCM v1 send call using a service-account key
4. Triggers already in place: cartridge < 20%. Add: weight-alert threshold, order shipped

**App Store / Play Store (the long pole — start the account now)**
1. Apple Developer Program: $99/yr — **enrollment can take days; do this first**
2. Google Play Console: $25 one-time
3. The app is React web today. Two paths:
   - **Capacitor wrap** (fastest, ~1–2 days): wraps the existing app in a native shell; gets push, app icons, store listing. Recommended for Kickstarter timeline
   - **React Native rewrite** (2–4 weeks): fully native feel; the current app is the exact spec/design reference. Do this post-launch if needed
4. Store assets needed from Harold: icon (have it), screenshots, privacy policy URL, support email
5. TestFlight beta before public listing — good for Kickstarter backer early access

**Hardware firmware (Spratt Labs contractor)**
The bed connects to `wss://<api>/device?token=<device_token>` and speaks the
JSON protocol in `device-sim.js` — that file IS the firmware spec. Bed must:
run synced schedules locally (works with phone off), enforce the 60s burst
cooldown on-device, and report burst/weight/occupancy/temp/cartridge events.
Recommend a cartridge ID chip (NFC or resistor code) so fragrance swaps
auto-detect instead of requiring the "I installed it" tap.
