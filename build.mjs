// build.mjs — no dependencies:  node build.mjs   →  index.html, one file that opens by double-click, offline.
// What it does:
//   • stitches src/*.js into one module (the files share one scope; imports between them are dropped, `export` is dropped);
//   • maps `three` and the add-ons to data: URLs in an import map, rewriting the add-ons' relative imports to match —
//     so the page fetches nothing from disk, which a browser refuses to do over file:// anyway;
//   • puts both into src/page.html.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url)), rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const ORDER = ['lib.js', 'textures.js', 'materials.js', 'sky.js', 'tower.js', 'site.js', 'main.js'];
const vendor = path.join(dir, 'vendor'), jsm = path.join(vendor, 'examples/jsm');

// ---- 1. the sources: one module, with every outside import collected at the top
const ext = new Map();                                   // specifier → Set of import clauses
let body = '';
const top = new Map();                                  // the files share one scope: a name declared twice would stop the page
for (const f of ORDER) {
  if (!fs.existsSync(path.join(dir, 'src', f))) continue;
  let src = rd('src/' + f);
  src = src.replace(/^import\s+(\*\s+as\s+\w+)\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (m, clause, spec) => { addImport(spec, clause); return ''; });
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (m, names, spec) => { if (!spec.startsWith('.')) addImport(spec, names); return ''; });
  if (/^\s*import\b/m.test(src)) throw new Error(`${f}: an import this script does not understand (keep imports on one line, from './x.js' or from 'three/…')`);
  for (const m of src.matchAll(/^(?:export\s+)?(?:const|let|class|function)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (top.has(m[1])) throw new Error(`${f} declares ${m[1]}, which ${top.get(m[1])} already declares`);
    top.set(m[1], f);
  }
  body += `\n// ═══ ${f} ═══════════════════════════════════════════════════════════════════════════════\n` + src.replace(/^export\s+/gm, '');
}
function addImport(spec, clause) { const list = clause.split(',').map((s) => s.trim()).filter(Boolean); if (!ext.has(spec)) ext.set(spec, new Set()); for (const c of list) ext.get(spec).add(c); }
const imports = [...ext].map(([spec, clauses]) => [...clauses].some((c) => c.startsWith('*'))
  ? `import ${[...clauses].find((c) => c.startsWith('*'))} from '${spec}';`
  : `import { ${[...clauses].join(', ')} } from '${spec}';`).join('\n');

// ---- 2. three and its add-ons as data: URLs
const need = [...ext.keys()].filter((s) => s !== 'three' && s.startsWith('three/'));
const files = new Map();                                 // absolute path → rewritten source
const walk = (abs) => {
  if (files.has(abs)) return;
  files.set(abs, '');
  const src = fs.readFileSync(abs, 'utf8').replace(/\bfrom\s*(['"])([^'"]+)\1/g, (m, q, spec) => {
    if (!spec.startsWith('.')) return m;
    const target = path.resolve(path.dirname(abs), spec);
    walk(target);
    return `from 'three/examples/jsm/${path.relative(jsm, target).split(path.sep).join('/')}'`;
  });
  files.set(abs, src);
};
for (const s of need) walk(path.join(vendor, s.slice(6)));
const data = (src) => 'data:text/javascript;charset=utf-8;base64,' + Buffer.from(src, 'utf8').toString('base64');
const map = { imports: { three: data(fs.readFileSync(path.join(vendor, 'build/three.module.min.js'))) } };
for (const [abs, src] of files) map.imports['three/examples/jsm/' + path.relative(jsm, abs).split(path.sep).join('/')] = data(src);

// ---- 3. the page
const html = rd('src/page.html')
  .replace('/*IMPORTMAP*/', () => JSON.stringify(map))
  .replace('/*APP*/', () => imports + body.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log(`index.html  ${(html.length / 1048576).toFixed(2)} MB  ·  ${files.size} add-ons  ·  ${(body.split('\n').length)} lines of source`);
