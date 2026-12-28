'use strict';
/* 结局后的路线图：故事那一页贴在最后一站上，镜头升起来看见整座城，宠物从第一站走到最后一站，走到哪亮到哪、立起那一站的邮票，停下来看全程，再收拢给护照。
   照网页站点现在演的 proto/run/src/fin/rmap.js（结尾那条的样子）。不碰 wx；画面只由 t 和 clk 定，同一刻画两次一样。
   open(o) → { ms, frame(t, clk), gone(t, clk), pace(毫秒), level, stay(), off() }
   stay()：走完停住了。往后只画最后那一格：传进显卡的原图、走路的那几张都还掉，护照要在底下备，两样别叠着
   o：gl 已经定好大小、带透明；sw sh；look；stops [{name, lat, lng, dim 没走过：不亮、不立小图}]；pics、sheets [Promise<图|null>]，sheets 是 { 动作: Promise }，cell(动作) 每格多大；
      map 可能没有：{ meta, pics: [没亮, 亮 1, 亮 2, 亮 3, 高低] }；make(w, h) 离屏二维画布；rest() 让一帧；wait(毫秒)；alive()；still 减弱动态；
      far 垫在底下的远景 [Promise 大的, Promise 小的]（星尘、城市，代码画的底才用），dim 压多暗；
      late 图最多等多久，moving() 已经在动了没有；bare 不画底，只铺一层色，马上就好：点得太快、底还没备好时先走它。动起来以后不解图、不传图、不编着色器 */
const { clamp, rng } = require('./land.js');
const { MS, LEAD, UP, E, seg, mix, flat, path, wave } = require('./way.js');
const { mk, seats, RP, RN } = require('./seat.js');
const { boards, labels, shows, hash, CP, CN, CH } = require('./board.js');
const { programs } = require('./gl.js');
const { MAX_SIDE } = require('../../../../utils/canvas-scale.js');
const { shift, has, fold } = require('../../utils/far.js');
const LANDS = { stardust: () => require('./land-stardust.js'), paper: () => require('./land-paper.js'), survival: () => require('./land-survival.js'), cyber: () => require('./land-cyber.js') };

/* 四套是四种材料：line 0 车灯光带 1 细银线 2 铅笔 3 雪地脚印；air 0 没有 1 雨 2 雪；dim 顶上压暗多少；ink 路和站的颜色。tint 只给代码画的底用，颜色照真底图那几张来 */
const CONF = {
  cyber: { mark: [.96, 1, .54], line: 0, air: 1, cars: 1, dim: 1, wet: 1, pet: [1, 1, 1], road: [.96, 1, .54], tint: { bg: [16, 20, 44], ink: [214, 224, 255], acc: [255, 190, 96], acc2: [70, 110, 190] } },
  stardust: { mark: [1, .86, .60], line: 1, air: 0, dim: .8, wet: .45, pet: [.92, .98, 1.12], road: [.82, .87, .94], tint: { bg: [13, 22, 54], ink: [214, 226, 255], acc: [196, 186, 172], acc2: [98, 128, 206] } },
  paper: { mark: [.122, .176, .667], line: 2, air: 0, dim: 0, wet: 0, pet: [1.55, 1.5, 1.3], road: [.75, .17, .13], tint: { bg: [230, 217, 186], ink: [52, 34, 24], acc: [196, 110, 58], acc2: [70, 130, 126], lt: true } },
  survival: { mark: [1, .66, .32], line: 3, air: 2, dim: .7, wet: 0, pet: [1.05, 1.08, 1.12], road: [.13, .17, .25], sky: 'snow', tint: { bg: [198, 209, 222], ink: [226, 234, 246], acc: [255, 168, 82], acc2: [120, 140, 170] } },
};
const CLIP = { idle: [32, 12, 1], cheer: [14, 15], walkf: [16, 20], walkr: [16, 20], walkb: [16, 20] };
const EXIT = 540, SLOW = 28, RUN = 10;   // 收拢多久；连着这么多帧慢就轻一档
const TW = 1024, TILE = 1300;            // 代码画的底多宽；一条最多多高
const STRIP = 512;                       // 二维画布读成像素数组传，一回这么多行，传完让一帧
const SHEETS = { walkr: 5, walkf: 5, walkb: 5, cheer: 5, idle: 7 };   // 宠物每个动作拼成一张，一行几格

