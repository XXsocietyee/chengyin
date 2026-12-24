'use strict';
// 每种题的每一步：怎么把手停在那一步，这会儿画面有没有在自己演。hint.test.js 和 film.js 用同一份。P 要有 kid()、s、go(毫秒)。
const at = (i) => ({ currentTarget: { dataset: { i } } }), touch = (P) => P.s.onTouch({ touches: [], changedTouches: [] });
const model = (P) => { const k = P.kid(); return k.m || (k.scene && k.scene.g) || (k.r && k.r.m) || (k.game && k.game.model) || (k._e && k._e.model) || k.play; };
/** 画面在自己演 */
const live = {
  choice: (m) => (m.g ? m.g.rows.some((q) => q.dim > 0.05) : !!(m.show && m.show.t >= 0)),
  multi: (m) => (m.many ? !!m.many.demo : m.g.rows.some((q) => !q.on && q.pull > 0.05)),
  image: (m) => m.line().length > 1 || m.g.lens.r > 5, pics: (m) => m.lines().slice(-1)[0].length > 1 || m.g.lens.r > 5,
  spell: (m) => { const s = m.state(); return !!(s.G.demo && s.G.demo.t <= s.now()) || !!(s.m.peek && s.m.peek.a > 0.05); },
  order: (m) => !!m.g.demo || m.g.ph === 'show', match: (m) => m.g.S.some((s) => !s.done && !s.on && s.x < 11 && m.g.split && s.hold < m.g.t0 + m.g.T - 0.5),
  sorting: (m) => !!m.G.demo || m.G.tug > 0.02, story: (m) => m.z.m.o.some((r) => r.s > Math.max(r.lo, r.keep) + 2),
};
const playing = (P, name) => (P.s.data.go && !P.s.data.goWait ? P.s.data.press === 'down' : live[name](model(P)));
// 手指真的走一段：L 是一串点
const drag = async (P, L, ms) => { P.down(L[0]); for (const p of L.slice(1)) { P.move(p); await P.go(ms || 16); } P.up(L[L.length - 1]); };
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
const pool = (P, c) => { const y = P.kid().play; y.tiles.tap(y.model.tiles.findIndex((b) => b.t === c && !b.v)); touch(P); };
// [题, 这一步叫什么, 怎么走到这一步, 只在哪几套]
const STEPS = [
  ['choice', '刚打开', async () => {}],
  ['choice', '点过一下', async (P) => { const k = P.kid(); if (k.scene) k.scene.tap(1); else { const r = k.m.g.rows[1], p = [195, r.y + 20]; P.down(p); await P.go(60); P.up(p); } touch(P); }],
  ['multi', '刚打开', async () => {}],
  ['multi', '选好了没提交', async (P) => { const k = P.kid(); if (k.scene) k.scene.tap(0); else { k.m.choose(0); k.kick(); } touch(P); }],
  ['multi', '选了又取消', async (P) => { const k = P.kid(); for (let i = 0; i < 2; i += 1) { if (k.scene) k.scene.tap(0); else { k.m.choose(0); k.kick(); } await P.go(300); } touch(P); }],
  ['image', '刚打开', async () => {}],
  ['image', '圈到一半松手', async (P) => { const k = P.kid(), m = k.r.m, r = m.g.R[2], L = Array.from({ length: 24 }, (_, i) => { const a = -2.2 + i * 0.13; return [r.x + Math.cos(a) * (r.w + 16), r.y + Math.sin(a) * (r.h + 16)]; }); m.down(1, L[0]); touch(P); for (const p of L) { m.move(1, p); await P.go(16); } m.up(1); }],
  ['pics', '圈好了没提交', async (P) => { P.kid().r.m.choose(1); touch(P); }],
  ['spell', '刚打开', async () => {}],
  ['spell', '填了一个', async (P) => { pool(P, '渡'); }],
  ['spell', '填满没擦', async (P) => { pool(P, '渡'); await P.go(200); pool(P, '口'); }],
  ['spell', '擦了一点停手', async (P) => { pool(P, '渡'); await P.go(200); pool(P, '口'); await P.go(300); const y = P.kid().play, { B } = y.state(), v = y.model.vs[0], a = [B.x + v.x / 2 + 10, B.y + v.y / 2 + B.ch * 0.25]; y.board.down(...a); touch(P); for (let i = 1; i < 8; i += 1) { y.board.move(a[0] + i * 6, a[1]); await P.go(16); } y.board.up(); }],
  ['order', '刚打开', async () => {}],
  ['order', '挪过一条没捋', async (P) => { const g = P.kid().game, y = (k) => g.layout.top + (k + 0.5) * g.layout.h; await drag(P, line([100, y(0)], [100, y(1)], 12)); }],
  ['order', '捋到一半松手，结果回来了', async (P) => { const g = P.kid().game; [1, 0, 3, 1].forEach((k) => g.model.tap(k)); await P.go(500); const t = g.model.g.tool, y0 = t.y - 6; await drag(P, line([t.x, y0], [t.x, y0 + g.layout.h * 1.1], 20)); P.want = true; }],
  ['match', '刚打开', async () => {}],
  ['match', '点起一条没放', async (P) => { P.kid().r.m.tap(1); touch(P); }],
  ['sorting', '刚打开', async () => {}],
  ['sorting', '划到一半松手', async (P) => { const m = model(P); m.tap(0); touch(P); }],
  ['sorting', '每条都分好了，线还没到底', async (P) => { const m = model(P), R = m.G.L.rows, n = R.length - 1; for (let i = 0; i < n; i += 1) m.tap(i); await P.go(500); const p = m.G.tip.slice(); m.down(p); const w = [p[0], R[n].y0 - 2]; for (const q of line(p, w, 20).slice(1)) { m.move(q); await P.go(16); } m.up(); touch(P); }],
  ['sorting', '划到底了没撕', async (P) => { const m = model(P); m.G.L.rows.forEach((r, i) => m.tap(i)); touch(P); }],
  ['story', '刚打开', async () => {}],
  ['story', '描到一半松手', async (P) => { const m = model(P), r = m.z.m.o[0], y = r.y + r.lh / 2, x = r.lines[0].x; m.down([x, y]); touch(P); for (let i = 1; i < 14; i += 1) { m.move([x + i * 7, y]); await P.go(16); } m.up(); }],
];
module.exports = { STEPS, playing, model, touch, at };
