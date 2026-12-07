# Hometown Defense Stage 1, Milestone A: Core Engine and Stress Test — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page that turns saved street data for a real place into a level, runs a zombie horde against defenses on it, and measures how large a horde runs smoothly on an iPhone (target 1,000; the owner has said the number can come down for this version).

**Architecture:** Pure-logic modules (geometry, level generation, simulation) with no browser or library imports, tested under Node. A thin PixiJS renderer draws the simulation state over one picture of the play area. A development page loads a saved sample level; a stress mode fills it with zombies and shows the frame rate.

**Tech Stack:** Plain ES modules, no build step. PixiJS 8.23.0 (`vendor/pixi.min.mjs`, 913 KB, MIT). Node 26 built-in test runner. GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-07-hometown-defense-design.md`. Read it first. This plan covers the pure logic in spec sections 6 and 7.2 to 7.4, the drawing in 6.4, and the performance check in section 10.

**Not in this milestone (Milestone B, planned after the owner's phone check):** the place picker, live requests to map services and their failure handling (including a server that answers 200 with a non-JSON error page, seen on 2026-12-07), storing map data on the device, the build menu and full heads-up display, horde markers when zoomed out, end screens, sharing links, the gore warning screen, home-screen icon.

## Global Constraints

- No build step. No installed packages. `package.json` has no dependencies.
- Files under `src/geo.js`, `src/config.js`, `src/levelgen/` and `src/sim/` import nothing from PixiJS, Leaflet or the DOM, and use no `window`, `document` or `performance`.
- All asset and module paths are relative (the site is served from `/Hometown-Defense/`).
- World coordinates: metres, origin at the play-area center, `x` east, `y` south. The play area is `-300..300` on both axes.
- Every tunable number lives in `src/config.js`. No numbers from the tables below appear anywhere else.
- The simulation is deterministic: same level, same seed, same commands at the same steps gives the same state. No `Math.random` and no clock reads in `src/sim/` or `src/levelgen/`.
- Tests: `node --test tests/` from the repo root. All tests pass before each commit.
- Browser checks: `python -m http.server 8000` in the repo root, then `http://localhost:8000/`.
- Commit after each task on the working branch. Do not merge to `main` and do not push to `main`; the master session reviews and merges.
- A PC-only, non-web deluxe version may follow. Keep `src/levelgen/` and `src/sim/` free of anything browser-specific, and keep device limits as `CONFIG` values.
- No keys, tokens or personal locations in the repo. Sample places are the two in `tests/fixtures/`.

## Config values (`src/config.js`, one exported object `CONFIG`)

| Key | Value |
|---|---|
| `AREA_SIZE` | 600 |
| `STEP` | 1/60 (seconds per simulation step) |
| `MAX_STEPS_PER_FRAME` | 5 |
| `ROAD` | per class `{halfWidth, speed}`: motorway and trunk `{7, 1.3}`, primary `{6, 1.3}`, secondary `{5, 1.15}`, tertiary `{4.5, 1.15}`, unclassified, residential and living_street `{3.5, 1.0}`, service `{2.5, 0.85}`, every `*_link` `{3, 1.0}` |
| `BASE_MAX_DIST` | 100 |
| `MAX_LANES` | 4 |
| `MIN_LANE_LENGTH` | 150 |
| `MIN_ENTRY_SEPARATION` | 150 (straight line, between chosen edge entries) |
| `ENCLOSED_ENTRY_SEPARATION` | 100 (along the network) |
| `POSITION_RANGE` | 90 |
| `POSITION_SPACING` | 12 |
| `MAX_POSITIONS` | 40 |
| `MIN_POSITIONS` | 8 |
| `FALLBACK_OFFSET` | 8 (metres beyond the street edge) |
| `FALLBACK_START`, `FALLBACK_STEP` | 15, 30 (metres along the lane) |
| `BUILDING_DAMAGE_RANGE` | 40 |
| `ZOMBIE` | walker `{hp 40, speed 1.8, baseDamage 1, reward 2, exposure 1}`, runner `{hp 25, speed 4.5, baseDamage 1, reward 3, exposure 1}`, brute `{hp 600, speed 1.2, baseDamage 10, reward 25, exposure 5}` |
| `ZOMBIE_RADIUS` | 0.25 (metres, true human size) |
| `ZOMBIE_SCALE` | 1 (drawn-size multiplier) |
| `MIN_DRAWN_PX` | 1.5 |
| `DEFENSE` | rifle `{cost 100, range 90, cooldown 1.2, damage 60}`, mg `{cost 250, range 60, cooldown 0.1, damage 9}`, molotov `{cost 175, range 30, cooldown 3, fireRadius 6, burn 5, dps 20}` |
| `LEVEL_MULT` | `[1, 1.6, 2.4]` applied to damage or dps; upgrade cost is `cost * level` |
| `SELL_REFUND` | 0.6 |
| `BASE_HEALTH` | 100 |
| `WAVES` | 10 |
| `MAX_ZOMBIES` | 1000 (largest wave total and default stress count; lowered if the iPhone needs it) |
| `HORDE_BASE` | 60 |
| `HORDE_GROWTH` | 0.35 |
| `SCALE_MIN`, `SCALE_MAX` | 0.5, 2 |
| `START_MONEY` | 300 |
| `WAVE_BONUS` | 100 |
| `DAMAGE_STAGES` | `[25, 100, 250]` exposure for damaged, burning, burnt out |
| `GRID_CELL` | 20 |

