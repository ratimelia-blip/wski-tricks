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
  damping: 640, // N·s/m (~0.4 of critical for an 80 kg skier)
  gripLimitN: 2.4, // × body weight: sustained tension above this pulls the handle out of the hands
  gripLimitTime: 0.25, // s
  visualSegments: 28,
};

export const SKIER = {
  mass: 75, // kg incl. ski
  comHeight: 0.98, // m above ski when standing in skiing position
  legLength: 0.92,
  armReach: 0.5, // handle distance in front of hips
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
  slipQuadFlat: 14, // lateral resistance with flat ski — trick skis slide (no fin)
  slipQuadEdge: 90, // extra lateral resistance at full edge
  slipLinear: 40,
  maxEdgeRad: 0.75, // ~43°
  steerGain: 0.0, // heading follows travel; side force comes from the edge (carveGain)
  planingSpeed: 6.5, // m/s (~23 km/h) above which an edged ski fully supports the lean // ski heading offset from travel per rad of edge
  yawKp: 260,
  yawKd: 34,
  maxYawTorque: 160,
  yawHydroDamp: 18,
};

export const BALANCE = {
  // Inverted-pendulum lean model; skier reflexes are a limited-torque PD controller.
  // maxAcc below g/h (~10 rad/s²) means a large mismatch with the force equilibrium cannot be held.
  rollKp: 30, rollKd: 9, maxRollAcc: 3.8,
  pitchKp: 30, pitchKd: 8, maxPitchAcc: 7.5,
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
  landingImpactFall: 5.2, // m/s vertical impact beyond which landing fails (absorbed partly by knees)
  landingMaxMisalign: 0.6, // rad from fore/aft travel alignment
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
