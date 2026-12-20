# Lightbox

Picture-logic puzzles in one web app, served at `/lightbox/`. Stained Glass is the main game; Overlap is the side game. No build step: plain JavaScript modules.

- **Overlap**: see-through shapes that are each on or off. Numbers count how many of the shapes covering a spot are on.
- **Stained Glass**: a window cut into panes. Row and column numbers count the lit squares. A pane is lit or dark as a whole.

While it is being solved an Overlap puzzle looks like an abstract composition, and the numbers are the only way in. Each
numbered level hides a picture: its few big plain shapes are among the ones that end up on, and solving it brings in the
real colours and the details (eyes, beaks, stripes) so the picture appears. Stained Glass has drawn windows. Each mode
also has an endless set (Sketches, and House calls: small jobs in neighbours' homes). Every puzzle is checked so it can be finished by sure steps,
with no guessing.

Stained Glass is played in a town. The first screen is a map of it (`map.js`) that you drag around: fourteen shared
buildings in five districts, from a gingerbread house to a crystal conservatory. A district is under fog until every
building in the one before is restored. Tapping a building opens it in CSS 3D (`town.js`), where every level is one of
its windows. Any window in an open district can be fixed, in any order; unfinished ones glow amber with a sweep of
light, and fixed ones show their picture. Windows wrap round every side and up the floors, so the player drags to
turn the building and find them. Each building's feature window (a rose window, the mosque's arch) is its
**commission**, a mosaic: one big picture made of 2 x 2, 3 x 3 or 4 x 4 grids, each its own puzzle, played row by
row. A restored building comes alive on the map (flags, smoke, people, the train, boats, the plane).

The shared buildings are the main job and there is a set number of them. **House calls** never run out: three
letters wait on houses in the town, each a small window for a named neighbour, who leaves a thank-you note and keeps
the window on their house.

Finishing levels earns experience for the player's **glazier rank** (30 of them), and feats, buildings and districts
earn **badges** (45, called honours in `titles.js`). A promotion plays a short show (the old medal breaks, the new one lands, the whole ladder climbs to the new rung and points at the next) and ends on a card to share; badges appear quietly in a row on the
win screen and are kept on the badge page, opened from the button beside Settings on the town map. Either can be
shared as a picture. After each win the **Lucky Kiln** spins three reels of gems, and a pair, a triple or
three sunstones multiplies that win's experience by 2, 3 or 5.

The iPhone app in `../lightbox-ios` packs this folder inside it.

## Files

| File | What it holds |
|---|---|
| `app.js` | Screens (the town map, a building, play, the win screen and kiln), saved progress, hearts, house calls, titles, hints, sound |
| `demo.html` | Three windows to try (guided, easy, moderate) with no town or saving; framed in the home page's Lightbox tile |
| `map.js` | The town map: districts, fog, the buildings drawn small, homes, and the life that arrives as buildings are restored |
| `town.js` | The fourteen buildings in CSS 3D, and which window is which level |
| `titles.js` | The ranks and honours, their words, and the card drawn when one is shared |
| `overlap.js` | Overlap rules, the composition styles, number choosing, drawing |
| `overlap-pictures.js` | The hidden pictures: core shapes and the details added at the reveal |
| `overlap-levels.js` | Written by `tools/build-overlap.mjs`; do not edit by hand |
| `glass.js` | Stained Glass rules, pane cutting, the house-call generator (`makeJob`), drawing |
| `glass-pictures.js` | The Stained Glass pictures (`PICTURES`) and mosaics (`MOSAICS`), as pixel grids |
| `glass-levels.js` | Written by `tools/cut-glass.mjs`; do not edit by hand |
| `tools/replay.mjs` | Plays every level of both games through and checks each one ends solved |
| `tools/sheet.html` | Every picture on one page, for checking the art (serve the site folder and open it) |
| `tools/pictures-a.js`, `pictures-b.js` | The pictures and mosaics for the six later buildings (twelve and a mosaic each, in building order) |
| `icon.svg` | The icon (an arched window with one dark pane left). `icon-180.png`, `icon-512.png` and the app's `icon-1024.png` are exports of it: `rsvg-convert -w 1024 -h 1024 icon.svg`, then saved with no transparency |
| `tools/icon-concepts.html` | The five icon ideas; B, "One pane to go", became `icon.svg` |
| `tools/overlap-drafts.js` | Overlap pictures drawn but not in the game yet |
| `package.json` | Only tells Node these files are modules, so the tools run |

## Adding levels

- **Overlap**: add a picture to `overlap-pictures.js` (a few big `core` shapes plus `extras` for the reveal), then run
  `node lightbox/tools/build-overlap.mjs`. It adds the abstract decoys, chooses the numbers and rewrites
  `overlap-levels.js`. Keep the core to two to four plain shapes: the plainer they are, the less the outline gives away.
