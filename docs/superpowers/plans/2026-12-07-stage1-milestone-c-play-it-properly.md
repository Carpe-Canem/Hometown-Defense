# Hometown Defense Stage 1, Milestone C: Play It Properly — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player can play a whole game on a phone without instructions: a real heads-up display, a build menu, horde markers, a pause menu, an end screen with a score, replay, and a link to copy.

**Architecture:** The rules a screen needs (score, horde grouping, what a menu offers) live in small pure modules under `src/play/`, tested under Node. Each screen is a thin DOM module under `src/ui/` that is handed data and callbacks. `src/game.js` owns the loop and wires them together; it now drains the simulation's events itself and hands them to the renderer. "Play again" destroys the game and starts a new one from the data already loaded.

**Tech Stack:** Plain ES modules, no build step. PixiJS 8.23.0 and Leaflet 1.9.4 as vendored. Node 26 built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-07-hometown-defense-design.md`, sections 5.3, 5.4, 6.1, 8 and 10. Read it first. Earlier plans are beside this one; their Global Constraints still apply except where this plan lifts them.

**Not in this milestone (Milestone D, balance and pacing):** how tough hordes are, money and rewards, how difficulty scales with the place, weapon value, zombies jostling, and fallback positions that start far from the base. Measured on 2026-12-07 with a scripted player: on both sample places a player who simply builds never loses any base health, and both places get the identical wave plan and $600. Do not tune any of that here. The only rule numbers this plan changes are the three zombie speeds below.

## Global Constraints

- No build step, no installed packages, relative paths only, tunable numbers only in `src/config.js`.
- `src/geo.js`, `src/levelgen/`, `src/sim/` and the new `src/play/` use no `window`, `document`, `fetch`, storage or timers.
- **Frozen:** every export of `src/geo.js`, `src/levelgen/`, `src/data/`, `src/share.js`, `src/ui/picker.js` and `src/ui/warning.js`, and every existing `CONFIG` value, except the changes listed in the next section.
- `?fixture=...` and `?stress=1` (with `n` and `scale`) keep working and skip the warning, picker and loading screens. The stress page keeps its frame-rate readout, shows no end screen, and must still hold its frame rate with the new heads-up display and horde markers running. The owner uses it on a phone.
- Every control is at least 44 px in both directions. Nothing sits under the notch or the home indicator (`env(safe-area-inset-*)`). Portrait and landscape both work at 390 x 844 and 844 x 390.
- A tap or drag that starts on a panel or button never reaches the map under it.
- While the warning, picker or loading screen is up, the bars, marks, menus and end screen are not visible or reachable (today the `.menu` rule in `styles.css` hides the old elements by name).
- Placeholder look only: plain panels in the existing style. No art direction, no images except the home-screen icon in Task 8.
- For PixiJS, the clipboard and home-screen behaviour, this plan states the behaviour required and the check. Read the vendored library or the platform documentation for the calls; do not write them from memory.
- Use the map services lightly while developing: use the saved samples (`?fixture=`) for everything except the checks in Task 9 that name a live place.
- If an existing test fails for a reason this plan does not name, stop and report it. Do not change the test.
- Commit after each task on the working branch. Never commit to, merge into or push `main`.

## What this plan changes in frozen code

| Where | Change |
|---|---|
| `CONFIG.ZOMBIE` speeds | walker 1.8 to **5**, runner 4.5 to **10**, brute 1.2 to **3.5** (Task 1). Measured with a scripted player: a wave took 4 to 10 minutes; with these it takes about 2 on the Portland sample and 3 to 4 on the Plano one |
| `CONFIG.ZOMBIE` | each type gains `radius` in metres: walker 0.25, runner 0.25, brute 0.45. `CONFIG.ZOMBIE_RADIUS` is removed. Both in Task 3, together with the renderer change that reads them |
| `tests/sim-core.test.js` line 19 | the two `1.8` become `5`. No other existing assertion changes in Task 1 |
| `src/sim/sim.js` | new `canStartNextWave()`, `state.wavesCleared`, `state.kills`, exports `upgradeCost` and `sellValue`; `startNextWave()` may now succeed during a wave (Task 1) |
| `src/render/renderer.js` | `draw(sim, camera, events, mark)` no longer drains events; new `hasPicture` (Task 3) |
| `src/render/camera.js` | new `camera.cover(x, y)` (Task 3) |
| `src/game.js`, `src/main.js`, `index.html`, `styles.css` | rewritten around the new screens |
| `src/ui/loading.js` | picture time limit; empty answers not kept (Task 8) |

## New config values

| Key | Value |
|---|---|
| `SPEEDS` | `[1, 2, 3]` |
| `SCORE` | `{ win: 5000, perHealth: 50, perDollar: 1, perSecond: 2, timeCap: 3000, perWaveLost: 200 }` |
| `HORDE_GAP` | 30 (metres along a lane that separate two hordes) |
| `HORDE_MARK_MAX` | 12 |
| `HORDE_EVERY_MS` | 250 |
| `HORDE_MARK_BELOW_PX` | 3 (on-screen marks show while a walker is drawn smaller than this radius) |
| `MARK_INSET_PX` | 28 |
| `TOAST_MS` | 2500 |
| `NOTICE_MS` | 6000 |
| `PICTURE_TIMEOUT_MS` | 20000 |
| `CACHE_MAX_SCORES` | 50 |
| `STORAGE_KEYS.scores` | `'hd.scores'` |
| `RENDER.rangeRing` | `{ color: 0xffffff, alpha: 0.5, widthPx: 1.5 }` |
| `RENDER.selected` | `{ color: 0xffe14a, widthPx: 2.5 }` |

## File Structure

| File | Responsibility |
|---|---|
| `src/play/score.js` | Score of a finished game; best score per place |
| `src/play/hordes.js` | Group live zombies into hordes; place a mark on screen or on its edge |
| `src/play/menu.js` | What the build menu offers for a position, with names and costs |
| `src/play/clock.js` | Game seconds to `m:ss` |
| `src/ui/hud.js` | Top bar, bottom bar, toast |
| `src/ui/buildmenu.js` | Build / upgrade / sell sheet |
| `src/ui/hordemarks.js` | Horde marks and edge pointers |
| `src/ui/pausemenu.js` | Pause menu with leave-game confirmation |
| `src/ui/endscreen.js` | Win or loss screen |
| `src/ui/copylink.js` | Copy a link, with a fallback |
| `manifest.webmanifest`, `assets/icon-180.png`, `assets/icon-192.png`, `assets/icon-512.png`, `tools/make-icons.mjs` | Home-screen name and placeholder icon |

## Review Focus

1. **Money changes while a menu is open** (kills pay out mid-wave; another build spends it). Expected: buttons enable and disable as money changes; a press on something no longer affordable does nothing but show "Not enough money". Tests in Task 2 (model) and Task 1 (the simulation refuses).
2. **The game ends while a menu is open** (build menu or pause menu). Expected: the menu closes and the end screen shows once. Browser check in Task 9.
3. **Calling the next wave early near the horde limit.** Expected: refused while the zombies alive plus the next wave would exceed `MAX_ZOMBIES`; the button is disabled, not silently ignored. Test in Task 1.
4. **The clipboard is missing or refuses** (older Safari, a page not served over https, permission denied). Expected: the link is shown in a field, already selected, so it can be copied by hand. Test in Task 2, browser check in Task 9.
5. **Storage is full or forbidden.** Expected: the best score is simply not kept; the end screen still shows this game's score. Test in Task 2.
6. **One zombie, or thirty small hordes.** Expected: a lone zombie is a horde of 1; never more than `HORDE_MARK_MAX` marks, largest hordes first. Test in Task 2.
7. **The phone is rotated with a menu open.** Expected: nothing is cut off, the map keeps the same center. Browser check in Task 9.

---

### Task 1: Simulation: faster zombies, early waves, counters

**Files:**
- Modify: `src/config.js` (the three speeds only), `src/sim/sim.js`, `tests/sim-core.test.js` (line 19 only, plus new tests), `tests/sim-defenses.test.js` (new tests only)

**Interfaces:**
- Produces:
  - `sim.canStartNextWave(): boolean`
  - `sim.startNextWave(): boolean` (same name; succeeds exactly when `canStartNextWave()` is true)
  - `state.wavesCleared: number`, `state.kills: number`
  - `export function upgradeCost(defense, config): number | null` (null at the top level)
  - `export function sellValue(defense, config): number`
  - event `{ kind: 'waveCleared', wave, early }`

**Rules for an early wave (call):**
- `canStartNextWave()` is true when there is no result, a wave remains, and either no wave is active, or every group of the active wave has finished arriving **and** `state.aliveCount` plus the next wave's total count is at most `config.MAX_ZOMBIES`.
- Starting a wave while one is active pays that wave's bonus at once, adds one to `wavesCleared`, and emits `waveCleared` with `early: true`. The new wave then becomes the active one.
- A wave cleared the ordinary way emits `early: false`. The game is won when the last wave has finished arriving and no zombie is alive, as now.

- [ ] **Step 1: Write the failing tests**

```js
// tests/sim-core.test.js — change line 19 only:
assert.ok(sim.state.z.speed[i] >= 5 * 0.85 - 1e-6 && sim.state.z.speed[i] <= 5 * 1.15 + 1e-6);

