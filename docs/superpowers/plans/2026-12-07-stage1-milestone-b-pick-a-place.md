# Hometown Defense Stage 1, Milestone B: Pick a Place — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The player opens the site, picks any place on a map, and plays the existing game on that place's real streets, buildings and aerial picture.

**Architecture:** Small data modules (map-data request, address search, device cache, sharing link) take their network and storage dependencies as arguments, so they are tested under Node with fakes. Screens (warning, picker, loading) are plain DOM modules. The game loop from `src/main.js` moves into `src/game.js` unchanged in behavior, and `src/main.js` becomes the flow between screens.

**Tech Stack:** Plain ES modules, no build step. Leaflet 1.9.4 for the picker only (`vendor/leaflet-src.esm.js`, `vendor/leaflet.css`, provided by the master session). PixiJS 8.23.0 as before. Node 26 built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-07-hometown-defense-design.md`, sections 5.1, 5.2, 7.1, 7.5, 8 and 9.1. Read it first. Milestone A's plan is at `docs/superpowers/plans/2026-12-07-stage1-milestone-a-core.md`; its Global Constraints still apply.

**Not in this milestone (Milestone C):** the build menu, full heads-up display, horde markers, end screens and score, "copy link" button, home-screen icon, and changes to game rules or balance. The tap-to-cycle controls from Milestone A stay as they are.

## Global Constraints

- Everything in Milestone A's Global Constraints, including: no build step, no installed packages, relative paths only, tunable numbers only in `src/config.js`, and `src/levelgen/` and `src/sim/` stay free of browser code.
- New modules under `src/data/` and `src/share.js` use no `window`, `document`, `fetch`, `localStorage` or timers directly. Each receives what it needs as arguments (`fetch`, `storage`, `now`, `wait`).
- Do not change any existing export's name or shape in `src/geo.js`, `src/levelgen/`, `src/sim/` or `src/render/`. Do not change game rules or `CONFIG` values from Milestone A.
- `?fixture=...` and `?stress=1` (with `n` and `scale`) must keep working exactly as now and skip every new screen. The owner uses the stress address on a phone.
- Location is requested only when the player presses the location button. Address search runs only on submit, never while typing, and never more often than once a second.
- The page makes no request to a map service until the player has passed the warning screen.
- Use the map services lightly while developing: no loops, no automated repetition. Use the saved samples wherever a live request is not the thing being checked.
- Placeholder look only: plain panels and buttons in the existing style. No art direction.
- Commit after each task on the working branch. Never commit to, merge into or push `main`.

## New config values (added to `CONFIG`)

| Key | Value |
|---|---|
| `OVERPASS_ENDPOINTS` | `['https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter']` |
| `OVERPASS_TIMEOUT_MS` | 12000 (per server) |
| `NOMINATIM_URL` | `https://nominatim.openstreetmap.org/search` |
| `NOMINATIM_MIN_INTERVAL_MS` | 1000 |
| `CACHE_MAX_PLACES` | 4 |
| `PICTURE_PX` | 1536 |
| `BLANK_MAX` | 8 (a picture whose every sampled color channel is at or below this is "no coverage") |
| `SHARE_DECIMALS` | 5 |
| `PICKER` | `{ startCenter: [39.5, -98.35], startZoom: 4, placeZoom: 17, maxZoom: 19, tileMaxNativeZoom: 16, satellite: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', streets: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}' }` |
| `STORAGE_KEYS` | `{ adult: 'hd.adult', lastView: 'hd.lastView', places: 'hd.places', searches: 'hd.searches' }` |

Both tile services were checked on 2026-12-07: they answer at zoom 16 and not beyond, need no key, and are US government public domain. The address search was checked the same day: `?q=97204&format=jsonv2&limit=1&countrycodes=us` returns a list whose first item has string fields `lat`, `lon` and `display_name`.

## File Structure

