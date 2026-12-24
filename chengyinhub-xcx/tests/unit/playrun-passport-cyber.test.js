'use strict';
// 城市那本照新定稿的几样：飞进来、连翻、哪几站盖章、票停在票夹现在的位置、减弱动态、掉帧才省
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PLAY = path.join(__dirname, '../../pages/playrun');
const DIR = path.join(PLAY, '../../subpackagePass/run-passport');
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

/* ---------- 每一面都有这个玩家的东西 ---------- */
const SAMPLES = require('../playrun/passport-samples.js'), STOP = require(path.join(DIR, 'city-stop.js')), BAG = require(path.join(DIR, 'city-bag.js'));
const { TOP } = require(path.join(DIR, 'hand.js'));
const pic = (url) => ({ url, width: 64, height: 40 });
// 记下画了什么：字和图各在哪个框里，画布套画布也算进去
function pen(w, h, log) {
  const c = { width: Math.round(w), height: Math.round(h), seen: [], lines: 0 }, stack = []; let m = [1, 0, 0, 1, 0, 0], font = 10, align = 'left';
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], by = (n) => { const [a, b, d, e, f, g] = m; m = [a * n[0] + d * n[1], b * n[0] + e * n[1], a * n[2] + d * n[3], b * n[2] + e * n[3], a * n[4] + d * n[5] + f, b * n[4] + e * n[5] + g]; };
  const wide = (s) => [...String(s)].reduce((v, ch) => v + (ch.charCodeAt(0) > 255 ? 1 : .6), 0), frame = (l, t, r, b) => { const P = [[l, t], [r, t], [l, b], [r, b]].map((p) => at(...p)), X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return { l: Math.min(...X), r: Math.max(...X), t: Math.min(...Y), b: Math.max(...Y) }; };
  const px = (u, v) => ({ data: new Uint8ClampedArray(u * v * 4) }), ramp = () => ({ addColorStop() {} });
  const x = { save: () => stack.push([m, align, font]), restore: () => { [m, align, font] = stack.pop(); }, setTransform: (...n) => { m = n; }, translate: (a, b) => by([1, 0, 0, 1, a, b]), scale: (a, b) => by([a, 0, 0, b, 0, 0]), rotate: (t) => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    get font() { return `${font}px x`; }, set font(v) { font = Number(/([\d.]+)px/.exec(v)[1]); }, set textAlign(v) { align = v; }, measureText: (s) => ({ width: wide(s) * font, actualBoundingBoxAscent: font * .8, actualBoundingBoxDescent: font * .1 }),
    getImageData: (a, b, u, v) => px(u, v), createImageData: px, createLinearGradient: ramp, createRadialGradient: ramp, stroke() { c.lines += 1; },
    fillText(s, a, b) { const n = wide(s) * font, l = align === 'center' ? a - n / 2 : align === 'right' ? a - n : a; c.seen.push({ text: String(s), size: font * Math.hypot(m[0], m[1]), ...frame(l, b - font / 2, l + n, b + font / 2) }); },
    drawImage(im, ...a) { const [X, Y, w1, h1] = a.length > 2 ? a.slice(-4) : [a[0], a[1], im.width, im.height], f = frame(X, Y, X + w1, Y + h1); if (im.url) c.seen.push({ image: im.url, ...f }); else c.seen.push({ from: im.name || 0, inner: im.words || im.seen.map((q) => q.text || q.image), lines: im.lines, ...f }); } };
  c.getContext = () => new Proxy(x, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { if (k === 'font' || k === 'textAlign') t[k] = v; return true; } });
  if (log) log.push(c); return c;
}
const flat = (c) => c.seen.flatMap((q) => (q.inner ? q.inner.flat(3) : [q.text || q.image])).filter(Boolean).map(String);
for (const name of SAMPLES.names) for (const got of [pic, () => null]) test(`各站 · ${name}${got === pic ? '' : '（图全取不到）'}：每一面有站名、有章、有图或刻线；站名只写一次，字不出边、不压图、不小`, async () => {
  for (const sw of [320, 390, 430]) {
    const Z = Kit.measure(sw, sw * 2.16), { W, H } = Z, o = SAMPLES.open(name, got), marks = new Set();
    for (const [i, p] of o.pages.entries()) for (const up of [true, false]) {
      const f = up ? p.up : p.down, c = pen(W, H), x = c.getContext('2d'), who = `${sw} 宽 第 ${i} 跨页 ${up ? '上' : '下'}`; await STOP.paintStop(x, Z, { ...f, up }, { seed: 3 + i, no: i * 4 + (up ? 0 : 2), date: o.trip.date, route: o.trip.route, make: (w, h) => pen(w, h), rest: async () => {}, k: 2, lamps: [[1, 1, 0], [0, 1, 1]] });
      const T = c.seen.filter((q) => q.text), pics = c.seen.filter((q) => q.inner && q.r - q.l > W * .38 && Math.abs((q.r - q.l) - (q.b - q.t)) > W * .02), all = flat(c).join('');
      if (!(f.wide && !up)) assert.equal(pics.length, f.stops.length, `${who} 少了图`);
      pics.forEach((q) => assert.ok(q.inner.length || q.lines, `${who} 图是空的`));
      if (!(f.wide && up)) f.stops.forEach((s) => { assert.equal(T.map((q) => q.text).join('').split(s.name).length - 1, f.stops.filter((v) => v.name === s.name).length, `${who} ${s.name}`); assert.ok(all.includes(s.time), `${who} 少了时刻`); });
      T.forEach((q) => { assert.ok(q.l >= W * .02 && q.r <= W * .985 && q.t >= 0 && q.b <= H, `${who} 「${q.text}」出边了`); assert.ok(q.size >= W * .0235 - .01, `${who} 「${q.text}」太小`); pics.forEach((r) => { const lean = (r.b - r.t) * .30, y = ((q.t + q.b) / 2 - r.t) / (r.b - r.t), cut = r.l > W * .3 ? r.l + lean * y - W * .012 : r.r - lean * y + W * .012; if (q.b > r.t && q.t < r.b) assert.ok(r.l > W * .3 ? q.r <= cut + 1 : q.l >= cut - 1, `${who} 「${q.text}」压在图上`); }); });
      marks.add(all);
    }
  }
});