## File Structure

| File | Responsibility |
|---|---|
| `index.html`, `styles.css` | Page shell; full-window canvas; `touch-action: none` |
| `.nojekyll`, `package.json` | Pages serves files as they are; `"type": "module"`, `"test": "node --test tests/"` |
| `src/config.js` | `CONFIG` |
| `src/geo.js` | Latitude/longitude, Web Mercator, world metres, picture pixels |
| `src/levelgen/network.js` | Map data to a clipped street network |
| `src/levelgen/lanes.js` | Base attachment, entry choice, routes |
| `src/levelgen/positions.js` | Building outlines and defense positions |
| `src/levelgen/balance.js` | Seed, wave plan, starting money |
| `src/levelgen/index.js` | `generateLevel` |
| `src/sim/rng.js`, `src/sim/grid.js` | Seeded random numbers; cell grid for nearby lookups |
| `src/sim/sim.js` | Zombies, waves, base, defenses, fires, building damage, events |
| `src/render/camera.js` | Pan and zoom maths, frame stepping (pure) |
| `src/render/renderer.js` | PixiJS drawing |
| `src/main.js` | Development page: load sample, loop, input, stress mode |
| `tests/helpers/osm.js` | Build map-data samples from metre coordinates |
| `tests/fixtures/grid-portland.json`, `suburb-plano.json` | Real map data (already captured; shape `{center:{lat,lon}, query, osm:{elements}}`; each way has `id`, `nodes`, `geometry:[{lat,lon}]`, `tags`) |
| `assets/dev/grid-portland.jpg` | Play-area picture for the Portland sample (provided by the master session) |

## Review Focus

1. **Degenerate map data:** ways with repeated consecutive nodes, a single node inside the area, or missing `geometry`. Expected: no zero-length segments, no `NaN`, way skipped if unusable. Test in Task 2.
2. **One-way and divided streets:** zombies are on foot. Expected: routing ignores `oneway`; a base on one side of a divided road still gets lanes. Test in Task 3.
3. **Odd buildings:** outlines with fewer than three distinct points, or a building larger than the play area. Expected: the first is skipped; the second is kept for damage only if its center is inside the area, and never produces a position on a street. Test in Task 4.
4. **Commands at the wrong time:** build without enough money, build on an occupied position, start a wave while one is active, any command after the game ends. Expected: returns `false`, state unchanged. Test in Task 6.
5. **Returning to a background tab:** the page was hidden for minutes. Expected: the game does not fast-forward; at most `MAX_STEPS_PER_FRAME` steps run per frame and the backlog is dropped. Test in Task 7.

---

### Task 1: Skeleton, config and geometry

**Files:**
- Create: `.nojekyll`, `package.json`, `index.html`, `styles.css`, `src/config.js`, `src/geo.js`, `tests/helpers/assert.js`
- Test: `tests/geo.test.js`

**Interfaces:**
- Produces (test helper): `near(actual, expected, tol)` asserts two numbers, or every numeric field named in `expected`, differ by at most `tol`.
- Produces: `CONFIG` (table above). `makeFrame(center: {lat, lon}, size: number) -> Frame` where `Frame = { center, size, toWorld(lat, lon) -> {x, y}, toLatLon(x, y) -> {lat, lon}, bbox3857: [xmin, ymin, xmax, ymax], pictureUrl(px: number) -> string, worldToPicture(x, y, px) -> {px, py} }`.

- [ ] **Step 1: Write the failing tests**

```js
const f = makeFrame({ lat: 45.5190, lon: -122.6790 }, 600);
near(f.toWorld(45.5190, -122.6790), { x: 0, y: 0 }, 1e-6);
near(f.toWorld(45.5190 + 300 / 111319.49, -122.6790).y, -300, 0.3);  // north is negative y
near(f.toWorld(45.5190, -122.6790 + 0.001).x, 78.0, 0.3);           // east is positive x
const ll = f.toLatLon(120, -45); near(f.toWorld(ll.lat, ll.lon), { x: 120, y: -45 }, 1e-6);
// values confirmed against the live service on 2026-12-07
[-13656991.97, 5703172.69, -13656135.65, 5704029.01].forEach((v, i) => near(f.bbox3857[i], v, 0.02));
near(f.worldToPicture(-300, -300, 1536), { px: 0, py: 0 }, 1e-6);
near(f.worldToPicture(300, 300, 1536), { px: 1536, py: 1536 }, 1e-6);
assert.match(f.pictureUrl(1536), /USGSNAIPImagery\/ImageServer\/exportImage\?bbox=.*&bboxSR=3857&imageSR=3857&size=1536,1536&format=jpg&f=image$/);
```

- [ ] **Step 2: Run `node --test tests/` and confirm it fails** (module not found).
- [ ] **Step 3: Implement.** Web Mercator with radius 6378137. World metres are the Mercator offset from the center multiplied by `cos(center latitude)`; the bounding box half-size is `(size / 2) / cos(center latitude)`. `index.html` is a full-window canvas host that loads `src/main.js` as a module; `src/main.js` may be a stub until Task 7.
- [ ] **Step 4: Run the tests and confirm they pass.**
- [ ] **Step 5: Commit** `feat: project skeleton, config and geometry`.

