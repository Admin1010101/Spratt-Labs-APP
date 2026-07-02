import { useState, useEffect, useMemo, useRef } from "react";
import {
  Power, Droplets, Dog, Wifi, Battery, Plus, ChevronRight, Wind,
  Thermometer, Scale, Trash2, Moon, Sun, Sparkles, Pencil, Check,
  CalendarClock, PawPrint, History, X, Package, RefreshCw,
} from "lucide-react";

/*
  SPRATT LABS — Spratt companion app  (v4 · Tesla-grade)
  ---------------------------------------------------------
  - Splash screen with Spratt Labs monogram
  - Hero bed render with AirSense™ presence ring, live callouts,
    breathing pup, sensor sweep, and burst plume
  - Single dry-air burst button (3s / 4s) with 60s cooldown ring
  - Onboarding questionnaire → suggested schedule times
  - Pup tab: weight trend, time-on-bed, surface temp, sleep profile

  Claude Code: "Set up a Vite React app, install lucide-react,
  and make SprattLabsApp.jsx the main component."

  No browser storage used. Single file, default export.
*/

const COOLDOWN_SECONDS = 60; // pause between bursts (protects the nozzles)

const T = {
  bg: "#05070A",
  panel: "#0E1318",
  panelSoft: "#141B22",
  line: "#1D2630",
  text: "#EEF4F7",
  dim: "#75828C",
  vapor: "#8FDCEB",
  vaporDeep: "#2E8CA3",
  amber: "#D9A05C",
  ok: "#6FDCA4",
  ink: "#04191F",
};

const F = "'Manrope', -apple-system, 'Segoe UI', sans-serif";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAYNAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/* ---------------- time helpers ---------------- */
function parseTime(str) {
  const [hm, ap] = str.split(" ");
  let [h, m] = hm.split(":").map(Number);
  if (ap === "PM" && h !== 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return h * 60 + m;
}
function fmtTime(mins) {
  mins = ((mins % 1440) + 1440) % 1440;
  let h = Math.floor(mins / 60), m = mins % 60;
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ap}`;
}
function nowLabel() {
  const d = new Date();
  return fmtTime(d.getHours() * 60 + d.getMinutes());
}

/* ---------------- brand mark (official icon: navy squircle, white S + spark) ---------------- */
function Logo({ size = 36 }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-label="Spratt Labs">
      <rect width="512" height="512" rx="118" fill="#0E1320" />
      <path
        d="M330 182 C322 148 268 128 222 142 C188 154 170 182 184 206 C198 230 252 246 290 265 C332 286 350 314 336 344 C318 380 244 388 196 362 C182 354 173 343 168 332"
        fill="none" stroke="#FFFFFF" strokeWidth="26"
      />
      <path d="M207 78 L265 116 L220 141 Z" fill="#FFFFFF" />
    </svg>
  );
}

/* ---------------- shared atoms ---------------- */
function Toggle({ on, onChange, size = 50 }) {
  const h = size * 0.56;
  return (
    <button onClick={onChange} aria-pressed={on} className="press" style={{
      width: size, height: h, borderRadius: h,
      background: on ? T.vaporDeep : "#232C34",
      border: `1px solid ${on ? T.vapor : T.line}`,
      position: "relative", cursor: "pointer", transition: "all .25s ease",
      padding: 0, flexShrink: 0,
    }}>
      <span style={{
        position: "absolute", top: 2, left: on ? size - h + 1 : 2,
        width: h - 6, height: h - 6, borderRadius: "50%",
        background: on ? "#DFF6FB" : "#57626B",
        transition: "left .25s cubic-bezier(.4,0,.2,1)",
        boxShadow: on ? `0 0 12px ${T.vapor}55` : "none",
      }} />
    </button>
  );
}

function Panel({ children, style, onClick }) {
  return (
    <div onClick={onClick} style={{
      background: T.panel, border: `1px solid ${T.line}`,
      borderRadius: 22, padding: 18, ...style,
    }}>{children}</div>
  );
}

function Row({ children, style, last }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "15px 2px", borderBottom: last ? "none" : `1px solid ${T.line}`,
      ...style,
    }}>{children}</div>
  );
}

function Label({ children, style }) {
  return (
    <div style={{
      fontSize: 10.5, fontWeight: 700, letterSpacing: "0.16em",
      textTransform: "uppercase", color: T.dim, marginBottom: 10, ...style,
    }}>{children}</div>
  );
}

const chip = (active) => ({
  padding: "10px 14px", borderRadius: 12, cursor: "pointer",
  fontFamily: F, fontSize: 13, fontWeight: 700,
  background: active ? T.vaporDeep : T.panelSoft,
  color: active ? "#E8FAFF" : T.dim,
  border: `1px solid ${active ? T.vapor : T.line}`,
  transition: "all .2s",
});

/* ---------------- hero bed render ---------------- */
function BedRender({ bursting, occupied, powered, dogName, weight }) {
  return (
    <div style={{ position: "relative", height: 262, overflow: "hidden", marginTop: 2 }}>
      {/* ambient veil during a burst */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        background: `radial-gradient(ellipse 62% 46% at 50% 60%, ${T.vapor}20, transparent 70%)`,
        transition: "opacity .5s", opacity: bursting ? 1 : 0,
      }} />
      {/* burst plumes — from the two back-corner ports, drifting inward */}
      {bursting && Array.from({ length: 14 }).map((_, i) => {
        const leftSide = i % 2 === 0;
        return (
          <span key={i} className={`plume ${leftSide ? "plume-l" : "plume-r"}`} style={{
            left: `${(leftSide ? 22 : 66) + (i * 5) % 9}%`,
            bottom: 128,
            animationDelay: `${(i * 0.14) % 1.2}s`,
            animationDuration: `${1.5 + (i % 4) * 0.35}s`,
            width: 22 + (i % 3) * 13,
            height: 22 + (i % 3) * 13,
          }} />
        );
      })}

      <svg viewBox="0 0 360 250" width="100%" style={{ position: "relative", display: "block" }}>
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={T.vapor} stopOpacity={powered ? 0.22 : 0.05} />
            <stop offset="100%" stopColor={T.vapor} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="cush" cx="42%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#333E49" />
            <stop offset="60%" stopColor="#242D36" />
            <stop offset="100%" stopColor="#1B222A" />
          </radialGradient>
          <linearGradient id="base" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E262E" />
            <stop offset="55%" stopColor="#141A21" />
            <stop offset="100%" stopColor="#0D1319" />
          </linearGradient>
          <linearGradient id="bolster" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#39434E" />
            <stop offset="100%" stopColor="#232B34" />
          </linearGradient>
          <linearGradient id="sweepGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={T.vapor} stopOpacity="0" />
            <stop offset="50%" stopColor={T.vapor} stopOpacity=".5" />
            <stop offset="100%" stopColor={T.vapor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* under-glow */}
        <ellipse cx="180" cy="216" rx="155" ry="30" fill="url(#glow)" />

        {/* AirSense presence ring */}
        <ellipse cx="180" cy="202" rx="146" ry="27" fill="none"
          stroke={T.vapor} strokeOpacity={occupied && powered ? 0.5 : 0.12}
          strokeWidth="1.4" strokeDasharray="3 7" className={occupied && powered ? "ring-pulse" : ""} />

        {/* base platform */}
        <rect x="46" y="188" width="268" height="26" rx="13" fill="url(#base)" stroke="#2A333C" strokeWidth="1" />
        <ellipse cx="180" cy="188" rx="134" ry="17" fill="#1A212A" stroke="#2C353F" strokeWidth="1" />

        {/* cushion */}
        <ellipse cx="180" cy="180" rx="120" ry="25" fill="url(#cush)" />

        {/* bolster wall */}
        <path d="M66 178 a114 46 0 0 1 228 0" fill="none" stroke="url(#bolster)"
          strokeWidth="15" strokeLinecap="round" />
        <path d="M70 175 a110 43 0 0 1 220 0" fill="none" stroke="#48545F"
          strokeWidth="1.3" strokeOpacity=".55" />

        {/* SprattOS diffuser ports — one in each back corner of the bolster */}
        {[102, 258].map((x) => (
          <g key={x}>
            <rect x={x - 6} y="141" width="12" height="6" rx="3"
              fill={bursting ? T.vapor : "#3B454F"} style={{ transition: "fill .3s" }} />
            <rect x={x - 3} y="147" width="6" height="4" rx="2" fill="#2E3740" />
            {bursting && <ellipse cx={x} cy="138" rx="8" ry="4" fill={T.vapor} opacity=".35" />}
          </g>
        ))}

        {/* sleeping pup — one continuous side-profile silhouette, lying down */}
        {occupied && (
          <g className="breathe">
            {/* tail resting by the rump */}
            <path d="M127 179 q-15 4 -19 -4 q-2 -7 6 -9" fill="none" stroke="#39434E" strokeWidth="6.5" strokeLinecap="round" />
            {/* body: nose → crown → back → rump → ground → paw → elbow → throat → chin */}
            <path d="M250 164
              Q250 158 244 156
              Q238 151 230 149
              Q226 146 219 146
              Q209 147 205 154
              Q202 158 196 159
              Q184 156 170 156
              Q150 156 141 162
              Q129 170 128 179
              Q128 186 136 187
              L236 187
              Q246 187 247 182
              Q247 177 240 177
              L215 177
              Q209 176 207 170
              Q210 164 217 162
              Q226 164 234 166
              Q244 168 250 164 Z" fill="#414D58" />
            {/* floppy ear draped down the cheek */}
            <path d="M217 148 q-8 1 -8 10 q0 8 5 10 q5 2 6.5 -5 q1 -6 -3.5 -15 z" fill="#333C45" />
            {/* nose */}
            <circle cx="248" cy="161.5" r="1.9" fill="#262E36" />
            {/* closed eye */}
            <path d="M226 156 q3 1.7 5.5 0.5" fill="none" stroke="#262E36" strokeWidth="1.6" strokeLinecap="round" />
            {/* hind-leg fold */}
            <path d="M140 164 q8 9 4 21" fill="none" stroke="#333C45" strokeWidth="1.4" opacity=".8" />
          </g>
        )}

        {/* AirSense sweep */}
        {occupied && powered && (
          <rect className="sweep" x="-70" y="152" width="70" height="34" rx="17" fill="url(#sweepGrad)" opacity=".5" />
        )}

        {/* status LED */}
        <circle cx="180" cy="205" r="3.4" fill={bursting ? T.vapor : powered ? "#3E8B9C" : "#3A444E"}>
          {bursting && <animate attributeName="opacity" values="1;.3;1" dur="0.7s" repeatCount="indefinite" />}
        </circle>

        {/* callouts */}
        <g fontFamily={F} fontSize="9" fill={T.dim} letterSpacing="0.12em">
          <line x1="58" y1="118" x2="97" y2="140" stroke={T.line} strokeWidth="1" />
          <circle cx="97" cy="140" r="1.8" fill={T.dim} />
          <text x="16" y="110" fontWeight="700">SPRATTOS{"\u2122"}</text>
          <text x="16" y="121" fill="#5D6A74">2 CORNER PORTS</text>

          <line x1="306" y1="106" x2="252" y2="168" stroke={T.line} strokeWidth="1" />
          <circle cx="252" cy="168" r="1.8" fill={T.dim} />
          <text x="278" y="90" fontWeight="700">AIRSENSE{"\u2122"}</text>
          <text x="278" y="101" fill={occupied ? T.ok : "#5D6A74"}>{occupied ? "OCCUPIED" : "CLEAR"}</text>

          <line x1="318" y1="214" x2="296" y2="203" stroke={T.line} strokeWidth="1" />
          <text x="300" y="230" fontWeight="700" fill={T.text}>{weight} LBS</text>
          <text x="300" y="241" fill="#5D6A74">LIVE SCALE</text>
        </g>
      </svg>

      {/* model line under render */}
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 2, textAlign: "center",
        fontSize: 10.5, letterSpacing: "0.22em", color: "#5D6A74", fontWeight: 700,
      }}>
        SPRATT BED{"\u2122"} {occupied ? `· ${dogName.toUpperCase()} IS HOME` : "· READY"}
      </div>
    </div>
  );
}

/* ---------------- weight chart ---------------- */
function WeightChart({ data }) {
  const w = 300, h = 104, pad = 8;
  const min = Math.min(...data.map(d => d.lbs)) - 0.5;
  const max = Math.max(...data.map(d => d.lbs)) + 0.5;
  const pts = data.map((d, i) => [
    pad + (i / (data.length - 1)) * (w - pad * 2),
    h - pad - ((d.lbs - min) / (max - min)) * (h - pad * 2),
  ]);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${path} L${pts[pts.length - 1][0]},${h} L${pts[0][0]},${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h + 18}`} width="100%">
      <defs>
        <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={T.vapor} stopOpacity=".25" />
          <stop offset="100%" stopColor={T.vapor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#wfill)" />
      <path d={path} fill="none" stroke={T.vapor} strokeWidth="2.4" strokeLinecap="round" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 4.4 : 2.4}
            fill={i === pts.length - 1 ? T.vapor : "#39434E"} />
          <text x={p[0]} y={h + 14} textAnchor="middle"
            style={{ fill: T.dim, fontSize: 9, fontFamily: F }}>{data[i].day}</text>
        </g>
      ))}
    </svg>
  );
}

