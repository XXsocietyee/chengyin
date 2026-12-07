/* ===== 城市 (cyber look): a real 3D street, rendered live with three.js r128, that you walk through as you read =====
   The owner asked for "a city built in 3D by someone else", not a video and not a toy: a detailed Tokyo street corner
   made by another artist, loaded as glTF and lit per scene, with the camera moving through it at street level.

   SOURCES AND LICENCES (shipped next to the page in assets/city/, nothing is fetched from another host at run time)
   - assets/city/citytokyo.js — 3D model "Littlest Tokyo" by Glen Fox (glenatron), licence CC BY 4.0
       https://sketchfab.com/models/94b24a60dc1b48248de50bf087c0f042  ·  https://artstation.com/artwork/1AGwX
       (the copy used by the official three.js example webgl_animation_keyframes, examples/models/gltf/LittlestTokyo.glb).
       Changes: its 4096px texture re-encoded at 2048px (GLB 4.1 → 3.3 MB), embedded as base64 so the page also works
       from file:// (no fetch / CORS). Its own animation (the tram, the moving parts) plays as in the three.js example.
   - assets/city/GLTFLoader.js, DRACOLoader.js, SkeletonUtils.js — three.js r128 examples/js (loaders, utils), MIT, © three.js authors
   - assets/city/citydraco.js — Draco glTF decoder (draco_wasm_wrapper.js + draco_decoder.wasm from three.js r128
       examples/js/libs/draco/gltf), Apache-2.0, © Google; embedded as a string + base64 for file://.
   - Added here, in code: sky colour, fog, lighting per time of day, emissive boost of the lit interiors, rain streaks,
       the grade that keeps the reading column dark. No rain (owner, 12-06): only the light tells day from night.

   SCENES (by palette) — one model, five ways through it
   - white 街道 · 白天: daylight, a walk around the street corner past the shop fronts
   - yellow 街道 · 黄昏: the same walk at golden hour, low warm sun, first interiors lit
   - default 街道 · 夜: night — dark sky, lit windows and signs, haze
   - blue 地铁 · 高架: blue hour, the camera rides along the elevated tram line
   - red 弄堂 · 夜: night, a tight path low between the buildings

   HOW IT MOVES
   - each scene has a closed camera path (Catmull-Rom through hand-placed points; the gaze looks a little ahead along it
     and turns partly toward the block, so the shops stay in view). The camera
     only moves when you swipe: distance along the path = the story's scroll (this.top px × px per scene), eased to a
     stop; scrolling back walks back. Idle: a very slight breathing sway. Tilt (GR) turns the head a little.
   - the model's own animation keeps running; Reduce Motion gives one still frame. GPU resources are released when the
     canvas leaves the page (watchdog) or on stop(). */

if (typeof PAL_LABELS !== 'undefined') PAL_LABELS.cyber = {white: '街道 · 白天', yellow: '街道 · 黄昏', default: '街道 · 夜', blue: '地铁 · 高架', red: '弄堂 · 夜'};
if (typeof PAL_ORDER !== 'undefined') PAL_ORDER.cyber = ['white', 'yellow', 'default', 'blue', 'red'];

const CITY_CREDIT = 'Littlest Tokyo · Glen Fox · CC BY 4.0';
const CITY_A = 'assets/city/';
/* path: which camera path (CITY_PATHS);
   sky: [zenith, horizon]; fog: [near, far]; hemi: [sky, ground, intensity]; sun: [colour, intensity, x, y, z];
   glow: emissive boost of the lit interiors; lamps: coloured street-light strength (night); px: path units per scrolled px; veil: [base, reading-column] darkening */