// new, using the file's `L` (300 m lane; each wave: 5 walkers every 0.5 s from 0, 2 runners every 1 s from 1 s)
test('the next wave can be called once the current one has arrived', () => {
  const sim = createSim(L, CONFIG);
  assert.equal(sim.canStartNextWave(), true);
  sim.startNextWave();
  steps(sim, 60);                                  // still arriving
  assert.equal(sim.canStartNextWave(), false);
  assert.equal(sim.startNextWave(), false);
  steps(sim, 120);                                 // all 7 have arrived, none has reached the base
  assert.equal(sim.state.aliveCount, 7);
  assert.equal(sim.canStartNextWave(), true);
  sim.drainEvents();
  assert.equal(sim.startNextWave(), true);
  assert.equal(sim.state.wave, 2);
  assert.equal(sim.state.wavesCleared, 1);
  assert.equal(sim.state.money, 300 + CONFIG.WAVE_BONUS);
  assert.deepEqual(sim.drainEvents().filter((e) => e.kind === 'waveCleared'), [{ kind: 'waveCleared', wave: 1, early: true }]);
});

// Review Focus 3
test('an early wave is refused when it would pass the horde limit', () => {
  const config = { ...CONFIG, MAX_ZOMBIES: 13 };  // 7 alive + 7 more = 14
  const sim = createSim(L, config);
  sim.startNextWave();
  steps(sim, 180);
  assert.equal(sim.canStartNextWave(), false);
  assert.equal(sim.startNextWave(), false);
  assert.equal(sim.state.wave, 1);
});

