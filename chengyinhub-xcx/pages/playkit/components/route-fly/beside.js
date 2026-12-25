'use strict';
// 开了掷骰的路线图上，镜头和几个牌子怎么摆：「我」站在线头上，旗插在线头上，「起点」「终点」两个字挑空的一侧，线绕开「跳过」。只有数，不画。
//   beside(tl, L, { W, H, top, look, long }) → { me(t) → [0, 往上抬多少（负的）], start: 'b|t|r|l', flag: 'r|l' }
// 「我」的圆底边贴着线头；碰到站号、旗、起点就往上抬到刚好不碰，不往旁边挪。站号从上面迎过来，抬的那一下是一步跨过去的。
//   steer(tl, L, { W, H, top }) → 同一条时间线，镜头绕着屏上那个跟随点转开一点，线离「跳过」至少 12 个点
const RF = require('./timeline.js');
const STEP = 8, R = 22, GAP = 4;   // 「我」连边的半径；和别的牌子至少隔多少
const BASE = 390, EDGE = 4, SWEEP = 250;   // 字离屏沿至少多少；那一站前后这么久都在屏里才管（镜头正把它甩出去、甩进来的格子哪一侧都躲不开）
const PIN = { survival: [-18, -37, 18, 4], '': [-18, -29, 18, 7] }, DOT = [-10, -10, 10, 10];   // 站号（末世的路牌带杆，最高）、起点那颗点，都从线上那一点量
const LAB = { b: [-20, 13, 20, 33], r: [13, -10, 53, 10], l: [-53, -10, -13, 10], br: [6, 13, 46, 33], bl: [-46, 13, -6, 33] };   // 「起点」：上面留给「我」
const FLAG = { r: [-3, -46, 46, 2], l: [-46, -46, 3, 2], ru: [-3, -66, 40, 2], lu: [-40, -66, 3, 2] };   // 旗连「终点」，杆脚在线头上；u 是字放在旗上面
const LONG = { r: [-3, -46, 94, 2], l: [-94, -46, 3, 2], ru: [-3, -66, 90, 2], lu: [-90, -66, 3, 2] };   // 章间：「终点 · 第 N 站」
const word = (w) => ({ r: [4, -21, 4 + w, -1], l: [-4 - w, -21, -4, -1], ru: [0, -66, w, -46], lu: [-w, -66, 0, -46] }), WORD = word(38), LONGWORD = word(88);   // 旗上只有字不许出屏，量的是 index.wxss 里字那一块
const move = (r, p, k = 1) => [p.x + r[0] * k, p.y + r[1] * k, p.x + r[2] * k, p.y + r[3] * k];
/** 哪几格要管字出不出屏 */
function shown(at, W, H) {
  const n = at.length, k = Math.round(SWEEP / STEP), off = [0]; for (const p of at) off.push(off[off.length - 1] + (p && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H ? 0 : 1));
  return at.map((_, i) => off[Math.min(n, i + k + 1)] === off[Math.max(0, i - k)]);
}
const lap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
/** 圆心 (x, y) 离方块多远；在里面是负的 */
const away = (x, y, r) => { const dx = Math.max(r[0] - x, x - r[2]), dy = Math.max(r[1] - y, y - r[3]); return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy); };
/** 圆心在 x 这一竖条上，从 y 往上抬到这些方块都不碰 */
function rise(x, y, box) {
  const d = R + GAP;
  for (let z = 0; z <= box.length; z++) { let hit = false; for (const r of box) if (away(x, y, r) < d - 0.01) { const dx = Math.max(r[0] - x, x - r[2], 0); y = r[1] - Math.sqrt(Math.max(0, d * d - dx * dx)); hit = true; } if (!hit) break; }
  return y;
}

/** 「我」抬起来了多少：圆和线头之间那根细杆的长度；贴着线头是 0 */
const stem = (o) => Math.max(0, -o[1] - R);

