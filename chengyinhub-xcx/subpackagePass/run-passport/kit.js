// 四本护照共用的零件：版式、几何、小图标、字。从网页 book.js（85e9c348）搬来，不碰 wx。
// 单位是页面像素：页宽 W，页高 H，中缝在 y = 0，上页为负，页的左边是 x = 0
const TAU = Math.PI * 2, RAD = Math.PI / 180, EYE = 1250;
const SANS = '"PingFang SC","Noto Sans SC",sans-serif', fat = '"CyHei",' + SANS;
const RATIO = 1.63, LEFT = .045, LIFT = 7;          // 页宽比高；字离左边；摊开时上片还翘着几度
const SEAL = { x: .683, y: .455, r: .225 };         // 印：x、r 是页宽的倍数，y 是页高的倍数
const SHOT = [{ x: .207, y: -.405, w: .40, q: .51, r: -3 }, { x: .772, y: -.40, w: .40, q: .51, r: 4 }]; // 两张照片：都是页宽的倍数，r 是度
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, u) => a + (b - a) * u, smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const HEX = Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU - TAU / 4), Math.sin(i / 6 * TAU - TAU / 4)]);

const seedOf = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const random = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// 一片连着的起伏，给线用
const field = R => { const n = 32, N = Float32Array.from({length: n * n}, R), at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), g = (a, b) => N[((b % n + n) % n) * n + (a % n + n) % n]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v) - .5; }; return at; };
function curve(x, P) { x.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); const l = P[P.length - 1]; x.lineTo(l[0], l[1]); }

/* ---------- 图标 ---------- */
function die(x, a, b, z) { x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](a + p[0] * z, b + p[1] * z)); x.closePath(); for (const k of [.64, .44]) { [0, 2, 4].forEach((j, i) => x[i ? 'lineTo' : 'moveTo'](a + HEX[j][0] * z * k, b + HEX[j][1] * z * k)); x.closePath(); } x.fill('evenodd'); }
function paw(x, a, b, z) { const e = (p, q, u, v, r) => { x.moveTo(a + p * z + u * z * Math.cos(r), b + q * z + u * z * Math.sin(r)); x.ellipse(a + p * z, b + q * z, u * z, v * z, r, 0, TAU); }; x.beginPath(); e(-.72, -.14, .2, .29, -.42); e(-.27, -.58, .21, .31, -.1); e(.27, -.58, .21, .31, .1); e(.72, -.14, .2, .29, .42); e(0, .36, .52, .42, 0); x.fill(); }