async function open(o) {
  const { gl: g, sw: W, sh: H, look, stops, make, still } = o, Q = CONF[look], n = stops.length, sure = () => { if (!o.alive()) throw new Error('run-map: 人已经走了'); };
  const seed = hash(stops.map((s) => s.name).join('|')), real = !o.bare && o.map && o.map.pics.every(Boolean) ? o.map : null, m = real ? real.meta : flat(stops, W, H);
  if (!m) throw new Error('run-map: 没有坐标');
  const P = path(m, n), wet = Q.wet * (real ? 1 : .3), tex = {}, buf = {}, tmp = []; let far = null, two = false, pr = null, dead = false, level = 0, slow = 0;
  const canvas = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); tmp.push(c); return c; };
  const bind = (i, k) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, tex[k]); };
  const take = (k) => { tex[k] = tex[k] || g.createTexture(); bind(0, k); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); };
  const tag = (fn) => { try { fn(); } catch (e) { e.tex = true; throw e; } };
  const up = (k, src, w, h) => tag(() => { take(k); if (w) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, src); else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); });
  /* 二维画布一律读成像素数组再传（照护照 stardust-gl.js 的 texIn）：透明自己先乘好，不靠显卡的开关。一条一让；halt() 回真就停手 */
  const strips = async (k, c, at, halt) => {
    const x = c.getContext('2d'), w = c.width, h = c.height;
    for (let y = 0; y < h; y += STRIP) {
      const n = Math.min(STRIP, h - y), d = x.getImageData(0, y, w, n).data;
      for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a === 255) continue; d[i - 3] = d[i - 3] * a / 255; d[i - 2] = d[i - 2] * a / 255; d[i - 1] = d[i - 1] * a / 255; }
      tag(() => { bind(0, k); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texSubImage2D(g.TEXTURE_2D, 0, 0, at + y, w, n, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); });
      await o.rest(); if (halt()) return false;
    }
    return true;
  };
  const still0 = () => { sure(); return false; };   // 备的时候：人走了就整段停
  const paste = (k, c, halt = still0) => { tag(() => { take(k); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, c.width, c.height, 0, g.RGBA, g.UNSIGNED_BYTE, null); }); return strips(k, c, 0, halt); };
  /* 迟到的站图、宠物：只在没在走的时候补（走和收拢的时候不读画布、不传图） */
  const todo = []; let filling = null;
  const moving = () => !!(o.moving && o.moving()), halt = () => dead || moving();
  const fill = () => filling || (filling = Promise.resolve().then(async () => { let did = false; while (todo.length && !halt()) { const job = todo.shift(); try { if (await job() === false) { todo.unshift(job); break; } did = true; } catch (e) { /* 补不上就当没有 */ } } filling = null; return did; }));
  const later = (job) => { if (!dead) { todo.push(job); fill(); } };
  const step = (s) => { if (o.step) o.step(s); };
  /* 原图：不带底图的那份和带的共用，走着时先记着，停住了（stay）才还；停住以后迟到的，用完就还 */
  const eaten = []; let stayed = false;
  const ate = (im) => { if (stayed) im.src = ''; else eaten.push(im); };
  /* 倒影那张：显卡自己糊（这张图画不进二维画布），只画一次 */
  const wetted = () => { const f = g.createFramebuffer(), p = pr.wet, w = 256, h = 184; take('wet'); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tex.wet, 0); g.viewport(0, 0, w, h); g.disable(g.BLEND); g.useProgram(p.p); bind(0, 'far'); g.uniform1i(p.u.T, 0); const q = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, q); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(p.a.a); g.vertexAttribPointer(p.a.a, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.disableVertexAttribArray(p.a.a); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); g.deleteBuffer(q); };
  const off = () => { if (dead) return; dead = true; Object.values(tex).forEach((t) => g.deleteTexture(t)); Object.values(buf).forEach((b) => g.deleteBuffer(b)); if (pr) Object.values(pr).forEach((q) => g.deleteProgram(q.p)); tmp.forEach((c) => { c.width = 1; c.height = 1; }); };

  /* 代码画的底：没亮、亮了各一整张，切成几条画，一条一条传 */
  async function land() {
    const th = Math.round(TW * m.H / m.W), k = TW / m.W, kept = {}; let i = 0, on = '';
    const v = { W: m.W, H: m.H, dpr: k, seed, pts: m.pts, stops: m.stops, tint: Q.tint, sky: Q.sky, clear: !!far, make: canvas, tile: [0, TILE], at: (x) => { x.setTransform(k, 0, 0, k, 0, -v.tile[0]); }, keep: (fn) => { const key = on + i++; return kept[key] || (kept[key] = fn()); } };
    const paint = LANDS[look]()(v); await o.rest(); sure();
    for (const lit of [false, true]) {
      const key = lit ? 'lit0' : 'dark'; take(key); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, TW, th, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      for (let y = 0; y < th; y += TILE) { v.tile = [y, Math.min(TILE, th - y)]; on = key; i = 0; const c = paint(lit); await strips(key, c, y, still0); c.width = c.height = 1; }
    }
    up('z', new Uint8Array([0, 0, 255, 255]), 1, 1);
  }

  /* 镜头。rise 是刚从故事里升起来：先贴着最后一站，再升到看得见整座城 */
  const F = { z: Math.max(1, H / (m.fit.h * W * P.a)), x: m.fit.x, y: m.fit.y, from: m.from || P.at(P.stops[0]) };
  const cam = (t, rise = 0) => {
    const s = P.s(t), e = P.eye(s), Z = 2.25, a = seg(t, 60, P.A + 260, E.io), b = seg(t, P.B - 60, MS, E.io); let z = mix(1.9, Z, a), x = mix(F.from[0], e[0], a), y = mix(F.from[1], e[1], a);
    const hold = (v, k) => clamp(v, k, 1 - k); x = hold(x, .5 / z); y = hold(y, Math.min(.5, H / (2 * W * z * P.a)));
    if (b > 0) { const l = Math.exp(mix(Math.log(z), Math.log(F.z), b)), f = Math.abs(F.z - z) < 1e-6 ? b : (1 / l - 1 / z) / (1 / F.z - 1 / z); x = mix(x, F.x, f); y = mix(y, F.y, f); z = l; }
    if (rise > 0) { const q = P.at(P.stops[n - 1]), z1 = 6, l = Math.exp(mix(Math.log(z), Math.log(z1), rise)), f = Math.pow((1 / l - 1 / z) / (1 / z1 - 1 / z), 1.6); x = mix(x, hold(q[0], .5 / z1), f); y = mix(y, hold(q[1], H / (2 * W * z1 * P.a)), f); z = l; }
    return { x, y, z, py: H / 2, s };
  };

  /* ---------- 备好 ---------- */
  const sheet = {}; let B = null, K, FP, cars = [], face = null, bv = 0;
  /* 宠物：每个动作的格子缩好拼成一张，换格只换取哪一块。哪个动作出错就当没有那一个 */
  const pet = async (k, im, stop) => {
    if (stayed && k !== 'cheer' && sheet.cheer) { ate(im); return true; }   // 停住了只用高兴那一张
    let q = null;
    try {
      const { w, h } = o.cell(k), wide = w > 360;
      if (!shows(im, canvas, () => console.warn('[run-map] 宠物画出来是空的'), [wide ? 30 : 0, wide ? 19.5 : 0, 360, 381])) { ate(im); return true; }
      const c = SHEETS[k] || 5, n0 = CLIP[k][0], cw = Math.floor(MAX_SIDE / c), ch = Math.round(cw * 381 / 360), rows = Math.ceil(n0 / c); q = canvas(cw * c, ch * rows); const y = q.getContext('2d');
      for (let f = 0; f < n0; f++) y.drawImage(im, f % 8 * w + (wide ? 30 : 0), (f >> 3) * h + (wide ? 19.5 : 0), 360, 381, f % c * cw, (f / c | 0) * ch, cw, ch);
      if (!await paste('pet' + k, q, stop)) return false;
      if (!g.getError()) sheet[k] = { c, rows }; ate(im); if (stayed) alone();
    } catch (e) { if (stop === still0) sure(); } finally { if (q) q.width = q.height = 1; }
    return true;
  };
  /* 停住以后宠物只有高兴这一个动作，别的贴图还掉。它没到就都留着：petAt 拿别的顶 */
  const alone = () => { if (sheet.cheer) for (const k of Object.keys(sheet)) if (k !== 'cheer') { g.deleteTexture(tex['pet' + k]); delete tex['pet' + k]; delete sheet[k]; if (face && face[0] === 'pet' + k) face = null; } };
  const stay = () => { if (dead || stayed) return; stayed = true; eaten.splice(0).forEach(ate); (o.far || []).forEach((p) => p.then((im) => { if (im) ate(im); })); alone(); };
  const pets = async () => {
    for (const k of Object.keys(o.sheets)) {
      const late = () => o.sheets[k].then((im) => { if (im) later(() => pet(k, im, halt)); }, () => {});
      let im = null;
      try { im = await Promise.race([o.sheets[k], o.wait(o.bare ? 0 : Math.max(600, o.late || 900))]); } catch (e) { im = null; }
      sure(); if (!im) continue; if (im === true) { late(); continue; }   // 不带底图那份不等：到了再补
      await pet(k, im, still0);
    }
  };
  /* 宠物的某个动作第 t 毫秒那一格。那个动作还没到，先用到了的 */
  const petAt = (k, t) => { const a = [k, 'idle', 'walkf', 'walkr', 'cheer'].find((q) => sheet[q]); if (!a) return false; const [c, fps, back] = CLIP[a]; let f = Math.floor(t / 1000 * fps); if (back) { const L = 2 * c - 2; f %= L; if (f >= c) f = L - f; } else f %= c; const q = sheet[a]; face = ['pet' + a, f % q.c / q.c, (f / q.c | 0) / q.rows, 1 / q.c, 1 / q.rows]; return true; };
  try {
    step('shader'); pr = await programs(g, async () => { await o.rest(); sure(); }); sure();
    if (!real && o.far && has(look)) { step('pic'); try { const wait = (p, ms) => Promise.race([p, Promise.resolve(o.wait(ms)).then(() => null)]); far = await wait(o.far[0], o.bare ? 0 : 900); sure(); two = !!far && fold(look); far = far || await wait(o.far[1], o.bare ? 0 : 200); sure(); if (far) { up('far', far); far = g.getError() ? null : { width: far.width, height: far.height }; if (far && two) wetted(); } } catch (e) { sure(); far = null; } await o.rest(); sure(); }
    step('land');
    if (real) { ['dark', 'lit0', 'lit1', 'lit2', 'z'].forEach((k, i) => up(k, real.pics[i])); await o.rest(); sure(); } else if (o.bare) { const c = far ? [0, 0, 0] : Q.tint.bg; up('dark', new Uint8Array([...c, 255]), 1, 1); up('lit0', new Uint8Array([...c.map((v, i) => Math.round(v + (Q.tint.ink[i] - v) * .14)), 255]), 1, 1); up('z', new Uint8Array([0, 0, 255, 255]), 1, 1); } else await land();
    const w = wave(P); up('wave', w.d, w.w, w.h); await o.rest(); sure();
    step('board');
    const drawn = () => { if (!B.left && B.v === bv) B.c.width = B.c.height = 1; };   // 每一站的图都到了、都传上去了：站牌的草稿不留
    const reboard = async () => { if (!B || B.v === bv) return true; const v = B.v; if (!await paste('board2', B.c, halt)) return false; g.deleteTexture(tex.board); tex.board = tex.board2; delete tex.board2; bv = v; drawn(); return true; };
    try { const b = await boards({ stops, look, make: canvas, pics: o.pics, wait: o.wait, late: o.late, moving, later, ate, changed: () => later(reboard) }); sure(); bv = b.v; await paste('board', b.c); B = b; drawn(); if (g.getError()) B = null; } catch (e) { sure(); B = null; }
    let md = 9; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const a = P.at(P.stops[i]), b = P.at(P.stops[j]); md = Math.min(md, Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]) * P.a / .95)); }
    K = mk(W, H, F.z, clamp(md * W * .92, 34, 62)); FP = seats(P, cam, W, H, n, K); await o.rest(); sure();
    if (real && ((m.roads || []).length || (m.water || []).length)) { try { await paste('lab', labels(m, P, W, look, FP.map((e) => e.r), canvas)); if (g.getError()) throw new Error('lab'); } catch (e) { sure(); if (tex.lab) g.deleteTexture(tex.lab); delete tex.lab; } }
    up('pet', new Uint8Array(4), 1, 1); step('pet'); await pets(); step('land');
    const put = (k, d) => { buf[k] = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf[k]); if (d) g.bufferData(g.ARRAY_BUFFER, new Float32Array(d), g.STATIC_DRAW); };
    put('q', [0, 0, 1, 0, 0, 1, 1, 1]); const r = []; for (let i = 0; i < P.N; i++) { const a = P.p[Math.max(0, i - 2)], b = P.p[Math.min(P.N - 1, i + 2)], l = Math.hypot(b[0] - a[0], (b[1] - a[1]) * P.a) || 1; for (const e of [-1, 1]) r.push(P.p[i][0], P.p[i][1], e, i / (P.N - 1), (b[0] - a[0]) / l, (b[1] - a[1]) / l); } put('r', r); put('s');
    const R = rng(seed || 7), rs = Q.cars ? (m.roads || []).filter((q) => q[0] < 3 && q[2].length > 10) : [], tot = rs.reduce((a, q) => a + q[2].length, 0); for (const q of rs) { const k = Math.max(1, Math.round(q[2].length / tot * 210 * (q[0] < 2 ? 1.3 : .8))); for (let i = 0; i < k; i++) cars.push({ q: q[2], n: q[2].length / 2, a: R(), v: (.7 + R() * .6) * (q[0] < 2 ? 1 : .6), d: R() < .5 ? 1 : -1, l: (1.6 + (R() * 2 | 0) * 2.8) * (q[0] < 2 ? 1 : .7), b: .6 + R() * .5 }); }
    const e = g.getError(); if (e) throw Object.assign(new Error('run-map: 显卡报错 ' + e), { tex: true });
  } catch (e) { off(); throw e; }

  /* ---------- 画 ---------- */
  const V = {}, SZ = 13; let dv = new Float32Array(400 * 6 * SZ), dn = 0;
  const quad = (x, y, w, h, u0, v0, u1, v1, c, k) => { const p = [[x, y, u0, v0], [x + w, y, u1, v0], [x, y + h, u0, v1], [x + w, y + h, u1, v1]]; for (const i of [0, 1, 2, 2, 1, 3]) { const q = p[i]; dv.set([q[0], q[1], 0, q[2], q[3], ...c, ...k], dn); dn += SZ; } };
  const sx = (u) => W / 2 + (u - V.x) * W * V.z, sy = (v) => V.py + (v - V.y) * W * V.z * P.a;
  const use = (k) => { const p = pr[k], u = p.u; g.useProgram(p.p); if (u.S) g.uniform2f(u.S, W, H); if (u.V) g.uniform4f(u.V, V.x, V.y, V.z, V.py); if (u.A) g.uniform1f(u.A, P.a); return p; };
  const attr = (p, k, size, step, at) => { const a = p.a[k]; if (a == null) return; g.enableVertexAttribArray(a); g.vertexAttribPointer(a, size, g.FLOAT, false, step * 4, at * 4); };
  const full = (p) => { g.bindBuffer(g.ARRAY_BUFFER, buf.q); attr(p, 'a', 2, 2, 0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); };
  const flush = () => {
    if (!dn) return; const p = use('spr'); g.bindBuffer(g.ARRAY_BUFFER, buf.s); g.bufferData(g.ARRAY_BUFFER, dv.subarray(0, dn), g.DYNAMIC_DRAW); [['a', 3, 0], ['u', 2, 3], ['c', 4, 5], ['m', 4, 9]].forEach(([k, s, at]) => attr(p, k, s, SZ, at));
    bind(2, 'z'); bind(1, face ? face[0] : 'pet'); bind(0, 'board'); g.uniform4f(p.u.pr, ...(face ? face.slice(1) : [0, 0, 1, 1])); g.uniform1i(p.u.T, 0); g.uniform1i(p.u.P, 1); g.uniform1i(p.u.Z, 2);
    const [f, r, u, t, z] = real ? [m.fw, m.rt, m.up, m.tv, m.eye[2]] : [[0, 0, -1], [1, 0, 0], [0, 1, 0], 1, 100]; g.uniform3f(p.u.fw, ...f); g.uniform3f(p.u.rt, ...r); g.uniform3f(p.u.up, ...u); g.uniform1f(p.u.tv, t); g.uniform1f(p.u.ez, z); g.drawArrays(g.TRIANGLES, 0, dn / SZ); dn = 0;
  };
  const dep = (u, v) => { if (!real) return 100; const d = [0, 1, 2].map((i) => m.fw[i] + m.rt[i] * (2 * u - 1) * m.tv / P.a + m.up[i] * (1 - 2 * v) * m.tv); return m.eye[2] / -d[2]; };
  const reset = () => { g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight); g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); };

  function draw(t, clk, rise, pet) {
    const c = cam(t, rise), { s } = c, lead = real ? .1 : Q.line === 2 ? -.05 : 0, wt = clk / 1000, walk = t > P.A * .3, dpr = g.drawingBufferWidth / W; Object.assign(V, c); reset(); g.clearColor(.04, .06, .11, 1); g.clear(g.COLOR_BUFFER_BIT);
    { /* 城 */ const p = use('city'), all = seg(t, P.B - 40, MS - 40, E.out2), hh = t < P.A ? mix(-.05, s + lead, seg(t, P.A - 330, P.A)) : s + lead, bands = real ? 3 : 1; bind(3, 'wave'); bind(2, 'z'); bind(1, 'dark'); [['L', 0], ['D', 1], ['Z', 2], ['F', 3]].forEach(([k, i]) => g.uniform1i(p.u[k], i)); g.uniform4f(p.u.H, mix(hh, 2.7, all), mix(.15, look === 'cyber' ? .62 : 2.2, all), wt, 1); g.uniform4f(p.u.K, Q.dim, real ? 0 : 1, Q.line === 2 ? 1 : 0, P.m100); g.uniform1f(p.u.Q, P.a); { /* 远景盖满屏，比屏大一圈，跟着镜头挪 */ bind(4, far ? 'far' : 'z'); g.uniform1i(p.u.X, 4); bind(5, two ? 'wet' : 'z'); g.uniform1i(p.u.Y, 5); let k = [1, 1, 0, 0]; if (far) { const [mx, my] = shift(c, { W: 1, H: 1 }, W, H), bw = W * 1.2, bh = H * 1.22 / (two ? 2 : 1), q = Math.max(bw / far.width, bh / far.height), w = far.width * q, h = far.height * q; k = [W / w, H / h, (w / 2 - W / 2 - mx) / w, (h / 2 - bh / 2 + H * .05 - my) / h]; } g.uniform4f(p.u.R, ...k); g.uniform1f(p.u.N, far ? 1 - (o.dim || 0) : 0); } g.uniform1f(p.u.SS, real && !level && V.z * W * dpr < 1500 ? 1 / (V.z * W * dpr) : 0);
      for (let i = 0; i < bands; i++) { bind(0, 'lit' + i); g.uniform4f(p.u.B, i / bands, (i + 1) / bands, 0, 0); full(p); } }
    if (tex.lab) { const p = use('lab'); bind(0, 'lab'); g.uniform1i(p.u.T, 0); g.uniform4f(p.u.o, 1, clamp((V.z - 1) / 1.2, 0, 1), look === 'paper' ? 1 : 0, 124); full(p); }
    const nr = clamp((V.z - .8) / 1.4, 0, 1);
    if (walk) { /* 路 */ const p = use('road'); g.uniform1f(p.u.w, mix(9, 17, nr)); g.uniform4f(p.u.H, s, 1, wt, still ? 0 : seg(t, MS - 300, MS)); g.uniform3f(p.u.C, ...Q.road); g.uniform1f(p.u.M, !real && Q.line === 3 ? 4 : Q.line); g.uniform2f(p.u.G, m.len, 9); bind(0, 'z'); g.uniform1i(p.u.Z, 0); g.bindBuffer(g.ARRAY_BUFFER, buf.r); attr(p, 'a', 4, 6, 0); attr(p, 'b', 2, 6, 4); g.drawArrays(g.TRIANGLE_STRIP, 0, P.N * 2); }
    /* 车：湿路上每盏灯都拖着一道 */
    const kc = clamp(V.z, .7, 2.3); cars.forEach((q, j) => { if (level && j % 2) return; let a = (q.a + (still ? 0 : wt * q.v * .55 / q.n)) % 1; if (q.d < 0) a = 1 - a; const f = a * (q.n - 1), i = Math.min(q.n - 2, f | 0), v = f - i, u0 = q.q[i * 2], v0 = q.q[i * 2 + 1], u1 = q.q[i * 2 + 2], v1 = q.q[i * 2 + 3]; let dx = (u1 - u0) * q.d, dy = (v1 - v0) * P.a * q.d; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const e = q.l / 620, u = mix(u0, u1, v) - dy * e, w = mix(v0, v1, v) + dx * e / P.a, x = sx(u), y = sy(w); if (x < -40 || x > W + 40 || y < -60 || y > H + 60 || u < .01 || u > .99 || w < .01 || w > .99) return; const to = dy > -.15, ww = 3.1 * kc, hh = (to ? 13 : 10) * kc; quad(x - ww, y - hh * .2, ww * 2, hh, 0, 0, 1, 1, to ? [1, .92, .78, q.b * 1.05] : [1, .10, .06, q.b * .95], [1, 0, u, w]); });
    /* 每站一个圆记，躺在路上：没到是空的，到了填满；脚下那一圈就是「我在这儿」 */
    const rc = Q.mark, rr = mix(6.5, 12, nr), me = P.at(s), ring = (x, y, k, a, f, w) => quad(x - k, y - k * .83, k * 2, k * 1.66, 0, 0, 1, 1, [...rc, a], [6, f, Q.line, w]);
    for (let i = 0; i < n; i++) { const q = P.at(P.stops[i]), f = stops[i].dim ? 0 : still ? 1 : clamp((t - P.T0[i] + (i ? 60 : 140)) / 160, 0, 1); ring(sx(q[0]), sy(q[1]), rr * (1 + .5 * Math.sin(Math.PI * f)), 1, f, i * 1.7); }
    if (walk) { const u = still ? .35 : wt * .55 % 1; for (const b of [0, 1]) ring(sx(me[0]), sy(me[1]), rr * (b ? 1.9 + u * 1.5 : 1.9), b ? (1 - u) * .7 : .95, 2, 0); }
    /* 邮票，远的先画 */
    const hp = K.petH(V.z), pX = K.petX(sx(me[0]), hp, V.z), pY = sy(me[1]), order = P.stops.map((e, i) => ({ i, q: P.at(e) })).sort((a, b) => a.q[1] - b.q[1]), kb = seg(t, P.B - 60, MS, E.io);
    for (const { i, q } of B ? order : []) {
      const a = t - P.T0[i] + (i ? 60 : 140); if (a <= 0 || stops[i].dim) continue; const on = still ? 1 : E.spring(clamp(a / 620, 0, 1), 6.2, 12), fl = Q.wet < .4 ? 1 : a < 90 ? .2 : a < 130 ? 1.2 : a < 175 ? .35 : a < 240 ? 1.15 : 1, w = K.BW * mix(1, 2.15, nr), h0 = w * RP, nh = w * RN, leg = w * (look === 'paper' ? .03 : .16), du = 1 / B.cols, cu = i % B.cols * du, cy = (i / B.cols | 0) / B.rows, dp = CP / CH / B.rows, dw = CN / CH / B.rows, col = B.av[i], fb = FP[i];
      const x = sx(q[0]) + mix(fb.near[0], fb.end[0], kb), y = sy(q[1]) + mix(fb.near[1], fb.end[1], kb) + h0 / 2 + leg, ea = K.seen([x - w / 2, y - leg - h0, x + w / 2, y + nh * nr * 1.05], pX, pY, hp, K.tagA(V.z)); if (ea <= 0) continue; const h = h0 * on, top = y - leg - h;   // 碰到屏幕边、状态栏，或者宠物走过来，就先淡掉，不留半张
      quad(x - w * 1.5, y - w * .55, w * 3, w * 1.5, 0, 0, 1, 1, [col[0] * .9 + .1, col[1] * .9 + .1, col[2] * .9 + .1, (real ? .52 : .2) * fl * (look === 'paper' ? 0 : look === 'survival' ? (real ? .5 : 0) : 1)], [0, 0, 0, 0]);
      quad(x - w / 2, y + leg * .5, w, h0 * 1.15 * on, cu + .012, cy + dp * .97, cu + du - .012, cy + .01, [1, 1, 1, (look === 'cyber' ? .05 : .34) * fl * wet], [3, 0, du * .035, dp * .05]);
      if (look !== 'paper') for (const e of [-.3, .3]) quad(x + e * w - .8, y - leg - 1, 1.6, leg + 1, cu + du * .5, cy + dp * .006, cu + du * .501, cy + dp * .008, [.5, .5, .6, 1], [2, 0, 0, 0]);
      quad(x - w / 2, top, w, h, cu, cy, cu + du, cy + dp, [fl, fl, fl, ea], [2, 0, 0, 0]); if (nh * nr > 2) quad(x - w / 2, y - leg * .2 + h0 * .04, w, nh, cu, cy + dp, cu + du, cy + dp + dw, [1, 1, 1, K.tagA(V.z) * ea * clamp(a / 160, 0, 1)], [2, 0, 0, 0]);
    }
    /* 宠物：走的方向决定用哪一面 */
    if (pet && rise <= 0) { const fin = t >= P.B - 30, q2 = P.at(Math.min(1, s + .012)), dx = q2[0] - me[0], dy = (q2[1] - me[1]) * P.a; let a = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'walkr' : dy > 0 ? 'walkf' : 'walkb'; const flip = a === 'walkr' && dx <= 0; if (fin) a = 'cheer'; else if (!Math.hypot(dx, dy)) a = 'idle';
      if (petAt(a, still ? 0 : fin ? clk : t * 1.35)) { const w = hp * 480 / 508, u0 = flip && !fin ? 1 : 0, u1 = 1 - u0, foot = .955; quad(pX - w / 2, pY - 2, w, hp * .7, u0, foot, u1, .02, [.55, .55, .7, .30 * wet], [5, 0, 0, 0]); quad(pX - w / 2, pY - hp * foot, w, hp, u0, 0, u1, 1, [...Q.pet, 1], [4, dep(...me), fin ? 1 : 0, 0]); } }
    flush();
    /* 雨雪。城市：停下来以前雨先停，交给护照的是干净的一张 */
    if (Q.air && !still) { const p = use('rain'); g.uniform1f(p.u.M, Q.air); g.uniform2f(p.u.o, wt, look === 'cyber' ? 1 - seg(t, MS - 520, MS - 20) : 1); full(p); }
  }

  let shot = false;
  return {
    ms: LEAD + MS, exit: EXIT, UP, bare: !!o.bare, fill, stay,
    frame(t, clk) { if (dead) return; if (still) { draw(MS, MS, 0, true); return; } shot = false; draw(clamp(t - LEAD, 0, MS), clk, 1 - E.io(seg(t, 0, UP)), true); },
    /* 收拢：停下来那一张（不带宠物）只拍一次，退开；宠物蹲一下，跳出画面 */
    gone(t, clk) {
      if (dead) return;
      if (!shot) { shot = true; draw(MS, still ? MS : clk, 0, false); take('shot'); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGB, 0, 0, g.drawingBufferWidth, g.drawingBufferHeight, 0); }
      Object.assign(V, cam(MS)); reset(); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); const p = use('gone'); bind(0, 'shot'); g.uniform1i(p.u.T, 0); g.uniform2f(p.u.o, seg(t, 0, EXIT), look === 'paper' ? 1 : 0); full(p);
      if (t < 520 && !still && petAt('cheer', clk)) { const q = P.at(P.stops[n - 1]), h = K.petH(V.z), x = K.petX(sx(q[0]), h, V.z), a = E.out2(seg(t, 0, 60)), v = seg(t, 60, 520), kx = 1 + .02 * a + v * .5, ky = 1 - .06 * a * (1 - v) + v * .5, y = sy(q[1]) - v * (1.5 - .1 * v) * H * .95 + 5 * a * (1 - v), w = h * 480 / 508; quad(x - w * kx / 2, y - h * .955 * ky, w * kx, h * ky, 0, 0, 1, 1, [...Q.pet, 1], [4, 0, 1, 0]); flush(); }
    },
    /* 故事那一页缩到哪儿：升到一半时最后一站在的地方，留在画面里 */
    end() { Object.assign(V, cam(0, 1 - E.io(.55))); const q = P.at(P.stops[n - 1]); return { x: clamp(sx(q[0]), W * .25, W * .75), y: clamp(sy(q[1]), H * .25, H * .7) }; },
    boxes: () => FP.map((e) => e.box), at: (t) => { Object.assign(V, cam(t)); return P.stops.map((e) => { const q = P.at(e); return [sx(q[0]), sy(q[1])]; }); },
    pace(gap) { slow = gap > SLOW && gap < 200 ? slow + 1 : 0; if (slow >= RUN && !level) level = 1; return level; },
    get level() { return level; }, set level(v) { level = v; },
    off,
  };
}
module.exports = { open, EXIT, CONF };
