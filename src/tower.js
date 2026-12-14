// tower.js — the diaolou. A granite plinth; five storeys of golden concrete with arched, barred windows and T-shaped
// shooting slits; a corbelled arcade of columns, arches and a balustrade; a roof deck with a panelled parapet; a turret on
// each corner; and the belvedere with its ribbed dome. Every part goes through one Builder, which merges them per material.
import * as THREE from 'three';
import { Builder, V, P, box, xf, mul, move, rotX, rotY, archPoints, rectPoints, circlePoints, wallGeometry, slabGeometry, bandGeometry, plateGeometry, loft, rodGeometry, columnPoints, balusterProfile, rng, FACE_ROT } from './lib.js';

export const D = {};                                                       // the levels, in metres
Object.assign(D, { HW: 5, T: 0.55, PL: 1.2, SH: 3.5, N: 5, L: 0.07 });    // half width of the shaft, wall thickness, plinth, storey height, storeys, window liner
D.Y0 = D.PL; D.Y1 = D.Y0 + D.N * D.SH;                                     // the shaft stands on the plinth: 1.2 → 18.7
D.A1 = D.Y1 + 0.45;                                                        // the arcade floor, on its overhanging slab
D.CAP = D.A1 + 2.3; D.SPR = D.CAP + 0.1;                                   // top of the arcade columns, spring line of its arches
D.SP = D.SPR + 1.2;                                                        // top of the spandrels
D.DECK = D.SP + 1.03;                                                      // the roof deck, on top of the entablature
D.PED = D.DECK + 1.1;                                                      // the pedestals the corner turrets stand on
D.YB = D.DECK + 0.28; D.CAP2 = D.YB + 2.75; D.SPR2 = D.CAP2 + 0.1; D.TOP2 = D.SPR2 + 0.8; D.ENT2 = D.TOP2 + 0.92;
D.LOFT = D.ENT2 + 0.95; D.DRUM = D.LOFT + 0.65; D.DBASE = D.DRUM + 0.24;   // the belvedere: columns, entablature, roof, drum, dome
export const TOP = D.DBASE + 1.89 + 3.02;                                  // the dome's crown, the lantern, the finial

// the outline of a T-shaped shooting slit, or of a band `t` wide round one (the bottom of the stem stays open)
const slitPoints = (cx, y0, t = 0) => {
  const a = 0.08 + t, b = 0.28 + t, h = 0.62 + 2 * t, c = 0.2 + t;
  return [P(cx - a, y0), P(cx - a, y0 + h - c), P(cx - b, y0 + h - c), P(cx - b, y0 + h), P(cx + b, y0 + h), P(cx + b, y0 + h - c), P(cx + a, y0 + h - c), P(cx + a, y0)];
};
// courses of tiles on a dome: each course overhangs the one below by `lip`
const domeProfile = (R, H, courses, lip) => {
  const pts = [];
  for (let k = 0; k <= courses; k++) {
    const phi = (k / courses) * Math.PI / 2, r = k === courses ? 0 : R * Math.cos(phi) * (1 - 0.08 * Math.sin(phi) ** 2), y = H * Math.sin(phi);
    pts.push(P(r, y));
    if (k < courses) pts.push(P(r + lip, y));
  }
  return pts;
};