const CITY_SCENES = {
  white: {path: 'walk', sky: ['#6fa8dc', '#d9e8f0'], fog: [6, 30], hemi: ['#eaf4ff', '#7a6a5a', 1.1], sun: ['#fff1d6', 1.6, -4, 8, 5], glow: 1, rain: 0, px: .0016, veil: [.36, .3]},
  yellow: {path: 'walk', sky: ['#40355f', '#f2a060'], fog: [5, 26], hemi: ['#ffc49a', '#3a2c3a', .8], lamps: .35, sun: ['#ff9440', 1.7, 7, 2.2, 4], glow: 3, rain: 0, px: .0016, veil: [.3, .28]},
  default: {path: 'walk', sky: ['#04050c', '#1c1630'], fog: [3, 18], hemi: ['#6a78c8', '#1a1020', .62], lamps: 1, sun: ['#8c96ff', .35, -3, 6, 2], glow: 9, rain: 0, px: .0016, veil: [.2, .22]},
  blue: {path: 'tram', sky: ['#081936', '#3a5a90'], fog: [4, 22], hemi: ['#8aa4e0', '#121a2a', .7], lamps: .7, sun: ['#9fb6ff', .5, -3, 6, 2], glow: 6, rain: 0, px: .0022, veil: [.24, .24]},
  red: {path: 'lane', sky: ['#0a0406', '#341214'], fog: [2, 14], hemi: ['#b06a5a', '#180806', .5], lamps: 1, lampCol: ['#ff4a30', '#ffb050', '#ff3060'], sun: ['#ffae70', .4, 3, 6, 2], glow: 8, rain: 0, px: .0014, veil: [.22, .24]},
};
/* camera paths through the model (model recentred so the street is at y = 0 and the block's middle at x = z = 0;
   its props are chunky, so eye height ≈ .5 reads as a person on the pavement). in: how much the gaze turns toward the block. */
const CITY_PATHS = {
  /* street level: along the front street, up the crossing side, through the lantern passage, down the lane, back along the front
     (the tram side is left out: the tram runs there and the pavement is lined with trees) */
  walk: {in: .3, up: .04, path: [[-1.9, .52, 2.62], [-.4, .52, 2.62], [1.2, .52, 2.6], [2.45, .52, 2.5], [2.62, .52, 1.3], [2.6, .52, .2], [1.6, .5, -.02], [.6, .5, .05], [.42, .5, .9], [.42, .5, 1.8], [.1, .5, 2.36], [-1.2, .52, 2.38], [-2.2, .52, 2.45]]},
  /* along the tram line at the height of the overhead wires (left and back), then back round outside the block */
  tram: {in: .14, up: -.05, path: [[-2.0, .95, 2.9], [-2.5, .95, 1.4], [-2.5, .95, 0], [-2.4, 1.0, -1.3], [-1.7, 1.0, -2.25], [-.4, 1.0, -2.3], [.9, 1.0, -2.3], [2.2, 1.1, -2.35], [3.0, 1.25, -1.4], [3.05, 1.3, .4], [3.0, 1.25, 2.2], [1.6, 1.1, 3.05], [-.4, 1.0, 3.05]]},
  /* the narrow lane between the two buildings, from the front street up toward its shuttered end; once: an open path walked
     back and forth (scrolling on past the end walks you back down it, still facing up the lane) */
  lane: {in: 0, up: .1, once: 1, path: [[.42, .44, 2.62], [.4, .44, 1.95], [.39, .45, 1.35], [.41, .46, .85]]},
};
const cityRM = () => typeof RM !== 'undefined' && RM.matches;
const CITY_LIVE = new Set();
/* one watchdog for every live scene: GPU resources go when its canvas leaves the page */
setInterval(() => CITY_LIVE.forEach(w => { if (!w.cv.isConnected && w._citySeen) w.cityKill(); else if (w.cv.isConnected) w._citySeen = true; }), 1000);