| File | Responsibility |
|---|---|
| `src/share.js` | Place to address fragment and back |
| `src/data/cache.js` | Small least-recently-used store over a `localStorage`-like object |
| `src/data/overpass.js` | Query text, request with server rotation, response checks, slimming |
| `src/data/geocode.js` | Address search with spacing and caching |
| `src/data/picture.js` | Blank-picture check (pure) and picture loading (browser) |
| `src/messages.js` | Every player-facing message for failures, in one place |
| `src/ui/warning.js`, `src/ui/picker.js`, `src/ui/loading.js` | The three new screens |
| `src/game.js` | The game loop and input, moved out of `src/main.js` |
| `src/main.js` | Flow between screens; development addresses |
| `vendor/leaflet-src.esm.js`, `vendor/leaflet.css`, `vendor/LEAFLET-LICENSE.txt` | Provided; do not modify |

## Review Focus

1. **A map-data server answers 200 with something that is not usable:** an HTML error page, or JSON carrying a `remark` (a server-side timeout) with no elements. Expected: treated as a failure and the next server is tried. Test in Task 2.
2. **Storage is full or forbidden** (Safari private browsing throws on write). Expected: nothing crashes, the game still plays, the item is simply not kept. Test in Task 1.
3. **A shared link with a broken or out-of-range place** (`#p=abc`, latitude 999). Expected: ignored; the picker opens normally. Test in Task 1.
4. **The player changes their mind mid-load:** presses Start, goes back, picks another place. Expected: the first load is cancelled and can never start a game. Test in Task 2 (cancellation) and browser check in Task 6.
5. **A place with no coverage or no streets** (outside the lower 48, open water). Expected: no streets gives the spec's message and returns to the picker with the map where it was; a blank picture gives the coverage message and play continues on the plain map. Tests in Task 3 and browser check in Task 6.

---

### Task 1: Sharing link and device cache

**Files:**
- Create: `src/share.js`, `src/data/cache.js`
- Modify: `src/config.js`
- Test: `tests/share.test.js`, `tests/cache.test.js`

**Interfaces:**
- Produces: `encodePlace(place: {lat, lon}, config) -> string` (for example `'#p=45.51900,-122.67900'`). `decodePlace(hash: string, config) -> {lat, lon} | null`.
- Produces: `placeKey(place: {lat, lon}, config) -> string` (the same rounded text without `#p=`), used as a cache key.
- Produces: `makeCache(storage, key: string, max: number) -> { get(id: string) -> any | null, put(id: string, value: any) -> boolean }`. One JSON list under `key`, most recently used first, at most `max` items. `get` moves the item to the front. `storage` is anything with `getItem` and `setItem`.

- [ ] **Step 1: Write the failing tests**

```js
// share.test.js
assert.equal(encodePlace({ lat: 45.519, lon: -122.679 }, CONFIG), '#p=45.51900,-122.67900');
assert.deepEqual(decodePlace('#p=45.51900,-122.67900', CONFIG), { lat: 45.519, lon: -122.679 });
assert.deepEqual(decodePlace(encodePlace({ lat: 33.0500049, lon: -96.7500049 }, CONFIG), CONFIG), { lat: 33.05, lon: -96.75 });
// Review Focus 3
for (const bad of ['', '#', '#p=', '#p=abc', '#p=45.5', '#p=999,10', '#p=45,-181', '#p=45,10,3', '#x=45,10', '#p=NaN,NaN', '#p=1e3,5'])
  assert.equal(decodePlace(bad, CONFIG), null, bad);
assert.equal(placeKey({ lat: 45.5190004, lon: -122.6790004 }, CONFIG), '45.51900,-122.67900');

// cache.test.js
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, v); } }; };
let c = makeCache(mem(), 'k', 2);
assert.equal(c.get('a'), null);
assert.equal(c.put('a', { n: 1 }), true); c.put('b', { n: 2 }); assert.deepEqual(c.get('a'), { n: 1 });
c.put('c', { n: 3 });                                   // 'b' is now the least recently used
assert.equal(c.get('b'), null); assert.deepEqual(c.get('a'), { n: 1 }); assert.deepEqual(c.get('c'), { n: 3 });
c.put('a', { n: 9 }); assert.deepEqual(c.get('a'), { n: 9 });   // replace, not duplicate
// Review Focus 2: storage that throws, and storage holding rubbish
const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
c = makeCache(broken, 'k', 2); assert.equal(c.put('a', 1), false); assert.equal(c.get('a'), null);
const junk = mem(); junk.setItem('k', '{not json'); c = makeCache(junk, 'k', 2); assert.equal(c.get('a'), null); assert.equal(c.put('a', 1), true);
// a write that fails for size drops the oldest item and tries again
const small = (() => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (v.length > 60) throw new Error('quota'); m.set(k, v); } }; })();
c = makeCache(small, 'k', 5); c.put('a', 'x'.repeat(20)); assert.equal(c.put('b', 'y'.repeat(20)), true); assert.equal(c.get('a'), null); assert.equal(c.get('b'), 'y'.repeat(20));
```

