// main.js — the page: renderer, scene, sky and light, camera, post-processing, the controls, the labels, the compare pane.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { makeTextures } from './textures.js';
import { makeMaterials } from './materials.js';
import { createRig, LIGHTS, mixStates } from './sky.js';
import { buildTower, D, TOP } from './tower.js';
import { buildSite } from './site.js';

const q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const still = q.has('still');                                    // a still frame for screenshots: the camera set, a few frames only
if (still && q.get('ui') !== '1') document.body.classList.add('still');

// where the camera stands: a target, and an azimuth (round from the front towards the right), an elevation and a distance from it
const VIEWS = {
  hero: { t: [0, 16.5, 0], az: 38, el: 9, d: 94 },
  front: { t: [0, 16, 0], az: 0, el: 7, d: 90 },
  arcade: { t: [3.2, 20.6, 5.2], az: 38, el: 8, d: 17 },
  dome: { t: [0, 29.6, 0], az: 42, el: 20, d: 22 },
  door: { t: [0, 2.9, 5.6], az: 22, el: 9, d: 12 },
  worm: { t: [0, 24, 0], az: 32, el: -52, d: 28 },
  top: { t: [0, 27, 0], az: 40, el: 46, d: 48 },
};
const VIEW_NAMES = { hero: '全景', front: '正面', arcade: '挑台', dome: '穹顶', door: '入口', worm: '仰视', top: '鸟瞰' };
const LIGHT_NAMES = { dawn: '清晨', noon: '正午', dusk: '黄昏', night: '夜晚' };
const place = (v) => {
  const t = v.t, az = v.az, el = v.el, d = v.d, a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return { target: new THREE.Vector3(...t), pos: new THREE.Vector3(t[0] + Math.sin(a) * Math.cos(e) * d, t[1] + Math.sin(e) * d, t[2] + Math.cos(a) * Math.cos(e) * d), polar: el < 0 ? 2.6 : 1.53 };
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const snapshot = (s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v && v.isColor ? v.clone() : v && v.isVector3 ? v.clone() : v]));

// ---------- renderer and camera
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2600);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 4, maxDistance: 210, maxPolarAngle: 1.53, screenSpacePanning: false, autoRotateSpeed: 0.45 });
let composer = null, gtao = null, bloom = null, rig = null, mats = null, flight = null, lightTween = null, time = 0, frames = 0;
const AO = 1.0;
const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), TOP + 1);

function resize() {
  const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
}
addEventListener('resize', resize);

// ---------- camera moves
function flyTo(name, instant = false, dur = 1.5) {
  const v = place(VIEWS[name]);
  controls.minPolarAngle = 0; controls.maxPolarAngle = v.polar;
  if (instant || still) { camera.position.copy(v.pos); controls.target.copy(v.target); controls.update(); flight = null; return; }
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: v.pos, t1: v.target, t: 0, dur };
}
function setLight(name, instant = false) {
  const to = LIGHTS[name];
  if (instant || still || !rig) { rig.apply(snapshot(to)); rig.bake(); bloom.strength = to.bloom; lightTween = null; return; }
  lightTween = { from: snapshot(rig.state), to, t: 0, cur: {} };
}

// ---------- the section plane
function setCut(v) {
  const on = v > 0.004;
  plane.constant = THREE.MathUtils.lerp(TOP + 1, D.PL - 0.2, Math.min(v, 1));
  for (const m of cutMats) { m.clippingPlanes = on ? [plane] : null; m.clipShadows = true; m.needsUpdate = true; }
  for (const m of mats.hollow) { const side = on ? THREE.DoubleSide : THREE.FrontSide; if (m.side !== side) { m.side = side; m.needsUpdate = true; } }   // once cut, a wall shows its inside
  if (gtao) gtao.blendIntensity = on ? 0 : AO;                 // the AO pre-pass does not know the plane
}
let cutMats = [];
let gtaoEnabled = true;

