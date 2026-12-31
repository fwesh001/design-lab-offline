#!/usr/bin/env node
/* Design Lab smoke test — run before every push (audit Batch D, H1).
 *
 *   DESIGN_LAB_KEY=/path/to/activation-private-key.json node tools/smoke.mjs
 *
 * Needs puppeteer-core + a Chromium. Resolution order:
 *   1. SMOKE_MODULES=/path/to/node_modules  (dir containing puppeteer-core
 *      and optionally @sparticuz/chromium)
 *   2. plain `puppeteer-core` / `@sparticuz/chromium` imports
 *   3. CHROME_PATH=/path/to/chrome with puppeteer-core from (1) or (2)
 * Without DESIGN_LAB_KEY it still checks the lock screen + version wiring,
 * then skips the activated flow (reported as SKIP, not PASS).
 * Exit code 1 on any FAIL. Screenshots: SMOKE_SHOT=/path.png (optional).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
function assert(c, m) { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) { fails++; process.exitCode = 1; } }
function skip(m) { console.log('SKIP ' + m); }

async function loadModule(name) {
  const base = process.env.SMOKE_MODULES;
  if (base) {
    const { createRequire } = await import('node:module');
    const req = createRequire(path.join(base, 'noop.js'));
    const resolved = req.resolve(name, { paths: [base] });
    return (await import(pathToFileURL(resolved).href)).default;
  }
  return (await import(name)).default;
}

const puppeteer = await loadModule('puppeteer-core').catch(() => null);
if (!puppeteer) { console.error('FAIL puppeteer-core not found — set SMOKE_MODULES or install it'); process.exit(1); }
let exe = process.env.CHROME_PATH;
if (!exe) {
  const chromium = await loadModule('@sparticuz/chromium').catch(() => null);
  if (chromium) exe = await chromium.executablePath();
}
if (!exe) { console.error('FAIL no Chromium — set CHROME_PATH or install @sparticuz/chromium'); process.exit(1); }

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-smoke-'));
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-smoke-dl-'));
const browser = await puppeteer.launch({
  executablePath: exe, headless: true, protocolTimeout: 600000, userDataDir: profile,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server',
    '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errs = [];
  page.on('pageerror', e => { errs.push(e.message); console.log('[pageerror]', e.message); });
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });

  await page.goto(pathToFileURL(path.join(root, 'index.html')).href, { waitUntil: 'load' });
  await sleep(800);

  // Version: single source — every [data-version] filled, all identical.
  let s = await page.evaluate(() => ({
    vers: [...document.querySelectorAll('[data-version]')].map(e => e.textContent),
    mid: document.getElementById('machineId')?.textContent || '',
    lockVisible: !document.getElementById('lockScreen')?.hidden,
  }));
  assert(s.vers.length >= 5 && s.vers.every(v => /^v\d+\.\d+$/.test(v)) && new Set(s.vers).size === 1,
    'version single-source in DOM: ' + JSON.stringify(s.vers));
  assert(/^DL-[0-9A-F-]{19}$/.test(s.mid), 'lock screen Machine ID: ' + s.mid);
  const version = s.vers[0];

  if (!process.env.DESIGN_LAB_KEY) {
    skip('activated flow (set DESIGN_LAB_KEY to run it)');
  } else {
    const code = execSync(
      `node ${JSON.stringify(path.join(root, 'tools/generate-code.mjs'))} ${s.mid} 365`,
      { encoding: 'utf8', env: { ...process.env } }).trim().split(/\s+/).pop();
    await page.type('#codeInput', code);
    await page.click('#activateBtn');
    await sleep(1500);
    s = await page.evaluate(() => ({
      badge: document.getElementById('licenceBadge')?.textContent || '',
      footer: document.querySelector('.ver')?.textContent || '',
    }));
    assert(/Licensed/.test(s.badge), 'activation: ' + s.badge);
    assert(s.footer.includes(version), 'footer shows ' + version);

    // Editor: load sample photo, remove background (Fast model), save.
    const sample = path.join(root, 'help', 'editor.jpg');
    await (await page.$('#fileInput')).uploadFile(sample);
    await sleep(1200);
    assert(await page.evaluate(() => !document.getElementById('removeBtn').disabled), 'photo loaded, Remove enabled');
    await page.click('#removeBtn');
    await page.waitForFunction(
      () => /removed|done/i.test(document.getElementById('status')?.textContent || ''),
      { timeout: 120000 }).catch(() => {});
    s = await page.evaluate(() => document.getElementById('status')?.textContent || '');
    assert(/removed/i.test(s), 'background removed: ' + s);
    await page.click('#saveBtn');
    await sleep(2500);
    const saved = fs.readdirSync(downloads).filter(f => /\.(png|jpe?g)$/i.test(f));
    assert(saved.length >= 1, 'save downloaded: ' + saved.join(','));

    // Polish: Auto Enhance moves sliders, split compare renders.
    await page.click('#adjustBar [data-panel="touchup"]');
    await sleep(400);
    await page.click('#autoEnhanceBtn');
    await sleep(600);
    s = await page.evaluate(() => ({
      title: document.getElementById('panelTitle')?.textContent || '',
      sharp: +document.getElementById('sharpness').value, colour: +document.getElementById('colour').value, warm: +document.getElementById('warmCool').value, exposure: +document.getElementById('exposure').value, shadows: +document.getElementById('shadows').value, contrast: +document.getElementById('contrast').value,
      split: +document.getElementById('polishSplit').value,
    }));
    assert(s.title === 'Polish' && s.sharp >= 16 && s.colour >= 8 && s.shadows >= 10 && s.contrast >= 6 && Math.abs(s.warm) <= 18 && s.exposure >= 0 && s.split === 52,
      'polish auto enhance + split: ' + JSON.stringify(s));

    // Gaussian Blur: background preset + whole blur + brush controls.
    await page.click('#adjustBar [data-panel="background"]');
    await sleep(300);
    await page.click('[data-bg-blur="18"]');
    await sleep(500);
    s = await page.evaluate(() => ({
      bgBlur: +document.getElementById('bgBlur').value,
      studioSel: document.querySelector('[data-bg-blur="18"]').classList.contains('sel'),
      whole: !!document.getElementById('wholeBlur'),
      brushBtn: !!document.getElementById('blurBrushBtn'),
      railBlur: !!document.getElementById('railBlur'),
    }));
    assert(s.bgBlur === 18 && s.studioSel && s.whole && s.brushBtn && s.railBlur,
      'gaussian blur UI: ' + JSON.stringify(s));
    await page.click('[data-bg-blur="0"]');
    await sleep(300);

    // Panels + Help search.
    await page.click('#adjustBar [data-panel="automate"]');
    await sleep(400);
    s = await page.evaluate(() => ({
      ws: !document.getElementById('batchWorkspace').hidden,
      steps: document.querySelectorAll('.auto-step').length,
      summary: document.getElementById('autoSummary')?.textContent || '',
      noBatchTab: !document.querySelector('[data-panel="batch"]'),
      noRecipe: !document.getElementById('batchRecipeSel'),
    }));
    assert(s.ws && s.steps === 7 && /Remove/.test(s.summary) && s.noBatchTab && s.noRecipe,
      'automate panel, 7 checkbox steps, no Batch/recipe UI: ' + JSON.stringify(s));
    // v2.31: Automate model + Crop (size/orientation/Fill-Fit) + Save
    // (format/ZIP-each) are custom styled selects (not native, not
    // cards/chips). Remaining short choices stay chips; print size is
    // the other custom dropdown.
    s = await page.evaluate(() => {
      const vis = el => !!el && el.getClientRects().length > 0;
      const nativeVisible = [...document.querySelectorAll('select')].filter(vis).map(x => x.id);
      const wrap = id => !!document.getElementById(id + '-wrap');
      const label = id => document.querySelector('#' + id + '-wrap .csel-label')?.textContent || '';
      return {
        nativeVisible,
        modelCards: document.querySelectorAll('.auto-model-card').length,
        modelWrap: wrap('aModel'), modelLabel: label('aModel'),
        cropWraps: ['aCropSize', 'aOrient', 'aFit'].map(wrap),
        cropLabels: ['aCropSize', 'aOrient', 'aFit'].map(label),
        saveWraps: ['aFmt', 'aSaveMode'].map(wrap),
        saveLabels: ['aFmt', 'aSaveMode'].map(label),
        cropSaveChips: document.querySelectorAll(
          '#aCropSize-ui,#aOrient-ui,#aFit-ui,#aFmt-ui,#aSaveMode-ui,.size-chip').length,
        chipSelects: document.querySelectorAll('.chip-select').length,
        dropdowns: document.querySelectorAll('.csel').length,
      };
    });
    assert(s.nativeVisible.length === 0 && s.modelCards === 0 && s.modelWrap && /People/.test(s.modelLabel)
      && s.cropWraps.every(Boolean) && /5×7/.test(s.cropLabels[0]) && /Portrait/.test(s.cropLabels[1]) && /Fill/.test(s.cropLabels[2])
      && s.saveWraps.every(Boolean) && /JPG/.test(s.saveLabels[0]) && /ZIP/.test(s.saveLabels[1])
      && s.cropSaveChips === 0 && s.chipSelects === 7 && s.dropdowns === 7,
      'automate model/crop/save custom selects: ' + JSON.stringify(s));
    // Crop + Save custom selects actually pick and sync the summary.
    for (const [wrapId, optIdx] of [['aCropSize-wrap', 3], ['aOrient-wrap', 1], ['aFit-wrap', 1], ['aFmt-wrap', 1], ['aSaveMode-wrap', 1]]) {
      await page.evaluate(id => document.querySelector('#' + id + ' .csel-btn').scrollIntoView({ block: 'center' }), wrapId);
      await page.click('#' + wrapId + ' .csel-btn');
      await sleep(200);
      await page.evaluate(([id, i]) => document.querySelectorAll('#' + id + ' .csel-opt')[i].click(), [wrapId, optIdx]);
      await sleep(200);
    }
    s = await page.evaluate(() => ({
      crop: document.getElementById('aCropSize').value,
      orient: document.getElementById('aOrient').value,
      fit: document.getElementById('aFit').value,
      fmt: document.getElementById('aFmt').value,
      mode: document.getElementById('aSaveMode').value,
      labels: ['aCropSize', 'aOrient', 'aFit', 'aFmt', 'aSaveMode']
        .map(id => document.querySelector('#' + id + '-wrap .csel-label')?.textContent || ''),
      summary: document.getElementById('autoSummary')?.textContent || '',
    }));
    assert(s.crop === '2400x3000' && s.orient === 'landscape' && s.fit === 'fit' && s.fmt === 'png' && s.mode === 'each'
      && /8×10/.test(s.labels[0]) && /Landscape/.test(s.labels[1]) && /PNG/.test(s.labels[3])
      && /8×10/.test(s.summary) && /PNG/.test(s.summary),
      'automate crop/save custom select picks sync: ' + JSON.stringify(s));
    // Restore the default 5x7 JPG ZIP action for the run below (preset
    // click also proves presets sync the custom select labels).
    await page.evaluate(() => [...document.querySelectorAll('#autoPresets button')]
      .find(b => /5×7 Polish/.test(b.textContent))?.click());
    await sleep(400);
    s = await page.evaluate(() => ({
      crop: document.getElementById('aCropSize').value,
      fmt: document.getElementById('aFmt').value,
      mode: document.getElementById('aSaveMode').value,
      cropLabel: document.querySelector('#aCropSize-wrap .csel-label')?.textContent || '',
    }));
    assert(s.crop === '1500x2100' && s.fmt === 'jpg' && s.mode === 'zip' && /5×7/.test(s.cropLabel),
      'preset syncs crop/save custom selects back: ' + JSON.stringify(s));
    // Open the custom model dropdown and pick People+ from its list.
    await page.evaluate(() => document.querySelector('#aModel-wrap .csel-btn').scrollIntoView({ block: 'center' }));
    await page.click('#aModel-wrap .csel-btn');
    await sleep(300);
    s = await page.evaluate(() => ({
      open: document.getElementById('aModel-wrap').classList.contains('open'),
      opts: [...document.querySelectorAll('#aModel-wrap .csel-opt')].map(o => o.textContent.trim()),
    }));
    assert(s.open && s.opts.length === 5 && /People\+/.test(s.opts[1]),
      'automate model custom dropdown opens with 5 options: ' + JSON.stringify(s));
    await page.evaluate(() => document.querySelectorAll('#aModel-wrap .csel-opt')[1].click());
    await sleep(300);
    s = await page.evaluate(() => ({
      model: document.getElementById('aModel').value,
      label: document.querySelector('#aModel-wrap .csel-label')?.textContent || '',
      open: document.getElementById('aModel-wrap').classList.contains('open'),
      summary: document.getElementById('autoSummary')?.textContent || '',
    }));
    assert(s.model === 'peopleplus' && /People\+/.test(s.label) && !s.open && /People\+/.test(s.summary),
      'automate model custom select pick syncs: ' + JSON.stringify(s));
    // Back to People for the Automate run below.
    await page.click('#aModel-wrap .csel-btn');
    await sleep(200);
    await page.evaluate(() => document.querySelectorAll('#aModel-wrap .csel-opt')[0].click());
    await sleep(200);
    await page.click('#railSettings');
    await sleep(400);
    await page.evaluate(() => [...document.querySelectorAll('button')]
      .find(b => b.textContent.trim() === 'Help & shortcuts')?.click());
    await sleep(400);
    await page.type('#helpSearch', 'hair');
    await sleep(600);
    s = await page.evaluate(() => document.querySelectorAll('#helpTopic mark').length);
    assert(s > 0, 'help search highlights: ' + s);
    await page.keyboard.press('Escape');
    await sleep(300);

    // Automate: queue 2 copies, run ticked steps, ZIP ready.
    await page.click('#adjustBar [data-panel="automate"]');
    await sleep(300);
    await (await page.$('#batchInput')).uploadFile(sample, path.join(root, 'help', 'batch.jpg'));
    await sleep(800);
    await page.click('#batchStartBtn');
    await sleep(600);
    // pre-flight warnings (small photos for 5x7) -> Start anyway
    await page.evaluate(() => { const b = document.getElementById('modalConfirm');
      if (b && !document.getElementById('modalBackdrop').hidden) b.click(); });
    await page.waitForFunction(
      () => /finished/.test(document.getElementById('batchStatus')?.textContent || ''), { timeout: 180000 }).catch(() => {});
    s = await page.evaluate(() => ({
      zip: document.getElementById('batchZipBtn')?.textContent || '',
      status: document.getElementById('batchStatus')?.textContent || '',
      log: document.getElementById('logBox')?.textContent || '',
    }));
    assert(/\(2\)/.test(s.zip), 'automate done, ZIP ready: ' + s.zip + ' / ' + s.status);
    // Default action is 5x7 Polish: passport head check must not fire.
    assert(!/passport head/.test(s.log),
      'no false passport-head flag on 5x7 automate run');

    // Movable FABs: drag both handles, snap + persist, reset music.
    await page.evaluate(() => { document.getElementById('miniPlayer').hidden = false; document.getElementById('batchMini').hidden = false; document.body.classList.add('batch-mini-on'); });
    await sleep(200);
    for (const sel of ['[data-fab-handle="music"]', '[data-fab-handle="automate"]']) {
      const box = await (await page.$(sel)).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(18, 18, { steps: 12 });
      await page.mouse.up();
      await sleep(150);
    }
    s = await page.evaluate(() => ({
      saved: JSON.parse(localStorage.getItem('dl_fab_positions_v1') || '{}'),
      music: document.getElementById('miniPlayer').getBoundingClientRect().toJSON(),
      automate: document.getElementById('batchMini').getBoundingClientRect().toJSON(),
    }));
    assert(s.saved.music && s.saved.automate && s.music.left <= 13 && s.music.top <= 13 && s.automate.left <= 13 && s.automate.top <= 13,
      'movable FABs drag/snap/persist: ' + JSON.stringify(s.saved));
    await page.evaluate(() => document.querySelector('[data-fab-handle="music"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    s = await page.evaluate(() => JSON.parse(localStorage.getItem('dl_fab_positions_v1') || '{}'));
    assert(!s.music && !!s.automate, 'movable FAB double-click reset: ' + JSON.stringify(s));
  }

  // Automate progress backdrop must cover the whole viewport (v2.26:
  // it used to stop 302px short of the right edge, leaving a bright strip).
  for (const w of [1920, 1440, 1024]) {
    await page.setViewport({ width: w, height: w === 1024 ? 768 : 900 });
    await sleep(250);
    s = await page.evaluate(() => {
      const ov = document.getElementById('batchOverlay');
      ov.hidden = false;
      const r = ov.getBoundingClientRect();
      const c = ov.querySelector('.batch-card').getBoundingClientRect();
      ov.hidden = true;
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, iw: innerWidth, ih: innerHeight,
        cx: Math.abs((c.left + c.right) / 2 - innerWidth / 2),
        stats: [...ov.querySelectorAll('.batch-stat span')].map(el => el.textContent),
        flagged: document.getElementById('batchStatFlagged')?.textContent };
    });
    assert(s.l === 0 && s.t === 0 && s.r === s.iw && s.b === s.ih && s.cx <= 1,
      `automate overlay full viewport + centred card @${w}: ` + JSON.stringify(s));
    assert(JSON.stringify(s.stats) === JSON.stringify(['Done','Flagged','Failed','Left','Elapsed']) && s.flagged !== undefined,
      `automate modal 5 stat cards incl Flagged @${w}: ` + JSON.stringify(s.stats));
  }

  await page.setViewport({ width: 1024, height: 768 });
  await sleep(400);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    '1024x768 no horizontal overflow');
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT });
  assert(errs.length === 0, '0 page errors ' + errs.join('; '));
} finally {
  await browser.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
console.log(fails ? `SMOKE FAILED (${fails})` : 'SMOKE OK');
