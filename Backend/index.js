/*
  Spratt backend — dev server
  ---------------------------
  Express REST API + WebSocket device link + SQLite.

  Run:      npm start                (http://localhost:4000)
  Bed sim:  npm run sim              (fake Spratt Bed connects over WS)

  Env vars:
    JWT_SECRET          - required in production (defaults for dev)
    STRIPE_SECRET_KEY   - if set, orders create real Stripe PaymentIntents;
                          if unset, orders auto-complete in TEST mode
    PORT                - default 4000

  Production notes are in DEPLOYMENT.md.
*/
import express from "express";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { WebSocketServer } from "ws";
import { readFileSync } from "fs";
import http from "http";
import crypto from "crypto";

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || null;

/* ---------- database ---------- */
const db = new DatabaseSync("spratt.db");
db.exec("PRAGMA journal_mode = WAL");
db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));

// Seed the fragrance catalog (rotate the lineup by flipping `active`)
const seedFrag = db.prepare(
  "INSERT OR IGNORE INTO fragrances (id, name, note, price_cents, active) VALUES (?,?,?,?,1)"
);
[
  ["lavender", "Lavender Calm", "Classic wind-down scent", 1400],
  ["chamomile", "Chamomile Drift", "Gentle, for sensitive noses", 1400],
  ["cedar", "Cedar & Sage", "Earthy, fresh-air feel", 1400],
  ["unscented", "Unscented", "Pure dry-air refresh only", 1200],
  ["vanilla", "Vanilla Ember", "Seasonal — warm, limited run", 1600],
  ["linen", "Fresh Linen", "New — crisp and clean", 1400],
].forEach((f) => seedFrag.run(...f));

const BULK_OFF_CENTS = { 1: 0, 2: 300, 3: 600, 4: 1000 };
const SUB_DISCOUNT = 0.15;

/* ---------- app ---------- */
const app = express();
app.use(express.json());

const auth = (req, res, next) => {
  const t = (req.headers.authorization || "").replace("Bearer ", "");
  try {
    req.user = jwt.verify(t, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Sign in required" });
  }
};

/* ---------- auth ---------- */
app.post("/auth/register", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || password.length < 8)
    return res.status(400).json({ error: "Email and 8+ char password required" });
  try {
    const r = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?,?)")
      .run(email.toLowerCase(), bcrypt.hashSync(password, 10));
    db.prepare("INSERT INTO dog_profiles (user_id) VALUES (?)").run(r.lastInsertRowid);
    res.json({ token: jwt.sign({ uid: r.lastInsertRowid }, JWT_SECRET) });
  } catch {
    res.status(409).json({ error: "That email is already registered" });
  }
});

app.post("/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE email=?").get((email || "").toLowerCase());
  if (!u || !bcrypt.compareSync(password || "", u.password_hash))
    return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: jwt.sign({ uid: u.id }, JWT_SECRET) });
});

/* Register a push token (FCM/APNs) for this user */
app.post("/me/push-token", auth, (req, res) => {
  db.prepare("UPDATE users SET push_token=? WHERE id=?").run(req.body.token || null, req.user.uid);
  res.json({ ok: true });
});

/* ---------- device pairing ---------- */
app.post("/devices/pair", auth, (req, res) => {
  const { serial } = req.body || {};
  if (!serial) return res.status(400).json({ error: "Bed serial required" });
  const device_token = crypto.randomBytes(24).toString("hex");
  const r = db
    .prepare("INSERT INTO devices (user_id, serial, device_token) VALUES (?,?,?)")
    .run(req.user.uid, serial, device_token);
  res.json({ deviceId: r.lastInsertRowid, device_token }); // flash token onto the bed
});

app.get("/devices", auth, (req, res) => {
  res.json(
    db
      .prepare("SELECT id, serial, name, cart_level, fragrance_id, online, last_seen FROM devices WHERE user_id=?")
      .all(req.user.uid)
  );
});

/* ---------- dog profile ---------- */
app.get("/me/profile", auth, (req, res) => {
  res.json(db.prepare("SELECT * FROM dog_profiles WHERE user_id=?").get(req.user.uid));
});
app.put("/me/profile", auth, (req, res) => {
  const p = req.body || {};
  db.prepare(
    `UPDATE dog_profiles SET name=?, sex=?, bedtime=?, waketime=?, pattern=?, settle=?, naps=?, alert_on=?, alert_lbs=? WHERE user_id=?`
  ).run(p.name, p.sex, p.bedtime, p.waketime, p.pattern, p.settle, p.naps, p.alert_on ? 1 : 0, p.alert_lbs ?? 2, req.user.uid);
  res.json({ ok: true });
});