test('waves cleared and kills are counted; an ordinary clear is not early', () => {
  // the two-wave, one-walker, 1 m lane level from 'clearing waves pays a bonus'
  // after wave 1: wavesCleared 1, event { kind: 'waveCleared', wave: 1, early: false }
  // after wave 2: result 'won', wavesCleared 2, kills 0 (both walkers reached the base)
});

test('calling the last wave early still needs every zombie dead to win', () => {
  // a level with two of those waves on the 300 m lane; start 1, step 180, start 2, step 180: result is null, wavesCleared is 1, 14 alive
});

// tests/sim-defenses.test.js
test('upgrade cost and sell value', () => {
  assert.equal(upgradeCost({ type: 'mg', level: 1 }, CONFIG), 250);
  assert.equal(upgradeCost({ type: 'mg', level: 2 }, CONFIG), 500);
  assert.equal(upgradeCost({ type: 'mg', level: 3 }, CONFIG), null);
  assert.equal(sellValue({ spent: 400 }, CONFIG), 240);
});
// and: a rifle kill adds one to state.kills; a zombie reaching the base does not
```

- [ ] **Step 2: Run `node --test tests/` and confirm the new tests fail and only they fail.**
- [ ] **Step 3: Implement.** `upgrade` and `sell` inside the simulation use `upgradeCost` and `sellValue`, so the menu and the rules cannot disagree.
- [ ] **Step 4: Run and confirm all tests pass.**
- [ ] **Step 5: Commit** `feat: faster zombies, early waves and game counters`.

### Task 2: Pure play helpers

**Files:**
- Create: `src/play/score.js`, `src/play/hordes.js`, `src/play/menu.js`, `src/play/clock.js`, `src/ui/copylink.js` (its one pure function; the module must load under Node, so it touches `document` only inside functions), `tests/score.test.js`, `tests/hordes.test.js`, `tests/menu.test.js`, `tests/copylink.test.js`
- Modify: `src/config.js` (the new values)

**Interfaces:**
- Produces:
  - `scoreOf({ result, baseHealth, money, steps, wavesCleared }, config): number`
  - `recordScore(cache, placeId, score): { best: number, isBest: boolean }` where `cache` has `get(id)` and `put(id, value)` as `makeCache` returns; `placeId` is `placeKey(place, config)`
  - `findHordes(state, lanes, config): Array<{ laneId, count, x, y }>` largest first, at most `HORDE_MARK_MAX`
  - `edgeMark(sx, sy, box): { x, y, off: boolean, angle: number }` with `box = { left, top, right, bottom }` in screen pixels
  - `menuFor(defense, money, config)`: see below
  - `clock(seconds): string`
  - `copyText(text, clipboard): Promise<boolean>`

**Rules:**
- Score, won: `win + perHealth x baseHealth + perDollar x money - min(timeCap, round(perSecond x steps x STEP))`. Lost: `perWaveLost x wavesCleared`. Time is simulation steps, so the speed button cannot change a score.
- `recordScore` keeps the higher of the stored and the new score. `isBest` is true when the new score is higher than the stored one, or nothing was stored.
- A horde is the live zombies on one lane whose distances along it (`z.s`) form a run with no gap larger than `HORDE_GAP`. Its `x, y` is the position of the middle member of that run (index `floor(count / 2)` after sorting by `z.s`). `laneId` is `lanes[z.lane[i]].id`.
- `edgeMark`: inside the box, the point itself with `off: false` and `angle: 0`. Outside, the point clamped to the box with `off: true` and `angle` the direction in radians from the clamped point to the real one (`Math.atan2(dy, dx)`).
- `menuFor(null, money, config)` returns `{ kind: 'build', options }`, one option per defense in the order rifle, mg, molotov: `{ type, name, note, cost, can }`. Names and notes, exactly: `Rifleman` / `Long range. Slow, hits hard.`; `Machine gun` / `Medium range. Rapid fire.`; `Molotov` / `Short range. Sets the street on fire.`
- `menuFor(defense, money, config)` returns `{ kind: 'defense', type, name, level, maxLevel, range, upgrade, sell }` where `upgrade` is `null` at the top level, otherwise `{ cost, can }`, and `sell` is `sellValue(defense, config)`.
- `copyText` resolves `true` after `clipboard.writeText(text)` succeeds, `false` if `clipboard` is missing, has no `writeText`, or it rejects or throws.

- [ ] **Step 1: Write the failing tests**

```js
// score.test.js
const S = (o) => scoreOf({ result: 'won', baseHealth: 100, money: 250, steps: 36000, wavesCleared: 10, ...o }, CONFIG);
assert.equal(S({}), 9050);                               // 5000 + 5000 + 250 - 1200
assert.equal(S({ steps: 60 * 3600 }), 7250);             // time penalty capped at 3000
assert.equal(S({ baseHealth: 1, money: 0, steps: 60 * 3600 }), 2050);
assert.equal(S({ result: 'lost', wavesCleared: 3 }), 600);
assert.ok(S({ result: 'lost', wavesCleared: 9 }) < S({ baseHealth: 1, money: 0, steps: 60 * 3600 }));  // a loss never beats a win
const cache = makeCache(mem(), CONFIG.STORAGE_KEYS.scores, CONFIG.CACHE_MAX_SCORES);
assert.deepEqual(recordScore(cache, 'a', 500), { best: 500, isBest: true });
assert.deepEqual(recordScore(cache, 'a', 400), { best: 500, isBest: false });
assert.deepEqual(recordScore(cache, 'a', 900), { best: 900, isBest: true });
assert.deepEqual(recordScore(cache, 'b', 0), { best: 0, isBest: true });
// Review Focus 5
const broken = makeCache({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } }, 'k', 5);
assert.deepEqual(recordScore(broken, 'a', 700), { best: 700, isBest: true });
assert.deepEqual([clock(0), clock(59.9), clock(60), clock(754)], ['0:00', '0:59', '1:00', '12:34']);

