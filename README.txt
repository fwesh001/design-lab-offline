Design Lab v2.19 — by ZCODE Studio
Offline background removal + passport/enlargement finishing for Windows 7.

START (shop PC)
1. Copy the whole "design-lab" folder to the desktop (USB is fine).
2. Set the Windows date and time correctly first (click the clock,
   bottom-right). A wrong date can stop the browser installer and
   the activation code from working.
3. Double-click "Start Design Lab.bat".
   - It opens the app in Chrome or Edge (109 is the last version
     of either for Windows 7). Internet Explorer cannot run it.
   - The .bat lets the browser load the AI model files from this
     folder. Without it, local files are blocked and Remove
     Background will fail.
   - NO CHROME/EDGE ON THE PC? Copy
     "MicrosoftEdge_X64_109.0.1518.140.exe" (134 MB, supplied
     separately by ZCODE Studio - it is not inside this zip)
     into this folder or onto the Desktop, then double-click
     "Start Design Lab.bat" again. It will offer to install
     Edge 109 for you; press a key, wait for the installer to
     finish, and Design Lab opens by itself. No internet needed.
     64-bit Windows only - check System type in Control Panel >
     System if unsure.
4. First run: the app shows a Machine ID. Send it to ZCODE Studio,
   paste the activation code you receive, click Activate.
   Codes expire and work on one desktop only.

USE
- Presets top: Passport White / Passport Blue / Enlargement (one tap
  sets background + print size). Beginner mode hides advanced panels.
- Passport Studio: after Remove Background the head is centred
  automatically (head 60-75% of the frame). Check the crown /
  eye line / chin guides and the Compliance check, adjust Zoom /
  Move / Straighten if needed. Sheet preview is the exact print. Click an adjustment tool on the
  top bar (Background / Fix Edges / Polish / Crop & Print / Sheet /
  Automate (was Batch)) to open it in the right column. Slider numbers can be typed
  directly into the small box beside each slider.
- Open Photo (or drag a photo in) -> Remove Background (key R).
  Keys: E Eraser, B Restore, H Pan, Z Zoom tool (click photo to zoom in, Alt/right-click out), Ctrl+S Save, Ctrl+Z Undo. Custom cursors (gold pointer, brush ring) can be turned off in Settings > Appearance.
- AI Model (Background panel): People (fast default), People+
  (cleaner on complex photos, about 2x slower, shop-PC safe),
  Objects (products), Beta (experimental near-Pro, optional 47 MB,
  single photos - close Photoshop/Corel first), or Pro (cleanest,
  optional 94 MB, 8 GB RAM + only, NOT for the 2 GB shop PC).
  Switch, then click Remove Background again. Offline Beta/Pro:
  copy the pack files into the app folder as instructed.
- Always open "Start Design Lab.bat", never index.html directly -
  direct opening can ask for a new activation code. If the PC date
  is wrong after a restart (e.g. 2010), fix the Windows date/time;
  your licence still works.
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
- Polish: Auto Enhance (one tap, sliders show what changed), then
  Exposure / Shadows / Highlights / Contrast / Warm-Cool / Colour,
  Skin (Portraiture - keeps eyes/hair sharp), Noise (grain + colour
  speckle), Sharpness, Vignette, B&W / Sepia. Drag the gold split
  on the photo to compare Before/After. Beginner mode shows Auto +
  Exposure + Skin only. Double-click a slider to reset it.
- Print Size: Passport 35x45mm or 2x2in, Enlargement 5x7 / 8x10 / 12x16,
  or Custom. Exports are 300 DPI.
- Save Photo as PNG or JPG.
- Settings (gear in left rail, or Ctrl+,): Dark / Light / Match Windows
  theme, accent colour, interface size, Beginner-mode default,
  checkerboard toggle, Help (9 topics + search), About (licence + Machine ID),
  and USB update steps. Settings save on this desktop automatically.

CROP & PRINT (PC / 5x7 / 8x10)
- Open Crop & Print, tap size: PC 4x6 postcard, 5x7, 8x10, 10x12,
  A6, A4, passport or Custom. Drag the gold frame to compose;
  corners/scroll zoom, Straighten fixes tilt.
- Keep the whole head including cap / gele / headtie inside the
  dashed safe margin. Fill crops edges; Fit cuts nobody (background
  fills gaps). Portrait/Landscape flips the frame.
- DPI badge: green sharp, amber okay, red will look soft (small
  WhatsApp photo printed big). Preview = exact saved file.
- Batch: PC / 5x7 / 8x10 recipes auto-centre each person.

PASSPORT SHEET
- Remove background, pick White/Blue background and Passport size,
  choose 4/6/8-up and 4x6 or A4 paper, Make Passport Sheet, Save Sheet.
  Print at 100% / Actual size and cut on the guides.

BATCH MODE
- Set background/feather/touch-up/size first, then Open Batch Photos,
  Start Batch. Same settings apply to all; a bad photo is skipped and
  listed, the rest continue. Result downloads as one ZIP file.

NOTES
- 2 GB RAM PCs (e.g. Pentium shop desktop): use the Fast model,
  close Photoshop/Corel before batch work, and keep batches to
  about 5-10 photos at a time. Quality model is for stronger PCs.
- Launcher (v2.13): finds Chrome/Edge/Brave in more places and
  offers the Edge 109 offline installer when no browser exists.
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
- "Chrome or Edge was not found": follow step 3 above - copy the
  Edge 109 installer beside the app/Desktop and run the .bat again.
- Always open with Start Design Lab.bat, not index.html directly.
- The launcher uses its own .chrome-profile folder so local AI files load
  even if Chrome is already open. First launch with new profile shows a
  new Machine ID - send it to ZCODE Studio for a fresh activation code.
- If Remove Background fails: click Run Check in the Log panel, then
  Copy Log (or Download Log) and send it to ZCODE Studio.