- [ ] **Step 2: Run `node --test tests/` and confirm the new tests fail.**
- [ ] **Step 3: Implement both modules and add the new config values from the table above.** `decodePlace` accepts only plain decimal numbers (optional minus, digits, optional fraction), latitude within ±90 and longitude within ±180.
- [ ] **Step 4: Run and confirm all tests pass.**
- [ ] **Step 5: Commit** `feat: sharing link and device cache`.

### Task 2: Map-data request

**Files:**
- Create: `src/data/overpass.js`
- Test: `tests/overpass.test.js`

**Interfaces:**
- Consumes: `Frame` (`toLatLon`, `size`), `CONFIG`.
- Produces: `buildQuery(frame: Frame, config) -> string`. Exactly the form used to capture the samples: `[out:json][timeout:25];(way["highway"~"^(K)$"](S,W,N,E);way["building"](S,W,N,E););out body geom;` where `K` is the keys of `CONFIG.ROAD` joined with `|`, and `S,W,N,E` are the play area's south, west, north and east edges in degrees with six decimals.
- Produces: `slim(osm) -> {elements}` keeping, for each way with a `highway` or `building` tag and a `geometry`, only `type`, `id`, `nodes`, `geometry` (each point `{lat, lon}`) and `tags` reduced to `highway` and `building`.
- Produces: `fetchStreets(frame, { fetch, config, signal? }) -> Promise<{elements}>` (already slimmed). Tries `config.OVERPASS_ENDPOINTS` in order with a POST whose body is `data=` plus the URL-encoded query. A server has failed when the request throws, takes longer than `OVERPASS_TIMEOUT_MS`, answers with a status other than 200, answers with a body that is not JSON, or answers with JSON that has no `elements` list or has a `remark` and no elements. When every server has failed it rejects with an `Error` whose `code` is `'MAP_DATA_UNAVAILABLE'`. If `signal` aborts, it rejects with an error whose `name` is `'AbortError'` and tries no further server.

- [ ] **Step 1: Write the failing tests**