// hordes.test.js — a simulation on two straight 600 m lanes (ids 7 and 9), zombies placed with sim.spawn(type, laneId, s)
// lane 7 at s = 10, 20, 35, 100, 110; lane 9 at s = 50
// -> [{ laneId: 7, count: 3 }, { laneId: 7, count: 2 }, { laneId: 9, count: 1 }]   (Review Focus 6: a lone zombie)
// the first horde's x, y equals the zombie at s = 20
// 30 lone zombies 40 m apart across lanes -> exactly HORDE_MARK_MAX hordes
// no zombies -> []
const box = { left: 28, top: 60, right: 362, bottom: 760 };
assert.deepEqual(edgeMark(100, 200, box), { x: 100, y: 200, off: false, angle: 0 });
assert.deepEqual(edgeMark(500, 200, box), { x: 362, y: 200, off: true, angle: 0 });
near(edgeMark(100, -40, box), { x: 100, y: 60, angle: -Math.PI / 2 }, 1e-9);
near(edgeMark(-72, 860, box), { x: 28, y: 760, angle: Math.atan2(100, -100) }, 1e-9);

// menu.test.js
let m = menuFor(null, 180, CONFIG);
assert.deepEqual(m.options.map((o) => [o.type, o.name, o.cost, o.can]),
  [['rifle', 'Rifleman', 100, true], ['mg', 'Machine gun', 250, false], ['molotov', 'Molotov', 175, true]]);
assert.equal(m.options[2].note, 'Short range. Sets the street on fire.');
m = menuFor({ type: 'rifle', level: 1, spent: 100 }, 99, CONFIG);       // Review Focus 1
assert.deepEqual({ ...m }, { kind: 'defense', type: 'rifle', name: 'Rifleman', level: 1, maxLevel: 3, range: 90, upgrade: { cost: 100, can: false }, sell: 60 });
assert.equal(menuFor({ type: 'rifle', level: 3, spent: 400 }, 9999, CONFIG).upgrade, null);

