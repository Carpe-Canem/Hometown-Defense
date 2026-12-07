# Hometown Defense

A tower defense game played on real satellite maps. Pick any place on the map, and the real streets become enemy lanes while the real buildings become places to build towers.

Runs in the browser on iPhone, iPad and PC.

**Status:** first milestone: the core engine with placeholder art, on two saved sample places.

## Development

No build step and nothing to install.

Run the tests (Node 26):

    node --test tests/

Serve the page from the repo root, then open http://localhost:8000/ :

    python -m http.server 8000

If the page stays on "Loading…" and the console says the PixiJS module has the type `text/plain` (seen on Windows), serve with this instead:

    python -c "import http.server as s; s.SimpleHTTPRequestHandler.extensions_map['.mjs']='text/javascript'; s.test(s.SimpleHTTPRequestHandler, port=8000)"

Address parameters:

| Parameter | Effect |
|---|---|
| `fixture=suburb-plano` | The other sample place, on the plain map (default `grid-portland`) |
| `stress=1` | Stress test: the base takes no damage, every position is armed, and the horde is topped up |
| `n=500` | Number of zombies in the stress test (default 1000, at most 2048) |
| `scale=3` | Drawn zombie size multiplier |

The readout in the top right shows the average frame rate and that of the slowest 1% of frames over the last five seconds, the live zombie count and the canvas resolution.