/* ---------------- time stepper ---------------- */
function TimeStepper({ value, onChange }) {
  const shift = (d) => onChange(fmtTime(parseTime(value) + d));
  const stepBtn = {
    width: 46, height: 40, borderRadius: 12, cursor: "pointer",
    background: T.panelSoft, color: T.vapor, border: `1px solid ${T.line}`,
    fontFamily: F, fontWeight: 800, fontSize: 12,
  };
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <button className="press" style={stepBtn} onClick={() => shift(-60)} aria-label="Back one hour">{"\u2212"}1h</button>
      <button className="press" style={stepBtn} onClick={() => shift(-15)} aria-label="Back 15 minutes">{"\u2212"}15</button>
      <div style={{
        minWidth: 108, textAlign: "center", padding: "9px 6px", borderRadius: 12,
        background: T.panel, border: `1px solid ${T.vaporDeep}66`,
        fontWeight: 800, fontSize: 20, letterSpacing: "-0.01em",
      }}>{value}</div>
      <button className="press" style={stepBtn} onClick={() => shift(15)} aria-label="Forward 15 minutes">+15</button>
      <button className="press" style={stepBtn} onClick={() => shift(60)} aria-label="Forward one hour">+1h</button>
    </div>
  );
}

/* ---------------- onboarding data ---------------- */
/* The fragrance lineup rotates — the bed auto-detects whichever cartridge
   is loaded, so the app's "current fragrance" always follows the hardware. */
const FRAGRANCES = [
  { id: "lavender", name: "Lavender Calm", note: "Classic wind-down scent", price: 14 },
  { id: "chamomile", name: "Chamomile Drift", note: "Gentle, for sensitive noses", price: 14 },
  { id: "cedar", name: "Cedar & Sage", note: "Earthy, fresh-air feel", price: 14 },
  { id: "unscented", name: "Unscented", note: "Pure dry-air refresh only", price: 12 },
  { id: "vanilla", name: "Vanilla Ember", note: "Seasonal \u2014 warm, limited run", price: 16 },
  { id: "linen", name: "Fresh Linen", note: "New \u2014 crisp and clean", price: 14 },
];
const SUB_DISCOUNT = 0.15; // subscribe & save
const SUB_WEEKS = 8;
const BULK_OFF = { 1: 0, 2: 3, 3: 6, 4: 10 }; // dollars off multi-cartridge orders
const BEDTIMES = ["8:30 PM", "9:00 PM", "9:30 PM", "10:00 PM", "10:30 PM", "11:00 PM"];
const WAKETIMES = ["5:30 AM", "6:00 AM", "6:30 AM", "7:00 AM", "7:30 AM", "8:00 AM"];
const SETTLE = [
  { id: "fast", label: "Falls asleep fast" },
  { id: "restless", label: "Takes a while to settle" },
  { id: "anxious", label: "Anxious or paces at night" },
];
const NAPS = [
  { id: "big", label: "Big midday napper" },
  { id: "short", label: "A few short naps" },
  { id: "rare", label: "Rarely naps" },
];
const PATTERNS = [
  { id: "regular", label: "Mostly sleeps at night" },
  { id: "mixed", label: "Mixed \u2014 day and night" },
  { id: "flipped", label: "Up at night, sleeps by day" },
];
const ALERT_STEPS = [2, 5, 10];

/* Bursts suggested from the sleep profile — one source of truth for
   the onboarding review step and the Schedule tab. */
function buildSuggestionList(profile, dogName) {
  const bed = parseTime(profile.bedtime);
  const list = [
    { label: "Wind-down", time: fmtTime(bed - 30), why: `30 min before ${dogName}'s bedtime \u2014 settles them onto the bed` },
    { label: "Lights out", time: profile.bedtime, why: "A burst right at bedtime" },
    { label: "Morning refresh", time: profile.waketime, why: "Freshens the bed when they wake" },
  ];
  if (profile.settle === "anxious" || profile.settle === "restless") {
    list.splice(2, 0, { label: "Resettle", time: fmtTime(bed + 90), why: "Helps restless sleepers who stir after lights out" });
  }
  if (profile.naps === "big") {
    list.push({ label: "Nap time", time: "1:00 PM", why: "Right before the usual midday nap" });
  }
  if (profile.pattern === "mixed") {
    list.push({ label: "Daytime wind-down", time: "11:00 AM", why: `${dogName} catches sleep during the day \u2014 settles daytime rest` });
  }
  if (profile.pattern === "flipped") {
    list.push({ label: "Daytime wind-down", time: "10:00 AM", why: `${dogName} sleeps by day \u2014 a burst when the long daytime sleep starts` });
    list.push({ label: "Overnight refresh", time: "12:30 AM", why: "Freshens the bed during nighttime activity" });
  }
  return list;
}
const DEFAULT_ON = new Set(["Wind-down", "Morning refresh", "Daytime wind-down"]);

