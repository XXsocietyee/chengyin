'use strict';
// 真外壳里走一道题，选完以后一帧一帧量画布上的东西挪没挪。measure.js 在浏览器里调 window.STILL({name, look, how, wait})。
// how：right 答对、wrong 答错；wait：服务器多久回，毫秒。挪多少是拿两帧的明暗对出来的（光流，准到百分之几个像素），不是读模型里的数。
const { open } = require('../m5-0/stage.js');
const M = require('../m5-0/kits.js');
const V = require('../v-1/kits.js');

const pic = (n) => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 240; c.height = 180;
  x.fillStyle = ['#d9c7a0', '#9fb7c4', '#c6a59a', '#a9bf9c'][n]; x.fillRect(0, 0, 240, 180); x.fillStyle = '#2b2622';
  for (let i = 0; i < 7; i += 1) x.fillRect(18 + i * 30, 30 + ((i * (n + 3)) % 5) * 16, 14, 60 - (i % 3) * 14); x.beginPath(); x.arc(70 + n * 34, 128, 26, 0, 7); x.fill();
  return c.toDataURL();
};
const pics = (kit) => ({ options: kit.options.map((o, i) => Object.assign({}, o, { img: pic(i) })) });
const tap = (P, m, d) => P.kid()[m]({ currentTarget: { dataset: d } });
const some = (P, list) => list.forEach((i) => { const k = P.kid(); if (k.m) { k.m.choose(i); k.kick(); } else if (k.scene) k.scene.tap(i); else k.r.m.choose(i); });

// kit 用哪一份；go(P, how, wait) 怎么答，wait(毫秒) 往前走
const CASES = {
  choice: { kit: 'choice', go: async (P, how) => { const i = how === 'right' ? 2 : 0; if (P.kid().scene) tap(P, 'onTap', { i }); else { const { m } = P.kid(); m.choose(i); P.kid().kick(); } } },
  multi: { v: 'multi', go: async (P, how, wait) => { some(P, V.KITS.multi[how]); await wait(900); P.s.onGo(); } },
  image: { kit: 'image', pics: true, go: async (P, how) => { P.kid().r.m.choose(how === 'right' ? 2 : 0); } },
  pics: { v: 'pics', pics: true, go: async (P, how, wait) => { some(P, V.KITS.pics[how]); await wait(900); P.s.onGo(); } },
  spell: { kit: 'spell', go: async (P, how, wait) => { const y = P.kid().play; y.tiles.tap(0); await wait(1300); y.tiles.tap(how === 'right' ? 1 : 5); await wait(1300); y.tapGap(0); } },
  order: { kit: 'order', go: async (P, how) => { if (how === 'right') P.kid().game.model.g.s.forEach((s) => { s.slot = ['a1', 'a2', 'a3', 'a4'].indexOf(s.id); s.y = P.kid().game.layout.top + s.slot * P.kid().game.layout.h; }); P.kid().onRun(); } },
  match: { kit: 'match', go: async (P, how, wait) => { const { m } = P.kid().r, i = 0; m.tap(i); await wait(350); const id = P.kit.right[i].id, k = P.kit.left.findIndex((l) => l.id === id.replace('r', 'l')); m.tapLeft(how === 'right' ? k : (k + 1) % 4); } },
  sorting: { kit: 'sorting', go: async (P, how, wait) => { const e = P.kid()._e.model, R = e.G.L.rows, ans = M.KITS.sorting.answer.placement; R.forEach((r, i) => { e.tap(i); const mine = (ans[r.id] === 'b1') === (how === 'right' || i > 0); if ((r.side > 0) !== mine) e.tap(i); }); await wait(900); e.tap(-1); } },
  story: { kit: 'story', go: async (P) => { tap(P, 'onTap', { i: 0 }); } },
  table: { v: 'table', go: async (P, how, wait) => { some(P, [V.KITS.table[how]]); await wait(500); P.s.onGo(); } },
};
let now = null;
const scenes = { one: { at: [0], mount(env) {
  const c = CASES[now.name], q = c.v ? V.KITS[c.v] : M.KITS[c.kit]; let { name } = now;
  if (c.v) { name = c.v; M.KITS[name] = { kit: q.kit, ok: q.ok, no: q.no, key: {} }; }
  if (name === 'choice') M.KITS.choice.key = { id: 'o3' };
  const P = open(Object.assign(env, { dpr: now.dpr || 1 }), { name, kit: c.pics ? pics(q.kit) : {}, walk: true }), whole = P.judge;
  P.judge = () => { if (now.name === 'story') { P.set(Object.assign({}, P.kit, { ended: true, title: '', body: '车开走了，灯还亮着。', options: [], version: 2 })); return; } if (!c.v) { whole(); return; } const a = P.acts[P.acts.length - 1]; P.set(V.judge(name, P.kit, a.payload.detail, null)); };
  return P;
} } };

