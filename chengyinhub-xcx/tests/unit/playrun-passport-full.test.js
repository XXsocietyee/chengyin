'use strict';
// 护照每一页都有内容：排页、取图、备页、从头翻到尾
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../subpackagePass/run-passport');
const M = require(path.join(DIR, 'lib/model.js'));
const S = require('../playrun/passport-samples.js');
const { createStock, MOST } = require(path.join(DIR, 'stock.js'));
const { createHand, TOP } = require(path.join(DIR, 'hand.js'));
const { createPics } = require(path.join(DIR, 'pics.js'));
const { paint } = require(path.join(DIR, 'page.js'));
const { stuff } = require(path.join(DIR, 'share.js'));
const { skin } = require('../../pages/playrun/skins/index.js');
const Kit = require(path.join(DIR, 'kit.js'));

const beat = () => new Promise((r) => { setImmediate(r); });
const im = (u) => ({ url: u, width: 40, height: 30 });

test('排页：0 到 30 站，一站不漏、先后不乱、没有一面是空的', () => {
  for (let n = 0; n <= 30; n += 1) {
    const all = Array.from({ length: n }, (_, i) => ({ name: `${i}` })), P = M.spreads(all), F = P.flatMap((p) => [p.up, p.down]);
    assert.ok(F.every((f) => f.stops.length >= 1 && f.stops.length <= 2), `${n} 站有空的面`);
    assert.deepEqual([...new Set(F.flatMap((f) => f.stops))], all, `${n} 站`);
    if (n <= 8) { assert.ok(F.every((f) => f.stops.length === 1)); assert.equal(P.length, Math.ceil(n / 2)); assert.deepEqual(P.map((p) => p.up.wide), P.map((_, i) => i === 0 && n % 2 === 1)); } else {
      const one = 4 * Math.ceil(n / 4) - n;
      assert.equal(F.length, 2 * Math.ceil(n / 4)); assert.deepEqual(F.map((f) => f.stops.length), F.map((_, i) => (i < one ? 1 : 2)), '装不满的放最前');
      assert.ok(F.every((f) => !f.wide));
    }
  }
});

test('几点到的：毫秒数、带时刻的字都认，没有就不写；图从玩家拍的往后找', () => {
  const { run } = S.sample('全有'), node = (more) => ({ name: '1 · 旧书店', done: true, ...more });
  const time = (doneAt) => M.passport(run, { nodes: [node({ doneAt })] }).stops[0].time;
  assert.deepEqual([time(Date.UTC(2026, 11, 23, 16, 5)), time('2026-12-23 14:05:09'), time(null), time(0), time('x')], ['00:05', '14:05', '', '', '']);
  const play = { cover: 'cover', nodes: [node({ picUrl: 'own', imgUrl: 'site', chapterImg: 'chapter' })] }, trip = M.passport(run, play), pic = (...ok) => { const { image, mine } = M.contents({ ...trip, stops: [trip.stops[0], trip.stops[0]] }, (u) => (ok.includes(u) ? u : null)).pages[0].up.stops[0]; return [image, mine]; };
  assert.deepEqual([pic('own', 'site', 'cover'), pic('site', 'cover'), pic('chapter', 'cover'), pic('cover'), pic()], [['own', true], ['site', false], ['chapter', false], ['cover', false], [null, false]]);
});

test('背包：没名字没图的不要，15 件全保留且每跨页最多 12 件；线索只收字；故事页没给也能开', () => {
  const { run } = S.sample('全有'), bag = { items: [{ id: 1 }, null, ...Array.from({ length: 15 }, (_, i) => ({ id: i, name: `东西${i}` }))], clues: ['甲', '', { text: '没解开', open: false }, '乙'] };
  const t = M.passport(run, { bag, nodes: [] }); assert.equal(t.items.length, 15); assert.deepEqual(t.clues, ['甲', '乙']);
  const book = M.contents(t), pages = book.tail.filter((p) => p.kind === 'bag').map((p) => p.up.data.items).concat([book.items]);
  assert.ok(pages.every((items) => items.length > 0 && items.length <= 12));
  assert.deepEqual(pages.flat().map((q) => q.id), Array.from({ length: 15 }, (_, i) => i));
  const none = M.passport(run, null); assert.deepEqual([none.items, none.clues, none.photos], [[], [], []]); assert.ok(M.contents(none).line.names.length);
});

test('迟到的图补进原来那几个对象，说得出换了哪几个跨页', () => {
  const { trip } = S.sample('九站'), o = M.contents(trip), kept = o.pages[2].up.stops[0]; assert.equal(kept.image, null);
  assert.deepEqual(M.late(o, trip, (u) => (u === trip.stops[4].pics[0].url ? 'x' : null)), [2]);
  assert.equal(o.pages[2].up.stops.some((s) => s.image === 'x'), true); assert.equal(o.pages[2].up.stops[0], kept);
  assert.deepEqual(M.late(o, trip, (u) => (u === trip.stops[4].pics[0].url ? 'x' : null)), [], '没换的不说');
});

