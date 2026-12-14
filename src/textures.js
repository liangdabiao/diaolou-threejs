// textures.js — every texture is drawn at start-up on a canvas: no image files, nothing to download.
import * as THREE from 'three';
import { rng } from './lib.js';

// smooth value noise on a wrapping grid: `cells` random values across, eased in between — tiles seamlessly
function noise(size, cells) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = Math.random();
  const out = new Float32Array(size * size), s = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * s, y0 = Math.floor(fy), ty = fy - y0, y1 = (y0 + 1) % cells, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x * s, x0 = Math.floor(fx), tx = fx - x0, x1 = (x0 + 1) % cells, sx = tx * tx * (3 - 2 * tx);
      const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
      out[y * size + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
  }
  return out;
}
// octaves of it, finer and fainter: 0 … 1, mostly around 0.5
function fbm(size, octs, base = 4, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octs; o++) { const l = noise(size, base << o); for (let i = 0; i < out.length; i++) out[i] += l[i] * amp; total += amp; amp *= gain; }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
function hash(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function paint(size, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { const col = fn(x, y); d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return c;
}
function tex(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Colour maps are near white and tinted by the material's colour, so one drawing serves the wall, the cream trim and the panels.
// A tile of wall, granite, paving or concrete covers 4 m; brick 1.6 m; roof tiles 2 m; grass 5 m.
export function makeTextures() {
  const T = {};
  { // concrete plaster: soft blotches, rust-coloured streaks under ledges, faint formwork joints, fine grit
    const S = 1024, n1 = fbm(S, 7, 2), n2 = fbm(S, 5, 32), st = noise(S, 10), R = rng(3), grit = new Float32Array(S * S);
    for (let i = 0; i < grit.length; i++) grit[i] = R() - 0.5;
    T.wall = tex(paint(S, (x, y) => {
      let v = 0.955 + 0.11 * (n1[y * S + x] - 0.5) + 0.05 * (n2[y * S + x] - 0.5) + 0.03 * grit[y * S + x];
      const s = st[(Math.floor(y / 9) % S) * S + x];
      if (s > 0.58) v -= (s - 0.58) * 0.34;
      if (y % 256 < 2) v -= 0.035;
      return [252 * v, 245 * v, 233 * v];
    }));
    const g = fbm(512, 6, 16);
    T.wallBump = tex(paint(512, (x, y) => { const v = 128 + 80 * (g[y * 512 + x] - 0.5) + 44 * (hash(x, y) - 0.5); return [v, v, v]; }), false);
  }
  { // granite in courses: speckled grey, half-metre courses, metre blocks staggered, a shadow line and a lit edge on each joint
    const S = 1024, n = fbm(S, 5, 8);
    T.granite = tex(paint(S, (x, y) => {
      const row = y >> 7, jx = (x + ((row & 1) << 7)) & 255, jy = y & 127;
      let v = 0.94 + 0.12 * (n[y * S + x] - 0.5) + 0.09 * (hash(x, y) - 0.5);
      if (jy < 4 || jx < 4) v *= 0.58; else if (jy < 7 || jx < 7) v *= 1.09;
      return [178 * v, 173 * v, 162 * v];
    }));
  }
  { // paving: metre slabs, each a slightly different warm grey, dark joints
    const S = 1024, n = fbm(S, 6, 8);
    T.paving = tex(paint(S, (x, y) => {
      const jx = x & 255, jy = y & 255, t = 0.9 + 0.17 * hash(x >> 8, y >> 8);
      let v = t * (0.95 + 0.1 * (n[y * S + x] - 0.5) + 0.04 * (hash(x, y) - 0.5));
      if (jx < 5 || jy < 5) v *= 0.7; else if (jx < 8 || jy < 8) v *= 1.05;
      return [212 * v, 199 * v, 174 * v];
    }));
  }
  { // grass: patches of dry and of shaded green, then a few thousand blade strokes
    const S = 1024, n1 = fbm(S, 6, 8), n2 = fbm(S, 6, 32), c = paint(S, (x, y) => {
      const a = n1[y * S + x], b = n2[y * S + x], dry = Math.max(0, a - 0.5) * 2, dark = Math.max(0, 0.5 - a) * 2, k = 1 + 0.12 * (hash(x, y) - 0.5);
      return [(96 + 22 * dry - 16 * dark + 20 * (b - 0.5)) * k, (138 + 16 * dry - 20 * dark + 24 * (b - 0.5)) * k, (58 + 4 * dry - 8 * dark + 12 * (b - 0.5)) * k];
    });
    const ctx = c.getContext('2d'), R = rng(5);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const x = R() * S, y = R() * S, a = R() * Math.PI * 2, l = 3 + R() * 7;
      ctx.strokeStyle = R() < 0.5 ? 'rgba(40,80,24,0.34)' : 'rgba(176,204,96,0.28)'; ctx.lineWidth = 1 + R();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    T.grass = tex(c);
  }
  { // plain concrete with speckle: floors, the dome
    const S = 512, n = fbm(S, 6, 4);
    const draw = () => tex(paint(S, (x, y) => { const v = 0.95 + 0.09 * (n[y * S + x] - 0.5) + 0.05 * (hash(x, y) - 0.5); return [214 * v, 207 * v, 194 * v]; }));
    T.concrete = draw();
    T.domeTex = draw(); T.domeTex.repeat.set(10, 3);
  }
  { // grey roof tiles: rounded columns of tiles, each course overlapping the one below
    const S = 512, n = fbm(S, 5, 8);
    T.tiles = tex(paint(S, (x, y) => {
      const cx = x & 63, cy = y & 63;
      let v = 0.8 + 0.3 * Math.sin((cx / 64) * Math.PI);
      if (cy < 7) v *= 0.55; else if (cy < 11) v *= 1.12;
      v *= 0.94 + 0.12 * (n[y * S + x] - 0.5) + 0.04 * (hash(x, y) - 0.5);
      return [98 * v, 104 * v, 111 * v];
    }));
  }
  { // grey brick (青砖): thin courses, pale mortar
    const S = 512, n = fbm(S, 5, 4);
    T.brick = tex(paint(S, (x, y) => {
      const row = y >> 5, bx = (x + ((row & 1) << 6)) & 127, by = y & 31;
      let v = (0.93 + 0.14 * hash(bx >> 7, row)) * (0.96 + 0.08 * (n[y * S + x] - 0.5));
      if (by < 2 || bx < 2) v = 1.75;                                     // mortar
      return [104 * v, 110 * v, 112 * v];
    }));
  }
  { // painted timber
    const S = 256, n = fbm(S, 4, 4);
    T.wood = tex(paint(S, (x, y) => { const v = 0.86 + 0.14 * Math.sin(x * 0.33 + n[y * S + x] * 7) + 0.05 * (hash(x, y) - 0.5); return [124 * v, 80 * v, 52 * v]; }));
  }
  { // ripples as a normal map
    const S = 256, h = fbm(S, 6, 4, 0.55), k = 2.4;
    T.waterN = tex(paint(S, (x, y) => {
      const hx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)], hy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const nx = -hx * k, ny = -hy * k, l = Math.hypot(nx, ny, 1);
      return [(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
    }), false);
    T.waterN.repeat.set(9, 6);
  }
  { // leaf clutter, as a bump map
    const g = fbm(512, 6, 24);
    T.leafBump = tex(paint(512, (x, y) => { const v = 128 + 110 * (g[y * 512 + x] - 0.5); return [v, v, v]; }), false);
  }
  T.grass.repeat.set(140, 140);
  return T;
}