/* ---------- 字 ---------- */
// 机读字：自己画的单线字，4 × 6 的格子
const OCR = {0: 'M1 0H3Q4 0 4 1V5Q4 6 3 6H1Q0 6 0 5V1Q0 0 1 0Z', 1: 'M.6 1.2L2.2 0V6M.4 6H4', 2: 'M0 1Q0 0 1 0H3Q4 0 4 1V2Q4 3 3 3.2L1 3.8Q0 4.2 0 5V6H4', 3: 'M0 0H4L1.8 2.4Q4 2.4 4 4.2Q4 6 2 6H1Q0 6 0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.5V2.6H2.6Q4 2.6 4 4.3Q4 6 2.6 6H1Q0 6 0 5', 6: 'M3.4 0Q0 1.2 0 4.2Q0 6 2 6Q4 6 4 4.3Q4 2.7 2.2 2.7Q.6 2.7 .1 3.9', 7: 'M0 0H4V1L1.6 6', 8: 'M2 0Q3.6 0 3.6 1.4Q3.6 2.8 2 2.8Q.4 2.8 .4 1.4Q.4 0 2 0ZM2 2.8Q4 2.8 4 4.4Q4 6 2 6Q0 6 0 4.4Q0 2.8 2 2.8Z', 9: 'M.6 6Q4 4.8 4 1.8Q4 0 2 0Q0 0 0 1.7Q0 3.3 1.8 3.3Q3.4 3.3 3.9 2.1', '<': 'M3.6 .8L.6 3L3.6 5.2', A: 'M0 6V2.4L2 0L4 2.4V6M0 4H4', C: 'M4 1Q4 0 3 0H1Q0 0 0 1V5Q0 6 1 6H3Q4 6 4 5', D: 'M0 0H2.4Q4 0 4 1.8V4.2Q4 6 2.4 6H0Z', E: 'M4 0H0V6H4M0 3H3', H: 'M0 0V6M4 0V6M0 3H4', I: 'M.6 0H3.4M2 0V6M.6 6H3.4', K: 'M0 0V6M4 0L.2 3.4M1.4 2.6L4 6', M: 'M0 6V0L2 2.8L4 0V6', N: 'M0 6V0L4 6V0', P: 'M0 6V0H2.8Q4 0 4 1.7Q4 3.4 2.8 3.4H0', S: 'M4 .9Q4 0 3 0H1Q0 0 0 1.4Q0 2.6 1 2.8L3 3.2Q4 3.4 4 4.6Q4 6 3 6H1Q0 6 0 5.1', T: 'M0 0H4M2 0V6', X: 'M0 0L4 6M4 0L0 6'};
// 只认 M L H V Q Z，全是绝对坐标。小程序的 Path2D 要跟着画布造，不用它
function stroke(x, d, k, a, b) { let p = [0, 0]; (d.match(/[MLHVQZ][^MLHVQZ]*/g) || []).forEach((s) => { const n = (s.slice(1).match(/\d*\.?\d+/g) || []).map(Number), at = (i) => [a + n[i] * k, b + n[i + 1] * k]; if (s[0] === 'Z') return x.closePath(); if (s[0] === 'H') p = [a + n[0] * k, p[1]]; else if (s[0] === 'V') p = [p[0], b + n[0] * k]; else p = at(n.length - 2); if (s[0] === 'M') x.moveTo(...p); else if (s[0] === 'Q') x.quadraticCurveTo(...at(0), ...p); else x.lineTo(...p); }); }
const two = (v) => String(v).padStart(2, '0');
// 固定 40 格：超了从前面的填充里减，点数一个都不少。照网页 book.js 的 mrz
function mrz(T) {
  const q = ['P<CHEIN', T.date.replace(/\D/g, ''), `${two(T.done)}ST`, T.km ? `${String(Math.round(T.km * 1000)).padStart(4, '0')}M` : '', T.dice.map((d) => 'D' + two(d.n)).join('')], over = q.join('').length + 8 - 40;
  return q.map((s, i) => s + '<'.repeat(i > 3 ? 0 : i < over ? 1 : 2)).join('').padEnd(40, '<');
}
function code(x, W, H, T, ink) {
  const s = mrz(T);
  const q = W * .022, k = q / 6, st = (W * (1 - LEFT * 2) - 4 * k) / (s.length - 1);
  x.save(); x.globalAlpha = .6; x.strokeStyle = ink; x.lineWidth = W * .0024; x.lineCap = x.lineJoin = 'round'; x.beginPath();
  [...s].forEach((ch, i) => { if (OCR[ch]) stroke(x, OCR[ch], k, W * LEFT + i * st, H * .895 - q / 2); });
  x.stroke(); x.restore();
}
// 第几站、两个大地名、走了多远。行的正中落在给定的高度上；两个地名差太多时，短的跟着小一点。没有的那一行不写
// 走到第几站、一共几站。没有总数（自由探索）只写走过几站
const nth = (T) => (T.total ? `${T.done} / ${T.total} 站` : `${T.done} 站`), FACT = .055; // 这两行多大：页宽的几成
function words(x, W, H, T, ink) {
  const at = W * LEFT, max = W * (SEAL.x - SEAL.r - .04) - at, N = [T.from, T.to].filter(Boolean);
  x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  const row = (s, y, f, wt, font, gap) => {
    const set = () => { x.font = `${wt} ${f}px ${font}`; return [...s].reduce((w, ch) => w + x.measureText(ch).width + f * gap, -f * gap); }, w = set();
    if (w > max) { f *= max / w; set(); }
    // 有的机器量不出字的上下沿，用黑体「国」的常数
    const m = x.measureText('国'), up = m.actualBoundingBoxAscent, b = y + (up > 0 ? (up - m.actualBoundingBoxDescent) / 2 : f * .38);
    let a = at + (x.measureText(s[0]).actualBoundingBoxLeft || 0);
    for (const ch of s) { x.fillText(ch, a, b); a += x.measureText(ch).width + f * gap; }
  };
  if (T.done) row(nth(T), H * .15, W * FACT, 700, SANS, .01);
  const size = N.map((s) => Math.min(W * .071, max / ([...s].length * .965))), lo = Math.min(...size);
  N.forEach((s, i) => row(s, H * (i ? .54 : .34), Math.min(size[i], lo * 1.1), 900, fat, -.035));
  if (T.km) row(`${T.km} 公里`, H * .715, W * FACT, 700, SANS, .01);
}