function beside(tl, L, { W, H, top, look, long }) {
  const FL = long ? LONG : FLAG;
  const pts = L.stopPts, end = pts.length - 1, n = Math.max(1, Math.ceil(tl.T_END / STEP) + 1), path = L.path.filter((_, i) => i % 3 === 0), on = (p) => p && p.x > -W && p.x < 2 * W && p.y > -H && p.y < 2 * H;
  const fr = Array.from({ length: n }, (_, i) => { const f = tl.frameAt(Math.min(tl.T_END, i * STEP)), at = (q) => { const p = RF.project(f.cam, q, W, H, top); return on(p) ? p : null; };
    return { me: at(f.me), pins: pts.slice(1, -1).map(at).filter(Boolean).map((p) => move(PIN[look] || PIN[''], p, 1.2)), s: at(pts[0]), e: at(pts[end]), way: i % 6 && i < n - 1 ? null : path.map(at).filter(Boolean) }; }), few = fr.filter((f) => f.way);
  /* 两个字挑哪一侧：压站号最亏，压线、出屏也亏；停下来那一格看得最久。挑中的那侧会出屏、别的侧有全程不出屏又不压站号的，就换过去（「我」自己会抬开）；原型那一档 390 宽照旧 */
  const pick = (set, key, word = set) => { let best = null, safe = null; const see = shown(fr.map((f) => f[key]), W, H), cut = (b) => fr.some((f, i) => { if (!see[i]) return false; const r = move(b, f[key]); return r[0] < EDGE || r[1] < EDGE || r[2] > W - EDGE || r[3] > H - EDGE; }), pinned = (b) => fr.some((f) => f[key] && f.pins.some((q) => lap(move(b, f[key]), q) > 0));
    Object.keys(set).forEach((k, i) => { let c = i * 40; few.forEach((f, j) => { const p = f[key]; if (!p) return; const r = move(set[k], p), w = j === few.length - 1 ? few.length / 2 : 1; f.pins.forEach((q) => { c += lap(r, q) * w; }); f.way.forEach((q) => { if (q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3] && Math.hypot(q.x - p.x, q.y - p.y) > 9) c += 14 * w; }); c += (Math.max(0, 8 - r[0]) + Math.max(0, r[2] - W + 8)) * 30 * w; }); const out = W !== BASE && cut(word[k]); if (!best || c < best[0]) best = [c, k, out]; if (!out && !pinned(set[k]) && (!safe || c < safe[0])) safe = [c, k]; }); return (best[2] && safe ? safe : best)[1]; };
  const start = pick(LAB, 's'), flag = pick(FL, 'e', long ? LONGWORD : WORD);
  const up = fr.map((f) => (f.me ? rise(f.me.x, f.me.y - R, f.pins.concat(f.s ? [move(DOT, f.s), move(LAB[start], f.s)] : [], f.e ? [move(FL[flag], f.e)] : [])) - f.me.y : -R));
  const me = (t) => { const u = Math.max(0, Math.min(n - 1, t / STEP)), i = Math.min(n - 1, Math.floor(u)), a = up[i], b = up[Math.min(n - 1, i + 1)]; return [0, +(Math.abs(b - a) > R ? Math.min(a, b) : a + (b - a) * (u - i)).toFixed(1)]; };   // 跨过站号那一下不停在半路
  return { me, start, flag };
}

