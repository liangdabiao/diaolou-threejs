// shot.mjs — renders the page without a window and saves a picture, for checking a change before showing it.
//   node tools/shot.mjs out.png "view=hero&light=dusk" [width] [height]
// Needs playwright and a Chromium somewhere up the folder tree (this repository has them).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [, , out = 'shot.png', query = '', w = '1600', h = '1000'] = process.argv;
const page = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
let chromium; try { ({ chromium } = await import('playwright')); } catch { console.error('playwright is not installed anywhere above this folder'); process.exit(1); }

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pg = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors = [];
pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
pg.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
const t0 = Date.now();
await pg.goto(pathToFileURL(page).href + '?' + query);
try { await pg.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }); }
catch (e) { errors.push('[timeout] the page never became ready'); }
await pg.waitForTimeout(Number(process.env.WAIT ?? 900));
await pg.screenshot({ path: out });
const info = await pg.evaluate(() => window.__info ?? null);
console.log(`→ ${out}  (${Date.now() - t0} ms)`);
if (info) console.log(JSON.stringify(info));
for (const e of errors) console.log(e);
await browser.close();
process.exit(errors.length ? 1 : 0);
