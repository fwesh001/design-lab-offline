#!/usr/bin/env node
/* Bump the Design Lab version everywhere it must appear as a literal.
 * The app itself reads VERSION in app.js (single source; DOM [data-version]
 * and the log are filled from it). This script also updates the two
 * cache-bust query strings in index.html and the README.txt title, which
 * cannot be injected at runtime.
 *
 *   node tools/bump-version.mjs 2.13
 *
 * Then update the "What's new" paragraph in index.html and the READMEs,
 * run tools/smoke.mjs, commit in small pieces, push, rebuild the zip.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const next = process.argv[2];
if (!/^\d+\.\d+$/.test(next || '')) {
  console.error('Usage: node tools/bump-version.mjs <major.minor>  e.g. 2.13');
  process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const edit = (file, fn) => {
  const p = path.join(root, file);
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) { console.error('FAIL no change in ' + file); process.exit(1); }
  fs.writeFileSync(p, after);
  console.log('updated ' + file);
};
edit('app.js', s => s.replace(/var VERSION='[\d.]+'/, `var VERSION='${next}'`));
edit('index.html', s => s.replace(/(style\.css|app\.js)\?v=[\d.]+/g, `$1?v=${next}`));
edit('README.txt', s => s.replace(/^Design Lab v[\d.]+/m, `Design Lab v${next}`));
console.log('Version is now v' + next + ' — update What\'s new + READMEs, run tools/smoke.mjs.');