/* ---------- 几何 ---------- */
// 网格：x、v、h → 每点一个法线，自己量
function gridOf(nu, nv, at, uv) { const A = new Float32Array((nu + 1) * (nv + 1) * 8), I = new Uint16Array(nu * nv * 6), e = .5; let k = 0, q = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, w = j / nv, p = at(u, w), a = at(u + 1e-3, w), b = at(u, w + 1e-3), ax = a[0] - p[0], ay = a[1] - p[1], az = a[2] - p[2], bx = b[0] - p[0], by = b[1] - p[1], bz = b[2] - p[2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) * (z < 0 ? -1 : 1) || 1, t = uv(u, w); A.set([p[0], p[1], p[2], x / l, y / l, z / l, t[0], t[1]], k); k += 8; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.set([a, b, a + 1, a + 1, b, b + 1], q); q += 6; } return {A, I}; }
// 一片的侧面：沿着外沿走一圈，从 h0 到 h1
function rimOf(w, h, r, h0, h1) { const P = [[-w, 0, -1, 0], [-w, h - r, -1, 0]]; for (let i = 1; i <= 8; i++) { const t = i / 8 * TAU / 4; P.push([-w + r - Math.cos(t) * r, h - r + Math.sin(t) * r, -Math.cos(t), Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * TAU / 4; P.push([w - r + Math.sin(t) * r, h - r + Math.cos(t) * r, Math.sin(t), Math.cos(t)]); } P.push([w, 0, 1, 0]); const A = [], I = []; P.forEach(([x, v, a, b], i) => { A.push(x, v, h0, a, b, 0, i, 0, x, v, h1, a, b, 0, i, 1); if (i) { const q = i * 2 - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }); return {A: new Float32Array(A), I: new Uint16Array(I)}; }
// 看的角度：上边往后倒，右边和下边露出厚度。q 是翻开了多少（0 合着，1 摊开）
function pose(q, a, Z) { const t = mix(24, 19, q) * RAD, y = mix(6, 3.2, q) * RAD, z = mix(-4.5, -.6, q) * RAD, [ct, st, cy, sy, cz, sz] = [Math.cos(t), Math.sin(t), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const mul = (A, B) => A.map((r, i) => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), R = mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[1, 0, 0], [0, ct, -st], [0, st, ct]], [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])); return {R, M: new Float32Array([0, 1, 2].flatMap(j => [R[0][j], R[1][j], R[2][j]])), go: (p, s) => { const v = R.map(r => (r[0] * p[0] + r[1] * p[1] + r[2] * p[2]) * s), w = 1 - v[2] / EYE; return [v[0] / w, v[1] / w]; }}; }
const fold = (x, v, h, a) => [x, -v * Math.cos(a) + h * Math.sin(a), v * Math.sin(a) + h * Math.cos(a)];
// 整块画布里书摆在哪。摊开时左右占满 95.5%，照片的上沿停在标题下面；合着时在屏幕正中偏上。foot：底下有按钮，给它留多高。title 是标题那一行的上沿
const FOOT = 96;
function fit(Z, foot = 0) { const {W, H, E, sw, sh, head, small} = Z, w = W / 2 + E, h = H + E, A = LIFT * RAD, box = (P, pts, s) => { const q = pts.map(p => P.go(p, s)), X = q.map(p => p[0]), Y = q.map(p => p[1]); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; };
  const P1 = pose(1, A, Z), low = [[-w, h, -13], [w, h, -13], [w, 0, -13], [-w, 0, -13]], up = [fold(-w, h, 0, A), fold(w, h, 0, A)], ph_ = [fold(-W * .46, W * .67, 2, A), fold(W * .46, W * .67, 2, A)]; let s = 1, b = box(P1, [...low, ...up], 1); s = Math.min(sw * .955 / (b[1] - b[0]), (sh - head - 66 - (small ? 34 : 60)) / (b[3] - box(P1, ph_, 1)[2]), foot ? (sh - foot - head - (small ? 42 : 86)) / (b[3] - box(P1, ph_, 1)[2]) : 9); b = box(P1, [...low, ...up], s); const top = box(P1, ph_, s)[2], y0 = head + (small ? 2 : 46) + 40, room = Math.max(0, sh - y0 - (b[3] - top) - 60) * .12;
  const P0 = pose(0, Math.PI, Z), b0 = box(P0, [...low, fold(-w, h, -13, Math.PI), fold(w, h, -13, Math.PI)], 1), s0 = sw * .84 / (b0[1] - b0[0]); return {s, s0, open: [-(b[0] + b[1]) / 2, y0 + room - top - sh / 2], shut: [-(b0[0] + b0[1]) / 2 * s0, -(b0[2] + b0[3]) / 2 * s0 - sh * .01], title: y0 + room - 46}; }
// 画布多大、一页多大。HEAD 是上面留给导航和标题的
const HEAD = 118;
function measure(sw, sh) { const W = Math.min(sw * .92, (sh - HEAD - 40) / (2 / RATIO + .1)); return { sw, sh, W, H: W / RATIO, E: W * .013, head: HEAD, small: sh < 700 }; }

/* ---------- 四本一样的规矩 ---------- */
// 连着掉帧才轻一档，轻了不再升回去，免得来回跳。gap 是上一帧隔了几毫秒，隔太久的（切后台回来）不算。回现在第几档
function pacer({ slow, run, most, get, set }) {
  let n = 0;
  return (gap) => { n = gap > slow && gap < 200 ? n + 1 : 0; if (n >= run && get() < most) { set(get() + 1); n = 0; } return get(); };
}
// 备到一半人走了：o.alive() 回 false 就停手、放干净，抛出去。run 收到的 make 都记着，备完一起收；keep(放掉显卡里东西的那个函数) 一有显卡就交
async function guard(o, run) {
  const held = [], offs = [], sure = () => { if (o.alive && !o.alive()) throw new Error('passport: 人已经走了'); }; let busy = true;
  const make = (w, h) => { const c = o.make(w, h); if (busy) held.push(c); return c; }, rest = async () => { await o.rest(); sure(); };
  try { const book = await run({ ...o, make, rest, keep: (off) => offs.push(off) }); sure(); return book; } catch (e) { offs.forEach((off) => off()); throw e; } finally { busy = false; held.forEach((c) => { c.width = 1; c.height = 1; }); }
}

// 名字从哪儿断：词不拆开，两行长短接近，尽量断在「的」和地名后头；六个字以上短的那行至少三个字，四五个字的至少两个
const PAIRS = '归来回来回去老板旅人书店旧书门口守信雨夜邮局车站长椅照相唱片修表天桥花店码头钟楼末班明信', SOFT = '的了着里上下们吗呢吧', PLACE = '区路街市镇站店馆处院楼桥园巷';
function cutAt(c) {
  const n = c.length, least = n >= 6 ? 3 : 2, pair = (s) => { for (let i = 0; i < PAIRS.length; i += 2) if (PAIRS.startsWith(s, i)) return true; return false; };
  let best = Math.ceil(n / 2), score = Infinity;
  for (let i = n - least; i >= least; i -= 1) {
    const q = Math.abs(2 * i - n) - (c[i - 1] === '的' ? 2.5 : PLACE.includes(c[i - 1]) ? 1 : 0) + (SOFT.includes(c[i]) ? 3 : 0) + (pair(c[i - 1] + c[i]) ? 6 : 0) + (/[。！？，、；：」』”…）)·]/.test(c[i]) ? 9 : 0);
    if (q < score) { score = q; best = i; }
  }
  return best;
}
// 徽章名、卡名怎么排：字不小于 min 时放得下一行就一行；不然分两行（从 cutAt 那儿断），放不下就缩字。只有两三个字的不拆
function nameRows(x, s, font, w, h, max, min, line) {
  x.font = `900 100px ${font}`;
  const c = [...String(s || '')], wide = (t) => x.measureText(t).width / 100 || .01, size = (L) => Math.min(max, h / (L.length * line), w / Math.max(...L.map(wide)));
  let L = [c.join('')], f = size(L);
  if (c.length > 3 && f < min) { const m = cutAt(c); L = [c.slice(0, m).join(''), c.slice(m).join('')]; f = size(L); }
  return { f, L, h: L.length * f * line, w: f * Math.max(...L.map(wide)) };
}

module.exports = { nameRows, RAD, EYE, LIFT, SEAL, SHOT, HEX, SANS, fat, clamp, mix, smooth, seedOf, random, field, curve, die, paw, code, words, nth, FACT, gridOf, rimOf, pose, fold, fit, FOOT, measure, mrz, pacer, guard };
