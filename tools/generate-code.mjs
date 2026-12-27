#!/usr/bin/env node
/* Design Lab activation code generator — OWNER ONLY.
   Needs the private key file (never shipped, never committed):
     DESIGN_LAB_KEY=/path/to/activation-private-key.json \
       node tools/generate-code.mjs DL-XXXX-XXXX-XXXX-XXXX 90
   Second argument = days until expiry. */
import { readFileSync } from 'node:fs';
import { createPrivateKey, sign } from 'node:crypto';

const [machineId, daysArg] = process.argv.slice(2);
const days = parseInt(daysArg || '90', 10);
if (!machineId || !days) {
  console.error('Usage: node tools/generate-code.mjs <MACHINE-ID> <days>');
  process.exit(1);
}
const keyPath = process.env.DESIGN_LAB_KEY;
if (!keyPath) { console.error('Set DESIGN_LAB_KEY to the private key JSON path.'); process.exit(1); }
const { priv } = JSON.parse(readFileSync(keyPath, 'utf8'));
const expiry = Date.now() + days * 864e5;
const payload = `${machineId}|${expiry}`;
const sig = sign('sha256', Buffer.from(payload), {
  key: createPrivateKey({ key: priv, format: 'jwk' }),
  dsaEncoding: 'ieee-p1363',
});
console.log(`${expiry.toString(36)}.${sig.toString('base64url')}`);
console.error(`Machine: ${machineId}  Expires: ${new Date(expiry).toDateString()} (${days} days)`);
