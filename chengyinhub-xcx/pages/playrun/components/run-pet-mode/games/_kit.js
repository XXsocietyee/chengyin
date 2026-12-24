/* 小游戏的公用底子：时钟、随机数、定时、宠物动作、示范、结束。全是纯函数，状态是能存成 JSON 的普通对象。
   写法见 README.md。 */
const C = require('../cam.js'), T = require('../things.js');
const TICK = 16, IDLE = 5000;
/* 往 to 靠一截，差不到 tol 就对齐停死 */
const near = (v, to, e, tol) => { const n = v + (to - v) * e; return Math.abs(to - n) < (tol || .02) ? to : n; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function copy(o) { if (o === null || typeof o !== 'object') return o; if (Array.isArray(o)) { const a = new Array(o.length); for (let i = 0; i < a.length; i++) a[i] = copy(o[i]); return a; } const r = {}; for (const k in o) r[k] = copy(o[k]); return r; }
function rnd(s) { s.seed = (s.seed + 0x6D2B79F5) | 0; let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
/* 过 ms 毫秒做 def.on[name](s, arg) */
const later = (s, ms, name, arg) => { s.tm.push({ at: s.t + ms, name, arg: arg === undefined ? null : arg }); };
/* 一下子的事：震动、说话、跳。组件按 i 的先后各演一次 */
const fx = (s, k, o) => { s.fx.push(Object.assign({ i: ++s.fxi, k }, o)); if (s.fx.length > 40) s.fx.shift(); };
/* 原型的提示音照抄在各个玩法里；声音这一版不做（业主定的），以后要做只改这一行 */
const tone = () => {};
/* 震动只用 core/haptic.js 的 TABLE 里有的名字，轻重照网页的毫秒，整张表在 tests/playrun/pet/notes/m4-h-map.md */
const buzz = (s, name) => fx(s, 'feel', { name });
const say = (s, key) => fx(s, 'say', { say: key });
const hop = (s, n) => fx(s, 'hop', { n });
const squash = (s, v) => fx(s, 'squash', { v });
const puff = (s, d, x, n, more) => { const p = C.at(s.cam, d, x); fx(s, 'puff', { v: Object.assign({ x: p.x, near: p.near, n }, more) }); };
/* 东西一震，脚下扩开一圈：敲中、对上、骰子停下 */
const shock = s => { const q = s.prop, p = C.at(s.cam, q.d, q.x); q.hop = 1; fx(s, 'halo', { v: { x: p.x, near: p.near, big: 4 } }); };
const lean = (s, v) => fx(s, 'lean', { v });
const act = (s, name, ms) => { const p = s.pet; if (p.act === name && p.frame == null && !ms) return; p.act = name; p.frame = null; p.n++; p.end = ms ? s.t + ms : 0; };
const pose = (s, name, frame) => { const p = s.pet; p.act = name; p.frame = frame; p.end = 0; };
const busy = s => s.pet.end > s.t;
/* 输了那一下也在这里震（网页 40 毫秒）；赢了的由组件收场时震 */
const end = (s, win, more) => { if (!s.over) { if (!win) buzz(s, 'stomp'); s.over = Object.assign({ win: !!win }, more); s.tm = []; } };
/* 照原型 go()：先提速，快到了自己慢下来。返回到了没有 */
function go(s, x, d, dt, max) {
  const p = s.pet, dx = x - p.x, dd = d - p.d, L = Math.hypot(dx, dd); p.v += (Math.min(max, L * 3.4 + 1) - p.v) * (1 - Math.exp(-dt * 7));
  if (L < .25) { p.v = 0; return true; }
  const st = Math.min(L, p.v * dt); p.x += dx / L * st; p.d += dd / L * st;
  const a = Math.abs(Math.atan2(dx, dd)) * 57.3, r = dx > 0, w = a < 24 ? 'walkb' : a < 66 ? 'walkq' : a < 112 ? 'walks' : a < 154 ? (r ? 'walkr' : 'walk') : 'walkf';
  act(s, w); p.flip = r && (w === 'walks' || w === 'walkq'); return L < .7;
}
const stand = s => { s.pet.v = 0; if (/^walk/.test(s.pet.act)) act(s, 'idle'); };
/* 这一站立着的东西，放到 d、x，k 是再缩放多少 */
function prop(s, k) { const o = T.of(s.leg), z = o.k * (k || 1), q = s.prop; q.z = z; q.top = o.top * z; q.w = o.w * z; q.mouth = (o.mouth || o.top * .7) * z; }
function place(s, d, x, k) { s.prop.to = [d, x]; s.prop.on = 1; s.prop.r = 16; prop(s, k); return d; }
<<<<<<< refs/keep/m11d
/* mv：对它做了什么，见 ../move.js；up 离地多高 */
function propView(s, more, up) { const q = s.prop, z = q.z * q.g, c = s.cam, g = T.fit(T.of(s.leg), s.leg.thing); return Object.assign({ id: 'prop', img: s.leg.thing ? 'o:' + s.leg.thing : '', text: s.leg.thing ? '' : s.leg.word || '', shadow: 1, bump: +q.hop.toFixed(3) }, C.put(c, q.d, q.x + g.dx * z, (g.y + (up || 0)) * z, g.w * z, g.h * z), more); }
=======
/* mv：对它做了什么，见 ../move.js */
function propView(s, more) { const q = s.prop, z = q.z * q.g, c = s.cam, g = T.fit(T.of(s.leg), s.leg.thing); return Object.assign({ id: 'prop', img: s.leg.thing ? 'o:' + s.leg.thing : '', text: s.leg.thing ? '' : s.leg.word || '', shadow: 1, bump: +q.hop.toFixed(3) }, C.put(c, q.d, q.x + g.dx * z, g.y * z, g.w * z, g.h * z), more); }
/* 站在 d 那一排，最多往边上走多远：身子最宽的那只（半边 .53 个身高）离屏边也有 12px */
const rim = (s, d) => s.cam.wide(d) / 2 - s.cam.pu * .53 - 12 * d / s.cam.f;
>>>>>>> refs/keep/pet-games-112
/* 宠物让到左边，东西不动，同网页 X.side */
const side = (s, d) => { s.pet.d = d; s.pet.x = -rim(s, d); };
const petView = s => { const p = s.pet, pos = C.at(s.cam, p.d, p.x), v = { pos: { x: pos.x, near: Math.min(1.15, pos.near) }, flip: !!p.flip, n: p.n }; if (p.frame == null) v.act = p.act; else v.pose = [p.act, p.frame]; return v; };
/* 「现在该做什么」：一进来示范一次，五秒没动再示范一次，最多两次；之后留一个不动的样子。碰过就再也不出。
   s.asked：这一步已经重来过几遍（敲、跳会自己重来），也算在两次里 */
/* 四种手势走一遍多少毫秒，照网页 cue() 里的 3.4、1.3、.9、2.6 */
const CUE = { turn: 2000 * Math.PI / 3.4, tap: 1000 / 1.3, pull: 1400, up: 1000 / .9, side: 2000 * Math.PI / 2.6 }, cueMs = kind => CUE[kind] || 1200;
/* 正在示范：走到哪 0～1；没在示范是 -1 */
function cue(s, kind) { const late = s.idle >= IDLE ? 1 : 0, u = (s.idle - late * IDLE) / cueMs(kind); return s.reduced || s.touched || (s.asked || 0) + late > 1 || u >= 1 ? -1 : u; }
/* at 是在哪示范（可以几处），u 是这一遍走到哪 */
function hint(s, kind, at) { if (s.touched) return null; const u = cue(s, kind); return { kind, at: Array.isArray(at) ? at : [at], still: u < 0, u: u < 0 ? 1 : +u.toFixed(3), ms: Math.round(cueMs(kind)) }; }
/* 这一步头一回轮到玩家：先前乱碰的不算；再来就记一遍 */
const ask = s => { s.idle = 0; if (s.asked == null) s.asked = s.touched = 0; else s.asked++; };
/* 画好的骰子：那颗真的起不来时才用。k 0 是还没掷过，drop 是开场从上面落下来；抛起来的高低和快慢照原型 roll() */
const FLY = 1700;
function dieView(s, d, D, x, r, drop) {
  const t = (s.t - d.t0) / 1000, fall = drop && t < 1.7, move = (d.on || fall) && t < 1.7 && !s.reduced, a = fall ? .874 : 1, k = t - a, u = fall ? 12.5 : 7.14, up = !move ? 0 : t < a ? fall ? 13 - 17 * t * t : 17 * t - 17 * t * t : Math.max(0, u * k - 17 * k * k);
  return Object.assign({ id: 'die', img: 'x:die', shadow: 1, face: d.on && move ? 1 + Math.floor(t * 11 + d.n * 3) % 20 : d.n, rot: move ? +(9 * Math.pow(1 - t / 1.7, 2)).toFixed(3) : 0 }, C.put(s.cam, D, x, up, r * 1.9, r * 1.9));
}
/* far：到镜头的直线距离是往前深度的几倍，网页的示范牌按它放大；sway：左右箭头往一边走多少像素，网页是 .7 格 */
const spotAt = (s, d, x, y) => Object.assign(C.put(s.cam, d, x, y, 0, 0), { far: Math.hypot(1, x / d, (C.EYE - y) / d), sway: +(.7 * s.cam.f / d).toFixed(1) });
const TUNE = [0, 4, 7, 9, 7, 4, 2, 4, 0, -3, 0, 2, 4, 2, 0, -3], note = (i, k) => 392 * Math.pow(2, TUNE[i % 16] / 12) * (k || 1);

/* pu：这个玩法里宠物多高（原型每个玩法的 g.pu），可以是 (镜头, leg) → 数。
   把 {pu, init, on, input, step, view} 包成 {id, start, input, step, view}：先抄一份再改，外面那份不动 */
function define(id, def) {
  return {
    id,
    start(o) {
      o = o || {}; const w = o.w || 390, h = o.h || 844, leg = Object.assign({}, o.leg), pu = typeof def.pu === 'function' ? def.pu(C.make(w, h), leg) : def.pu, cam = C.make(w, h, C.playOf(pu)); delete cam.wide;
      const s = { id, seed: (o.seed == null ? 1 : o.seed) | 0, lv: o.lv || 0, reduced: !!o.reduced, leg, cam, t: 0, idle: 0, touched: 0, tm: [], fx: [], fxi: 0, over: null, pet: { act: 'idle', frame: null, end: 0, n: 0, d: 15, x: 0, v: 0, flip: false }, prop: { on: 0, d: 22, x: 0, to: null, hop: 0, z: 1, g: 1 } };
      wide(s); def.init(s, s.leg); s.prop.r = 7; /* 东西从到站那一处（from）滑过来 */ const q = s.prop, f = !s.reduced && o.from; if (q.to) [q.d, q.x] = q.to; if (f && q.to) { q.d = f.d; q.x = f.x; q.g = f.k * T.of(leg).k / q.z; } return strip(s);
    },
    input(s, ev) { if (!ev || s.over) return s; const n = wide(copy(s)); if (ev.type !== 'up' && ev.type !== 'cancel') { n.touched = 1; } n.idle = 0; def.input(n, ev); return strip(n); },
    step(s, ms) {
      if (s.over || !(ms > 0)) return s; const n = wide(copy(s)); let left = ms;
      while (left > 0 && !n.over) {
        const k = Math.min(TICK, left), dt = k / 1000; left -= k; n.t += k; n.idle += k;
        for (;;) { let j = -1; n.tm.forEach((q, i) => { if (q.at <= n.t && (j < 0 || q.at < n.tm[j].at)) j = i; }); if (j < 0 || n.over) break; const q = n.tm.splice(j, 1)[0]; def.on[q.name](n, q.arg); }
        if (n.over) break;
        if (n.pet.end && n.t >= n.pet.end) { n.pet.end = 0; act(n, 'idle'); }
        const q = n.prop, e = 1 - Math.exp(-dt * q.r); if (q.to) { q.d = near(q.d, q.to[0], e); q.x = near(q.x, q.to[1], e); q.g = near(q.g, 1, e, .002); } q.hop = near(q.hop, 0, 1 - Math.exp(-dt * 14), .01);
        def.step(n, dt);
      }
      return strip(n);
    },
    view(s) { const n = wide(copy(s)), v = def.view(n); if (!v.pet) v.pet = petView(n); if (s.over) { v.hint = null; v.btn = null; } v.over = s.over; v.fx = s.fx; return v; }
  };
}
const wide = s => { const c = s.cam; c.wide = d => c.w * d / c.f; return s; }, strip = s => { delete s.cam.wide; return s; };
module.exports = { C, T, define, clamp, rnd, later, fx, tone, buzz, say, hop, squash, lean, puff, act, pose, busy, end, go, stand, prop, place, propView, dieView, FLY, shock, rim, side, petView, hint, cue, ask, near, spotAt, note, IDLE };
