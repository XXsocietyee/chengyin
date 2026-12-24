'use strict';
// 末世那本：每一面都有东西、都在页里、字不小于书里最小的字、站名一面一次、线只印一次。node --test artifacts-full/surv/faces.test.js
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const X = path.resolve(__dirname, '../../chengyinhub-xcx'), D = path.join(X, 'pages/playrun/components/run-passport'), need = (n) => require(path.join(D, n));
const T = need('survival-stop.js'), B = need('survival-bag.js'), { measure } = need('kit.js'), { SPAN } = need('print-gl.js'), S = require(path.join(X, 'tests/playrun/passport-samples.js'));
const SIZE = [[320, 568], [390, 844], [430, 932]], im = (u) => ({ width: 640, height: 400, url: u }), near = .6;

// 假画笔：字按真的字号算宽，记下每一笔字画在哪、多大
function pen(w, h, log) {
  let m = [1, 0, 0, 1, 0, 0]; const st = [], mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const t = { font: '10px x', textAlign: 'left', globalCompositeOperation: 'source-over', save: () => st.push([m, t.textAlign, t.font, t.globalCompositeOperation]), restore: () => { [m, t.textAlign, t.font, t.globalCompositeOperation] = st.pop(); }, scale: (a, b) => { m = mul(m, [a, 0, 0, b, 0, 0]); }, translate: (a, b) => { m = mul(m, [1, 0, 0, 1, a, b]); }, rotate: (r) => { m = mul(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); }, setTransform: (...a) => { m = a; },
    measureText: (s) => ({ width: [...s].reduce((q, c) => q + (c.charCodeAt(0) < 256 ? .56 : 1), 0) * parseFloat(/([\d.]+)px/.exec(t.font)[1]) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), getImageData: (a, b, c, d) => ({ data: new Uint8ClampedArray(c * d * 4).fill(120) }), putImageData() {},
    fillText: (s, a, b) => { const f = parseFloat(/([\d.]+)px/.exec(t.font)[1]), n = t.measureText(s).width, l = t.textAlign === 'center' ? a - n / 2 : t.textAlign === 'right' ? a - n : a, P = [[l, b - f * .85], [l + n, b - f * .85], [l, b + f * .12], [l + n, b + f * .12]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]); log.push({ s, f: f * Math.hypot(m[0], m[1]), x0: Math.min(...P.map((p) => p[0])), x1: Math.max(...P.map((p) => p[0])), y0: Math.min(...P.map((p) => p[1])), y1: Math.max(...P.map((p) => p[1])), op: t.globalCompositeOperation }); },
    drawImage: (c) => { log.push({ pic: c.url || (c.log && c.log.pics) || 1, sub: c.log }); } };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
const make = (w, h) => { const c = { width: Math.round(w), height: Math.round(h), log: [] }; c.getContext = () => (c.pen = c.pen || pen(w, h, c.log)); return c; };
const base = (trip) => ({ make, rest: async () => {}, k: .5, seed: 7, date: trip.date, route: trip.route }), text = (log) => log.filter((q) => q.s && q.op !== 'destination-out').filter((q, i, a) => !i || q.s !== a[i - 1].s || Math.hypot(q.x0 - a[i - 1].x0, q.y0 - a[i - 1].y0) > 4) /* 两块版各喷一次，算一次 */, all = (log) => log.flatMap((q) => (q.sub ? all(q.sub) : [q]));
const inside = (log, W, H, what) => text(log).forEach((q) => assert.ok(q.x0 >= -near && q.x1 <= W + near && q.y0 >= -near && q.y1 <= H + near, `${what}「${q.s}」出边 ${[q.x0, q.x1, q.y0, q.y1].map((v) => v.toFixed(1))}`));

const books = S.names.flatMap((n) => [[n, S.open(n, im)], [`${n}无图`, S.open(n)]]);
test('各站：每一面都有站名或图，字不出边、不小于最小的字，站名一面一次', async () => {
  for (const [sw, sh] of SIZE) for (const [name, o] of books) { const { W, H } = measure(sw, sh); for (const [i, p] of o.pages.entries()) for (const up of ['up', 'down']) {
    const log = [], x = pen(W, H, log), what = `${sw} ${name} 第 ${i} 张 ${up}`; await T.paintStop(x, { W, H }, p[up], { ...base(o.trip), up: up === 'up', odd: up !== 'up', nth: i * 2 });
    const big = text(log), stamps = log.flatMap((q) => (q.sub ? all(q.sub) : [])).filter((q) => q.s).map((q) => q.s); assert.ok(big.length || log.some((q) => q.pic), `${what} 空的`); inside(log, W, H, what); big.forEach((q) => assert.ok(q.f >= W * T.TINY - .01, `${what} ${q.s} 太小`));
    for (const s of p[up].stops) { const said = big.map((q) => q.s).join(''); if (!(p[up].wide && (s.image ? up === 'up' : up === 'down'))) assert.ok(said.includes(s.name), `${what} 没写站名 ${said}`); assert.ok(!stamps.includes(s.name), `${what} 章里又写了一遍站名`); if (big.some((q) => q.s === s.time)) assert.ok(!stamps.includes(s.time), `${what} 时刻写了两遍`); }
  } }
});
test('各站：图、站名、时刻、章互相不压', () => {
  for (const [sw, sh] of SIZE) { const { W, H } = measure(sw, sh), s = (image, time) => ({ name: 'x', image, time }); for (const image of [null, im('a')]) for (const time of ['', '13:10']) for (const odd of [false, true]) for (const [stops, wide, up] of [[[s(image, time)], true, true], [[s(image, time)], true, false], [[s(image, time)], false, true], [[s(image, time), s(image, time)], false, true]]) {
    const R = T.place({ W, H }, { stops, wide }, up, odd).flatMap((p) => [p.pic, p.name, p.big, p.time && [p.time[0], p.time[1] - p.time[2] * .5, p.time[2] * 2.7, p.time[2]], p.seal && [p.seal[0] - p.seal[2], p.seal[1] - p.seal[2], p.seal[2] * 2, p.seal[2] * 2]].filter(Boolean));
    R.forEach((a, i) => { assert.ok(a[0] >= 0 && a[0] + a[2] <= W && a[1] >= 0 && a[1] + a[3] <= H, `${sw} 出边 ${a}`); R.slice(i + 1).forEach((b) => { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); assert.ok(w <= W * .012 || h <= H * .03, `${sw} 压着了 ${a} | ${b}`); }); });
  } }
});
test('走过的线：第一站在左上，先往右；站名都在页里、互相不压', async () => {
  for (const [sw, sh] of SIZE) for (const [name, o] of books) { const { W, H } = measure(sw, sh), n = o.line.names.length; if (n < 2) continue; const log = [], x = pen(W, H, log); await T.paintLine(x, { x: W * .045, y: H * .1, w: W * .91, h: H * .82 }, o.line, { ...base(o.trip), W });
    inside(log, W, H, `${sw} ${name}`); const t = text(log); assert.equal(t.map((q) => q.s).join(''), o.line.names.join('')); t.forEach((a, i) => t.slice(i + 1).forEach((b) => assert.ok(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) <= 1 || Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) <= a.f * .16, `${sw} ${name} ${a.s} ${b.s}`)));
    const G = T.route({ x: 0, y: 0, w: W * .9, h: H * .8 }, n, null, W, 4).pts; assert.ok(G.every((p) => p.x >= G[0].x - 1e-6 && p.y >= G[0].y - 1e-6)); if (G[1] && G[1].y === G[0].y) assert.ok(G[1].x > G[0].x); }
});
test('清点：东西最多 12 件一件不少，都在半页里、互相不压，说好的时段里落完；没有那句话写日期和主题名', () => {
  for (const [sw, sh] of SIZE) { const { W, H } = measure(sw, sh); for (let items = 0; items <= 13; items += 1) for (const stubs of [0, 1, 5, 12]) for (const clue of [0, 9, 60]) for (const dice of [0, 1, 2, 3]) for (const said of [0, 9, 30, 60]) {
    const { list, say } = B.lay({ W, H, items, stubs, clue, dice, said, seed: 9 }); assert.equal(list.length, Math.min(12, items || stubs) + (clue ? 1 : 0) + dice); assert.ok(say.y + say.h <= H * .94);
    list.forEach((a, i) => { assert.ok(a.x >= 0 && a.x + a.w <= W && a.y >= 0 && a.y + a.h <= H, `${sw} ${JSON.stringify(a)}`); assert.ok(a.at + 270 <= SPAN); if (!a.up) assert.ok(a.y + a.h <= say.y + H * .02, '压着那句话'); list.slice(i + 1).forEach((b) => { if (a.up !== b.up || a.kind === 'die') return; assert.ok(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) < 1 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < 1, `${a.kind}${a.n} 压着 ${b.kind}${b.n}`); }); });
  } }
});
test('清点的字：东西名、线索、那句话都写全；太长的线索留整句', async () => {
  for (const [sw, sh] of SIZE) for (const [name, o] of books) { const { W, H } = measure(sw, sh), clue = o.clues[o.clues.length - 1] || '', r = await B.pack({ items: o.items, stubs: [], clue, dice: o.trip.dice, said: o.said }, { W, H, k: 1, make, rest: async () => {}, seed: 5 });
    o.items.forEach((q, i) => { const c = r.list.find((v) => v.id === `item${i}`).c, t = text(all(c.log)).map((v) => v.s).join(''); assert.ok(t.includes(q.name), `${sw} ${name} ${q.name}：${t}`); inside(c.log.flatMap((v) => v.sub || []), c.width, c.height, name); }); if (clue) { const c = r.list.find((v) => v.id === 'note0').c; assert.equal(text(all(c.log)).map((v) => v.s).join(''), clue); }
    const log = [], x = pen(W, H, log); if (o.said) { B.words(x, o.said, r.say, W); assert.equal(text(log).map((v) => v.s).join(''), o.said); } else B.sign(x, o.trip.date, o.trip.route, r.say, W, 3); inside(log, W, H, name); assert.ok(text(log).length); }
  const x = pen(300, 180, []), long = '第一句话在这里。'.repeat(60), q = T.whole(x, long, 160, 90, 20, 8); assert.ok(q.h <= 90.1); assert.match(q.L.join(''), /。$/); assert.deepEqual(T.whole(x, '上一段。\n\n下一段。', 200, 90, 14, 8).L, ['上一段。', '下一段。']);
});
test('站名按词断：不断成「失物招／领处」', () => {
  const x = pen(300, 180, []), cut = (s, w, h) => T.phrase(x, s, w, h, 40, 8).L; assert.deepEqual(cut('失物招领处', 150, 120), ['失物招领处']); assert.deepEqual(cut('旧雨伞', 60, 120), ['旧雨伞']); for (const w of [70, 90, 120, 200]) { const L = cut('旧城区第三失物招领处分部', w, 90); assert.equal(L.join(''), '旧城区第三失物招领处分部'); assert.ok(!L.some((v) => /[失招]$/.test(v)), L.join('／')); }
});