// copylink.test.js — Review Focus 4
assert.equal(await copyText('x', { writeText: async () => {} }), true);
assert.equal(await copyText('x', { writeText: async () => { throw new Error('denied'); } }), false);
assert.equal(await copyText('x', { writeText() { throw new Error('sync'); } }), false);
assert.equal(await copyText('x', undefined), false);
assert.equal(await copyText('x', {}), false);
```

- [ ] **Step 2: Run and confirm the new tests fail.**
- [ ] **Step 3: Implement the five modules.** `findHordes` runs four times a second over up to 1,000 zombies: gather the live indices per lane, sort each lane's list by `z.s`, split at the gaps.
- [ ] **Step 4: Run and confirm all tests pass.**
- [ ] **Step 5: Commit** `feat: score, horde grouping and menu rules`.

### Task 3: Renderer and camera

**Files:**
- Modify: `src/render/renderer.js`, `src/render/camera.js`, `src/config.js` (the per-type `radius`, removing `ZOMBIE_RADIUS`, and the two `RENDER` values), `tests/camera.test.js` (new tests only), `src/game.js` (only the lines that call the changed functions, so the page still runs)

**Interfaces:**
- Produces:
  - `renderer.draw(sim, camera, events, mark)`: `events` is the list the caller got from `sim.drainEvents()`; `mark` is `null` or `{ x, y, range }` in world metres
  - `renderer.hasPicture: boolean` (false when no picture was given or it did not load)
  - `camera.cover(x, y)`: the closest zoom at which the play area still fills the view in both directions (`max(w, h) / areaSize`, within the zoom limits), centered on `x, y` as nearly as the edges allow

**Required behaviour:**
- The renderer never calls `sim.drainEvents()`. Kills still paint blood and shots still draw from the events it is handed.
- A brute is drawn larger than a walker: each zombie's radius is its type's `radius` times `ZOMBIE_SCALE`, with the existing `MIN_DRAWN_PX` floor.
- `mark` draws a ring around the marked position in `RENDER.selected` and, when `range` is above zero, a circle of that radius in `RENDER.rangeRing`. Both keep a constant line width on screen at any zoom.
- Nothing is drawn outside the play-area square: building tints, fires, range circles and zombies are cut off at its edge.
- `destroy()` also releases the aerial picture's texture, so starting ten games in a row does not grow memory. Check: start and destroy a `?fixture=grid-portland` game ten times from the console and watch the tab's memory.

- [ ] **Step 1: Write the failing tests**

```js
// camera.test.js
test('cover fills the view and centers on a point', () => {
  const c = makeCamera(390, 844, 600);
  c.cover(0, 0);
  near(c.ppm, 844 / 600, 1e-9);
  near({ x: c.x, y: c.y }, { x: 0, y: 0 }, 1e-9);
  c.cover(290, -290);                                   // near a corner: held inside the area
  const half = 390 / (844 / 600) / 2;
  near({ x: c.x, y: c.y }, { x: 300 - half, y: 0 }, 1e-6);   // the tall axis shows the whole area, so it stays centered
  const wide = makeCamera(844, 390, 600);
  wide.cover(0, 100);
  near(wide.ppm, 844 / 600, 1e-9);
  near(wide.y, 100, 1e-6);
});
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement.** In `src/game.js`, for now, drain the events each frame and pass them with `mark = null`.
- [ ] **Step 4: Run all tests. Browser check with `?fixture=grid-portland` and `?stress=1&n=500`:** blood and shots still appear, brutes (purple) are visibly larger than walkers when zoomed in, nothing is drawn outside the square when zoomed out in portrait, no console errors.
- [ ] **Step 5: Commit** `feat: renderer takes events, marks a position, clips to the play area`.

### Task 4: Heads-up display

**Files:**
- Create: `src/ui/hud.js`
- Modify: `src/game.js`, `index.html`, `styles.css`

**Interfaces:**
- Consumes: `sim.canStartNextWave()`, `CONFIG.SPEEDS`, `camera.cover`.
- Produces: `createHud(root, { onNextWave, onSpeed, onPause }): { update(view), toast(text, ms?), box(), destroy() }`
  - `view = { baseHealth, baseMax, money, wave, waves, alive, canStartWave, speed }`
  - `box()` returns `{ left, top, right, bottom }`: the part of the screen not covered by the bars, inset by `MARK_INSET_PX` (Task 6 uses it)

**Layout (portrait; landscape keeps the same two bars):**

