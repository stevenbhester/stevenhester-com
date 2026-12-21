# Lightbox: handoff

## Update, 21 December 2026 (build 20, on `main`)

- **The win screen scrolls.** On a short phone, or with new badges under the rank bar, the page was cut off at the
  screen's height and the button could not be reached. `#modal.full` is now a plain scrolling block, and the page
  slides down to the button by itself (`winReveal` in `app.js`).

## Update, 6 December 2026 (build 14, on `main`)

- The half-done glow behind line numbers is now a setting, **off by default** (it gave too much away). Settings,
  under Stained Glass controls. Build 13 and 14 are committed to `main` and live on the site.

## Update, 6 December 2026 (build 13, same branch, nothing committed)

- **The town is a map.** `#/` is now a town you drag around (`map.js`, one canvas). Buildings stand in five districts
  (The Green, The Shore, High Town, Market Quarter, The Heights); a district lifts out of the fog when every building
  in the one before is restored. Tapping a building opens the 3D view of it (`#/b/k`), which no longer has arrows.
  Restored buildings come alive: flags, chimney smoke, people on the roads, the train, boats, the plane, the
  lighthouse beam, the windmill's sails.
- **House calls replace the masks.** Three letters wait on houses in the town. Each is a small job for a named
  neighbour (a rosette, a panel or a crest, made by `glass.makeJob`), they never run out, and a finished one leaves
  a thank-you note and a coloured window on that house.
- **Six more buildings, 78 more levels** (175 in all): Corner Bakery, Windmill, Grand Station, Observatory, Playhouse
  Theatre, Crystal Conservatory, each with twelve windows and a mosaic. Their pictures are in `tools/pictures-a.js`
  and `tools/pictures-b.js`. `cut-glass.mjs` plans them as a second wave after the first 97, which are byte for byte
  what they were, so saved progress is untouched.
- **Titles** (`titles.js`): 30 ranks and 45 honours (feats, one per building, one per district). Earning one shows a
  card with Share and Wear. Share draws a 1080 x 1350 card and hands it to the phone's share sheet through the new
  `share` message in `GameWeb.swift` (`project.yml` gained the photo-saving permission text for "Save Image").
  The rank ladder is longer than before, so an old save lands on a different rank name for the same XP.
- **Sliding** picks its row or column from the way the finger travels from where it pressed (about half a square),
  not from the first square crossed, which is what let presses near an edge pick the wrong line. On by default.
- **Half-done lines**: a number gets a warm glow when all its light is in but squares are still undecided, and a
  soft shadow when everything left must be light.
- **Icon** (7 December 2026): idea B, "One pane to go", from `lightbox/tools/icon-concepts.html` is now the icon.
  The drawing is `lightbox/icon.svg`; the web PNGs, the app's `icon-1024.png` and the home page picker thumbnail are
  all made from it. The app icon PNG must have no transparency.
- Not yet tried on a phone: the share sheet, and how smoothly the map scrolls. `.claude/launch.json` (repo root,
  untracked) is only a local test server setting.

## Update, 28 November 2026 (build 12, same branch)

- A row or column number fades once nothing in that line is undecided.
- The nonogram switch shows a sun and a moon instead of the words, and has spoken labels for VoiceOver.
- In nonogram play a faint diamond lattice sits behind the screen: pale with white lines on light, slightly dimmer
  with dark lines on dark, crossfading over 0.7 s.
- Losing a heart: a big heart breaks in two over the board with "N hearts left", the board jolts with a red edge,
  a low two-note sound and a second haptic play, and taps and slides pause for 0.65 s.
- Tick marks just outside the grid split lines into groups: 5 on 10 and 15, 4 on 8 and 12, 3 on 6 and 9.

## Update, 28 November 2026 (build 11, same branch)

- Every window in an unlocked building is playable, in any order. A building unlocks when the one before it is fully
  restored (or if a window in it was already fixed under the old rules, so no save loses anything). Locked buildings
  can't be viewed; the next-arrow shows a padlock instead. Overlap keeps its old "two ahead" rule.
- Unfinished windows glow much more: warm lit glass, a stronger pulsing halo, and a staggered sweep of light.

## Update, 28 November 2026 (build 10, same branch)

- **The map is replaced by a town** (`lightbox/town.js`): eight buildings in CSS 3D, one per chapter. Levels are the
  windows: cracked (fixable now), boarded (not yet) or glowing with the finished picture. Drag to turn the building;
  the hint line says which way the next cracked windows are. A finished building gets a lap of honour and the next
  job opens. After a win, "Back to the building" returns to it, facing the window just fixed.
- **Lock drag to row/column** setting.
- Checked in a phone-sized browser (all eight buildings, turning, tapping a window, the lock) and by `replay.mjs`.

## Update, 28 November 2026 (build 9, same branch)

