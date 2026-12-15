# Waterski Tricks (IWWF) — mobile 3D simulator

Engine: **Three.js + TypeScript** (Vite), wrapped for Android with **Capacitor 8** (SDK 36).
Unity 6 was the preferred engine, but the development workspace has no Unity, so this stack was
chosen to keep everything buildable and testable. The module layout follows the spec, so a later
Unity port can mirror it.

## Run
```
npm ci
npm run dev        # browser
npm test           # 30 headless physics + rules tests
npm run build && npx cap sync android   # then open android/ in Android Studio, or let CI build
```
CI (`.github/workflows/android.yml`) builds a debug APK on every push to `main` (artifact: `wski-tricks-debug-apk`).

## Structure
| Module (spec name) | File |
|---|---|
| BoatController / BoatPhysics | `src/sim/BoatPhysics.ts` |
| RopeController / HandleController | `src/sim/RopeController.ts`, handle pose in `SkierPhysics.handlePos` |
| SkierPhysics / SkierController | `src/sim/SkierPhysics.ts` |
| SkiController | `src/sim/SkiController.ts` |
| WakeGenerator / WaterController | `src/sim/WakeGenerator.ts` (TS + identical GLSL) |
| GameManager (fixed-step world) | `src/sim/Simulation.ts` |
| TrickDatabase | `src/rules/trickDatabase.ts` |
| SkierAnimationController (IK) | `src/render/SkierView.ts` |
| CameraController | `src/render/CameraController.ts` |
| MobileInputController | `src/input/MobileInputController.ts` |
| UIManager / SettingsManager | `src/ui/UIManager.ts`, `src/core/SettingsManager.ts` |
| All tunables | `src/config.ts` (GAME values are marked as not official) |

## Milestone 1 report — core simulation
**Code implemented**: straight constant-speed boat; force-transmitting tension-only rope; trick ski
hydrodynamics (drag, side-slip, edge reaction normal to the ski base, planing threshold);
inverted-pendulum balance with limited reflex torque; wake from boat speed + hull parameter, shared by
physics and shader; surface-following contact with natural wake launch, load-and-pop, ballistic flight,
landing checks; 7 fall types; restart; touch joystick + hold/release pop (multi-touch), keyboard fallback;
5 cameras; IK body; rope chain visual; spray; settings persisted; Android back = pause; landscape lock.

**Tested (automated)**: 30 vitest cases (Gate 1 physics, wake jumps at 24–34 km/h both sides, falls,
restart, determinism, 60 s random-input NaN soak, full 9.22 chart incl. 13 Nov-2026 changes).
Browser play-tests at 780×360 (S24 landscape) with real CDP touch events: lean, cut, two-finger
load/pop → takeoff + landing; forced fall → restart; portrait warning; resize; pause; quality rebuild;
settings reload. 0 console errors. Layouts checked at 640×360, 667×375, 800×340, 932×430, 1024×768.

**Not verified**: real phones (no device here), real GPU frame rate (software renderer gave ~33 fps —
not meaningful), APK build (Android SDK not reachable from the workspace → built by CI), iOS.

**Known limitations**: rotation/trick input and recognition not started (M2/M3); scoring not active (M4);
toe-hold (M5); no audio yet; athlete is procedural, not a scanned/rigged model; rope visual is drawn
2.2 cm thick for readability; course buoys not placed (9.23 geometry is a drawing only).

## Rulebook anomalies found (IWWF 2026, 9.22)
See `RULEBOOK_ANOMALIES` in `src/rules/trickDatabase.ts` (duplicate TWB row, missing #51/#64, unnumbered
W9F/WL7B, BFLLB described but not charted, substitution c lists #48, etc.).
