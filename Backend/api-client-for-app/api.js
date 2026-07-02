/*
  api.js — drop into the React app's src/ to wire it to the backend.
  Replace mock state calls with these. Base URL via VITE_API_URL env
  (defaults to local dev server).
*/
const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";
let token = null;
export const setToken = (t) => { token = t; };

async function req(path, method = "GET", body) {
  const r = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

export const api = {
  // auth
  register: (email, password) => req("/auth/register", "POST", { email, password }),
  login: (email, password) => req("/auth/login", "POST", { email, password }),
  registerPushToken: (t) => req("/me/push-token", "POST", { token: t }),

  // dog profile  (maps to the `profile` state object)
  getProfile: () => req("/me/profile"),
  saveProfile: (p) => req("/me/profile", "PUT", p),

  // devices
  pairBed: (serial) => req("/devices/pair", "POST", { serial }),
  getDevices: () => req("/devices"),
  fireBurst: (deviceId, seconds) => req(`/devices/${deviceId}/burst`, "POST", { seconds }),

  // schedules  (maps to the `schedules` state array)
  getSchedules: () => req("/schedules"),
  addSchedule: (s) => req("/schedules", "POST", s),
  updateSchedule: (id, s) => req(`/schedules/${id}`, "PUT", s),
  deleteSchedule: (id) => req(`/schedules/${id}`, "DELETE"),

  // history  (maps to `activity`, weight chart, cartridge timeline)
  getEvents: () => req("/history/events"),

  // refills  (maps to the shop sheet)
  getCatalog: () => req("/catalog"),
  placeOrder: (fragranceId, qty, mode) => req("/orders", "POST", { fragranceId, qty, mode }),
  confirmInstalled: (orderId) => req(`/orders/${orderId}/installed`, "POST"),
};