/* ---- loading: GLTFLoader + DRACOLoader + the embedded decoder and model, once per page ---- */
const cityScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.append(s); });
const cityB64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
let CITY_KIT = null, CITY_KIT_P = null;
function cityKit() {
  if (CITY_KIT_P) return CITY_KIT_P;
  CITY_KIT_P = (async () => {
    if (typeof THREE === 'undefined') throw new Error('three.js missing');
    if (!THREE.GLTFLoader) await cityScript(CITY_A + 'GLTFLoader.js');
    if (!THREE.DRACOLoader) await cityScript(CITY_A + 'DRACOLoader.js');
    if (!THREE.SkeletonUtils) await cityScript(CITY_A + 'SkeletonUtils.js');
    if (!window.CITY_DRACO) await cityScript(CITY_A + 'citydraco.js');
    if (!window.CITY_TOKYO_GLB) await cityScript(CITY_A + 'citytokyo.js');
    const draco = new THREE.DRACOLoader(), lib = {wrapper: window.CITY_DRACO.wrapper, wasm: cityB64(window.CITY_DRACO.wasm)};
    /* the decoder comes from the embedded copy, never from a URL (file:// cannot fetch) */
    draco._loadLibrary = (url) => Promise.resolve(/\.wasm$/.test(url) ? lib.wasm : lib.wrapper);
    draco.setDecoderConfig({type: 'wasm'});
    const gl = new THREE.GLTFLoader(); gl.setDRACOLoader(draco);
    const g = await new Promise((res, rej) => gl.parse(cityB64(window.CITY_TOKYO_GLB), '', res, rej));
    draco.dispose();
    try { delete window.CITY_TOKYO_GLB; delete window.CITY_DRACO; } catch (e) { window.CITY_TOKYO_GLB = window.CITY_DRACO = null; }
    return (CITY_KIT = {scene: g.scene, clips: g.animations});
  })();
  CITY_KIT_P.catch(() => { CITY_KIT_P = null; });
  return CITY_KIT_P;
}

World.prototype.prepCity = function () {};

/* ---- one scene per World ---- */
World.prototype.cityMount = function () {
  const par = this.cv.parentNode; if (!par) return null;
  const sc = CITY_SCENES[this.pal] || CITY_SCENES.default;
  const box = document.createElement('div'); box.className = 'world world--city'; box.setAttribute('aria-hidden', 'true');
  par.insertBefore(box, this.cv);
  const C = {box, sc, dist: 0, yaw: 0, pitch: 0, ms: 0, frames: 0, dirty: true};
  if (this.o.mode === 'brief' && this.W >= 380) { const cr = document.createElement('div'); cr.className = 'city__credit'; cr.textContent = CITY_CREDIT; par.append(cr); C.credit = cr; }
  CITY_LIVE.add(this);
  cityKit().then(kit => { if (this._city === C && C.box.isConnected) this.cityBuild(C, kit); }).catch(e => { C.err = String(e && e.message || e); });
  return C;
};