test('线索好几段：接成一段，太长的截在整句；一句就太长才截字', () => {
  const { run } = S.sample('全有'), one = (c) => M.passport(run, { nodes: [], bag: { clues: [c] } }).clues[0], long = '雨'.repeat(40);
  assert.deepEqual([one('甲\n\n乙。\n丙'), one(`${long}。${long}。`), [...one('雨'.repeat(90))].length], ['甲。乙。丙', `${long}。`, 60]); assert.match(one('雨'.repeat(90)), /…$/);
});

/* ---------- 平页：每一面都看得见东西 ---------- */
// 记下画了什么：字的左右上下、图的框
function pen() {
  const seen = [], stack = []; let m = [1, 0, 0, 1, 0, 0], font = 10, align = 'left', path_ = 0;
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], by = (n) => { const [a, b, c, d, e, f] = m; m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f]; };
  const x = { seen, save: () => stack.push([m, align]), restore: () => { [m, align] = stack.pop(); }, translate: (a, b) => by([1, 0, 0, 1, a, b]), scale: (a, b) => by([a, 0, 0, b, 0, 0]), rotate: (t) => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    set font(v) { font = Number(/([\d.]+)px/.exec(v)[1]); }, set textAlign(v) { align = v; }, measureText: (s) => ({ width: [...String(s)].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 1 : 0.56), 0) * font }),
    fillText(s, a, b) { const w = x.measureText(s).width, l = align === 'center' ? a - w / 2 : align === 'right' ? a - w : a, [p, q] = at(l, b), [r, t] = at(l + w, b); seen.push({ text: String(s), size: font, l: Math.min(p, r), r: Math.max(p, r), t: Math.min(q, t) - font / 2, b: Math.max(q, t) + font / 2 }); },
    drawImage(i, ...a) { const [X, Y, w, h] = a.slice(-4), [l, t] = at(X, Y), [r, b] = at(X + w, Y + h); seen.push({ image: i, l, t, r, b }); }, beginPath() { path_ = 0; }, arc() { path_ += 1; }, fill() { if (path_) seen.push({ dot: 1 }); }, stroke() { if (path_) seen.push({ ring: 1 }); } };
  return new Proxy(x, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { if (k === 'font' || k === 'textAlign') t[k] = v; return true; } });
}
const DICE = stuff(skin('paper', 'default'));
const drawn = (name, W, got) => {
  const o = S.open(name, got), w = Math.floor(W * 0.92), h = Math.round(w / 1.63);
  return M.faces([o.trip], [o]).slice(2).map((f) => { const x = pen(); paint(x, { w, h }, f, im('seal'), o.photos, DICE); return { f, seen: x.seen, w, h, o }; });
};
for (const name of S.names) for (const got of [im, () => null]) test(`平页 · ${name}${got === im ? '' : '（图全取不到）'}：每一面都有字或图；字不出边、不压图、不小`, () => {
  for (const W of [320, 390, 430]) for (const { f, seen, w, h, o } of drawn(name, W, got)) {
    const T = seen.filter((s) => s.text), I = seen.filter((s) => s.image && s.image.url !== 'seal'), who = `${W} 宽 ${f.kind}`;
    assert.ok(T.length + I.length + (f.page && f.page.kind === 'blank' ? seen.filter((s) => s.ring).length : 0), `${who} 是空的`);
    T.forEach((s) => { assert.ok(s.l >= -0.5 && s.r <= w + 0.5 && s.t >= -0.5 && s.b <= h + 0.5, `${who} 「${s.text}」出边了 ${JSON.stringify(s)} ${w}×${h}`); if (f.kind !== 'stop' && f.kind !== 'tail') assert.ok(s.size >= w * 0.028 - 0.51 || s.text.length > 8, `${who} 「${s.text}」太小 ${s.size}`); if (!(f.page && f.page.kind === 'card')) I.forEach((q) => assert.ok(s.r <= q.l + 0.5 || s.l >= q.r - 0.5 || s.b <= q.t + 1 || s.t >= q.b - 1, `${who} 「${s.text}」压在图上`)); });
    if (f.kind === 'stop') { const all = T.map((s) => s.text).join(''); f.page.stops.forEach((s) => { if (!(f.page.wide && f.top)) assert.ok([...s.name].every((c) => all.includes(c)) && all.includes(s.time), `${who} 少了 ${s.name}`); if (!(f.page.wide && f.top) && new Set(f.page.stops.map((q) => q.name)).size === f.page.stops.length) assert.equal(all.split(s.name).length, 2, `${who} 站名写了两遍`); }); }
    if (f.kind === 'items' && o.items.length) o.items.forEach((q) => assert.ok(T.map((s) => s.text).join('').includes(q.name), `少了 ${q.name}`));
    if (f.kind === 'items') assert.ok(!T.some((s) => /^\+\d/.test(s.text)));
    if (f.kind === 'end') { const all = T.map((s) => s.text).join(''); if (o.said) assert.ok(all.includes(o.said)); if (o.clues.length) assert.ok(all.includes(o.clues[o.clues.length - 1])); }
    if (f.kind === 'up' && !o.photos.length) { const all = T.map((s) => s.text).join(''); o.line.names.forEach((s) => assert.ok(all.includes(s), `线上少了 ${s}`)); }
  }
});