/* ---------- schedules (synced to the bed so they run offline) ---------- */
app.get("/schedules", auth, (req, res) => {
  res.json(
    db.prepare("SELECT * FROM schedules WHERE user_id=?").all(req.user.uid)
      .map((s) => ({ ...s, days: JSON.parse(s.days), enabled: !!s.enabled }))
  );
});
app.post("/schedules", auth, (req, res) => {
  const { label, time, days = [0, 1, 2, 3, 4, 5, 6] } = req.body || {};
  if (!label || !time) return res.status(400).json({ error: "label and time required" });
  const r = db
    .prepare("INSERT INTO schedules (user_id, label, time, days) VALUES (?,?,?,?)")
    .run(req.user.uid, label, time, JSON.stringify(days));
  pushSchedulesToDevice(req.user.uid);
  res.json({ id: r.lastInsertRowid });
});
app.put("/schedules/:id", auth, (req, res) => {
  const { label, time, days, enabled } = req.body || {};
  db.prepare(
    "UPDATE schedules SET label=COALESCE(?,label), time=COALESCE(?,time), days=COALESCE(?,days), enabled=COALESCE(?,enabled) WHERE id=? AND user_id=?"
  ).run(label, time, days ? JSON.stringify(days) : null, enabled === undefined ? null : enabled ? 1 : 0, req.params.id, req.user.uid);
  pushSchedulesToDevice(req.user.uid);
  res.json({ ok: true });
});
app.delete("/schedules/:id", auth, (req, res) => {
  db.prepare("DELETE FROM schedules WHERE id=? AND user_id=?").run(req.params.id, req.user.uid);
  pushSchedulesToDevice(req.user.uid);
  res.json({ ok: true });
});

/* ---------- manual burst: app -> server -> bed ---------- */
app.post("/devices/:id/burst", auth, (req, res) => {
  const d = db.prepare("SELECT * FROM devices WHERE id=? AND user_id=?").get(req.params.id, req.user.uid);
  if (!d) return res.status(404).json({ error: "No such bed" });
  const ws = deviceSockets.get(d.id);
  if (!ws) return res.status(409).json({ error: "Bed is offline" });
  ws.send(JSON.stringify({ cmd: "burst", seconds: Math.min(4, Math.max(3, req.body.seconds || 3)) }));
  res.json({ ok: true, sent: true });
});

/* ---------- history ---------- */
app.get("/history/events", auth, (req, res) => {
  res.json(
    db.prepare(
      `SELECT e.* FROM events e JOIN devices d ON d.id=e.device_id
       WHERE d.user_id=? ORDER BY e.id DESC LIMIT 200`
    ).all(req.user.uid).map((e) => ({ ...e, payload: JSON.parse(e.payload) }))
  );
});

/* ---------- catalog (rotating lineup) ---------- */
app.get("/catalog", (req, res) => {
  res.json(db.prepare("SELECT id, name, note, price_cents FROM fragrances WHERE active=1").all());
});

/* ---------- orders & payment ----------
   With STRIPE_SECRET_KEY set: creates a PaymentIntent and returns its
   client_secret for the app to confirm with Stripe's SDK. Webhook below
   marks the order paid. Without a key: TEST mode, order auto-paid. */