/* ============================================================ */
export default function SprattLabsApp() {
  const [phase, setPhase] = useState("splash"); // splash | onboarding | app
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (phase !== "splash") return;
    const t = setTimeout(() => setPhase("onboarding"), 1900);
    return () => clearTimeout(t);
  }, [phase]);

  /* ----- dog profile ----- */
  const [profile, setProfile] = useState({
    name: "",
    sex: null, // "male" | "female"
    fragrance: "lavender",
    bedtime: "9:30 PM",
    waketime: "7:00 AM",
    pattern: "regular", // regular | mixed | flipped
    settle: "restless",
    naps: "big",
  });
  const set = (k, v) => setProfile(p => ({ ...p, [k]: v }));
  const dogName = profile.name.trim() || "your pup";
  const [onboarded, setOnboarded] = useState(false);

  /* ----- device state ----- */
  const [tab, setTab] = useState("den");
  const [bedPower, setBedPower] = useState(true);
  const [bursting, setBursting] = useState(false);
  const [burstLen, setBurstLen] = useState(3); // seconds: 3 or 4
  const [cooldown, setCooldown] = useState(0); // seconds remaining
  const [lastBurst, setLastBurst] = useState("7:31 AM");
  const burstTimer = useRef(null);
  const [occupied] = useState(true);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const canFire = bedPower && !bursting && cooldown === 0;
  const fireBurst = () => {
    if (!canFire) return;
    setBursting(true);
    clearTimeout(burstTimer.current);
    burstTimer.current = setTimeout(() => {
      setBursting(false);
      const t = nowLabel();
      setLastBurst(t);
      setCooldown(COOLDOWN_SECONDS);
      setCartLevel(l => Math.max(0, +(l - 0.2).toFixed(1)));
      setCartridges(cs => cs.map((c, i) => i === 0 ? { ...c, bursts: c.bursts + 1 } : c));
      setActivity(a => [
        { id: Date.now(), group: "Today", time: t, label: "Manual burst", source: "Manual", fragrance: FRAGRANCES.find(f => f.id === profile.fragrance)?.name },
        ...a,
      ]);
    }, burstLen * 1000);
  };

  /* ----- schedules ----- */
  const [schedules, setSchedules] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({ label: "", time: "9:30 PM", days: [...ALL_DAYS] });

  const openNewSchedule = () => {
    setEditingId(null);
    setDraft({ label: "", time: "9:30 PM", days: [...ALL_DAYS] });
    setShowAdd(v => !v);
  };
  const openEditSchedule = (s) => {
    setEditingId(s.id);
    setDraft({ label: s.label, time: s.time, days: [...s.days] });
    setShowAdd(true);
  };
  const saveDraft = () => {
    if (!draft.label.trim()) return;
    if (editingId) {
      setSchedules(list => list.map(x => x.id === editingId ? { ...x, ...draft } : x)
        .sort((a, b) => parseTime(a.time) - parseTime(b.time)));
    } else {
      addSchedule({ ...draft });
    }
    setEditingId(null);
    setDraft({ label: "", time: "9:30 PM", days: [...ALL_DAYS] });
    setShowAdd(false);
  };

  /* ----- weight alert settings ----- */
  const [alertOn, setAlertOn] = useState(true);
  const [alertLbs, setAlertLbs] = useState(2);
  const lastReading = "8:30 AM"; // last time the scale saw the pup today

  /* ----- history: burst log, weight ranges, cartridge timeline ----- */
  const [activity, setActivity] = useState([
    { id: 1, group: "Today", time: "7:00 AM", label: "Morning refresh", source: "Scheduled", fragrance: "Lavender Calm" },
    { id: 2, group: "Yesterday", time: "9:00 PM", label: "Wind-down", source: "Scheduled", fragrance: "Lavender Calm" },
    { id: 3, group: "Yesterday", time: "1:00 PM", label: "Nap time", source: "Scheduled", fragrance: "Lavender Calm" },
    { id: 4, group: "Yesterday", time: "7:00 AM", label: "Morning refresh", source: "Scheduled", fragrance: "Lavender Calm" },
    { id: 5, group: "Tuesday, Jun 30", time: "9:02 PM", label: "Manual burst", source: "Manual", fragrance: "Lavender Calm" },
    { id: 6, group: "Tuesday, Jun 30", time: "9:00 PM", label: "Wind-down", source: "Scheduled", fragrance: "Lavender Calm" },
    { id: 7, group: "Tuesday, Jun 30", time: "7:00 AM", label: "Morning refresh", source: "Scheduled", fragrance: "Lavender Calm" },
  ]);
  const [weightRange, setWeightRange] = useState("1W");
  const WEIGHT_RANGES = useMemo(() => ({
    "1W": [
      { day: "Thu", lbs: 41.8 }, { day: "Fri", lbs: 41.6 }, { day: "Sat", lbs: 41.9 },
      { day: "Sun", lbs: 42.1 }, { day: "Mon", lbs: 42.0 }, { day: "Tue", lbs: 42.3 }, { day: "Wed", lbs: 42.2 },
    ],
    "1M": [
      { day: "Wk 1", lbs: 41.2 }, { day: "Wk 2", lbs: 41.5 }, { day: "Wk 3", lbs: 41.8 }, { day: "Wk 4", lbs: 42.2 },
    ],
    "3M": [
      { day: "Apr", lbs: 40.1 }, { day: "May", lbs: 40.9 }, { day: "Jun", lbs: 41.6 }, { day: "Jul", lbs: 42.2 },
    ],
  }), []);
  /* ----- refills: shop, orders, subscription, cartridge ----- */
  const [shopOpen, setShopOpen] = useState(false);
  const [shopStep, setShopStep] = useState("pick"); // pick | done
  const [orderSel, setOrderSel] = useState("lavender");
  const [orderMode, setOrderMode] = useState("once"); // once | sub
  const [orderQty, setOrderQty] = useState(1);
  const [pendingOrder, setPendingOrder] = useState(null); // awaiting delivery/install
  const [subActive, setSubActive] = useState(null);
  const [cartLevel, setCartLevel] = useState(64); // % left in installed cartridge

  const selFrag = FRAGRANCES.find(f => f.id === orderSel);
  const unitPrice = orderMode === "sub" ? +(selFrag.price * (1 - SUB_DISCOUNT)).toFixed(2) : selFrag.price;
  const bulkOff = orderMode === "once" ? (BULK_OFF[orderQty] || 0) : 0;
  const baseTotal = orderMode === "sub" ? unitPrice : selFrag.price * orderQty;
  const orderTotal = (baseTotal - bulkOff).toFixed(2);

  const placeOrder = () => {
    setPendingOrder({
      id: "SP-" + String(Date.now()).slice(-5),
      fragranceId: orderSel,
      name: selFrag.name,
      mode: orderMode,
      qty: orderMode === "sub" ? 1 : orderQty,
      eta: "Jul 8",
    });
    if (orderMode === "sub") setSubActive({ fragranceId: orderSel, name: selFrag.name, weeks: SUB_WEEKS });
    setShopStep("done");
  };

  const openShop = () => {
    setOrderSel(profile.fragrance); // default to what's installed
    setOrderMode(subActive ? "sub" : "once");
    setOrderQty(1);
    setShopStep("pick");
    setShopOpen(true);
  };

  /* Installing the new cartridge is the moment the app's fragrance switches —
     the profile always mirrors what's physically loaded in the bed. */
  const [cartridges, setCartridges] = useState([
    { name: "Lavender Calm", period: "Since Jun 4", bursts: 212, current: true },
    { name: "Lavender Calm", period: "Mar 12 \u2013 Jun 4", bursts: 540 },
    { name: "Chamomile Drift", period: "Jan 8 \u2013 Mar 12", bursts: 498 },
  ]);
  const installCartridge = () => {
    if (!pendingOrder) return;
    set("fragrance", pendingOrder.fragranceId);
    setCartridges(cs => {
      const [cur, ...rest] = cs;
      return [
        { name: pendingOrder.name, period: "Since today", bursts: 0, current: true },
        { ...cur, current: false, period: cur.period.replace("Since ", "") + " \u2013 today" },
        ...rest,
      ];
    });
    setCartLevel(100);
    setPendingOrder(null);
  };

  /* ----- onboarding review step: pick which suggested bursts to schedule ----- */
  const REVIEW_STEP = 4;
  const [picks, setPicks] = useState([]);
  useEffect(() => {
    if (phase === "onboarding" && step === REVIEW_STEP) {
      setPicks(buildSuggestionList(profile, dogName)
        .filter(p => !schedules.some(x => x.label === p.label && x.time === p.time))
        .map(p => ({ ...p, included: !onboarded && DEFAULT_ON.has(p.label) })));
    }
    // Re-built each time you land on the review step so times always match your answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step]);
  const togglePick = (i) => setPicks(ps => ps.map((p, idx) => idx === i ? { ...p, included: !p.included } : p));
  const shiftPick = (i, d) => setPicks(ps => ps.map((p, idx) => idx === i ? { ...p, time: fmtTime(parseTime(p.time) + d) } : p));
  const pickedCount = picks.filter(p => p.included).length;

  /* ----- next scheduled burst (shown on the Den tab) ----- */
  const nextBurst = useMemo(() => {
    const d = new Date();
    const nowMin = d.getHours() * 60 + d.getMinutes();
    const today = d.getDay();
    let best = null;
    for (let off = 0; off <= 7; off++) {
      const day = (today + off) % 7;
      for (const s of schedules) {
        if (!s.enabled || !s.days.includes(day)) continue;
        const t = parseTime(s.time);
        if (off === 0 && t <= nowMin) continue;
        const score = off * 1440 + t;
        if (!best || score < best.score) best = { score, s, off, day };
      }
    }
    return best;
  }, [schedules]);
  const nextBurstWhen = nextBurst
    ? (nextBurst.off === 0 ? "Today" : nextBurst.off === 1 ? "Tomorrow" : DAYNAMES[nextBurst.day])
    : null;

  const addSchedule = (sched) => {
    setSchedules(s => [...s, { id: Date.now() + Math.random(), enabled: true, days: [...ALL_DAYS], ...sched }]
      .sort((a, b) => parseTime(a.time) - parseTime(b.time)));
  };

  const suggestions = useMemo(() => (
    buildSuggestionList(profile, dogName)
      .filter(s => !schedules.some(x => x.time === s.time))
  ), [profile, schedules, dogName]);

  /* ----- pup data ----- */
  const weights = useMemo(() => ([
    { day: "Thu", lbs: 41.8 }, { day: "Fri", lbs: 41.6 }, { day: "Sat", lbs: 41.9 },
    { day: "Sun", lbs: 42.1 }, { day: "Mon", lbs: 42.0 }, { day: "Tue", lbs: 42.3 },
    { day: "Wed", lbs: 42.2 },
  ]), []);
  const latest = weights[weights.length - 1].lbs;
  const delta = (latest - weights[0].lbs).toFixed(1);
  const fragranceName = FRAGRANCES.find(f => f.id === profile.fragrance)?.name;

  const navBtn = (active) => ({
    display: "flex", flexDirection: "column", alignItems: "center", gap: 5,
    background: "none", border: "none", cursor: "pointer",
    color: active ? T.vapor : T.dim, fontFamily: F, fontSize: 10.5, fontWeight: 700,
    letterSpacing: "0.08em", padding: "10px 0", flex: 1,
  });

  /* ============================================================
     SPLASH
  ============================================================ */
  if (phase === "splash") {
    return (
      <Shell center>
        <div style={{ textAlign: "center" }} className="fade-up">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
            <Logo size={72} />
          </div>
          <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: "0.34em", marginLeft: "0.34em" }}>
            SPRATT LABS
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.28em", color: T.dim, marginTop: 12, marginLeft: "0.28em" }}>
            SPRATT BED{"\u2122"} COMPANION
          </div>
          <div style={{ fontSize: 10.5, color: "#4E5A64", marginTop: 46, letterSpacing: "0.14em" }}>
            EST. IN THE SPIRIT OF 1860
          </div>
        </div>
      </Shell>
    );
  }

  /* ============================================================
     ONBOARDING
  ============================================================ */
  const steps = [
    {
      title: "Who sleeps here?",
      sub: "A few details help the Spratt Bed learn your dog.",
      valid: profile.name.trim() && profile.sex,
      body: (
        <>
          <Label>Dog's name</Label>
          <input value={profile.name} onChange={e => set("name", e.target.value)}
            placeholder="e.g. Biscuit" style={inputStyle} />
          <div style={{ height: 18 }} />
          <Label>They are a{"\u2026"}</Label>
          <div style={{ display: "flex", gap: 10 }}>
            {[["male", "Male"], ["female", "Female"]].map(([v, l]) => (
              <button key={v} className="press"
                style={{ ...chip(profile.sex === v), flex: 1, padding: "14px 0", fontSize: 15 }}
                onClick={() => set("sex", v)}>{l}</button>
            ))}
          </div>
        </>
      ),
    },
    {
      title: "Pick a fragrance",
      sub: "Each burst carries a light, dog-safe scent on dry air — never a wet mist. Change it anytime.",
      valid: true,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {FRAGRANCES.map(f => {
            const on = profile.fragrance === f.id;
            return (
              <button key={f.id} className="press" onClick={() => set("fragrance", f.id)} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "14px 16px", borderRadius: 16, cursor: "pointer", textAlign: "left",
                background: on ? `${T.vaporDeep}26` : T.panelSoft,
                border: `1px solid ${on ? T.vapor : T.line}`, color: T.text, fontFamily: F,
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{f.name}</div>
                  <div style={{ fontSize: 12, color: T.dim, marginTop: 2 }}>{f.note}</div>
                </div>
                {on && <Check size={17} color={T.vapor} />}
              </button>
            );
          })}
        </div>
      ),
    },
    {
      title: `When does ${dogName} sleep?`,
      sub: "We'll use this to suggest the best times for a burst.",
      valid: true,
      body: (
        <>
          <Label>Usual bedtime</Label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {BEDTIMES.map(t => (
              <button key={t} className="press" style={chip(profile.bedtime === t)} onClick={() => set("bedtime", t)}>{t}</button>
            ))}
          </div>
          <div style={{ height: 18 }} />
          <Label>Usually wakes around</Label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {WAKETIMES.map(t => (
              <button key={t} className="press" style={chip(profile.waketime === t)} onClick={() => set("waketime", t)}>{t}</button>
            ))}
          </div>
          <div style={{ height: 18 }} />
          <Label>Sleep pattern</Label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {PATTERNS.map(o => (
              <button key={o.id} className="press" style={{ ...chip(profile.pattern === o.id), textAlign: "left" }}
                onClick={() => set("pattern", o.id)}>{o.label}</button>
            ))}
          </div>
          {profile.pattern !== "regular" && (
            <div style={{ fontSize: 12, color: T.dim, marginTop: 10, lineHeight: 1.5 }}>
              Got it {"\u2014"} we'll suggest daytime bursts too, not just bedtime.
            </div>
          )}
        </>
      ),
    },
    {
      title: "How do they settle?",
      sub: "This shapes when and how often we suggest bursts.",
      valid: true,
      body: (
        <>
          <Label>Falling asleep</Label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {SETTLE.map(o => (
              <button key={o.id} className="press" style={{ ...chip(profile.settle === o.id), textAlign: "left" }}
                onClick={() => set("settle", o.id)}>{o.label}</button>
            ))}
          </div>
          <div style={{ height: 18 }} />
          <Label>Daytime naps</Label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {NAPS.map(o => (
              <button key={o.id} className="press" style={{ ...chip(profile.naps === o.id), textAlign: "left" }}
                onClick={() => set("naps", o.id)}>{o.label}</button>
            ))}
          </div>
        </>
      ),
    },
    {
      title: `${dogName}'s burst plan`,
      sub: "Based on your answers, here's when the bed will release a scent burst. Adjust any time, or switch one off. Nothing fires until you approve it here.",
      valid: true,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {picks.length === 0 && (
            <div style={{ fontSize: 13, color: T.dim, lineHeight: 1.5, textAlign: "center", padding: "18px 0" }}>
              Every suggested burst is already on your schedule. Adjust them anytime from the Schedule tab.
            </div>
          )}
          {picks.map((p, i) => {
            const smallBtn = {
              width: 40, height: 34, borderRadius: 10, cursor: "pointer",
              background: T.panelSoft, color: T.vapor, border: `1px solid ${T.line}`,
              fontFamily: F, fontWeight: 800, fontSize: 11,
            };
            return (
              <div key={p.label} style={{
                borderRadius: 16, padding: "13px 14px",
                background: p.included ? `${T.vaporDeep}1E` : T.panelSoft,
                border: `1px solid ${p.included ? T.vapor : T.line}`,
                opacity: p.included ? 1 : 0.6, transition: "all .2s",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                      {p.label} {"\u00B7"} <span style={{ color: T.vapor }}>{p.time}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: T.dim, marginTop: 3, lineHeight: 1.4 }}>{p.why}</div>
                  </div>
                  <Toggle size={42} on={p.included} onChange={() => togglePick(i)} />
                </div>
                {p.included && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 11 }}>
                    <button className="press" style={smallBtn} onClick={() => shiftPick(i, -15)}>{"\u2212"}15</button>
                    <button className="press" style={smallBtn} onClick={() => shiftPick(i, 15)}>+15</button>
                    <span style={{ fontSize: 11, color: T.dim, fontWeight: 600 }}>Nudge the time in 15-min steps</span>
                  </div>
                )}
              </div>
            );
          })}
          {picks.length > 0 && (
            <div style={{ fontSize: 12.5, color: pickedCount ? T.ok : T.dim, fontWeight: 700, textAlign: "center", marginTop: 4 }}>
              {pickedCount
                ? `${pickedCount} burst${pickedCount === 1 ? "" : "s"} will run automatically each day`
                : "No automatic bursts \u2014 you can still tap the button anytime"}
            </div>
          )}
        </div>
      ),
    },
  ];

  if (phase === "onboarding") {
    const s = steps[step];
    const last = step === steps.length - 1;
    return (
      <Shell>
        <div style={{ paddingTop: 30 }} className="fade-up" key={step}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Logo size={26} />
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.22em", color: T.dim }}>
              SPRATT LABS {"\u00B7"} SPRATT BED{"\u2122"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 6, margin: "20px 0 6px" }}>
            {steps.map((_, i) => (
              <button key={i}
                onClick={() => { if (i === 0 || steps[0].valid) setStep(i); }}
                aria-label={`Go to step ${i + 1}`}
                style={{
                  flex: 1, height: 18, padding: 0, background: "none", border: "none",
                  cursor: i === 0 || steps[0].valid ? "pointer" : "default",
                  display: "flex", alignItems: "center",
                }}>
                <div style={{
                  width: "100%", height: i === step ? 4 : 3, borderRadius: 2,
                  background: i <= step ? T.vapor : T.line, transition: "background .3s",
                }} />
              </button>
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: "#4E5A64", marginBottom: 20, fontWeight: 600 }}>
            Tap a bar to jump between questions
          </div>
          <h1 style={{ fontSize: 27, fontWeight: 800, margin: "0 0 8px", letterSpacing: "-0.02em" }}>
            {s.title}
          </h1>
          <p style={{ color: T.dim, fontSize: 14, margin: "0 0 26px", lineHeight: 1.55 }}>{s.sub}</p>
          {s.body}
          <div style={{ display: "flex", gap: 10, marginTop: 32 }}>
            {step > 0 && (
              <button className="press" onClick={() => setStep(v => v - 1)} style={{
                padding: "15px 20px", borderRadius: 14, background: T.panelSoft, color: T.dim,
                border: `1px solid ${T.line}`, cursor: "pointer", fontFamily: F, fontWeight: 700, fontSize: 14,
              }}>Back</button>
            )}
            {onboarded && (
              <button className="press" onClick={() => setPhase("app")} style={{
                padding: "15px 20px", borderRadius: 14, background: T.panelSoft, color: T.dim,
                border: `1px solid ${T.line}`, cursor: "pointer", fontFamily: F, fontWeight: 700, fontSize: 14,
              }}>Cancel</button>
            )}
            <button
              className="press"
              disabled={!s.valid}
              onClick={() => {
                if (!last) { setStep(v => v + 1); return; }
                // Schedule every burst the owner approved on the review step
                picks.filter(p => p.included).forEach(p => {
                  if (!schedules.some(x => x.label === p.label && x.time === p.time)) {
                    addSchedule({ label: p.label, time: p.time });
                  }
                });
                setOnboarded(true);
                setPhase("app");
              }}
              style={{
                flex: 1, padding: "15px 0", borderRadius: 14, border: "none",
                cursor: s.valid ? "pointer" : "default", opacity: s.valid ? 1 : 0.4,
                background: T.vapor, color: T.ink,
                fontFamily: F, fontWeight: 800, fontSize: 15, letterSpacing: "0.01em",
              }}>
              {last
                ? (pickedCount
                  ? `Schedule ${pickedCount} burst${pickedCount === 1 ? "" : "s"}`
                  : onboarded ? "Save changes" : "Finish without schedules")
                : "Continue"}
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  /* ============================================================
     MAIN APP
  ============================================================ */
  const ringR = 76;
  const ringC = 2 * Math.PI * ringR;
  const cooldownFrac = cooldown / COOLDOWN_SECONDS;

  return (
    <Shell padBottom>
      {/* header */}
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 2px 4px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <Logo size={34} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 19, letterSpacing: "0.04em" }}>Spratt</div>
            <div style={{ fontSize: 10, color: T.dim, letterSpacing: "0.2em", fontWeight: 700, marginTop: 1 }}>
              SPRATT BED{"\u2122"} {"\u00B7"} HOME
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 14, color: T.dim, alignItems: "center" }}>
          <Wifi size={16} color={T.ok} />
          <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 700 }}>
            <Battery size={16} /> 94%
          </div>
        </div>
      </header>

      {/* ---------------- DEN (control) ---------------- */}
      {tab === "den" && (
        <div className="fade-up">
          <BedRender bursting={bursting} occupied={occupied} powered={bedPower}
            dogName={profile.name || "Pup"} weight={latest} />

          {/* status strip */}
          <div style={{
            display: "flex", justifyContent: "center", gap: 8, margin: "12px 0 18px",
            fontSize: 12, color: T.dim, fontWeight: 600, flexWrap: "wrap",
          }}>
            <span style={{ color: occupied ? T.ok : T.dim }}>
              {"\u25CF"} {occupied ? `${profile.name || "Pup"} on the bed` : "Bed is empty"}
            </span>
            <span>{"\u00B7"}</span>
            <span>71{"\u00B0"}F surface</span>
            <span>{"\u00B7"}</span>
            <span>{bursting ? "Bursting\u2026" : `Last burst ${lastBurst}`}</span>
          </div>

          {/* next scheduled burst */}
          <Panel onClick={() => setTab("schedule")} style={{
            marginBottom: 14, padding: "13px 16px", cursor: "pointer",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            border: `1px solid ${nextBurst ? `${T.vaporDeep}66` : T.line}`,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <CalendarClock size={18} color={nextBurst ? T.vapor : T.dim} />
              {nextBurst ? (
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                    Next burst {"\u00B7"} <span style={{ color: T.vapor }}>{nextBurstWhen} {nextBurst.s.time}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>
                    {nextBurst.s.label} {"\u00B7"} runs automatically {"\u00B7"} tap to adjust
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14.5 }}>No bursts scheduled</div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>
                    Tap to add one {"\u2014"} or fire manually below anytime
                  </div>
                </div>
              )}
            </div>
            <ChevronRight size={17} color={T.dim} />
          </Panel>

          {/* burst control */}
          <Panel style={{ marginBottom: 14, textAlign: "center", paddingTop: 24 }}>
            <div style={{ position: "relative", width: 168, height: 168, margin: "0 auto 6px" }}>
              {/* cooldown ring */}
              <svg viewBox="0 0 168 168" width="168" height="168"
                style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
                <circle cx="84" cy="84" r={ringR} fill="none" stroke={T.line} strokeWidth="3" />
                <circle cx="84" cy="84" r={ringR} fill="none"
                  stroke={cooldown > 0 ? T.amber : bursting ? T.vapor : T.vaporDeep}
                  strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={cooldown > 0 ? ringC * cooldownFrac : 0}
                  style={{ transition: "stroke-dashoffset 1s linear, stroke .3s" }} />
              </svg>
              <button onClick={fireBurst} disabled={!canFire} className="press" style={{
                position: "absolute", inset: 12, borderRadius: "50%",
                cursor: canFire ? "pointer" : "default",
                display: "grid", placeItems: "center",
                background: bursting
                  ? `radial-gradient(circle, ${T.vaporDeep} 0%, #123039 100%)`
                  : `radial-gradient(circle, #1B232B 0%, #10161C 100%)`,
                border: `1.5px solid ${bursting ? T.vapor : canFire ? T.vaporDeep : T.line}`,
                boxShadow: bursting ? `0 0 40px ${T.vapor}50` : "none",
                transition: "all .3s", opacity: bedPower ? 1 : 0.45,
              }} aria-label="Release a dry-air burst">
                <div style={{ color: bursting ? "#E4F9FD" : cooldown > 0 ? T.dim : T.vapor }}>
                  <Droplets size={32} style={{ display: "block", margin: "0 auto 7px" }} />
                  <div style={{ fontWeight: 800, fontSize: 13.5, letterSpacing: "0.14em" }}>
                    {bursting ? "BURSTING" : cooldown > 0 ? `READY ${cooldown}s` : "BURST"}
                  </div>
                  <div style={{ fontSize: 9, letterSpacing: "0.14em", color: T.dim, marginTop: 3, fontWeight: 700 }}>
                    SPRATTOS{"\u2122"} DRY-AIR
                  </div>
                </div>
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: T.dim, marginBottom: 18 }}>
              {cooldown > 0
                ? "Nozzles resting — next burst available shortly"
                : `One tap releases a single ${burstLen}-second scent burst`}
            </div>
            <Label>Burst length</Label>
            <div style={{ display: "flex", gap: 8, maxWidth: 220, margin: "0 auto" }}>
              {[3, 4].map(s => (
                <button key={s} className="press" style={{ ...chip(burstLen === s), flex: 1 }} onClick={() => setBurstLen(s)}>
                  {s} seconds
                </button>
              ))}
            </div>
          </Panel>

          {/* supplies + power — Tesla-style rows */}
          <Panel style={{ paddingTop: 4, paddingBottom: 4 }}>
            <Row>
              <div onClick={openShop} role="button" aria-label="Order a refill"
                style={{ flex: 1, paddingRight: 14, cursor: "pointer" }}>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>{fragranceName}</div>
                <div style={{ height: 4, borderRadius: 2, background: T.panelSoft, marginTop: 9 }}>
                  <div style={{
                    width: `${cartLevel}%`, height: "100%", borderRadius: 2,
                    background: cartLevel < 20 ? T.amber : T.vapor, transition: "width .4s",
                  }} />
                </div>
                <div style={{ fontSize: 11.5, color: cartLevel < 20 ? T.amber : T.dim, marginTop: 7 }}>
                  Cartridge {Math.round(cartLevel)}% {"\u00B7"} ~{Math.round(cartLevel * 5.3)} bursts left
                  {cartLevel < 20 ? " \u00B7 running low" : ""}
                </div>
              </div>
              <button className="press" onClick={openShop} style={{
                padding: "12px 16px", borderRadius: 13, border: "none", cursor: "pointer", flexShrink: 0,
                background: T.vapor, color: T.ink, fontFamily: F, fontWeight: 800, fontSize: 13,
                boxShadow: `0 0 22px ${T.vapor}30`,
              }}>Order refill</button>
            </Row>
            {pendingOrder && (
              <Row>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1 }}>
                  <Package size={18} color={T.amber} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{pendingOrder.name} on the way</div>
                    <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>
                      Order {pendingOrder.id} {"\u00B7"} arrives ~{pendingOrder.eta}
                      {pendingOrder.fragranceId !== profile.fragrance ? " \u00B7 new scent" : ""}
                    </div>
                  </div>
                </div>
                <button className="press" onClick={installCartridge} style={{
                  padding: "8px 12px", borderRadius: 10, border: `1px solid ${T.vapor}`,
                  background: "transparent", color: T.vapor, cursor: "pointer",
                  fontFamily: F, fontWeight: 800, fontSize: 11.5, flexShrink: 0,
                }}>I installed it</button>
              </Row>
            )}
            {subActive && (
              <Row>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <RefreshCw size={17} color={T.ok} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>Refill subscription</div>
                    <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>
                      {subActive.name} {"\u00B7"} every {subActive.weeks} weeks {"\u00B7"} save 15%
                    </div>
                  </div>
                </div>
                <Toggle size={44} on={true} onChange={() => setSubActive(null)} />
              </Row>
            )}
            <Row>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Wind size={18} color={T.ok} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>Air filter</div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>23 days remaining {"\u00B7"} healthy</div>
                </div>
              </div>
              <ChevronRight size={17} color={T.dim} />
            </Row>
            <Row last>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Power size={18} color={bedPower ? T.ok : T.dim} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>Bed power</div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>Diffusers, sensors, and scale</div>
                </div>
              </div>
              <Toggle on={bedPower} onChange={() => setBedPower(v => !v)} />
            </Row>
          </Panel>
        </div>
      )}

      {/* ---------------- SCHEDULE ---------------- */}
      {tab === "schedule" && (
        <div style={{ paddingTop: 10 }} className="fade-up">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em" }}>Schedule</div>
            <button className="press" onClick={openNewSchedule} style={{
              display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 12,
              background: T.vaporDeep, color: "#E8FAFF", border: "none", cursor: "pointer",
              fontFamily: F, fontWeight: 800, fontSize: 13,
            }}><Plus size={15} /> Custom</button>
          </div>
          <div style={{ fontSize: 12.5, color: T.dim, marginBottom: 16 }}>
            Each schedule releases one {burstLen}-second burst at the set time.
          </div>

          {/* suggested times */}
          {suggestions.length > 0 && (
            <Panel style={{ marginBottom: 16, border: `1px solid ${T.vaporDeep}55` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 4 }}>
                <Sparkles size={14} color={T.vapor} />
                <span style={{ fontWeight: 800, fontSize: 14 }}>Suggested for {dogName}</span>
              </div>
              <div style={{ fontSize: 12, color: T.dim, marginBottom: 12 }}>
                Built from the sleep habits you shared
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {suggestions.map(s => (
                  <div key={s.label + s.time} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    background: T.panelSoft, border: `1px solid ${T.line}`, borderRadius: 14, padding: "11px 13px",
                  }}>
                    <div style={{ paddingRight: 10 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {s.label} {"\u00B7"} <span style={{ color: T.vapor }}>{s.time}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: T.dim, marginTop: 3, lineHeight: 1.4 }}>{s.why}</div>
                    </div>
                    <button className="press" onClick={() => addSchedule({ label: s.label, time: s.time })} style={{
                      padding: "8px 14px", borderRadius: 10, border: `1px solid ${T.vapor}`,
                      background: "transparent", color: T.vapor, cursor: "pointer",
                      fontFamily: F, fontWeight: 800, fontSize: 12, flexShrink: 0,
                    }}>Add</button>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* custom schedule form */}
          {showAdd && (
            <Panel style={{ marginBottom: 14, border: `1px solid ${T.vaporDeep}` }}>
              <Label>{editingId ? "Edit schedule" : "Custom schedule"}</Label>
              <input value={draft.label} onChange={e => setDraft(d => ({ ...d, label: e.target.value }))}
                placeholder="Name it (e.g. After-walk cool-down)" style={inputStyle} />
              <div style={{ height: 14 }} />
              <Label>Time</Label>
              <TimeStepper value={draft.time} onChange={(t) => setDraft(d => ({ ...d, time: t }))} />
              <div style={{ height: 14 }} />
              <Label>Days</Label>
              <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
                {DAYS.map((d, i) => {
                  const on = draft.days.includes(i);
                  return (
                    <button key={i} className="press"
                      onClick={() => setDraft(dr => ({ ...dr, days: on ? dr.days.filter(x => x !== i) : [...dr.days, i] }))}
                      style={{
                        width: 34, height: 34, borderRadius: "50%", cursor: "pointer", fontFamily: F,
                        background: on ? T.vaporDeep : T.panelSoft, color: on ? "#E8FAFF" : T.dim,
                        border: `1px solid ${on ? T.vapor : T.line}`, fontWeight: 800, fontSize: 12,
                      }}>{d}</button>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button className="press" onClick={() => { setShowAdd(false); setEditingId(null); }} style={{
                  padding: "13px 18px", borderRadius: 14, background: T.panelSoft, color: T.dim,
                  border: `1px solid ${T.line}`, cursor: "pointer", fontFamily: F, fontWeight: 700, fontSize: 14,
                }}>Cancel</button>
                <button className="press" onClick={saveDraft} style={{
                  flex: 1, padding: 13, borderRadius: 14, border: "none",
                  cursor: draft.label.trim() ? "pointer" : "default", opacity: draft.label.trim() ? 1 : 0.45,
                  background: T.vapor, color: T.ink, fontFamily: F, fontWeight: 800, fontSize: 14,
                }}>{editingId ? "Save changes" : "Save schedule"}</button>
              </div>
            </Panel>
          )}

          {/* schedule list */}
          {schedules.length === 0 && !showAdd && (
            <Panel style={{ textAlign: "center", padding: 28 }}>
              <CalendarClock size={22} color={T.dim} style={{ margin: "0 auto 10px", display: "block" }} />
              <div style={{ fontSize: 13.5, color: T.dim, lineHeight: 1.5 }}>
                No schedules yet. Add one of the suggestions above to get started.
              </div>
            </Panel>
          )}
          {schedules.map(s => (
            <Panel key={s.id} style={{ marginBottom: 10, opacity: s.enabled ? 1 : 0.55 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div onClick={() => openEditSchedule(s)} style={{ cursor: "pointer", flex: 1 }}
                  role="button" aria-label={`Edit ${s.label}`}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                    <span style={{ fontSize: 21, fontWeight: 800, letterSpacing: "-0.01em" }}>{s.time}</span>
                    <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.12em", color: T.vapor }}>
                      1 BURST
                    </span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3, fontWeight: 600 }}>{s.label}</div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 4, letterSpacing: "0.08em" }}>
                    {s.days.length === 7 ? "Every day" : s.days.map(i => DAYS[i]).join(" \u00B7 ")}
                  </div>
                  <div style={{ fontSize: 11, color: T.vaporDeep, marginTop: 6, fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>
                    <Pencil size={11} /> Tap to edit time or days
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
                  <Toggle size={44} on={s.enabled}
                    onChange={() => setSchedules(list => list.map(x => x.id === s.id ? { ...x, enabled: !x.enabled } : x))} />
                  <button onClick={() => setSchedules(list => list.filter(x => x.id !== s.id))}
                    style={{ background: "none", border: "none", color: T.dim, cursor: "pointer", padding: 2 }}
                    aria-label={`Delete ${s.label}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* ---------------- HISTORY ---------------- */}
      {tab === "history" && (
        <div style={{ paddingTop: 10 }} className="fade-up">
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em", marginBottom: 4 }}>History</div>
          <div style={{ fontSize: 12.5, color: T.dim, marginBottom: 16 }}>
            Everything the bed has done and seen {"\u2014"} yours to look back on.
          </div>

          {/* month summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 14 }}>
            {[["41", "bursts this month"], ["9.2", "avg hrs on bed"], ["+0.4", "lbs this month"]].map(([n, l]) => (
              <Panel key={l} style={{ padding: "13px 12px", textAlign: "center" }}>
                <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.02em" }}>{n}</div>
                <div style={{ fontSize: 10, color: T.dim, fontWeight: 700, letterSpacing: "0.06em", marginTop: 3, textTransform: "uppercase" }}>{l}</div>
              </Panel>
            ))}
          </div>

          {/* weight over time */}
          <Panel style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <Label style={{ marginBottom: 0 }}>Weight over time</Label>
              <div style={{ display: "flex", gap: 6 }}>
                {Object.keys(WEIGHT_RANGES).map(r => (
                  <button key={r} className="press"
                    style={{ ...chip(weightRange === r), padding: "6px 11px", fontSize: 11.5 }}
                    onClick={() => setWeightRange(r)}>{r}</button>
                ))}
              </div>
            </div>
            <WeightChart data={WEIGHT_RANGES[weightRange]} />
            <div style={{ fontSize: 11.5, color: T.dim, marginTop: 6 }}>
              Every reading comes from the built-in scale {"\u2014"} no vet visit needed to spot a trend.
            </div>
          </Panel>

          {/* fragrance / cartridge timeline */}
          <Panel style={{ marginBottom: 14, paddingTop: 6, paddingBottom: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
              <Label style={{ marginBottom: 0 }}>Fragrance history</Label>
              <button className="press" onClick={openShop} style={{
                padding: "8px 14px", borderRadius: 11, border: "none",
                background: T.vapor, color: T.ink, cursor: "pointer",
                fontFamily: F, fontWeight: 800, fontSize: 11.5,
              }}>Order refill</button>
            </div>
            {cartridges.map((c, i) => (
              <Row key={c.name + c.period} last={i === cartridges.length - 1}>
                <div style={{ flex: 1, paddingRight: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {c.name}
                    {c.current && <span style={{ fontSize: 10, fontWeight: 800, color: T.ok, marginLeft: 8, letterSpacing: "0.1em" }}>CURRENT</span>}
                  </div>
                  <div style={{ fontSize: 11.5, color: T.dim, marginTop: 3 }}>
                    {c.period} {"\u00B7"} {c.bursts} bursts
                  </div>
                  {c.current && (
                    <div style={{ height: 4, borderRadius: 2, background: T.panelSoft, marginTop: 8, maxWidth: 180 }}>
                      <div style={{ width: `${cartLevel}%`, height: "100%", borderRadius: 2, background: T.vapor }} />
                    </div>
                  )}
                </div>
                {c.current && <span style={{ fontSize: 12, fontWeight: 800, color: T.vapor }}>{Math.round(cartLevel)}%</span>}
              </Row>
            ))}
          </Panel>

          {/* burst log */}
          <Panel style={{ paddingTop: 6, paddingBottom: 6 }}>
            <Label style={{ marginTop: 12 }}>Burst log</Label>
            {activity.map((a, i) => {
              const newGroup = i === 0 || activity[i - 1].group !== a.group;
              return (
                <div key={a.id}>
                  {newGroup && (
                    <div style={{
                      fontSize: 10.5, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase",
                      color: T.dim, padding: `${i === 0 ? 2 : 16}px 0 4px`,
                    }}>{a.group}</div>
                  )}
                  <div style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "10px 0", borderBottom: `1px solid ${T.line}`,
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                      <Droplets size={15} color={a.source === "Manual" ? T.amber : T.vapor} />
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 700 }}>{a.label}</div>
                        <div style={{ fontSize: 11, color: T.dim, marginTop: 2 }}>
                          {a.source} {"\u00B7"} {a.fragrance}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: T.dim }}>{a.time}</span>
                  </div>
                </div>
              );
            })}
            <div style={{ fontSize: 11.5, color: T.dim, padding: "12px 0 10px", lineHeight: 1.5 }}>
              Manual bursts you fire show up here instantly. Full history syncs from the bed.
            </div>
          </Panel>
        </div>
      )}

      {/* ---------------- PUP ---------------- */}
      {tab === "pup" && (
        <div style={{ paddingTop: 10 }} className="fade-up">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.01em" }}>
              {profile.name || "Your pup"}
              <span style={{ fontSize: 12, color: T.dim, fontWeight: 600, marginLeft: 8 }}>
                {profile.sex === "male" ? "Male" : profile.sex === "female" ? "Female" : ""}
              </span>
            </div>
            <button className="press" onClick={() => { setPhase("onboarding"); setStep(0); }} style={{
              display: "flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 10,
              background: T.panelSoft, color: T.dim, border: `1px solid ${T.line}`, cursor: "pointer",
              fontFamily: F, fontSize: 12, fontWeight: 700,
            }}><Pencil size={12} /> Edit profile</button>
          </div>

          <Panel style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <Label>Current weight</Label>
                <div style={{ fontSize: 42, fontWeight: 800, lineHeight: 1, letterSpacing: "-0.03em" }}>
                  {latest}<span style={{ fontSize: 17, color: T.dim, fontWeight: 600 }}> lbs</span>
                </div>
                <div style={{ fontSize: 12.5, marginTop: 8, fontWeight: 700, color: T.text }}>
                  Last on the bed {lastReading} today
                </div>
                <div style={{ fontSize: 12.5, marginTop: 4, fontWeight: 600, color: Number(delta) > 0 ? T.amber : T.ok }}>
                  {Number(delta) >= 0 ? "+" : ""}{delta} lbs this week
                </div>
              </div>
              <div style={{ width: 46, height: 46, borderRadius: 15, display: "grid", placeItems: "center", background: T.panelSoft, border: `1px solid ${T.line}` }}>
                <Scale size={21} color={T.vapor} />
              </div>
            </div>
            <div style={{ marginTop: 14 }}><WeightChart data={weights} /></div>
            <div style={{ fontSize: 11.5, color: T.dim, marginTop: 6 }}>
              Weighed automatically each time {dogName} settles in.
            </div>
          </Panel>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <Panel>
              <Label>Time on bed</Label>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>
                9.1<span style={{ fontSize: 13, color: T.dim, fontWeight: 600 }}> hrs today</span>
              </div>
              <div style={{ fontSize: 11.5, color: T.dim, marginTop: 8, display: "flex", gap: 5, alignItems: "center" }}>
                <Moon size={12} /> 6.8 overnight {"\u00B7"} <Sun size={12} /> 2.3 naps
              </div>
            </Panel>
            <Panel>
              <Label>Bed surface</Label>
              <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>
                71<span style={{ fontSize: 13, color: T.dim, fontWeight: 600 }}> {"\u00B0"}F</span>
              </div>
              <div style={{ fontSize: 11.5, color: T.ok, marginTop: 8, display: "flex", gap: 5, alignItems: "center" }}>
                <Thermometer size={12} /> In comfort range
              </div>
            </Panel>
          </div>

          {/* sleep profile summary */}
          <Panel style={{ marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <Label>Sleep profile</Label>
              <span style={{ fontSize: 10.5, color: T.vaporDeep, fontWeight: 700 }}>Tap any row to change it</span>
            </div>
            {[
              ["Name & sex", `${profile.name || "\u2014"} \u00B7 ${profile.sex === "male" ? "Male" : profile.sex === "female" ? "Female" : "\u2014"}`, 0],
              ["Fragrance", fragranceName, 1],
              ["Bedtime", profile.bedtime, 2],
              ["Wakes up", profile.waketime, 2],
              ["Sleep pattern", PATTERNS.find(o => o.id === profile.pattern)?.label, 2],
              ["Settling", SETTLE.find(o => o.id === profile.settle)?.label, 3],
              ["Naps", NAPS.find(o => o.id === profile.naps)?.label, 3],
            ].map(([k, v, target], i, arr) => (
              <div key={k} onClick={() => { setPhase("onboarding"); setStep(target); }} role="button"
                aria-label={`Edit ${k}`} style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0",
                  borderBottom: i === arr.length - 1 ? "none" : `1px solid ${T.line}`, fontSize: 13.5,
                  cursor: "pointer",
                }}>
                <span style={{ color: T.dim }}>{k}</span>
                <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                  {v} <Pencil size={11} color={T.dim} />
                </span>
              </div>
            ))}
            <div style={{ fontSize: 11.5, color: T.dim, marginTop: 12, lineHeight: 1.5 }}>
              These answers shape {dogName}'s suggested burst times and help the bed learn what works best.
            </div>
          </Panel>

          <Panel>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Weight alerts</div>
                <div style={{ fontSize: 12, color: T.dim, marginTop: 3 }}>
                  {alertOn
                    ? `Notify me if ${dogName} changes more than ${alertLbs} lbs in a week`
                    : "Alerts are off \u2014 weight is still tracked"}
                </div>
              </div>
              <Toggle on={alertOn} onChange={() => setAlertOn(v => !v)} />
            </div>
            {alertOn && (
              <div style={{ marginTop: 14 }}>
                <Label>Alert me at a change of</Label>
                <div style={{ display: "flex", gap: 8 }}>
                  {ALERT_STEPS.map(n => (
                    <button key={n} className="press" style={{ ...chip(alertLbs === n), flex: 1, textAlign: "center" }}
                      onClick={() => setAlertLbs(n)}>{n} lbs</button>
                  ))}
                </div>
                <div style={{ fontSize: 11.5, color: T.dim, marginTop: 10, lineHeight: 1.5 }}>
                  {alertLbs === 2
                    ? "Sensitive \u2014 good for small breeds or health monitoring."
                    : alertLbs === 5
                      ? "Balanced \u2014 catches real trends, skips daily noise."
                      : "Relaxed \u2014 only flags big swings."}
                </div>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ---------------- REFILL SHOP (bottom sheet) ---------------- */}
      {shopOpen && (
        <div onClick={() => setShopOpen(false)} style={{
          position: "fixed", inset: 0, background: "#000000A8", zIndex: 40,
          display: "flex", justifyContent: "center", alignItems: "flex-end",
        }}>
          <div onClick={e => e.stopPropagation()} className="sheet-up" style={{
            width: "100%", maxWidth: 420, maxHeight: "88vh", overflowY: "auto",
            background: T.panel, borderRadius: "24px 24px 0 0",
            border: `1px solid ${T.line}`, borderBottom: "none",
            padding: "18px 18px calc(22px + env(safe-area-inset-bottom))",
          }}>
            {shopStep === "pick" ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <div style={{ fontSize: 18, fontWeight: 800 }}>Order refills</div>
                  <button onClick={() => setShopOpen(false)} aria-label="Close" style={{
                    background: T.panelSoft, border: `1px solid ${T.line}`, borderRadius: 10,
                    width: 32, height: 32, display: "grid", placeItems: "center", cursor: "pointer", color: T.dim,
                  }}><X size={16} /></button>
                </div>
                <div style={{ fontSize: 12, color: T.dim, marginBottom: 14, lineHeight: 1.5 }}>
                  Current lineup {"\u2014"} it rotates with the seasons. The bed auto-detects
                  whichever cartridge you load, so feel free to switch scents.
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
                  {FRAGRANCES.map(f => {
                    const on = orderSel === f.id;
                    return (
                      <button key={f.id} className="press" onClick={() => setOrderSel(f.id)} style={{
                        display: "flex", justifyContent: "space-between", alignItems: "center",
                        padding: "12px 14px", borderRadius: 14, cursor: "pointer", textAlign: "left",
                        background: on ? `${T.vaporDeep}26` : T.panelSoft,
                        border: `1px solid ${on ? T.vapor : T.line}`, color: T.text, fontFamily: F,
                      }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>
                            {f.name}
                            {f.id === profile.fragrance && (
                              <span style={{ fontSize: 9.5, fontWeight: 800, color: T.ok, marginLeft: 7, letterSpacing: "0.1em" }}>INSTALLED</span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: T.dim, marginTop: 2 }}>{f.note}</div>
                        </div>
                        <span style={{ fontWeight: 800, fontSize: 14, color: on ? T.vapor : T.dim }}>${f.price}</span>
                      </button>
                    );
                  })}
                </div>

                <Label>How often</Label>
                <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                  <button className="press" style={{ ...chip(orderMode === "once"), flex: 1, textAlign: "left", padding: "11px 13px" }}
                    onClick={() => setOrderMode("once")}>
                    One-time<br /><span style={{ fontWeight: 600, fontSize: 11, opacity: .8 }}>${selFrag.price} each</span>
                  </button>
                  <button className="press" style={{ ...chip(orderMode === "sub"), flex: 1, textAlign: "left", padding: "11px 13px" }}
                    onClick={() => setOrderMode("sub")}>
                    Subscribe {"\u00B7"} save 15%<br /><span style={{ fontWeight: 600, fontSize: 11, opacity: .8 }}>${unitPrice} every {SUB_WEEKS} wks {"\u00B7"} cancel anytime</span>
                  </button>
                </div>

                {orderMode === "once" && (
                  <>
                    <Label>Quantity {"\u00B7"} buy more, save more</Label>
                    <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                      {[1, 2, 3, 4].map(q => (
                        <button key={q} className="press" onClick={() => setOrderQty(q)}
                          style={{ ...chip(orderQty === q), flex: 1, textAlign: "center", padding: "10px 4px" }}>
                          <div style={{ fontSize: 15, fontWeight: 800 }}>{q}</div>
                          <div style={{ fontSize: 9.5, fontWeight: 700, marginTop: 2, color: orderQty === q ? "#E8FAFF" : BULK_OFF[q] ? T.ok : T.dim }}>
                            {BULK_OFF[q] ? `save $${BULK_OFF[q]}` : "single"}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 2px", borderTop: `1px solid ${T.line}`, fontSize: 14 }}>
                  <span style={{ color: T.dim, fontWeight: 600 }}>
                    {orderMode === "sub" ? `First delivery, then every ${SUB_WEEKS} weeks` : "Total"}
                  </span>
                  <span>
                    {bulkOff > 0 && (
                      <span style={{ color: T.dim, textDecoration: "line-through", fontWeight: 600, fontSize: 12.5, marginRight: 8 }}>
                        ${baseTotal.toFixed(2)}
                      </span>
                    )}
                    <span style={{ fontWeight: 800 }}>${orderTotal}</span>
                  </span>
                </div>
                {bulkOff > 0 && (
                  <div style={{ fontSize: 11.5, color: T.ok, fontWeight: 700, textAlign: "right", marginBottom: 8 }}>
                    Bulk discount {"\u2014"} you save ${bulkOff}
                  </div>
                )}
                <button className="press" onClick={placeOrder} style={{
                  width: "100%", padding: 15, borderRadius: 14, border: "none", cursor: "pointer",
                  background: T.vapor, color: T.ink, fontFamily: F, fontWeight: 800, fontSize: 15,
                }}>
                  {orderMode === "sub" ? "Start subscription" : "Confirm order"} {"\u00B7"} pay with card on file
                </button>
                <div style={{ fontSize: 10.5, color: "#4E5A64", textAlign: "center", marginTop: 10 }}>
                  Visa {"\u2022\u2022\u2022\u2022"} 4412 {"\u00B7"} free shipping {"\u00B7"} manage payment in Settings
                </div>
              </>
            ) : (
              <div style={{ textAlign: "center", padding: "16px 4px 4px" }}>
                <div style={{
                  width: 54, height: 54, borderRadius: "50%", margin: "0 auto 14px",
                  display: "grid", placeItems: "center",
                  background: `${T.ok}1E`, border: `1.5px solid ${T.ok}`,
                }}><Check size={26} color={T.ok} /></div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {pendingOrder?.mode === "sub" ? "Subscription started" : "Order confirmed"}
                </div>
                <div style={{ fontSize: 13, color: T.dim, marginTop: 8, lineHeight: 1.55 }}>
                  {pendingOrder?.qty} {"\u00D7"} {pendingOrder?.name} {"\u00B7"} order {pendingOrder?.id}<br />
                  Arrives around {pendingOrder?.eta}
                </div>
                {pendingOrder && pendingOrder.fragranceId !== profile.fragrance && (
                  <div style={{
                    marginTop: 14, padding: "12px 14px", borderRadius: 14, textAlign: "left",
                    background: T.panelSoft, border: `1px solid ${T.line}`,
                    fontSize: 12.5, color: T.dim, lineHeight: 1.55,
                  }}>
                    <span style={{ color: T.text, fontWeight: 700 }}>You're switching scents.</span> When
                    it arrives, load the cartridge and tap <span style={{ color: T.vapor, fontWeight: 700 }}>"I installed it"</span> on
                    the home screen {"\u2014"} {dogName}'s profile and burst log will switch to {pendingOrder.name} automatically.
                  </div>
                )}
                <button className="press" onClick={() => setShopOpen(false)} style={{
                  width: "100%", padding: 14, borderRadius: 14, border: "none", cursor: "pointer", marginTop: 16,
                  background: T.vapor, color: T.ink, fontFamily: F, fontWeight: 800, fontSize: 14,
                }}>Done</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* bottom nav */}
      <nav style={{
        position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)",
        width: "100%", maxWidth: 420, display: "flex",
        background: `${T.bg}F0`, backdropFilter: "blur(16px)",
        borderTop: `1px solid ${T.line}`, padding: "2px 8px calc(6px + env(safe-area-inset-bottom))",
      }}>
        <button style={navBtn(tab === "den")} onClick={() => setTab("den")}>
          <Droplets size={21} /> Den
        </button>
        <button style={navBtn(tab === "schedule")} onClick={() => setTab("schedule")}>
          <CalendarClock size={21} /> Schedule
        </button>
        <button style={navBtn(tab === "history")} onClick={() => setTab("history")}>
          <History size={21} /> History
        </button>
        <button style={navBtn(tab === "pup")} onClick={() => setTab("pup")}>
          <PawPrint size={21} /> Pup
        </button>
      </nav>
    </Shell>
  );
}

/* ---------------- shared shell + styles ---------------- */
const inputStyle = {
  width: "100%", padding: "13px 14px", borderRadius: 13,
  background: "#141B22", border: "1px solid #1D2630", color: "#EEF4F7",
  fontFamily: F, fontSize: 15, fontWeight: 600, outline: "none",
};

function Shell({ children, padBottom, center }) {
  return (
    <div style={{
      minHeight: "100vh", background: T.bg, display: "flex", justifyContent: "center",
      alignItems: center ? "center" : "stretch", fontFamily: F, color: T.text,
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&display=swap');
        * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        .press { transition: transform .12s ease; }
        .press:active { transform: scale(.96); }
        .plume {
          position: absolute; border-radius: 50%;
          background: radial-gradient(circle, ${T.vapor}50 0%, ${T.vapor}16 55%, transparent 75%);
          filter: blur(4px);
          animation-iteration-count: infinite; animation-timing-function: ease-out;
        }
        .plume-l { animation-name: rise-l; }
        .plume-r { animation-name: rise-r; }
        @keyframes rise-l {
          0%   { transform: translate(0,0) scale(.55); opacity: 0; }
          15%  { opacity: .85; }
          100% { transform: translate(30px,-95px) scale(1.6); opacity: 0; }
        }
        @keyframes rise-r {
          0%   { transform: translate(0,0) scale(.55); opacity: 0; }
          15%  { opacity: .85; }
          100% { transform: translate(-30px,-95px) scale(1.6); opacity: 0; }
        }
        .sheet-up { animation: sheetup .32s cubic-bezier(.3,.9,.4,1) both; }
        @keyframes sheetup {
          from { transform: translateY(60px); opacity: 0; }
          to   { transform: translateY(0); opacity: 1; }
        }
        .ring-pulse { animation: ringpulse 3.2s ease-in-out infinite; }
        @keyframes ringpulse {
          0%, 100% { stroke-opacity: .5; }
          50%      { stroke-opacity: .16; }
        }
        .breathe { animation: breathe 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center bottom; }
        @keyframes breathe {
          0%, 100% { transform: scaleY(1); }
          50%      { transform: scaleY(1.035); }
        }
        .sweep { animation: sweep 5.5s ease-in-out infinite; }
        @keyframes sweep {
          0%, 55%  { transform: translateX(0); opacity: 0; }
          62%      { opacity: .5; }
          88%      { transform: translateX(430px); opacity: .5; }
          100%     { transform: translateX(430px); opacity: 0; }
        }
        .fade-up { animation: fadeup .45s ease both; }
        @keyframes fadeup {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .plume, .ring-pulse, .breathe, .sweep, .fade-up { animation: none !important; }
          .plume { opacity: .3; }
        }
        input::placeholder { color: ${T.dim}; }
      `}</style>
      <div style={{ width: "100%", maxWidth: 420, padding: `0 18px ${padBottom ? 92 : 40}px`, position: "relative" }}>
        {children}
      </div>
    </div>
  );
}