- **The map is home.** Stained Glass levels sit on a winding lead line up eight chapters with their own skies; the
  daily puzzles are gone. Overlap and the endless Masks are in the dock at the bottom.
- **97 levels, was 64:** 26 new pictures and 7 mosaics (commissions made of 4, 9 or 16 grids). The order is planned
  like training (see the README and `tools/cut-glass.mjs`), not a ramp.
- **Nonogram play** with 3 hearts and an out-of-hearts choice; **plain glass** option; **grid size** in the corner.
- **Ranks and the Lucky Kiln**: experience per win, multiplied by a three-reel spin; promotions get their own screen.
- Checked in a phone-sized browser and by `tools/replay.mjs` (every level and mosaic tile, in both control styles).
  Not felt on a phone yet.

## Update, 28 November 2026 (build 8, same branch)

- **Stained Glass is the main game.** Home leads with it: a big card with a "Next window" (or "Keep going") button
  straight into play. Overlap sits below as the side game.
- **New settings** (gear on home, level lists and in play): music and sound-effect volume sliders, haptic strength
  (off/light/medium/strong, passed to the native shell as `strength`), hint mode (nudge/explain/fill in), and a
  3-hint limit or none. See the README's Settings section.
- **Polish:** screens and sheets ease in, the next level to play is ringed in the list, progress and star counts on
  the list, "Next" skips to the next unsolved open level. Checked in a phone-sized browser; haptic strength only on
  a real phone.

## Update, 22 November 2026 (build 7, on branch `lightbox-build-7`, not yet on `main` or the website)

- **The iPhone app builds and runs.** The one build error: on a Mac's disk the program file `Lightbox` and the game
  folder `lightbox` were the same path, so the program file is now `LightboxApp` (`EXECUTABLE_NAME` in `project.yml`).
- **`install.sh` with no argument picks the first paired iPhone**, which on this Mac is Erin's. Pass a device ID.
- **Build 6 is on both phones** by cable; build 7 on Steven's. TestFlight is not set up: the upload fails until the
  app exists in App Store Connect (bundle ID `com.stevenhester.lightbox`).
- **Stained Glass has 64 windows, was 33**, up to 15 × 15, in sets by size. Every window in build 6 turned out to be
  as easy as its picture allowed (2 to 5 rounds of obvious steps), because the tool kept the cut with the fewest
  panes. The tool now aims each window at a place on a curve; the last ones take 20 to 28 rounds. Several old
  pictures had their eyes, stripes and seeds turned into dark glass so they could be made harder.
- **New in play**: slide to light several panes, hold to cross out, the row and column under the finger are tinted,
  tap a number for its line's count, hints that give the reason, guided first windows, a light sweep when a window
  is finished, best times and a star for no hints, "Keep going" on the home screen.
- **Overlap is unchanged** apart from hold-to-mark-off. Fourteen new pictures are in `lightbox/tools/overlap-drafts.js`;
  nine built into levels, five did not, and none has been looked at on screen.
- **The music is new** (24 November): three minutes, D minor, 85 bpm, a laid-back reggae-tinged feel asked for by Steven
  with a reference track. Nothing is copied from it. The older tune described below is gone. Nobody has listened to
  the new one yet either: it was checked by measurement (length, key, tempo, loudness, a clean loop seam).
- Nothing below about the first build is still open, except the checks on a real phone.

The rest of this file is the original handoff from the cloud session.

Written at the end of a cloud session that could not reach a Mac. Everything below is pushed to `main` of
`stevenbhester/stevenhester-com` (last commit: "Lightbox build 6"). Start a new session on the Mac in this repo.

## What Lightbox is

Two picture-logic games in one app, both built so a puzzle can always be finished by sure steps, never a guess.

- **Overlap**: see-through shapes that are each on or off. A number in a patch counts how many of the shapes covering
  it are on. While solving it looks abstract; each level hides a picture whose two to four big plain shapes are among
  the ones that end up on. Solving it fades in the real colours, then eyes, beaks and so on pop in ("It's a bear!").
- **Stained Glass**: a grid cut into panes, with row and column numbers for how many squares are lit. A pane is lit or
  dark as a whole. (This is the existing paper puzzle Tile Paint with a new look.)

Each mode has numbered levels (31 Overlap, 33 Stained Glass), an endless set (Sketches, Masks) and a daily puzzle.

## Where things are

| Path | What it is |
|---|---|
| `lightbox/` | The game: a web app with no build step. Live at stevenhester.com/lightbox/ (build 6). |
| `lightbox/README.md` | File-by-file guide, how to add levels, music and settings notes. |
| `lightbox-ios/` | The iPhone shell: SwiftUI + a web view, modelled on `robggle/ios`. **Never compiled.** |
| `lightbox-ios/README.md` | How to build, and the three most likely first-build problems. |
| `demo/index.html` | The original sketches page (One Trip, Nest, early Overlap and Stained Glass). |

