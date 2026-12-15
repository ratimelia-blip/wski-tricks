// All tunable simulation parameters live here.
// Values marked GAME are game-design choices, NOT taken from the IWWF rulebook.
// Rule 5.10: trick towline may be "of any length" — rope length is skier/game choice.
// Rule 9.03/9.10: speed is the skier's choice — presets below are GAME presets.

export const GRAVITY = 9.81;
export const PHYSICS_HZ = 120;
export const DT = 1 / PHYSICS_HZ;

export interface SpeedPreset { id: string; label: string; kmh: number }
// GAME presets (not official values).
export const SPEED_PRESETS: SpeedPreset[] = [
  { id: 'beginner', label: 'Beginner', kmh: 22 },
  { id: 'intermediate', label: 'Intermediate', kmh: 26 },
  { id: 'advanced', label: 'Advanced', kmh: 29 },
  { id: 'professional', label: 'Professional', kmh: 32 },
  { id: 'elite', label: 'Elite', kmh: 34 },
];
export const SPEED_MIN_KMH = 18;
export const SPEED_MAX_KMH = 40;

export const BOAT = {
  length: 6.2, // tournament inboard, ~20 ft (GAME geometry)
  beam: 2.3,
  pylonForward: -0.3, // pylon x relative to boat centre (near midship on tournament boats)
  pylonHeight: 1.05, // above waterline
  transomX: -3.0, // relative to boat centre
};

export const ROPE = {
  defaultLength: 13.0, // GAME default; adjustable 9–18 m
  minLength: 9,
  maxLength: 18,
  stiffness: 8000, // N/m — low-stretch trick line
  damping: 1400, // N·s/m (~0.9 of critical): line + the skier's arms absorbing load changes
  gripLimitN: 2.4, // × body weight: sustained tension above this pulls the handle out of the hands
  gripLimitTime: 0.25, // s
  visualSegments: 28,
};

export const SKIER = {
  mass: 75, // kg incl. ski
  comHeight: 0.98, // m above ski when standing in skiing position
  legLength: 0.92,
  armReach: 0.38, // handle distance in front of hips
  inertiaYaw: 1.6, // kg·m² (body+ski about vertical axis, arms in)
  inertiaRoll: 14,
  inertiaPitch: 15,
};

export const SKI = {
  length: 1.05,
  width: 0.24,
  frontBindingOffset: 0.12, // from ski centre, toward tip
  rearBindingOffset: -0.32,
  // Hydrodynamics (GAME-calibrated so steady tow tension ≈ 0.3–0.4 × body weight)
  dragAlong: 4.0, // N/(m/s)² along the ski
  dragAirBody: 0.36,
  slipQuadFlat: 6, // lateral resistance with flat ski — trick skis slide (no fin)
  slipQuadEdge: 35, // extra lateral resistance at full edge
  slipLinear: 22,
  maxEdgeRad: 0.75, // ~43°
  steerGain: 0.0, // heading follows travel; side force comes from the edge (carveGain)
  planingSpeed: 6.5, // m/s (~23 km/h) above which an edged ski fully supports the lean // ski heading offset from travel per rad of edge
  yawKp: 260,
  yawKd: 34,
  maxYawTorque: 320,
  yawHydroDamp: 9,
  rotTorque: 110, // N·m the skier can twist the ski with on the water (≈180° in ~0.45 s at speed)
  maxHoldTorque: 320, // N·m legs can use to stop/hold a sideways ski
  catchEdge: 0.18, // rad of edge INTO a side-slip of > 2.2 m/s that digs in and throws the skier
  spinImpulse: 16.5, // rad/s of yaw spin per unit wind-up released at the pop (wind-up 0.36≈180°, 0.72≈360°, 1.08≈540°, 1.44≈720° at ~0.45 s air)
  maxSpin: 9, // rad/s the legs can drive a surface rotation at
  trackWindow: 1.13, // rad (65°): tracking reflex only acts this close to forward/backward
  ropeYawArm: 0.05, // m effective lever of the rope on body yaw (handle at the hips)
  airHandleFactor: 0.25, // fraction of rotTorque available in the air by pulling on a taut rope
};