```js
const f = makeFrame({ lat: 45.519, lon: -122.679 }, 600);
const q = buildQuery(f, CONFIG);
assert.match(q, /^\[out:json\]\[timeout:25\];\(way\["highway"~"\^\(motorway\|/); assert.match(q, /way\["building"\]\(45\.5163\d\d,-122\.6828\d\d,45\.5216\d\d,-122\.6751\d\d\);\);out body geom;$/);
// the saved sample's elements pass through slim with their geometry intact and only two tag keys at most
const s = slim(portland.osm); assert.equal(s.elements.length, portland.osm.elements.length);
assert.ok(s.elements.every(e => Object.keys(e).sort().join() === 'geometry,id,nodes,tags,type' && Object.keys(e.tags).every(k => k === 'highway' || k === 'building')));
assert.deepEqual(generateLevel(s, portland.center, { x: 0, y: 0 }, CONFIG), generateLevel(portland.osm, portland.center, { x: 0, y: 0 }, CONFIG));
assert.ok(JSON.stringify(s).length < JSON.stringify(portland.osm).length);
// rotation: a fake fetch that answers per server
const ok = { status: 200, text: async () => JSON.stringify({ elements: portland.osm.elements.slice(0, 3) }) };
const seq = (...answers) => { const calls = []; const fn = async (url, init) => { calls.push({ url, init }); const a = answers[calls.length - 1]; if (a instanceof Error) throw a; return a; }; fn.calls = calls; return fn; };
let ff = seq(ok); let r = await fetchStreets(f, { fetch: ff, config: CONFIG }); assert.equal(r.elements.length, 3); assert.equal(ff.calls.length, 1);
assert.equal(ff.calls[0].url, CONFIG.OVERPASS_ENDPOINTS[0]); assert.equal(ff.calls[0].init.method, 'POST'); assert.ok(ff.calls[0].init.body.startsWith('data=%5Bout%3Ajson%5D'));
// Review Focus 1: each kind of unusable answer moves on to the next server
ff = seq({ status: 502, text: async () => 'busy' }, { status: 200, text: async () => '<html>error</html>' }, { status: 200, text: async () => JSON.stringify({ remark: 'runtime error: Query timed out', elements: [] }) }, ok);
r = await fetchStreets(f, { fetch: ff, config: CONFIG }); assert.equal(ff.calls.length, 4); assert.equal(r.elements.length, 3);
// an empty area is a valid answer, not a failure
ff = seq({ status: 200, text: async () => JSON.stringify({ elements: [] }) }); assert.deepEqual(await fetchStreets(f, { fetch: ff, config: CONFIG }), { elements: [] }); assert.equal(ff.calls.length, 1);
// all fail
ff = seq(new Error('net'), new Error('net'), new Error('net'), new Error('net'));
await assert.rejects(fetchStreets(f, { fetch: ff, config: CONFIG }), e => e.code === 'MAP_DATA_UNAVAILABLE'); assert.equal(ff.calls.length, 4);
// Review Focus 4: cancelled
const ac = new AbortController(); ac.abort(); ff = seq(ok, ok);
await assert.rejects(fetchStreets(f, { fetch: ff, config: CONFIG, signal: ac.signal }), e => e.name === 'AbortError'); assert.equal(ff.calls.length, 0);
// slow server: with OVERPASS_TIMEOUT_MS set to 20 in a copied config, a fetch that never settles is abandoned and the next server answers
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement.** Per-server timeout through an `AbortController` joined to the caller's `signal`.
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: map-data request with server rotation`.

### Task 3: Address search, picture check and messages

**Files:**
- Create: `src/data/geocode.js`, `src/data/picture.js`, `src/messages.js`
- Test: `tests/geocode.test.js`, `tests/picture.test.js`, `tests/messages.test.js`

**Interfaces:**
- Consumes: `makeCache`, `CONFIG`.
- Produces: `makeGeocoder({ fetch, cache, now, wait, config }) -> { search(text: string) -> Promise<{lat, lon, label} | null> }`. `text` is trimmed and lower-cased for the cache id; an empty text returns `null` without a request. A cached answer returns without a request. Requests are at least `NOMINATIM_MIN_INTERVAL_MS` apart (it calls `wait(ms)` for the remainder). The request is a GET to `NOMINATIM_URL` with `q`, `format=jsonv2`, `limit=1`, `countrycodes=us`. An empty list returns `null` (and is cached). A failed request rejects with an `Error` whose `code` is `'SEARCH_UNAVAILABLE'` and is not cached.
- Produces: `isBlank(rgba: Uint8ClampedArray | number[], config) -> boolean` (true when every red, green and blue value is at or below `BLANK_MAX`). `loadPicture(url, { signal? }) -> Promise<{ image: HTMLImageElement | null, reason: null | 'NO_COVERAGE' | 'PICTURE_FAILED' }>` (browser only): loads with `crossOrigin = 'anonymous'`, retries once on failure, and draws the result to a 16 x 16 canvas to read its pixels. Two failures give `{ image: null, reason: 'PICTURE_FAILED' }`; a picture for which `isBlank` is true gives `{ image: null, reason: 'NO_COVERAGE' }`.
- Produces: `messageFor(code: string) -> string`, exact text:

| Code | Text |
|---|---|
| `NO_STREET_NEAR` | No streets near here. Pick another spot. |
| `TOO_SHORT` | The streets here are too short for a game. Pick another spot. |
| `MAP_DATA_UNAVAILABLE` | The map service is busy. Try again. |
| `NOT_FOUND` | Couldn't find that. Try a zip code or a nearby street. |
| `SEARCH_UNAVAILABLE` | Search isn't available right now. Move the map instead. |
| `LOCATION_UNAVAILABLE` | Location isn't available. Search or move the map instead. |
| `NO_COVERAGE` | Satellite imagery covers the lower 48 United States only. |
| `PICTURE_FAILED` | The satellite picture didn't load. Playing on the plain map. |
| anything else | Something went wrong. Try again. |


- [ ] **Step 1: Write the failing tests**

```js
// geocode.test.js
const hit = { status: 200, json: async () => [{ lat: '45.5189876', lon: '-122.6750367', display_name: '97204, Downtown, Portland' }] };
const setup = (...answers) => { const calls = [], waits = []; let t = 0; const g = makeGeocoder({ fetch: async (url) => { calls.push(url); const a = answers[calls.length - 1]; if (a instanceof Error) throw a; return a; }, cache: makeCache(mem(), 's', 20), now: () => t, wait: async (ms) => { waits.push(ms); t += ms; }, config: CONFIG }); return { g, calls, waits, tick: (ms) => { t += ms; } }; };
let x = setup(hit); assert.deepEqual(await x.g.search('  97204 '), { lat: 45.5189876, lon: -122.6750367, label: '97204, Downtown, Portland' });
const u = new URL(x.calls[0]); assert.equal(u.origin + u.pathname, CONFIG.NOMINATIM_URL); assert.equal(u.searchParams.get('q'), '97204'); assert.equal(u.searchParams.get('format'), 'jsonv2'); assert.equal(u.searchParams.get('limit'), '1'); assert.equal(u.searchParams.get('countrycodes'), 'us');
await x.g.search('97204'); assert.equal(x.calls.length, 1);                       // cached
assert.equal(await x.g.search('   '), null); assert.equal(x.calls.length, 1);    // empty
x = setup(hit, { status: 200, json: async () => [] }); await x.g.search('a'); x.tick(300); assert.equal(await x.g.search('nowhere at all'), null); assert.deepEqual(x.waits, [700]);   // spacing
x = setup(new Error('net'), hit); await assert.rejects(x.g.search('b'), e => e.code === 'SEARCH_UNAVAILABLE'); x.tick(5000); assert.ok(await x.g.search('b'));   // failure not cached
x = setup({ status: 429, json: async () => ({}) }); await assert.rejects(x.g.search('c'), e => e.code === 'SEARCH_UNAVAILABLE');

// picture.test.js
assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 255, 3, 8, 1, 255]), CONFIG), true);
assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 255, 3, 9, 1, 255]), CONFIG), false);
assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 0]), CONFIG), true);        // alpha is ignored

// messages.test.js
assert.equal(messageFor('NO_STREET_NEAR'), 'No streets near here. Pick another spot.');
assert.equal(messageFor('NO_COVERAGE'), 'Satellite imagery covers the lower 48 United States only.');
assert.equal(messageFor('whatever'), 'Something went wrong. Try again.');
for (const code of ['NO_STREET_NEAR', 'TOO_SHORT', 'MAP_DATA_UNAVAILABLE', 'NOT_FOUND', 'SEARCH_UNAVAILABLE', 'LOCATION_UNAVAILABLE', 'NO_COVERAGE', 'PICTURE_FAILED']) assert.notEqual(messageFor(code), messageFor('whatever'));
```
(`mem` is the in-memory storage helper from `tests/cache.test.js`; move it to `tests/helpers/storage.js`.)

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement the three modules.**
- [ ] **Step 4: Run and confirm pass.**
- [ ] **Step 5: Commit** `feat: address search, picture check and messages`.