// ---------- labels
const tags = [];
let showLabels = false;
function initLabels(list) {
  const NS = 'http://www.w3.org/2000/svg', box = $('labels'), leads = $('leads');
  for (const L of list) {
    const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = `<b>${L.t}</b><span>${L.s}</span>`; box.appendChild(el);
    const line = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '3'); leads.append(line, dot);
    tags.push({ ...L, el, line, dot });
  }
}
const camDir = new THREE.Vector3(), pv = new THREE.Vector3();
function updateLabels() {
  const w = canvas.clientWidth, h = canvas.clientHeight, right = [], left = [];
  camera.getWorldDirection(camDir);
  for (const T of tags) {
    pv.copy(T.p).project(camera);
    const vis = showLabels && pv.z < 1 && T.n.dot(camDir) < -0.08 && Math.abs(pv.x) < 0.96 && Math.abs(pv.y) < 0.96;
    T.el.classList.toggle('show', vis);
    const show = vis ? 'visible' : 'hidden';
    T.line.setAttribute('visibility', show); T.dot.setAttribute('visibility', show);
    if (!vis) continue;
    const x = ((pv.x + 1) / 2) * w, y = ((1 - pv.y) / 2) * h;
    (x > w * 0.6 ? right : left).push({ T, x, y });
  }
  for (const [list, dir] of [[right, -1], [left, 1]]) {                       // top to bottom, each pushed under the one above it
    list.sort((a, b) => a.y - b.y);
    let floor = -Infinity;
    for (const { T, x, y } of list) {
      const lx = x + dir * 44, ly = Math.max(y - 36, floor), tw = T.el.offsetWidth || 120;
      floor = ly + (T.el.offsetHeight || 26) + 8;
      T.el.style.transform = `translate(${Math.round(dir < 0 ? lx - tw : lx)}px, ${Math.round(ly)}px)`;
      for (const [k, val] of Object.entries({ x1: x, y1: y, x2: lx, y2: ly + 15 })) T.line.setAttribute(k, val);
      T.dot.setAttribute('cx', x); T.dot.setAttribute('cy', y);
    }
  }
}

// ---------- building the scene
async function start() {
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)));        // let the loader paint first
  const t0 = performance.now();
  const T = makeTextures(), maxAniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of Object.values(T)) t.anisotropy = Math.min(8, maxAniso);
  mats = makeMaterials(T);
  if (q.get('ao') === '0') { gtaoEnabled = false; }
  if (q.get('debug')) for (const k of q.get('debug').split(',')) if (mats[k]) { mats[k].color.set(0xff00ff); mats[k].map = null; }   // ?debug=wall,panel: paint materials to tell surfaces apart
  rig = createRig(renderer, scene, mats);
  const tower = buildTower(mats); scene.add(tower.group);
  const site = buildSite(mats); scene.add(site.group);
  cutMats = [...new Set(tower.meshes.map((m) => m.material))];
  for (const p of [...tower.lamps, ...site.lamps]) { const l = new THREE.PointLight(0xffc070, 0, 16, 2); l.position.copy(p); scene.add(l); rig.lamps.push(l); }

  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }));
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  try {
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = AO;
    gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.2, thickness: 2, scale: 1.4, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 16 });
    const render = gtao.render.bind(gtao);                            // the AO pre-pass should not see the sky dome
    gtao.render = (...a) => { rig.sky.mesh.visible = false; render(...a); rig.sky.mesh.visible = true; };
    gtao.enabled = gtaoEnabled;
    composer.addPass(gtao);
  } catch (e) { console.warn('ambient occlusion unavailable:', e.message); gtao = null; }
  bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.25, 0.6, 0.92);
  composer.addPass(bloom, new OutputPass());

  const view = VIEWS[q.get('view')] ? q.get('view') : 'hero', light = LIGHTS[q.get('light')] ? q.get('light') : 'dusk';
  setLight(light, true);
  resize();
  initLabels(tower.labels);
  const hero = place(VIEWS[view]);
  if (still) flyTo(view, true);
  else {                                                                                             // the opening flight: from higher and further round …
    const v = VIEWS[view], from = place({ ...v, az: v.az - 36, el: Math.max(v.el, 0) + 15, d: v.d * 1.24 });
    camera.position.copy(from.pos); controls.target.copy(hero.target); controls.maxPolarAngle = 1.25; flyTo(view, false, 2.4);   // … swinging round into place
  }
  if (still && (q.has('az') || q.has('t'))) {                              // ?az=&el=&d=&t=x,y,z : any camera, for close-ups
    const v = { ...VIEWS[view], az: +(q.get('az') ?? VIEWS[view].az), el: +(q.get('el') ?? VIEWS[view].el), d: +(q.get('d') ?? VIEWS[view].d) };
    if (q.has('t')) v.t = q.get('t').split(',').map(Number);
    const p = place(v); camera.position.copy(p.pos); controls.target.copy(p.target); controls.update();
  }
  if (q.get('labels') === '1') setLabels(true);
  if (q.get('cut')) setCut(+q.get('cut') / 100);
  if (q.get('spin') === '1' && !still) controls.autoRotate = true;
  if (q.get('compare') === '1') setCompare(true);

  let tris = 0, calls = 0;
  scene.traverse((o) => { if (o.isMesh && o.name !== 'sky') { calls++; tris += (o.geometry.attributes.position.count / 3) * (o.isInstancedMesh ? o.count : 1); } });
  const n = tower.cnt, ms = Math.round(performance.now() - t0);
  $('stats').textContent = `${Math.round(tris).toLocaleString('en-US')} 个三角面 · ${calls} 次绘制 · 搭建 ${ms} ms · 拱券窗 ${n.windows} · 射击孔 ${n.slits} · 圆柱 ${n.columns} · 栏杆柱 ${n.balusters} · 挑梁 ${n.corbels} · 齿饰 ${n.dentils} · 穹顶肋 ${n.ribs}`;
  window.__info = { tris: Math.round(tris), calls, buildMs: ms, top: TOP.toFixed(1), ...n };
  window.__app = { THREE, scene, camera, renderer, mats, tower };     // for poking at the scene from the console
  buildUI(view, light);
  clock.start();
  loop();
}

