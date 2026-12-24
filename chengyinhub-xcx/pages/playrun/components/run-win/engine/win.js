/* 分出高下之后的那一下。较量那边算完点数叫一次，演完再往下走。只演，不判断。
   playWin({scene, die, rival, pet, clock, look, pal, kind:'first'|'mid'|'end', ok, n, total, need, crit, lucky, again,
            luck, landed, reduced, feel, lens, skin}) → {promise, skip(), free(), tap(), leave(ms), marks}
   scene 用到：gl、view、add、remove、reduced、clock。其余照 dice-iface 第 3～6 节。
   另外收的几样都可以不给：
     luck    掷的那一刻有几颗幸运，满 5 颗多一道金
     under   {c: [r, g, b], a}，骰子脚下那摊地被调成的颜色和多实（run-ground 的 glow 的 dc、da）
     at      该开演的那一刻，比现在早不到一格；不给就是现在
     landed  落定那一刻的 clock.now()，用来把落定到能点压在 4000 以内
     feel(name)          要震一下
     lens({z, x, y, up}) 镜头凑近：整块（地面、宠物、骰子两块画布一起）以屏幕上 (x, y) 为中心放大 z 倍，再往上挪 up 像素
     canvas2d(w, h)  一小块离屏的 2D 画布，用来量它这一刻的轮廓；不给就用 mask.js 里缩好的几格
     who     哪个宠物，挑轮廓用；不给就是 peng
     org     [x, z]，地面砖缝的起点离世界原点多远，和 run-ground 对齐用；不给就是 [0, 0]
     next、onHand  后面还有一段要多少毫秒（递线索）；到了该交接的时候叫一次 onHand，之后不再碰宠物；这时叫 leave() 只收灯，不跳到终点
     skin    {k, a, f, g1, …}，不给就按 look、pal 从 skin.js 取
   演完以后画面停着不动，等 leave() 慢慢收灯，或 free() 立刻收掉。 */
const G = require('./gl.js'), S = require('./shaders.js'), T = require('./timeline.js'), { lightOf, groundOf } = require('./skin.js'), MASK = require('./mask.js'), { CLIP, frameAt, boxOf: cellBox } = require('../../run-pet/clips.js'), { aim } = require('../../run-duel/engine/ease.js');
const { clamp, sm } = T, LIVE = new WeakMap(), KIT = new WeakMap();
const p3 = v => !v ? null : Array.isArray(v) || v.length === 3 ? [v[0], v[1], v[2]] : [v.x, v.y, v.z];
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), rng = require('../../../core/rng.js');

/* 轮廓贴图：八格一排，四排，每格 32×32 */
function outline(gl, who) {
  const c = MASK.PETS[who], N = MASK.N; if (!c) return G.gray(gl, 1, 1, new Uint8Array(1)); const S = N * 8, d = new Uint8Array(S * N * 4), of = ch => { const k = ch.charCodeAt(0); return k > 96 ? k - 71 : k > 64 ? k - 65 : k > 47 ? k + 4 : k === 43 ? 62 : 63; };
  c.forEach((s, i) => { let p = 0; for (let j = 0; j < s.length; j++) { const v = of(s[j]); for (let m = v & 15; m >= 0; m--, p++) d[((i >> 3) * N + (p >> 5)) * S + (i & 7) * N + p % N] = (v >> 4) * 85; } }); return G.gray(gl, S, N * 4, d);
}
/* 这个动作的第几帧 → 贴图里最近的那一格 */
function cellOf(name, f) { let best = 0, d = 1e9; MASK.CELLS.forEach((c, i) => { if (c[0] === name && Math.abs(c[1] - f) < d) { d = Math.abs(c[1] - f); best = i; } }); return best; }
/* pet.drawn() 说它这一刻画的是哪张图的哪一格：缩到小画布上，第一个数是轮廓、后三个是毛的颜色，换了格才重做。做不成就回去用缩好的几格 */
const FINE = 160, WIDE = 1.8;   // 多细；横竖各装下几个身高（伸手、甩手那几张宽），和 shaders.js 的 one、dye 同一个数
function live(gl, K, d, make) {
  if (!d || !d.im || !d.im.width || !make || K.blind) return null; const key = d.name + d.frame; let q = K.live; if (q && q.key === key) return q.m.t;
  try {
    if (!q) { const c = make(FINE, FINE), x = c && c.getContext('2d', { willReadFrequently: true }); if (!x || !x.getImageData) throw 0; q = K.live = { c, x, a: new Uint8Array(FINE * FINE * 4), m: G.gray(gl, FINE, FINE, new Uint8Array(FINE * FINE * 4), true), key: '' }; }
    const w = d.im.width / 8, h = d.im.height / Math.round(d.im.height / w), b = cellBox(w, h), z = w / b.w, u = 330 * z, k = FINE / (WIDE * u); q.x.clearRect(0, 0, FINE, FINE); q.x.drawImage(d.im, d.frame % 8 * w, (d.frame >> 3) * h, w, h, (WIDE / 2 * u - w / 2) * k, ((WIDE - .1) * u - b.foot * z) * k, w * k, h * k);
    const p = q.x.getImageData(0, 0, FINE, FINE).data; for (let i = 0; i < q.a.length; i += 4) { q.a[i] = p[i + 3]; q.a[i + 1] = p[i]; q.a[i + 2] = p[i + 1]; q.a[i + 3] = p[i + 2]; } G.regray(gl, q.m, FINE, q.a, true); q.key = key; return q.m.t;
  } catch (e) { K.blind = true; return null; }
}
/* 没有小轮廓的宠物：每个动作里头顶有多高，站着是 1 */
const TALL = { sad: .85, sniff: .91, cheer: 1.3 };
/* 程序和不变的网格。prepareWin 可以提前编好，免得分出高下那一刻卡一下；没有人用了就删掉。
   活拆成一件一件的：先把几份程序都交给驱动去编，再一份一份拿、做网格。step() 做一件；要用的那一刻没做完的当场做完 */