### Task 2: Street network

**Files:**
- Create: `src/levelgen/network.js`, `tests/helpers/osm.js`
- Test: `tests/network.test.js`

**Interfaces:**
- Consumes: `CONFIG.ROAD`, `CONFIG.AREA_SIZE`, `Frame`.
- Produces: `buildNetwork(osm: {elements}, frame: Frame, config) -> Network` where `Network = { nodes: Map<string, {id, x, y, edge: boolean}>, segs: Array<{a: string, b: string, len: number, kind: string}>, adj: Map<string, number[]> }`. `adj` maps a node id to indexes into `segs`.
- Produces (test helper): `way(id, tags, pts: Array<[x, y] | [x, y, nodeId]>, frame) -> element` builds a way with `nodes` and `geometry`; points given the same `nodeId` share a node.

Rules: only ways whose `highway` tag is a key of `CONFIG.ROAD`. One graph node per map node id, so two ways meet only where they share a node id. A segment crossing the area edge is cut there and gets a new node with `edge: true` and id `"e" + n`. Segments wholly outside are dropped.

- [ ] **Step 1: Write the failing tests**

```js
// shared node id joins; a geometric crossing without one does not (a bridge)
let n = buildNetwork({ elements: [way(1, R, [[-50,0,'a'],[0,0,'j'],[50,0,'b']], f), way(2, R, [[0,-50,'c'],[0,0,'j'],[0,50,'d']], f)] }, f, CONFIG);
assert.equal(n.adj.get('j').length, 4);
n = buildNetwork({ elements: [way(1, R, [[-50,0],[50,0]], f), way(2, R, [[0,-50],[0,50]], f)] }, f, CONFIG);
assert.equal(n.segs.length, 2); assert.equal(n.nodes.size, 4);
// clipped at the edge
n = buildNetwork({ elements: [way(1, R, [[0,0],[400,0]], f)] }, f, CONFIG);
const e = [...n.nodes.values()].find(v => v.edge); near(e, { x: 300, y: 0 }, 0.01); near(n.segs[0].len, 300, 0.01);
// footpaths left out; wholly outside dropped
assert.equal(buildNetwork({ elements: [way(1, { highway: 'footway' }, [[0,0],[50,0]], f), way(2, R, [[400,0],[500,0]], f)] }, f, CONFIG).segs.length, 0);
// Review Focus 1
n = buildNetwork({ elements: [way(1, R, [[0,0,'a'],[0,0,'a'],[50,0,'b']], f), { type: 'way', id: 2, nodes: [1, 2], tags: R }] }, f, CONFIG);
assert.equal(n.segs.length, 1); assert.ok(n.segs.every(s => s.len > 0 && Number.isFinite(s.len)));
// real data
n = buildNetwork(portland.osm, makeFrame(portland.center, 600), CONFIG);
assert.ok(n.segs.length > 100); assert.ok([...n.nodes.values()].filter(v => v.edge).length >= 8);
assert.ok([...n.nodes.values()].every(v => Math.abs(v.x) <= 300.01 && Math.abs(v.y) <= 300.01));
```
(`R = { highway: 'residential' }`.)

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement `buildNetwork` and the `way` helper.**
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: street network from map data`.

### Task 3: Lanes

**Files:**
- Create: `src/levelgen/lanes.js`
- Test: `tests/lanes.test.js`

**Interfaces:**
- Consumes: `Network`, `CONFIG`.
- Produces: `buildLanes(network, tap: {x, y}, config) -> { lanes: Lane[], baseRoadPoint: {x, y} } | { error: 'NO_STREET_NEAR' | 'TOO_SHORT' }`. `Lane = { id: number, points: Array<{x, y}>, cum: number[], length: number, kinds: string[] }`. Points run from the entry to `baseRoadPoint`; `cum[i]` is the distance to `points[i]`; `kinds[i]` is the road class between points `i` and `i+1`.
- Produces: `pointOnLane(lane, s) -> { x, y, nx, ny, kind }` (position at distance `s`, unit normal to the lane, road class there). `distanceToLane(lane, x, y) -> { dist, s }`.

Rules, in order:
1. `baseRoadPoint` is the nearest point on any segment to `tap`. Farther than `BASE_MAX_DIST`: `NO_STREET_NEAR`.
2. Shortest routes from `baseRoadPoint` to every node, weight `len / CONFIG.ROAD[kind].speed`. `oneway` is ignored.
3. Candidates are reachable `edge` nodes. Sort by route length, longest first. Take each one that is at least `MIN_ENTRY_SEPARATION` in a straight line from every one already taken, up to `MAX_LANES`.
4. If there are no reachable edge nodes: take the reachable node with the longest route, then repeatedly the longest-route node at least `ENCLOSED_ENTRY_SEPARATION` along the network from every one taken, up to `MAX_LANES`.
5. Drop lanes shorter than `MIN_LANE_LENGTH`. None left: `TOO_SHORT`.

- [ ] **Step 1: Write the failing tests**

```js
// a plus-shaped junction with four arms to the edge
const plus = net([[[-400,0],[0,0,'j']], [[0,0,'j'],[400,0]], [[0,-400],[0,0,'j']], [[0,0,'j'],[0,400]]]);
let r = buildLanes(plus, { x: 5, y: 5 }, CONFIG);
assert.equal(r.lanes.length, 4); r.lanes.forEach(l => { near(l.length, 300, 6); near(l.points.at(-1), r.baseRoadPoint, 1e-6); assert.equal(l.cum.length, l.points.length); assert.equal(l.kinds.length, l.points.length - 1); });
// too far from a street
assert.deepEqual(buildLanes(plus, { x: 150, y: 150 }, CONFIG), { error: 'NO_STREET_NEAR' });
// too short
assert.deepEqual(buildLanes(net([[[0,0],[80,0]]]), { x: 0, y: 0 }, CONFIG), { error: 'TOO_SHORT' });
// enclosed loop, no edge crossing: farthest-point rule
r = buildLanes(net([[[-200,0,'a'],[200,0,'b']], [[200,0,'b'],[200,200,'c']], [[200,200,'c'],[-200,200,'d']], [[-200,200,'d'],[-200,0,'a']]]), { x: -200, y: 0 }, CONFIG);
assert.ok(r.lanes.length >= 1); assert.ok(r.lanes[0].length >= 550);
// prefers the faster road when distances are equal
// (two routes of equal length from one edge entry, one primary and one service: the lane's kinds are all 'primary')
// Review Focus 2: one-way tags do not block a route
r = buildLanes(net([[[-400,0],[0,0]]], { highway: 'residential', oneway: 'yes' }), { x: 0, y: 0 }, CONFIG);
assert.equal(r.lanes.length, 1);
// helpers
const p = pointOnLane(r.lanes[0], 100); near(Math.hypot(p.nx, p.ny), 1, 1e-9);
near(distanceToLane(r.lanes[0], -150, 20).dist, 20, 1e-6);
// real data
for (const fx of [portland, plano]) { r = buildLanes(buildNetwork(fx.osm, makeFrame(fx.center, 600), CONFIG), { x: 0, y: 0 }, CONFIG); assert.ok(!r.error); assert.ok(r.lanes.length >= 1 && r.lanes.length <= 4); assert.ok(r.lanes.every(l => l.length >= 150)); }
```
(`net(ways, tags?)` is a local test helper that calls `way` and `buildNetwork`.)

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement.** Insert `baseRoadPoint` as a temporary node splitting its segment before routing.
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: lanes from the street network`.