test('没有图的几站：挨着的四站刻的是四种不同的线；同一种，站名不同花样也不同', async () => {
  const draw = async (name, no) => { const P = []; const make = (w, h) => { const c = pen(w, h), x = c.getContext('2d'); c.getContext = () => new Proxy(x, { get: (t, k) => (k === 'lineTo' || k === 'arc' || k === 'moveTo' ? (...a) => { if (P.length < 90000) P.push(`${k}${a.slice(0, 3).map((v) => v.toFixed(1))}`); } : t[k]), set: (t, k, v) => { t[k] = v; return true; } }); return c; }; await STOP.paintStop(pen(359, 220).getContext('2d'), { W: 359, H: 220 }, { stops: [{ name, time: '', image: null }], wide: true, up: true }, { seed: 1, no, make, rest: async () => {}, k: 2 }); return P.join(); };
  const L = await Promise.all([0, 1, 2, 3].map((i) => draw('旧书店', i))); assert.equal(new Set(L).size, 4);
  assert.notEqual(await draw('旧书店', 0), await draw('钟楼', 0)); assert.equal(await draw('钟楼', 2), await draw('钟楼', 2), '同一站每次一样');
});

test('走过的那条线：1 到 30 站都在框里，一站不漏，线从头走到最后一站（或它的图）', () => {
  for (let n = 1; n <= 30; n += 1) for (const image of [null, pic('x')]) {
    const names = Array.from({ length: n }, (_, i) => `第${i}个很长的站名`), b = { x: 12, y: -205, w: 334, h: 194 }, L = STOP.track(names, b, 359, image);
    assert.deepEqual(L.nodes.map((q) => q.name), names); L.path.forEach(([x, y]) => assert.ok(x >= b.x - .01 && x <= b.x + b.w + .01 && y >= b.y - .01 && y <= b.y + b.h + .01, `${n} 站，线出框了 ${x},${y}`));
    const [x, y] = L.path[L.path.length - 1]; if (image) { const { pic: p } = L; assert.ok(p.w > 20 && p.h > 14 && p.x >= b.x - 1 && p.x + p.w <= b.x + b.w + 1 && p.y + p.h <= b.y + b.h); assert.ok(x >= p.x - 1 && x <= p.x + p.w + 1 && y >= p.y && y <= p.y + p.h, `${n} 站，线头没落在图上`); } else if (n > 1) assert.deepEqual([x, y], [L.nodes[n - 1].x, L.nodes[n - 1].y]);
  }
});

