# Design Lab

Offline background removal + passport/enlargement photo finishing for
**Windows 7** shop PCs. By [ZCODE Studio](https://studio.zabdiel.tech).

- One-click AI cutout, fully local — photos never leave the computer.
  **Fast** model (u2netp, 4 MB, default for old Win7 PCs) or **Quality**
  model (MODNet portrait matting, 25 MB, cleaner hair on people;
  slower, more RAM). Full U2Net/ISNet were rejected: 168 MB and far too
  slow single-thread WASM on shop PCs.
- Background: transparent / white / blue / red / custom colour / image.
- Auto Face Centre passport crop (gold crop box, manual sliders;
  batch auto-centres per photo), zoom/pan canvas (buttons, wheel, drag).
- CS6-style fixes: feather, eraser + restore brush, undo/redo.
- Polish (v2.11, audit Batch C): Help topic pictures, music mini-player stays visible with Stop once music used, named slider inputs, focus ring with dark offset, global reduced-motion, light-theme pass.
- Shop safety (v2.11, audit Batch B): large-batch warning + confirm over 30 photos / ~150 MB, Quality slower/strong-PC warning + first-select toast, licence-expiry badge/toast at 30/7/1 days, very-large-photo warning (>12 MP or >15 MB), undo stack capped by mask size, activation-screen Copy computer ID / WhatsApp message buttons, bottom steps open their panel.
- Readability (v2.9, audit Batch A): integer type scale 11/12/13/14/16/19 (rail/sub-labels/captions bumped, no fractional or sub-11px text), click targets ≥32px in batch/review/zoom/mode and 36px chips/presets, plain labels (edge softness for feather, saved settings for recipe, download all as one ZIP file, this computer’s ID, checkerboard pattern for see-through), flagged = amber vs failed = red.
- Draggable adjustment column (v2.8: drag its left edge 260–520px, double-click or Home to reset, arrow keys when focused, width remembered per desktop, canvas flexes, safe at 1024×768). Batch icons + lightbox (v2.7: icon buttons Preview/Edit/Redo/Remove, click thumbnail or review card for before/after compare modal with drag handle, prev/next, Edit/Flag/Redo/OK-Next). Batch centre progress (v2.6: progress card centre screen while a batch runs — big percent, striped bar, current photo/stage, Done/Failed/Left/Elapsed, ETA, Pause/Minimise-to-corner/Cancel; corner mini pill with pause/expand so you can keep editing; adjustment column keeps settings only; card hides on finish/cancel into Review + Download ZIP). Detailed Help (v2.5: Settings → Help, 9 horizontal topic tabs — Start/Remove/Fix/Touch/Print/Batch/Settings/Shortcuts/Troubleshoot — search with highlighted results and per-tab hit counts, each topic what-it-does/steps/tips/common-mistake, Next-topic flow). Custom tool cursors (v2.4: gold pointer, brush-size ring — gold eraser / green restore, capped at 96px with true-size label — pan hand, zoom magnifier click/Alt-click, crop crosshair, working cursor; Appearance toggle restores Windows cursors; toasts float above Settings at z-600). Editor UI with Settings modal (v2.1 Sound tab: generated click/success/error tones tied to buttons/toasts, built-in ambient loop or own MP3/WAV streamed, volumes/ducking/M-mute, off by default ~0 MB; v2.0: dark/light/system theme applied pre-paint with no flash, accent colours, interface size, checkerboard toggle, Beginner default, Help/About/Updates tabs, persisted per desktop; v1.9 custom components — custom dropdowns, toasts, confirm modal, styled sliders/toggles/tooltips; v1.8 dynamic action dock: Editor=Remove/Save, Sheet=Make/Save Sheet, Batch=Start/Pause/Cancel/Retry/Download ZIP): CS6-style top adjustment bar (Background /
  Fix Edges / Touch-up / Print Size / Sheet / Batch) opening one panel
  at a time in the right column, steps bar at the bottom, left tools
  rail, Passport White/Blue + Enlargement presets, Beginner/Pro mode,
  Save pinned bottom (fits 1024×768), shortcuts R/E/B/H/Z, Ctrl+S,
  Ctrl+Z. Every slider value is also a type-in number box.
- Batch workflow (v1.7): queue table with thumbnails/status and
  Preview/Edit/Redo/Retry/Remove per photo, per-photo feather override,
  recipe presets (Passport White/Blue, Enlargement) + save your own
  recipes, before/after review grid with Flag + Redo flagged, filename
  pattern ({name} {n} {size}), optional passport sheet per person and
  transparent PNG copy, Pause/Resume, Retry failed, ETA, one ZIP.
  Thumbnails are small and full images load one at a time for old PCs.
- Touch-up: brightness, contrast, colour, skin smooth.
- Print sizes at 300 DPI: passport 35×45 mm & 2×2 in, enlargement
  5×7 / 8×10 / 12×16 in + custom.
- Per-desktop activation code with expiry (deterrent — this is open
  source, so treat it as casual-copy protection, not DRM).

## Run it

Copy the folder to the PC and double-click **`Start Design Lab.bat`**
(Chrome 109, the last Windows 7 version). The launcher lets Chrome load
the bundled model files from disk. See `README.txt` for shop steps.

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
