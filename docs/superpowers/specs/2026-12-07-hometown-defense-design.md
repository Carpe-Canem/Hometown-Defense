# Hometown Defense: first version design

Date: 2026-12-07
Status: approved by the owner on 2026-12-07

Items marked **(decided)** were chosen by the project owner. Items marked **(call)** were filled in by the designer and can be changed.

## 1. Intent

A zombie tower defense game where the level is any real neighborhood. The player picks a place on a satellite map; hordes of zombies come down the real streets, and the player defends from the real buildings. The appeal is defending a place you know: your own street, a friend's house, your old school.

It is a mature game for adults **(decided)**: zombies are human-sized on the map and come in hordes, there is blood and gore, weapons are realistic, and buildings burn or show damage after the horde passes **(decided)**. The look will be refined later through mock-up proposals the owner chooses between **(decided)**.

It is for the owner and for people the owner sends a link to **(decided)**. There are no accounts and no public scoreboards. Effort goes into the map and how the game feels to play.

## 2. Goals, non-goals, anti-goals

### Goals for the first version

- Playable in the browser on iPhone, iPad and PC from one codebase **(decided)**.
- Satellite play for places in the lower 48 United States **(decided)**; places elsewhere, including Alaska and Hawaii, still play, on a plain map (see 9.1) **(call)**.
- Pick any place, get a level built from that place's real streets and buildings, and play ten waves to a win or a loss.
- A link that opens the same place for someone else.
- Hordes in the hundreds, with blood, fire and building damage, running smoothly on a recent iPhone in Safari. Smoothness comes first: the horde size is reduced if the iPhone needs it **(decided)**.
- A look chosen by the owner from mock-up proposals before final art is made (see section 12).

### Non-goals for the first version

These are wanted later or not at all, and must not be built now:

- Roadblocks the player places to reroute zombies.
- Zombies that reroute around heavy defenses.
- Defense type determined by building type.
- Building damage that affects play (see 6.4).
- A setting to tone down the gore.
- Accounts, sign-in, shared scoreboards, multiplayer.
- Sound and music.
- Offline play.
- An App Store app.
- Saving a game in progress.

### Anti-goals

The first version has failed, even if it works, if any of these are true:

- It stutters or drains through gestures on an iPhone.
- The player needs an account or a key to play.
- The page asks for the player's location without the player pressing a button for it.
- A picked place produces a broken, unwinnable or pointless level with no explanation.
- It reads as a children's game. The tone is adult **(decided)**; how realistic or stylized it looks is chosen in stage 2 (section 12).
- Zombies are so small or so few that it does not feel like a horde.
- Someone opens a shared link and meets gore with no warning. The first screen says the game has blood and gore and asks the player to continue **(call)**.

## 3. Constraints

- Hosted as a static site on GitHub Pages from the `main` branch root of the public repo `Carpe-Canem/Hometown-Defense` **(decided)**. Address: https://carpe-canem.github.io/Hometown-Defense/. The site is served from a sub-path, so all asset paths are relative.
- No server of our own. Everything runs in the browser against public map services.
- The repo is public, so anything in the page, including any service key, is visible to anyone.
- No build step **(call)**: plain HTML, CSS and JavaScript modules that Pages serves as they are. Third-party libraries are copied into the repo, not loaded from a content delivery network.
- Tests run with Node's built-in test runner and need no installed packages. The owner's machine has Node 26.
- Map services have usage rules (rate limits, attribution). The game makes one street-data request per level and searches addresses only on submit.

## 4. Approaches considered

| | How it works | Trade-off |
|---|---|---|
| A. Live map with the game drawn on top | A map library stays active during play; the game is drawn in a layer that follows it | Free pan and zoom and always sharp, but two systems compete for touch gestures, tiles load mid-wave, and it is the hardest to keep smooth on a phone |
| B. Snapshot level | The map library is used only to pick the place. On start, the game gets one picture of the play area and plays on it with its own pan and pinch-zoom, drawn with the browser's basic 2D drawing | Smoothest on a phone for a light game, nothing loads mid-game, simplest to build correctly. Struggles once there are many hundreds of moving figures plus effects |
| **C. Snapshot level with a graphics library (chosen)** | As B, but drawn with a graphics library that uses the device's graphics chip (PixiJS) | Handles thousands of figures, fire, smoke and blood. A larger download (a few hundred kilobytes) and one more library to learn |

