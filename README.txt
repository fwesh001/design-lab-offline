Design Lab v2.12 — by ZCODE Studio
Offline background removal + passport/enlargement finishing for Windows 7.

START (shop PC)
1. Copy the whole "design-lab" folder to the desktop (USB is fine).
2. Double-click "Start Design Lab.bat".
   - It opens the app in Chrome. Chrome 109 is the last version for Windows 7.
   - The .bat lets Chrome load the AI model files from this folder.
     Without it, Chrome blocks local files and Remove Background will fail.
3. First run: the app shows a Machine ID. Send it to ZCODE Studio,
   paste the activation code you receive, click Activate.
   Codes expire and work on one desktop only.

USE
- Presets top: Passport White / Passport Blue / Enlargement (one tap
  sets background + print size). Beginner mode hides advanced panels. Click an adjustment tool on the
  top bar (Background / Fix Edges / Touch-up / Print Size / Sheet /
  Batch) to open it in the right column. Slider numbers can be typed
  directly into the small box beside each slider.
- Open Photo (or drag a photo in) -> Remove Background (key R).
  Keys: E Eraser, B Restore, H Pan, Z Zoom tool (click photo to zoom in, Alt/right-click out), Ctrl+S Save, Ctrl+Z Undo. Custom cursors (gold pointer, brush ring) can be turned off in Settings > Appearance.
- AI Model: Fast (default, old PCs) or Quality (cleaner hair on people,
  slower). Switch, then click Remove Background again.
- Pick background: Transparent / White / Blue / Red / Colour / Image.
- Passport: pick Passport size, face auto-centres (gold box = saved area).
  Adjust Crop sliders if needed. Zoom with +/- or mouse wheel, drag to pan.
- Batch: Batch tab -> Open Batch Photos. Pick a Recipe (or Current
  settings), Apply recipe to all, set filename pattern, optional sheet
  per person / transparent copy, Start Batch. Pause/Resume anytime.
  While it runs, progress shows centre screen (percent, current photo,
  time left) with Pause / Minimise to corner / Cancel - minimise to
  keep editing, tap the corner pill to bring the card back.
  Check the Review grid, Flag bad edges, Redo flagged, Retry failed,
  then Download ZIP. Preview/Edit opens one photo in the editor;
  "Save edit back to batch" returns it to the queue.
- Fix edges: Feather slider, Eraser / Restore brush (Ctrl+Z = Undo).
- Touch-up: Brightness, Contrast, Colour, Skin smooth.
- Print Size: Passport 35x45mm or 2x2in, Enlargement 5x7 / 8x10 / 12x16,
  or Custom. Exports are 300 DPI.
- Save Photo as PNG or JPG.
- Settings (gear in left rail, or Ctrl+,): Dark / Light / Match Windows
  theme, accent colour, interface size, Beginner-mode default,
  checkerboard toggle, Help (9 topics + search), About (licence + Machine ID),
  and USB update steps. Settings save on this desktop automatically.

PASSPORT SHEET
- Remove background, pick White/Blue background and Passport size,
  choose 4/6/8-up and 4x6 or A4 paper, Make Passport Sheet, Save Sheet.
  Print at 100% / Actual size and cut on the guides.

BATCH MODE
- Set background/feather/touch-up/size first, then Open Batch Photos,
  Start Batch. Same settings apply to all; a bad photo is skipped and
  listed, the rest continue. Result downloads as one ZIP file.

NOTES
- Maintainability (v2.12): single version source, smoke tests.
- Shop safety (v2.11): warns before very large batches/photos,
  Quality is slower (strong PCs), licence expiry warns at 30/7/1 days.
- Fully offline. Photos never leave this computer. No account.
- Activation/settings live in Chrome's site data for this folder.
  Clearing Chrome data may require a new activation code.
- Updates: replace the folder from USB; activation usually survives
  if the folder path stays the same.
- Keep the folder together — index.html needs lib/ and model/ beside it.

Open source (MIT): https://github.com/fwesh001/design-lab-offline
AI models: u2netp (Fast) + MODNet (Quality). Runtime: ONNX Runtime Web.

TROUBLESHOOTING
- Always open with Start Design Lab.bat, not index.html directly.
- The launcher uses its own .chrome-profile folder so local AI files load
  even if Chrome is already open. First launch with new profile shows a
  new Machine ID - send it to ZCODE Studio for a fresh activation code.
- If Remove Background fails: click Run Check in the Log panel, then
  Copy Log (or Download Log) and send it to ZCODE Studio.
