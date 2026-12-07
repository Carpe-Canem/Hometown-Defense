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
    walker: { hp: 40, speed: 5, baseDamage: 1, reward: 2, exposure: 1, radius: 0.25 },
    runner: { hp: 25, speed: 10, baseDamage: 1, reward: 3, exposure: 1, radius: 0.25 },
    brute: { hp: 600, speed: 3.5, baseDamage: 10, reward: 25, exposure: 5, radius: 0.45 },
  },
  ZOMBIE_SPEED_JITTER: 0.15, // each zombie's speed is the type's times 1 +/- this
  ZOMBIE_SCALE: 1, // multiplies each type's drawn radius (metres, true human size)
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

  SPEEDS: [1, 2, 3], // the speed button steps through these
  // A win: win + perHealth x health + perDollar x money - perSecond x game seconds (at most timeCap).
  SCORE: { win: 5000, perHealth: 50, perDollar: 1, perSecond: 2, timeCap: 3000, perWaveLost: 200 },

  HORDE_GAP: 30, // metres along a lane that separate two hordes
  HORDE_MARK_MAX: 12,
  HORDE_EVERY_MS: 250, // how often hordes are worked out
  HORDE_MARK_BELOW_PX: 3, // on-screen counts show while a walker is drawn smaller than this radius
  MARK_INSET_PX: 28, // how far inside the free part of the screen the edge arrows sit
  MARK_BESIDE_PX: 18, // how far a count sits from its horde, up and to the right
  TOAST_MS: 2500,
  NOTICE_MS: 6000, // the message about the place when a game starts

  DAMAGE_STAGES: [25, 100, 250], // exposure for damaged, burning, burnt out
  GRID_CELL: 20,

  STRESS_SEED: 12345,
  STRESS_BRUTE_SHARE: 0.02,
  FRAME_WINDOW_MS: 5000, // span of the frame-rate readout
  READOUT_EVERY_MS: 500,

  TAP_SLOP_PX: 8, // a pointer that moved less than this was a tap
  TAP_REACH_PX: 22, // how near a position a tap must be
  WHEEL_ZOOM: 0.0015, // zoom per pixel of wheel travel

  MAX_ZOOM_PPM: 40, // closest zoom, screen pixels per metre
  MAX_PIXEL_RATIO: 2,
  BLOOD_TEXTURE_PX: 2048,

  // Map services, the device cache and the place picker.
  // Tried in this order; overpass-api.de is last because it discourages use by
  // apps. On 2026-12-07 the first two returned error pages and the last was at
  // capacity, so only the OpenStreetMap API below gave any data.
  OVERPASS_ENDPOINTS: [
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ],
  OVERPASS_TIMEOUT_MS: 12000, // per server
  // Asked only when no Overpass server answers. Empty turns it off. Its usage
  // policy says it is for editing, not for read-only use: see the design document.
  OSM_API_URL: 'https://api.openstreetmap.org/api/0.6/map.json',
  OSM_API_PAD_M: 100, // asks this far past the play area, to catch streets that cross it
  NOMINATIM_URL: 'https://nominatim.openstreetmap.org/search',
  NOMINATIM_MIN_INTERVAL_MS: 1000,
  CACHE_MAX_PLACES: 4,
  CACHE_MAX_SEARCHES: 20,
  CACHE_MAX_SCORES: 50,
  PICTURE_PX: 1536,
  PICTURE_TIMEOUT_MS: 20000, // after this the game starts on the plain map
  PICTURE_SAMPLE_PX: 16, // side of the copy checked for no coverage
  BLANK_MAX: 8, // every sampled color channel at or below this means no coverage
  SHARE_DECIMALS: 5,
  LOCATION_TIMEOUT_MS: 10000,
  PICKER: {
    startCenter: [39.5, -98.35],
    startZoom: 4,
    placeZoom: 16, // the 600 m outline fits a portrait phone at this zoom
    maxZoom: 19,
    tileMaxNativeZoom: 16,
    sharpTilePx: 512, // past that zoom the satellite view adds squares of the level's own aerial picture
    satellite: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
    streets: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
  },
  PICKER_MARK: { color: '#35e06a', radius: 8, weight: 2 }, // base dot and play-area outline
  SEARCH_TIMEOUT_MS: 10000,
  STORAGE_KEYS: { adult: 'hd.adult', lastView: 'hd.lastView', places: 'hd.places', searches: 'hd.searches', scores: 'hd.scores' },

  // Placeholder drawing only. Sizes are metres unless named otherwise.
  RENDER: {
    background: 0x111111,
    ground: 0x23261f,
    street: 0x4a4a4a,
    outline: 0x8a8578,
    outlineWidth: 0.6,
    lane: 0xff4040,
    laneAlpha: 0.35,
    laneWidth: 3,
    ring: 0xffffff,
    ringEdge: 0x000000,
    ringAlpha: 0.85,
    ringRadius: 4,
    ringWidth: 0.8,
    rangeRing: { color: 0xffffff, alpha: 0.5, widthPx: 1.5 },
    selected: { color: 0xffe14a, widthPx: 2.5 },
    defense: { rifle: 0x3da5ff, mg: 0xffd23f, molotov: 0xff6a2b },
    defenseRadius: 3,
    levelPipRadius: 0.8,
    base: 0x35e06a,
    baseRadius: 7,
    baseConnectorWidth: 1.5,
    zombie: { walker: 0x9be36b, runner: 0xffe14a, brute: 0xd05cff },
    zombieTexturePx: 32,
    blood: 0x5c0a0a,
    bloodAlpha: 0.85,
    bloodRadius: 0.9,
    fire: 0xff7a18,
    fireAlpha: 0.55,
    fireFlicker: 0.25, // alpha swing
    shot: 0xfff2b0,
    shotWidthPx: 1.5,
    shotMs: 80,
    damaged: { color: 0x000000, alpha: 0.4 },
    burning: { color: 0xff6a00, alpha: 0.6 },
    burnt: { color: 0x000000, alpha: 0.85 },
  },
};