### Task 4: Move the game into `src/game.js`

**Files:**
- Create: `src/game.js`
- Modify: `src/main.js`, `index.html`, `styles.css`

**Interfaces:**
- Consumes: everything `src/main.js` imports today.
- Produces: `startGame({ osm, center, picture: string | null, config, stress: { on, count, scale } | null, notice?: string, onNewPlace?: () => void }) -> Promise<{ destroy() } | { error: string }>`. It generates the level with the base at the area center; on a level error it resolves to `{ error }` without touching the page. `destroy()` stops the loop, removes every listener and observer it added, and destroys the renderer, so a second game can start on the same canvas. `notice` is shown in the status line until the first wave starts. When `onNewPlace` is given, a "New place" button is shown that calls it.

This task changes no behavior. `picture` is the picture's address, or `null` for the plain map. `src/main.js` keeps reading `?fixture`, `?stress`, `n` and `scale`, fetches the sample, and calls `startGame`. Do not change `createRenderer`.

- [ ] **Step 1: Move the code** (`listen`, `stressTest`, the loop, the status and readout lines, the control buttons) into `src/game.js` behind `startGame`, and reduce `src/main.js` to reading the address and calling it.
- [ ] **Step 2: Run `node --test tests/` and confirm all tests still pass.**
- [ ] **Step 3: Browser check.** `http://localhost:8000/`, `?fixture=suburb-plano` and `?stress=1&n=500` behave exactly as before (picture and lanes, plain map, readout and topped-up horde), with no console errors.
- [ ] **Step 4: Commit** `refactor: move the game loop into game.js`.

### Task 5: Warning and picker screens

**Files:**
- Create: `src/ui/warning.js`, `src/ui/picker.js`
- Modify: `index.html`, `styles.css`

**Interfaces:**
- Consumes: `vendor/leaflet-src.esm.js` (check its real exports before use), `vendor/leaflet.css`, `makeGeocoder`, `makeCache`, `makeFrame`, `encodePlace`, `messageFor`, `CONFIG`.
- Produces: `showWarning(root: HTMLElement, { storage, config }) -> Promise<void>`. Resolves at once if `storage` already holds `STORAGE_KEYS.adult`; otherwise shows the warning and resolves when the player presses Continue, after recording it. Storage that throws is treated as "not yet accepted" and never blocks Continue.
- Produces: `showPicker(root: HTMLElement, { storage, config, initialPlace?: {lat, lon}, message?: string }) -> { result: Promise<{lat, lon}>, destroy() }`. `result` resolves with the base position when the player presses Start. `destroy()` removes the map and all listeners.

Warning screen, exact text: heading "Hometown Defense"; body "This game contains blood and gore and is intended for adults."; button "Continue".