### Task 4: Positions, buildings, balance and `generateLevel`

**Files:**
- Create: `src/levelgen/positions.js`, `src/levelgen/balance.js`, `src/levelgen/index.js`
- Test: `tests/positions.test.js`, `tests/balance.test.js`, `tests/levelgen.test.js`

**Interfaces:**
- Consumes: `Lane`, `distanceToLane`, `pointOnLane`, `Network`, `Frame`, `CONFIG`.
- Produces: `buildPositions(osm, frame, network, lanes, config) -> { buildings: Building[], positions: Position[] }`. `Building = { id: number, outline: Array<{x, y}>, cx, cy, laneId, laneS, laneDist }` (nearest lane, distance along it, distance from it). `Position = { id: number, x, y, buildingId: number | null }`.
- Produces: `seedFromCenter(lat, lon) -> number` (unsigned 32-bit, from the coordinates rounded to five decimals). `planWaves(lanes, positionCount, seed, config) -> { waves: Wave[], startMoney: number, baseHealth: number, scale: number }`. `Wave = { groups: Array<{ laneId, type: 'walker' | 'runner' | 'brute', count, startAt, every }> }` (seconds from wave start; one zombie every `every` seconds).
- Produces: `generateLevel(osm, center, tap, config) -> Level | { error }`. `Level = { center, size, base: {x, y}, baseRoadPoint, lanes, buildings, positions, seed, waves, startMoney, baseHealth }`.

Rules:
- A building is a way with a `building` tag and at least three distinct points. Center is the outline's average point. Kept in `buildings` when the center is inside the play area and `laneDist <= BUILDING_DAMAGE_RANGE`.
- Position candidates are all building centers inside the area with `laneDist <= POSITION_RANGE` (independent of the damage list), nearest to a lane first, skipping any within `POSITION_SPACING` of one already taken or within a street's `halfWidth` of any segment, up to `MAX_POSITIONS`.
- Fewer than `MIN_POSITIONS`: walk each lane from `FALLBACK_START` in `FALLBACK_STEP` steps, alternating sides, placing a point `halfWidth + FALLBACK_OFFSET` from the lane, with the same spacing and not-on-a-street checks, `buildingId: null`, until there are `MIN_POSITIONS` or the lanes are exhausted.
- `scale = clamp(sqrt(totalLaneLength / 600) * sqrt(positionCount / 20), SCALE_MIN, SCALE_MAX)`. Wave `w` (1 to 10) has `round(HORDE_BASE * (1 + HORDE_GROWTH * w) * scale)` zombies: 15% runners, the rest walkers, plus `floor(w / 2 * scale)` brutes from wave 4 on, split across lanes in proportion to lane length so that the per-lane counts add up exactly to the wave's total. A wave's total, brutes included, is capped at `MAX_ZOMBIES` by reducing walkers first. Runners start at 0 s; walkers arrive over 20 s; brutes start at 10 s. `startMoney = round(START_MONEY * scale)`.

