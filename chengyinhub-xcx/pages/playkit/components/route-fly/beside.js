'use strict';
// 开了掷骰的路线图上，几个牌子怎么错开：「我」站在线旁边，旗插在线头上，「起点」「终点」两个字挑空的一侧。只有数，不画。
//   beside(tl, L, { W, H, top, look, long }) → { me(t) → [离线上那一点多少像素 x, y], start: 'b|t|r|l', flag: 'r|l' }
// 整条时间线先走一遍：每 STEP 毫秒（站号晃得快，前后半格也看；点亮时弹到 1.2 倍，一直按那么大算）给「我」挑一个不压站号、旗、起点，也少压线的地方，换地方要慢慢挪过去。同一条路算两次一样。
const RF = require('./timeline.js');
const STEP = 25, R = 22, GAP = 5, EASE = 8;   // 「我」连边的半径；和别的牌子至少隔多少；匀几遍
const PIN = { survival: [-18, -37, 18, 4], '': [-18, -29, 18, 7] }, DOT = [-10, -10, 10, 10];   // 站号（末世的路牌带杆，最高）、起点那颗点，都从线上那一点量
const LAB = { b: [-20, 13, 20, 33], t: [-20, -33, 20, -13], r: [13, -10, 53, 10], l: [-53, -10, -13, 10], br: [6, 13, 46, 33], bl: [-46, 13, -6, 33], tr: [6, -33, 46, -13], tl: [-46, -33, -6, -13] };   // 「起点」
const FLAG = { r: [-3, -46, 46, 2], l: [-46, -46, 3, 2], ru: [-3, -66, 40, 2], lu: [-40, -66, 3, 2] };   // 旗连「终点」，杆脚在线头上；u 是字放在旗上面
const SPOTS = [];
for (const d of [46, 56, 68, 84]) for (let a = 0; a < 16; a++) SPOTS.push([Math.round(Math.cos(a * Math.PI / 8) * d), Math.round(Math.sin(a * Math.PI / 8) * d), (d - 46) * 0.05 + Math.abs(Math.sin(a * Math.PI / 8)) * 0.6]);   // 横着站在旁边最好
const move = (r, p, k = 1) => [p.x + r[0] * k, p.y + r[1] * k, p.x + r[2] * k, p.y + r[3] * k];
const lap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
/** 圆心 (x, y) 离方块多远；在里面是负的 */
const away = (x, y, r) => { const dx = Math.max(r[0] - x, x - r[2]), dy = Math.max(r[1] - y, y - r[3]); return dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy); };

const LONG = { r: [-3, -46, 94, 2], l: [-94, -46, 3, 2], ru: [-3, -66, 90, 2], lu: [-90, -66, 3, 2] };   // 章间：「终点 · 第 N 站」