- **Stained Glass**: add a grid to `PICTURES` (or a big one split into tiles to `MOSAICS`) in `glass-pictures.js`,
  then run `node lightbox/tools/cut-glass.mjs`. It finds cuts of each picture across the whole range of difficulty it
  allows (cached in `tools/.cut-cache/`, so only new or changed pictures take time), then plans the campaign and
  rewrites `glass-levels.js`. The plan is not a ramp. It works like a training plan: the player's fitness grows over
  the campaign, and levels come in short cycles that build to a peak and cool down, keeping recent load in check
  against long-run load. It breaks its own pattern on purpose now and then: a second peak straight after one, a small
  fierce window (a *curveball*), a big gentle one (a *showpiece*), a skipped cooldown. Each picture has a natural
  place by how hard it can be made, so gentle ones keep turning up as cooldowns. Peaks and curveballs get a little
  flame on their window. The tool prints the whole plan.
- **What makes a good Stained Glass picture**: dark glass inside the picture, not only around it. Draw eyes, stripes
  and seeds as `.` and avoid rows lit from end to end, or every cut of it is trivial. Avoid lone squares that touch
  only at their corners: those pictures often have no cut that can be finished one line at a time, and the tool says so.
- **The later buildings** (bakery onward) take their pictures from `tools/pictures-a.js` and `-b.js`, twelve per
  building in the order drawn. They are planned after the first 97 levels, which never move, so progress is safe.
  Try new drawings with `node tools/cut-glass.mjs --check tools/pictures-a.js` (from `lightbox/`), and look at them
  with `tools/sheet.html?draft=pictures-a.js`. A new building also needs an entry in `CHAPTERS` (`glass.js`), a
  building in `town.js` with enough windows, and a place on the map (`map.js`).
- After changing levels, run `node lightbox/tools/replay.mjs`.

## Music

`music.m4a` is an original three-minute loop written by `tools/make-music.py`: D minor at 85 bpm, laid-back and
reggae-tinged, with a deep bass, chords chopped on the offbeats, a plucked lead, a whistle line that joins later and
quiet drums. It runs in eight sections, opening with a drumless intro that doubles as the breather each time round.
Change the notes or the mix in that script and run it again to replace the file. The script needs numpy, and either
ffmpeg or the Mac's own `afconvert`. Give it a file name to also get a plain `.wav` copy:
`python3 lightbox/tools/make-music.py check.wav`.

## Playing

- **Tap** cycles on, off, clear. **Hold** marks off in one go. In Stained Glass, **sliding** on from a pane gives
  the panes you cross the same; a whole slide is one step for Undo.
- In Stained Glass the row and column under the finger are tinted, and tapping a number picks out its line and
  says how many squares are lit and undecided in it.
- Hints say why: which line, and the reason the pane is settled. The first two levels of each game point at every move.
- **Nonogram play** (Settings): a light/dark switch under the board instead of tap-to-cycle, and 3 hearts. A pane
  put down wrong is corrected at once and costs a heart. With no hearts left, one more slip asks: one more heart, or
  restart (free for now; it could be a purchase later). In a mosaic the hearts are shared and fill up again at the end
  of each row of tiles.
- **Lock drag to row/column** (Settings): once a slide moves, it keeps to that first row or column, so a wobble
  cannot stray, and every square it passes over counts even on a fast slide.
- **Plain glass** (Settings): lit panes show one gold while playing; the colours arrive when the window is finished.
- The grid's size is shown in the board's top-left corner.
- Each level records its best time and gets a star when finished without a hint. Levels open two at a time past the
  first one not yet finished.

## Settings

- **Numbers change colour**: never, always, or only from a hint until the next move (the default).
Open from the gear on home, on a level list, or mid-puzzle.

- **Music** and **Sound effects**: volume sliders, 0 to 100. Older saves with music or sound off start at 0.
- **Haptics**: off, light, medium or strong. In the iPhone app the strength goes to `Haptics.play` in `GameWeb.swift`.
- **A hint…**: *nudges* (lights the row, column or number to look at), *explains* (also shows the pane or shape and
  says why: the default), or *fills in* (makes the move and says why). A wrong move is always undone first.
- **Hints a puzzle**: 3 (restarting gives 3 more) or no limit. Any hint costs the puzzle its star.
- **Numbers change colour**: never, always, or only from a hint until the next move (the default).
- **Lock drag to row/column**: a slide keeps to the line it sets off along. On by default.
- **Half-done glow**: the glow and shadow behind a line's number when one kind of square is all in. Off by default: it gives a lot away.

## Not done yet

- No ads or purchases. A natural place for a rewarded ad is extra hints without restarting.
- Progress is saved on the device only.
- On the website the app needs a connection to load. The iPhone app does not.
- Bump `BUILD` in `app.js`, `version.json` and the `?v=` numbers in `index.html` on each release, so phones pick up the new files.

**Town map notes.** A locked district's cloud is never drawn over a building or home in a district that is already
open, and taps on open buildings always win over the cloud. The first time the map shows a newly opened district
(`seenOpen` in the save), its cloud rolls away under a banner. In a building, each cracked window is leaded into panes by
the size of its puzzle (2 across up to 8 x 8, 3 for 9-10, 4 for 12, 6 for 15), and the dock lists every window still
to fix as chips with the exact size. Light or dark writing on a puzzle or building follows how dark that chapter's sky is.