/** 题那块画布 */
const canvasOf = () => [...document.querySelectorAll('#phone .qs__kid canvas, #phone canvas')].filter((c) => !c.closest('.qs__pet,.qs__entry')).find((c) => c.offsetWidth > 40);
/** 选中的那个在屏幕哪里：[x, y, 宽, 高] */
function chosen(P, name) {
  const k = P.kid(), m = k.m, box = (L) => { const x = Math.min(...L.map((r) => r[0])), y = Math.min(...L.map((r) => r[1])); return [x, y, Math.max(...L.map((r) => r[0] + r[2])) - x, Math.max(...L.map((r) => r[1] + r[3])) - y]; };
  if (k.scene) { const { g } = k.scene, L = g.pk ? [g.pk] : g.o.filter((q) => q.on); return L.length ? box(L.map((q) => { const p = g.pos(q); return [p[0] - p[2], p[1] - p[2], p[2] * 2, p[2] * 2]; })) : null; }
  if (name === 'choice' || name === 'multi') { const L = m.g.sel ? [m.g.sel] : m.g.rows.filter((r) => r.on); return L.length ? box(L.map((r) => [0, r.y, 390, m.height(r)])) : null; }
  if (name === 'match') { const s = k.r.m.g.S[0]; return [206, k.top + k.r.y + s.y + 8, 150, k.r.m.g.H - 16]; }
  if (name === 'order') { const t = k.game.model.g.tool; return [t.x - 40, t.y - 70, 80, 90]; }
  if (name === 'story' && m.z.cur) return [0, m.z.cur.y - 14, 390, m.z.cur.h + 28];
  if (name === 'table' && m.g.sel >= 0) { const r = m.g.L.rows[m.g.sel]; return [m.g.L.x + 8, m.g.L.body + r.y - m.g.y + 6, m.g.L.w - 16, r.h - 12]; }
  return null;                       // 整块画布就是选中的东西
}
/** 现在这块画布的明暗，垫上底色 */
let pad = null;
function snap(cv, bg) {
  const w = cv.width, h = cv.height; if (!pad) pad = document.createElement('canvas'); if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h; }
  const x = pad.getContext('2d', { willReadFrequently: true }); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0); const d = x.getImageData(0, 0, w, h).data, o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i += 1) o[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; o.w = w; o.h = h; return o;
}
/** b 比 a 挪了多少像素：b ≈ k·a + c − dx·∂a/∂x − dy·∂a/∂y，最小二乘。明暗整体变不算挪 */
function shift(a, b, r) {
  const { w, h } = a, x0 = Math.max(1, Math.floor(r ? r[0] : 0)), x1 = Math.min(w - 1, Math.ceil(r ? r[0] + r[2] : w)), y0 = Math.max(1, Math.floor(r ? r[1] : 0)), y1 = Math.min(h - 1, Math.ceil(r ? r[1] + r[3] : h));
  const A = [0, 1, 2, 3].map(() => new Float64Array(5)); let far = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0, i = y * w + x0; x < x1; x += 1, i += 1) { const v = [a[i], 1, (a[i - 1] - a[i + 1]) / 2, (a[i - w] - a[i + w]) / 2], t = b[i]; far = Math.max(far, Math.abs(t - v[0])); for (let p = 0; p < 4; p += 1) { for (let q = 0; q < 4; q += 1) A[p][q] += v[p] * v[q]; A[p][4] += v[p] * t; } }
  if (far < 0.75) return [0, 0];     // 一模一样
  for (let p = 0; p < 4; p += 1) { let k = p; for (let q = p + 1; q < 4; q += 1) if (Math.abs(A[q][p]) > Math.abs(A[k][p])) k = q; [A[p], A[k]] = [A[k], A[p]]; if (Math.abs(A[p][p]) < 1e-6) return [0, 0]; for (let q = 0; q < 4; q += 1) { if (q === p) continue; const f = A[q][p] / A[p][p]; for (let s = p; s < 5; s += 1) A[q][s] -= f * A[p][s]; } }
  return [A[2][4] / A[2][2], A[3][4] / A[3][3]];
}
/** 一帧跳好几个像素时光流算不准：把每一列加起来（竖着时每一行），左右挪 −12～12 像素找对得最齐的。对不齐多少就当没挪 */
function jump(a, b, down) {
  const { w, h } = a, n = down ? h : w, m = down ? w : h, P = [a, b].map((s) => { const o = new Float64Array(n); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) o[down ? y : x] += s[y * w + x] / m; return o; });
  const cost = (s) => { let e = 0, k = 0; for (let i = 12; i < n - 12; i += 1) { const d = P[1][i] - P[0][i - s]; e += d * d; k += 1; } return e / k; }, c0 = cost(0); let best = 0, low = c0;
  for (let s = -12; s <= 12; s += 1) { const e = cost(s); if (e < low) { low = e; best = s; } } return low < c0 * 0.4 ? best : 0;
}
/** 来回几趟：换一次方向、每趟不小于 0.3 像素算一次 */
function swings(L) {
  let n = 0, dir = 0, top = L[0] || 0;            // top：这一趟走到的最远处
  L.forEach((v) => { if (!dir) { if (Math.abs(v - top) > 0.3) { dir = Math.sign(v - top); top = v; } } else if ((v - top) * dir > 0) top = v; else if (Math.abs(v - top) > 0.3) { n += 1; dir = -dir; top = v; } });
  return n;
}