app.post("/orders", auth, async (req, res) => {
  const { fragranceId, qty = 1, mode = "once" } = req.body || {};
  const f = db.prepare("SELECT * FROM fragrances WHERE id=? AND active=1").get(fragranceId);
  if (!f) return res.status(400).json({ error: "Unknown fragrance" });
  const total =
    mode === "sub"
      ? Math.round(f.price_cents * (1 - SUB_DISCOUNT))
      : f.price_cents * qty - (BULK_OFF_CENTS[qty] || 0);

  const r = db
    .prepare("INSERT INTO orders (user_id, fragrance_id, qty, mode, total_cents, status) VALUES (?,?,?,?,?,?)")
    .run(req.user.uid, fragranceId, mode === "sub" ? 1 : qty, mode, total, STRIPE_KEY ? "pending" : "paid");

  if (mode === "sub")
    db.prepare("INSERT INTO subscriptions (user_id, fragrance_id) VALUES (?,?)").run(req.user.uid, fragranceId);

  if (!STRIPE_KEY) {
    return res.json({ orderId: r.lastInsertRowid, totalCents: total, testMode: true, status: "paid" });
  }

  // Real Stripe (no SDK needed — plain REST call)
  const body = new URLSearchParams({
    amount: String(total),
    currency: "usd",
    "metadata[order_id]": String(r.lastInsertRowid),
    "automatic_payment_methods[enabled]": "true",
  });
  const resp = await fetch("https://api.stripe.com/v1/payment_intents", {
    method: "POST",
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const pi = await resp.json();
  db.prepare("UPDATE orders SET stripe_payment_intent=? WHERE id=?").run(pi.id, r.lastInsertRowid);
  res.json({ orderId: r.lastInsertRowid, totalCents: total, clientSecret: pi.client_secret });
});

/* Stripe webhook: set the endpoint to POST /stripe/webhook in the dashboard.
   NOTE: add signature verification (STRIPE_WEBHOOK_SECRET) before production. */
app.post("/stripe/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const evt = JSON.parse(req.body);
  if (evt.type === "payment_intent.succeeded") {
    const orderId = evt.data.object.metadata?.order_id;
    if (orderId) db.prepare("UPDATE orders SET status='paid' WHERE id=?").run(orderId);
  }
  res.json({ received: true });
});

/* "I installed it" — the fragrance-sync moment */
app.post("/orders/:id/installed", auth, (req, res) => {
  const o = db.prepare("SELECT * FROM orders WHERE id=? AND user_id=?").get(req.params.id, req.user.uid);
  if (!o) return res.status(404).json({ error: "No such order" });
  db.prepare("UPDATE orders SET status='installed' WHERE id=?").run(o.id);
  db.prepare("UPDATE devices SET fragrance_id=?, cart_level=100 WHERE user_id=?").run(o.fragrance_id, req.user.uid);
  res.json({ ok: true });
});

/* ---------- push notifications (stub) ----------
   Wire to FCM: POST https://fcm.googleapis.com/v1/projects/<id>/messages:send
   with the user's push_token. Called on: cartridge < 20%, weight alert
   threshold crossed, order shipped. */
function sendPush(userId, title, bodyText) {
  const u = db.prepare("SELECT push_token FROM users WHERE id=?").get(userId);
  console.log(`[push -> user ${userId}${u?.push_token ? "" : " (no token)"}] ${title}: ${bodyText}`);
}

/* ---------- device WebSocket link ----------
   The bed connects to ws://host/device?token=<device_token>
   Bed -> server messages: {type:"burst"|"weight"|"occupancy"|"temp"|"cartridge", ...}
   Server -> bed messages:  {cmd:"burst",seconds} | {cmd:"schedules",list} */
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/device" });
const deviceSockets = new Map();

wss.on("connection", (ws, req) => {
  const token = new URL(req.url, "http://x").searchParams.get("token");
  const d = db.prepare("SELECT * FROM devices WHERE device_token=?").get(token);
  if (!d) return ws.close(4001, "bad device token");
  deviceSockets.set(d.id, ws);
  db.prepare("UPDATE devices SET online=1, last_seen=datetime('now') WHERE id=?").run(d.id);
  console.log(`[device] bed ${d.serial} online`);
  pushSchedulesToDevice(d.user_id);

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    db.prepare("INSERT INTO events (device_id, type, payload) VALUES (?,?,?)").run(d.id, msg.type, JSON.stringify(msg));
    if (msg.type === "cartridge") {
      db.prepare("UPDATE devices SET cart_level=? WHERE id=?").run(msg.level, d.id);
      if (msg.level < 20) sendPush(d.user_id, "Cartridge running low", "Order a refill so the bursts don't stop.");
    }
    if (msg.type === "weight") {
      const p = db.prepare("SELECT * FROM dog_profiles WHERE user_id=?").get(d.user_id);
      // Weight-alert check vs 7-day-ago reading would go here (p.alert_on / p.alert_lbs)
    }
  });

  ws.on("close", () => {
    deviceSockets.delete(d.id);
    db.prepare("UPDATE devices SET online=0, last_seen=datetime('now') WHERE id=?").run(d.id);
    console.log(`[device] bed ${d.serial} offline`);
  });
});

function pushSchedulesToDevice(userId) {
  const devices = db.prepare("SELECT id FROM devices WHERE user_id=?").all(userId);
  const list = db.prepare("SELECT label,time,days,enabled FROM schedules WHERE user_id=? AND enabled=1").all(userId)
    .map((s) => ({ ...s, days: JSON.parse(s.days) }));
  for (const d of devices) {
    const ws = deviceSockets.get(d.id);
    if (ws) ws.send(JSON.stringify({ cmd: "schedules", list }));
  }
}

server.listen(PORT, () =>
  console.log(`Spratt backend on http://localhost:${PORT}  (payments: ${STRIPE_KEY ? "STRIPE LIVE/TEST KEY" : "TEST MODE"})`)
);
