// Pitch, teams, timing and tuning for Riverside Cup. One place for every number the
// rest of the game shares, so a tweak here retunes the whole match.
export const STEP = 1 / 60;
export const VIEW_WIDTH = 960;
export const VIEW_HEIGHT = 600;

/** The marked playing area, in canvas pixels. */
export const PITCH = { x: 60, y: 84, width: 840, height: 436 };
/** Goal mouth: height along the goal line, depth of the net behind it. */
export const GOAL = { mouth: 150, depth: 26, barHeight: 64 };
export const HUD_HEIGHT = 52;

/** A full match lasts two minutes of play. */
export const MATCH_SECONDS = 120;
/** How long the GOAL! celebration holds before the next kick-off. */
export const GOAL_HOLD_SECONDS = 3;

export const TEAM_HOME = 0;
export const TEAM_AWAY = 1;

export const TEAMS = [
  { name: 'Riverside Rovers', short: 'RIV', kit: '#2563eb', trim: '#dbeafe', keeper: '#f59e0b' },
  { name: 'Harbor Hawks', short: 'HAR', kit: '#dc2626', trim: '#fee2e2', keeper: '#16a34a' },
];

/** Formation spots, as fractions of the pitch from the team's own goal line. */
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5, num: 1 },
  { role: 'DF', x: 0.26, y: 0.24, num: 2 },
  { role: 'DF', x: 0.26, y: 0.76, num: 3 },
  { role: 'MF', x: 0.5, y: 0.5, num: 8 },
  { role: 'FW', x: 0.72, y: 0.5, num: 9 },
];

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;
export const PLAYER_SPEED = 178;
export const SPRINT_MULTIPLIER = 1.38;
export const DRIBBLE_SPEED = 0.92;
export const PASS_SPEED = 540;
export const SHOT_MIN_SPEED = 460;
export const SHOT_MAX_SPEED = 940;
export const SHOT_RISE = 300;
export const BALL_FRICTION = 0.4;
export const BALL_GRAVITY = 980;
export const POSSESSION_RADIUS = 20;
export const TACKLE_RADIUS = 15;
export const TACKLE_SECONDS = 0.45;

export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 24;
export const STAMINA_REGEN = 13;

export const BEST_KEY = 'riverside-cup-best';