const F = 16;
window.STILL = async (o) => {
  now = o; const { name } = o; window.FAST = true;
  await SHOT.open({ scene: 'one', look: o.look, pal: 'default', pet: 'peng', w: 390, h: 844 });
  const P = SHOT.live, go = async (ms) => { for (let t = 0; t < ms; t += F) await SHOT.to(SHOT.t + F); }, bg = getComputedStyle(document.getElementById('phone')).backgroundColor;
  for (let i = 0; i < 90 && !(P.s.data.kind && P.kid() && P.s.data.phase === 'play'); i += 1) await go(96); await go(3600);
  const n0 = P.acts.length; await CASES[name].go(P, o.how, go); window.FAST = false;
  for (let i = 0; i < 500 && P.acts.length === n0; i += 1) await go(F); if (P.acts.length === n0) throw new Error('没交出去');
  if (o.film) return true;
  const t0 = SHOT.t, out = { name, look: o.look, how: o.how, wait: o.wait, kind: P.s.data.kind, W: [], S: [] }, frames = []; let told = false;
  // 屏幕上的普通东西横着挪没挪：外壳最外层、题面、题那一层
  const dom = () => ['.qs', '.qs__stem', '.qs__kid'].map((s) => { const e = document.querySelector(`#phone ${s}`); return e ? e.getBoundingClientRect().left : 0; }); const d0 = dom(); let side = 0;
  const end = o.wait + (o.how === 'right' ? 4200 : 3000);   // 答对的收场长一点
  while (SHOT.t - t0 < end) {
    if (!told && SHOT.t - t0 >= o.wait) { told = true; out.told = frames.length; P.judge(); }
    SHOT.clock.adv(F); SHOT.t += F; const cv = canvasOf(), k = P.kid(); if (!cv || !k || P.s.data.st.read) { out.read = Math.round(SHOT.t - t0); await new Promise((r) => { setTimeout(r, 0); }); if (cv && !k) break; }
    if (cv && k && !P.s.data.st.read) { const s = snap(cv, bg), r = cv.getBoundingClientRect(), ph = document.getElementById('phone').getBoundingClientRect(), q = chosen(P, name); if (q) q[1] -= r.top - ph.top; if (!told && !s.some((v) => v !== s[0])) throw new Error('画布是空的'); frames.push({ t: SHOT.t - t0, s, q }); }
    dom().forEach((v, i) => { side = Math.max(side, Math.abs(v - d0[i])); }); await new Promise((r) => { setTimeout(r, 0); });
    // 不攒太多：每帧只留和上一帧的差，等结果那一段另和交卷前一刻比
    const n = frames.length; if (n > 1) { const a = frames[n - 2], b = frames[n - 1]; if (a.s && b.s && a.s.w === b.s.w && a.s.h === b.s.h) { b.w = shift(a.s, b.s, null); b.j = told ? [jump(a.s, b.s), jump(a.s, b.s, true)] : [0, 0]; } else { b.w = [0, 0]; b.j = [0, 0]; } if (told && n - 2 >= out.told) a.s = null; }
  }
  const T = out.told == null ? frames.length : out.told, W = frames.slice(0, T), last = W[W.length - 1];
  // 等的时候。停死 = 最后一次还差 0.05 像素以上的时刻
  if (o.wait > 1000 && last) {
    // 0.6 秒以后有明暗：拿亮度一样的那一刻来比（明暗 0.6 秒起、2.618 秒一个来回，前后对称），省得把变暗当成挪
    const near = (t) => W.reduce((x, f) => (Math.abs(f.t - t) < Math.abs(x.t - t) ? f : x), W[0]), ref = (t) => (out.kind === 'choice-dot' && name === 'choice' ? last : t <= 820 ? near(592) : near(3818 - t));
    const D = W.map((f) => { const r = ref(f.t); return f.s && r.s ? { t: f.t, w: shift(r.s, f.s, null), c: shift(r.s, f.s, last.q) } : null; }).filter(Boolean), big = (f) => Math.max(...f.w.concat(f.c).map(Math.abs));
    const mv = D.filter((f) => big(f) > 0.05).pop(); out.stop = mv ? Math.round(mv.t) : 0;
    const L = D.filter((f) => f.t >= (P.s.data.kind === 'choice-dot' || out.kind === 'choice-dot' ? 1400 : 600)), top = (p, i) => Math.max(0, ...L.map((f) => Math.abs(f[p][i]))); Object.assign(out, { waitX: top('c', 0), waitY: top('c', 1), allX: top('w', 0), allY: top('w', 1), pts: D.map((f) => [Math.round(f.t), +f.c[0].toFixed(2), +f.c[1].toFixed(2)]) });
  }
  // 回执到了以后：一帧一帧接起来
  const R = frames.slice(T).filter((f) => f.w), run = (i) => { let v = 0; return R.map((f) => (v += f.j[i] || (Math.abs(f.w[i]) < 0.02 ? 0 : f.w[i]))); }, X = run(0), Y = run(1);
  out.after = { swingX: swings(X), swingY: swings(Y), wideX: X.length ? Math.max(...X) - Math.min(...X) : 0, side };
  const tail = R.slice(-30); out.tail = [0, 1].map((i) => Math.max(0, ...tail.map((f) => Math.abs(f.w[i]))));
  P.free(); return out;
};
/** 拍图用：往前走 ms；judge 回执到了 */
window.WALKON = async (ms, judge) => { if (judge) SHOT.live.judge(); for (let t = 0; t < ms; t += F) await SHOT.to(SHOT.t + F); };
module.exports = { scenes, CASES };
