# Design Lab

Offline background removal + passport/enlargement photo finishing for
**Windows 7** shop PCs. By [ZCODE Studio](https://studio.zabdiel.tech).

- One-click AI cutout (u2netp via ONNX Runtime Web, WASM) — fully local,
  photos never leave the computer.
- Background: transparent / white / blue / red / custom colour.
- CS6-style fixes: feather, eraser + restore brush, undo/redo.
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

MIT. Bundled: ONNX Runtime Web (MIT), u2netp weights (Apache-2.0).

TROUBLESHOOTING
- Always open with Start Design Lab.bat, not index.html directly.
- The launcher uses its own .chrome-profile folder so local AI files load
  even if Chrome is already open. First launch with new profile shows a
  new Machine ID - send it to ZCODE Studio for a fresh activation code.
- If Remove Background fails: click Run Check in the Log panel, then
  Copy Log (or Download Log) and send it to ZCODE Studio.