```
+--------------------------------------+
| Base [=======   ] 72   $340      [II]|   top bar
| Wave 3/10 · 214 left                 |
|                                      |
|              (map)                   |
|                                      |
|        Wave 3 cleared  +$100         |   toast, fades after TOAST_MS
| [      Next wave      ]        [2x]  |   bottom bar
+--------------------------------------+
```

**Required behaviour:**
- `index.html` loses `#status` and `#controls`; a `#hud` element holds the new bars. `#readout` stays.
- Base health is a bar and a number. The bar turns from green to red below a third.
- The wave line reads `Wave 0/10` before the first wave, `Wave 3/10 · 214 left` during one.
- "Next wave" reads `Start wave 1` before the first wave. It is disabled whenever `canStartWave` is false. Pressing it calls `onNextWave`.
- The speed button shows the current speed and steps through `SPEEDS` in order, back to the first.
- `[II]` calls `onPause`. Until Task 7 it simply toggles pause and shows `[>]` while paused.
- `update` touches the page only for values that changed since the last call.
- Toasts: one at a time, the newest replaces the one showing. On each `waveCleared` event `src/game.js` shows `Wave N cleared  +$100`, or `Wave N bonus  +$100` when `early` is true (the amount is `WAVE_BONUS`). When the game starts it shows the `notice` passed to `startGame` (the coverage or picture message) for `NOTICE_MS`; if a picture was given but `renderer.hasPicture` is false, it shows the `PICTURE_FAILED` message instead.
- On the stress page the money readout shows `stress test`, as the status line does now.
- The game opens with `camera.cover(level.base.x, level.base.y)`, not the whole-area fit **(call)**: on a portrait phone the fit left the map as a small square.
- The frame-rate readout shows only on the stress page or when the address has `fps=1`.
- The credit line reads `© OpenStreetMap contributors` alone when `renderer.hasPicture` is false, and sits above the bottom bar.

- [ ] **Step 1: Build `src/ui/hud.js` and wire it in `src/game.js`.** Keep the existing tap-to-cycle building for now; show its messages as toasts.
- [ ] **Step 2: Run `node --test tests/`.**
- [ ] **Step 3: Browser check with `?fixture=grid-portland` at 390 x 844 and 844 x 390:** all the behaviour above; a full wave at each speed; the button is disabled while the wave is arriving and enabled once it has; rotating keeps the map center; the bars do not overlap each other or the credit line.
- [ ] **Step 4: Commit** `feat: heads-up display`.

### Task 5: Build menu

**Files:**
- Create: `src/ui/buildmenu.js`
- Modify: `src/game.js`, `styles.css`

**Interfaces:**
- Consumes: `menuFor`, `renderer.draw(..., mark)`, `hud.toast`.
- Produces: `createBuildMenu(root, { onBuild(type), onUpgrade(), onSell(), onClose() }): { show(model), hide(), isOpen(), destroy() }` where `model` is what `menuFor` returns.

**Required behaviour:**
- Tapping a position selects it: the renderer marks it and the menu slides up over the bottom bar. Tapping the map anywhere else, or the menu's close button, deselects. Tapping another position moves the selection.
- An empty position shows the three options, each a button with name, note and cost. An option that cannot be afforded is disabled and its cost is shown in red.
- A position with a defense shows its name and `Level 2 of 3`, an `Upgrade $200` button (or `Top level`), and `Sell +$120`. The marked range circle is the defense's range. For an empty position no range circle is drawn.
- After building, the menu stays open on the new defense. After selling, it shows the build options again.
- `src/game.js` asks `menuFor` again whenever money or the selected defense changes, and calls `show` only when the answer differs (Review Focus 1). When the simulation refuses a build or upgrade, toast `Not enough money`.
- The tap-to-cycle code and its `CYCLE` list are removed from the game. The stress page still arms every position at the start.
- The menu fits at 844 x 390 without covering the top bar. Review Focus 7.

- [ ] **Step 1: Build the menu and wire it.**
- [ ] **Step 2: Run `node --test tests/`.**
- [ ] **Step 3: Browser check with `?fixture=grid-portland`, portrait and landscape:** build each type, upgrade one to the top, sell one; with $50 left every option is disabled, and becomes enabled mid-wave as kills pay out without reopening the menu; dragging the map with the menu open does not build or deselect; a drag that starts on the menu does not pan the map.
- [ ] **Step 4: Commit** `feat: build menu`.

### Task 6: Horde marks

**Files:**
- Create: `src/ui/hordemarks.js`
- Modify: `src/game.js`, `styles.css`

**Interfaces:**
- Consumes: `findHordes`, `edgeMark`, `hud.box()`, `camera.worldToScreen`.
- Produces: `createHordeMarks(root): { update(hordes, camera, box, showOnScreen), destroy() }`

