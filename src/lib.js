// lib.js — the geometry toolbox: a builder that merges parts per material, opening outlines, walls with openings, profiles, lofts.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);
export const FACE_ROT = [0, Math.PI / 2, Math.PI, -Math.PI / 2];   // the front (+z), right (+x), back (−z) and left (−x) faces
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const P = (x, y) => new THREE.Vector2(x, y);
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// a placing: move, turn about y, scale
export const xf = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(sx, sy, sz));
export const mul = (...ms) => (ms.length === 1 ? ms[0].clone() : ms.reduce((a, b) => a.clone().multiply(b)));
export const move = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
export const rotX = (a) => new THREE.Matrix4().makeRotationX(a);
export const rotY = (a) => new THREE.Matrix4().makeRotationY(a);
export const rotZ = (a) => new THREE.Matrix4().makeRotationZ(a);

export function rng(seed) { let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// planar UVs in metres, each triangle by its dominant normal axis: a wall, its reveals and its mouldings then share one texture scale
export function projectUV(g, scale = 1) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < 3; k++) { nx += Math.abs(n.getX(i + k)); ny += Math.abs(n.getY(i + k)); nz += Math.abs(n.getZ(i + k)); }
    for (let k = 0; k < 3; k++) {
      const j = i + k, x = p.getX(j), y = p.getY(j), z = p.getZ(j);
      if (ny >= nx && ny >= nz) { uv[j * 2] = x * scale; uv[j * 2 + 1] = z * scale; }
      else if (nx >= nz) { uv[j * 2] = z * scale; uv[j * 2 + 1] = y * scale; }
      else { uv[j * 2] = x * scale; uv[j * 2 + 1] = y * scale; }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Collects geometries per material and merges each lot into one mesh: a thousand window bars still cost one draw call.
export class Builder {
  constructor() { this.parts = new Map(); this.uvScale = new Map(); }
  // materials registered here get UVs in metres whatever geometry they receive: one texture tile spans 1 / scale metres
  metreUVs(names, scale = 0.25) { for (const n of names) this.uvScale.set(n, scale); }
  add(name, geo, ...ms) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.clearGroups();
    if (ms.length) g.applyMatrix4(mul(...ms));
    const scale = this.uvScale.get(name);
    if (scale) projectUV(g, scale);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.parts.has(name)) this.parts.set(name, []);
    this.parts.get(name).push(g);
  }
  box(name, w, h, d, x, y, z, ry = 0) { this.add(name, box(w, h, d), xf(x, y, z, ry)); }
  // one mesh per material
  build(mats, parent, { shadow = true } = {}) {
    const out = [];
    for (const [name, list] of this.parts) {
      if (!mats[name]) throw new Error(`no material "${name}"`);
      const mesh = new THREE.Mesh(list.length === 1 ? list[0] : mergeGeometries(list, false), mats[name]);
      mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = shadow; parent.add(mesh); out.push(mesh);
    }
    return out;
  }
}

// ---- outlines. Each runs from its bottom left round to its bottom right, so a band between two of them closes along the bottom.
export function archPoints(cx, y0, w, h, rise, seg = 14) {
  const r = w / 2, s = y0 + h - rise, pts = [P(cx - r, y0), P(cx - r, s)];
  if (rise > 1e-4) {
    let R = r, cy = s, a0 = Math.PI, a1 = 0;
    if (Math.abs(rise - r) > 1e-3) { R = (r * r + rise * rise) / (2 * rise); cy = y0 + h - R; const a = Math.acos(Math.min(1, r / R)); a0 = Math.PI - a; a1 = a; }
    for (let i = 1; i < seg; i++) { const t = a0 + (a1 - a0) * (i / seg); pts.push(P(cx + R * Math.cos(t), cy + R * Math.sin(t))); }
    pts.push(P(cx + r, s));
  } else pts.push(P(cx + r, s));
  pts.push(P(cx + r, y0));
  return pts;
}
export function rectPoints(cx, y0, w, h) { return [P(cx - w / 2, y0), P(cx - w / 2, y0 + h), P(cx + w / 2, y0 + h), P(cx + w / 2, y0)]; }
export function circlePoints(cx, cy, r, seg = 24) { return Array.from({ length: seg }, (_, i) => { const t = (i / seg) * Math.PI * 2; return P(cx + Math.cos(t) * r, cy + Math.sin(t) * r); }); }
export function polyShape(pts, Type = THREE.Shape) { const s = new Type(); pts.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y))); s.closePath(); return s; }