- [ ] **Step 1: Write the failing tests**

```js
// positions.test.js — one street along y=0 from x=-400 to 0, base at 0,0
const b = (id, cx, cy, half = 5) => way(id, { building: 'yes' }, [[cx-half,cy-half],[cx+half,cy-half],[cx+half,cy+half],[cx-half,cy+half],[cx-half,cy-half]], f);
let r = build([b(10, -100, 20), b(11, -100, 26), b(12, -100, 200), b(13, -100, 60)]);
assert.deepEqual(r.positions.filter(p => p.buildingId).map(p => p.buildingId), [10, 13]);     // 11 too close to 10, 12 out of range
assert.deepEqual(r.buildings.map(x => x.id).sort(), [10, 11]);                                // only within 40 m for damage
near(r.buildings.find(x => x.id === 10).laneDist, 20, 0.1);
// fallback when there are no buildings
r = build([]); assert.equal(r.positions.length, 8); assert.ok(r.positions.every(p => p.buildingId === null && Math.abs(p.y) >= 3.5 + 8 - 0.01));
// cap
assert.equal(build(Array.from({ length: 80 }, (_, i) => b(100 + i, -290 + (i % 40) * 14, i < 40 ? 20 : -20))).positions.length, 40);
// Review Focus 3
r = build([way(20, { building: 'yes' }, [[-50,10],[-40,10]], f), b(21, 0, 0, 400), b(22, -100, 1, 1)]);
assert.ok(!r.buildings.some(x => x.id === 20)); assert.ok(!r.positions.some(p => p.buildingId === 21 || p.buildingId === 22));

// balance.test.js
assert.equal(seedFromCenter(45.519, -122.679), seedFromCenter(45.5190004, -122.6790004));
assert.notEqual(seedFromCenter(45.519, -122.679), seedFromCenter(45.52, -122.679));
const small = planWaves([lane(150)], 8, 1, CONFIG), big = planWaves([lane(600), lane(600), lane(600), lane(600)], 40, 1, CONFIG);
assert.equal(small.scale, 0.5); assert.equal(big.scale, 2); assert.equal(small.waves.length, 10);
const total = w => w.groups.reduce((a, g) => a + g.count, 0);
assert.equal(total(small.waves[1]), 51);                       // round(60 * 1.7 * 0.5), no brutes before wave 4
assert.ok(total(big.waves[9]) <= 560);                          // 540 plus 10 brutes; stays under the 1,000 target
assert.ok(!small.waves[2].groups.some(g => g.type === 'brute')); assert.ok(big.waves[3].groups.some(g => g.type === 'brute'));
assert.deepEqual(planWaves([lane(300)], 20, 7, CONFIG), planWaves([lane(300)], 20, 7, CONFIG));
assert.ok(planWaves([lane(600), lane(600), lane(600), lane(600)], 40, 1, { ...CONFIG, MAX_ZOMBIES: 200 }).waves.every(w => total(w) <= 200));

// levelgen.test.js
for (const fx of [portland, plano]) { const L = generateLevel(fx.osm, fx.center, { x: 0, y: 0 }, CONFIG); assert.ok(!L.error); assert.ok(L.positions.length >= 8 && L.positions.length <= 40); assert.equal(L.waves.length, 10); assert.equal(L.seed, seedFromCenter(fx.center.lat, fx.center.lon)); }
assert.deepEqual(generateLevel({ elements: [] }, portland.center, { x: 0, y: 0 }, CONFIG), { error: 'NO_STREET_NEAR' });
const noBuildings = { elements: plano.osm.elements.filter(e => !e.tags.building) };
assert.ok(generateLevel(noBuildings, plano.center, { x: 0, y: 0 }, CONFIG).positions.every(p => p.buildingId === null));
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement the three modules.**
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: defense positions, wave plan and level generation`.

### Task 5: Simulation core (zombies, waves, base)

**Files:**
- Create: `src/sim/rng.js`, `src/sim/grid.js`, `src/sim/sim.js`, `tests/helpers/level.js`
- Test: `tests/sim-core.test.js`

**Interfaces:**
- Consumes: `Level`, `pointOnLane`, `CONFIG`.
- Produces (test helper, also used in Task 6): `level(parts) -> Level` fills in a minimal valid `Level` around the given parts; `straightLane(length, kind, id = 0) -> Lane` runs along `y = 0` from `x = -length` to `x = 0`.
- Produces: `makeRng(seed) -> { next() -> number in [0, 1), int(n) -> integer in [0, n) }`.
- Produces: `makeGrid(size, cell) -> { clear(), insert(i, x, y), query(x, y, r, out: number[]) -> count }`.
- Produces: `createSim(level, config) -> Sim`. `Sim = { state, step(), startNextWave() -> boolean, spawn(type, laneId, s?) -> index, drainEvents() -> Event[] }` (build, upgrade and sell are added in Task 6).
- `state = { step: number, money, baseHealth, wave: number (0 before the first), waveActive: boolean, result: null | 'won' | 'lost', z: { n, x, y, s, u, hp, speed: Float32Array; type, lane, alive: Uint8Array }, aliveCount, defenses: [], fires: [], buildingExposure: Float32Array, buildingStage: Uint8Array }`. Arrays have capacity 2048; `z.n` is the high-water count; dead slots are reused.
- `Event = { kind: 'kill', x, y, type } | { kind: 'baseHit', amount } | { kind: 'waveCleared', wave } | { kind: 'stage', buildingId, stage }` (Task 6 adds `'shot'` and `'fire'`).