**Required behaviour:**
- `src/game.js` calls `findHordes` every `HORDE_EVERY_MS` and `update` every frame, so marks follow the map while it is dragged.
- A horde off the screen (outside `box`) shows as a small arrow on the edge pointing at it, with its count.
- A horde on the screen shows its count beside it when `showOnScreen` is true: that is, while `ZOMBIE.walker.radius x ZOMBIE_SCALE x camera.ppm` is below `HORDE_MARK_BELOW_PX`. Zoomed in closer than that, the zombies speak for themselves.
- Marks never take taps (`pointer-events: none`) and are reused, not recreated, from frame to frame.
- On the stress page the marks run too, and `?stress=1&n=1000` at four times processor slow-down keeps the frame rate Milestone A reported (60 average). Report the numbers.

- [ ] **Step 1: Build and wire it.**
- [ ] **Step 2: Run `node --test tests/`.**
- [ ] **Step 3: Browser check:** start a wave zoomed in on the base: arrows on the edges point toward each lane's horde and their counts fall as defenses fire; zoom out: counts sit on the hordes; zoom in on a horde: its count disappears and the zombies are visible. Then the stress check above.
- [ ] **Step 4: Commit** `feat: horde marks and edge pointers`.

### Task 7: Pause menu, end screen, score and replay

**Files:**
- Create: `src/ui/pausemenu.js`, `src/ui/endscreen.js`; finish `src/ui/copylink.js`
- Modify: `src/game.js`, `src/main.js`, `styles.css`

**Interfaces:**
- Consumes: `scoreOf`, `recordScore`, `clock`, `copyText`, `makeCache`, `placeKey`, `encodePlace`.
- Produces:
  - `startGame({ osm, center, picture, config, stress, notice, storage, link, onReplay, onNewPlace })`: `link` is the full address of this place or `null`; `onNewPlace` may be absent (sample pages)
  - `showPauseMenu(root, { inGame, link, onResume, onRestart, onNewPlace }): { destroy() }`
  - `showEnd(root, { result, score, best, isBest, stats, link, onReplay, onNewPlace }): { destroy() }` with `stats = { wavesCleared, waves, kills, baseHealth, seconds }`
  - `offerLink(container, link, clipboard): Promise<void>` in `copylink.js`: copies, and shows `Link copied` or the fallback field

**Required behaviour:**
- `[II]` pauses the game and opens the pause menu: `Resume`, `Restart`, `New place`, `Copy link`. `New place` and `Copy link` are absent when their callback or link is absent.
- `Restart` and `New place` during an unfinished game first ask `This game will be lost.` with `Leave` and `Stay`.
- When `state.result` is set: any open menu closes, the score is worked out and recorded for this place, and the end screen shows once (Review Focus 2). Title `You held the line` or `Overrun`. It shows the score, `New best` or `Best here: N`, waves cleared, kills, base health left and game time as `m:ss`, and the buttons `Play again`, `New place`, `Copy link`.
- `Play again` and `Restart` call `onReplay`. In `src/main.js` that destroys the game and starts a new one from the data already loaded, with no request to any map service. The sample pages get `onReplay` too.
- `Copy link` uses `navigator.clipboard`. If that fails, the menu shows the link in a read-only field with its text selected, and `Copy it from here` (Review Focus 4).
- Scores are kept per place under `STORAGE_KEYS.scores`, keyed by `placeKey` of the level's center; the sample pages keep them too. The stress page keeps no scores and shows no end screen.
- The old `New place` button and the old status line are gone.

- [ ] **Step 1: Build the two screens and the flow.**
- [ ] **Step 2: Run `node --test tests/`.**
- [ ] **Step 3: Browser check with `?fixture=grid-portland`:** do nothing and start wave 1: `Overrun`, a score of 0, `New best`; `Play again` starts clean (no blood, no damage, $600, speed 1x, not paused); play again and lose after clearing a wave: the best updates. Open the build menu and let the game end: one end screen, menu gone. Pause, `Restart`, `Stay`, then `Leave`. Start and replay ten times: memory does not climb.
- [ ] **Step 4: Commit** `feat: pause menu, end screen, score and replay`.

### Task 8: Flow and phone fixes

**Files:**
- Create: `manifest.webmanifest`, `tools/make-icons.mjs`, `assets/icon-180.png`, `assets/icon-192.png`, `assets/icon-512.png`
- Modify: `src/main.js`, `src/ui/loading.js`, `tests/loading.test.js` (new tests only), `index.html`, `README.md`