## The job that is left: get it on two phones

1. `brew install xcodegen` if needed, plug in the iPhone, run `lightbox-ios/install.sh`.
2. Fix whatever the first build throws. Nothing in `lightbox-ios/Lightbox/*.swift` has been through a compiler.
3. For Erin's phone (not on a cable): create the app in App Store Connect with bundle ID `com.stevenhester.lightbox`,
   archive in Xcode, upload, add her as a TestFlight tester. `robggle/ios/TESTFLIGHT.md` has the steps used for Robggle.

Things to check on a real phone, because none of them could be tested in the cloud:

- **Files load**: the app serves `lightbox/` from inside the bundle under the made-up address `lightbox://app/`
  (`BundledFiles` in `GameWeb.swift`). A blank cream screen means the web view could not find them. `project.yml`
  copies `../lightbox` in as a folder reference; if XcodeGen objects, the README has the fallback.
- **Saved progress** survives closing and reopening the app (it relies on the web view keeping storage for that address).
- **Music plays** and loops. It is `lightbox/music.m4a`, decoded with Web Audio after the first tap. The test browser
  could not decode the format, so playback has never been heard.
- **Double-tap zoom** is gone. It was a long-running complaint on the web page; the app's web view should not zoom at all.
- **Haptics** fire on taps and wins.

Until the native app works, both phones can use the web app: open stevenhester.com/lightbox/ in Safari, then
Share → Add to Home Screen.

## Decisions made along the way, and why

- **Web app in a native shell, not Godot.** Robggle is built this way, it could be tested in a cloud browser, and
  Godot was not installed. The game's files are packed inside the app so it runs offline, which also covers the App
  Review risk noted in the Robggle notes for apps that are mostly a view of a website.
- **Overlap's pictures are hidden while solving.** Three versions were tried. Recognisable pictures made it trivial
  (you could see the picture and skip the numbers). Adding look-alike decoys made it busy without making it better.
  Pure abstract compositions played well but had no payoff. The current version keeps the abstract play and adds the
  reveal. About three shapes in five are on, some of them decoys that become a soft backdrop.
- **Numbers changing colour is a setting**, default "With a hint": testers found always-on colours made it too easy.
- **Hints are 3 per puzzle**; Restart wipes the puzzle and gives 3 more.
- **Stained Glass pane states** were restyled because a lit dark-coloured pane looked "off" and a lit pale one looked
  untouched: untouched is pale and hatched, dark is near-black with a cross, lit has a bright rim and a glint.
- **Music is original**, written by `lightbox/tools/make-music.py`: F major, 104 bpm, swung, walking bass, doo-wop
  chords with a minor-fourth bridge, soft chiptune lead. The brief was a contemplative take on Pokemon Yellow route
  music plus an electro-swing reference track (about 123 bpm, F major). Nothing is copied from either.
  **Nobody has listened to it yet**: it was checked by measurement only (clean loop seam, highs rolled off).

## Known weak spots

- **Overlap difficulty has a ceiling.** Each number covers at most three shapes, so most steps are simple. The last
  few levels need a harder step (comparing two numbers, or trying a shape and seeing a number break). If it is still
  too easy, the next idea is a new clue type: a line across the picture that counts the on-shapes it crosses.
- **Some pictures may be guessable from their outline**, most likely the bear (two ears) and the robot (stacked boxes).
- **The tutorial** (first two Overlap levels) repeats its speech bubble on multi-tap steps, the bubble can cover part
  of the board, and level 1 opens on a "3" rather than an easier "1" or "0".
- **No ads or purchases** are wired up. Extra hints without restarting is the natural rewarded-ad spot.
- **Progress is saved on the device only.**
- **"Lightbox" is a working title.** No app-store search has been done for the name or for either mechanic. A web
  search found nothing matching Overlap, and only one tiny Android app for the Tile Paint mechanic.
- **Demo ratings**: the `/demo` page posts ratings with game keys `lap`, `glass`, `trip`, `nest`. If the ratings
  server only accepts known keys, those need adding there.

## How to change things

- **Game code or levels**: edit under `lightbox/`, bump `BUILD` in `app.js`, `version.json` and the `?v=` numbers in
  `index.html`, push to `main`. GitHub Pages publishes in about a minute. The iPhone app picks changes up on its next build.
- **New Overlap picture**: add to `overlap-pictures.js`, run `node lightbox/tools/build-overlap.mjs`.
- **New Stained Glass window**: add to `glass-pictures.js`, run `node lightbox/tools/cut-glass.mjs`.
- **New music**: edit and run `python3 lightbox/tools/make-music.py`.
- **Testing**: there is no test suite in the repo. Each change was checked by serving the repo locally
  (`python3 -m http.server`) and replaying every level in a phone-sized headless browser, driving real taps from the
  game's own next-move logic (`window.lightbox.play.game.autoStep()`).