Rules:
- A zombie has a lane, a distance `s` along it, and a sideways offset `u` in `[-1, 1]` fixed at spawn from the rng. Its position is the lane point at `s` plus the normal times `u * halfWidth` of the road class there. `z.speed` holds the zombie's own speed in metres per second: the type's speed times a per-zombie factor in `[0.85, 1.15]` from the rng. Each step `s += z.speed * ROAD[kind].speed * STEP`.
- Reaching the lane's end: `baseHealth -= baseDamage`, event `baseHit`, zombie removed with no reward. `baseHealth <= 0`: `result = 'lost'`.
- `startNextWave` returns `false` when a wave is active, the game has ended, or all waves have been started. A wave is cleared when all its zombies have spawned and none are alive: `money += WAVE_BONUS`, event `waveCleared`. Clearing wave 10 sets `result = 'won'`.
- `step()` does nothing once `result` is set.
- Building exposure: as a zombie's `s` passes a building's `laneS` on that building's lane, add the type's `exposure`; reaching a `DAMAGE_STAGES` threshold raises `buildingStage` and emits `stage`.

- [ ] **Step 1: Write the failing tests**

```js
const L = level({ lanes: [straightLane(300, 'residential')] });
let sim = createSim(L, CONFIG);
// movement and sideways spread
const i = sim.spawn('walker', 0); for (let k = 0; k < 60; k++) sim.step();
near(sim.state.z.s[i], sim.state.z.speed[i], 1e-3); assert.ok(sim.state.z.speed[i] >= 1.8 * 0.85 - 1e-6 && sim.state.z.speed[i] <= 1.8 * 1.15 + 1e-6);
assert.ok(Math.abs(sim.state.z.y[i]) <= 3.5 + 1e-6);
// reaching the base
sim = createSim(L, CONFIG); sim.spawn('brute', 0, 299.99); sim.step(); sim.step();
assert.equal(sim.state.baseHealth, 90); assert.equal(sim.state.aliveCount, 0); assert.ok(sim.drainEvents().some(e => e.kind === 'baseHit' && e.amount === 10));
// loss
sim = createSim(L, CONFIG); for (let k = 0; k < 10; k++) sim.spawn('brute', 0, 299.99); sim.step(); sim.step();
assert.equal(sim.state.result, 'lost'); const frozen = sim.state.step; sim.step(); assert.equal(sim.state.step, frozen);
// waves
sim = createSim(L, CONFIG); assert.equal(sim.startNextWave(), true); assert.equal(sim.startNextWave(), false); assert.equal(sim.state.wave, 1);
// determinism
const run = () => { const s = createSim(L, CONFIG); s.startNextWave(); for (let k = 0; k < 1200; k++) s.step(); return [s.state.aliveCount, s.state.baseHealth, Array.from(s.state.z.s.slice(0, 20))]; };
assert.deepEqual(run(), run());
// building exposure
const LB = level({ lanes: [straightLane(300, 'residential')], buildings: [{ id: 5, laneId: 0, laneS: 100, laneDist: 15 }] });
sim = createSim(LB, CONFIG); for (let k = 0; k < 25; k++) sim.spawn('walker', 0, 99.99); for (let k = 0; k < 5; k++) sim.step();
assert.equal(sim.state.buildingStage[0], 1); assert.ok(sim.drainEvents().some(e => e.kind === 'stage' && e.buildingId === 5 && e.stage === 1));
// grid
const g = makeGrid(600, 20); g.insert(7, 10, 10); g.insert(8, 200, 200); const out = []; assert.equal(g.query(12, 12, 5, out), 1); assert.equal(out[0], 7);
// rng
assert.deepEqual([makeRng(42).next(), makeRng(42).int(10)], [makeRng(42).next(), makeRng(42).int(10)]);
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement.** Use `mulberry32` for the rng. Keep zombie data in typed arrays; allocate nothing per step.
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: simulation core`.

### Task 6: Defenses, fire and money

**Files:**
- Modify: `src/sim/sim.js`
- Test: `tests/sim-defenses.test.js`

**Interfaces:**
- Consumes: `Sim` from Task 5, `makeGrid`.
- Produces on `Sim`: `build(positionId, type: 'rifle' | 'mg' | 'molotov') -> boolean`, `upgrade(positionId) -> boolean`, `sell(positionId) -> boolean`.
- `state.defenses[]` items: `{ positionId, type, level: 1..3, x, y, cooldown, spent }`. `state.fires[]` items: `{ x, y, radius, timeLeft, dps }`.
- New events: `{ kind: 'shot', type, x1, y1, x2, y2 }`, `{ kind: 'fire', x, y, radius }`.

Rules:
- A defense targets the zombie within range that is closest to the base (largest `s / lane.length`), found through the grid. Rifle and machine gun deal `damage * LEVEL_MULT[level - 1]` instantly. Molotov creates a fire at the target's position.
- A fire damages every zombie within `fireRadius` by `dps * LEVEL_MULT * STEP` each step for `burn` seconds. A fire within `fireRadius + 8` of a building center sets that building's stage to at least 2 (burning) and emits `stage`.
- A kill adds the type's `reward` and emits `kill`.
- `upgrade` costs `cost * currentLevel`; maximum level 3. `sell` refunds `SELL_REFUND * spent`, rounded.