World.prototype.cityBuild = function (C, kit) {
  const T = THREE, sc = C.sc, W = this.W, H = this.H;
  let ren;
  try { ren = new T.WebGLRenderer({antialias: true, alpha: false, powerPreference: 'low-power'}); } catch (e) { C.err = 'webgl'; return; }
  ren.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); ren.setSize(W, H, false); ren.outputEncoding = T.sRGBEncoding;
  ren.domElement.className = 'city__gl'; C.box.append(ren.domElement);
  const scene = new T.Scene(), own = [], keep = o => (own.push(o), o);
  { const c = document.createElement('canvas'); c.width = 2; c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, sc.sky[0]); g.addColorStop(.62, sc.sky[1]); g.addColorStop(1, sc.sky[1]); x.fillStyle = g; x.fillRect(0, 0, 2, 128);
    const t = keep(new T.CanvasTexture(c)); t.encoding = T.sRGBEncoding; scene.background = t; }
  scene.fog = new T.Fog(sc.sky[1], sc.fog[0], sc.fog[1]);
  scene.add(new T.HemisphereLight(sc.hemi[0], sc.hemi[1], sc.hemi[2]));
  const sun = new T.DirectionalLight(sc.sun[0], sc.sun[1]); sun.position.set(sc.sun[2], sc.sun[3], sc.sun[4]); scene.add(sun);
  /* the model: geometry shared with the page-wide copy, materials cloned so each scene can light them its own way */
  const model = THREE.SkeletonUtils.clone(kit.scene), mats = new Map();  /* SkeletonUtils: the model has skinned parts */
  model.scale.setScalar(.01); model.position.set(.85, 1.97, .25);
  model.traverse(o => { if (!o.isMesh) return; const m0 = o.material; let m = mats.get(m0);
    if (!m) { m = keep(m0.clone()); if (m.emissiveMap || (m.emissive && m.emissive.getHex())) m.emissiveIntensity = sc.glow; mats.set(m0, m); }
    o.material = m; });
  /* no vehicles on the street (owner, round 3): the tram (Object675, with its wires and carriage) is hidden */
  ['Object675'].forEach(n => { const o = model.getObjectByName(n); if (o) o.visible = false; });
  scene.add(model);
  /* night: a few coloured street lights round the block (neon pink, cyan, sodium) — the model has no light sources of its own */
  if (sc.lamps) (sc.lampCol || ['#ff3ea5', '#39d8ff', '#ffb060']).forEach((col, i) => { const L = new T.PointLight(col, 1.6 * sc.lamps, 3.6, 1.6);
    L.position.set([2.3, -2.1, .6][i], 1.1, [1.9, .2, -1.9][i]); scene.add(L); });
  const mixer = new T.AnimationMixer(model); kit.clips.forEach(a => mixer.clipAction(a).play());
  /* rain: short streaks in a box that travels with the camera */
  if (sc.rain) {
    const n = 420, pos = new Float32Array(n * 6), seed = [], r = rng(5); for (let i = 0; i < n; i++) seed.push([(r() - .5) * 3, r() * 2.4, -r() * 4 - .2, .7 + r() * .6]);
    const geo = keep(new T.BufferGeometry()); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const rain = new T.LineSegments(geo, keep(new T.LineBasicMaterial({color: '#c4d0ff', transparent: true, opacity: .28 * sc.rain, depthWrite: false}))); rain.frustumCulled = false; scene.add(rain);
    C.rainStep = (dt, cam) => { const q = cam.quaternion; for (let i = 0; i < n; i++) { const d = seed[i]; d[1] -= dt * 4 * d[3]; if (d[1] < 0) d[1] += 2.4;
      const v = new T.Vector3(d[0], 0, d[2]).applyQuaternion(q); const k = i * 6, x = cam.position.x + v.x, y = cam.position.y - 1 + d[1], z = cam.position.z + v.z;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; pos[k + 3] = x + .006; pos[k + 4] = y + .07 * d[3]; pos[k + 5] = z; } geo.attributes.position.needsUpdate = true; };
  }
  const P = CITY_PATHS[sc.path], V = a => new T.Vector3(a[0], a[1], a[2]);
  C.curve = new T.CatmullRomCurve3(P.path.map(V), !P.once, 'centripetal'); C.P = P;
  C.len = C.curve.getLength();
  const cam = new T.PerspectiveCamera(sc.path === 'tram' ? 62 : 70, W / H, .07, sc.fog[1] + 4);
  Object.assign(C, {ren, scene, cam, model, mixer, own, built: true, dirty: true, tmp: new T.Vector3(), tmp2: new T.Vector3()});
};

World.prototype.cityKill = function () {
  const C = this._city; CITY_LIVE.delete(this); this._city = null; if (!C) return;
  if (C.ren) { try { C.mixer.stopAllAction(); C.mixer.uncacheRoot(C.model); } catch (e) {} C.own.forEach(o => { try { o.dispose(); } catch (e) {} }); C.ren.dispose(); try { C.ren.forceContextLoss(); } catch (e) {} }
  C.box.remove(); C.credit && C.credit.remove();
};
{ const stop0 = World.prototype.stop; World.prototype.stop = function () { stop0.call(this); if (this._city) this.cityKill(); }; }

