# Hometown Defense

A tower defense game played on real satellite maps. Pick any place on the map, and the real streets become enemy lanes while the real buildings become places to build towers.

Runs in the browser on iPhone, iPad and PC.

**Status:** third milestone: a whole game on a phone, from picking a place to a score, with a build menu, horde markers, a pause menu and replay. The art is still placeholder, and balance has not been tuned. Satellite pictures cover the lower 48 United States; elsewhere the game plays on a plain map.

## Development

No build step and nothing to install.

Run the tests (Node 26):

    node --test tests/

Serve the page from the repo root, then open http://localhost:8000/ :

    python -m http.server 8000

If the page stays on "Loading…" and the console says the PixiJS module has the type `text/plain` (seen on Windows), serve with this instead:

    python -c "import http.server as s; s.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'; s.test(s.SimpleHTTPRequestHandler, port=8000)"

The page opens on a warning (once per device), then a map to pick a place, then a loading panel, then the game. Picking a place makes live requests to OpenStreetMap-based services (streets, address search) and the USGS (map tiles, aerial picture); the last four places are kept on the device.

A link to a place has the form `#p=latitude,longitude`, for example `http://localhost:8000/#p=45.51900,-122.67900`. It opens the picker with the base already set there.

The parameters below load a saved sample instead and skip all of those screens (either `fixture` or `stress` is needed):

| Parameter | Effect |
|---|---|
| `fixture=grid-portland` | A sample place with its picture |
| `fixture=suburb-plano` | The other sample place, on the plain map |
| `stress=1` | Stress test: the base takes no damage, every position is armed, and the horde is topped up |
| `n=500` | Number of zombies in the stress test (default 1000, at most 2048) |
| `scale=3` | Drawn zombie size multiplier |
| `fps=1` | Shows the frame-rate readout, on any page |

The readout under the top bar (stress test, or `fps=1`) shows the average frame rate and that of the slowest 1% of frames over the last five seconds, the live zombie count and the canvas resolution.

## Home-screen icon

`manifest.webmanifest` and the pictures in `assets/` give the page its name and icon when it is added to a home screen. The icons are placeholders; after changing how they are drawn, make them again with:

    node tools/make-icons.mjs