- [ ] **Step 1: Write the failing tests**

```js
const L = level({ lanes: [straightLane(300, 'residential')], positions: [{ id: 0, x: -100, y: 20 }, { id: 1, x: -100, y: -20 }], startMoney: 1000 });
let sim = createSim(L, CONFIG);
// build and money
assert.equal(sim.build(0, 'rifle'), true); assert.equal(sim.state.money, 900);
// rifle kills a walker in range in one shot (60 damage, 40 hp)
sim.spawn('walker', 0, 190); sim.step(); sim.step();
assert.equal(sim.state.aliveCount, 0); assert.equal(sim.state.money, 902);
let ev = sim.drainEvents(); assert.ok(ev.some(e => e.kind === 'shot' && e.type === 'rifle')); assert.ok(ev.some(e => e.kind === 'kill' && e.type === 'walker'));
// out of range: untouched
sim = createSim(L, CONFIG); sim.build(0, 'molotov'); const far = sim.spawn('walker', 0, 10); sim.step(); assert.equal(sim.state.z.hp[far], 40);
// targets the one closest to the base
sim = createSim(L, CONFIG); sim.build(0, 'rifle'); const a = sim.spawn('brute', 0, 180), b2 = sim.spawn('brute', 0, 210); sim.step(); sim.step();
assert.equal(sim.state.z.hp[a], 600); assert.equal(sim.state.z.hp[b2], 540);
// molotov fire burns over time and ignites a nearby building
const LF = level({ lanes: [straightLane(300, 'residential')], positions: [{ id: 0, x: -100, y: 20 }], buildings: [{ id: 9, cx: -100, cy: 10, laneId: 0, laneS: 200, laneDist: 10 }], startMoney: 1000 });
sim = createSim(LF, CONFIG); sim.build(0, 'molotov'); const z = sim.spawn('brute', 0, 200); for (let k = 0; k < 61; k++) sim.step();
assert.ok(sim.state.z.hp[z] < 585 && sim.state.z.hp[z] > 575);   // about one second of burning at 20 per second assert.equal(sim.state.buildingStage[0], 2);
// upgrade and sell
sim = createSim(L, CONFIG); sim.build(0, 'rifle'); assert.equal(sim.upgrade(0), true); assert.equal(sim.state.money, 800); assert.equal(sim.upgrade(0), true); assert.equal(sim.upgrade(0), false);
assert.equal(sim.sell(0), true); assert.equal(sim.state.money, 600 + Math.round(0.6 * 400)); assert.equal(sim.state.defenses.length, 0);
// Review Focus 4
sim = createSim({ ...L, startMoney: 50 }, CONFIG); const before = JSON.stringify(sim.state.defenses) + sim.state.money;
assert.equal(sim.build(0, 'rifle'), false); assert.equal(sim.build(99, 'rifle'), false); assert.equal(sim.upgrade(0), false); assert.equal(sim.sell(0), false);
assert.equal(JSON.stringify(sim.state.defenses) + sim.state.money, before);
sim = createSim(L, CONFIG); sim.build(0, 'rifle'); assert.equal(sim.build(0, 'mg'), false);
sim.state.result = 'lost'; assert.equal(sim.build(1, 'rifle'), false); assert.equal(sim.startNextWave(), false);
// performance guard: 1,000 zombies and 40 defenses step in well under a frame on a desktop
// (build a level with 4 lanes and 40 positions, spawn 1,000, time 600 steps: average under 2 ms)
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement.** Rebuild the grid once per step from live zombies.
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: defenses, fire and money`.

### Task 7: Camera, renderer and development page

**Files:**
- Create: `src/render/camera.js`, `src/render/renderer.js`
- Modify: `src/main.js`, `index.html`, `styles.css`
- Test: `tests/camera.test.js`

**Interfaces:**
- Consumes: `Level`, `Sim`, `Frame.worldToPicture`, `CONFIG`, `vendor/pixi.min.mjs` (PixiJS 8.23.0; check its API in the PixiJS 8 documentation before use, not from memory).
- Produces (pure, `camera.js`): `makeCamera(viewW, viewH, areaSize) -> { x, y, ppm, fit(), panBy(dxPx, dyPx), zoomAt(factor, sx, sy), worldToScreen(x, y) -> {sx, sy}, screenToWorld(sx, sy) -> {x, y}, resize(w, h) }`. `ppm` is screen pixels per metre, limited to between the fit-whole-area value (`min(viewW, viewH) / areaSize`) and 40. On an axis where the view is larger than the play area, the area is centered; otherwise the view never shows beyond the play area. `makeStepper(config) -> { advance(elapsedMs, speed: 1 | 2) -> number }` returns how many simulation steps to run this frame. It carries leftover time to the next call, so a 120-frames-per-second screen runs the game at the same speed as a 60 one. It returns at most `MAX_STEPS_PER_FRAME * speed` and discards the backlog when it hits that limit.
- Produces (`renderer.js`): `createRenderer(canvas, level, pictureUrl | null) -> Promise<{ draw(sim, camera), resize(), destroy() }>`.

