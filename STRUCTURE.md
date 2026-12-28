# Design Lab — structure & release checklist

Offline folder app for Windows 7 shop PCs (Chrome 109). No build step:
`index.html` + `style.css` + `app.js` load directly from disk via
`Start Design Lab.bat` (dedicated `.chrome-profile`, file-access flag).
Keep it that way — anything needing a bundler breaks the USB workflow.

## Files

| Path | What |
|---|---|
| `index.html` | All markup: lock screen, rail, top adjustment bar, panels, dock, settings/help/lightbox modals. Version text is `<span data-version>` placeholders. |
| `style.css` | All styles, section-commented in version order. Theme/accent/type-scale are CSS variables set pre-paint by the inline head script. |
| `app.js` | All logic (~2,100 lines, section banners). `VERSION` at the top is the single version source. |
| `lib/` | ONNX Runtime Web (`ort.min.js` + WASM). Do not edit. |
| `model/` | `modnet.onnx` (People, 25 MB, default) + `u2netp.onnx` (Objects, 5 MB). Pro BiRefNet-Lite 512 fp16 (94 MB) is NOT in repo/zip: online it downloads from Hugging Face into Cache Storage; offline Pro pack file is copied into `model/` by hand (gitignored). |
| `help/` | Small screenshots shown in Help topics. |
| `logo.svg`, favicons | Cutout-portrait mark (v2.3). |
| `README.txt` | Shop-facing steps (goes in the zip). |
| `tools/generate-code.mjs` | Owner-only activation code generator. Needs `DESIGN_LAB_KEY`. **Never in the shop zip.** |
| `tools/smoke.mjs` | Automated smoke test (below). Not in the shop zip. |
| `tools/bump-version.mjs` | Version bump (below). Not in the shop zip. |

## app.js sections (in order)

Log tracker → licence/activation → image load/render → AI remove
(People/Objects/Pro, `graphOptimizationLevel:'basic'` — do not remove, larger
models hang without it) → feather/brush/undo → touch-up → print sizes +
face-centre crop → sheet → batch queue/recipe/review → centre progress →
lightbox → custom components (selects/toasts/modal) → sound/music →
cursors/brush ring → panel resize → settings/themes → Help topics/search
→ `init()` wiring + shortcuts.

State that must survive: `dl_settings` + licence in localStorage of the
dedicated profile; replacing the folder in the same location keeps both.

## Version bump

```bash
node tools/bump-version.mjs 2.13   # VERSION + cache-bust queries + README.txt title
```

Then by hand: "What's new" paragraph in `index.html`, feature bullet in
`README.md`, notes line in `README.txt`. Historical version mentions in
changelog text stay as-is.

## Smoke test (before every push)

```bash
DESIGN_LAB_KEY=/path/to/activation-private-key.json node tools/smoke.mjs
```

Checks: version single-source in DOM, lock screen, activation, photo
load → Remove → Save download, batch panel, Help search, batch of 2 →
ZIP ready, 1024×768 overflow, zero page errors. Needs `puppeteer-core`
+ Chromium — see the header of `tools/smoke.mjs` for `SMOKE_MODULES` /
`CHROME_PATH`. Without the key it checks lock + version only and reports
the rest as SKIP.

## Release

1. Bump version (above), update What's new + READMEs.
2. `tools/smoke.mjs` green.
3. Small commits, push to `main` (GitHub Pages test site auto-updates:
   https://fwesh001.github.io/design-lab-offline/ — hard-refresh, check
   the footer version; Pages can take ~1 min to flip).
4. Rebuild `design-lab-mvp.zip` from the app folder **excluding**
   `tools/`, `.git/`, `.chrome-profile/`, and any key material; verify
   zip integrity and that no private key/generator is inside.
5. Real Win7 shop PC remains the final check — headless Chromium is
   newer than Chrome 109.
