// Sheet dimensions, physics parameters, team identities, calibrated weights,
// and Last-Rock challenge scenario constants for NORTHWOOD ICE CLUB: Granite & Broom.

export const SHEET = {
  WIDTH: 4.9,
  HALF_W: 2.45,
  TEE_Z: 0.0,
  BACK_Z: -1.83,
  BACKBOARD_Z: -3.55,
  HOG_Z: 6.4,
  CREST_Z: 10.6,
  RELEASE_Z: 14.5,
  HACK_Z: 16.4,
  R_12FT: 1.83,
  R_8FT: 1.22,
  R_4FT: 0.61,
  R_BUTTON: 0.19,
};

export const STONE = {
  RADIUS: 0.165,
  HEIGHT: 0.125,
  MASS: 19.96,
  RESTITUTION: 0.89,
  COLLISION_FRICTION: 0.12,
};

export const PHYSICS = {
  FIXED_DT: 1 / 120,
  STOP_SPEED: 0.028,
  BASE_DRAG: 0.675,
  CURL_ACCEL: 0.148,
  SWEEP_DRAG_MULT: 0.66,
  SWEEP_CURL_MULT: 0.54,
  SWEEP_MAX_HEAT: 1.0,
  SWEEP_DRAIN_PER_SEC: 0.23,
  SWEEP_RECOVER_PER_SEC: 0.32,
  MAX_SUBSTEPS: 12,
};

export const WEIGHT_PRESETS = [
  { id: 'guard', label: 'GUARD', speed: 3.87, targetZ: 3.65, hint: 'Front-zone blocker' },
  { id: 'draw', label: 'DRAW', speed: 4.36, targetZ: 0.55, hint: 'Top 4-ft / 8-ft' },
  { id: 'tee', label: 'TEE', speed: 4.45, targetZ: 0.0, hint: 'Center button weight' },
  { id: 'back', label: 'BACK', speed: 4.61, targetZ: -1.15, hint: 'Behind the tee' },
  { id: 'takeout', label: 'TAKE-OUT', speed: 6.85, targetZ: -8.0, hint: 'Fast hit & clear' },
];

export const WEIGHT_BOUNDS = {
  MIN_SPEED: 3.45,
  MAX_SPEED: 7.45,
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'NORTHWOOD RED',
    short: 'RED',
    primary: '#c9332b',
    accent: '#f06459',
    dark: '#751813',
    hex: 0xc9332b,
    rimHex: 0xf47a70,
  },
  gold: {
    id: 'gold',
    name: 'HIGHLAND GOLD',
    short: 'GOLD',
    primary: '#dfa224',
    accent: '#ffd366',
    dark: '#855809',
    hex: 0xdfa224,
    rimHex: 0xffe08a,
  },
};

export const MATCH_DEFAULTS = {
  ENDS: 4,
  STONES_PER_TEAM: 6,
  FGZ_STONES: 4,
};

export const CHALLENGE_SCENARIO = {
  end: 4,
  totalEnds: 4,
  hammer: 'red',
  stonesThrownInEnd: 11,
  priorScores: {
    red: [2, 0, 0, null],
    gold: [0, 1, 1, null],
  },
  down1Scores: {
    red: [2, 0, 0, null],
    gold: [0, 1, 2, null],
  },
  stones: [
    { id: 'p1', team: 'gold', x: 0.14, z: 3.10 },
    { id: 'p2', team: 'gold', x: 0.34, z: 0.18 },
    { id: 'p3', team: 'red', x: -0.78, z: -0.24 },
    { id: 'p4', team: 'red', x: 0.88, z: 0.96 },
    { id: 'p5', team: 'gold', x: -1.24, z: 0.45 },
  ],
  drill: {
    aimX: -0.98,
    speed: 4.29,
    turn: 1,
    sweepStart: 2.30,
    sweepEnd: 3.50,
  },
  freeDefault: {
    aimX: -1.00,
    speed: 4.45,
    turn: 1,
  },
  down1Default: {
    aimX: 1.17,
    speed: 4.44,
    turn: -1,
  },
  down1Sweep: {
    startStep: 277,
    endStep: 420,
    startT: 2.30,
    endT: 3.50,
  },
};

export const ICE_MEMORY = {
  HALF_WIDTH: 0.22,
  DRAG_REDUCTION: 0.02,
  CURL_REDUCTION: 0.04,
  MAX_WEIGHT: 1.0,
  DECAY_PER_SHOT: 0.78,
  MIN_STRENGTH: 0.08,
  MAX_LANES: 10,
};

export const LANE_CHALLENGES = {
  ease_off: {
    id: 'ease_off',
    mode: 'challenge_lane_a',
    title: 'READ LINE A · EASE OFF',
    shortTitle: 'A: EASE OFF',
    goldShot: { aimX: 1.17, speed: 4.45, turn: -1, sweepStart: 2.30, sweepEnd: 3.50 },
    redDefault: { aimX: 1.17, speed: 4.49, turn: -1 },
  },
  ride_line: {
    id: 'ride_line',
    mode: 'challenge_lane_b',
    title: 'READ LINE B · RIDE THE LINE',
    shortTitle: 'B: RIDE THE LINE',
    goldShot: { aimX: 0.96, speed: 4.89, turn: -1, sweepStart: 1.75, sweepEnd: 3.32 },
    redDefault: { aimX: 1.06, speed: 4.41, turn: -1 },
  },
};

export const PALETTE = {
  ICE_BASE: '#d9eaf5',
  ICE_DEEP: '#b6d2e6',
  HOUSE_BLUE: '#123b78',
  HOUSE_WHITE: '#eef6fc',
  HOUSE_RED: '#c41e1d',
  LINE_RED: '#a61b1c',
  LINE_BLUE: '#164278',
  CEDAR_WARM: '#7a4927',
  CEDAR_DARK: '#4d2b15',
  PINE_BOARD: '#143328',
  BRASS: '#d7b25f',
};
