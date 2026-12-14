// sky.js — one shader draws the sky (a gradient, the sun or the moon, drifting clouds, stars) and is baked into the
// environment map; four presets move the sun and recolour everything between morning, noon, dusk and night.
import * as THREE from 'three';

const VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;                       // always as far away as the far plane
  }`;
const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 topColor, horizonColor, bottomColor, sunColor, sunDir, cloudLight, cloudDark;
  uniform float glow, disc, cloud, stars, time;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.5));
    col = mix(bottomColor, col, smoothstep(-0.1, 0.015, h));
    float sd = dot(d, sunDir);
    col += sunColor * glow * 0.10 * pow(max(sd, 0.0), 3.0);
    col += sunColor * glow * 0.45 * pow(max(sd, 0.0), 28.0);
    col += sunColor * 6.0 * smoothstep(disc, disc + 0.0006, sd);
    float fade = smoothstep(-0.01, 0.05, h) * cloud;
    if (fade > 0.001) {
      vec2 p = d.xz / (h + 0.06) * 0.55 + vec2(time * 0.006, time * 0.002);
      float n = fbm(p * 1.3) * 0.78 + fbm(p * 3.4 + 3.0) * 0.22;          // where there is cloud, and how thick
      float cover = smoothstep(0.52 - cloud * 0.14, 0.6 - cloud * 0.1, n);
      vec3 cc = mix(cloudLight, cloudDark, smoothstep(0.56, 0.74, n) * 0.85);  // lit rims, darker bodies
      cc = mix(cc, cloudLight, pow(max(sd, 0.0), 4.0) * 0.6);                   // and lit again towards the sun
      col = mix(col, cc, cover * fade);
    }
    if (stars > 0.001) {
      vec2 sp = d.xz / (abs(d.y) + 0.25) * 60.0, i = floor(sp);
      float s = step(0.982, hash(i)) * (0.5 + 0.5 * hash(i + 7.0));
      float dot2 = smoothstep(0.55, 0.0, length(fract(sp) - 0.5));
      col += vec3(0.9, 0.95, 1.0) * s * dot2 * stars * smoothstep(0.02, 0.25, h) * (1.0 - fade);
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

function createSky(radius) {
  const uniforms = {
    topColor: { value: new THREE.Color() }, horizonColor: { value: new THREE.Color() }, bottomColor: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, cloudLight: { value: new THREE.Color() }, cloudDark: { value: new THREE.Color() },
    glow: { value: 1 }, disc: { value: 0.9988 }, cloud: { value: 0.5 }, stars: { value: 0 }, time: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  mesh.frustumCulled = false; mesh.renderOrder = -1;
  return { mesh, uniforms, material };
}

// azimuth is counted from the front (+z) towards the right (+x); elevation above the horizon
const dir = (az, el) => { const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el); return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
const C = (hex) => new THREE.Color(hex);
const PRESETS = {
  dawn:  { az: 104, el: 14, sun: 0xffd4b4, sunI: 3.0, hemiSky: 0xcfe0ff, hemiGround: 0x7c6c4c, hemiI: 0.55, env: 0.75, expo: 1.05, top: 0x5d86c4, hor: 0xf3dac8, bot: 0x9a8464, glow: 1.2, disc: 0.9988, cloud: 0.6, cLight: 0xfff0e6, cDark: 0x9a93b0, stars: 0, lamps: 0.35, win: 0.25, bloom: 0.22, fog: 0xe9d6c6 },
  noon:  { az: 25, el: 64, sun: 0xfff4e2, sunI: 3.8, hemiSky: 0xa9ccff, hemiGround: 0x77704f, hemiI: 0.55, env: 0.9, expo: 0.84, top: 0x2560c4, hor: 0xc4dcf3, bot: 0x8f8a70, glow: 0.6, disc: 0.9993, cloud: 0.5, cLight: 0xffffff, cDark: 0x9fb0c8, stars: 0, lamps: 0, win: 0, bloom: 0.18, fog: 0xd4e6f7 },
  dusk:  { az: 63, el: 11, sun: 0xffb268, sunI: 3.6, hemiSky: 0xb9c6ea, hemiGround: 0x6d5236, hemiI: 0.5, env: 0.7, expo: 1.08, top: 0x2f4390, hor: 0xffb272, bot: 0x7a5a3c, glow: 1.6, disc: 0.9986, cloud: 0.62, cLight: 0xffd6a0, cDark: 0x6a5a86, stars: 0.12, lamps: 0.8, win: 0.6, bloom: 0.26, fog: 0xe8c3a0 },
  night: { az: -50, el: 42, sun: 0xa9c0ee, sunI: 0.5, hemiSky: 0x2a3a66, hemiGround: 0x0c0d12, hemiI: 0.35, env: 0.35, expo: 1.25, top: 0x02040c, hor: 0x101b33, bot: 0x05070b, glow: 0.5, disc: 0.99965, cloud: 0.4, cLight: 0x7f90b8, cDark: 0x141b2c, stars: 1, lamps: 1, win: 1, bloom: 0.55, fog: 0x0d1424 },
};
// a preset as live values: colours, the sun's direction, numbers
export const LIGHTS = Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, {
  dir: dir(p.az, p.el), sun: C(p.sun), sunI: p.sunI, hemiSky: C(p.hemiSky), hemiGround: C(p.hemiGround), hemiI: p.hemiI, env: p.env, expo: p.expo,
  top: C(p.top), hor: C(p.hor), bot: C(p.hor).lerp(C(p.bot), 0.35), glow: p.glow, disc: p.disc, cloud: p.cloud, cLight: C(p.cLight), cDark: C(p.cDark), fog: C(p.hor).lerp(C(p.bot), 0.35),
  stars: p.stars, lamps: p.lamps, win: p.win, bloom: p.bloom,
}]));
export function mixStates(a, b, t, out = {}) {
  for (const k of Object.keys(b)) { const v = b[k]; if (v.isColor || v.isVector3) out[k] = (out[k] ?? v.clone()).copy(a[k]).lerp(v, t); else out[k] = a[k] + (v - a[k]) * t; }
  return out;
}

// sun, sky, ambient light, fog and the environment map, driven by one state
export function createRig(renderer, scene, mats) {
  const sky = createSky(1200);
  scene.add(sky.mesh);
  const envScene = new THREE.Scene(); envScene.add(createSky(60).mesh);
  envScene.children[0].material = sky.material;                      // the little dome draws with the same uniforms

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 320 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  sun.target.position.set(0, 10, 0);
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  scene.add(hemi);
  scene.fog = new THREE.Fog(0xffffff, 105, 300);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let env = null, state = LIGHTS.noon, time = 0;
  const lamps = [];
  return {
    sky, sun, lamps,
    get state() { return state; },
    apply(st) {
      state = st;
      const u = sky.uniforms;
      u.topColor.value.copy(st.top); u.horizonColor.value.copy(st.hor); u.bottomColor.value.copy(st.bot); u.sunColor.value.copy(st.sun); u.sunDir.value.copy(st.dir);
      u.cloudLight.value.copy(st.cLight); u.cloudDark.value.copy(st.cDark);
      u.glow.value = st.glow; u.disc.value = st.disc; u.cloud.value = st.cloud; u.stars.value = st.stars;
      sun.position.copy(st.dir).multiplyScalar(160).add(sun.target.position); sun.color.copy(st.sun); sun.intensity = st.sunI;
      hemi.color.copy(st.hemiSky); hemi.groundColor.copy(st.hemiGround); hemi.intensity = st.hemiI;
      scene.environmentIntensity = st.env;
      scene.fog.color.copy(st.fog);
      renderer.toneMappingExposure = st.expo;
      mats.roomLit.emissiveIntensity = st.win * 1.8;
      mats.lampGlass.emissiveIntensity = 0.3 + st.lamps * 3.2;
      for (const l of lamps) l.intensity = st.lamps * 55;
    },
    bake() {                                // the sky as it is now, for reflections and indirect light
      if (env) env.dispose();
      env = pmrem.fromScene(envScene, 0.02, 0.1, 100);
      scene.environment = env.texture;
    },
    tick(dt) { time += dt; sky.uniforms.time.value = time; },
  };
}