Picker screen (spec 5.1):
- A full-screen Leaflet map, at the stored last view if there is one, else `PICKER.startCenter` and `startZoom`. Both tile layers use `maxNativeZoom: PICKER.tileMaxNativeZoom` and `maxZoom: PICKER.maxZoom`. A two-way switch labelled "Satellite" and "Streets" (Satellite first).
- A search field with placeholder "Zip code or address" and a "Go" button. Submitting (button or Enter) searches once; while a search is running the field and button are disabled. A result centers the map at `PICKER.placeZoom` and does **not** set the base. No result shows `messageFor('NOT_FOUND')`; a failure shows `messageFor('SEARCH_UNAVAILABLE')`.
- A "Use my location" button. Only pressing it calls `navigator.geolocation.getCurrentPosition`. Success centers the map at `placeZoom` and does not set the base. Refusal, error, or no geolocation support shows `messageFor('LOCATION_UNAVAILABLE')`.
- Tapping or clicking the map sets the base there; tapping again moves it. A drag or pinch never sets it. The base is a simple circle marker; a square outline shows the 600 m play area around it (corners from `makeFrame(place, AREA_SIZE).toLatLon`).
- The prompt "Tap the map to place your base" until a base is set. "Start" is disabled until then.
- A line of small text: "A shared link shows the place it points to."
- Credit line: "Maps: USGS The National Map · Search: © OpenStreetMap contributors".
- The map's center and zoom are written to `STORAGE_KEYS.lastView` when the map stops moving.
- `initialPlace` (from a shared link): the map opens centered there at `placeZoom` with the base already set and Start enabled.
- `message`, when given, is shown above the Start button (used when returning from a failed load).
- Layout respects the notch and home-indicator areas (`env(safe-area-inset-*)`) and works in portrait and landscape.

- [ ] **Step 1: Implement both screens.**
- [ ] **Step 2: Run `node --test tests/` and confirm all tests still pass.**
- [ ] **Step 3: Browser check** with a temporary call from the console or a scratch page (not committed): the warning appears once and not again after Continue and a reload; the picker shows the United States; "97204" then Go lands on downtown Portland without placing a base; a tap places the base and the outline, a second tap moves them, a drag does not; the switch changes the map; Start resolves with the tapped position. No console errors.
- [ ] **Step 4: Commit** `feat: warning and picker screens`.

### Task 6: Loading screen and the flow between screens

**Files:**
- Create: `src/ui/loading.js`
- Modify: `src/main.js`, `index.html`, `styles.css`, `README.md`

**Interfaces:**
- Consumes: `showWarning`, `showPicker`, `fetchStreets`, `makeCache`, `placeKey`, `makeFrame`, `loadPicture`, `startGame`, `decodePlace`, `encodePlace`, `messageFor`, `CONFIG`.
- Produces: `loadPlace(place: {lat, lon}, { fetch, storage, config, signal, onProgress }) -> Promise<{ osm, center, picture, notice }>` in `src/ui/loading.js`. Uses the device cache (`STORAGE_KEYS.places`, `CACHE_MAX_PLACES`, id `placeKey(place)`) before the network and stores a fresh answer. Requests the map data and the picture at the same time; the picture's address is `makeFrame(place, AREA_SIZE).pictureUrl(PICTURE_PX)`. `center` is `place`. `picture` is that address when the picture loaded and is not blank, else `null` (the renderer then loads it again from the browser's own cache). `notice` is `messageFor(reason)` when the picture is missing, else an empty string. Rejects with the map-data error or an `AbortError`.
- Produces: `showLoading(root, { onCancel }) -> { set(text), destroy() }`: a panel with the current step and a "Back" button.

Flow in `src/main.js`:
1. If the address has `fixture` or `stress`: the development path from Task 4, nothing else.
2. Otherwise: `showWarning`, then the picker (with `decodePlace(location.hash)` as `initialPlace` when valid).
3. On Start: show the loading panel ("Getting the streets…", "Getting the satellite picture…", "Building the level…"), call `loadPlace`, then `startGame` with `onNewPlace`.
4. `startGame` resolves to `{ error }`: return to the picker with `messageFor(error)` and the map where it was.
5. `loadPlace` rejects with `MAP_DATA_UNAVAILABLE`: the loading panel shows the message with "Try again" and "Back".
6. "Back" during loading aborts the load and returns to the picker. A load that was aborted can never start a game.
7. When a game starts, set `location.hash` to `encodePlace(place)` without adding a history entry. "New place" destroys the game, clears the hash and returns to the picker.