/* ---------- 走过的线：一根，末端就是「我」脚下 ---------- */
/** 整条线切成多少段直的（起跑时每段一条动画，太多就切粗一点） */
function chop(L) { let m = 24, tol = 1, out = RF.segments(L, m, tol); while (out.length > 90 && m < 90) { m *= 1.3; tol *= 1.2; out = RF.segments(L, m, tol); } return out; }
/** 走了 d 的时候线头在哪：照画出来的那几段算，不照原来的弯 */
function head(segs, d) { let i = 0; while (i < segs.length - 1 && segs[i + 1].c <= d) i++; const g = segs[i], u = Math.max(0, Math.min(g.len, d - g.c)), a = g.ang * Math.PI / 180; return { x: g.x + Math.cos(a) * u, y: g.y + Math.sin(a) * u }; }
/** 这一段往左藏多少：没走到整段藏起来，走到哪露到哪 */
const slide = (g, d) => (d <= g.c ? -g.len - 200 : Math.min(0, d - g.c - g.len));
/** 一段从头到尾的关键帧 [时刻 0～1, 往左藏多少]；ts、ds 是取样的时刻和走了多远。一直露着、一直没走到的回 null */
function frames(g, ts, ds) {
  const n = ts.length - 1; if (ds[0] >= g.c + g.len || ds[n] <= g.c) return null;
  const when = (q) => { let i = 1; while (i < n && ds[i] < q) i++; return ts[i - 1] + (ts[i] - ts[i - 1]) * Math.max(0, Math.min(1, (q - ds[i - 1]) / Math.max(1e-6, ds[i] - ds[i - 1]))); }, a = when(g.c), b = when(g.c + g.len), out = [];
  if (a > 2e-5) out.push([0, -g.len - 200], [a - 1e-5, -g.len - 200]);
  out.push([a > 2e-5 ? a : 0, a > 2e-5 ? -g.len : slide(g, Math.max(ds[0], g.c + 1e-3))]);
  for (let i = 1; i < n; i++) if (ts[i] > a + 1e-5 && ts[i] < b - 1e-5) out.push([ts[i], slide(g, ds[i])]);
  if (ds[n] >= g.c + g.len && b < 1 - 1e-5) out.push([Math.max(b, out[out.length - 1][0] + 1e-6), 0]);
  out.push([1, slide(g, ds[n])]); return out;
}

