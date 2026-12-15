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

## Milestone 2 report — surface tricks
**Code implemented**: right-pad rotation control (quick sideways drag = turn; hold-then-drag = load+turn),
Q/E on keyboard; leg-driven yaw torque with a force–velocity limit; tracking reflex only near F/B (it never
finishes a rotation for the player); stop-and-hold reflex when released sideways (side slides); rope yaw
torque (sideways is unstable); body lean kept in the travel frame so leaning back from the boat survives a
rotation; edge decoupled from lean when the ski is across the travel (angulation) — edging INTO a slide
catches an edge; arm/line damping; handle stays at the hips in every orientation.
`src/tricks/TrickRecognitionEngine.ts`: hesitation-to-hesitation segmentation (9.21a), integrated rotation,
F/B start/end, side slide with measured 90° stop (9.21c), 0.8 s recovery window (9.16a/9.17b), tentative
reverse labelling (9.21h), chart values for 1 ski, scoring log. HUD shows measured rotation and reasons.

**Tested**: 42 automated tests pass (11 new Gate 2 cases: B, F, O/RO, 5B, 5F, 7F, 270° not a 360,
side slide credited / no-stop rejected / wiggle rejected, edge catch, fall in recovery window,
no credit while fallen, single recording). Browser touch play-test: B, F, O credited from real drags.

**Not verified / limits**: on a phone; whether the difficulty matches real skiing (needs an expert —
you); side slides by touch are hard to stop at 90° (fast drags overshoot — the playtest once slid across the
wake and fell); toe-hold, wake tricks, official sequence scoring still to come; reverse label is tentative.

## Milestone 3 + flips report
**Implemented**: wind-up while loading (sideways drag in 180° steps; up = front flip, down = back flip) released
with the pop; free spin until landing, ski slap stops leftover spin; tuck (hold) / open (release) in the air
changes rotation speed — the skier spots the landing; somersault physics + landing check (must land feet under);
weak set cannot start a flip. Recognition: wake turns WB…W9F and BFL/FFL; must be airborne across a crest
(9.21d); rotation already done at the pop = pre-turn → 0 (9.21b); one full somersault with feet above head
(9.21g); twisting flips rejected as "not implemented". In-page demo driver `__wski.demo()` for QA.

**Tested**: 73 automated tests (WB/WO/W5B/W7F at 26 and 32 km/h both directions, chart values, pre-turn,
270° spin, flat-water pop, BFL/FFL at 26–34 km/h, incomplete flip, weak set). In-browser: BFL, FFL, W5B
credited via the demo driver; pad gestures verified with real touch events.

**Limits**: stepovers, ski-line, toe-hold and twisting flips not yet; 6-flip limit and reverse/sequence rules
belong to official scoring (next); difficulty calibration needs an expert's feel; no real-phone test yet.

## Update — everything else from the spec
- **Flip fix**: late-pop window (0.12 s after lift-off), instant load on vertical drag, on-screen reasons.
- **Official scoring** (`TrickScoringSystem`): basic/reverse, repeats (9.21a), max-points sequence (9.19), 180s between
  (9.21h), same-pass reverse, 6 flips, out-of-time / positional, fall cancels (13 rule tests).
- **Competition** (`CompetitionManager`): red/green buoys, 20 s clock from first trick after the buoy (or +15 m),
  fall ends pass, pass 2 opposite direction + own speed, results/breakdown/personal best/placement vs a labelled
  simulated field.
- **Toe-hold**: strap at the foot (low rope), one-leg balance, strap limit, no flips, 9.21i foot-touch proxy; TS…TW7B.
- **Stepovers / ski-line / twisting flips**: STEP and LINE hold buttons, timing rules 9.21e/f, WL*, WL5L*, TWL*, LB/LF,
  SL*, BFLB/BFLF/BFLBB/BFLO/BFL5*, FFLB/FFLF/FFLBB/FFL5F, BFLSL*.
- **Sound** (synthesised, simulation-driven), **Training** (0.5× slow motion, 8 s replay, auto-reset), **Career** (5 levels,
  20 challenges, unlocks: evening lake, vest/ski colours), **stats**, **local leaderboard**, **trick guide**, **tutorial**.

**Not done / honest limits**: online leaderboards (no server); 2-ski tricks; handle passes and hand-to-hand rule for
540 flips not simulated; stepover rope contact is a timed leg action, not a rope-collision; graphics are procedural,
not premium art; no real-phone or APK test yet (needs the GitHub repo for the cloud build).

## Rulebook anomalies found (IWWF 2026, 9.22)
See `RULEBOOK_ANOMALIES` in `src/rules/trickDatabase.ts` (duplicate TWB row, missing #51/#64, unnumbered
W9F/WL7B, BFLLB described but not charted, substitution c lists #48, etc.).
