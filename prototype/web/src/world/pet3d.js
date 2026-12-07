/* ===== 3D companion (three.js r128): one plush body with a costume per theme.
   Procedural fur (colour + normal map + alpha-tested shells, fuzzy rim), spring-driven motion (hop with squash & stretch,
   wander, turn to the finger, eyes follow the pointer), instant tap feedback that changes with repeated taps. No sound. ===== */
const PET_LOOK = { /* muted plush palette; costume colours stay as accents */
  cat: {body: 0xE2B48C, pad: 0xF5E6D3, inner: 0xEDB9AE, ears: 'cat', tail: true, sock: 0xF7F1E8, fur: .04, shells: 5},
  postman: {body: 0xE4D7C1, pad: 0xF4ECDD, inner: 0xD9C3A6, ears: 'round', hat: 0x4A5872, extra: 'letter', fur: .034, shells: 4},
  clock: {body: 0xDCD5C5, pad: 0xF2EEE4, inner: 0xC9BFA8, ears: 'none', extra: 'clock', fur: .032, shells: 4},
  grandpa: {body: 0xAEBFAD, pad: 0xE9EBDF, inner: 0x93A792, ears: 'round', extra: 'grandpa', fur: .036, shells: 4},
  meter: {body: 0x8A96AE, pad: 0xC9D0DE, inner: 0x6F7B95, ears: 'none', extra: 'meter', fur: .03, shells: 4},
};
const PET_RM = () => { try { return typeof RM !== 'undefined' ? RM.matches : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const _charStage2D = charStage;
charStage = function (kind) { return window.THREE ? pet3D(kind) : _charStage2D(kind); };

/* fur canvases: generated once per page (seeded), wrapped in fresh textures per renderer */
let PET_TEX = null;
function petTex() {
  if (PET_TEX) return PET_TEX;
  let sd = 20241205; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const N = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const col = mk(), hgt = mk(), msk = mk(), nrm = mk(), blob = document.createElement('canvas'); blob.width = blob.height = 64;
  const cc = col.getContext('2d'), hc = hgt.getContext('2d'), mc = msk.getContext('2d');
  cc.fillStyle = '#dadada'; cc.fillRect(0, 0, N, N); hc.fillStyle = '#505050'; hc.fillRect(0, 0, N, N); mc.fillStyle = '#000'; mc.fillRect(0, 0, N, N);
  const wrap = (x, y, m, f) => { for (let dx = -N; dx <= N; dx += N) for (let dy = -N; dy <= N; dy += N) if (x + dx > -m && x + dx < N + m && y + dy > -m && y + dy < N + m) f(x + dx, y + dy); };
  for (let i = 0; i < 46; i++) { const x = rnd() * N, y = rnd() * N, r = 18 + rnd() * 44, v = rnd() < .5 ? 0 : 255;
    wrap(x, y, r, (X, Y) => { const g = cc.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(${v},${v},${v},.09)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); cc.fillStyle = g; cc.fillRect(X - r, Y - r, 2 * r, 2 * r); }); }
  cc.lineCap = hc.lineCap = 'round';
  for (let i = 0; i < 5200; i++) { const x = rnd() * N, y = rnd() * N, l = 3 + rnd() * 8, a = Math.PI / 2 + (rnd() - .5) * 1.1, v = 194 + rnd() * 34 | 0, w = .6 + rnd() * .9, hv = .2 + rnd() * .4, ex = Math.cos(a) * l, ey = Math.sin(a) * l;
    wrap(x, y, 14, (X, Y) => { cc.strokeStyle = `rgba(${v},${v},${v},.35)`; cc.lineWidth = w; cc.beginPath(); cc.moveTo(X, Y); cc.lineTo(X + ex, Y + ey); cc.stroke();
      hc.strokeStyle = `rgba(255,255,255,${hv})`; hc.lineWidth = w + .4; hc.beginPath(); hc.moveTo(X, Y); hc.lineTo(X + ex, Y + ey); hc.stroke(); }); }
  /* strand mask for the shells: brighter = longer strand; a bright core so strands taper */
  for (let i = 0; i < 5200; i++) { const x = rnd() * N, y = rnd() * N, r = 1.1 + rnd() * .8, v = 70 + rnd() * 185 | 0;
    wrap(x, y, 4, (X, Y) => { mc.fillStyle = `rgb(${v * .55 | 0},${v * .55 | 0},${v * .55 | 0})`; mc.beginPath(); mc.arc(X, Y, r, 0, 6.283); mc.fill(); mc.fillStyle = `rgb(${v},${v},${v})`; mc.beginPath(); mc.arc(X, Y, r * .5, 0, 6.283); mc.fill(); }); }
  /* normal map from the strand height field (wrapping Sobel) */
  const hd = hc.getImageData(0, 0, N, N).data, nd = cc.createImageData(N, N), Hh = (x, y) => hd[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (Hh(x + 1, y) - Hh(x - 1, y)) * 2.4, dy = (Hh(x, y + 1) - Hh(x, y - 1)) * 2.4, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    nd.data[o] = (-dx / l * .5 + .5) * 255; nd.data[o + 1] = (dy / l * .5 + .5) * 255; nd.data[o + 2] = (1 / l * .5 + .5) * 255; nd.data[o + 3] = 255; }
  nrm.getContext('2d').putImageData(nd, 0, 0);
  const bc = blob.getContext('2d'), bg = bc.createRadialGradient(32, 32, 0, 32, 32, 32); bg.addColorStop(0, 'rgba(0,0,0,.55)'); bg.addColorStop(.55, 'rgba(0,0,0,.22)'); bg.addColorStop(1, 'rgba(0,0,0,0)'); bc.fillStyle = bg; bc.fillRect(0, 0, 64, 64);
  return (PET_TEX = {col, nrm, msk, blob});
}

function pet3D(kind) {
  const T = THREE, L = PET_LOOK[kind] || PET_LOOK.cat, FUR = L.fur, Y0 = -.32, G = 24;
  const stage = h('div', {class: 'cstage pet'}); const bub = h('div', {class: 'cbub'});
  const box = h('div', {class: 'pet3d', role: 'button', tabindex: '0', 'aria-label': '戳一戳角色'}); stage.append(bub, box);
  const ren = new T.WebGLRenderer({antialias: true, alpha: true}); ren.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.domElement.className = 'pet3d__cv'; box.append(ren.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 60);
  scene.add(new T.HemisphereLight(0xfffaf4, 0x6a6058, .78));
  const key = new T.DirectionalLight(0xfff3e6, .6); key.position.set(2.6, 5, 3.4); key.castShadow = true; key.shadow.mapSize.set(512, 512); key.shadow.radius = 5;
  Object.assign(key.shadow.camera, {left: -3.2, right: 3.2, top: 4.5, bottom: -1.5, near: .5, far: 14}); scene.add(key);
  const back = new T.DirectionalLight(0xfff0e0, .45); back.position.set(-3, 3, -3.5); scene.add(back);
  const fill = new T.DirectionalLight(0xffe6d0, .18); fill.position.set(-2, 1, 4); scene.add(fill);
  /* textures + materials */
  const PT = petTex(), tex = c => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 2); t.anisotropy = 4; return t; };
  const colT = tex(PT.col), nrmT = tex(PT.nrm), mskT = tex(PT.msk), blobT = new T.CanvasTexture(PT.blob);
  const lighten = (c, k) => new T.Color(c).lerp(new T.Color(0xffffff), k);
  /* fuzzy rim ("sheen"): add a soft fresnel term after lighting */
  const rimify = (m, rc, k, opaque) => { m.onBeforeCompile = sh => { sh.uniforms.uRim = {value: new T.Color(rc)}; sh.uniforms.uRimK = {value: k};
    sh.fragmentShader = 'uniform vec3 uRim;\nuniform float uRimK;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', 'float pRim = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\ngl_FragColor.rgb += uRim * uRimK * pRim * pRim;\n' + (opaque ? 'gl_FragColor.a = 1.0;\n' : '') + '#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => opaque ? 'petRimS' : 'petRim'; return m; };
  const fur = (c, o) => rimify(new T.MeshStandardMaterial(Object.assign({color: new T.Color(c).multiplyScalar(1.08), map: colT, normalMap: nrmT, normalScale: new T.Vector2(.45, .45), roughness: .9, metalness: 0}, o)), lighten(c, .6), .34);
  const felt = (c, r) => new T.MeshStandardMaterial({color: c, roughness: r == null ? .82 : r, metalness: 0, normalMap: nrmT, normalScale: new T.Vector2(.3, .3)});
  const gloss = (c, r) => new T.MeshPhysicalMaterial({color: c, roughness: r == null ? .22 : r, metalness: 0, clearcoat: 1, clearcoatRoughness: .06});
  const flat = (c, o) => new T.MeshStandardMaterial(Object.assign({color: c, roughness: .5, metalness: 0}, o));
  const GEO = new T.SphereGeometry(1, 44, 32), GEOS = new T.SphereGeometry(1, 30, 22);
  const sph = (r, m, x, y, z, sx, sy, sz) => { const o = new T.Mesh(GEO, m); o.position.set(x || 0, y || 0, z || 0); o.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1)); return o; };
  /* shell fur: inflated copies, strand mask alpha-tested at a rising threshold (opacity scales so one shader serves every shell) */
  const shells = [], shellMat = {};
  const addFur = (o, c, r, len, n, geo) => { for (let i = 1; i <= n; i++) { const f = i / n, k = c + ':' + i;
    const m = shellMat[k] || (shellMat[k] = rimify(new T.MeshStandardMaterial({color: new T.Color(c).multiplyScalar(.9 + .22 * f), map: colT, alphaMap: mskT, alphaTest: .5, opacity: .5 / (.06 + .8 * f), roughness: .92, metalness: 0}), lighten(c, .6), .36, true));
    const s = new T.Mesh(geo || GEOS, m); s.scale.setScalar(1 + len / r * f); s.userData.f = f; s.userData.r = r; o.add(s); shells.push(s); } };
  const ground = new T.Mesh(new T.PlaneGeometry(8, 5), new T.ShadowMaterial({opacity: .12})); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const blobM = new T.MeshBasicMaterial({map: blobT, transparent: true, depthWrite: false}), blobS = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), blobM); blobS.rotation.x = -Math.PI / 2; blobS.position.y = .004; scene.add(blobS);
  /* the doll: a Jellycat-style sitter — pear body, big soft head, bead eyes, stitched nose + mouth, floppy arms, legs out front */
  const root = new T.Group(); scene.add(root);
  const body = new T.Group(); root.add(body);
  const bodyM = fur(L.body), padM = fur(L.pad, {normalScale: new T.Vector2(.25, .25)}), innerM = fur(L.inner, {normalScale: new T.Vector2(.2, .2)});
  const threadM = new T.MeshStandardMaterial({color: 0x3b2a22, roughness: 1, metalness: 0, normalMap: nrmT, normalScale: new T.Vector2(.6, .6)});
  const seat = sph(.78, bodyM, 0, .58, 0, 1.1, .78, 1.0); seat.castShadow = true; body.add(seat); addFur(seat, L.body, .78, FUR, L.shells);
  const torso = sph(.7, bodyM, 0, 1.0, 0, 1.04, 1.08, .94); torso.castShadow = true; body.add(torso); addFur(torso, L.body, .68, FUR, L.shells);
  const HR = .78, HX = 1.1, HY = .98, HZ = 1, hz = (x, y) => HR * HZ * Math.sqrt(Math.max(0, 1 - (x / (HR * HX)) ** 2 - (y / (HR * HY)) ** 2));
  const head = new T.Group(); head.position.set(0, 1.98, .04); body.add(head);
  const skull = sph(HR, bodyM, 0, 0, 0, HX, HY, HZ); skull.castShadow = true; head.add(skull); addFur(skull, L.body, HR, FUR, L.shells);
  const face = new T.Group(); face.position.z = FUR * .7; head.add(face);
  const mz = hz(0, -.2) - .1; face.add(sph(.22, padM, 0, -.2, mz, 1.35, .92, .72));
  const mf = mz + .22 * .72; /* front of the muzzle */
  face.add(sph(.05, threadM, 0, -.12, mf - .01, 1.35, .8, .5)); /* stitched nose */
  const arcG = new T.TorusGeometry(.045, .009, 6, 18, Math.PI);
  const mouth = new T.Mesh(arcG, threadM); mouth.rotation.z = Math.PI; mouth.position.set(0, -.2, mf - .03); face.add(mouth);
  const mouthO = sph(.05, flat(0x4a2620, {roughness: .8}), 0, -.27, mf - .04, 1, 1, .4); face.add(mouthO);
  const beadM = gloss(0x141010, .1), hlM = new T.MeshBasicMaterial({color: 0xffffff}), eyes = [], lids = [], shut = [];
  const blushM = new T.MeshBasicMaterial({color: 0xf2a3a0, transparent: true, opacity: .2, depthWrite: false});
  [-1, 1].forEach(s => { const x = s * .28, y = .02, g = new T.Group(); g.position.set(x, y, hz(x, y) + .01); g.userData.x = x; g.userData.y = y; face.add(g);
    const e = sph(.058, beadM, 0, 0, 0, 1, 1.1, .8); g.add(e); eyes.push(e); g.add(sph(.016, hlM, .02, .025, .04));
    const c = new T.Mesh(arcG, threadM); c.scale.setScalar(1.15); c.position.y = -.02; c.visible = false; g.add(c); shut.push(c); lids.push(g);
    const bl = sph(.1, blushM, s * .46, -.2, hz(s * .46, -.2) + .02, 1.3, .75, .3); face.add(bl); });
  const ears = [];
  if (L.ears === 'cat') { const eg = new T.ConeGeometry(.27, .46, 24, 1); eg.translate(0, .23, 0); const ig = new T.ConeGeometry(.15, .26, 18, 1); ig.translate(0, .13, 0);
    [-1, 1].forEach(s => { const ear = new T.Mesh(eg, bodyM); ear.position.set(s * .44, .5, -.04); ear.scale.z = .55; ear.rotation.z = -s * .38; const inn = new T.Mesh(ig, innerM); inn.position.set(0, .03, .1); inn.scale.z = .5; ear.add(inn); addFur(ear, L.body, .24, FUR * .6, 2, eg); ear.userData.s = s; ear.userData.r = -s * .38; head.add(ear); ears.push(ear); }); }
  if (L.ears === 'round') [-1, 1].forEach(s => { const ear = sph(.22, bodyM, s * .62, .56, -.08, 1, 1, .5); ear.add(sph(.65, innerM, 0, -.04, .7, 1, 1, .4)); ear.userData.s = s; ear.userData.r = 0; head.add(ear); ears.push(ear); });
  /* floppy arms hang from the shoulders */
  const arms = [-1, 1].map(s => { const piv = new T.Group(); piv.position.set(s * .62, 1.36, .26); body.add(piv); const am = sph(.17, bodyM, 0, -.4, 0, .95, 2.5, .95); piv.add(am); addFur(am, L.body, .17, FUR * .8, 2); piv.userData.s = s; return piv; });
  /* legs stretched out in front, soft pads on the soles */
  const legs = [-1, 1].map(s => { const piv = new T.Group(); piv.position.set(s * .38, .3, .32); piv.rotation.y = s * .24; body.add(piv);
    const lm = kind === 'cat' && s > 0 ? fur(L.sock) : bodyM, lg = sph(.21, lm, 0, 0, .3, 1, .92, 2); lg.castShadow = true; piv.add(lg); addFur(lg, kind === 'cat' && s > 0 ? L.sock : L.body, .21, FUR * .8, 2);
    piv.add(sph(.15, padM, 0, .01, .3 + .21 * 2 - .03, 1, 1.05, .26)); return piv; });
  let tail = null; if (L.tail) { tail = new T.Group(); tail.position.set(.35, .2, -.7); body.add(tail);
    const cv = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(.4, -.1, -.08), new T.Vector3(.68, -.12, .25), new T.Vector3(.62, -.1, .62)]);
    const tm = new T.Mesh(new T.TubeGeometry(cv, 24, .09, 10), bodyM); tm.castShadow = true; tail.add(tm); }
  /* costume accents (theme colours) */
  let spin = null, needle = null, glow = null; const top = HR * HY + FUR;
  if (L.hat) { const hm = felt(L.hat, .85); const c = new T.Mesh(new T.CylinderGeometry(.4, .46, .22, 36), hm); c.position.set(0, top + .04, -.02); c.rotation.x = -.12; c.castShadow = true; head.add(c);
    const brim = new T.Mesh(new T.CylinderGeometry(.36, .36, .04, 36, 1, false, -Math.PI / 2, Math.PI), hm); brim.position.set(0, top - .06, .3); brim.rotation.x = -.12; head.add(brim); head.add(sph(.05, felt(0xC9A14A, .6), 0, top + .06, .42)); }
  if (L.extra === 'letter') { const lt = new T.Mesh(new T.BoxGeometry(.46, .32, .03), felt(0xF8F1E1, .95)); lt.position.set(.05, -.82, .16); lt.rotation.set(-.2, -.3, .3); lt.castShadow = true; arms[1].add(lt); lt.add(sph(.045, felt(0xB0301F, .6), .12, 0, .025)); }
  const tz = .68 * .92 + FUR * .6;
  if (L.extra === 'clock') { const fc = new T.Mesh(new T.CylinderGeometry(.27, .27, .04, 40), felt(0xFFFBF2, .7)); fc.rotation.x = Math.PI / 2; fc.position.set(0, 1, tz); body.add(fc);
    const rim = new T.Mesh(new T.TorusGeometry(.27, .025, 8, 40), threadM); rim.position.set(0, 1, tz + .01); body.add(rim);
    const hand = (l, w) => { const g = new T.Group(); const m = new T.Mesh(new T.BoxGeometry(w, l, .015), threadM); m.position.y = l / 2; g.add(m); g.position.set(0, 1, tz + .03); body.add(g); return g; }; spin = [hand(.2, .03), hand(.14, .04)];
    head.add(sph(.11, felt(0xC9A14A, .5), 0, top + .06, 0)); }
  if (L.extra === 'grandpa') { [-1, 1].forEach(s => { const g = new T.Mesh(new T.TorusGeometry(.1, .014, 8, 28), threadM); g.position.set(s * .28, .02, hz(s * .28, .02) + .03); face.add(g); });
    const bridge = new T.Mesh(new T.CylinderGeometry(.01, .01, .16, 6), threadM); bridge.rotation.z = Math.PI / 2; bridge.position.set(0, .04, hz(0, .04) + .03); face.add(bridge);
    face.add(sph(.2, padM, 0, -.4, hz(0, -.4) - .06, 1.3, .8, .6)); [-1, 1].forEach(s => face.add(sph(.07, padM, s * .28, .17, hz(s * .28, .17) + .01, 1.6, .5, .5)));
    const br = new T.Mesh(new T.CylinderGeometry(.022, .022, .6, 8), felt(0x7B5A3A, .7)); br.position.set(.04, -.8, .14); br.rotation.set(.9, 0, -.2); arms[1].add(br); }
  if (L.extra === 'meter') { const ant = new T.Mesh(new T.CylinderGeometry(.02, .02, .34, 8), felt(0x6B7590, .6)); ant.position.set(0, top + .14, 0); head.add(ant);
    glow = sph(.07, new T.MeshStandardMaterial({color: 0x9FEFF2, emissive: 0x7FE6EE, emissiveIntensity: .8, roughness: .6}), 0, top + .33, 0); head.add(glow);
    const dial = new T.Mesh(new T.CylinderGeometry(.27, .27, .04, 40, 1, false, 0, Math.PI), felt(0x2C3346, .7)); dial.rotation.set(Math.PI / 2, 0, Math.PI); dial.position.set(0, .92, tz); body.add(dial);
    needle = new T.Group(); const nm = new T.Mesh(new T.BoxGeometry(.025, .22, .015), new T.MeshStandardMaterial({color: 0xF29BD9, emissive: 0xE070C0, emissiveIntensity: .5})); nm.position.y = .11; needle.add(nm); needle.position.set(0, .92, tz + .03); body.add(needle); }
  /* head-top height (rest pose) — used to keep the bubble off the head */
  scene.updateMatrixWorld(true); const HEAD_TOP = new T.Box3().setFromObject(head).max.y, TOP = new T.Box3().setFromObject(root).max.y;
  const V = Math.max(4.3, TOP + 1.15 + .65); /* visible height: doll + a full hop + margin */
  /* springs */
  const spr = (k, d, x) => ({k, d, x: x || 0, v: 0, t: x || 0});
  const P = {walk: spr(12, 6), yaw: spr(36, 9), hy: spr(60, 10), hp: spr(60, 10), sq: spr(300, 12), lean: spr(45, 8), wave: spr(40, 7), ear: spr(170, 6), spin: spr(24, 7.5),
    ex: spr(240, 26), ey: spr(240, 26), happy: spr(55, 12), surp: spr(90, 13), grump: spr(50, 12), shake: spr(150, 4.5), tail: spr(28, 3), flop: spr(26, 3.2)};
  const springs = Object.values(P);
  const st = {talk: 0, poke: 0, sayId: 0, look: {x: 0, y: .1}, lookAt: -9, blinkAt: 2, y: 0, vy: 0, air: false, press: 0, pressT: 0, taps: 0, tapT: -9, phase: 0, bubB: -1e4, walkTo: 0, away: 0, until: {}, wavingTo: 0, t: 0};
  let W = 0, H = 0, on = true, vis = true, t0 = performance.now(), last = t0, timers = [];
  const later = (f, ms) => { const id = setTimeout(() => { timers = timers.filter(x => x !== id); if (on) f(); }, ms); timers.push(id); };
  const fit = () => { const inAI = !!stage.closest('.aipg'), w = clamp(Math.round(stage.clientWidth || 300), 240, 440), hh = inAI ? 380 : 320;
    if (w === W && hh === H) return; W = w; H = hh; ren.setSize(W, H, false); box.style.setProperty('--pw', W + 'px'); box.style.setProperty('--ph', H + 'px'); stage.style.setProperty('--pbz', (inAI ? 86 : 70) + 'px');
    cam.aspect = W / H; const d = (V / 2) / Math.tan(T.MathUtils.degToRad(13)); cam.position.set(0, Y0 + V / 2 + 1.4, d); cam.lookAt(0, Y0 + V / 2, 0); cam.updateProjectionMatrix(); measureBub(); };
  const measureBub = () => { st.bubB = bub.classList.contains('on') && bub.offsetHeight ? bub.offsetTop + bub.offsetHeight - box.offsetTop : -1e4; };
  const halfW = () => V * cam.aspect / 2, maxWalk = () => Math.max(0, halfW() - 1.6);
  const pv = new T.Vector3();
  const headPx = () => { pv.set(root.position.x, HEAD_TOP, 0).project(cam); return {x: (pv.x + 1) / 2 * W, y: (1 - pv.y) / 2 * H}; };
  /* highest the doll may rise (world units) before its head would touch the speech bubble */
  const liftCap = () => { pv.set(root.position.x, TOP, .8).project(cam); const roof = ((1 - pv.y) / 2 * H - 10) * V / H * .9; if (st.bubB < -1e3 || !H) return Math.max(0, roof); return Math.max(0, Math.min(roof, (headPx().y - (st.bubB + 8)) * V / H)); };
  const expr = (k, s) => { ['happy', 'surp', 'grump'].forEach(n => { if (n !== k) P[n].t = 0; }); P[k].t = 1; st.until[k] = st.t + s; };
  const hop = v => { if (PET_RM()) { P.sq.v -= 1.2; return; } const vmax = Math.sqrt(2 * G * Math.max(0, liftCap() - .04)), v0 = Math.min(v, vmax);
    if (v0 < 1.2) { P.sq.v += 2.5; return; } st.vy = st.air ? Math.max(st.vy, v0) : v0; st.air = true; P.sq.v += 3.2; P.ear.v += 5; };
  const wave = ms => { P.wave.t = 1; st.wavingTo = st.t + (ms || 900) / 1000; };
  /* motion: integrate springs + ballistic hop, then pose the rig */
  const frame = (t, dt) => {
    const rm = PET_RM(); st.t = t;
    for (const k in st.until) if (t > st.until[k]) { P[k].t = 0; delete st.until[k]; }
    if (st.wavingTo && t > st.wavingTo) { P.wave.t = 0; st.wavingTo = 0; }
    if (t - st.lookAt > 3) { st.look.x = Math.sin(t * .37) * .3; st.look.y = .08 + Math.sin(t * .23) * .08; }
    P.ex.t = st.look.x; P.ey.t = st.look.y; P.walk.t = rm ? 0 : clamp(st.walkTo, -maxWalk(), maxWalk());
    P.hy.t = st.look.x * .5; P.hp.t = st.look.y * .32 - P.surp.x * .08;
    const wv = P.walk.v, sp = Math.abs(wv);
    P.yaw.t = st.away ? Math.PI * .8 * Math.sign(st.look.x || 1) : clamp(st.look.x * .55 + clamp(wv * .7, -.9, .9), -1.15, 1.15);
    P.tail.t = clamp(-wv * .6, -.6, .6);
    for (const s of springs) { s.v += (s.k * (s.t - s.x) - s.d * s.v) * dt; s.x += s.v * dt; }
    if (Math.abs(P.spin.t) > 6 && Math.abs(P.spin.x - P.spin.t) < .01) { const k = Math.round(P.spin.t / 6.2832) * 6.2832; P.spin.t -= k; P.spin.x -= k; }
    if (st.air) { st.vy -= G * dt; st.y += st.vy * dt; const cap = liftCap(); if (st.y > cap) { st.y = cap; if (st.vy > 0) st.vy = 0; }
      if (st.y <= 0) { const imp = -st.vy; st.y = 0; st.vy = 0; st.air = false; P.sq.v -= Math.min(4.5, imp * .5); P.ear.v -= imp * .6; P.flop.v -= imp * .5; } }
    st.phase += dt * (3 + sp * 10);
    const bob = !st.air && sp > .04 && !rm ? Math.abs(Math.sin(st.phase)) * Math.min(.1, sp * .14) : 0;
    root.position.set(P.walk.x, st.y + bob, 0); root.rotation.y = P.yaw.x + P.spin.x;
    const stretch = st.air ? clamp(st.vy * .022, -.1, .17) : 0, br = rm ? 0 : Math.sin(t * 1.6) * .016 + (st.talk ? Math.sin(t * 7) * .012 : 0);
    const sy = clamp(1 + P.sq.x + stretch + br, .6, 1.35), sxz = 1 / Math.sqrt(sy); body.scale.set(sxz, sy, sxz);
    body.rotation.z = rm ? 0 : Math.sin(st.phase) * Math.min(.07, sp * .09) - wv * .03; body.rotation.x = P.lean.x;
    head.rotation.y = P.hy.x + P.shake.x; head.rotation.x = P.hp.x + (st.talk && !rm ? Math.sin(t * 9) * .05 : 0); head.rotation.z = (rm ? 0 : Math.sin(t * .8) * .05) - P.hy.x * .12 + P.grump.x * .1;
    /* face */
    let blink = 1; if (t > st.blinkAt) { if (t - st.blinkAt < .13) blink = .1; else st.blinkAt = t + 1.8 + Math.random() * 3.4; }
    const hp = P.happy.x, su = P.surp.x, gr = P.grump.x;
    lids.forEach(g => { g.position.x = g.userData.x + P.ex.x * .025; g.position.y = g.userData.y - P.ey.x * .02; });
    const closed = hp > .5; shut.forEach(c => { c.visible = closed; }); /* happy: stitched ∩ eyes */
    const eyS = Math.max(.08, blink * (1 + .3 * su) * (1 - .45 * clamp(gr, 0, 1)));
    eyes.forEach(e => { e.visible = !closed; e.scale.set(.058 * (1 + .15 * su), .058 * 1.1 * eyS, .046); });
    const flap = st.talk ? Math.abs(Math.sin(t * 13)) : 0, mo = clamp(flap * .8 + su * 1 + (hp > .2 ? .25 : 0), 0, 1.2);
    mouthO.visible = mo > .05; mouthO.scale.set(.05 * (.8 + .2 * mo), .05 * mo, .02); mouth.visible = mo < .5;
    blushM.opacity = .18 + .3 * clamp(hp, 0, 1);
    /* limbs: floppy springs */
    P.flop.t = st.air ? clamp(-st.vy * .06, -.45, .45) : 0;
    arms.forEach((a, i) => { const s = a.userData.s; a.rotation.z = s * (.3 + P.flop.x * 1.1 + (rm ? 0 : Math.sin(t * 2.2 + i) * .04) + su * .45) + (s > 0 ? P.wave.x * (2.1 + (rm ? 0 : Math.sin(t * 10) * .3)) : 0); a.rotation.x = -.5 - gr * .35 + P.flop.x * .3; });
    legs.forEach((l, i) => { l.rotation.x = -P.flop.x * .7 - (!st.air && sp > .04 && !rm ? Math.max(0, Math.sin(st.phase + i * Math.PI)) * Math.min(.35, sp * .45) : 0); });
    ears.forEach(e => { e.rotation.z = e.userData.r - e.userData.s * (P.ear.x * .4 + (rm ? 0 : (Math.sin(t * .7) > .97 ? .2 : 0))) + e.userData.s * gr * .3; });
    if (tail) { tail.rotation.y = (rm ? 0 : Math.sin(t * (1.4 + hp * 4)) * (.2 + hp * .25)) + P.tail.x; }
    /* fur lags behind the motion and droops a little */
    const fvx = -clamp(wv * .012, -.03, .03), fvy = -.006 - clamp((st.air ? st.vy : P.sq.v * 2) * .004, -.025, .025);
    for (const s of shells) { const f = s.userData.f / s.userData.r; s.position.set(fvx * f, fvy * f, 0); }
    if (spin) { spin[0].rotation.z = -t * (st.talk ? 4 : .6); spin[1].rotation.z = -t * .05; }
    if (needle) needle.rotation.z = Math.sin(t * (st.talk ? 12 : 1.2)) * .9 + su * .6;
    if (glow) glow.material.emissiveIntensity = .8 + Math.sin(t * 4) * .5 + hp;
    const lift = clamp(st.y / 1.2, 0, 1); blobS.position.x = root.position.x; blobS.scale.setScalar(1 - lift * .35); blobM.opacity = 1 - lift * .55;
  };
  /* render loop: only while connected + on screen; dispose on removal */
  let io = null, ro = null;
  try { io = new IntersectionObserver(es => { const e = es[es.length - 1]; if (e.boundingClientRect.width) vis = e.isIntersecting; }); io.observe(stage); } catch (e) {}
  try { ro = new ResizeObserver(() => fit()); ro.observe(stage); } catch (e) {}
  const kill = () => { if (!on) return; on = false; timers.forEach(clearTimeout); io && io.disconnect(); ro && ro.disconnect(); window.removeEventListener('pointermove', onMove);
    const gs = new Set(), ms = new Set(); scene.traverse(o => { if (o.geometry) gs.add(o.geometry); if (o.material) ms.add(o.material); });
    gs.forEach(g => g.dispose()); ms.forEach(m => m.dispose()); [colT, nrmT, mskT, blobT].forEach(x => x.dispose()); ren.dispose(); try { ren.forceContextLoss(); } catch (e) {} };
  const loop = now => { if (!on) return;
    if (!stage.isConnected) { if (stage._seen || now - t0 > 15000) { kill(); return; } } else if (!stage._seen) { stage._seen = true; fit(); }
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (vis && !document.hidden && stage.isConnected) { const a = performance.now(); frame((now - t0) / 1000, dt); ren.render(scene, cam);
      const ms = performance.now() - a; api.ms = api.ms ? api.ms * .95 + ms * .05 : ms; api.msMax = Math.max(api.msMax || 0, ms); }
    requestAnimationFrame(loop); };
  fit(); frame(0, 0); requestAnimationFrame(loop);
  const wander = () => { if (!PET_RM() && !st.talk && !st.press) { const m = maxWalk(); st.walkTo = (Math.random() * 2 - 1) * m; if (Math.random() < .3) later(() => { hop(4.2); wave(700); }, 900); } later(wander, 4500 + Math.random() * 4500); };
  later(wander, 3500);
  /* pointer: eyes + head follow the finger anywhere on the page; the body turns toward it */
  function onMove(e) { if (!stage.isConnected || !W) return; const r = box.getBoundingClientRect(); if (!r.width) return; const k = r.width / W, hp = headPx();
    st.look.x = clamp((e.clientX - (r.left + hp.x * k)) / (160 * k), -1, 1); st.look.y = clamp((e.clientY - (r.top + (hp.y + 60) * k)) / (200 * k), -1, 1); st.lookAt = st.t; }
  window.addEventListener('pointermove', onMove, {passive: true});
  const lines = (tbl, i) => { const p = (tbl && tbl[kind]) || POKES[kind] || POKES.cat; return p[i % p.length]; };
  let pokeN = 0;
  const tap = held => { const now = st.t, rm = PET_RM(); st.taps = now - st.tapT < 1.8 ? st.taps + 1 : 1; st.tapT = now; const n = st.taps;
    P.ear.v += 9; P.sq.t = 0; P.lean.t = 0; st.walkTo = clamp(P.walk.x + (Math.random() - .5) * .6, -maxWalk(), maxWalk());
    let say = null;
    if (n === 1) { hop(5.8 + held * 1.6); expr('happy', 1.3); wave(900); vibrate(12); say = lines(POKES, pokeN++); }
    else if (n === 2) { hop(7.2); if (!rm) P.spin.t += Math.PI * 2 * (Math.random() < .5 ? -1 : 1); expr('surp', 1.1); vibrate(14); say = lines(typeof POKES_AGAIN !== 'undefined' && POKES_AGAIN, pokeN++); }
    else if (n === 3) { hop(4.6); if (!rm) P.shake.v += 10; expr('grump', 1.5); vibrate([8, 40, 8]); say = lines(typeof POKES_LOTS !== 'undefined' && POKES_LOTS, 0); }
    else { hop(3.2); if (!rm) st.away = 1; later(() => { st.away = 0; expr('happy', 1); wave(800); }, 1500); expr('grump', 1.6); vibrate([6, 30, 6, 30, 6]); if (n === 4) say = lines(typeof POKES_LOTS !== 'undefined' && POKES_LOTS, 1); }
    if (say && (!st.talk || st.poke)) api.say(say, {poke: true}); };
  box.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button > 0) return; try { box.setPointerCapture(e.pointerId); } catch (_) {}
    st.press = 1; st.pressT = performance.now(); P.sq.t = -.17; P.sq.x = Math.min(P.sq.x, -.07); P.lean.t = .14; expr('surp', .25); onMove(e); vibrate(6); });
  box.addEventListener('pointerup', e => { if (!st.press) return; st.press = 0; tap(Math.min(1, (performance.now() - st.pressT) / 600)); });
  box.addEventListener('pointercancel', () => { st.press = 0; P.sq.t = 0; P.lean.t = 0; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(0); } });
  const api = {el: stage, voice: false, ms: 0, get alive() { return on; },
    async say(text, o) { const id = ++st.sayId; st.talk = 1; st.poke = !!(o && o.poke); bub.classList.add('on'); bub.textContent = ''; measureBub();
      const speak = api.voice && !st.poke ? ttsFn().then(tt => tt && tt.speak(text, {voice: CHAR_VOICE[kind], language: 'zh-CN'}).catch(() => {})) : null;
      for (let i = 0; i < text.length; i++) { if (!stage.isConnected || id !== st.sayId) break; bub.textContent = text.slice(0, i + 1); measureBub(); await sleep(/[，。！？、,.!?]/.test(text[i]) ? 150 : 45); }
      if (id === st.sayId) { st.talk = 0; st.poke = 0; }
      if (speak) await speak; if (o && o.react && id === st.sayId) api.react(o.react); },
    react(k) { if (k === 'shake') { P.shake.v += 9; expr('surp', .8); return; } hop(6.2); expr('happy', 1.2); wave(900); },
  };
  return api;
}

