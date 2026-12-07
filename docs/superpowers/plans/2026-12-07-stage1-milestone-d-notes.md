# Milestone D: notes carried over from Milestone C

Not a plan. These are the open items left when Milestone C was merged on 2026-12-07, kept here so the Milestone D plan starts from them. The owner's play test on an iPhone comes first; its findings go at the top of the plan.

## Balance and pacing (the point of Milestone D)

- A scripted player that simply builds never loses base health on either sample place. Both places get the identical wave plan and $600.
- With the Milestone C zombie speeds a wave lasts about 95 to 128 s at 1x on the Portland sample (about 19 minutes a game) and 180 to 240 s on the Plano sample (about 36 minutes).
- To tune: horde toughness, money and rewards, how difficulty scales with the place, weapon value, zombies jostling, fallback positions that start far from the base.
- Start by building the scripted player as a proper test tool.

## Rules that stand for now but need a decision

- **Early waves count as cleared.** Calling the next wave early pays the bonus and counts the wave, so pressing Next wave as fast as it allows raises a losing score. Scores are not comparable until this is settled.
- **Time before wave 1 counts against a winning score.** Slow planners score lower.
- **Next wave gives no reason when it is disabled** near the 1,000-zombie limit.
- **"New best" shows on every game** where the browser keeps no storage.

## Interface minors left unfixed

1. The end screen takes presses at once; a late tap can hit Play again before the score is read.
2. A position low on the screen, and bottom-edge horde arrows, sit behind the build sheet. Dragging the map reveals them. The sheet also covers the Next wave button while it is open.
3. Hiding the app does not open the pause menu. The game stands still while hidden and carries on at once on return.
4. PC: no Escape key for the pause menu.
5. A comment in `src/ui/endscreen.js` wrongly says `best` can be null.
6. The picture or coverage message repeats on each replay.
7. Horde marks can sit slightly over the credit line.
8. A pasted link to another place reloads the page mid-game without asking.
9. If the picture could not be drawn, Play again uses the plain map; only New place or a reload tries the picture again.

Fixed at merge: the bars behind the pause menu no longer take keys or taps (`inert` on `#hud`); the toast no longer swallows taps on the map under it.

## Not verified on a real device

iPhone and iPad Safari, real touch and pinch, safe-area insets, "Add to Home Screen" (the page has a manifest and an `apple-touch-icon` but no `apple-mobile-web-app` meta tags, so the home-screen name and full-screen behaviour on iOS are unknown), iOS clipboard for Copy link, weaker graphics chips.

## Map data

The OpenStreetMap editing API is still the stopgap when no Overpass server answers (it was again the one that answered on 2026-12-07 during review). A read-only source, for example OpenFreeMap vector tiles, is the proper fix.

## Settings added in Milestone C that the plan did not list

`MARK_BESIDE_PX: 18` (offset of a horde count from its horde). `src/render/image.js` gives the renderer's picture load the same time limit as the loader's.