The owner chose **B** on 2026-12-07 **(decided)**, when the game was three tower types and at most 150 enemies. The owner's later changes (hordes of human-sized zombies, gore, burning buildings) are what approach C exists for. The designer then recommended **C** and the owner approved it on 2026-12-07 **(decided)**: everything about B stays (one picture of the play area, own pan and zoom, map library only in the picker), and only the drawing layer changes. The rules and level generation do not depend on which is used.

## 5. Player flow

### 5.1 Pick a place

The first screen states that the game contains blood and gore and is for adults, with a button to continue **(call)**. Then a full-screen satellite map with:

- A search field for a zip code or address. It searches on submit only and centers the map on the result **(decided)**.
- A "Use my location" button that centers the map on the device's location. Location is requested only when this button is pressed **(decided)**.
- The base is set only by tapping or clicking a position on the map **(decided)**. Tapping again moves it. Searching or using location never sets the base.
- Once a base is set, an outline shows the play area and a "Start" button becomes active.

```
+--------------------------------------+
| [ zip or address            ] [Go]   |
|                              [(o)]   |  <- use my location
|                                      |
|        +----------------+            |
|        |                |            |
|        |       X        |            |  <- base pin, play area outline
|        |                |            |
|        +----------------+            |
|                                      |
|   Tap the map to place your base     |
|             [  Start  ]              |
+--------------------------------------+
```

### 5.2 Build the level

A short loading screen while the game fetches street and building data, fetches the picture of the play area, and generates the level. Each failure has a plain message and a way forward (see 7.5).

### 5.3 Play

```
+--------------------------------------+
| Base 100%  $150   Wave 3/10   [||]   |
|                                      |
|     (snapshot of the neighborhood,   |
|      defense positions marked,       |
|      the horde moving down streets)  |
|                                      |
|                                      |
|              [Next wave]    [1x/2x]  |
+--------------------------------------+
```

- Drag to pan, pinch or scroll wheel to zoom, within the play area.
- Tap an empty position to open a small build menu. Tap a defense to upgrade or sell it.
- Because zombies are human-sized, they are only visible when zoomed in. When zoomed out, each horde is shown as a marker with its size, and the edges of the screen point to hordes that are off-screen **(call)**.
- Waves start when the player presses "Next wave" **(call)**, so there is time to build on a small screen. Once a wave has finished arriving, the next can be called early, as long as the zombies alive plus the new wave stay within the largest horde **(call)**; the earlier wave's bonus is paid at that moment.
- Pause and a 1x/2x/3x speed toggle **(call: 3x added because waves on long streets take minutes)**.
- The game opens zoomed so the play area fills the screen, centered on the base **(call)**; the player can pinch out to see all of it.

### 5.4 End

Win or loss screen with the score and three actions: play this place again, pick a new place, copy a link to this place.

## 6. Game rules **(call unless marked; all numbers are starting points for tuning)**

### 6.1 Basics

- **Play area:** a square 600 m on a side, centered on the base. The size is a single setting, to be revisited with the scale study in section 12.
- **Base:** has health. Each zombie that reaches it does damage. Zero health is a loss. Surviving wave ten is a win.
- **Money:** a starting amount, plus a reward per zombie killed and a bonus per wave cleared.
- **Road type sets zombie speed:** faster on main roads than on residential and service streets.
- **Score:** based on base health left, money left and time, so the same place can be replayed for a better result. The best score per place is kept on the device. Formula **(call)**: a win scores 5000, plus 50 per point of base health, plus 1 per dollar, minus 2 per second of game time (at most 3000); a loss scores 200 per wave cleared, so a loss never beats a win. Time is counted in game time, so the speed button does not change the score.

### 6.2 Zombies **(decided: hordes of zombies at human size on the map)**

- **Size:** drawn at true human size for the map's scale by default. One setting multiplies the drawn size, so the scale study in section 12 can compare true size with enlarged sizes.
- **Speed and weapon ranges are tuned for play, not realism.** A real rifle would cover the whole play area and a real walk across it would take five minutes.
- **Hordes:** a wave is hundreds of zombies arriving as crowds, not a single-file line. They spread across the width of the street and jostle, staying on the street.
- **Types:**
  - Walker: slow and weak; the bulk of every horde.
  - Runner: fast and weak; arrives ahead of the crowd.
  - Brute: large, slow and tough.
- Wave ten is the largest horde, with several Brutes.

### 6.3 Defenses **(decided: realistic weapons; rifle, molotov thrower and machine gun emplacement named by the owner)**

Three types in the first version, three levels each:

- **Rifleman:** long range, slow rate of fire, high damage to one target.
- **Machine gun emplacement:** medium range, rapid fire, costly.
- **Molotov thrower:** short range; sets a patch of street on fire that burns for several seconds and damages everything walking through it.

Any defense can go on any position. One per position. More types (the owner's "etc.") come after the first version.

### 6.4 Blood, gore and damage **(decided: blood and gore; buildings burn or show damage after the horde passes)**

- **Blood and bodies:** kills leave blood and remains on the street. These stay for the rest of the game, so a held street visibly becomes a killing ground. They are painted into a single layer over the map so that thousands of them cost nothing to keep.
- **Building damage:** each building beside a lane tracks how much of the horde has passed it. As that grows, the building shows more damage: broken and scorched first, then burning with smoke, then burnt out. Damage is drawn inside the building's real outline. It stays for the rest of the game.
- **Fire spreads visually:** a molotov fire next to a building can set it burning.
- **Damage is for show in the first version (decided):** a damaged or burning building does not harm the defense on it and zombies do not attack defenses. Making damage matter to play is a non-goal for now.

## 7. How a place becomes a level

### 7.1 Data sources

- **Streets and buildings:** OpenStreetMap, one request per level covering the play area. The game first tries a list of public Overpass servers in order (`overpass.private.coffee`, `overpass.kumi.systems`, then `overpass-api.de`, last because it discourages use by apps) and moves to the next on a busy or failed response. If none answers, it asks the OpenStreetMap API itself (`api.openstreetmap.org/api/0.6/map.json`) for a box 100 m wider than the play area and reshapes the answer into the same streets and buildings; checked on 2026-12-07 against an Overpass answer for the same place, the two gave an identical level. State on 2026-12-07: the first two returned error pages, `overpass-api.de` was at capacity, and `maps.mail.ru` (in the first list, since removed) answered only some of the time after about 10 s, so in practice the OpenStreetMap API did the work, in about 1 s. `overpass.openstreetmap.fr` refuses requests from a web page. The OpenStreetMap API's usage policy (operations.osmfoundation.org/policies/api, read 2026-12-07) says the editing API is "not for read-only purposes or projects" and that clients may be blocked if they affect the service for others. This game's use is one small request per new place for a handful of players, only when every Overpass server has failed. The owner chose on 2026-12-07 to publish it as a stopgap **(decided)**; setting `OSM_API_URL` to empty turns it off. A source meant for reading (for example OpenFreeMap vector tiles) is the proper long-term answer. The result for a place is kept on the device so replaying the same place makes no new request.
- **Address and zip search:** OpenStreetMap's Nominatim service, on submit only, never as the player types (its policy forbids that), at most one request per second, with results kept on the device.
- **Imagery:** see section 9.

### 7.2 Lanes

- Use streets a car can drive on: motorway, trunk, primary, secondary, tertiary, unclassified, residential, living street and service, with their link roads. Footpaths and cycle paths are left out.
- Clip streets to the play area and build a network with a junction wherever streets share a point.
- The base attaches to the nearest point on any street. The base marker is drawn where the player tapped, with a short connector to that point.
- Entry points are where streets cross the edge of the play area. Keep only entry points that have a route to the base. Choose up to four, favoring ones that are spread around the edge and have longer routes.
- Each entry point's lane is the shortest route to the base, weighted by travel time, so zombies prefer faster roads. Routes are fixed for the whole game.
- **Enclosed places (call):** if no street that crosses the edge reaches the base (a closed subdivision, a campus), zombies enter instead at the points on the connected street network farthest from the base, up to four, at least 100 m apart along the network.
- **Minimum level (call):** the longest lane must be at least 150 m. A shorter one is rejected with a message (see 7.5). A lane shorter than 150 m among longer ones is dropped.
- **Base too far from a street (call):** if the tapped position is more than 100 m from any drivable street, the place is rejected with a message.
- **Test outcome for a cul-de-sac:** a valid level with one or more lanes, using the street's connection to the wider network, or the farthest-point rule if it has none inside the play area.

### 7.3 Defense positions

- A position is the center of a building outline inside the play area **(decided: defenses go on real buildings, approved with this document)**. Every building outline beside a lane is also kept, whether or not it is a position, for drawing damage (see 6.4).
- Keep only positions close enough to a lane to be useful (within the longest weapon range), with a minimum spacing so positions do not overlap on screen. Cap the total at about 40, favoring those nearest the lanes.
- **Fallback (call):** where the place has too few building outlines (fewer than about eight useful positions), add positions at off-road points beside the lanes until there are enough.

### 7.4 Balance across places

Places differ widely, so difficulty is derived from the level, not fixed:

- Wave size and strength scale with total lane length and the number of useful positions. Short lanes with few positions get lighter waves; long lanes with many positions get heavier ones. The scaling has a floor and a ceiling so the smallest valid level is still a game and the largest stays within the performance target.
- Starting money scales the same way.
- Waves are generated from a seed derived from the place, so a link produces the same waves for everyone.

### 7.5 When a place does not work

| Situation | What the player sees |
|---|---|
| No drivable street within 100 m of the base | "No streets near here. Pick another spot." Returns to the picker with the map where it was |
| Streets exist but the longest lane is under 150 m | "The streets here are too short for a game. Pick another spot." Returns to the picker |
| Street data service busy or failing | Automatic retry on an alternative server, then a "Try again" button |
| Imagery fails to load | The level is drawn as a plain map (streets and building outlines on a flat background) and play continues |
| Address not found | "Couldn't find that. Try a zip code or a nearby street." |
| Location refused or unavailable | "Location isn't available. Search or move the map instead." |

## 8. Sharing and what is stored

- A link carries the base position in the part of the address after `#`, which browsers do not send to the web server. Opening the link goes straight to the "Start" step for that place.
- Positions in links are rounded to about one meter.
- Stored on the device only: best score per place and the last map position. Nothing is sent anywhere except the requests to the map services that the game needs to build the level.
- The picker shows a one-line note that a shared link reveals the place it points to.

## 9. Imagery

### 9.1 Provider: USGS aerial imagery, lower 48 United States only **(decided: lower 48 only for now)**

- **Play snapshot:** one request per level to the USGS NAIP image service, which returns a single ready-made picture of the play area:
  `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage` with the play area as `bbox`, `bboxSR=4326`, `imageSR=3857`, `size`, `format=jpg`, `f=image`.
  Tested on 2026-12-07: a 1536 x 1536 picture of a 600 m area came back in one request (about 550 KB), sharp at street scale, with the header that allows drawing it to a canvas from another site. No key, no account. The imagery is public domain. The service allows up to 4000 x 4000 per request.
- **No tile stitching is needed**, which removes the caching and stitching questions that other providers' terms raise.
- **Snapshot size:** the source detail is about 0.6 m per pixel, so about 1000 pixels covers 600 m at full detail. Request between 1536 and 2048 pixels on a side; larger adds download time and no detail.
- **Picker map:** USGS imagery tiles (`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}`), which stop at zoom 16 (tested: zoom 16 works, zoom 17 does not). Closer in, the picker lays 512-pixel squares from the same image service as the play snapshot over the stretched tiles (added 2026-12-07 after the owner found the stretched tiles too blurry); they are clear where there is no coverage and take a few seconds to arrive the first time. The picker has a Satellite / Streets switch **(call)**; Streets uses the USGS topographic tiles (`USGSTopo`), which also stop at zoom 16 and are stretched beyond it.
- **Credit shown:** "Imagery: USGS, USDA (The National Map)" and "© OpenStreetMap contributors".
- **Outside the lower 48 states:** the image service has no coverage. Tested on 2026-12-07: London, Paris, Honolulu and Anchorage each returned a normal response containing an all-black picture (the same 4,779 bytes at 512 x 512), not an error. One request also failed once with a 502 and succeeded on retry. Detection rule: after drawing the picture to the canvas, sample a grid of pixels; if all are black or near-black, treat it as no coverage. The game then tells the player "Satellite imagery covers the lower 48 United States only" and plays on the plain-map drawing from 7.5. A failed request is retried once before falling back. Address search is biased to the United States.
- **Not chosen:** Esri World Imagery works worldwide without a key, but its terms for this use could not be confirmed and it could be cut off. Mapbox and MapTiler need a visible key and their terms on combining tiles into one picture are unclear. Google forbids storing or pre-fetching tiles. Sentinel-2 is too coarse. Esri is the candidate to add later for worldwide play, through the provider interface below, if the owner accepts the uncertainty or sets up an account.

### 9.2 Requirements

Satellite imagery is the point of the game **(call: the project started from the owner's request for games built on real satellite data)**. The plain-map drawing in 7.5 is a failure fallback only, not an alternative look, and needs to be readable, not polished. All imagery access sits behind one small interface so the provider can be swapped without touching the rest of the game. The picker uses the same provider.

Requirements the choice must meet:

- Street-scale detail (roughly one meter per pixel or better).
- Allowed for a public, non-commercial hobby site, including holding a picture of the play area in the browser for the length of a game.
- Either no key, or a key that can be locked to the site's address.
- Images can be drawn to a canvas from another site.

Credits are shown on the picker and during play.

## 10. Technical shape

- **Picker:** Leaflet for the map, search and pin.
- **Game:** drawn with PixiJS, a graphics library that uses the device's graphics chip, copied into the repo. It is used for drawing only; the rules do not depend on it.
- **Finding targets among a thousand zombies:** the simulation keeps zombies in a grid of cells so each defense only looks at zombies near it.
- **Simulation:** a fixed-step game loop separated from drawing, so the same inputs always give the same result and the rules can be tested without a browser.
- **Suggested parts**, each with one job:
  - picker (map, search, location, pin)
  - level loader (street data request, play-area picture)
  - level generator (lanes, defense positions, building outlines, balance; pure logic)
  - simulation (defenses, zombies, hordes, waves, money, base health, building damage; pure logic)
  - renderer (drawing, camera, blood layer, fire and smoke, building damage)
  - input and interface (touch, mouse, menus, heads-up display)
  - sharing and storage
- **Tests:** the pure-logic parts are tested with Node's built-in test runner against saved samples of real street data, including a dense grid, a cul-de-sac, a place with no building outlines, and a place with no streets.
- **Phone details:** the page does not scroll or zoom as a whole during play; layouts respect the notch and home-indicator areas; works in portrait and landscape; a home-screen icon and name are provided so it can be added to the home screen.
- **Performance target:** steady 60 frames per second on a recent iPhone with 1,000 zombies in the level, fires burning and the blood layer in use. The 1,000 is a target to measure against, not a requirement **(decided)**: if the iPhone cannot hold it, the largest horde is lowered for this version to what runs smoothly. The largest horde is one setting, and wave sizes are capped by it.
- **How performance is checked (call):** the game has a hidden stress mode (turned on from the address) that fills the level with 1,000 zombies and a full set of defenses and shows a frame-rate counter. Builders check it in a desktop browser with the processor slowed four times. The owner checks it on a real iPhone and iPad from the Pages address after each merge to `main`; that check is the one that counts.

## 11. Left to the builder

- Exact numbers for defenses, zombies, costs, base health and wave scaling, within the rules in section 6.
- File layout inside the parts listed in section 10.
- How positions and hordes are marked so they read clearly over varied imagery.
- The score formula.

The look is **not** left to the builder. It is chosen by the owner in stage 2 below.

## 12. Order of work

The first version is built in three stages, with the owner's sign-off between them.

1. **Mechanics with placeholder art.** Everything in sections 5 to 10 working on iPhone, iPad and PC, with plain shapes for zombies, defenses, blood and fire. This proves the level generation, the horde, and the performance target before any art is made. Built as milestones: A (core engine, done), B (pick a place, done), C (heads-up display, build menu, horde markers, end screen and score, done), D (balance and pacing: horde toughness, money, how difficulty scales with the place, weapon value, jostling). D was split from C on 2026-12-07 because a scripted player showed the current numbers give no challenge on either sample place and the right values depend on play; D starts by building that scripted player properly; what Milestone C left open is in `docs/superpowers/plans/2026-12-07-stage1-milestone-d-notes.md`.
2. **Look proposals (decided: mock up proposals so the owner picks the direction).** Two or three art directions, each shown as mock-ups on a real play-area picture at phone size, covering zombies, the three defenses, blood, fire, damaged buildings, the interface, and how the satellite picture is treated (for example darkened or graded). The same round includes a **scale study**: true human size against enlarged sizes, at the zoom levels a phone player would use. This matters because at true size a zombie is smaller than one dot of the screen when the whole play area is in view, and the satellite picture turns soft when zoomed in far enough to see individuals. The owner picks a direction and a scale.
3. **Art and effects.** The chosen direction applied to the game.

**Possible later version (decided, as a note only):** if this version looks good, the owner may commission a deluxe version for PC only that is much more capable and not web based. Nothing is built for it now. Two consequences for this version: limits chosen for the iPhone (horde size, effects) are settings, not assumptions baked into the rules; and the level generation and game rules stay separate from the drawing code, so they can be carried over or used as a reference.

**Art assets:** the owner has authorized spending on their Leonardo AI account to generate game assets, without a set limit **(decided)**. Generated images are saved into the repo; no key is ever placed in the repo or the page.