test('没有图的站，花纹各不一样；没东西也没图，清点那面盖满这一路的章，不再印一遍线', () => {
  const { trip } = S.sample('全无'), o = M.contents(trip), F = M.faces([trip], [o]).slice(2), rec = (f) => { const x = pen(), seen = []; const p = new Proxy(x, { get: (t, k) => (k === 'lineTo' ? (a, b) => seen.push([a | 0, b | 0]) : t[k]), set: (t, k, v) => { t[k] = v; return true; } }); paint(p, { w: 360, h: 220 }, f, null, [], DICE); return [JSON.stringify(seen), x.seen.filter((s) => s.text).map((s) => s.text).join('')]; };
  const all = F.filter((f) => f.kind === 'stop').map((f) => rec(f)[0]); assert.equal(new Set(all).size, all.length);
  const [lines, words] = rec(F.find((f) => f.kind === 'items')); assert.equal(lines, '[]'); trip.stops.forEach((s) => assert.ok([...s.name].every((c) => words.includes(c))));
});

/* ---------- 备页 ---------- */
function rig(sheets, slow = 0) {
  const live = new Set(), log = { peak: 0, load: [], drop: [] };
  return { live, log, sheets, async load(i) { log.load.push(i); for (let k = 0; k < slow; k += 1) await beat(); log.peak = Math.max(log.peak, live.size + 1); live.add(i); }, drop(i) { log.drop.push(i); live.delete(i); } };
}
test('只备翻得到的，同时不超过 4 张，换画的时候也算上；没有前面几页的书一次都不叫', async () => {
  const b = rig(9), s = createStock(b), sit = async (at, d) => { for (let i = 0; i < 12; i += 1) { s.tick(at, d); await beat(); } };
  await sit(9, -1); assert.deepEqual([...b.live].sort(), [7, 8]); assert.deepEqual(b.log.drop.slice(0, 7), [0, 1, 2, 3, 4, 5, 6], '开场用的先放');
  for (let at = 8; at >= 0; at -= 1) { await sit(at, -1); for (const i of [at - 1, at, at + 1]) if (i >= 0 && i < 9) assert.ok(s.ready(i), `停在 ${at}，${i} 没备`); assert.ok(b.live.size <= MOST); }
  for (let at = 1; at <= 10; at += 1) await sit(at, 1);
  await sit(4, 1); s.stale(4); await sit(4, 1); assert.equal(b.log.load.pop() !== undefined && b.log.load.includes(4), true); assert.ok(b.log.peak <= MOST && s.peak <= MOST, `${b.log.peak}`);
  const none = rig(0); createStock(none).tick(0, 1); await beat(); assert.deepEqual(none.log.load, []);
});
test('画坏了再试两回，不一直试；走了以后不再叫', async () => {
  let n = 0; const s = createStock({ sheets: 1, load: async () => { n += 1; throw new Error('x'); }, drop() {} }); for (let i = 0; i < 20; i += 1) { s.tick(1, -1); await beat(); } assert.deepEqual([n, s.ready(0)], [3, false]);
  s.stale(0); s.off(); s.tick(1, -1); await beat(); assert.equal(n, 3);
});

/* ---------- 手翻 ---------- */
const Z = Kit.measure(390, 844), F = Kit.fit(Z, Kit.FOOT);
for (const n of [0, 1, 4, 9]) for (const still of [false, true]) test(`前面 ${n} 张${still ? '，减弱动态' : ''}：从尾翻到头、从头翻到尾，每一格要画的都备好了，画面不跳`, async () => {
  const b = rig(n, 2), s = createStock(b), h = createHand({ Z, F, n, still, land() {}, ready: s.ready });
  const see = () => { const p = h.pose(), rest = p.leaves.filter((l) => l.rest), need = [p.low, ...p.leaves.flatMap((l) => (l.rest ? [l.i + 1] : [l.i, l.i + 1])), ...(rest.length ? [] : [0])]; need.filter((i) => i < n).forEach((i) => assert.ok(s.ready(i), `第 ${i} 张没备好就要画`)); assert.ok(rest.length <= 1); };
  const wait = async (ok) => { for (let i = 0; i < 900; i += 1) { if (!h.busy) s.tick(h.at, h.side); await beat(); h.frame(16); if (h.at !== n || s.ready(n - 1)) see(); if (ok() && !h.busy) return; } assert.fail(`停在 ${h.at}`); };
  assert.equal(h.at, n);
  for (let k = n - 1; k >= 0; k -= 1) { h.go(-1); await wait(() => h.at === k); }
  h.go(-1); h.frame(16); assert.equal(h.at, 0, '到头了'); await wait(() => true);
  for (let k = 1; k <= n + 1; k += 1) { h.go(1); await wait(() => h.at === k); }
  h.go(1); await wait(() => true); assert.equal(h.at, n + 1); assert.ok(b.log.peak <= MOST);
});