`README.md`: update the status line and add the new flow and the `#p=` link form to the Development section.

- [ ] **Step 1: Write the failing test** (`tests/loading.test.js`) for `loadPlace` with fakes: a cached place makes no map-data request; a fresh answer is stored and a second call makes no request; `MAP_DATA_UNAVAILABLE` rejects; an aborted signal rejects with `AbortError`. Inject the picture loader as an optional argument `loadPicture` so the test needs no browser: `loadPlace(place, { fetch, storage, config, signal, onProgress, loadPicture })`.

```js
const place = { lat: 45.519, lon: -122.679 };
const okFetch = () => { const fn = async () => { fn.count++; return { status: 200, text: async () => JSON.stringify(portland.osm) }; }; fn.count = 0; return fn; };
const noPic = async () => ({ image: null, reason: 'NO_COVERAGE' });
let st = mem(), ff = okFetch();
let r = await loadPlace(place, { fetch: ff, storage: st, config: CONFIG, loadPicture: noPic });
assert.equal(ff.count, 1); assert.deepEqual(r.center, place); assert.equal(r.picture, null); assert.equal(r.notice, messageFor('NO_COVERAGE'));
assert.ok(!generateLevel(r.osm, r.center, { x: 0, y: 0 }, CONFIG).error);
await loadPlace(place, { fetch: ff, storage: st, config: CONFIG, loadPicture: noPic }); assert.equal(ff.count, 1);          // from the device cache
await loadPlace({ lat: 45.5190004, lon: -122.6790004 }, { fetch: ff, storage: st, config: CONFIG, loadPicture: noPic }); assert.equal(ff.count, 1);   // same rounded place
const down = async () => { throw new Error('net'); };
await assert.rejects(loadPlace({ lat: 40, lon: -100 }, { fetch: down, storage: mem(), config: CONFIG, loadPicture: noPic }), e => e.code === 'MAP_DATA_UNAVAILABLE');
const ac = new AbortController(); ac.abort();
await assert.rejects(loadPlace({ lat: 41, lon: -100 }, { fetch: okFetch(), storage: mem(), config: CONFIG, loadPicture: noPic, signal: ac.signal }), e => e.name === 'AbortError');
```

- [ ] **Step 2: Run and confirm failure.**
- [ ] **Step 3: Implement `loading.js` and the flow in `main.js`.**
- [ ] **Step 4: Run `node --test tests/` and confirm all tests pass.**
- [ ] **Step 5: Browser check, full flow against the live services (one pass each, no repetition):**
  1. Fresh profile or cleared storage: warning, then picker. Confirm in the network panel that no map-service request happened before Continue.
  2. Search "97204", tap a street corner, Start: the loading panel steps through, then the game shows the aerial picture with lanes on the streets. Start a wave; it plays. The address now ends in `#p=...`.
  3. Reload: no warning; the picker opens at that place with the base set. Start again: the network panel shows no new map-data request.
  4. "New place": back at the picker. Pan to open ocean off the coast, tap, Start: the picker returns with "No streets near here. Pick another spot." and the map where it was.
  5. A place outside the lower 48 with streets (for example Honolulu, 21.3069, -157.8583): the game starts on the plain map with the coverage message.
  6. Press Start then Back at once: the picker returns and no game starts later.
  7. `?stress=1&n=500` and `?fixture=suburb-plano` still work and show no warning or picker.
  8. Narrow the window to phone width (390 x 844) and repeat step 2 in portrait and landscape: nothing is cut off or overlapping.
  No console errors in any step. Report anything a map service refused.
- [ ] **Step 6: Commit** `feat: loading screen and flow from picker to game`.

After Task 6 the master session reviews the branch, merges to `main`, and the owner tries their own street on a phone.
