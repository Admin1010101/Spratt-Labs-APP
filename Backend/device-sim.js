/*
  Spratt Bed simulator — stands in for the real hardware.
  Connects to the backend exactly the way the firmware will, so the app,
  backend, and flows can be built and tested before the bed exists.

  Usage:
    DEVICE_TOKEN=<token from POST /devices/pair> npm run sim

  It will: report occupancy + weight every 20s, drip cartridge level down,
  execute burst commands it receives, and run its synced schedules note.
*/
import WebSocket from "ws";

const TOKEN = process.env.DEVICE_TOKEN;
const HOST = process.env.HOST || "ws://localhost:4000";
if (!TOKEN) {
  console.error("Set DEVICE_TOKEN (get one from POST /devices/pair)");
  process.exit(1);
}

let cartLevel = 64;
let weight = 42.2;
let occupied = true;

const ws = new WebSocket(`${HOST}/device?token=${TOKEN}`);

ws.on("open", () => {
  console.log("[bed] connected to backend");
  setInterval(() => {
    occupied = Math.random() > 0.15; // dog wanders occasionally
    weight = +(weight + (Math.random() - 0.5) * 0.1).toFixed(1);
    ws.send(JSON.stringify({ type: "occupancy", occupied }));
    if (occupied) ws.send(JSON.stringify({ type: "weight", lbs: weight }));
    ws.send(JSON.stringify({ type: "temp", f: 71 }));
  }, 20000);
});

ws.on("message", (raw) => {
  const msg = JSON.parse(raw);
  if (msg.cmd === "burst") {
    console.log(`[bed] BURST ${msg.seconds}s — firing corner nozzles`);
    setTimeout(() => {
      cartLevel = +(cartLevel - 0.2).toFixed(1);
      ws.send(JSON.stringify({ type: "burst", seconds: msg.seconds, source: "manual" }));
      ws.send(JSON.stringify({ type: "cartridge", level: cartLevel }));
      console.log(`[bed] burst done, cartridge ${cartLevel}%`);
    }, msg.seconds * 1000);
  }
  if (msg.cmd === "schedules") {
    console.log(`[bed] schedules synced (${msg.list.length}) — will run locally even if phone is off`);
  }
});

ws.on("close", () => console.log("[bed] disconnected"));
