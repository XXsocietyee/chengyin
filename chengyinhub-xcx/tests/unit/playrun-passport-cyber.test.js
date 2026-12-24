'use strict';
// 城市那本照新定稿的几样：飞进来、连翻、哪几站盖章、票停在票夹现在的位置、减弱动态、掉帧才省
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PLAY = path.join(__dirname, '../../pages/playrun');
const DIR = path.join(PLAY, 'components/run-passport');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const T = require(path.join(DIR, 'times.js'));
const Kit = require(path.join(DIR, 'kit.js'));
const M = require(path.join(DIR, 'city-move.js'));
const C = require(path.join(DIR, 'city.js'));

const [FIRST, LAST] = [T.pass.flip[0], T.pass.flip[T.pass.flip.length - 1]];
const END = LAST[0] + LAST[1];
const N = T.pass.flip.length;

test('飞进来：先在镜头外面，到表上那一刻正好落在桌上，之后只轻轻顿一下', () => {
  const [x, y, , z] = M.drop(T.pass.shade);
  assert.ok(Math.hypot(x, y) > 500 && z > 600, '从边上、从高处来');
  let last = Infinity;
  for (let t = 100; t < T.pass.land; t += 20) { const h = M.drop(t)[3]; if (t > 300) assert.ok(h <= last + 1e-6, `${t} 又往上飘了`); if (t > 300) last = h; }
  assert.ok(M.drop(T.pass.land - 1)[3] < 2);
  assert.ok(Math.max(...[10, 45, 80].map((d) => M.drop(T.pass.land + d)[3])) < 5);
  assert.deepEqual(M.drop(T.pass.land + 400).map((v) => Math.round(v * 100) / 100 + 0), [0, 0, 0, 0, 0]);
});

test('连翻：每张都翻到、先后不乱，翻过去的不回头，停在照片那一页', () => {
  const seen = new Set(); const low = [];
  for (let t = T.pass.cover[1]; t <= END; t += 10) {
    const r = M.riffle(t, T.pass.flip, -N); r.leaves.forEach((q) => seen.add(q.i)); low.push(r.low);
    assert.ok(r.leaves.every((q) => q.t >= 0 && q.t <= 180 && q.k === 0));
    const top = r.leaves.filter((q) => q.t >= 90).map((q) => q.t); assert.deepEqual(top, top.slice().sort((a, b) => b - a), '压在上面的后画');
    assert.ok(r.leaves.filter((q) => q.rest).length <= 1);
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), Array.from({ length: N }, (_, i) => i - N));
  assert.ok(low.every((v, i) => !i || v >= low[i - 1]));
  assert.equal(M.riffle(FIRST[0], T.pass.flip, -N).low, -N);
  assert.equal(M.riffle(END, T.pass.flip, -N).low, 0);
  const back = M.riffle(T.tally.turn[1], T.tally.flip, 0);
  assert.deepEqual([back.low, back.leaves.length, back.leaves[0].i], [T.tally.flip.length, 1, T.tally.flip.length - 1]);
});

test('掀开接连翻：翻着的时候书和灯都不动，照片等翻完才来，最后接得上盖章', () => {
  const K = [(1700 - 480) / 2535, (1288 - 480) / 2535], at = (t) => M.unfold(t, (u) => C.opening(u, 1), K);
  const a = at(T.pass.cover[1]);
  assert.equal(at(T.pass.open[0]).q, 0);
  for (let t = T.pass.cover[1]; t < END; t += 50) { const p = at(t); ['q', 'v', 'edge', 'sweep', 'shine'].forEach((k) => assert.ok(Math.abs(p[k] - a[k]) < .002, `${t} ${k}`)); assert.deepEqual(p.show, [0, 0]); }
  assert.ok(at(END + 1).leaves === undefined);
  const e = at(T.pass.rest[1]); assert.ok(e.show.every((v) => v === 1) && e.slip.every((v) => v === 0) && e.shine === 0 && Math.abs(e.pop - 1) < 1e-9 && e.seal === 0);
});

test('票停在票夹现在那一页的位置，数和那一页的样式对得上', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../subpackageMember/signup/index.wxss'), 'utf8');
  assert.match(css, /\.wc, \.wm \{[^}]*left: 86\.5rpx; width: 577rpx; height: 865rpx;/);
  assert.match(css, /top: max\(calc\(50vh - 414rpx\), 290rpx\)/);
  for (const [w, h] of [[390, 844], [320, 568], [430, 932]]) {
    const r = w / 750, k = M.ticket(w, h), e = M.rising(T.home.ms, w, h), s = M.rising(T.home.rise[0], w, h);
    assert.deepEqual([k.x, k.w, k.h, k.r], [86.5 * r, 577 * r, 865 * r, 54 * r]);
    assert.equal(k.y, Math.max(h / 2 - 414 * r, 290 * r));
    assert.deepEqual([e.dy, e.rz, e.around], [0, 0, 1]);
    assert.ok(k.y + s.dy >= h && s.around === 0, '还没升上来以前在屏幕外面');
  }
});

test('书退到票背后：退完的时候整本都被票挡住', () => {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const Z = Kit.measure(w, h), F = Kit.fit(Z), a = M.away(T.home.go[1], Z, F), k = M.ticket(w, h), half = w * .84 * a.k / 2, mid = w / 2 + F.shut[0] + a.x;
    assert.ok(mid - half > k.x - 20 && mid + half < k.x + k.w + 20, `${w}×${h}`);
    assert.deepEqual([M.away(0, Z, F).x, M.away(0, Z, F).k], [0, 1]);
  }
});