**Required behaviour:**
- **A pasted link:** when the part of the address after `#` changes to a valid place different from the one on screen, the page reloads, so the picker opens there. The game's own address updates must not trigger it.
- **Stale link:** whenever the picker opens without a place to show, the address has no `#p=`.
- **Picture time limit:** a picture that has not loaded after `PICTURE_TIMEOUT_MS` is treated as failed: play starts on the plain map with the `PICTURE_FAILED` message. The limit stops the picture request only. It must never stop or fail the street request, which can legitimately take longer (several map-data servers are tried in turn).
- **Empty answers:** map data with no elements is not kept on the device.
- **Home screen:** the page has a web app manifest (name `Hometown Defense`, short name `Hometown`, standalone display, colors `#111111`) and an Apple touch icon, so "Add to Home Screen" on an iPhone gives a named icon that opens full screen. The icon is a placeholder: the green base diamond on the dark background, drawn by `tools/make-icons.mjs` using only Node's built-in modules. Run it once and commit the three pictures.
- **README:** status line, the new address option `fps=1`, and how to make the icons.

- [ ] **Step 1: Write the failing tests**

```js
// tests/loading.test.js
test('a picture that never arrives is given up on', async () => {
  const config = { ...CONFIG, PICTURE_TIMEOUT_MS: 20 };
  let pictureSignal;
  const r = await loadPlace(place, {
    fetch: okFetch(), storage: mem(), config,
    loadPicture: (url, { signal }) => { pictureSignal = signal; return new Promise(() => {}); },
  });
  assert.equal(r.picture, null);
  assert.equal(r.notice, messageFor('PICTURE_FAILED'));
  assert.equal(pictureSignal.aborted, true);
});

test('the picture limit does not stop slow streets', async () => {
  const config = { ...CONFIG, PICTURE_TIMEOUT_MS: 20 };
  const slow = async () => {
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    return { status: 200, text: async () => JSON.stringify(portland.osm) };
  };
  const r = await loadPlace(place, { fetch: slow, storage: mem(), config, loadPicture: () => new Promise(() => {}) });
  assert.ok(r.osm.elements.length > 0);
  assert.equal(r.picture, null);
  assert.equal(r.notice, messageFor('PICTURE_FAILED'));
});

test('an empty answer is not kept on the device', async () => {
  const storage = mem();
  const empty = () => { const fn = async () => { fn.count++; return { status: 200, text: async () => '{"elements":[]}' }; }; fn.count = 0; return fn; };
  const fetch = empty();
  await load(place, { fetch, storage });
  await load(place, { fetch, storage });
  assert.equal(fetch.count, 2);
});
```

- [ ] **Step 2: Run and confirm the new tests fail.**
- [ ] **Step 3: Implement.** `loadPlace` may take the timer functions as optional arguments, as `fetchStreets` does.
- [ ] **Step 4: Run and confirm all tests pass. Browser check:** with the page open on the picker, change the address to end in `#p=33.01980,-96.69890` and press Enter: the picker reopens there with the base set. The manifest and icons load without errors in the browser's application panel.
- [ ] **Step 5: Commit** `feat: link, loading and home-screen fixes`.

### Task 9: Whole-flow check and report

- [ ] **Step 1: Run `node --test tests/`.** Report the totals.
- [ ] **Step 2: Live flow, once, at 390 x 844:** warning (fresh profile), search `97204`, tap, Start, play wave 1 with two defenses, pause, copy the link, open it in a new tab: the picker shows the same place. `New place`, `Stay`, `Leave`.
- [ ] **Step 3: A place outside the lower 48 by link** (`#p=21.30690,-157.85830`): plain map, the coverage toast, the short credit line.
- [ ] **Step 4: Screens over the game:** with the picker open after `New place`, and with the loading panel up, no bar, mark or menu of the game shows through or can be pressed.
- [ ] **Step 5: Sample pages:** `?fixture=suburb-plano` plays to an end screen with no `New place` and no `Copy link`; `?stress=1&n=1000` shows the readout, the marks and no end screen.
- [ ] **Step 6: Landscape 844 x 390:** build menu, pause menu and end screen all fit. Rotate with each open (Review Focus 7).
- [ ] **Step 7: Clipboard refused** (block clipboard permission for the page, or call the fallback path): the field appears with the link selected.
- [ ] **Step 8: No console errors in any step.** Write the report: test totals, each check and what was seen, frame-rate numbers from Task 6, every deviation from this plan, every decision this plan left open, and what could not be verified (iPhone and iPad, real touch, "Add to Home Screen").

After Task 9 the master session reviews the branch and merges to `main`. The owner then checks on an iPhone: a full game, the build menu under a thumb, the 3x speed and `?stress=1` with the marks running, and "Add to Home Screen".