// ---------- the interface
function segmented(el, names, current, onPick) {
  el.innerHTML = '';
  for (const [key, label] of Object.entries(names)) {
    const b = document.createElement('button'); b.textContent = label; b.dataset.key = key; b.classList.toggle('on', key === current);
    b.onclick = () => onPick(key); el.appendChild(b);
  }
}
function mark(el, key) { for (const b of el.children) b.classList.toggle('on', b.dataset.key === key); }
function setLabels(on) { showLabels = on; $('tLabels').classList.toggle('on', on); }
function setCompare(on) {
  const cmp = $('cmp');
  document.body.classList.toggle('compare', on); $('tCompare').classList.toggle('on', on);
  if (on && !cmp.src) cmp.src = q.get('lego') || '../../sets/diaolou-dome/out/set.html?view=hero';
  resize();
}
function buildUI(view, light) {
  segmented($('views'), VIEW_NAMES, view, (k) => { mark($('views'), k); flyTo(k); });
  segmented($('lights'), LIGHT_NAMES, light, (k) => { mark($('lights'), k); setLight(k); });
  $('tLabels').onclick = () => setLabels(!showLabels);
  $('tSpin').onclick = () => { controls.autoRotate = !controls.autoRotate; $('tSpin').classList.toggle('on', controls.autoRotate); };
  $('tCompare').onclick = () => setCompare(!document.body.classList.contains('compare'));
  $('cmpClose').onclick = () => setCompare(false);
  $('cut').oninput = (e) => setCut(+e.target.value / 100);
  if (controls.autoRotate) $('tSpin').classList.add('on');
}

// ---------- the loop
const clock = new THREE.Clock(false);
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  if (flight) {
    flight.t += dt / flight.dur;
    const k = ease(Math.min(flight.t, 1));
    camera.position.lerpVectors(flight.p0, flight.p1, k); controls.target.lerpVectors(flight.t0, flight.t1, k);
    if (flight.t >= 1) flight = null;
  }
  if (lightTween) {
    lightTween.t += dt / 1.6;
    const k = ease(Math.min(lightTween.t, 1));
    rig.apply(mixStates(lightTween.from, lightTween.to, k, lightTween.cur));
    bloom.strength = lightTween.cur.bloom;
    if (frames % 5 === 0 || lightTween.t >= 1) rig.bake();        // reflections follow the sky
    if (lightTween.t >= 1) lightTween = null;
  }
  if (!flight) controls.update();
  rig.sky.mesh.position.copy(camera.position);
  rig.tick(dt);
  mats.water.normalMap.offset.set(time * 0.012, time * 0.007);
  updateLabels();
  composer.render();
  if (++frames === 5) { window.__ready = true; $('load').classList.add('hide'); }
  if (!still || frames < 30) requestAnimationFrame(loop);
}

start().catch((e) => { console.error(e); $('load').querySelector('.s').textContent = '搭建失败：' + e.message; });