function kit(gl, k, who, slow) {
  let q = KIT.get(gl); if (q && q.k === k && q.who === who) { q.use++; if (!slow) q.all(); return q; } const P = {}, M = {}, fs = s => S.of(s, k), all = [], wait = [], quad = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  const list = [['sky', S.FULL_VS, S.SKY_FS], ['ground', S.GROUND_VS, S.GROUND_FS], ['pet', S.FULL_VS, S.PET_FS], ['step', S.STEP_VS, S.STEP_FS], ['fan', S.FULL_VS, S.FAN_FS], ['air', S.FULL_VS, S.AIR_FS], ['puff', S.PUFF_VS, null, S.PUFF_FS]], dusty = k === 0 || k === 2; if (dusty) list.push(['dust', fs(S.DUST_VS), null, S.DUST_FS]);
  const asks = list.map(([name, vs, f, raw]) => () => { const get = G.ask(gl, vs, raw || fs(f)); wait.push(get); jobs.push(() => { wait.splice(wait.indexOf(get), 1); P[name] = get(); all.push(P[name]); }); }), jobs = asks.concat([
    () => { M.quad = G.mesh(gl, { p: [2, quad] }); all.push(M.quad); }, () => { M.mask = outline(gl, who); all.push(M.mask); }], dusty ? [() => { const n = k ? 620 : 900, r = rng(20 + k), d = [], q4 = []; for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = k ? 0 : r() * 2 - 1, c = Math.sqrt(1 - y * y); d.push(Math.cos(a) * c, y, Math.sin(a) * c); q4.push(k ? Math.pow(r(), 1.5) : .25 + .75 * Math.sqrt(r()), r(), r(), r()); } M.dust = G.mesh(gl, { dir: [3, d], q: [4, q4] }); all.push(M.dust); }] : []);
  const drop = () => { wait.splice(0).forEach(g => g.drop()); all.splice(0).forEach(o => o.free()); if (q.live) { q.live.m.free(); q.live.c.width = q.live.c.height = 1; q.live = null; } if (KIT.get(gl) === q) KIT.delete(gl); };
  q = { k, who, P, M, use: 1, step() { const f = jobs.shift(); if (f) try { f(); } catch (e) { jobs.length = 0; drop(); throw e; } return jobs.length > 0; }, all() { while (q.step()); }, drop() { if (--q.use <= 0) drop(); } }; KIT.set(gl, q); if (!slow) q.all(); return q;
}
function skinOf(o) { return o.skin || lightOf(o.look, o.pal); }
/* slow：先不做，叫一次 step() 做一件，还有就给真 */
function prepareWin(o) { let q = kit(o.scene.gl, skinOf(o).k, o.who || 'peng', o.slow); return { step: () => !!q && q.step(), free() { if (q) q.drop(); q = null; } }; }

