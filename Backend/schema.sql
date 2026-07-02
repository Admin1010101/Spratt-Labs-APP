-- Spratt backend schema (SQLite for dev; same shape ports to Postgres)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  push_token TEXT,                -- FCM/APNs token for notifications
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  serial TEXT UNIQUE NOT NULL,    -- printed on the bed
  device_token TEXT NOT NULL,     -- bed authenticates with this
  name TEXT DEFAULT 'Spratt Bed',
  cart_level REAL DEFAULT 100,    -- % remaining, reported by bed
  fragrance_id TEXT,              -- what is physically installed
  online INTEGER DEFAULT 0,
  last_seen TEXT
);

CREATE TABLE IF NOT EXISTS dog_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  name TEXT, sex TEXT,
  bedtime TEXT, waketime TEXT,
  pattern TEXT, settle TEXT, naps TEXT,
  alert_on INTEGER DEFAULT 1,
  alert_lbs REAL DEFAULT 2
);

CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  label TEXT NOT NULL,
  time TEXT NOT NULL,             -- "9:00 PM"
  days TEXT NOT NULL,             -- JSON array [0..6]
  enabled INTEGER DEFAULT 1
);

-- Every burst, weight reading, occupancy change the bed reports
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id INTEGER NOT NULL REFERENCES devices(id),
  type TEXT NOT NULL,             -- burst | weight | occupancy | temp | cartridge
  payload TEXT NOT NULL,          -- JSON
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fragrances (
  id TEXT PRIMARY KEY,            -- 'lavender'
  name TEXT NOT NULL,
  note TEXT,
  price_cents INTEGER NOT NULL,
  active INTEGER DEFAULT 1        -- flip to rotate the lineup, no app release
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  fragrance_id TEXT NOT NULL REFERENCES fragrances(id),
  qty INTEGER NOT NULL,
  mode TEXT NOT NULL,             -- once | sub
  total_cents INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',  -- pending | paid | shipped | installed
  stripe_payment_intent TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  fragrance_id TEXT NOT NULL REFERENCES fragrances(id),
  interval_weeks INTEGER DEFAULT 8,
  active INTEGER DEFAULT 1,
  stripe_subscription_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