export function buildTower(mats) {
  const B = new Builder(); B.metreUVs(['wall', 'trim', 'panel', 'stone', 'deck']);
  const g = new THREE.Group(); g.name = 'tower';
  const cnt = { windows: 0, slits: 0, columns: 0, balusters: 0, corbels: 0, dentils: 0, ribs: 0 };
  const lamps = [];
  const L = D.L;
  const frame = (f, dist) => mul(rotY(FACE_ROT[f]), move(0, 0, dist));            // local x runs along a face, z points out of it
  const widthOf = (f, full) => (f % 2 === 0 ? full : full - 2 * D.T);             // the side walls fit between the front and back ones
  const pitch = (Wf) => (Wf > 9.5 ? 2.2 : 2.0);
  const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts, seg);

  // ---------- what is cut out of one face of the shaft
  const openings = (Wf, f) => {
    const ops = [], p = pitch(Wf);
    for (let k = 0; k < D.N; k++) {
      const y = D.Y0 + k * D.SH;
      if (k === 0) {
        for (const x of [-p, p, -(Wf / 2 - 1.05), Wf / 2 - 1.05]) ops.push({ kind: 'slit', x, y: y + 1.7 });
        ops.push(f === 0 ? { kind: 'door', x: 0, y, w: 1.7, h: 2.7 } : { kind: 'small', x: 0, y: y + 1.45, w: 0.8, h: 1.0 });
      } else for (const x of [-1.5 * p, -0.5 * p, 0.5 * p, 1.5 * p]) ops.push({ kind: 'win', x, y: y + 0.85, w: 1.05, h: 1.95, rise: 0.34, k });
    }
    for (const o of ops) {
      const { x, y, w, h, rise } = o;
      o.pts = o.kind === 'slit' ? slitPoints(x, y) : o.kind === 'win' ? archPoints(x, y, w + 2 * L, h + L, rise + L) : rectPoints(x, y, w + 2 * L, h + L);
    }
    return ops;
  };

  // ---------- the details that go into an opening, in the coordinates of its face
  const slit = (Fm, o) => {
    B.add('dark', plateGeometry(o.pts), Fm, move(0, 0, -0.1));
    B.add('stone', bandGeometry(slitPoints(o.x, o.y, 0.1), o.pts, 0.07), Fm, move(0, 0, -0.02));
    B.add('iron', rodGeometry(V(o.x, o.y, -0.06), V(o.x, o.y + 0.56, -0.06), 0.018), Fm);
    cnt.slits++;
  };
  const win = (Fm, o, lit, depth = D.T) => {
    const { x: cx, y: y0, w, h, rise } = o, b = 0.17, s = y0 + h - rise, inner = archPoints(cx, y0, w, h, rise);
    B.add('stone', bandGeometry(o.pts, inner, depth), Fm, move(0, 0, -depth));                          // the reveal, lined in granite
    B.add('trim', bandGeometry(archPoints(cx, y0, w + 2 * (L + b), h + L + b, rise + L + b), o.pts, 0.1), Fm, move(0, 0, -0.02));   // its plaster moulding
    B.add('trim', box(0.22, 0.44, 0.13), Fm, xf(cx, y0 + h + 0.05, 0.045));                             // keystone
    B.add('stone', box(w + 2 * (L + b) + 0.14, 0.13, 0.3), Fm, xf(cx, y0 - 0.065, 0.07));                // sill …
    for (const sx of [-1, 1]) B.add('trim', box(0.13, 0.17, 0.2), Fm, xf(cx + sx * (w / 2 + 0.12), y0 - 0.215, 0.03));   // … on two consoles
    B.add('glass', plateGeometry(inner), Fm, move(0, 0, -0.24));
    B.add(lit ? 'roomLit' : 'roomDark', plateGeometry(o.pts), Fm, move(0, 0, -depth + 0.03));
    B.add('joinery', bandGeometry(inner, archPoints(cx, y0 + 0.07, w - 0.14, h - 0.14, rise - 0.07), 0.09), Fm, move(0, 0, -0.285));   // the frame …
    B.add('joinery', box(0.05, s - y0 - 0.07, 0.05), Fm, xf(cx, (y0 + 0.07 + s) / 2, -0.24));           // … a mullion …
    B.add('joinery', box(0.05, rise * 0.75, 0.05), Fm, xf(cx, s + rise * 0.375, -0.24));                // … carried into the arch …
    for (const t of [1 / 3, 2 / 3]) B.add('joinery', box(w - 0.14, 0.045, 0.05), Fm, xf(cx, y0 + 0.07 + (s - y0 - 0.07) * t, -0.24));   // … and two transoms
    for (const dx of [-0.33, -0.11, 0.11, 0.33]) B.add('iron', rodGeometry(V(cx + dx, y0, -0.13), V(cx + dx, Math.abs(dx) < 0.2 ? s + rise * 0.7 : s - 0.02, -0.13), 0.02), Fm);   // iron bars
    for (const yy of [y0 + 0.7, s - 0.25]) B.add('iron', rodGeometry(V(cx - w / 2 + 0.02, yy, -0.13), V(cx + w / 2 - 0.02, yy, -0.13), 0.02), Fm);
    if (o.k >= D.N - 2) {                                                                               // a glazed plaster ornament over the top two storeys
      const oy = y0 + h + L + b + 0.16;
      B.add('trim', new THREE.RingGeometry(0.15, 0.2, 20, 1, 0, Math.PI), Fm, move(cx, oy, 0.008));
      B.add('glazeB', new THREE.CircleGeometry(0.15, 20, 0, Math.PI), Fm, move(cx, oy, 0.014));
      for (const sx of [-1, 1]) B.add('glazeR', new THREE.CircleGeometry(0.06, 14), Fm, move(cx + sx * 0.38, oy - 0.01, 0.014));
    }
    cnt.windows++;
  };
  const small = (Fm, o, lit) => {
    const { x: cx, y: y0, w, h } = o, b = 0.16, inner = rectPoints(cx, y0, w, h);
    B.add('stone', bandGeometry(o.pts, inner, D.T), Fm, move(0, 0, -D.T));
    B.add('stone', bandGeometry(rectPoints(cx, y0, w + 2 * (L + b), h + L + b), o.pts, 0.12), Fm, move(0, 0, -0.02));
    B.add('glass', plateGeometry(inner), Fm, move(0, 0, -0.24));
    B.add(lit ? 'roomLit' : 'roomDark', plateGeometry(o.pts), Fm, move(0, 0, -D.T + 0.03));
    B.add('joinery', bandGeometry(inner, rectPoints(cx, y0 + 0.07, w - 0.14, h - 0.14), 0.09), Fm, move(0, 0, -0.285));
    for (const dx of [-0.2, 0.2]) B.add('iron', rodGeometry(V(cx + dx, y0, -0.13), V(cx + dx, y0 + h, -0.13), 0.02), Fm);
  };
  const door = (Fm, o) => {
    const { y: y0, w, h } = o, b = 0.3, top = y0 + h + L, inner = rectPoints(0, y0, w, h);
    B.add('stone', bandGeometry(o.pts, inner, D.T), Fm, move(0, 0, -D.T));
    B.add('stone', bandGeometry(rectPoints(0, y0, w + 2 * (L + b), h + L + b), o.pts, 0.16), Fm, move(0, 0, -0.02));
    B.add('stone', box(w + 2 * (L + b) + 0.36, 0.16, 0.46), Fm, xf(0, top + b + 0.08, 0.1));                         // the hood …
    for (const sx of [-1, 1]) B.add('stone', box(0.16, 0.24, 0.34), Fm, xf(sx * (w / 2 + L + b - 0.1), top + b - 0.12, 0.09));   // … on two brackets
    B.add('stone', box(w + 2 * L, 0.09, 0.56), Fm, xf(0, y0 + 0.045, 0.02));                                          // the threshold
    for (const sx of [-1, 1]) {                                                                                        // two leaves of iron
      B.add('iron', box(w / 2 - 0.02, h - 0.04, 0.09), Fm, xf(sx * (w / 4 + 0.005), y0 + h / 2, -0.3));
      for (const py of [0.68, 1.98]) B.add('iron', box(w / 2 - 0.34, 0.82, 0.03), Fm, xf(sx * (w / 4 + 0.005), y0 + py, -0.245));
      for (let i = 0; i < 9; i++) { const yy = y0 + 0.12 + (i * (h - 0.24)) / 8; for (const dx of [0.1, w / 2 - 0.1]) B.add('iron', new THREE.SphereGeometry(0.028, 8, 6), Fm, xf(sx * dx, yy, -0.252)); }
      B.add('iron', new THREE.CylinderGeometry(0.085, 0.085, 0.02, 16), Fm, mul(xf(sx * 0.3, y0 + 1.3, -0.25), rotX(Math.PI / 2)));
      B.add('iron', new THREE.TorusGeometry(0.1, 0.016, 8, 20), Fm, xf(sx * 0.3, y0 + 1.2, -0.265));
    }
    B.add('iron', box(0.05, h - 0.04, 0.04), Fm, xf(0, y0 + h / 2, -0.245));                                           // the meeting stile
    B.add('iron', box(0.5, 0.07, 0.06), Fm, xf(0.3, y0 + 1.62, -0.235));                                               // a bolt across it
  };

  // ---------- shared pieces
  const colCache = new Map();
  const column = (x, z, y, r, h, abacus) => {                                            // a round column with a square abacus on top
    const key = r + '/' + h;
    if (!colCache.has(key)) colCache.set(key, lathe(columnPoints(r, h), 24));
    B.add('trim', colCache.get(key), xf(x, y, z));
    if (abacus) B.box('trim', abacus, 0.1, abacus, x, y + h + 0.05, z);
    cnt.columns++;
  };
  const balusterCache = new Map();
  const balustrade = (Fm, a, b, y, { rail = 0.14, gap = 0.71, top = 0.15, step = 0.25 } = {}) => {
    const len = b - a, c = (a + b) / 2;
    B.add('trim', box(len, rail, 0.24), Fm, xf(c, y + rail / 2, 0));
    B.add('trim', box(len, top, 0.28), Fm, xf(c, y + rail + gap + top / 2, 0));
    if (!balusterCache.has(gap)) balusterCache.set(gap, lathe(balusterProfile(gap), 12));
    const nb = Math.max(1, Math.round((len - 0.16) / step));
    for (let i = 0; i < nb; i++) B.add('trim', balusterCache.get(gap), Fm, xf(a + 0.08 + ((i + 0.5) * (len - 0.16)) / nb, y + rail, 0));
    cnt.balusters += nb;
  };
  // a band of moulding right round the building: front and back run the whole width, the sides fit between
  const ring = (name, o, i, y, h) => {
    B.box(name, 2 * o, h, o - i, 0, y + h / 2, (o + i) / 2); B.box(name, 2 * o, h, o - i, 0, y + h / 2, -(o + i) / 2);
    B.box(name, o - i, h, 2 * i, (o + i) / 2, y + h / 2, 0); B.box(name, o - i, h, 2 * i, -(o + i) / 2, y + h / 2, 0);
  };
  const dentils = (y, o, h, w, d, step) => {
    const m = Math.floor((o - 0.3) / step);
    for (let i = -m; i <= m; i++) {
      const t = i * step, c = o - d / 2 + 0.04;
      B.box('trim', w, h, d, t, y + h / 2, c); B.box('trim', w, h, d, t, y + h / 2, -c); B.box('trim', d, h, w, c, y + h / 2, t); B.box('trim', d, h, w, -c, y + h / 2, t);
    }
    cnt.dentils += 4 * (2 * m + 1);
  };
  const dome = (cx, y0, cz, R, H, courses, ribs, lip, ribR = 0.05) => {
    B.add('dome', lathe(domeProfile(R, H, courses, lip), 56), xf(cx, y0, cz));
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2, pts = [];
      for (let j = 0; j <= 16; j++) {
        const phi = (j / 16) * 0.42 * Math.PI, r = R * Math.cos(phi) * (1 - 0.08 * Math.sin(phi) ** 2) + lip + ribR * 0.6;
        pts.push(V(cx + Math.cos(a) * r, y0 + H * Math.sin(phi), cz + Math.sin(a) * r));
      }
      B.add('rib', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, ribR, 6));
    }
    cnt.ribs += ribs;
  };

  // ════════ the plinth
  B.box('stone', 11.8, 1.05, 11.8, 0, 0.525, 0);
  B.box('stone', 11.4, 0.15, 11.4, 0, 1.125, 0);

  // ════════ the shaft: five storeys, four faces alike but for the door
  for (let f = 0; f < 4; f++) {
    const Wf = widthOf(f, 2 * D.HW), Fm = frame(f, D.HW), ops = openings(Wf, f), p = pitch(Wf);
    B.add('wall', wallGeometry(Wf, D.Y1 - D.Y0, D.T, ops.map((o) => o.pts.map((p) => P(p.x, p.y - D.Y0)))), Fm, move(0, D.Y0, -D.T));   // the wall counts from its own base
    for (const o of ops) ({ slit, win, small, door })[o.kind](Fm, o, rng(f * 31 + Math.round(o.y * 10) + Math.round(o.x * 10))() < 0.45);
    for (let k = 1; k < D.N; k++) {
      const y = D.Y0 + k * D.SH;
      B.add('trim', box(f % 2 === 0 ? 10.2 : 9.6, 0.2, 0.3), Fm, xf(0, y + 0.05, -0.05));             // the string course at every floor
      for (const lx of [-p, 0, p]) {                                                                  // a pilaster between the windows
        B.add('trim', box(0.38, D.SH - 0.62, 0.09), Fm, xf(lx, y + 0.31 + (D.SH - 0.62) / 2, 0.025));
        B.add('trim', box(0.46, 0.14, 0.13), Fm, xf(lx, y + 0.38, 0.045));
        B.add('trim', box(0.46, 0.09, 0.13), Fm, xf(lx, y + D.SH - 0.36, 0.045));
      }
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 35; i++) {                  // quoins: long and short blocks alternate
    const y = D.Y0 + i * 0.5 + 0.24, lf = i % 2 ? 0.48 : 0.72, ls = i % 2 ? 0.72 : 0.48;
    B.box('trim', lf, 0.47, 0.32, sx * (D.HW + 0.09 - lf / 2), y, sz * (D.HW - 0.07));
    B.box('trim', 0.32, 0.47, ls, sx * (D.HW - 0.07), y, sz * (D.HW + 0.09 - ls / 2));
  }
  for (const sx of [-1, 1]) {                                                                         // a lantern either side of the door
    const x = sx * 1.55, y = D.Y0 + 2.55, z = D.HW + 0.32;
    B.add('iron', rodGeometry(V(x, y + 0.3, D.HW - 0.02), V(x, y + 0.3, z), 0.025));
    B.add('iron', box(0.3, 0.05, 0.3), xf(x, y - 0.2, z)); B.add('iron', box(0.26, 0.04, 0.26), xf(x, y + 0.2, z));
    B.add('iron', new THREE.ConeGeometry(0.2, 0.16, 4), mul(xf(x, y + 0.3, z), rotY(Math.PI / 4)));
    B.add('lampGlass', box(0.2, 0.36, 0.2), xf(x, y, z));
    lamps.push(V(x, y, z + 0.05));
  }

  // ════════ the arcade: corbels, the overhanging slab, twelve columns, three arches to a side, a balustrade, the hall behind
  const CL = 5.4, CR = 0.3;
  const corbel = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.15); s.lineTo(1, 1.15); s.lineTo(1.14, 1.03); s.lineTo(1.14, 0.86);
    s.bezierCurveTo(0.72, 0.86, 0.14, 0.5, 0, 0); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 12 });
    geo.translate(0, 0, -0.2); geo.rotateY(-Math.PI / 2);
    return geo;
  })();
  for (let f = 0; f < 4; f++) for (let s = -4.8; s <= 4.81; s += 1.2) { B.add('trim', corbel, frame(f, D.HW), xf(s, D.Y1 - 1.15, 0)); cnt.corbels++; }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.add('trim', corbel, xf(0, D.Y1 - 1.15, 0, Math.atan2(sx, sz)), move(0, 0, D.HW * Math.SQRT2)); cnt.corbels++; }
  B.box('trim', 12, D.A1 - D.Y1, 12, 0, (D.Y1 + D.A1) / 2, 0);
  ring('trim', 6.16, 5.9, D.Y1, 0.12);
  for (const [x, z] of [[-CL, -CL], [CL, -CL], [-CL, CL], [CL, CL], [-1.8, -CL], [1.8, -CL], [-1.8, CL], [1.8, CL], [-CL, -1.8], [CL, -1.8], [-CL, 1.8], [CL, 1.8]]) column(x, z, D.A1, CR, 2.3, 0.8);
  const AW = 2.7, AR = 0.8, COLS = [-5.4, -1.8, 1.8, 5.4];
  for (let f = 0; f < 4; f++) {
    const SW = f % 2 === 0 ? 11.25 : 10.35, Fm = frame(f, CL);
    const outline = [P(-SW / 2, 0), ...[-3.6, 0, 3.6].flatMap((c) => archPoints(c, 0, AW, AR, AR)), P(SW / 2, 0), P(SW / 2, D.SP - D.SPR), P(-SW / 2, D.SP - D.SPR)];
    B.add('wall', slabGeometry(outline, 0.45), Fm, move(0, D.SPR, -0.225));                            // the wall over the arches
    for (const c of [-3.6, 0, 3.6]) {
      B.add('trim', bandGeometry(archPoints(c, 0, AW + 0.44, AR + 0.22, AR + 0.22), archPoints(c, 0, AW, AR, AR), 0.1), Fm, move(0, D.SPR, 0.205));
      B.add('trim', box(0.24, 0.5, 0.13), Fm, xf(c, D.SPR + AR + 0.06, 0.27));
    }
    for (let i = 0; i < 3; i++) balustrade(Fm, COLS[i] + CR, COLS[i + 1] - CR, D.A1);
  }
  for (let f = 0; f < 4; f++) {                                                                       // the hall behind the arcade
    const HH = 3.7, Wf = widthOf(f, 2 * HH), Fm = frame(f, HH);
    const ops = [-1.75, 1.75].map((x) => { const o = { kind: 'win', x, y: D.A1 + 0.55, w: 1.0, h: 1.9, rise: 0.34 }; o.pts = archPoints(x, o.y, o.w + 2 * L, o.h + L, o.rise + L); return o; });
    B.add('wall', wallGeometry(Wf, 22.5 - D.A1, 0.4, ops.map((o) => o.pts.map((p) => P(p.x, p.y - D.A1)))), Fm, move(0, D.A1, -0.4));
    for (const o of ops) win(Fm, o, false, 0.4);
  }
  B.box('wall', 12, D.DECK - 22.4, 12, 0, (22.4 + D.DECK) / 2, 0);                                    // the ceiling of the arcade, the roof deck
  B.box('deck', 11.5, 0.04, 11.5, 0, D.DECK + 0.02, 0);
  ring('trim', 6.2, 5.7, D.SP, 0.28);                                                                 // architrave …
  ring('wall', 6.3, 5.7, D.SP + 0.28, 0.4);                                                           // … frieze …
  for (let i = -3; i <= 3; i++) for (const s of [1, -1]) {                                             // … with a sunken panel on each bay
    B.box('panel', 1.05, 0.2, 0.03, i * 1.6, D.SP + 0.48, s * 6.315); B.box('panel', 0.03, 0.2, 1.05, s * 6.315, D.SP + 0.48, i * 1.6);
  }
  dentils(D.SP + 0.68, 6.42, 0.12, 0.16, 0.2, 0.4);                                                   // … dentils …
  ring('trim', 6.5, 5.7, D.SP + 0.8, 0.23);                                                           // … and cornice

  // ════════ the parapet, its panels and medallions; a pedestal and a turret at each corner
  const PW = 4.25, PH = 0.95, PP = 5.95;
  for (let f = 0; f < 4; f++) {
    const Fm = frame(f, PP);
    const holes = [[-3.3, 1.1], [-1.75, 1.5], [1.75, 1.5], [3.3, 1.1]].map(([x, w]) => rectPoints(x, 0.22, w, 0.5));
    holes.push(circlePoints(0, 0.475, 0.36, 28));
    B.add('trim', wallGeometry(2 * PW, PH, 0.12, holes), Fm, move(0, D.DECK, -0.12));
    B.add('panel', box(2 * PW, PH, 0.2), Fm, xf(0, D.DECK + PH / 2, -0.22));
    B.add('trim', new THREE.CircleGeometry(0.36, 28), Fm, move(0, D.DECK + 0.475, -0.118));
    B.add('rib', new THREE.TorusGeometry(0.26, 0.028, 8, 32), Fm, move(0, D.DECK + 0.475, -0.1));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.add('glazeB', new THREE.SphereGeometry(0.05, 8, 6), Fm, xf(Math.cos(a) * 0.15, D.DECK + 0.475 + Math.sin(a) * 0.15, -0.1)); }
    B.add('glazeR', new THREE.SphereGeometry(0.07, 10, 8), Fm, xf(0, D.DECK + 0.475, -0.095));
  }
  ring('trim', 6.06, 5.54, D.DECK + PH, 0.1);
  const turret = (x, z, sx, sz) => {
    const y = D.PED, a0 = Math.atan2(sx, sz);
    B.add('trim', lathe([[0.95, 0], [1.04, 0], [1.04, 0.08], [0.9, 0.22], [0.82, 0.42], [0.85, 0.62], [0.97, 0.8], [1.1, 0.95], [1.2, 1.05], [1.2, 1.14], [1.18, 1.14], [1.18, 2.78], [1.28, 2.88], [1.32, 3], [1.28, 3.08], [1.2, 3.12]].map(([r, yy]) => P(r, yy))), xf(x, y, z));
    B.add('rib', new THREE.TorusGeometry(1.2, 0.045, 8, 40), mul(xf(x, y + 1.2, z), rotX(Math.PI / 2)));
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; B.add('trim', box(0.1, 0.18, 0.14), xf(x + Math.sin(a) * 1.24, y + 2.72, z + Math.cos(a) * 1.24), rotY(a)); }
    for (const da of [-0.85, 0, 0.85]) {                                                               // shooting slits round the drum
      const a = a0 + da, m = mul(xf(x + Math.sin(a) * 1.14, y + 1.45, z + Math.cos(a) * 1.14), rotY(a)), inner = slitPoints(0, 0);
      B.add('dark', plateGeometry(inner), m, move(0, 0, 0.046));
      B.add('stone', bandGeometry(slitPoints(0, 0, 0.08), inner, 0.12), m, move(0, 0, 0.026)); cnt.slits++;
    }
    dome(x, y + 3.12, z, 1.22, 1.05, 8, 8, 0.035, 0.04);
    B.add('gold', new THREE.SphereGeometry(0.2, 16, 12), xf(x, y + 4.31, z));
    B.add('gold', new THREE.CylinderGeometry(0.012, 0.07, 1.7, 12), xf(x, y + 5.26, z));
    B.add('gold', new THREE.SphereGeometry(0.09, 12, 8), xf(x, y + 4.72, z));
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 5.05, z = sz * 5.05;
    B.box('trim', 1.8, 1.0, 1.8, x, D.DECK + 0.5, z);
    B.box('trim', 1.9, 0.1, 1.9, x, D.DECK + 1.05, z);
    B.box('panel', 1.1, 0.5, 0.03, x, D.DECK + 0.5, sz * 5.955);
    B.box('panel', 0.03, 0.5, 1.1, sx * 5.955, D.DECK + 0.5, z);
    turret(x, z, sx, sz);
  }

  // ════════ the belvedere: twelve columns, three arches to a side, a low balustrade, an entablature, the roof, the drum, the dome
  const BC = 2.5, BR = 0.24;
  B.box('stone', 5.9, 0.18, 5.9, 0, D.DECK + 0.09, 0);
  B.box('stone', 5.5, 0.1, 5.5, 0, D.DECK + 0.23, 0);
  B.add('trim', new THREE.CylinderGeometry(1.35, 1.35, D.TOP2 - D.YB, 32), xf(0, (D.YB + D.TOP2) / 2, 0));   // the stair head in the middle
  B.add('dark', box(1.0, 1.9, 0.06), xf(0, D.YB + 0.95, 1.34));
  for (const [x, z] of [[-BC, -BC], [BC, -BC], [-BC, BC], [BC, BC], [-0.95, -BC], [0.95, -BC], [-0.95, BC], [0.95, BC], [-BC, -0.95], [BC, -0.95], [-BC, 0.95], [BC, 0.95]]) column(x, z, D.YB, BR, 2.75, 0.62);
  for (let f = 0; f < 4; f++) {
    const SW = f % 2 === 0 ? 5.62 : 4.6, Fm = frame(f, BC);
    const side = archPoints(-1.725, 0, 1.0, 0.4, 0.4), mid = archPoints(0, 0, 1.35, 0.5, 0.5);
    B.add('wall', slabGeometry([P(-SW / 2, 0), ...side, ...mid, ...archPoints(1.725, 0, 1.0, 0.4, 0.4), P(SW / 2, 0), P(SW / 2, D.TOP2 - D.SPR2), P(-SW / 2, D.TOP2 - D.SPR2)], 0.4), Fm, move(0, D.SPR2, -0.2));
    for (const [c, w, rise] of [[-1.725, 1.0, 0.4], [0, 1.35, 0.5], [1.725, 1.0, 0.4]]) {
      B.add('trim', bandGeometry(archPoints(c, 0, w + 0.28, rise + 0.14, rise + 0.14), archPoints(c, 0, w, rise, rise), 0.09), Fm, move(0, D.SPR2, 0.18));
      B.add('trim', box(0.16, 0.36, 0.11), Fm, xf(c, D.SPR2 + rise + 0.04, 0.245));
    }
    for (const [a, b] of [[-2.5, -0.95], [-0.95, 0.95], [0.95, 2.5]]) balustrade(Fm, a + BR, b - BR, D.YB, { rail: 0.11, gap: 0.4, top: 0.11, step: 0.2 });
  }
  ring('trim', 2.95, 2.3, D.TOP2, 0.25); ring('wall', 3.0, 2.3, D.TOP2 + 0.25, 0.3);
  dentils(D.TOP2 + 0.55, 3.08, 0.12, 0.14, 0.16, 0.36); ring('trim', 3.2, 2.3, D.TOP2 + 0.67, 0.25);
  {                                                                                                    // the roof: a square that swells into the round of the drum
    const N = 64, rings = [];
    for (let j = 0; j <= 10; j++) {
      const e = (j / 10) ** 1.7, ringPts = [];
      for (let i = 0; i < N; i++) {
        const t = (i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), k = 3.0 / Math.max(Math.abs(c), Math.abs(s));
        ringPts.push(V(c * k, D.ENT2, s * k).lerp(V(c * 2.1, D.LOFT, s * 2.1), e));
      }
      rings.push(ringPts);
    }
    B.add('dome', loft(rings));
    for (let k = 0; k < 16; k++) {                                                                      // ribs down the roof …
      const i = (k * N) / 16, pts = rings.map((r) => r[i].clone().multiplyScalar(1.008).setY(r[i].y + 0.01));
      B.add('rib', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, k % 4 === 2 ? 0.075 : 0.032, 6));
    }
    for (const j of [3, 6]) {                                                                           // … and two courses across them
      const pts = rings[j].map((p) => p.clone().multiplyScalar(1.008).setY(p.y + 0.01));
      B.add('rib', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.03, 5));
    }
  }
  B.add('trim', lathe([[2.1, 0], [2.1, 0.65], [2.26, 0.73], [2.3, 0.84], [2.24, 0.9], [2.2, 0.9]].map(([r, y]) => P(r, y))), xf(0, D.LOFT, 0));   // the drum and its cornice
  for (let i = 0; i < 8; i++) {                                                                        // eight niches in it, lit at night
    const a = (i / 8) * Math.PI * 2, m = mul(xf(Math.sin(a) * 2.11, D.LOFT + 0.05, Math.cos(a) * 2.11), rotY(a));
    B.add(i % 2 ? 'roomLit' : 'roomDark', plateGeometry(archPoints(0, 0, 0.5, 0.54, 0.26)), m);
    B.add('rib', bandGeometry(archPoints(0, 0, 0.64, 0.61, 0.33), archPoints(0, 0, 0.5, 0.54, 0.26), 0.06), m, move(0, 0, 0.0));
  }
  dome(0, D.DBASE, 0, 2.2, 1.89, 13, 16, 0.045);
  const LC = D.DBASE + 1.89;                                                                           // the lantern
  B.add('rib', lathe([[0, 0], [0.74, 0], [0.74, 0.1], [0, 0.1]].map(([r, y]) => P(r, y))), xf(0, LC, 0));
  B.add('roomLit', new THREE.CylinderGeometry(0.36, 0.36, 0.8, 20), xf(0, LC + 0.5, 0));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; column(Math.sin(a) * 0.52, Math.cos(a) * 0.52, LC + 0.1, 0.06, 0.8, 0); }
  B.add('rib', lathe([[0, 0], [0.74, 0], [0.74, 0.12], [0, 0.12]].map(([r, y]) => P(r, y))), xf(0, LC + 0.9, 0));
  dome(0, LC + 1.02, 0, 0.72, 0.62, 5, 8, 0.02, 0.025);
  B.add('gold', new THREE.SphereGeometry(0.17, 16, 12), xf(0, LC + 0.62 + 1.02 + 0.12, 0));
  B.add('gold', new THREE.CylinderGeometry(0.012, 0.06, 1.3, 12), xf(0, LC + 1.64 + 0.72, 0));
  B.add('gold', new THREE.SphereGeometry(0.08, 12, 8), xf(0, LC + 1.64 + 0.5, 0));

  // ════════ inside: a floor at every storey and a stair that turns at the back wall
  B.box('deck', 8.9, 0.2, 8.9, 0, D.Y0 - 0.1, 0);
  for (let k = 1; k < D.N; k++) {
    const y = D.Y0 + k * D.SH, rise = D.SH / 2 / 10, tread = 0.27;
    B.box('deck', 8.9, 0.25, 8.9, 0, y - 0.125, 0);
    for (let i = 0; i < 10; i++) {
      const ya = y + rise * (i + 1), yb = y + rise * 10 + rise * (i + 1);
      B.box('deck', tread + 0.02, 0.05, 1.1, -4.3 + (i + 0.5) * tread, ya - 0.025, -3.9);
      B.box('deck', 0.03, rise, 1.1, -4.3 + i * tread, ya - rise / 2, -3.9);
      B.box('deck', tread + 0.02, 0.05, 1.1, -0.5 - (i + 0.5) * tread, yb - 0.025, -2.8);
      B.box('deck', 0.03, rise, 1.1, -0.5 - i * tread, yb - rise / 2, -2.8);
    }
    B.box('deck', 1.1, 0.2, 2.2, -1.05, y + rise * 10 - 0.1, -3.35);
  }

  const meshes = B.build(mats, g);
  const labels = [
    { p: V(1.2, D.DBASE + 1.0, 1.8), n: V(0.3, 0.3, 1), t: '穹顶望亭', s: '十三皮瓦垄 · 十六道肋 · 采光亭' },
    { p: V(5.05, D.PED + 2.2, 5.05), n: V(0.7, 0.1, 0.7), t: '角亭', s: '俗称"燕子窝"，三面开射击孔' },
    { p: V(0, D.DECK + 0.5, 5.95), n: V(0, 0, 1), t: '女儿墙', s: '灰塑面板 · 圆形灰塑' },
    { p: V(3.6, D.SPR + 0.4, 5.63), n: V(0, 0, 1), t: '挑台敞廊', s: '十二根圆柱 · 每面三道拱券' },
    { p: V(0, D.Y1 - 0.5, 6.14), n: V(0, -0.5, 1), t: '挑梁', s: '托住挑出墙外的楼板' },
    { p: V(3.3, D.Y0 + D.SH + 2.3, 5.1), n: V(0, 0, 1), t: '拱券窗', s: '花岗岩窗套 · 铁栅 · 绿色窗框' },
    { p: V(2.2, D.Y0 + 2.0, 5.1), n: V(0, 0, 1), t: '射击孔', s: '丁字形' },
    { p: V(0, D.Y0 + 1.9, 5.2), n: V(0, 0, 1), t: '铁门', s: '花岗岩门框 · 铆钉 · 门楣' },
    { p: V(3.6, 0.6, 5.9), n: V(0, 0.3, 1), t: '花岗岩台基', s: '' },
  ];
  return { group: g, meshes, labels, lamps, cnt };
}