test('没备好先不翻，记着这一下，好了自己翻；手拖也一样', async () => {
  let ok = false; const h = createHand({ Z, F, n: 2, land() {}, ready: (i) => i >= 2 || ok }), run = (ms) => { for (let t = 0; t < ms; t += 16) h.frame(16); };
  h.go(-1); run(500); assert.deepEqual([h.at, h.owed], [2, -1]); ok = true; run(1200); assert.deepEqual([h.at, h.owed, h.busy], [1, 0, false]);
  ok = false; const y = 422 + F.open[1]; h.down(200, y - 120, 0); h.move(200, y - 60, 100); run(100); h.up(y - 60, 200); run(600); assert.equal(h.at, 1); ok = true; run(1200); assert.equal(h.at, 0);
});

for (const from of [0, 1, 3, 4]) test(`停在第 ${from} 页按「回到票夹」：不翻到别处，马上就地合上；半空的那张先落完，露出来的都备好了`, async () => {
  const n = 4, b = rig(n), s = createStock(b), h = createHand({ Z, F, n, land() {}, ready: s.ready }), sit = async () => { for (let i = 0; i < 12; i += 1) { s.tick(h.at, h.side); await beat(); } };
  await sit(); while (h.at > from) { h.go(-1); for (let t = 0; t < 900; t += 16) h.frame(16); await sit(); }
  let left = 0; h.leave(() => { left += 1; }); assert.deepEqual([left, h.at], [1, from]); if (from < n) { h.go(1); h.frame(16); assert.equal(h.busy, true); }
  let t = 0; left = false; h.leave(() => { left = true; }); const to = h.at;
  while (!left && t < 2000) { h.frame(16); t += 16; const p = h.pose(); [p.low, ...p.leaves.flatMap((l) => (l.rest ? [l.i + 1] : [l.i, l.i + 1]))].filter((i) => i < n).forEach((i) => assert.ok(s.ready(i), `${t} 毫秒，第 ${i} 张没备`)); }
  assert.ok(left && t < 1000, `${t}`); assert.equal(h.at, to); const { leaves, low } = h.pose(); assert.deepEqual([leaves.map((l) => l.i), low], [to ? [to - 1] : [], to]); if (to) assert.ok(leaves[0].t > TOP - 1);
});

/* ---------- 取图 ---------- */
test('取图：缩小以后原图马上放，一次最多两张；前一张取不到用后一张；走了全收', async () => {
  const imgs = [], cans = []; let open = 0, most = 0, more = 0;
  const canvas = { createImage: () => { const q = { width: 4000, height: 3000, u: '', get src() { return this.u; }, set src(v) { if (v && !this.u) { open += 1; most = Math.max(most, open); setImmediate(() => (/bad/.test(v) ? this.onerror() : this.onload())); } else if (!v && this.u) open -= 1; this.u = v; } }; imgs.push(q); return q; } };
  const make = (w, h) => { const c = { width: w, height: h, getContext: () => ({ drawImage(im) { c.ink = !/blank/.test(im.u) && im.ink !== false; }, getImageData: (x, y, u, v) => ({ data: new Uint8ClampedArray(u * v * 4).fill(c.ink ? 255 : 0) }) }) }; cans.push(c); return c; };
  const p = createPics({ canvas, make, rest: beat, more: () => { more += 1; } });
  await Promise.all([p.want(['bad1', 'b']), p.want(['a', 'c']), p.want(['b']), p.want(['d'], 320), p.want(['bad1', 'bad2'])]);
  assert.deepEqual([!!p.get('b'), !!p.get('a'), p.get('c'), p.get('bad2'), p.done], [true, true, null, null, true]); assert.equal(most, 2); assert.equal(open, 0, '原图没放'); assert.ok(more >= 3);
  assert.deepEqual([p.get('a').width, p.get('a').height, p.get('d').width], [640, 480, 320]);
  const { warn } = console, said = []; console.warn = (s) => said.push(s); try { await p.want(['blank1', 'e']); await p.want(['blank2']); } finally { console.warn = warn; } assert.deepEqual([p.get('blank1'), !!p.get('e'), p.get('blank2'), open], [null, true, null, 0], '空的用后一张，都没有就当没取到'); assert.equal(said.length, 2); assert.doesNotMatch(said.join(), /blank/);
  p.off(); assert.ok(cans.every((c) => c.width === 1)); assert.equal(p.get('a'), null); await p.want(['z']); assert.equal(imgs.some((q) => q.src), false);
});