export const BALANCE = {
  // Inverted-pendulum lean model; skier reflexes are a limited-torque PD controller.
  // maxAcc below g/h (~10 rad/s²) means a large mismatch with the force equilibrium cannot be held.
  rollKp: 30, rollKd: 9, maxRollAcc: 3.8,
  pitchKp: 30, pitchKd: 8, maxPitchAcc: 7.5,
  maxRecoverAcc: 11, // rad/s² when moving toward the force equilibrium
  rollAssist: 0.35, // fraction of the force-equilibrium lean the skier tracks automatically
  reactionTime: 0.12, // s lag of the skier's perception of the equilibrium lean
  maxLateralForceBW: 1.2, // ski lateral force cap (× body weight)
  maxRoll: 1.2,
  assistedMargin: 0.22, // Normal difficulty
  proMargin: 0.9, // Pro: no protection against over-leaning
  playerLeanRange: 0.55, // rad of commanded lean at full joystick
  playerPitchRange: 0.35,
  fallRoll: 0.45, // rad deviation from force equilibrium → fall
  fallPitchForward: 0.55,
  fallPitchBack: 0.85,
  fallTime: 0.12, // s the deviation must persist
};

export const POP = {
  loadTime: 0.35, // s to reach full crouch
  maxDv: 1.35, // m/s vertical from full leg extension against a loaded surface
  minLoadForPop: 0.15,
  landingImpactFall: 6.0, // m/s closing speed the legs can absorb (×1.6 with a held crouch); crossing into the far wake face at speed adds to it
  lateWindow: 0.12, // s after the ski leaves the water in which a release still pops (weaker)
  landingSpinKeep: 0.25, // fraction of yaw spin kept when the ski lands
  landingMaxMisalign: 0.6, // rad from fore/aft travel alignment
};

/** Toe-hold (Part 8). GAME-calibrated values; the rulebook gives none. */
export const TOE = {
  strapHeight: 0.45, // m: towing foot (in the strap) height above the ski
  footReach: 0.55, // m: towing foot extended toward the boat
  transitionTime: 1.2, // s to get the free foot into the strap
  balanceFactor: 0.65, // one-leg stance: less balance authority and margin
  rotFactor: 0.8, // only the standing leg twists the ski
  ropeYawArm: 0.18, // m: the extended towing leg is a longer lever for the rope
  popFactor: 0.8, // one-leg pop
  strapLimitN: 2.0, // × body weight the strap/foot can hold
  footTouchImpact: 3.6, // m/s landing impact at which the strap foot comes down onto the ski (9.21i proxy)
};

export const FLIP = {
  impulse: 12, // rad/s somersault rate from a full wind-up at the pop (GAME-calibrated: 360° needs ~0.4 s air)
  minCrouch: 0.4, // crouch needed at the pop to start a somersault
  tuckFactor: 1.3, // holding the load pad in the air = tucked = faster spin/somersault (open = slower)
  landTol: 0.7, // rad: landing further than this from upright (feet under) = fall
};

export const WAKE = {
  // Parametric wake model in the boat frame (shared by physics and the water shader).
  baseHeight: 0.30, // m crest height at reference speed & distance (GAME, configurable "hull" parameter)
  refSpeedKmh: 30,
  speedExponent: 0.8,
  crestStart: 0.55, // m half-width at the transom
  spreadTan: 0.12, // crest half-width growth per metre behind the transom
  sigma0: 0.55, sigmaGrow: 0.025, // crest width
  riseDist: 4.0, // wake builds over this distance behind the transom
  refDist: 12.0, decayExp: 0.5,
  troughDepth: 0.12, // centre trough as fraction of crest height
  maxDist: 120,
};

export const CAMERA = { distance: 6.5, height: 3.0, fov: 60, followLerp: 4.0 };
