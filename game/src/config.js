// config.js — every tunable number of Striker's Green in one place.
// The pitch is a logical 1280x720 field; the renderer scales it to the window.
// Teams are original: the Azure Comets (home, blue) vs the Ember Foxes (away, orange).

export const VIEW = { width: 1280, height: 720 };

// The scoreboard bar occupies the top of the canvas; the pitch sits below it.
export const HUD_HEIGHT = 64;
export const PITCH = {
  x: 48,
  y: HUD_HEIGHT + 28,
  width: 1184,
  height: 560,
  lineWidth: 3,
  goalDepth: 34,
  goalWidth: 150,
  centerRadius: 74,
  boxWidth: 170,
  boxHeight: 300,
  spotDistance: 118,
};

export const MATCH = {
  // Real seconds of play. The on-screen clock maps this onto a 90-minute match.
  durationSeconds: 150,
  halfSeconds: 75,
  goalCelebrationSeconds: 3.2,
  kickoffPauseSeconds: 1.2,
  throwInPauseSeconds: 1.0,
  gameMinutes: 90,
};

export const BALL = {
  radius: 9,
  friction: 0.985,
  maxSpeed: 920,
  shotSpeed: 880,
  passSpeed: 520,
  dribbleKick: 260,
  stopSpeed: 12,
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  accel: 1500,
  friction: 0.86,
  tackleRange: 30,
  tackleCooldown: 0.9,
  stealChance: 0.55,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 15,
  staminaShootCost: 12,
  staminaPassCost: 4,
};

// Formation slots as fractions of the pitch, from each team's own goal.
// 5-a-side: 1 goalkeeper, 2 defenders, 1 midfielder, 1 forward.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.28 },
  { role: 'DF', x: 0.28, y: 0.72 },
  { role: 'MF', x: 0.52, y: 0.5 },
  { role: 'FW', x: 0.74, y: 0.5 },
];

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Azure Comets',
    short: 'AZR',
    kit: '#2f6df6',
    kitTrim: '#bcd6ff',
    skin: '#f2c89b',
    attackDirection: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Ember Foxes',
    short: 'EMB',
    kit: '#f06423',
    kitTrim: '#ffd9b0',
    skin: '#8a5a3b',
    attackDirection: -1, // attacks the left-hand goal
  },
};

export const PLAYER_NAMES = {
  home: ['Ari Kencana', 'Bima Laut', 'Candra Biru', 'Danu Langit', 'Eko Samudra'],
  away: ['Fajar Api', 'Gilang Bara', 'Hendra Pijar', 'Irfan Merah', 'Joko Kilat'],
};

// Crowd dots drawn in the stands around the pitch.
export const CROWD = { rows: 3, cols: 96, excitementDecay: 0.4 };