/* 那条路：在屏幕上量，从你那颗的边到它那颗的边，一点一格，匀着排。两颗挨得近，路就往外绕一点，格子才数得清 */
function road(view, a, b, pet, need, ra, rb, over, rr) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, PX = need < 13 ? 12.5 : need < 19 ? 10 : 8.4, nx = -dz / L, nz = dx / L, away = nx * (pet[0] - (a[0] + b[0]) / 2) + nz * (pet[2] - (a[2] + b[2]) / 2) > 0 ? -1 : 1; let side = away;   // 往背着宠物的那边绕
  const line = bow => { const q = []; let l = 0, o = null; for (let i = 0; i <= 160; i++) { const u = i / 160, w = Math.sin(u * Math.PI) * bow * side, x = a[0] + dx * u + nx * w, z = a[2] + dz * u + nz * w, y = .09, p = view.proj(x, y, z); if (ra && Math.hypot(p.x - ra.x, p.y - ra.y) < ra.r + 5 || rb && Math.hypot(p.x - rb.x, p.y - rb.y) < rb.r + 5) { if (q.length && u > .5) break; q.length = 0; l = 0; o = null; continue; } if (o) l += Math.hypot(p.x - o.x, p.y - o.y); o = p; q.push([x, y, z, l]); } return q; };
  const fit = d => { side = d; let bow = L * .11, q = line(bow); for (let i = 0; i < 26 && (q.length < 2 || q[q.length - 1][3] < need * PX); i++) q = line(bow += .45); let o = 0; q.forEach(e => { const x = view.proj(e[0], e[1], e[2]).x; o = Math.max(o, view.W * .06 - x, x - view.W * .94); }); return [q, o]; };
  let r = fit(away), q0 = r[0]; if (r[1] > 0) { const t = fit(-away); if (t[1] < r[1]) q0 = t[0]; } if (q0.length < 2) q0 = [[a[0], .09, a[2], 0], [b[0], .09, b[2], need * PX]];   // 绕出画面了就换一边绕
  const all = q0[q0.length - 1][3], cells = []; let h = 0; for (let i = 0; i < need; i++) { const l = (i + .5) / need * all; while (h < q0.length - 2 && q0[h + 1][3] < l) h++; const p = q0[h], q = q0[h + 1], u = (l - p[3]) / Math.max(.001, q[3] - p[3]); cells.push([0, 1, 2].map(j => p[j] + (q[j] - p[j]) * u)); }
  /* 冲过去的那几格：从它那颗头顶上穿出来，接着往上走。多几点就多几格，和前面同一条线 */
  const bx = view.proj(b[0], b[1] + rr * 1.05, b[2]).x, un = Math.max(9.5, all / need) * Math.hypot(b[0] - (view.dx || 0), b[2] + (view.dz || 0)) / view.f * 1.12, lean = bx > view.W * .8 ? -.35 : bx < view.W * .2 ? .35 : pet[0] > b[0] ? -.3 : .3;
  for (let j = 0; j < (over || 0); j++) { const t = (j + .9) * un; cells.push([b[0] + lean * t * (.35 + t * .06), b[1] + rr + t * (1 - .012 * t), b[2]]); }
  return { cells, size: clamp(all / need * .80, 5, 11.5) };
}
function cellsMesh(gl, cells) { const c = [], k = [], id = [], ix = []; cells.forEach((p, i) => { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => { c.push(p[0], p[1], p[2]); k.push(q[0], q[1]); id.push(i); }); const n = i * 4; ix.push(n, n + 1, n + 2, n, n + 2, n + 3); }); return G.mesh(gl, { c: [3, c], k: [2, k], i: [1, id] }, ix); }