const kinds = (list) => [...new Set(list.map((q) => q.id.replace(/-\d+$/, '')))];
const tally = (name, got = pic, more = {}) => { const o = { ...SAMPLES.open(name, got), ...more }, Z = Kit.measure(390, 844), stops = o.trip.stops.map((s, i) => ({ ...s, image: got(`${i}`) })); return { Z, o, ...BAG.layout({ trip: o.trip, stops, walk: o.trip.stops, items: o.items, clues: o.clues, said: o.said }, Z, 5) }; };
test('清点：上页是东西，一件不漏、最多 12 件；没有东西放车票，连图也没有就把一路的章盖满；下页一直有东西；都不出边、不叠', () => {
  for (const name of SAMPLES.names) for (const got of [pic, () => null]) {
    const { list, o, Z } = tally(name, got), up = list.filter((q) => q.up), down = list.filter((q) => !q.up); assert.ok(up.length && down.length, `${name} 有一面是空的`);
    assert.deepEqual(kinds(up), [o.items.length ? 'item' : 'stop']); assert.equal(up.length, o.items.length || o.trip.stops.length, name); assert.equal(kinds(down).includes('said'), !!o.said); assert.equal(kinds(down).includes('clue'), !!o.clues.length); assert.equal(down.filter((q) => /^die/.test(q.id)).length, o.trip.dice.length);
    list.forEach((q) => assert.ok(q.x >= 0 && q.x + q.w <= Z.W && q.y >= 0 && q.y + q.h <= Z.H, `${name} ${q.id} 出边了`));
    for (const L of [up, down]) L.forEach((a, i) => L.slice(i + 1).forEach((b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y), round = /^(die|stop)/.test(a.id) && /^(die|stop)/.test(b.id); assert.ok(w <= 1 || h <= 1 || (round && Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) > a.w * .8), `${name} ${a.id} 和 ${b.id} 叠了`); }));
  }
  const many = tally('全有', pic, { items: Array.from({ length: 20 }, (_, i) => ({ id: i, name: `东西${i}`, image: null })) }); assert.equal(many.list.filter((q) => q.up).length, 12);
  const none = tally('最空'); const bare = BAG.layout({ trip: { ...none.o.trip, dice: [] }, stops: [], walk: none.o.trip.stops }, none.Z, 5).list; assert.ok(bare.some((q) => q.up) && bare.some((q) => !q.up), '骰子也没有，下页还得有东西');
});
test('清点：没图的把整个名字印成签；那句话和线索一个字不少', () => {
  const D = 2, text = (q) => { const c = q.paint((w, h) => pen(w, h), D, false); return flat(c).join(''); };
  tally('最长', () => null).list.filter((q) => /^item/.test(q.id)).forEach((q) => assert.equal(text(q), q.name));
const { list, o } = tally('最长', () => null); for (const [id, t] of [['said', o.said], ['clue', o.clues[o.clues.length - 1]]]) assert.equal(text(list.find((v) => v.id === id)), t);
});

const stay = (b, s) => b.shot({ a: 7, low: s, leaves: s ? [{ i: s - 1, t: TOP, k: 0, tw: 0, rest: true }] : [], cast: [0, 1, 0], shade: [0, 1, 0], clock: 9000 });
test('前面几页：备、换、放都对，图迟到了再叫一次画的是新的；走了全还；最空的那本也从头演到尾', async () => {
  for (const name of SAMPLES.names) {
    const { b, n, made } = await book({ ...SAMPLES.open(name, () => image), stops: undefined }), K = SAMPLES.open(name).pages.length; assert.equal(b.sheets, K);
    for (let s = 0; s <= K + 1; s += 1) { const d = n.draw; stay(b, s); assert.ok(n.draw > d); }
    for (const k of ['pass', 'press', 'tally']) for (let t = 0; t < T[k].ms; t += 130) { const d = n.draw; b.scene(k, t); assert.ok(n.draw > d, `${name} ${k} ${t}`); }
    const live = () => n.tex - n.freed, had = live(); for (let i = 0; i < K; i += 1) b.drop(i); assert.equal(live(), had - K); b.drop(0); b.drop(99); assert.equal(live(), had - K);
    if (K) { await b.load(0); await b.load(0); assert.equal(live(), had - K + 1, '新的换掉旧的'); } assert.ok(made.every((c) => c.width === 1), `${name} 画布没收`);
    b.off(); assert.equal(n.freed, n.tex, name); await b.load(0); assert.equal(n.freed, n.tex);
  }
});
test('备到一半关掉：画布和显存都不留', async () => {
  let slow = false, go = []; const { b, n, made } = await book({ ...SAMPLES.open('九站', () => image), stops: undefined, rest: () => (slow ? new Promise((r) => { go.push(r); }) : Promise.resolve()) });
  slow = true; const real = Date.now; let clock = real(); Date.now = () => { clock += 20; return clock; };
  try { const job = b.load(1).catch(() => 'stop'); for (let i = 0; i < 3; i += 1) { await new Promise((r) => { setImmediate(r); }); go.splice(0).forEach((f) => f()); } await new Promise((r) => { setImmediate(r); }); b.off(); slow = false; go.splice(0).forEach((f) => f()); await job; } finally { Date.now = real; }
  assert.equal(n.freed, n.tex); assert.ok(made.every((c) => c.width === 1));
});
test('连翻几张：几张都从头翻到尾一样长，一张都没有就直接是照片那一页', () => {
  for (let n = 1; n <= 12; n += 1) { const L = C.flips(n); assert.equal(L.length, n); assert.equal(Math.max(...L.map(([a, d]) => a + d)), END); if (n > 1) assert.equal(L[0][0], FIRST[0]); L.slice(1).forEach(([a, d], i) => assert.ok(a > L[i][0] && a + d > L[i][0] + L[i][1])); }
  assert.deepEqual(C.flips(0), []); const f = M.unfold(T.pass.cover[1] - 1, () => ({ sweep: 0, shine: 0, flow: 0 }), [1, .5], []); assert.deepEqual([f.low, f.leaves, f.blank], [0, [], false]);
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