Drawing, placeholder art only (plain shapes; the look is decided later by the owner):
- Background: the picture, or when `pictureUrl` is `null` or fails to load, a plain map (dark ground, streets drawn at their `halfWidth`, building outlines).
- Lanes tinted faintly; positions as rings; the base as a marker.
- Zombies as dots sized `ZOMBIE_RADIUS * ZOMBIE_SCALE` metres, never smaller than `MIN_DRAWN_PX` on screen, colored by type, drawn through a batched particle container so 1,000 cost one draw call.
- Blood: on each `kill` event, a dark red splat is drawn once into one persistent texture covering the play area (2048 px), never as a retained object.
- Fires as flickering orange discs; shots as brief lines; buildings tinted by stage (1 darkened, 2 orange flicker, 3 black) inside their outline.
- Renderer resolution is `min(devicePixelRatio, 2)`.

Development page (`main.js`): loads `tests/fixtures/grid-portland.json` and `assets/dev/grid-portland.jpg`, generates the level with the tap at the center, and runs the loop. Controls: drag to pan, pinch or wheel to zoom, tap a position to build (cycles rifle, machine gun, molotov, sell), buttons for Next wave, 1x/2x and Pause, and a text line with base health, money and wave. `?fixture=suburb-plano` loads the other sample with the plain map.

- [ ] **Step 1: Write the failing tests** (`tests/camera.test.js`)

```js
const c = makeCamera(390, 844, 600); c.fit(); near(c.ppm, 390 / 600, 1e-9);
near((({ sx, sy }) => c.screenToWorld(sx, sy))(c.worldToScreen(120, -45)), { x: 120, y: -45 }, 1e-6);
c.zoomAt(1000, 195, 422); assert.equal(c.ppm, 40);                       // capped
const w = c.screenToWorld(100, 100); c.zoomAt(0.5, 100, 100); near(c.screenToWorld(100, 100), w, 1e-6);   // zooms about the finger
c.panBy(1e6, 1e6); assert.ok(c.screenToWorld(0, 0).x >= -300 - 1e-6 && c.screenToWorld(0, 0).y >= -300 - 1e-6);
// Review Focus 5
let st = makeStepper(CONFIG); let sum = 0; for (let k = 0; k < 60; k++) sum += st.advance(1000 / 60, 1); assert.ok(sum === 60 || sum === 59);
st = makeStepper(CONFIG); sum = 0; for (let k = 0; k < 120; k++) sum += st.advance(1000 / 120, 1); assert.ok(sum === 60 || sum === 59);   // 120 Hz screen, same game speed
st = makeStepper(CONFIG); sum = 0; for (let k = 0; k < 60; k++) sum += st.advance(1000 / 60, 2); assert.ok(sum === 120 || sum === 119);
st = makeStepper(CONFIG); assert.equal(st.advance(5 * 60 * 1000, 1), 5); assert.ok(st.advance(1000 / 60, 1) <= 1);   // backlog dropped
assert.equal(makeStepper(CONFIG).advance(5 * 60 * 1000, 2), 10);
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement `camera.js`; run the tests and confirm they pass.**
- [ ] **Step 4: Implement `renderer.js` and `main.js`.**
- [ ] **Step 5: Browser check.** Serve the repo and open `http://localhost:8000/`. Passing means: the Portland picture fills the view with lanes on the streets (not offset), Next wave sends dots down the streets toward the base, a built rifle kills them and leaves splats that stay, a molotov leaves a fire and tints a nearby building, pinch or wheel zoom holds the point under the pointer, and the browser console has no errors. Repeat with `?fixture=suburb-plano` (plain map).
- [ ] **Step 6: Commit** `feat: renderer, camera and development page`.

### Task 8: Stress mode and frame-rate readout

**Files:**
- Modify: `src/main.js`, `README.md`

**Interfaces:**
- Consumes: `Sim.spawn`, `Sim.build`, renderer, camera.

Behavior:
- `?stress=1`: base health is not reduced; every position gets a defense (cycling the three types); the page keeps `MAX_ZOMBIES` zombies alive by spawning replacements at random distances along random lanes each step, using a fixed seed; `?n=500` changes the count; `?scale=3` sets `ZOMBIE_SCALE`.
- A readout in the top corner shows average frames per second and the slowest 1% over the last five seconds, the live zombie count, and the canvas resolution.
- `README.md` gains a short "Development" section: how to run the tests, how to serve the page, and the address parameters above.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run `node --test tests/` and confirm all tests pass.**
- [ ] **Step 3: Browser check.** Open `http://localhost:8000/?stress=1`. Passing means: the readout shows about 1,000 zombies and the page stays responsive while panning and zooming. With the processor slowed four times in the developer tools, record the average and slowest-1% frame rates at `?n=1000`, `?n=500` and `?n=250` in the commit message. These numbers are a report, not a gate: do not rework the renderer to hit a figure.
- [ ] **Step 4: Commit** `feat: stress mode and frame-rate readout`.

After Task 8 the master session reviews the branch, merges to `main`, and the owner checks `https://carpe-canem.github.io/Hometown-Defense/?stress=1` on an iPhone and iPad. The owner's result sets `MAX_ZOMBIES` for this version: 1,000 if it holds, otherwise the largest count that runs smoothly. The renderer is reworked only if even a few hundred do not run smoothly.