function playWin(o) {
  const { scene, die, rival, pet } = o, gl = scene.gl, view = scene.view, clock = o.clock || scene.clock, skin = skinOf(o), quiet = o.reduced != null ? !!o.reduced : !!scene.reduced, who = o.who || 'peng', has = !!MASK.PETS[who];
  const t0 = o.at == null ? clock.now() : Math.min(o.at, clock.now());
  { const was = LIVE.get(scene); if (was) was.free(); }   // 上一把的痕迹还在，先收掉
  const call = (who, what, a) => { if (who && typeof who[what] === 'function') return who[what].apply(who, a || []); }, feel = n => { if (o.feel) o.feel(n); }, C = c => G.rgb(c), onGround = p => { const D = view.dist(p.y); return p3(view.ground(D, (p.x - view.W / 2) * D / view.f)); };

  /* ---------- 谁在哪儿 ---------- */
  const at0 = call(die, 'at') || { x: view.W / 2, y: view.H * .6, r: 60 }, rv0 = call(rival, 'at'), box0 = call(pet, 'box'), A = p3(die && die.pos) || onGround({ x: at0.x, y: at0.y + at0.r * .8 });
  const dep = z => -z - (view.dz || 0), B = [0, 1, 0]; let rr = 1;
  if (rv0) { const D = view.dist(rv0.y + rv0.r * .8), g = onGround({ x: rv0.x, y: rv0.y + rv0.r * .8 }); rr = rv0.r * D / view.f; B[0] = g[0]; B[1] = rr * .8; B[2] = g[2]; } else { B[0] = A[0] + 4; B[2] = A[2] - 8; }
  const B0 = B.slice(), P0 = box0 && box0.h ? onGround({ x: box0.x, y: box0.bottom }) : [A[0] - 4, 0, A[2] - 12], P = P0.slice(), g1 = C(skin.g1), lum = .3 * g1[0] + .59 * g1[1] + .11 * g1[2], pale = sm(.3, .75, lum), gain = .62 - .57 * pale;
  const dPet = Math.hypot(P0[0] - A[0], P0[2] - A[2]), away = [(P0[0] - A[0]) / (dPet || 1), (P0[2] - A[2]) / (dPet || 1)], right = B[0] > P0[0] ? 1 : 0;
  const plan = T.plan({ kind: o.kind, ok: o.ok, n: o.n, total: o.total, need: o.need, crit: o.crit, lucky: o.lucky, luck: o.luck, again: o.again, next: o.next, before: o.landed == null ? null : t0 - o.landed, dPet, right, pale, kind3: skin.k, quiet }), lensAt = T.camera(plan);
  /* 能往你这边推多少：在屏幕上量，两颗不压着。它那颗要能挪（place），挪不了就只有它自己走过来 */
  const nudge = u => { const w = (right ? 1 : -1) * u * 2.4; return [B0[0] + (A[0] - B0[0]) * u + w, B0[2] + (A[2] - B0[2]) * u]; }; let room = 0;
  if (plan.walk && rv0 && rival.place) for (let u = .5; u > .02; u -= .04) { const q = nudge(u), p = view.proj(q[0], rr * .8, q[1]); if (Math.hypot(p.x - at0.x, p.y - at0.y) > at0.r + rv0.r * 1.25) { room = u; break; } }

  /* ---------- 画的东西。编不出程序也照样演完，只是没有光 ---------- */
  let K = null, cells = null, puffs = null; try { K = gl ? kit(gl, skin.k, who) : null; } catch (e) { K = null; if (o.onError) o.onError(e); }
  const way = road(view, A, B, P0, plan.need, at0, rv0, plan.past, rr), puffAt = {}, puffV = [], puffT = [], puffC = []; const rnd = rng(o.n * 131 + o.need);
  { const add = (p, n, t, c, y) => { for (let i = 0; i < n; i++) { puffV.push(p[0] + (rnd() - .5) * 1.5, (y || 0) + .3, p[2] + (rnd() - .5), t / 1000); puffT.push((rnd() - .5) * 5, 1.5 + rnd() * 2.4, (rnd() - .5) * 4, y ? .5 : 1); puffC.push(c[0], c[1], c[2], 1); } }; plan.cues.forEach(c => { if (c.who !== 'puff') return; puffAt[c.i] = 1; if (c.what === 'pet') add(P0, 3, c.t, g1); else add(B, 1, c.t, C(skin.hers), .4); }); }
  if (K) { cells = cellsMesh(gl, way.cells); if (puffV.length) puffs = G.mesh(gl, { at: [4, puffV], v: [4, puffT], tint: [4, puffC] }); }

  const crown = plan.tier === 'crit';   // 掷出 20：光晕画到骰子后面去，尘也不从它前面过，数字谁也盖不住
  /* ---------- 钟和状态 ---------- */
  let base = t0, over = false, dead = false, skipped = false, bye = null, i = 0, sag = 0, shiver = 0, gold = false, lt = t0, tall = 1, tallTo = 1, sq = 0, sqv = 0, ln = 0, lnv = 0, shape = { n: 'idle', f: 10, lit: false, t: t0 }, was = '', lensWas = '', petWas = '', done; const promise = new Promise(r => { done = r; });
  const gnd = groundOf(o.look, o.pal), marks = { tier: plan.tier, before: Math.round(plan.before), free: Math.round(plan.tFree), tail: Math.round(plan.tEnd), end: 0 }, U = { vp: new Float32Array(16), cam: [0, G.EYE, 0], S: [view.W, view.H], res: [1, 1], D: [0, 0], A, B, P, pn: [0, 1], psz: [1, 1], petBox: [0, 0, 1, 0], hL: 3, rb: 1.4, cB: C(skin.hers), cX: C(skin.miss), cU: C(skin.empty[pale > .6 ? 1 : 0]), pale: pale > .6 ? 1 : 0, cnt: plan.need, sz: way.size, pxk: 1 / view.f, ff: view.f, Rm: 34, org: o.org || [0, 0], gain, low: gnd.low.map(v => v / 255), lamp: gnd.lit.map(v => v / 255), pool: gnd.pool, dc: o.under ? o.under.c.map(v => v / 255) : [0, 0, 0], dca: o.under ? o.under.a : 0, dusk: gnd.dusk, own: pet && pet.gain ? 1 : 0, skyc: C(skin.sky || skin.g1), flr: skin.floor || 0, pc: (MASK.TINT[who] || MASK.TINT.peng).map(v => v / 255), pdir: [.7, -.6], vh: view.H };
  const colA = C(skin.a), colF = C(skin.f), goldA = C(skin.gold[0]), goldF = C(skin.gold[1]), snow = C(skin.snow); let u = T.at(plan, 0), fade = 1;
  /* 它在做什么。画出来的是哪一格问 pet.drawn()，问不到就照这份记的自己数；换动作是直接换。lit：这一下光换一边照 */
  const look = (what, a) => { const now = clock.now(), f = what === 'pose' ? a[1] : null, go = f == null && shape.f != null && shape.n === a[0] && CLIP[a[0]]; tallTo = TALL[a[0]] || 1; shape = { n: a[0], f, lit: !!(what === 'pose' && a[2] && a[2].lit), t: go ? now - (shape.f + .01) * 1000 / go.fps : now }; };
  /* 交接：宠物让给后面那一段，只叫一次 */
  let handed = false; const hand = () => { if (handed || plan.tHand == null) return; handed = true; sag = shiver = 0; if (o.onHand) o.onHand(); };
  const run = c => { if (handed && c.who !== 'die' && c.who !== 'feel' && c.who !== 'tone') return; if (c.who === 'feel') feel(c.what); else if (c.who === 'pet') { if (c.what === 'pose' || c.what === 'act') look(c.what, c.a); if (c.what === 'squash' && !quiet) sqv += c.a[0]; if (c.what === 'lean' && !quiet) lnv += c.a[0] * 2.4; call(pet, c.what, c.a); } else if (c.who === 'die') call(die, c.what, c.a); else if (c.who === 'rival') { if (c.what === 'off') call(rival, 'glow', ['off']); else call(rival, c.what, c.a); } else if (c.who === 'ring') { if (pet && pet.toGround) call(pet, 'ripple', [Object.assign({ v: 1 }, pet.toGround(-B[2], B[0]))]); } else if (c.who === 'sag') sag = c.what; else if (c.who === 'shiver') shiver = c.what; else if (c.who === 'tone') gold = true; };
  const finish = () => { if (over) return; over = true; shiver = 0; base = clock.now() - plan.tEnd; marks.end = Math.round(clock.now() - t0); lensAt.end(); hand(); done(marks); };
  /* 直接到终点：没做完的，该亮的灯、该响的那一下补上，宠物直接是最后那个样子 */
  const skip = () => { if (over || dead) return; skipped = true; const L = plan.cues; for (; i < L.length; i++) if (L[i].keep) run(L[i]); shiver = 0; sag = plan.cues.reduce((v, c) => c.who === 'sag' ? c.what : v, 0); call(pet, plan.last[0], plan.last.slice(1)); look(plan.last[0], plan.last.slice(1)); tall = tallTo; finish(); update(0); };

  /* 纸本：天和城在底下那块画布上，城是实的，这一层只能压暗、盖不得。故事页那张纸（红格线就画在上面）由地面自己在城的后面垫一层天色挡住，来去和 U.solid 同一刻 */
  const solidOf = q => q.wane ? clamp(q.dim * 2.4 - .1, 0, 1) : 1; let covered = false;
  const cover = (on, ms) => { if (skin.k !== 1 || !K || covered === on) return; covered = on; call(pet, 'cover', [on ? skin.sky : '', Math.round(ms)]); };
  const melting = t => { let q = t; while (q < plan.tEnd && q < t + 1200 && solidOf(T.at(plan, q)) > 0) q += 16; return q - t; };
  function update(dt) {
    const now = clock.now(), t = now - base; if (!over) { const L = plan.cues; while (i < L.length && L[i].t <= t) run(L[i++]); if (plan.tHand != null && t >= plan.tHand) hand(); if (t >= plan.tEnd) finish(); }
    u = T.at(plan, now - base); if (!bye) { const full = solidOf(u) >= 1; cover(full, full ? (quiet ? 0 : 143) : quiet || over ? 0 : melting(now - base)); } if (bye) fade = 1 - sm(0, bye.ms, now - bye.t);
    if (skin.k === 1 && K) call(pet, 'far', [u.dim * fade]);
    /* 两颗骰子的光 */
    if (!bye) { call(die, 'heat', [clamp(u.heat, 0, 1)]); call(rival, 'heat', [clamp(u.hers, 0, 1) * .5]); }
    call(rival, 'dark', [u.off * (bye && bye.keep ? 1 : fade)]);   // 压灭就是真的灭
    const a = p3(die && die.pos); if (a) { A[0] = a[0]; A[1] = a[1]; A[2] = a[2]; }
    /* 宠物：被光推开一点；结尾输了走过来 */
    if (!bye && !handed && (u.slide || u.walk)) { if (u.walk && room) { const q = nudge(room * u.walk); B[0] = q[0]; B[2] = q[1]; call(rival, 'place', [{ x: q[0], d: -q[1] }]); }
      const k = u.walk ? u.walk * 3.4 * (.25 + 1.5 * room) : 0, s = u.slide - k; P[0] = P0[0] + away[0] * s + (right ? -1 : 1) * k * .3; P[2] = P0[2] + away[1] * s; if (rv0) P[2] = Math.min(P[2], B[2] - .4);   // 它不许站到自己那颗前面
      const key = P[0].toFixed(3) + P[2].toFixed(3); if (key !== petWas) { petWas = key; call(pet, 'place', [{ x: P[0], d: -P[2] }]); } }
    if (dt > 0) { tall += (tallTo - tall) * (1 - Math.exp(-dt * 22)); for (let j = Math.ceil(dt / .016), h = dt / j; j > 0; j--) { sqv += (-sq * 210 - sqv * 11) * h; sq += sqv * h; lnv += (-ln * 150 - lnv * 8) * h; ln += lnv * h; } }
    if (dt > 0 && !bye) { if (sag) { sqv += sag * 210 * dt; call(pet, 'squash', [sag * 210 * dt]); } if (shiver) { lnv += Math.sin(t / 21) * shiver * dt; call(pet, 'lean', [Math.sin(t / 21) * shiver * dt / 2.4]); } }
    /* 镜头 */
    const c = over ? lensAt.st : lensAt.to(t), cz = 1 + (Math.max(1, c.z) - 1) * (bye ? fade : 1), z = Math.round(cz * 1e4) / 1e4, who = c.who === 'die' || !rv0 ? at0 : { x: (at0.x + rv0.x) / 2, y: at0.y * .45 + rv0.y * .55 }, up = clamp(c.k * view.H / 2, -(z - 1) * who.y, (z - 1) * (view.H - who.y)), L = { z, x: who.x, y: who.y, up: Math.round(up * 100) / 100 || 0 };   // 挪到哪都不露出边
    if (z > 1) L.x = Math.round(aim(view.W, who.x, z, die.at()) * 10) / 10;
    const lk = L.z + '/' + L.up + (L.z > 1 ? '/' + L.x : ''); if (o.lens && lk !== lensWas) { lensWas = lk; o.lens(L); }
    /* 宠物身上的光：明暗在 pet 那一层画，这里只要它朝着光的那圈边 */
    const f = clamp(u.on, 0, 1), rim = f * .55 * fade, col = G.hex(mixc(gold ? goldA : colA, gold ? goldF : colF, .4)), gain = pet ? gainOf() : null, sh = rim.toFixed(2) + col + (gain ? gain.key : '');
    if (sh !== was) { was = sh; call(pet, 'shade', [{ dark: 0, rim: +rim.toFixed(2), color: col, gain }]); }
    if (bye && now - bye.t >= bye.ms) free();
  }
  /* 光从哪边照到它身上 */
  function toward(p, b) { const dx = p.x - (b ? b.x : 0), dy = (b ? b.bottom - b.h * .5 : 0) - p.y, l = Math.hypot(dx, dy) || 1; return [dx / l * (shape.lit ? -1 : 1), dy / l]; }
  /* 它身上哪儿比原图还亮、亮几成：这块画布在它上面，只能盖不能乘，所以交给画它的那一层自己叠。式子和 shaders.js 的 petLit 一样，取三个颜色里最小的那份 */
  function gainOf() {
    const on = u.on * fade, hers = u.petHers * fade, b = call(pet, 'box'); if (!pet.gain || !b || !(on > .01 || hers > .01)) return null; const cA = gold ? goldA : colA, cB = U.cB, dim = u.dim * fade, [px, py] = toward(call(die, 'at') || at0, b), ring = on < hers;
    const at = []; for (let j = 0; j <= 8; j++) { const g = ring ? 0 : clamp(.55 + (j / 8 * 1.5 - .75) * .9, 0, 1.25) * on, h = ring ? clamp(1.1 - j / 8 * 1.1, 0, 1) * hers : 0, k = Math.min(...[0, 1, 2].map(i => cA[i] * g + cB[i] * h)); at.push(Math.round(clamp(.5 * k - dim * (1 - clamp(g + h, 0, 1)), 0, 1) * 50) / 50); }
    if (!at.some(a => a > 0)) return null; const R = v => Math.round(v * 50) / 50, X = px * .6875, Y = py * .6496, l = .75 / (X * X + Y * Y), q = ring ? { x: R(px * .611), y: .01, r: 1.1 } : { x: R(-X * l), y: R(.655 - Y * l), x1: R(X * l), y1: R(.655 + Y * l) }; q.at = at; q.key = [q.x, q.y, q.x1, q.y1, at].join(); return q;
  }
  /* 两颗骰子各是一盏灯，照到它毛上：颜色和多亮直接读那颗骰子，灯走到哪亮就跟到哪。照网页 die.js 的 dye() */
  function lampOf(who, at, g) {
    const b = who && who.body, q = b && b.U; if (!q || !b.visible) return [0, [1, 1, 1]]; const m = clamp(q.front - .5, 0, 1), w = q.au * q.gild * (1 - q.burn) * .8, c = mixc(mixc(q.glow, q.gm, w), q.res, m), top = Math.max(c[0], c[1], c[2], .01), n = c.map(v => v / top), k = clamp(q.heat * .35 + q.lit * .32 + q.sm * .2 + q.fill * .25, 0, 1.3), near = Math.min(1, Math.hypot(at[0] - P[0], at[2] - P[2]) / 13);
    return [k * g * (n[0] > .9 && n[1] < .4 ? 1.7 : 1) * (.35 + .65 * near) / (.5 + .7 * (.3 * n[0] + .59 * n[1] + .11 * n[2])), n];
  }
  /* 浅毛的那几只吃色多，减一点，不然整只变绿 */
  const soak = 1 - .45 * sm(.5, .75, U.pc[0] * .3 + U.pc[1] * .59 + U.pc[2] * .11);
  /* 每画一帧以前摆一次 */
  function uniforms() {
    const v = view, w = gl.drawingBufferWidth || v.W, hh = gl.drawingBufferHeight || v.H, p = call(die, 'at') || at0, q = call(rival, 'at'), b = call(pet, 'box'); G.matrix(v, U.vp); U.cam[0] = v.dx || 0; U.cam[2] = -(v.dz || 0); U.S[0] = v.W; U.S[1] = v.H; U.vh = v.H; U.res[0] = v.W / w; U.res[1] = v.H / hh; U.hzn = 1 - 2 * v.hz / v.H; U.dpr = w / v.W; U.f = v.f; U.px = v.f * U.dpr;
    U.D[0] = p.x / v.W * 2 - 1; U.D[1] = 1 - p.y / v.H * 2; U.r = p.r * .795; U.cr = crown ? 1 : 0; U.da = [p.x, p.y, p.r, crown ? 0 : dep(A[2])]; U.db = q ? [q.x, q.y, q.r, dep(B[2])] : [0, 0, 0, 1e6];
    if (b && b.h) { const D = Math.max(1, dep(P[2])); U.petBox = [b.x, b.bottom, Math.max(b.w, b.h * 1.02), has ? b.h : b.h * tall * clamp(1 + sq, .6, 1.4)]; { const s = call(pet, 'drawn'), q = s || { name: shape.n, frame: shape.f == null ? frameAt(shape.n, clock.now() - shape.t, quiet) : shape.f, squash: sq, lean: ln }, k = Array.isArray(q.squash) ? q.squash : [1 - clamp(q.squash || 0, -.4, .35) * .7, 1 + clamp(q.squash || 0, -.4, .35)], t = s && !s.prev && K && live(gl, K, s, o.canvas2d), at = c => { const i = cellOf(c.name, c.frame); return [(i & 7) / 8, (i >> 3) / 4, has ? .5 : 0, c.flip ? -1 : 1]; }, m = q.prev ? clamp(q.mix, 0, 1) : 1;   // 正在叠化的时候一张画不下两个动作，用缩好的那几格
      U.mask = t || K && K.M.mask.t; U.cell = t ? [0, 0, 1, q.flip ? -1 : 1] : at(q); U.cel2 = q.prev ? at(q.prev) : U.cell; U.fade = [Math.min(1, m * 1.4), q.prev ? 1 - m * m : 0]; if (t) U.petBox[3] = b.h; U.bend = [k[0], k[1], q.lean || 0, q.tall ? b.h / q.tall : .98]; } U.wpp = D / v.f; { const a = lampOf(die, A, 4.5 * soak), e = lampOf(rival, B, 2.4 * soak); U.k1 = a[0] * fade; U.k2 = e[0] * fade; U.c1 = a[1]; U.c2 = e[1]; U.p1 = [A[0] - P[0], A[1], A[2] - P[2]]; U.p2 = [B[0] - P[0], B[1], B[2] - P[2]]; U.amb = (pale > .5 ? .06 : .26) * Math.min(1, u.dim * 1.5) * fade; } U.psz = [U.petBox[2] * D / v.f, U.petBox[3] * D / v.f]; const nx = U.cam[0] - P[0], nz = U.cam[2] - P[2], l = Math.hypot(nx, nz) || 1; U.pn = [nx / l, nz / l]; }
    U.cA = gold ? goldA : colA; U.cF = gold ? goldF : colF; U.onp = u.on * fade; U.petHers = u.petHers * fade; U.solid = Math.min(solidOf(u), quiet ? 1 : clamp((clock.now() - base) / 143, 0, 1)) * fade;   /* 放开以后跟着暗场一起退，后面的雨夜、星空、纸才回得来 */ U.pdir = toward(p, b); U.sec = (clock.now() - base) / 1000; ['dim', 'ka', 'kb', 'lit', 'glo', 'au', 'core', 'veil', 'op', 'amp'].forEach(k => { U[k] = u[k] * fade; }); ['t', 'R', 'aR', 'aP', 'full', 'rim', 'beams', 'spin', 'head', 'tot', 'ember', 'bright', 'bk'].forEach(k => { U[k] = u[k]; });
  }
  const show = (name, m, opt, extra) => { const q = extra ? Object.assign({}, U, extra) : U; G.draw(gl, K.P[name], m, q, opt); };
  const layers = []; const layer = (z, draw, step) => { const l = { z, step: step || (() => {}), draw: () => { if (K && !dead) draw(); }, free() {} }; layers.push(l); scene.add(l); };
  /* 先后和原型一样。骰子那一层的 z 是 0 左右：光、格子在它下面，尘和光晕在它上面 */
  layer(-11, () => { uniforms(); if (U.solid > .004) show('sky', K.M.quad); }, () => { const now = clock.now(), dt = clamp((now - lt) / 1000, 0, .05); lt = now; if (!dead) update(dt); });
  layer(-3, () => { if (U.dim > .004 || U.ka > .004 || U.kb > .004 || U.lit > .004) show('ground', K.M.quad); });
  layer(-1, () => { if (U.op > .004) show('step', cells); });
  layer(-.5, () => { if (!(U.glo > .01)) return; if (skin.k === 1) show('fan', K.M.quad, null, { edge: 1 }); show('fan', K.M.quad, { add: true }, { edge: 0 }); });   // 纸片先压一圈影子，再把亮的加上去
  layer(-.4, () => {   // 只画它那一块，别的地方不费劲
    if (!(U.petBox[3] > 1 && (U.dim > .004 || U.onp > .004 || U.k1 > .01 || U.k2 > .01))) return; const b = U.petBox, r = b[3] * 1.1, kx = 1 / U.res[0], ky = 1 / U.res[1];
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor((b[0] - r) * kx), Math.floor((view.H - b[1] - b[3] * .45) * ky), Math.ceil(r * 2 * kx), Math.ceil(b[3] * 2.2 * ky)); show('pet', K.M.quad); gl.disable(gl.SCISSOR_TEST);
  });
  if (puffs) layer(11, () => { if (!skipped) show('puff', puffs, { points: true }); });
  if (K && K.M.dust && !quiet) layer(21, () => { if (u.dust >= 0 && U.amp > .004) show('dust', K.M.dust, { add: true, points: true }, { t: u.dust, cF: skin.k === 2 && !gold ? snow : U.cF }); });
  layer(crown ? -.35 : 41, () => { if (U.core > .004 || U.veil > .004) show('air', K.M.quad, { add: true }); });

  function free() {
    if (dead) return; cover(false, 0); if (skin.k === 1) call(pet, 'far', [0]); if (!over) { over = true; marks.end = Math.round(clock.now() - t0); done(marks); } dead = true; layers.forEach(l => scene.remove(l)); layers.length = 0; if (cells) cells.free(); if (puffs) puffs.free(); if (K) K.drop(); K = cells = puffs = null;
    call(pet, 'shade', [{ dark: 0, rim: 0, color: skin.hers }]); if (!bye || !bye.keep) call(rival, 'dark', [0]); if (o.lens && lensWas !== '1/0') o.lens({ z: 1, x: view.W / 2, y: view.H / 2, up: 0 }); if (LIVE.get(scene) === me) LIVE.delete(scene); if (bye) bye.done();
  }
  /* 收场：300 毫秒里把暗的、亮的都收掉，然后撒手。宠物、骰子、镜头都还给叫它的人。再掷一次之前叫它 */
  /* keep：它那颗别再亮回来（整屏正在淡掉，不会再掷了） */
  function leave(ms, keep) { if (dead) return Promise.resolve(); if (bye) return bye.promise; if (!over && !handed) skip(); sag = shiver = 0; if (!over) call(die, 'heat', [clamp(T.at(plan, plan.tEnd).heat, 0, 1)]); const b = { t: clock.now(), ms: quiet ? 1 : ms || 300, keep: !!keep }; b.promise = new Promise(r => { b.done = r; }); bye = b; cover(false, b.ms); return b.promise; }
  /* 玩家点了一下：压灭、放开那一口气之前不理，之后点了就往下走 */
  const tap = () => { if (over || dead || clock.now() - t0 < (quiet ? 0 : plan.tFree + 320)) return false; skip(); return true; };
  const me = { promise, skip, free, tap, leave, marks, get over() { return over; }, get state() { return u; } }; LIVE.set(scene, me); update(0); return me;
}
module.exports = { playWin, prepareWin, road, plan: T.plan };