// A wall with openings: `width × height`, one hole per outline, `thick` deep (local z from 0 to `thick`). The outlines are in
// the wall's own coordinates, counting from its base — not from the ground.
// Cut without earcut. The face is sliced into vertical strips at the x of every vertex of every opening, and in a strip the
// wall is simply the strip's height minus the openings' heights there: stacked trapezoids, two triangles each. It wants each
// opening to be upright — cut by a vertical line it gives one height range — which windows, doors, slits and a round medallion
// all are. (An ExtrudeGeometry would cut the same outlines just as well; this way the result is exact and flat-shaded, and an
// opening that stuck out over the top edge — which is what a triangulator silently mishandles — has nowhere to hide.)
export function wallGeometry(width, height, thick, holes = []) {
  const pos = [], nrm = [];
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) => { pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); };
  // the height range of an outline where the vertical line x crosses it (null where it does not)
  const span = (pts, x) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((x - a.x) * (x - b.x) > 1e-12) continue;                                    // this edge does not reach x
      if (Math.abs(a.x - b.x) < 1e-12) { lo = Math.min(lo, a.y, b.y); hi = Math.max(hi, a.y, b.y); }    // a vertical edge: its whole height
      else { const y = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    return lo === Infinity ? null : [lo, hi];
  };
  const strip = (xa, xb, depth) => {                                                  // the wall between two vertical lines
    const spans = holes.map((pts) => [span(pts, xa), span(pts, xb)]);
    // between the two lines an opening's edges must be straight: test the middle, and split the strip if they are not
    const bent = (i, a, b) => { const m = span(holes[i], (xa + xb) / 2); return !m || Math.abs(m[0] - (a[0] + b[0]) / 2) > 1e-7 || Math.abs(m[1] - (a[1] + b[1]) / 2) > 1e-7; };
    if (depth < 8 && spans.some(([a, b], i) => a && b && bent(i, a, b))) { strip(xa, (xa + xb) / 2, depth + 1); strip((xa + xb) / 2, xb, depth + 1); return; }
    const open = spans.filter((s) => s[0] && s[1]).sort((p, q) => p[0][0] - q[0][0]);
    let fa = 0, fb = 0;                                                               // the underside of the next band, at xa and at xb
    const band = (ta, tb) => {
      if (ta - fa < 1e-7 && tb - fb < 1e-7) return;
      tri(xa, fa, thick, xb, fb, thick, xb, tb, thick, 0, 0, 1); tri(xa, fa, thick, xb, tb, thick, xa, ta, thick, 0, 0, 1);    // the outer face …
      tri(xa, fa, 0, xb, tb, 0, xb, fb, 0, 0, 0, -1); tri(xa, fa, 0, xa, ta, 0, xb, tb, 0, 0, 0, -1);                          // … and the inner one
    };
    for (const [a, b] of open) { band(a[0], b[0]); fa = a[1]; fb = b[1]; }
    band(height, height);
  };
  const xs = [...new Set(holes.flat().map((p) => p.x.toFixed(9)))].map(Number).filter((x) => x > -width / 2 + 1e-9 && x < width / 2 - 1e-9).sort((p, q) => p - q);
  const cuts = [-width / 2, ...xs, width / 2];
  for (let i = 0; i < cuts.length - 1; i++) strip(cuts[i], cuts[i + 1], 0);
  // the sides: the four edges of the wall look outwards, each opening's edges look into the opening
  const sides = (pts, hole) => {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    const flip = hole ? area < 0 : area > 0;                                          // triangles (a, b, b′) face left of the travel: into an opening drawn counter-clockwise, and out of a wall drawn clockwise
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      if (flip) { tri(b.x, b.y, thick, a.x, a.y, thick, a.x, a.y, 0, -nx, -ny, 0); tri(b.x, b.y, thick, a.x, a.y, 0, b.x, b.y, 0, -nx, -ny, 0); }
      else { tri(a.x, a.y, thick, b.x, b.y, thick, b.x, b.y, 0, nx, ny, 0); tri(a.x, a.y, thick, b.x, b.y, 0, a.x, a.y, 0, nx, ny, 0); }
    }
  };
  for (const pts of holes) sides(pts, true);
  sides(rectPoints(0, 0, width, height), false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

// a flat outline
export function plateGeometry(pts) { return new THREE.ShapeGeometry(polyShape(pts)); }
// any closed outline, given depth
export function slabGeometry(pts, depth) { return new THREE.ExtrudeGeometry(polyShape(pts), { depth, bevelEnabled: false }); }
// a band between two outlines of the same kind (a window moulding round its opening): `depth` thick, from z = 0 towards +z
export function bandGeometry(outer, inner, depth) { return new THREE.ExtrudeGeometry(polyShape([...outer, ...inner.slice().reverse()]), { depth, bevelEnabled: false }); }

// a surface through rings of equally many points; rings run counter-clockwise as (cos t, ·, sin t) and climb with the index
export function loft(rings) {
  const n = rings[0].length, R = rings.length, pos = new Float32Array(n * R * 3), uv = new Float32Array(n * R * 2), idx = [];
  rings.forEach((ring, r) => ring.forEach((p, i) => { const k = r * n + i; pos.set([p.x, p.y, p.z], k * 3); uv.set([i / n, r / (R - 1)], k * 2); }));
  for (let r = 0; r < R - 1; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + (i + 1) % n, c = (r + 1) * n + (i + 1) % n, d = (r + 1) * n + i;
    idx.push(a, d, b, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// a round rod from a to b (a branch, a bar, a pipe)
export function rodGeometry(a, b, r0, r1 = r0, seg = 8) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}

// a lumpy sphere — a canopy, a shrub, a rock
export function blob(r, detail = 2, amp = 0.22, seed = 1, smooth = true) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  if (smooth) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); }
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 0.55 * Math.sin(v.x * 3.3 + seed) * Math.sin(v.y * 2.9 + seed * 1.7) * Math.sin(v.z * 3.7 + seed * 2.3)
      + 0.3 * Math.sin(v.x * 7.1 + v.y * 5.3 + seed) * Math.sin(v.z * 6.1 - v.y * 4.7 + seed)
      + 0.15 * Math.sin(v.x * 15.7 + v.z * 13.1 + seed * 3.1);
    v.multiplyScalar(r * (1 + amp * k));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// profiles for LatheGeometry (radius, height), from the bottom up
export function columnPoints(r, h) {
  const pts = [];
  const add = (x, y) => pts.push(P(x, y));
  add(0, 0); add(r * 1.6, 0); add(r * 1.6, 0.08); add(r * 1.45, 0.1); add(r * 1.48, 0.15); add(r * 1.3, 0.21); add(r * 1.14, 0.26);
  const y0 = 0.26, y1 = h - 0.44;
  for (let i = 0; i <= 10; i++) { const t = i / 10; add(r * (1 + 0.05 * Math.sin(Math.PI * t) - 0.09 * t), y0 + (y1 - y0) * t); }
  add(r * 0.95, y1 + 0.04); add(r * 0.98, y1 + 0.1); add(r * 1.1, y1 + 0.16); add(r * 1.3, y1 + 0.27); add(r * 1.45, y1 + 0.36); add(r * 1.45, y1 + 0.4); add(r * 1.3, y1 + 0.44); add(0, y1 + 0.44);
  return pts;
}
const BALUSTER = [[0.11, 0], [0.11, 0.035], [0.07, 0.055], [0.062, 0.11], [0.078, 0.17], [0.104, 0.25], [0.11, 0.32], [0.098, 0.39], [0.07, 0.47], [0.062, 0.53], [0.082, 0.58], [0.094, 0.62], [0.094, 0.66], [0.075, 0.67], [0, 0.67]];
export function balusterProfile(h) { return BALUSTER.map(([r, y]) => P(r, (y / 0.67) * h)); }
