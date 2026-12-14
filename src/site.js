// site.js — what the tower stands in: a lawn, a paved forecourt with steps, a lotus pond, banyan trees, bamboo, benches, lamps,
// grey-brick houses with wok-ear gables, a low wall behind and a far tree line.
import * as THREE from 'three';
import { Builder, V, P, box, xf, mul, move, rotX, rotY, rotZ, loft, rodGeometry, blob, rng } from './lib.js';
import { D } from './tower.js';

const YAXIS = new THREE.Vector3(0, 1, 0);

// a path drawn in a plane, lifted into 3D — lets TubeGeometry run along a profile
class Path3 extends THREE.Curve {
  constructor(path2, lift) { super(); this.path2 = path2; this.lift = lift; }
  getPoint(t, o = new THREE.Vector3()) { return this.lift(this.path2.getPoint(t), o); }
}

export function buildSite(mats) {
  const B = new Builder(), g = new THREE.Group(), lamps = [];
  g.name = 'site';
  B.metreUVs(['paving', 'stone', 'stoneDark', 'rock'], 0.25); B.metreUVs(['brick'], 0.625); B.metreUVs(['tile'], 0.5);
  const R = rng(11), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), c = new THREE.Color();

  // ---- lawn, forecourt, path, steps
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), mats.grass);
  lawn.rotation.x = -Math.PI / 2; lawn.receiveShadow = true; lawn.name = 'lawn'; g.add(lawn);
  B.box('paving', 18, 0.12, 15.6, 0, 0.06, 13.85);                         // the forecourt, z 6 → 21.6
  B.box('paving', 4, 0.12, 44, 0, 0.06, 43.65);                            // the path that leads to it
  for (const sx of [-1, 1]) { B.box('stoneDark', 0.5, 0.16, 15.6, sx * 9.25, 0.08, 13.85); B.box('stoneDark', 7.5, 0.16, 0.5, sx * 5.75, 0.08, 21.9); }
  const steps = 6, rise = (D.PL - 0.12) / steps, tread = 0.36, run = tread * steps, climb = D.PL - 0.12 - rise, slope = Math.hypot(run, climb);
  for (let i = 0; i < steps; i++) B.box('stone', 4.6, rise * (i + 1), tread * (steps - i), 0, 0.12 + (rise * (i + 1)) / 2, 5.9 + (tread * (steps - i)) / 2);
  for (const sx of [-1, 1]) {                                               // sloped cheek walls with a drum at the foot
    B.add('stone', box(0.42, 0.42, slope + 0.5), xf(sx * 2.51, (0.12 + rise + D.PL) / 2 + 0.3, 5.9 + run / 2), rotX(Math.atan2(climb, run)));
    B.add('stone', new THREE.CylinderGeometry(0.4, 0.4, 0.42, 20), mul(xf(sx * 2.51, 0.12 + rise + 0.3, 5.9 + run), rotZ(Math.PI / 2)));
  }

  // ---- the lotus pond: a kerb, water, lily pads, a few flowers
  const px = 15.5, pz = -8.5, prx = 8, prz = 5.5;
  const ell = (rx, rz, y, n = 72) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return V(px + rx * Math.cos(t), y, pz + rz * Math.sin(t)); });
  B.add('stoneDark', loft([ell(prx + 0.35, prz + 0.35, 0), ell(prx + 0.35, prz + 0.35, 0.18), ell(prx, prz, 0.18), ell(prx, prz, 0.02)]));
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 80), mats.water);
  water.rotation.x = -Math.PI / 2; water.scale.set(prx, prz, 1); water.position.set(px, 0.1, pz); water.receiveShadow = true; water.name = 'water'; g.add(water);
  const padGeo = new THREE.CircleGeometry(1, 18, 0.35, Math.PI * 2 - 0.7); padGeo.rotateX(-Math.PI / 2);
  const pads = new THREE.InstancedMesh(padGeo, mats.pad, 110);
  for (let i = 0; i < pads.count; i++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 0.9, s = 0.18 + R() * 0.26;
    M.compose(V(px + Math.cos(a) * r * prx, 0.115, pz + Math.sin(a) * r * prz), Q.setFromAxisAngle(YAXIS, R() * Math.PI * 2), S.set(s, 1, s));
    pads.setMatrixAt(i, M); pads.setColorAt(i, c.setHSL(0.27 + R() * 0.05, 0.5, 0.26 + R() * 0.12));
  }
  pads.castShadow = true; g.add(pads);
  for (let i = 0; i < 7; i++) {
    const a = R() * Math.PI * 2, r = 0.3 + R() * 0.55, fx = px + Math.cos(a) * r * prx, fz = pz + Math.sin(a) * r * prz, fy = 0.42 + R() * 0.2;
    B.add('bamboo', new THREE.CylinderGeometry(0.018, 0.022, fy - 0.1, 6), xf(fx, (fy + 0.1) / 2, fz));
    B.add('stamen', new THREE.SphereGeometry(0.05, 8, 6), xf(fx, fy + 0.02, fz));
    for (let k = 0; k < 8; k++) B.add('lotus', new THREE.SphereGeometry(0.075, 8, 6), xf(fx, fy, fz), rotY((k / 8) * Math.PI * 2), move(0.085, 0.03, 0), rotX(-0.75), xf(0, 0.1, 0, 0, 1, 1, 0.45));
  }

  // ---- trees
  const banyan = (x, z, s, seed) => {
    const T = rng(seed), top = V(x + 0.5 * s, 4.2 * s, z + 0.2 * s), tips = [];
    B.add('trunk', rodGeometry(V(x, 0, z), top, 0.8 * s, 0.5 * s, 10));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + T(); B.add('trunk', rodGeometry(V(x + Math.cos(a) * 1.5 * s, 0, z + Math.sin(a) * 1.5 * s), V(x + Math.cos(a) * 0.15, 1.8 * s, z + Math.sin(a) * 0.15), 0.3 * s, 0.1 * s, 7)); }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + T(), tip = V(x + Math.cos(a) * (2.8 + T() * 1.2) * s, (7 + T() * 1.6) * s, z + Math.sin(a) * (2.8 + T() * 1.2) * s);
      B.add('trunk', rodGeometry(top, tip, 0.3 * s, 0.12 * s, 8)); tips.push(tip);
      for (let j = 0; j < 2; j++) { const b = a + (T() - 0.5) * 1.4, t2 = V(x + Math.cos(b) * (4 + T() * 1.4) * s, (8.8 + T() * 1.6) * s, z + Math.sin(b) * (4 + T() * 1.4) * s); B.add('trunk', rodGeometry(tip, t2, 0.13 * s, 0.05 * s, 6)); tips.push(t2); }
    }
    for (let i = 0; i < 30; i++) {                                         // the crown: many small lumps of leaves, not a few big ones
      const a = T() * Math.PI * 2, rr = Math.cbrt(T()) * 4.1 * s, ry = (T() - 0.3) * 2.4 * s * (1 - (rr / (4.4 * s)) ** 2);
      B.add(['leaf', 'leaf2', 'leaf3'][i % 3], blob((1.25 + T() * 0.85) * s, 2, 0.32, seed + i), xf(x + Math.cos(a) * rr, (9.7 * s) + ry, z + Math.sin(a) * rr, a, 1.15, 0.8, 1));
    }
    for (let i = 0; i < 5; i++) {                                          // aerial roots
      const t = tips[(i * 3) % tips.length], gx = t.x * 0.62 + x * 0.38, gz = t.z * 0.62 + z * 0.38;
      B.add('trunk', rodGeometry(V(gx, t.y - 0.3, gz), V(gx + 0.12, 0, gz), 0.05 * s, 0.035 * s, 5));
    }
  };
  banyan(-17, 13, 1.05, 21); banyan(35, 31, 0.95, 33); banyan(-15, -10, 0.95, 47); banyan(30, -22, 1.1, 59); banyan(-31, -20, 1.0, 63);

  // ---- bamboo: jointed culms, leaves as instances
  const leaves = [];
  const bamboo = (x, z, n, seed) => {
    const T = rng(seed);
    for (let i = 0; i < n; i++) {
      const h = 7 + T() * 3.5, r = 0.045 + T() * 0.03, base = V(x + (T() - 0.5) * 2.6, 0, z + (T() - 0.5) * 2.6), top = V(base.x + (T() - 0.5) * 0.22 * h, h, base.z + (T() - 0.5) * 0.22 * h);
      B.add('bamboo', rodGeometry(base, top, r, r * 0.7, 8));
      for (let y = 0.55; y < h; y += 0.55) { const p = base.clone().lerp(top, y / h); B.add('bambooNode', new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.04, 8), xf(p.x, p.y, p.z)); }
      const nl = 120 + Math.floor(T() * 60);
      for (let k = 0; k < nl; k++) leaves.push({ p: base.clone().lerp(top, 0.45 + T() * 0.55), yaw: T() * Math.PI * 2, pitch: 0.15 + T() * 0.7, s: 0.7 + T() * 0.7, c: T() });
    }
  };
  bamboo(-9.6, 2.2, 9, 71); bamboo(-8.2, -7.6, 8, 72); bamboo(9.8, 2.6, 9, 73); bamboo(8.6, 23.5, 7, 74);
  const blade = new THREE.PlaneGeometry(0.55, 0.09, 6, 1);                // a leaf: long along x, drooping and narrowing to its tip
  blade.rotateX(-Math.PI / 2); blade.translate(0.275, 0, 0);
  { const p = blade.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getX(i) / 0.55; p.setXYZ(i, p.getX(i), p.getY(i) - 0.1 * t * t, p.getZ(i) * (1 - 0.75 * t)); } blade.computeVertexNormals(); }
  const leavesMesh = new THREE.InstancedMesh(blade, mats.blade, leaves.length);
  leaves.forEach((l, i) => { M.compose(l.p, Q.setFromEuler(new THREE.Euler(0, l.yaw, -l.pitch, 'YZX')), S.setScalar(l.s)); leavesMesh.setMatrixAt(i, M); leavesMesh.setColorAt(i, c.setHSL(0.25 + l.c * 0.04, 0.7, 0.13 + l.c * 0.1)); });
  leavesMesh.castShadow = true; g.add(leavesMesh);

  // ---- houses of grey brick under grey tiles, their gable walls curled into "wok ears"
  const house = (x, z, w, d, h, rot) => {
    const H = xf(x, 0, z, rot), ang = 0.46, rh = Math.tan(ang) * d / 2, hd = d / 2, th = 0.45, top = h + rh + 1.0;
    B.add('stoneDark', box(w + 0.4, 0.35, d + 0.4), H, xf(0, 0.175, 0));
    B.add('brick', box(w, h, d), H, xf(0, h / 2, 0));
    const len = Math.hypot(hd + 0.35, rh + 0.35 * Math.tan(ang)) + 0.1;
    for (const sz of [1, -1]) B.add('tile', box(w + 0.3, 0.1, len), H, xf(0, h + rh / 2 - 0.03, sz * (hd + 0.35) / 2), rotX(sz * ang));
    B.add('ridge', box(w + 0.4, 0.2, 0.34), H, xf(0, h + rh + 0.07, 0));
    const ear = new THREE.Shape();
    ear.moveTo(-hd, 0); ear.lineTo(hd, 0); ear.lineTo(hd, h);
    ear.bezierCurveTo(hd - 0.12, h + rh + 0.75, hd - 0.75, top, hd - 1.45, top); ear.lineTo(-hd + 1.45, top);
    ear.bezierCurveTo(-hd + 0.75, top, -hd + 0.12, h + rh + 0.75, -hd, h); ear.closePath();
    const gable = new THREE.ExtrudeGeometry(ear, { depth: th, bevelEnabled: false, curveSegments: 14 });
    const line = new THREE.CurvePath();
    line.add(new THREE.CubicBezierCurve(P(hd, h), P(hd - 0.12, h + rh + 0.75), P(hd - 0.75, top), P(hd - 1.45, top)));
    line.add(new THREE.LineCurve(P(hd - 1.45, top), P(-hd + 1.45, top)));
    line.add(new THREE.CubicBezierCurve(P(-hd + 1.45, top), P(-hd + 0.75, top), P(-hd + 0.12, h + rh + 0.75), P(-hd, h)));
    const coping = new THREE.TubeGeometry(new Path3(line, (p, o) => o.set(0, p.y, p.x)), 48, 0.13, 8);
    for (const sx of [1, -1]) {
      const at = mul(H, xf(sx * (w / 2 - th / 2), 0, 0), rotY(-Math.PI / 2));
      B.add('brick', gable, at, move(0, 0, -th / 2));
      B.add('ridge', coping, at);
    }
    B.add('dark', box(1.0, 2.0, 0.06), H, xf(0, 1.35, hd + 0.01));       // the door …
    for (const sx of [1, -1]) { B.add('wood', box(0.46, 1.9, 0.05), H, xf(sx * 0.235, 1.3, hd + 0.03)); B.add('stoneDark', box(0.14, 2.14, 0.16), H, xf(sx * 0.57, 1.42, hd + 0.05)); }
    B.add('stoneDark', box(1.28, 0.16, 0.16), H, xf(0, 2.57, hd + 0.05));
    for (const sx of [1, -1]) {                                           // … and two windows
      const wx = sx * w * 0.3;
      B.add('dark', box(1.1, 1.0, 0.06), H, xf(wx, 2.05, hd + 0.01));
      for (const [a, b, ww, hh] of [[0, 2.62, 1.34, 0.14], [0, 1.48, 1.34, 0.14], [-0.6, 2.05, 0.14, 1.28], [0.6, 2.05, 0.14, 1.28]]) B.add('stoneDark', box(ww, hh, 0.14), H, xf(wx + a, b, hd + 0.04));
      B.add('joinery', box(0.05, 1.0, 0.05), H, xf(wx, 2.05, hd + 0.02)); B.add('joinery', box(1.1, 0.05, 0.05), H, xf(wx, 2.05, hd + 0.02));
    }
  };
  house(-22, -5, 10, 6.5, 4.2, 0.06); house(23.5, 4.5, 8.5, 6, 4, -0.18); house(-25, 12.5, 7.5, 5.6, 3.8, 0.3);
  B.box('brick', 70, 1.5, 0.4, 0, 0.75, -19.5); B.box('ridge', 70.5, 0.14, 0.62, 0, 1.57, -19.5);   // a wall along the back

  // ---- lamps, benches, rocks, shrubs, the far tree line
  const lamp = (x, z) => {
    B.add('iron', new THREE.CylinderGeometry(0.16, 0.22, 0.3, 12), xf(x, 0.27, z)); B.add('iron', new THREE.CylinderGeometry(0.055, 0.075, 3.3, 10), xf(x, 2.0, z));
    B.add('iron', box(0.38, 0.05, 0.38), xf(x, 3.18, z)); B.add('iron', box(0.34, 0.04, 0.34), xf(x, 3.68, z));
    B.add('iron', new THREE.ConeGeometry(0.27, 0.22, 4), mul(xf(x, 3.81, z), rotY(Math.PI / 4)));
    B.add('lampGlass', box(0.26, 0.46, 0.26), xf(x, 3.43, z));
    lamps.push(V(x, 3.43, z));
  };
  lamp(-5.6, 10.6); lamp(5.6, 10.6); lamp(-2.9, 24.5); lamp(2.9, 24.5);
  for (const sx of [-1, 1]) {
    B.add('stone', box(1.8, 0.12, 0.5), xf(sx * 6.6, 0.66, 14.5));
    for (const lx of [-0.7, 0.7]) B.add('stone', box(0.18, 0.48, 0.44), xf(sx * 6.6 + lx, 0.36, 14.5));
  }
  for (const [x, z, r] of [[6.6, -6.2, 0.9], [7.3, -7.6, 0.6], [-6.6, 9.2, 0.7], [9.6, 21.2, 0.55], [26.5, -12.5, 1.1], [22.5, -3.2, 0.8]]) B.add('rock', blob(r, 1, 0.32, x * 7 + z, false), xf(x, r * 0.55, z, x, 1.15, 0.75, 1));
  for (const [x, z, r] of [[-15.8, -2.2, 0.9], [-17.6, -1.9, 0.7], [18.4, 7.6, 0.8], [20, 8.1, 0.6], [27.4, 7.4, 0.8], [-27.5, 15.6, 0.8]]) B.add('leaf2', blob(r, 2, 0.3, x), xf(x, r * 0.75, z, 0, 1.2, 0.8, 1));
  for (let i = 0; i < 440; i++) {
    const a = (i / 440) * Math.PI * 2 + R() * 0.03, rr = i % 2 ? 168 + R() * 26 : 205 + R() * 55, sx = 3 + R() * 5, sy = 3 + R() * 3.5;
    B.add('farLeaf', blob(1, 1, 0.3, i, true), xf(Math.cos(a) * rr, sy * 0.5, Math.sin(a) * rr, R() * 3, sx, sy, sx));
  }

  B.build(mats, g);
  return { group: g, lamps };
}