/* ---------- 镜头让开「跳过」 ---------- */
/** 「跳过」最多占的地方（右 16、下 32，有的手机下面还有 34 的安全区），四周加上留白 */
const keep = (W, H, gap = 12) => [W - 78 - gap, H - 96 - gap, W, H - 32 + gap];
/** 线段碰不碰方块 */
function cross(a, b, r) {
  let lo = 0, hi = 1; const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, d, x, y] of [[a.x, dx, r[0], r[2]], [a.y, dy, r[1], r[3]]]) { if (Math.abs(d) < 1e-9) { if (p < x || p > y) return false; continue; } const u = (x - p) / d, v = (y - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); if (lo > hi) return false; }
  return true;
}
/** 整条线在这个镜头下压不压着 r */
function under(cam, path, r, W, H, top) {
  let a = null; for (const q of path) { const b = RF.project(cam, q, W, H, top); if (a && b && !(a.x < r[0] && b.x < r[0]) && !(a.y < r[1] && b.y < r[1]) && !(a.y > r[3] && b.y > r[3]) && cross(a, b, r)) return true; a = b; } return false;
}
/** 绕跟随点转 d；线头快出屏了就把镜头横着挪过去，「我」一直整个在屏里 */
function aim(c, d, me, W, H, top) {
  const v = { ...c, rot: c.rot + d }, p = RF.project(v, me, W, H, top), M = R + 8; if (!p) return v;
  const o = p.x - Math.max(M, Math.min(W - M, p.x)); if (!o) return v;
  const y = ((me.x - v.x) * Math.sin(v.rot) + (me.y - v.y) * Math.cos(v.rot)) * v.s, k = v.s * 1.5 * H / (1.5 * H - y * Math.sin(v.tilt * Math.PI / 180));   // 横着挪，远近不变，一次就准
  return { ...v, x: v.x + o * Math.cos(v.rot) / k, y: v.y - o * Math.sin(v.rot) / k };
}
const TURN = 4, MOST = 22, EACH = 16;   // 一档几度、最多几档、多久看一次
const last = [];
function steer(tl, L, { W, H, top }) {
  const key = [W, H, top, L.W, L.H, L.total, L.path.length, L.path[0].x, tl.T_END, tl.ov.s].join(); let turn = (last.find((q) => q[0] === key) || [])[1];
  if (!turn) {
    const path = RF.segments(L, 12, 1.5).concat(L.path[L.path.length - 1]), r = keep(W, H, 18), n = Math.ceil(tl.T_END / EACH) + 1, K = 2 * MOST + 1, D = Math.PI / 180, from = [];
    const hit = (i, d) => { const f = tl.frameAt(Math.min(tl.T_END, i * EACH)); return under(aim(f.cam, d * D, f.me, W, H, top), path, r, W, H, top); };
    const own = (i) => { const f = tl.frameAt(Math.min(tl.T_END, i * EACH)), o = new Float64Array(K); for (let k = 0; k < K; k++) { const d = (k - MOST) * TURN; o[k] = d * d * 0.004 + (i === n - 1 && d ? 1e7 : 0) + (under(aim(f.cam, d * D, f.me, W, H, top), path, r, W, H, top) ? 1e4 : 0); } return o; };
    /* 从头到尾哪一刻转几度：不压按钮、少转、转得慢 */
    let sum = own(0);
    for (let i = 1; i < n; i++) { const o = own(i), was = new Uint8Array(K), next = new Float64Array(K); for (let k = 0; k < K; k++) { let b = Infinity; for (let j = Math.max(0, k - 4); j <= Math.min(K - 1, k + 4); j++) { const c = sum[j] + (k - j) * (k - j) * 6; if (c < b) { b = c; was[k] = j; } } next[k] = b + o[k]; } from.push(was); sum = next; }
    let k = 0; for (let j = 1; j < K; j++) if (sum[j] < sum[k]) k = j;
    turn = [(k - MOST) * TURN]; for (let i = from.length - 1; i >= 0; i--) { k = from[i][k]; turn.unshift((k - MOST) * TURN); }
    for (let z = 0; z < 3; z++) turn = turn.map((v, i) => { const m = i && i < n - 1 ? (turn[i - 1] + v * 2 + turn[i + 1]) / 4 : v; return m !== v && hit(i, m) ? v : m; });   // 匀一匀，匀出来又压着的不要
    turn = turn.map((v) => v * D); last.push([key, turn]); if (last.length > 4) last.shift();
  }
  const at = (t) => { const u = Math.max(0, Math.min(turn.length - 1, t / EACH)), i = Math.floor(u), b = turn[Math.min(turn.length - 1, i + 1)]; return turn[i] + (b - turn[i]) * (u - i); };
  return { ...tl, frameAt(t) { const f = tl.frameAt(t); f.cam = aim(f.cam, at(t), f.me, W, H, top); return f; } };
}
/** 停下来看全程那一格（也是起步那一格）：线压着「跳过」就缩一点、往上挪一点，直到让开 */
function wide(L, ov, W, H, top) {
  const r = keep(W, H, 18), side = (v) => { const h = (W / 2 - R - 8) / v.s / 1.02; return L.path.every((q) => Math.abs(q.x - v.x) <= h); }, ok = (v) => side(v) && !under(v, L.path, r, W, H, top) && !under({ ...v, s: v.s * 1.02 }, L.path, r, W, H, top);
  for (let k = 0; k < 9; k++) for (let y = 0; y <= 60; y += 12) for (const x of [0, 14, 28, -14]) { const s = ov.s * (1 - k * 0.05), v = { ...ov, s, x: ov.x + x / s, y: ov.y + y / s }; if (ok(v)) return v; }
  return ov;
}
/** 开场那一遍：时间线，镜头已经让开「跳过」 */
const opening = (L, { W, H, quick, top = 0.6 }) => steer(RF.timeline(L, { W, H, quick, wide: (ov) => wide(L, ov, W, H, top) }), L, { W, H, top });
module.exports = { beside, opening, chop, head, slide, frames, keep, under, away, move, R, PIN, DOT, LAB, FLAG, LONG, stem };