function beside(tl, L, { W, H, top, look, long }) {
  const FL = long ? LONG : FLAG;
  const pts = L.stopPts, end = pts.length - 1, n = Math.max(1, Math.ceil(tl.T_END / STEP) + 1), path = L.path.filter((_, i) => i % 3 === 0), on = (p) => p && p.x > -60 && p.x < W + 60 && p.y > -60 && p.y < H + 60;
  /* 半格算一次镜头和站号，前后两格共用 */
  const half = Array.from({ length: 2 * n + 1 }, (_, i) => { const f = tl.frameAt(Math.max(0, Math.min(tl.T_END, (i - 1) * STEP / 2))); return { f, pins: pts.slice(1, -1).map((q) => RF.project(f.cam, q, W, H, top)).filter(on).map((p) => move(PIN[look] || PIN[''], p, 1.2)) }; });
  const fr = Array.from({ length: n }, (_, i) => { const { f } = half[2 * i + 1], at = (q) => { const p = RF.project(f.cam, q, W, H, top); return on(p) ? p : null; };
    return { me: at(f.me), pins: half[2 * i].pins.concat(half[2 * i + 1].pins, half[2 * i + 2].pins), s: at(pts[0]), e: at(pts[end]), way: path.map(at).filter(Boolean) }; });
  /* 两个字挑哪一侧：压站号最亏，压线、出屏也亏；停下来那一格看得最久 */
  const pick = (set, key) => { let best = null; Object.keys(set).forEach((k, i) => { let c = i * 40; fr.forEach((f, j) => { const p = f[key]; if (!p) return; const r = move(set[k], p), w = j === n - 1 ? n / 2 : 1; f.pins.forEach((q) => { c += lap(r, q) * w; }); f.way.forEach((q) => { if (q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3] && Math.hypot(q.x - p.x, q.y - p.y) > 9) c += 14 * w; }); c += (Math.max(0, 8 - r[0]) + Math.max(0, r[2] - W + 8)) * 30 * w; }); if (!best || c < best[0]) best = [c, k]; }); return best[1]; };
  const start = pick(LAB, 's'), flag = pick(FL, 'e'), cap = [W / 2 - 48, 96, W / 2 + 48, 150], skip = [W - 84, H - 74, W, H - 20];
  const cost = (f, s) => { if (!f.me) return 0; const x = f.me.x + s[0], y = f.me.y + s[1]; let c = s[2]; const hit = (r, k) => { const d = R + GAP - away(x, y, r); if (d > 0) c += (6 + d) * k * 4; };
    f.pins.forEach((r) => hit(r, 3)); if (f.s) { hit(move(DOT, f.s), 3); hit(move(LAB[start], f.s), 3); } if (f.e) hit(move(FL[flag], f.e), 3); hit(cap, 0.5); hit(skip, 0.5);
    let on = 0; f.way.forEach((q) => { if (Math.abs(q.x - x) < R && Math.abs(q.y - y) < R) on++; }); return c + Math.min(6, on * 0.8) + (Math.max(0, R + 6 - x) + Math.max(0, x + R + 6 - W)) * 3; };
  /* 一格一格往后推：到这一格站在这儿，前面最省的走法 */
  const from = []; let sum = SPOTS.map((s) => cost(fr[0], s));
  for (let i = 1; i < n; i++) { const own = SPOTS.map((s) => cost(fr[i], s)), prev = new Uint8Array(SPOTS.length); sum = SPOTS.map((s, a) => { let b = Infinity; for (let j = 0; j < SPOTS.length; j++) { const dx = s[0] - SPOTS[j][0], dy = s[1] - SPOTS[j][1], c = sum[j] + (dx * dx + dy * dy) * 0.006; if (c < b) { b = c; prev[a] = j; } } return b + own[a]; }); from.push(prev); }
  let k = sum.indexOf(Math.min(...sum)); const way = [SPOTS[k]]; for (let i = from.length - 1; i >= 0; i--) { k = from[i][k]; way.unshift(SPOTS[k]); }
  /* 匀一匀，再从压着的牌子里推出来，来回几遍 */
  let mild = way.map((s) => [s[0], s[1]]);
  const near = (i) => { const f = fr[i]; return !f.me ? [] : f.pins.concat(f.s ? [move(DOT, f.s), move(LAB[start], f.s)] : [], f.e ? [move(FL[flag], f.e)] : []); };
  const out = (o, i) => { const f = fr[i]; if (!f.me) return o; const q = [o[0], o[1]], box = near(i);
    for (let z = 0; z < 10; z++) box.forEach((r) => { const x = f.me.x + q[0], y = f.me.y + q[1], d = R + GAP - 1 - away(x, y, r); if (d <= 0) return; const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, l = Math.hypot(x - cx, y - cy) || 1; q[0] += (x - cx) / l * d; q[1] += (y - cy) / l * d; });
    q[0] = Math.max(R + 6 - f.me.x, Math.min(W - R - 6 - f.me.x, q[0])); return q; };
  for (let z = 0; z <= EASE; z++) { if (z) mild = mild.map((o, i) => { const a = mild[Math.max(0, i - 1)], b = mild[Math.min(n - 1, i + 1)]; return [(a[0] + o[0] * 2 + b[0]) / 4, (a[1] + o[1] * 2 + b[1]) / 4]; }); mild = mild.map(out); }
  const me = (t) => { const u = Math.max(0, Math.min(n - 1, t / STEP)), i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, i + 1), w = u - i, at = (a, b) => a + (b - a) * w; return [+at(mild[i][0], mild[j][0]).toFixed(1), +at(mild[i][1], mild[j][1]).toFixed(1)]; };
  return { me, start, flag };
}
module.exports = { beside, away, move, R, PIN, DOT, LAB, FLAG, LONG };