test('连着掉帧才降一档，偶尔一帧不算，最多三档', () => {
  let level = 0; const took = Kit.pacer({ ...M.THRIFT, get: () => level, set: (v) => { level = v; } });
  for (let i = 0; i < 40; i += 1) took(i % 5 ? 16 : 40);
  assert.equal(level, 0);
  for (let i = 0; i < M.THRIFT.run; i += 1) took(30);
  assert.equal(level, 1);
  for (let i = 0; i < M.THRIFT.run * 10; i += 1) took(30);
  assert.equal(level, 3);
  level = 0; for (let i = 0; i < 50; i += 1) took(900); assert.equal(level, 0, '切到后台再回来那一下不算');
});

/* ---------- 整本：假的显卡，数得出画了什么 ---------- */
function fake() {
  const n = { draw: 0, tex: 0, freed: 0, desk: [] }; let id = 0;
  const known = { getShaderParameter: () => true, getExtension: () => ({}), getProgramParameter: () => 0, getProgramInfoLog: () => '', getParameter: () => 4096, createTexture: () => { n.tex += 1; id += 1; return id; }, deleteTexture: () => { n.freed += 1; }, drawElements: () => { n.draw += 1; }, drawArrays: () => { n.draw += 1; }, createProgram: () => ({}), createShader: () => ({}), createBuffer: () => ({}), createFramebuffer: () => ({}) };
  known.getProgramParameter = (p, k) => (k === 'LINK_STATUS' ? true : 0);
  const gl = new Proxy({ canvas: { width: 585, height: 1266 } }, { get: (t, k) => (k in t ? t[k] : known[k] || (/^[A-Z0-9_]+$/.test(String(k)) ? String(k) : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
  return { gl, n };
}
function canvas(w, h) {
  const text = [], size = { width: Math.round(w), height: Math.round(h) };
  const x = new Proxy({}, { get: (t, k) => ({ measureText: (s) => ({ width: [...String(s)].length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }), getImageData: (a, b, u, v) => ({ data: new Uint8ClampedArray(u * v * 4) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createImageData: (u, v) => ({ data: new Uint8ClampedArray(u * v * 4) }), fillText: (s) => text.push(s) }[k] || (k in t ? t[k] : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
  return Object.assign(size, { getContext: () => x, text });
}
const image = { width: 40, height: 40 };
const trip = { id: '7', date: '2026.12.23', route: '最后一件失物', from: '甲', to: '戊', done: 5, total: 5, km: '1.5', dice: [{ n: 12 }], photos: [] };
async function book(more = {}) {
  const { gl, n } = fake(), made = [];
  const b = await C.open({ gl, trip: { ...trip, stops: '甲乙丙丁戊'.split('').map((name) => ({ name })) }, photos: [image, image], stops: '甲乙丙丁戊'.split('').map((name) => ({ name, image })), sw: 390, sh: 844, dpr: 1.5, lamps: [[1, 1, 0], [0, 1, 1]], make: (w, h) => { const c = canvas(w, h); made.push(c); return c; }, rest: async () => {}, lap() {}, ...more });
  return { b, n, made };
}

test('整条走一遍都画得出来；画布都收了；关掉以后再叫也不出错，显存放干净', async () => {
  const { b, n, made } = await book();
  for (const k of ['pass', 'press', 'tally', 'home']) { assert.equal(b.ms[k], T[k].ms); for (let t = 0; t < (k === 'home' ? T.home.gone : T[k].ms); t += 40) { const d = n.draw; b.scene(k, t); assert.ok(n.draw > d, `${k} ${t} 空了一格`); } }
  assert.ok(made.every((c) => c.width === 1), '画布都收了');
  b.off(); assert.equal(n.freed, n.tex);
  const d = n.draw; b.scene('pass', 100); b.shot({ a: 7, low: 0, leaves: [] }); b.off(); assert.equal(n.draw, d);
});

test('走过的每一站都盖在前面几页上，最后一站不在里头；一个站名都没有就盖起点', async () => {
  const words = ({ made }) => made.map((c) => c.text.join('')).filter((s) => s.includes('最后一件失物'));
  const all = words(await book()); '甲乙丙丁'.split('').forEach((s) => assert.ok(all.some((v) => v.includes(`${s}最后`)), s));
  const none = words(await book({ trip })); assert.ok(none.filter((v) => v.includes('甲最后')).length >= N);
});

test('减弱动态：每一段直接是演完的样子，一格就够，事情一样不少', async () => {
  const { b, n } = await book({ still: true });
  assert.deepEqual(b.ms, T.still.cyber);
  for (const k of ['pass', 'press', 'tally']) { const count = (t) => { const d = n.draw; b.scene(k, t); return n.draw - d; }; assert.equal(count(0), count(500), k); assert.ok(count(0) > 0); }
  const d = n.draw; b.scene('home', 0); assert.ok(n.draw > d, '合上那一段先从清点好的样子暗下去');
});

test('时刻只有 times.js 一份；着色器用到的变量在手机的下限以内', () => {
  const src = ['city.js', 'city-move.js'].map(read).join('\n').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  [T.pass.land, T.pass.cover[1], ...T.pass.flip.map((q) => q[0]), T.home.go[0], T.home.rise[1]].forEach((v) => assert.ok(!new RegExp(`\\b${v}\\b`).test(src), `${v} 又写了一份`));
  const all = read('city-gl.js') + read('city-bg.js'); assert.ok(!/uMp0|uPl\b/.test(all), '地图那一屏没有搬进来');
  assert.equal((all.match(/uniform sampler2D/g) || []).length <= 9, true);
});
