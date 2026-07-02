Spratt — The Den companion app (UI prototype v0.8)
Owner-facing mobile app for the Spratt Bed™. This is a complete, working UI prototype: all screens, flows, and interactions are functional with mock data. Your job is wiring it to real hardware + backend.

Run it
npm install
npm run dev
Open the local URL in a browser at mobile width (or use device toolbar). Everything lives in src/SprattLabsApp.jsx — one file, on purpose, for easy review. Split into modules as you see fit once you start integrating.

Screens
Splash → Onboarding (5 steps: dog profile, fragrance, sleep times, sleep pattern/settling, burst-plan review) → Main app
Den (home): live bed render, next-burst banner, manual burst button with 60s cooldown, cartridge level + ORDER REFILL (primary revenue CTA), pending order / subscription rows, filter, power
Schedule: suggested bursts from the sleep profile, custom schedules with time stepper + day-of-week picker, tap-to-edit
History: monthly stats, weight chart (1W/1M/3M), fragrance/cartridge timeline, burst log
Pup: weight + last-reading time, time on bed, surface temp, editable sleep profile, configurable weight alerts (on/off + 2/5/10 lb threshold)
Refill shop (bottom sheet): fragrance catalog, one-time w/ bulk discounts vs subscribe-&-save, mock payment, confirmation, install-confirmation flow
Integration points (search these in the file)
fireBurst → send burst command to bed (BLE/WiFi). Burst length 3–4s; hardware must enforce the cooldown too.
COOLDOWN_SECONDS → 60s between bursts. Tune with hardware team.
schedules → persist to backend; bed executes locally so schedules survive phone-offline.
occupied, latest, lastReading, surface temp → AirSense™ presence, scale readings, temp sensor telemetry.
cartLevel → real cartridge level from device (currently decremented 0.2%/burst client-side as a mock).
placeOrder / orderTotal → real checkout (Stripe/Shopify). Card-on-file copy is mocked. BULK_OFF + SUB_DISCOUNT constants hold pricing levers.
installCartridge → the moment profile fragrance switches to match the physically loaded cartridge. Recommend cartridge ID chip (NFC/resistor) so this can be auto-detected instead of user-confirmed.
FRAGRANCES → catalog; serve from backend so the lineup rotates without app releases.
activity → burst log; source of truth should be device events synced to backend.
No browser storage is used anywhere (by design for the prototype). Add real persistence (backend + local cache) during integration.
Brand
Icon: public/icon-512.png (official). The in-app Logo component is a vector recreation of it; replace its path with the official SVG when the design team provides one.
App name: "Spratt". Home tab: "Den". Product: Spratt Bed™, SprattOS™, AirSense™. Language: "dry-air burst" — never "mist" (IP positioning).
Type: Manrope. Palette in the T object at the top of the component.