/* the veil is static for a scene: draw it once, blit it every frame (keeps the reading column ≥4.5:1 against white) */
World.prototype.cityVeil = function (sc) {
  const W = this.W, H = this.H, cv = document.createElement('canvas'); cv.width = Math.round(W * this.dpr); cv.height = Math.round(H * this.dpr);
  const x = cv.getContext('2d'); x.scale(this.dpr, this.dpr); const [base, col] = sc.veil;
  x.fillStyle = `rgba(4,6,12,${base})`; x.fillRect(0, 0, W, H);
  /* the reading column: darker in the middle, open at the edges so the street still reads as a street */
  const gc = x.createLinearGradient(0, 0, W, 0); gc.addColorStop(0, 'rgba(4,6,12,0)'); gc.addColorStop(.14, `rgba(4,6,12,${col})`); gc.addColorStop(.86, `rgba(4,6,12,${col})`); gc.addColorStop(1, 'rgba(4,6,12,0)'); x.fillStyle = gc; x.fillRect(0, 0, W, H);
  const gv = x.createLinearGradient(0, 0, 0, H); gv.addColorStop(0, 'rgba(0,0,0,.4)'); gv.addColorStop(.2, 'rgba(0,0,0,0)'); gv.addColorStop(.8, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = gv; x.fillRect(0, 0, W, H);
  const rr = x.createRadialGradient(W / 2, H * .5, H * .25, W / 2, H * .5, H * .78); rr.addColorStop(0, 'rgba(0,0,0,0)'); rr.addColorStop(1, 'rgba(0,0,0,.4)'); x.fillStyle = rr; x.fillRect(0, 0, W, H);
  return cv;
};

World.prototype.d_cyber = function (c) {
  const W = this.W, H = this.H, dt = this.dt || .016, rm = cityRM();
  c.clearRect(0, 0, W, H);
  if (!this._city) { this._city = this.cityMount(); if (!this._city) { c.fillStyle = '#0b0d14'; c.fillRect(0, 0, W, H); return; } this._cityVeil = this.cityVeil(this._city.sc); }
  const C = this._city;
  if (C.built && (!rm || C.dirty)) {
    const sc = C.sc, t = this.t || 0, cam = C.cam;
    /* forward only when you swipe: distance along the path = the story's scroll, eased to a stop (no autonomous drift) */
    const target = (this.top || 0) * sc.px;
    C.dist += (target - C.dist) * (rm ? 1 : Math.min(1, dt * 3));
    let u = (((C.dist + (C.off || 0)) / C.len) % (C.P.once ? 2 : 1) + 2) % (C.P.once ? 2 : 1), breathe = rm ? 0 : Math.sin(t * 1.3) * .003;
    if (C.P.once) u = u > 1 ? 2 - u : u;   /* open path: there and back, gaze always up the path */
    C.curve.getPointAt(u, cam.position); C.curve.getTangentAt(u, C.tmp).multiplyScalar(.6).add(cam.position);
    C.tmp2.set(0, C.tmp.y, 0); C.tmp.lerp(C.tmp2, C.P.in); C.tmp.y += C.P.up;
    cam.position.y += breathe;
    /* keep clear of lamps, poles and signs: probe a few directions around the camera and ease away from anything
       closer than ~0.3 units, so nothing ever fills the screen at point-blank range */
    if (!C.ray) { const T = THREE; C.ray = new T.Raycaster(); C.ray.far = .32; C.push = new T.Vector3(); C.dirs = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new T.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4))).concat([new T.Vector3(0, 1, 0)]); C.nudge = new T.Vector3(); }
    if ((C.probeT = (C.probeT || 0) + 1) % 3 === 0) { C.push.set(0, 0, 0); for (const d of C.dirs) { C.ray.set(cam.position, d); const hit = C.ray.intersectObject(C.model, true)[0]; if (hit) C.push.addScaledVector(d, -(C.ray.far - hit.distance)); } C.nudge.lerp(C.push, .5); }
    cam.position.add(C.nudge);
    C.yaw += ((-(GR.x || 0) * .2) - C.yaw) * Math.min(1, dt * 4); C.pitch += ((-(GR.y || 0) * .1) - C.pitch) * Math.min(1, dt * 4);
    cam.lookAt(C.tmp); cam.rotateY(C.yaw + (rm ? 0 : Math.sin(t * .37) * .005)); cam.rotateX(C.pitch + breathe * .4);
    if (!rm) C.mixer.update(dt);
    if (C.rainStep) C.rainStep(rm ? 0 : dt, cam);
    const t0 = performance.now(); C.ren.render(C.scene, cam); const ms = performance.now() - t0;
    C.ms = C.frames ? C.ms * .95 + ms * .05 : ms; C.frames++; C.dirty = false;
  }
  c.drawImage(this._cityVeil, 0, 0, W, H);
};
