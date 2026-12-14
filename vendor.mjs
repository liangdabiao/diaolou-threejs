// vendor.mjs — run once:  node vendor.mjs <folder of an installed three package>
// Copies three's core build and every add-on the sources import (and whatever those import) into vendor/, so that
// build.mjs afterwards needs nothing but Node.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url)), src = path.join(dir, 'src'), out = path.join(dir, 'vendor');
const three = path.resolve(process.argv[2] ?? '');
if (!three || !fs.existsSync(path.join(three, 'build/three.module.min.js'))) { console.error('usage: node vendor.mjs <…/node_modules/three>'); process.exit(1); }

const specs = new Set();
for (const f of fs.readdirSync(src)) if (f.endsWith('.js')) for (const m of fs.readFileSync(path.join(src, f), 'utf8').matchAll(/from\s+['"](three\/[^'"]+)['"]/g)) specs.add(m[1]);
const copy = (rel) => { const to = path.join(out, rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(three, rel), to); return to; };

copy('build/three.module.min.js');
const seen = new Set();
const walk = (rel) => {
  if (seen.has(rel)) return;
  seen.add(rel);
  const abs = path.join(three, rel);
  copy(rel);
  for (const m of fs.readFileSync(abs, 'utf8').matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) {
    const s = m[1];
    if (s.startsWith('.')) walk(path.relative(three, path.resolve(path.dirname(abs), s)).split(path.sep).join('/'));
    else if (s.startsWith('three/')) walk(s.slice(6));
    else if (s !== 'three') throw new Error(`add-on ${rel} imports "${s}", which this project does not vendor`);
  }
};
for (const s of specs) walk(s.slice(6));
console.log(`vendor/: three.module.min.js + ${seen.size} add-on files`);
