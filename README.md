# Design Lab

Offline background removal + passport/enlargement photo finishing for
**Windows 7** shop PCs. By [ZCODE Studio](https://studio.zabdiel.tech).

- One-click AI cutout, fully local — photos never leave the computer.
  **People** model (MODNet, 25 MB, fast default), **People+**
  (MODNet flip-TTA, cleaner, ~2× slower, Win 7-safe), **Objects**
  model (u2netp, 5 MB), optional **Beta** model (BiRefNet-Lite
  int8 @384, 47 MB, MIT, near-Pro experiment for single photos on
  Win 7/2 GB; ORT Web 1.26 isolated in beta.html iframe, separate
  Beta pack offline, falls back to People), or
  optional **Pro** model (BiRefNet-Lite 512 fp16, 94 MB one-time
  download from Hugging Face `studioludens/birefnet-lite-512`, MIT,
  cached in Cache Storage; offline Pro pack file in `model/`;
  8 GB RAM +, ~20s/photo WASM, falls back to People on failure).
  Full U2Net/ISNet/BiRefNet-1024 rejected: size + WASM OOM/slow.
- Background: transparent / white / blue / red / custom colour / image.
- No generic dropdowns (v2.29): Automate model = model cards like
  Background tab, crop size = chip grid, short choices (sheet,
  orientation, Fill/Fit, finish, format, ZIP/each) = segmented
  chips. Only the long print-size list keeps a custom dropdown.
- Gaussian Blur (v2.28): Background tab presets Off/Light/Studio/
  Strong + slider blur only the background (original backdrop with
  ghost-silhouette fill, or background image), person sharp; plain
  colour has nothing to blur. Polish: Whole photo blur + Blur brush
  (size/strength, clear, undo, G key, rail tool). Automate step
  3 · Gaussian Blur (bg + whole amounts, dependencies validated,
  sheets/transparent copies stay sharp). Downscale blur, Win7-safe.
- Flagged stat card (v2.27): Automate progress modal shows five
  live stat cards: Done, Flagged, Failed, Left, Elapsed.
- Automate overlay fix (v2.26): progress backdrop covers the
  full screen (was stopping short of the right edge); card centred.
- Movable FABs (v2.25): dotted drag handles on music player +
  minimised Automate pill; pointer/touch drag, edge snap, position
  persisted in localStorage, double-click/arrow keys reset/move.
- Auto Enhance (v2.24): gentle visible polish on good photos
  (Exposure +6, Shadows +10, Contrast +6, Colour +8, Sharpness 16),
  more on dark/flat/dull photos, blown-highlight guard, never dulls.
- Launcher fix (v2.22): browser hunt now checks registry App
  Paths (HKCU/HKLM/WOW6432), standard folders, every user
  profile, default-browser + pinned/Desktop/Start shortcuts
  (read-only PowerShell), other drives C:–H: + app drive, PATH;
  Edge 109 installer offered only after all fail, then re-detects.
  Launcher is CRLF. Copy over old folder, keep `.chrome-profile`.
- Safety fixes (v2.21): stale passport sheet cleared on new/corrupt
  load + layout fail; Automate sheet keeps photo bg colour; crop
  zoom clamped >=1 (rect inside photo); editor custom size 1–24 in;
  Beta `_betaModelSent` reset on failure; global shortcuts ignore
  dialogs/lightbox/custom selects/inputs; Pro/Beta exact model size
  check + streamed cap + bad-cache eviction; README.txt refreshed.
- Passport Studio crop (guides, compliance check, straighten;
  Automate auto-centres per photo), zoom/pan canvas (buttons, wheel, drag).
- CS6-style fixes: feather, eraser + restore brush, undo/redo.
- Passport Studio (v2.16): auto-centre targets head 60–75% of
  frame (64% default, crown 8%, chin/shoulders in — fixes
  over-zoom chin-cut sheets); crown/eye/chin guides + HEAD %
  overlay, compliance checklist, exact passport preview,
  Zoom/Move/Straighten, size presets + bg swatches, exact sheet
  preview auto-refresh; Automate passport same auto-centre (head%
  logged per photo).
- People+ + Beta (v2.15): flip-TTA cleaner Win 7 model, Beta
  BiRefNet-384 int8 optional pack + isolated ORT 1.26 runner.
  Chrome 109 shop-PC run still to be proven (fallback People).
- Pro model + licence fixes (v2.14): model cards People/Objects/Pro,
  presets/recipes default People (legacy fast/quality recipe values
  mapped), Pro download progress + cache + fallback, wrong-clock
  licence no longer locks out (warns instead), direct index.html
  open warns about profile/activation, launcher passes ?via=launcher.
- Shop launcher (v2.13): finds Chrome/Edge/Brave in standard +
  per-user + Beta paths, a portable `browser/` folder beside the
  app, or PATH; if none, offers the separately-supplied Edge
  109.0.1518.140 x64 offline installer (134 MB, Microsoft-signed,
  SHA-256 verified, not in repo/zip - GitHub 100 MB limit) placed
  in the app folder/Desktop/Downloads, installs it, then launches.
  Warns to fix the Windows date first (shop PC clock read 2010).
- Maintainability (v2.12, audit Batch D): single `VERSION` source
  (DOM + log injected), `tools/smoke.mjs` automated smoke test,
  `tools/bump-version.mjs`, `STRUCTURE.md` release checklist.
- Polish (v2.11, audit Batch C): Help topic pictures, music
  mini-player stays visible with Stop once music used, named slider
  inputs, focus ring with dark offset, global reduced-motion,
  light-theme pass.
- Shop safety (v2.10, audit Batch B): large-batch warning + confirm
  over 30 photos / ~150 MB, Quality slower/strong-PC warning +
  first-select toast, licence-expiry badge/toast at 30/7/1 days,
  very-large-photo warning (>12 MP or >15 MB), undo stack capped by
  mask size, activation-screen Copy computer ID / WhatsApp buttons,
  bottom steps open their panel.
- Readability (v2.9, audit Batch A): integer type scale
  11/12/13/14/16/19, click targets >=32px, plain labels (edge
  softness, saved settings, download all as one ZIP file),
  flagged = amber vs failed = red.
- Draggable adjustment column (v2.8): drag left edge 260-520px,
  double-click/Home reset, arrow keys, width remembered, 1024-safe.
- Batch icons + lightbox (v2.7): Preview/Edit/Redo/Remove icon
  buttons; click thumbnail/review card for before/after compare
  modal (drag handle, Flag/Redo/OK-Next).
- Batch centre progress (v2.6): centre progress card (percent,
  current photo/stage, Done/Failed/Left/Elapsed, ETA,
  Pause/Minimise/Cancel) + corner mini pill; column keeps settings.
- Detailed Help (v2.5): Settings -> Help, 9 topic tabs, search with
  highlights, steps/tips/common-mistake per topic.
- Custom cursors (v2.4): gold pointer, brush-size ring (gold eraser
  / green restore), pan hand, zoom magnifier, crop crosshair;
  Appearance toggle; toasts above Settings (z-600).
- Sound (v2.1): generated click/success/error tones, built-in
  ambient loop or own MP3/WAV, ducking, M-mute, off by default.
- Settings + themes (v2.0): dark/light/system pre-paint, accents,
  interface size, checkerboard, Beginner default, About/Updates.
- Custom components (v1.9): dropdowns, toasts, confirm modal,
  styled sliders/toggles/tooltips.
- Dynamic action dock (v1.8): Editor=Remove/Save,
  Sheet=Make/Save Sheet, Automate=Run/Pause/Cancel/Retry/ZIP.
- Editor UI: CS6-style top adjustment bar (Background / Fix Edges /
  Polish / Crop & Print / Sheet / Automate), one panel at a time in the
  right column, steps bar bottom, left tools rail, Passport
  White/Blue + Enlargement presets, Beginner/Pro, Save pinned
  bottom (fits 1024x768), shortcuts R/E/B/H/Z, Ctrl+S, Ctrl+Z,
  type-in slider values.
- Fix (v2.20): no false “passport head 0%” CHECK flag on 5×7/PC/8×10 Automate runs — passport head check only for passport crops/sheets.
- Automate (v2.19, replaces Batch): CS6 Automate → Batch style
  checkbox actions — Remove / Background / Gaussian Blur / Polish / Crop / Sheet /
  Save, fields expand under each tick, presets (Passport Blue/White,
  5x7 Polish, PC Quick, 8x10 Frame) + save your own actions
  (dl_actions_v1; old dl_recipes migrated, kept as backup), run
  summary, pre-flight validation/warnings, settings locked while
  running, queue with Preview/Edit/Redo/Retry/Remove + per-photo
  feather, auto CHECK flags (empty/full cut, soft print, passport
  head), flagged-first review, Pause/Resume/Cancel, retry failed
  (same snapshot), redo flagged (current settings, keeps old output
  on failure), filename pattern ({name} {n} {size} {action}),
  ZIP with read-me (flagged excluded unless included) or each-file.
  One photo at a time, thumbs small — old-PC safe.
- Polish (v2.18): Auto Enhance (sliders move visibly), Exposure /
  Shadows / Highlights / Contrast / Warm-Cool / Colour (CS6 Levels /
  Shadows-Highlights / Color Balance / Vibrance), Portraiture-style
  Skin protecting eyes/hair/lips, Reduce-Noise grain + colour
  speckle, print-aware Sharpness (Unsharp Mask), Vignette, B&W/Sepia,
  draggable Before/After split. Beginner = Auto + Exposure + Skin.
  Preview capped (1400x1600) for Win7 2GB; full quality on Save;
  Automate actions carry Polish.
- Crop Studio (v2.17): PC 4×6 postcard, 5×7, 8×10, 10×12, 12×16,
  A6/A5/A4, wallet, passport, custom — draggable gold frame with
  thirds + safe margin (head + headwear inside), Portrait/Landscape,
  Fill/Fit (cut nobody), straighten, DPI badge, exact preview,
  5×7/8×10/PC presets, Automate crop auto-centred per photo.
- Print sizes at 300 DPI: passport 35×45 mm & 2×2 in, enlargement
  5×7 / 8×10 / 12×16 in + custom.
- Per-desktop activation code with expiry (deterrent — this is open
  source, so treat it as casual-copy protection, not DRM).

## Run it

Copy the folder to the PC and double-click **`Start Design Lab.bat`**
(Chrome/Edge 109, the last Windows 7 versions; if neither is
installed, put the Edge 109 offline installer beside the app and
the launcher offers to install it). The launcher lets the browser
load the bundled model files from disk. See `README.txt`.

## Develop / release

See `STRUCTURE.md`. Short version: bump with
`node tools/bump-version.mjs X.Y`, run
`DESIGN_LAB_KEY=... node tools/smoke.mjs`, small commits, push
(Pages test site auto-updates), rebuild the shop zip excluding
`tools/`.

## Activation codes (owner)

```bash
DESIGN_LAB_KEY=/path/to/activation-private-key.json \
  node tools/generate-code.mjs DL-XXXX-XXXX-XXXX-XXXX 90
```

The private key is **not** in this repo. Keep it somewhere safe —
losing it means issuing a new build with a new public key.

## Licence

MIT. Bundled: ONNX Runtime Web (MIT), u2netp weights (Apache-2.0),
MODNet weights (Apache-2.0, via Xenova/modnet).

TROUBLESHOOTING
- Always open with Start Design Lab.bat, not index.html directly.
- The launcher uses its own .chrome-profile folder so local AI files load
  even if Chrome is already open. First launch with new profile shows a
  new Machine ID - send it to ZCODE Studio for a fresh activation code.
- If Remove Background fails: click Run Check in the Log panel, then
  Copy Log (or Download Log) and send it to ZCODE Studio.