/* the companion button in the reading HUD shows the 3D doll itself (owner, round 3), not a letter: the doll is
   rendered once per kind off screen, kept as a picture, and cropped to its face in the round button */
const PET_THUMB = {};
function petThumb(kind) {
  if (PET_THUMB[kind]) return PET_THUMB[kind];
  return PET_THUMB[kind] = new Promise(res => { if (!window.THREE) return res(null);
    const R0 = THREE.WebGLRenderer; let stg;
    THREE.WebGLRenderer = function (o) { return new R0(Object.assign({}, o, {preserveDrawingBuffer: true})); };
    try { stg = pet3D(kind); } catch (e) { THREE.WebGLRenderer = R0; return res(null); } THREE.WebGLRenderer = R0;
    const hold = h('div', {style: 'position:absolute;left:0;top:0;width:300px;height:330px;pointer-events:none;opacity:.001;z-index:-1', 'aria-hidden': 'true'}); hold.append(stg.el); (ph() || document.body).append(hold);
    setTimeout(() => { let url = null; try { const cv = hold.querySelector('canvas'); url = cv && cv.toDataURL('image/png'); } catch (e) {} hold.remove(); res(url); }, 1600); });
}
function petAvatar() {
  if (typeof S === 'undefined' || !S || !S.g) return; const av = document.querySelector('.cb--chr .cb__av:not([data-pet])'); if (!av) return;
  av.dataset.pet = '1'; petThumb(charKind(S.g)).then(url => { if (!url || !av.isConnected) return; av.style.backgroundImage = `url(${url})`; av.classList.add('cb__av--pet'); av.textContent = ''; });
}
new MutationObserver(() => { if (!petAvatar._q) { petAvatar._q = true; requestAnimationFrame(() => { petAvatar._q = false; petAvatar(); }); } }).observe(document.body, {childList: true, subtree: true});
