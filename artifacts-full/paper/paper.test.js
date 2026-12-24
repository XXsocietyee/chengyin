'use strict';
// 纸本每一面都有东西、不出边。画在一支只记账的笔上，不看像素。node --test artifacts-full/paper/paper.test.js
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path');
const X = path.resolve(__dirname, '../../chengyinhub-xcx'), DIR = path.join(X, 'pages/playrun/components/run-passport'), S = require(path.join(X, 'tests/playrun/passport-samples.js'));
const { paintStop, paintLine, flow, LEAST } = require(path.join(DIR, 'paper-stop.js')), { pack, saying, cells, lower, dice, upper } = require(path.join(DIR, 'paper-bag.js')), { flips, unfold, N, END } = require(path.join(DIR, 'paper-flip.js')), { leaves } = require(path.join(DIR, 'paper-visa.js'));

// 字：一个汉字一格宽，别的半格；记下每次写字、贴图落在哪
function pen(log, c) {
  let m = [1, 0, 0, 1, 0, 0], st = []; const s = { font: '10px x', textAlign: 'left' }, size = () => +/([\d.]+)px/.exec(s.font)[1], wide = (t) => [...String(t)].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : .55), 0) * size();
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], mul = (a, b, c_, d, e, f) => { m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c_ + m[2] * d, m[1] * c_ + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]]; };
  const f = {
    canvas: c, save: () => st.push(m.slice()), restore: () => { m = st.pop() || m; }, scale: (a, b) => mul(a, 0, 0, b, 0, 0), translate: (a, b) => mul(1, 0, 0, 1, a, b), rotate: (r) => mul(Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0), setTransform: (...a) => { m = a; }, getTransform: () => ({ a: m[0], b: m[1] }),
    measureText: (t) => ({ width: wide(t), actualBoundingBoxAscent: size() * .88, actualBoundingBoxDescent: size() * .1, actualBoundingBoxLeft: 0 }),
    fillText: (t, x, y) => { const w = wide(t), l = x - (s.textAlign === 'center' ? w / 2 : s.textAlign === 'right' ? w : 0); log.push({ kind: 'text', t, f: size() * Math.hypot(m[0], m[1]), a: at(l, y - size() * .85), b: at(l + w, y + size() * .1) }); },
    drawImage: (im, ...a) => { const [x, y, w, h] = a.length > 4 ? a.slice(4) : a; log.push({ kind: 'image', im, stamp: im.width === im.height,  a: at(x, y), b: at(x + (w || im.width), y + (h || im.height)) }); },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(120) }),
  };
  return new Proxy(s, { get: (o, k) => (k in f ? f[k] : k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
const canvas = (w, h, log = []) => { const c = { width: Math.round(w), height: Math.round(h), log }; const x = pen(log, c); c.getContext = () => x; return c; }, rest = async () => {}, make = (w, h) => canvas(w, h), pic = () => ({ width: 60, height: 40 });
const sizes = [[390, 844], [320, 568], [430, 932]].map(([w, h]) => require(path.join(DIR, 'kit.js')).measure(w, h));
const inside = (L, W, H, what) => L.filter((q) => q.kind === 'text').forEach((q) => { assert.ok(q.a[0] >= -.5 && q.b[0] <= W + .5 && q.a[1] >= -.5 && q.b[1] <= H + .5, `${what}「${q.t}」出边 ${q.a} ${q.b}`); assert.ok(q.f >= W * LEAST * .8, `${what}「${q.t}」太小 ${q.f}`); });
const apart = (L, what) => { const T = L.filter((q) => q.kind === 'text'), I = L.filter((q) => q.kind === 'image'); T.forEach((q) => I.forEach((i) => { const m = i.stamp ? (i.b[0] - i.a[0]) * .1 : 0, w = Math.min(q.b[0], i.b[0]) - Math.max(q.a[0], i.a[0]) - m, h = Math.min(q.b[1], i.b[1]) - Math.max(q.a[1], i.a[1]) - m; assert.ok(w <= 3 || h <= 3, `${what}「${q.t}」压在图上 ${w} ${h}`); })); };

for (const name of S.names) test(`${name}：每一面都有东西，字不出边、不压图`, async () => {
  for (const Z of sizes) for (const bare of [false, true]) {
    const { W, H } = Z, o = S.open(name, bare ? undefined : pic), date = o.trip.date, route = o.trip.route, opt = { seed: 7, date, route, make, rest, k: 1 };
    for (const p of o.pages) for (const k of ['up', 'down']) { const c = canvas(W, H); await paintStop(c.getContext(), { W, H }, p[k], { ...opt, up: k === 'up' ? 1 : 0 }); assert.ok(c.log.length || (p[k].wide && k === 'up'), '空的一面'); inside(c.log, W, H, name); apart(c.log, name); if (!(p[k].wide && k === 'up')) p[k].stops.forEach((s) => { const said = c.log.filter((q) => q.t).map((q) => q.t).join(''); assert.ok(said.includes(s.name), said); assert.equal(said.split(s.name).length, p[k].stops.filter((q) => q.name === s.name).length + 1, '站名一面只出现一次'); }); }
    const l = canvas(W, H); await paintLine(l.getContext(), { x: W * .05, y: H * .09, w: W * .9, h: H * .84 }, o.line, { ...opt, W }); inside(l.log, W, H, `${name}的线`); apart(l.log, `${name}的线`); const words = l.log.map((q) => q.t || '').join(''); if (o.line.names.length > 1 || !o.line.image) o.line.names.forEach((n) => assert.ok(words.includes(n), n));
    const b = await pack({ Z, make, rest, lap() {}, S: 1, seed: 7 }, o, o.trip.dice.length); [...b.list, ...b.dice].forEach((q) => assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= W && q.y + q.h <= H && q.at <= 1180, `${name} ${q.id} 出边`));
    assert.equal(b.bare.up, !b.list.some((q) => q.up)); assert.ok(b.list.some((q) => !q.up) || b.dice.length || b.said || b.bare.down); assert.equal(b.list.filter((q) => q.up && q.id.startsWith('item')).length, o.items.length);
    if (b.said) { const c = canvas(W, H); saying(c.getContext(), W, H, b.said, o.said); inside(c.log, W, H, '那句话'); assert.equal(c.log.map((q) => q.t).join(''), o.said); }
  }
});
test('一站都没有、连站名都没有，那条线也不垮', async () => { const c = canvas(360, 220); await paintLine(c.getContext(), { x: 18, y: 20, w: 324, h: 180 }, { names: [], image: null }, { seed: 1, make, rest, k: 1 }); });
test('走过的线从左上起，先往右；只有一站不画线；六个字以内的站名不断行', async () => {
  const run = async (names, image = null) => { const c = canvas(360, 220); await paintLine(c.getContext(), { x: 18, y: 20, w: 324, h: 180 }, { names, image }, { seed: 1, make, rest, k: 1, W: 360 }); return c.log; };
  for (let n = 3; n <= 20; n += 1) { const names = Array.from({ length: n }, (_, i) => `失物招领${String.fromCharCode(0x4e00 + i)}`), T = (await run(names)).filter((q) => q.kind === 'text'), at = (i) => T.find((q) => q.t === names[i]); names.forEach((_, i) => assert.ok(at(i), `${n} 站，${names[i]} 断行了`)); T.forEach((q) => { assert.ok(q.a[1] >= at(0).a[1] - .01); }); assert.ok(names.slice(0, -1).every((_, i) => at(i).a[0] >= at(0).a[0] - .01)); if (at(1).a[1] === at(0).a[1]) assert.ok(at(1).a[0] > at(0).a[0]); }
  assert.equal((await run(['旧书店'], pic())).filter((q) => q.kind === 'text').length, 0); assert.equal((await run(['旧书店'])).filter((q) => q.t === '旧书店').length, 1);
});
test('两站同一张图：一面只印一次', async () => { const im = pic(), c = canvas(360, 220); let used = 0; const m = (w, h) => { const k = canvas(w, h), x = k.getContext(), d = x.drawImage; k.getContext = () => new Proxy(x, { get: (o, n) => (n === 'drawImage' ? (i, ...a) => { if (i === im) used += 1; d(i, ...a); } : o[n]), set: (o, n, v) => { o[n] = v; return true; } }); return k; }; await paintStop(c.getContext(), { W: 360, H: 220 }, { stops: [{ name: '甲', image: im }, { name: '乙', image: im }] }, { seed: 1, date: '2026.12.23', route: '路', make: m, rest, k: 1, no: 8 }); assert.equal(used, 1); });
test('东西最多十二件，不叠；下半页少哪样，别的占满', () => {
  for (let n = 1; n <= 12; n += 1) { const L = cells(n, { x: 0, y: 0, w: 320, h: 190 }, 8); assert.equal(L.length, n); L.forEach((a, i) => { assert.ok(a.x > -1e-6 && a.y > -1e-6 && a.x + a.w < 320.01 && a.y + a.h < 190.01); L.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + .01 || b.x + b.w <= a.x + .01 || a.y + a.h <= b.y + .01 || b.y + b.h <= a.y + .01)); }); }
  assert.equal(upper({ items: Array.from({ length: 15 }, (_, i) => ({ id: i, name: '伞' })) }).length, 12);
  for (let i = 1; i < 8; i += 1) { const w = { clue: i & 1, dice: i & 2, said: i & 4 }, L = lower(w); assert.deepEqual(Object.keys(L).filter((k) => k !== 'sign').sort(), Object.keys(w).filter((k) => w[k]).sort()); const v = Object.values(L); assert.ok(Math.max(...v.map((q) => q[1] + q[3])) - Math.min(...v.map((q) => q[1])) >= .55, '空了半页'); if (L.dice) dice(3, L.dice, 359, 220).forEach((q) => assert.ok(q.x >= 0 && q.x + q.w <= 359 && q.y >= 0 && q.y + q.h <= 220)); }
});
test('前面几张纸就翻几张，多过六张只翻最后六张，头尾的时刻不动', () => {
  const T = require(path.join(DIR, 'times.js')).pass.flip; assert.deepEqual(flips(0), []); assert.deepEqual(flips(1), [T[5]]); assert.deepEqual(flips(6), T); assert.equal(flips(9).length, N);
  for (let n = 2; n <= 6; n += 1) { const L = flips(n); assert.equal(new Set(L).size, n); assert.equal(L[0], T[0]); assert.equal(L[n - 1], T[5]); const at = () => ({ q: 1, v: 1, sweep: 0, shine: 0, rain: 0 }); assert.equal(unfold(T[0][0] - 1, at, 220, L).low, -n); assert.equal(unfold(END - 1, at, 220, L).low, 0); }
});
test('断行：标点不起头，字一个不少', () => { const x = pen([], {}), s = S.open('最长').said, q = flow(x, s, 300, 90, { size: 22, least: 8, lines: 5 }); assert.equal(q.L.join(''), s); q.L.forEach((l) => assert.doesNotMatch(l, /^[，。！？、；：]/)); });
test('一个跨页一张：同时叫两次只备一趟，图换了才重备，放掉就还，书放了就停，要来的画布都收', async () => {
  let made = 0, live = 0; const all = [], mk = (w, h) => { const c = canvas(w, h); all.push(c); return c; }, o = S.open('全有', pic), E = { g: { disable() {} }, w: 100, h: 120, lined: {}, tex: () => { live += 1; return {}; }, blank: () => { live += 1; made += 1; return {}; }, drop: () => { live -= 1; }, into: (t, w, h, run) => { run([w, h]); return t; }, quad() {}, over() {} };
  const L = leaves(E, { Z: sizes[0], k: 1, S: .5, seed: 7, make: mk, rest, lap() {}, trip: o.trip }, o); await L.rough(); assert.equal(live, 3); [-3, -2, -1].forEach((s) => assert.ok(L.at(s)));
  const small = L.at(-1); await Promise.all([L.load(2), L.load(2)]); assert.equal(made, 4); assert.equal(live, 3); assert.notEqual(L.at(-1), small); await L.load(2); assert.equal(made, 4);
  o.pages[2].down.stops[0].image = pic(); await L.load(2); assert.equal(made, 5); assert.equal(live, 3); L.drop(2); L.drop(2); assert.equal(L.at(-1), null); assert.equal(live, 2); await L.load(9); L.drop(9);
  const going = L.load(0); L.off(); await assert.rejects(going); assert.ok(all.length > 10 && all.every((c) => c.width === 1), '画布没收');
});
