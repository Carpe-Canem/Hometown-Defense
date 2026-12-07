// Every tunable number in the game. Pure data: no browser or library imports.

const MAIN = { halfWidth: 7, speed: 1.3 };
const LINK = { halfWidth: 3, speed: 1.0 };
const LOCAL = { halfWidth: 3.5, speed: 1.0 };

export const CONFIG = {
  AREA_SIZE: 600, // metres on a side
  STEP: 1 / 60, // seconds per simulation step
  MAX_STEPS_PER_FRAME: 5,

  ROAD: {
    motorway: MAIN,
    trunk: MAIN,
    primary: { halfWidth: 6, speed: 1.3 },
    secondary: { halfWidth: 5, speed: 1.15 },
    tertiary: { halfWidth: 4.5, speed: 1.15 },
    unclassified: LOCAL,
    residential: LOCAL,
    living_street: LOCAL,
    service: { halfWidth: 2.5, speed: 0.85 },
    motorway_link: LINK,
    trunk_link: LINK,
    primary_link: LINK,
    secondary_link: LINK,
    tertiary_link: LINK,
  },

  BASE_MAX_DIST: 100,
  MAX_LANES: 4,
  MIN_LANE_LENGTH: 150,
  MIN_ENTRY_SEPARATION: 150, // straight line, between chosen edge entries
  ENCLOSED_ENTRY_SEPARATION: 100, // along the network

  POSITION_RANGE: 90,
  POSITION_SPACING: 12,
  MAX_POSITIONS: 40,
  MIN_POSITIONS: 8,
  FALLBACK_OFFSET: 8, // metres beyond the street edge
  FALLBACK_START: 15,
  FALLBACK_STEP: 30,
  BUILDING_DAMAGE_RANGE: 40,

  ZOMBIE: {
    walker: { hp: 40, speed: 1.8, baseDamage: 1, reward: 2, exposure: 1 },
    runner: { hp: 25, speed: 4.5, baseDamage: 1, reward: 3, exposure: 1 },
    brute: { hp: 600, speed: 1.2, baseDamage: 10, reward: 25, exposure: 5 },
  },
  ZOMBIE_SPEED_JITTER: 0.15, // each zombie's speed is the type's times 1 +/- this
  ZOMBIE_RADIUS: 0.25, // metres, true human size
  ZOMBIE_SCALE: 1, // drawn-size multiplier
  MIN_DRAWN_PX: 1.5, // smallest drawn radius on screen
  ZOMBIE_CAPACITY: 2048,

  DEFENSE: {
    rifle: { cost: 100, range: 90, cooldown: 1.2, damage: 60 },
    mg: { cost: 250, range: 60, cooldown: 0.1, damage: 9 },
    molotov: { cost: 175, range: 30, cooldown: 3, fireRadius: 6, burn: 5, dps: 20 },
  },
  LEVEL_MULT: [1, 1.6, 2.4], // applied to damage or dps; upgrade cost is cost * level
  SELL_REFUND: 0.6,
  FIRE_BUILDING_MARGIN: 8, // a fire within fireRadius plus this of a building sets it burning

  BASE_HEALTH: 100,
  WAVES: 10,
  MAX_ZOMBIES: 1000, // largest wave total and default stress count
  HORDE_BASE: 60,
  HORDE_GROWTH: 0.35,
  SCALE_MIN: 0.5,
  SCALE_MAX: 2,
  SCALE_LANE_LENGTH: 600, // total lane length that counts as scale 1
  SCALE_POSITIONS: 20, // position count that counts as scale 1
  RUNNER_SHARE: 0.15,
  BRUTE_FIRST_WAVE: 4,
  BRUTES_PER_WAVE: 0.5,
  WALKER_ARRIVAL_SECONDS: 20,
  BRUTE_START_SECONDS: 10,
  START_MONEY: 300,
  WAVE_BONUS: 100,

  DAMAGE_STAGES: [25, 100, 250], // exposure for damaged, burning, burnt out
  GRID_CELL: 20,
};