test('护照在 subpackagePass：lib 里的副本和掷骰分包的原件一个字节都不差，只有指到主包的那几条路径跟着位置改', () => {
  const fs = require('node:fs'), X = path.resolve(__dirname, '../..'), LIB = path.join(DIR, 'lib'), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((q) => (q.isDirectory() ? walk(path.join(d, q.name)) : [path.join(d, q.name)]));
  const OWN = ['any.js', 'any-look.js', 'any-page.js', 'card.js'], FROM = { 'model.js': 'components/run-passport/model.js', 'wallet.js': 'story/wallet.js' }; // OWN 是护照自己的，掷骰分包里没有
  const files = walk(LIB).map((f) => path.relative(LIB, f)).filter((f) => !OWN.includes(f)); assert.equal(files.length, 13);
  // core/assets.js 只带取图那半（写字那半会牵出 q-kit/pen.js），逐句比在 gen-shared-copies.test.js
  files.filter((f) => f !== path.join('core', 'assets.js')).forEach((f) => {
    const from = path.join(X, 'pages/playrun', FROM[f] || f), to = path.join(LIB, f);
    // 原件里指到主包的路径，换成从副本那里走
    const want = fs.readFileSync(from, 'utf8').replace(/require\('(\.\.?\/[^']+)'\)/g, (all, p) => { const at = path.resolve(path.dirname(from), p); return at.startsWith(path.join(X, 'utils')) ? `require('${path.relative(path.dirname(to), at)}')` : all; });
    assert.equal(fs.readFileSync(to, 'utf8').replace(/^(\/\/|\/\*)[^\n]*gen-shared-copies[^\n]*\n/, ''), want, `${f}：改了一边，跑 node scripts/gen-shared-copies.js --write`);
  });
});
test('护照自己的文件不去别的分包拿东西；颜色和掷骰分包的一样', () => {
  const fs = require('node:fs'), X = path.resolve(__dirname, '../..'), all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((q) => (q.isDirectory() ? all(path.join(d, q.name)) : /\.(js|wxss|json)$/.test(q.name) ? [path.join(d, q.name)] : []));
  all(DIR).forEach((f) => [...fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:require\('|@import ")(\.[^'"]+)/g)].forEach(([, p]) => { const at = path.resolve(path.dirname(f), p); assert.ok(fs.existsSync(at), `${f} → ${p}`); assert.ok(at.startsWith(path.join(X, 'subpackagePass') + path.sep) || at.startsWith(path.join(X, 'utils') + path.sep), `${path.relative(X, f)} 引了 ${p}`); }));
  const mine = require(path.join(DIR, 'skin.js')), base = require('../../pages/playrun/skins/index.js');
  for (const l of ['stardust', 'paper', 'survival', 'cyber', 'x']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) { const a = mine.skin(l, p), b = base.skin(l, p); ['look', 'pal', 'acc', 'acc2', 'die'].forEach((k) => assert.deepEqual(a[k], b[k], `${l} ${p} ${k}`)); assert.deepEqual(mine.rgb(a.acc), base.rgb(b.acc)); }
});

test('没下完先是两面空纸，不是空屏；等着备的时候不露，也不催；四套纸色和护照自己的一样；护照抛的错总控认得出', () => {
  const fs = require('node:fs'), at = path.resolve(__dirname, '../../pages/playrun/components/run-stage'), read = (n) => fs.readFileSync(path.join(at, n), 'utf8'), json = JSON.parse(read('index.json')), css = read('index.wxss'), js = read('index.js'), { blank } = require(path.join(DIR, 'skins/passport.js'));
  assert.deepEqual([json.usingComponents['run-passport'], json.componentPlaceholder['run-passport']], ['/subpackagePass/run-passport/index', 'view']); assert.match(read('index.wxml'), /<run-passport [^>]*class="rs__book rs__book--\{\{d\['run-passport'\]\.wait \|\| !bookReady \? 'off' : look\}\}"/);
  assert.match(css, /\.rs__book \{[^}]*width: 92%; height: \d+rpx/); assert.match(css, /\.rs__book--off \{ opacity: 0/); assert.match(css, /\.rs__book--stardust \{ background: transparent;/, '星尘等第一帧，底下留着星空'); Object.entries(blank).filter(([k]) => k !== 'stardust').forEach(([k, [a, b]]) => assert.ok(css.includes(`.rs__book--${k} { background: linear-gradient(${a} 50%, ${b} 50%); }`), k));
  assert.match(fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'), /virtualHost: true/, '真组件自成一层的话，空纸会垫在它底下'); assert.match(js, /filter\(\(p\) => !p\.data\.wait\)/);
  const re = new RegExp(/const m = \/(.+)\/\.exec/.exec(js)[1]); assert.equal(re.exec('at subpackagePass/run-passport/index.js:9')[1], 'run-passport'); assert.equal(re.exec('at pages/playrun/components/run-duel/index.js:9')[1], 'run-duel');
});

/* ---------- 盖章后面的几页、自己划、就地合上 ---------- */
test('页序：各站、盖章、得到的、数、路线卡、清点；没读到的整个不要；一半没有另一半占满；放不下再开一个跨页', () => {
  const kinds = (name, got = im) => S.open(name, got).tail.map((p) => p.kind), flat = (name) => { const o = S.open(name, im); return M.faces([o.trip], [o]).slice(2).map((f) => (f.page && f.page.kind) || f.kind); };
  assert.deepEqual(kinds('全有'), ['got', 'sum', 'card']); assert.deepEqual(kinds('全有', () => null), ['got', 'sum'], '图取不到就没有路线卡'); assert.deepEqual(kinds('没拍'), ['sum']); assert.deepEqual(kinds('全无'), []); assert.deepEqual(kinds('最长'), ['got', 'got', 'sum', 'card']);
  assert.deepEqual(flat('全有').slice(-10), ['up', 'down', 'got', 'got', 'sum', 'sum', 'card', 'card', 'items', 'end']);
  const [a, b] = S.open('最长', im).tail; assert.deepEqual([a.up.data.badges.length, a.down.data.rewards.length, b.up.data.badges.length, b.down.data.rewards.length], [6, 4, 2, 2]); assert.deepEqual([b.up.data.badgeGot, b.up.data.badgeTotal], [8, null]);
  const { run } = S.sample('全有'), sum = (q) => M.contents(M.passport(run, { nodes: [], sum: q })).tail[0];
  assert.equal(sum(null), undefined); assert.equal(sum({ steps: 9, hp: 3 }), undefined, '距离和用时都没有'); assert.equal(sum({ km: 0, minutes: 0 }), undefined); const w = sum({ km: 2 }); assert.deepEqual([w.up.side, w.down.side], ['wide', 'wide']); const p = sum({ km: 2, hp: 0, luck: null, best: 'x' }); assert.deepEqual([p.up.side, p.down.side, p.up.data], ['up', 'down', { km: 2, hp: 0 }]);
  const one = M.contents(M.passport(run, { nodes: [], got: { badges: [], rewards: [{ name: '热饮券', kind: 'x' }, { kind: 'card' }] } })).tail; assert.deepEqual([one.length, one[0].up.side, one[0].up.data.rewards], [1, 'wide', [{ name: '热饮券', kind: 'item', taken: false }]]);
});
test('路线卡迟到：没翻过盖章就补上，翻过去了不插', () => {
  const { trip } = S.sample('全有'), url = trip.card.url, a = M.contents(trip), b = M.contents(trip), got = (u) => (u === url ? im(u) : null); M.late(a, trip, got, false); assert.deepEqual(a.tail.map((p) => p.kind), ['got', 'sum']); M.late(b, trip, got, true); assert.deepEqual(b.tail.map((p) => p.kind), ['got', 'sum', 'card']); assert.equal(b.card.image.url, url); M.late(b, trip, got, true); assert.equal(b.tail.length, 3);
});
const M2 = 3, trip2 = (more = {}) => { const b = rig(4), s = createStock(b, () => {}, () => M2), log = { out: 0, land: 0 }, h = createHand({ Z, F, n: 4, m: M2, land() { log.land += 1; }, out() { log.out += 1; }, ready: s.ready, ...more }), run = async (ms) => { for (let t = 0; t < ms; t += 16) { h.frame(16); if (!h.busy && !h.held) s.tick(h.at, h.side); await beat(); } };
  const mid = 422 + F.open[1], drag = async (a, z) => { h.down(200, mid + a, 0); for (let i = 1; i <= 10; i += 1) { h.move(200, mid + a + (z - a) * i / 10, i * 16); await run(16); } h.up(mid + z, 160); await run(1000); }; return { b, s, h, log, run, drag, mid }; };
test('自己划：从盖章一页页往上划到清点，再划回第一站；显卡里同时不超过 4 张；最后一页再往上划就是合上，点一下不是', async () => {
  const { h, log, run, drag, s, mid } = trip2(); await run(300); assert.deepEqual([h.at, h.end], [4, 8]);
  for (let i = 5; i <= 8; i += 1) { await drag(150, -120); assert.equal(h.at, i); } assert.equal(log.out, 0);
  h.down(200, mid + 100, 0); h.up(mid + 100, 40); await run(900); assert.deepEqual([h.at, log.out], [8, 0]); await drag(150, 120); assert.equal(log.out, 0, '只划了一点'); await drag(150, -60); assert.deepEqual([h.at, log.out], [8, 1]);
  for (let i = 7; i >= 0; i -= 1) { await drag(-150, 120); assert.equal(h.at, i); } assert.ok(s.peak <= MOST);
});
test('减弱动态也能划、能合上；路线卡到了多一页', async () => {
  const { h, log, run, drag } = trip2({ still: true }); await run(300); h.grow(); assert.equal(h.end, 9); for (let i = 5; i <= 9; i += 1) { h.go(1); await run(100); } assert.equal(h.at, 9); await drag(150, -60); assert.equal(log.out, 1); assert.equal(h.peek(), false, '不掀');
});
test('纸角掀一下：只有下页的外角起来，自己落回去；手一碰马上放下，这一下照样能翻', async () => {
  for (const stiff of [false, true]) {
    const { h, log, run, mid } = trip2({ stiff }); await run(300); const was = log.land; assert.equal(h.peek(), true); await run(300); const p = h.pose(), l = p.leaves.find((q) => q.i === 4); assert.ok(p.glow > 0 && p.glow < 1); assert.ok(l && l.k > 0 && Math.abs(l.t) < .1 && l.tw === 1, JSON.stringify(l)); assert.equal(h.at, 4); await run(1100); assert.deepEqual([h.busy, h.at, log.land, h.pose().glow], [false, 4, was, undefined]);
    h.peek(); await run(200); h.down(200, mid + 100, 0); h.up(mid + 100, 30); await run(1000); assert.deepEqual([h.at, h.busy], [5, false]);
  }
});

/* ---------- 走到一半、点照片 ---------- */
test('走到一半：没有编号、骰子也给书；翻开在最近走过的那一站；没走到的只有空章圈，数对得上，站名一个字不露；没有盖章、结局那句、路线卡', () => {
  const { run, play, trip } = S.sample('半路'); assert.equal(run.card, null); assert.deepEqual([trip.open, trip.dice, trip.done, trip.total, trip.date], [true, [], 4, 7, '2026.12.23']); assert.equal(M.passport(run, { ...play, open: false }), null, '没说走到一半，没走完的还是没有');
  const o = M.contents(M.passport(run, { ...play, ending: '不该看见', card: { url: 'x' } }), im); assert.deepEqual([o.pages.length, o.here.up.stops[0].name, o.here.down.stops[0].name, o.said, o.card, o.photos], [1, '老邮局', '钟楼', '', null, undefined]); assert.deepEqual(o.tail.map((p) => [p.up.kind, p.up.data.n]), [['blank', 3], ['sum', undefined]]);
  assert.ok(!['河边长椅', '唱片行', '末班车站', '不该看见'].some((s) => JSON.stringify([o, trip]).includes(s)));
  for (let n = 0; n <= 9; n += 1) { const c = M.contents({ ...trip, stops: Array.from({ length: n }, () => trip.stops[0]), total: 9 }), all = [...c.pages, c.here, ...c.tail]; assert.ok(c.here); if (n) assert.equal(new Set(c.here.down.stops).size > 0, true); assert.equal(all.filter((p) => p.up.kind === 'blank').reduce((v, p) => v + p.up.data.n, 0), 9 - n); }
  const free = M.contents({ ...trip, total: null }); assert.equal(free.tail.some((p) => p.up.kind === 'blank'), false, '自由探索没有总数');
  assert.deepEqual(M.faces([trip], [o]).slice(2).map((f) => (f.page && f.page.kind) || f.kind), ['stop', 'stop', 'stop', 'stop', 'blank', 'blank', 'sum', 'sum', 'items', 'end']);
});
test('走到一半的备页：开书时那一站已经在，翻远了照样放、回来再备，同时不超过 4 张', async () => {
  const b = rig(2), s = createStock(b, () => {}, () => 3, true), sit = async (at, d) => { for (let i = 0; i < 12; i += 1) { s.tick(at, d); await beat(); } }; b.live.add(2); assert.equal(s.ready(2), true); await sit(2, 1); await sit(5, 1); assert.equal(s.ready(2), false); await sit(3, -1); assert.equal(s.ready(2), true); assert.ok(s.peak <= MOST);
});
test('点照片：四套、每一站的框都在那一面里；点图是那张的地址，点别处、不是玩家拍的都不算', () => {
  const { boxes, hit } = require(path.join(DIR, 'photos.js')), { pose, fold, LIFT } = Kit, P = pose(1, 0, Z), A = LIFT * Math.PI / 180;
  for (const look of ['cyber', 'paper', 'survival', 'stardust']) for (const name of ['全有', '九站', '半路', '没拍']) { const o = S.open(name, im), book = { Z, F, sheets: o.pages.length, things: [{ id: 'photo-1', x: 40, y: 60, w: 50, h: 60 }] };
    [...o.pages, ...(o.here ? [o.here] : [])].forEach((p, at) => [true, false].forEach((up) => { const f = up ? p.up : p.down; boxes(look, f, up).forEach(([l, t, w, h], i) => { assert.ok(l >= 0 && l + w <= 1.001 && t >= 0 && t + h <= 1.001); const x0 = (l + w / 2 - .5) * Z.W, v = (up ? 1 - t - h / 2 : t + h / 2) * Z.H, [a, b] = P.go(up ? fold(x0, v, 0, A) : [x0, v, 0], F.s), url = hit({ look, book, content: o, trip: o.trip, at, x: a + F.open[0] + 195, y: b + F.open[1] + 422, sw: 390, sh: 844 }); assert.equal(url, f.stops[i].mine ? f.stops[i].url : '', `${look} ${name} ${at} ${i}`); }); }));
    assert.equal(hit({ look, book, content: o, trip: o.trip, at: 0, x: 3, y: 3, sw: 390, sh: 844 }), ''); }
});

/* ---------- 组长 14:25 ---------- */
test('星尘清点页的站章：1 到 12 站，两种宽，两两至少隔 4 个点，不出边，不小得看不清', () => {
  const { marksAt } = require(path.join(DIR, 'stardust-stop.js')), far = .545;
  for (const [w, h] of [[390, 844], [320, 568]]) { const { W, H } = Kit.measure(w, h); for (let n = 1; n <= 12; n += 1) { const { d, at } = marksAt(n, W, H), r = d * far; assert.equal(at.length, n); assert.ok(d > W * (n <= 8 ? .19 : .15), `${n} 站 ${d / W}`); at.forEach(([x, y], i) => { assert.ok(x - r >= 0 && x + r <= W && y - r >= 0 && y + r <= H, `${n} 站第 ${i} 枚出边`); at.slice(i + 1).forEach(([a, b]) => assert.ok(Math.hypot(a - x, b - y) - 2 * r >= 4 - 1e-6, `${n} 站压边`)); }); } }
});
test('同一句话只写一遍：有路线卡写在路线卡，没有才写在清点；路线卡晚到，清点那一句跟着去掉；清点下半页就只剩它的时候留着', () => {
  const { trip, run, play } = S.sample('全有'), o = M.contents(trip, im); assert.deepEqual([o.said, o.card.said], ['', trip.ending]); assert.equal(M.contents(trip).said, trip.ending);
  const late = M.contents(trip); M.late(late, trip, im, true); assert.deepEqual([late.said, late.card.said], ['', trip.ending]); const no = M.contents(trip); M.late(no, trip, im, false); assert.equal(no.said, trip.ending, '没插进来就还写着');
  const bare = M.contents({ ...M.passport(run, play), clues: [], dice: [] }, im); assert.equal(bare.said, trip.ending);
});
test('清点那页重排：等人还没翻到、别的都备好了才做，只做一次', async () => {
  const b = rig(2), seen = []; b.again = async (said) => { seen.push(said); }; const s = createStock(b, () => {}, () => 1), sit = async (at) => { for (let i = 0; i < 12; i += 1) { s.tick(at, 1); await beat(); } };
  s.again(''); await sit(4); assert.deepEqual(seen, []); await sit(2); await sit(2); assert.deepEqual(seen, ['']);
});

/* ---------- 组长 14:45、14:55 ---------- */
test('公里数全本只有一个：只认 sum.km，盖章页、数那页、机读行同一个数；没有就都不写；不写「走了 … 公里」', () => {
  const { run, play } = S.sample('全有'), said = (sum) => { const trip = M.passport(run, { ...play, sum }), o = M.contents(trip, im), text = M.faces([trip], [o]).slice(2).flatMap((f) => { const x = pen(); paint(x, { w: 358, h: 220 }, f, im('seal'), o.photos, DICE); return x.seen.filter((s) => s.text).map((s) => s.text); }); return { trip, text, km: [...new Set(text.filter((t) => /公里/.test(t)))] }; };
  const a = said({ km: 9.87, minutes: 60 }); assert.notEqual(M.kmOf(play), '9.9'); assert.deepEqual(a.km, ['9.9 公里']); assert.equal(a.text.filter((t) => /公里/.test(t)).length, 2, '盖章页、数那页各一处'); assert.match(Kit.mrz(a.trip), /<9900M/);
  const b = said({ minutes: 60 }); assert.deepEqual(b.km, []); assert.doesNotMatch(Kit.mrz(b.trip), /\dM/); assert.equal(Kit.mrz(b.trip).length, 40);
  const fs = require('node:fs'); fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).forEach((f) => assert.doesNotMatch(fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''), /走了[^\n]{0,20}公里/, f));
});
test('盖章页「几站」「几公里」：四套都够大，320 宽也看得清，不碰站名、不碰章', () => {
  const City = require(path.join(DIR, 'city-paint.js')); assert.ok(City); for (const [w, h] of [[390, 844], [320, 568]]) { const Z1 = Kit.measure(w, h), F1 = Kit.fit(Z1, Kit.FOOT); assert.ok(Z1.W * Kit.FACT * F1.s >= 13, `${w}：${Z1.W * Kit.FACT * F1.s}`);
    for (const name of ['全有', '最长', '补齐']) { const { trip } = S.sample(name), x = pen(); Kit.words(x, Z1.W, Z1.H, trip, '#000'); const T = x.seen.filter((s) => s.text), row = (y) => T.filter((s) => Math.abs((s.t + s.b) / 2 / Z1.H - y) < .06); assert.ok(T.every((s) => s.r <= Z1.W * (Kit.SEAL.x - Kit.SEAL.r) + .5), `${name} 压到章`); const ys = [...new Set(T.map((s) => `${s.t.toFixed(1)},${s.b.toFixed(1)}`))].map((v) => v.split(',').map(Number)).sort((a, b) => a[0] - b[0]); ys.slice(1).forEach((v, i) => assert.ok(v[0] >= ys[i][1] - Z1.H * .02, `${name} 两行叠了 ${ys[i]} ${v}`)); assert.ok(row(.15).length); } }
});
test('服务器补的四样：给了就出，没拾到的只有浅印、不带名字；没给的不占位', () => {
  const o = S.open('补齐', im), g = o.tail[0].up.data; assert.deepEqual([g.badgeTotal, g.cards.map((c) => c.name), o.sum.steps, o.items.filter((q) => q.missed).map((q) => [q.name, q.image])], [8, ['旧书店的老板', '守夜人'], 6420, [['', null], ['', null]]]);
  const { run, play } = S.sample('补齐'), t = M.passport(run, { ...play, bag: { items: [{ id: 1, name: '不该露的名字', image: 'x', missed: true }], clues: [] } }); assert.ok(!JSON.stringify(t).includes('不该露')); const p = S.open('全有', im); assert.deepEqual([p.tail[0].up.data.badgeTotal, p.tail[0].up.data.cards, p.sum.steps, p.items.some((q) => q.missed)], [null, [], undefined, false]);
});
