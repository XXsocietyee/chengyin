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

test('背包：没名字没图的不要，最多 12 件；线索只收字；故事页没给也能开', () => {
  const { run } = S.sample('全有'), bag = { items: [{ id: 1 }, null, ...Array.from({ length: 15 }, (_, i) => ({ id: i, name: `东西${i}` }))], clues: ['甲', '', { text: '没解开', open: false }, '乙'] };
  const t = M.passport(run, { bag, nodes: [] }); assert.equal(t.items.length, 12); assert.deepEqual(t.clues, ['甲', '乙']);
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
    drawImage(i, ...a) { const [X, Y, w, h] = a.slice(-4), [l, t] = at(X, Y), [r, b] = at(X + w, Y + h); seen.push({ image: i, l, t, r, b }); }, beginPath() { path_ = 0; }, arc() { path_ += 1; }, fill() { if (path_) seen.push({ dot: 1 }); } };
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
    assert.ok(T.length + I.length, `${who} 是空的`);
    T.forEach((s) => { assert.ok(s.l >= -0.5 && s.r <= w + 0.5 && s.t >= -0.5 && s.b <= h + 0.5, `${who} 「${s.text}」出边了 ${JSON.stringify(s)} ${w}×${h}`); if (f.kind !== 'stop') assert.ok(s.size >= w * 0.028 - 0.51 || s.text.length > 8, `${who} 「${s.text}」太小 ${s.size}`); I.forEach((q) => assert.ok(s.r <= q.l + 0.5 || s.l >= q.r - 0.5 || s.b <= q.t + 1 || s.t >= q.b - 1, `${who} 「${s.text}」压在图上`)); });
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
  const b = rig(n, 2), s = createStock(b), h = createHand({ Z, F, n, still, first: true, land() {}, ready: s.ready });
  const see = () => { const p = h.pose(), rest = p.leaves.filter((l) => l.rest), need = [p.low, ...p.leaves.flatMap((l) => (l.rest ? [l.i + 1] : [l.i, l.i + 1])), ...(rest.length ? [] : [0])]; need.filter((i) => i < n).forEach((i) => assert.ok(s.ready(i), `第 ${i} 张没备好就要画`)); assert.ok(rest.length <= 1); };
  const wait = async (ok) => { for (let i = 0; i < 900; i += 1) { if (!h.busy) s.tick(h.at, h.side); await beat(); h.frame(16); if (h.at !== n || s.ready(n - 1)) see(); if (ok() && !h.busy) return; } assert.fail(`停在 ${h.at}`); };
  assert.equal(h.at, n);
  for (let k = n - 1; k >= 0; k -= 1) { h.go(-1); await wait(() => h.at === k); }
  h.go(-1); h.frame(16); assert.equal(h.at, 0, '到头了'); await wait(() => true);
  for (let k = 1; k <= n + 1; k += 1) { h.go(1); await wait(() => h.at === k); }
  h.go(1); await wait(() => true); assert.equal(h.at, n + 1); assert.ok(b.log.peak <= MOST);
});

test('没备好先不翻，记着这一下，好了自己翻；手拖也一样', async () => {
  let ok = false; const h = createHand({ Z, F, n: 2, first: true, land() {}, ready: (i) => i >= 2 || ok }), run = (ms) => { for (let t = 0; t < ms; t += 16) h.frame(16); };
  h.go(-1); run(500); assert.deepEqual([h.at, h.owed], [2, -1]); ok = true; run(1200); assert.deepEqual([h.at, h.owed, h.busy], [1, 0, false]);
  ok = false; const y = 422 + F.open[1]; h.down(200, y - 120, 0); h.move(200, y - 60, 100); run(100); h.up(y - 60, 200); run(600); assert.equal(h.at, 1); ok = true; run(1200); assert.equal(h.at, 0);
});

for (const from of [0, 1, 3, 4]) test(`停在第 ${from} 页按「回到票夹」：一秒内到清点那一页，露出来的都备好了`, async () => {
  const n = 4, b = rig(n), s = createStock(b), h = createHand({ Z, F, n, first: true, land() {}, ready: s.ready }), sit = async () => { for (let i = 0; i < 12; i += 1) { s.tick(h.at, h.side); await beat(); } };
  await sit(); while (h.at > from) { h.go(-1); for (let t = 0; t < 900; t += 16) h.frame(16); await sit(); }
  let left = false, t = 0; h.leave(() => { left = true; });
  while (!left && t < 2000) { h.frame(16); t += 16; const p = h.pose(); [p.low, ...p.leaves.flatMap((l) => (l.rest ? [l.i + 1] : [l.i, l.i + 1]))].filter((i) => i < n).forEach((i) => assert.ok(s.ready(i), `${t} 毫秒，第 ${i} 张没备`)); }
  assert.ok(left && t < 1000, `${t}`); assert.equal(h.at, n + 1); const { leaves, low } = h.pose(); assert.deepEqual([leaves.map((l) => l.i), low], [[n], n + 1]); assert.ok(leaves[0].t > TOP - 1);
});

/* ---------- 取图 ---------- */
test('取图：缩小以后原图马上放，一次最多两张；前一张取不到用后一张；走了全收', async () => {
  const imgs = [], cans = []; let open = 0, most = 0, more = 0;
  const canvas = { createImage: () => { const q = { width: 4000, height: 3000, u: '', get src() { return this.u; }, set src(v) { if (v && !this.u) { open += 1; most = Math.max(most, open); setImmediate(() => (/bad/.test(v) ? this.onerror() : this.onload())); } else if (!v && this.u) open -= 1; this.u = v; } }; imgs.push(q); return q; } };
  const make = (w, h) => { const c = { width: w, height: h, getContext: () => ({ drawImage() {} }) }; cans.push(c); return c; };
  const p = createPics({ canvas, make, rest: beat, more: () => { more += 1; } });
  await Promise.all([p.want(['bad1', 'b']), p.want(['a', 'c']), p.want(['b']), p.want(['d'], 320), p.want(['bad1', 'bad2'])]);
  assert.deepEqual([!!p.get('b'), !!p.get('a'), p.get('c'), p.get('bad2'), p.done], [true, true, null, null, true]); assert.equal(most, 2); assert.equal(open, 0, '原图没放'); assert.ok(more >= 3);
  assert.deepEqual([p.get('a').width, p.get('a').height, p.get('d').width], [640, 480, 320]);
  p.off(); assert.ok(cans.every((c) => c.width === 1)); assert.equal(p.get('a'), null); await p.want(['z']); assert.equal(imgs.some((q) => q.src), false);
});

test('护照在 subpackagePass：lib 里的副本和掷骰分包的原件一个字节都不差，只有指到主包的那几条路径跟着位置改', () => {
  const fs = require('node:fs'), X = path.resolve(__dirname, '../..'), LIB = path.join(DIR, 'lib'), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((q) => (q.isDirectory() ? walk(path.join(d, q.name)) : [path.join(d, q.name)]));
  const OWN = ['any.js', 'any-look.js'], FROM = { 'model.js': 'components/run-passport/model.js', 'wallet.js': 'story/wallet.js' }; // OWN 是护照自己的，掷骰分包里没有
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
  assert.deepEqual([json.usingComponents['run-passport'], json.componentPlaceholder['run-passport']], ['/subpackagePass/run-passport/index', 'view']); assert.match(read('index.wxml'), /<run-passport [^>]*class="rs__book rs__book--\{\{d\['run-passport'\]\.wait \? 'off' : look\}\}"/);
  assert.match(css, /\.rs__book \{[^}]*width: 92%; height: \d+rpx/); assert.match(css, /\.rs__book--off \{ opacity: 0/); Object.entries(blank).forEach(([k, [a, b]]) => assert.ok(css.includes(`.rs__book--${k} { background: linear-gradient(${a} 50%, ${b} 50%); }`), k));
  assert.match(fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'), /virtualHost: true/, '真组件自成一层的话，空纸会垫在它底下'); assert.match(js, /filter\(\(p\) => !p\.data\.wait\)/);
  const re = new RegExp(/const m = \/(.+)\/\.exec/.exec(js)[1]); assert.equal(re.exec('at subpackagePass/run-passport/index.js:9')[1], 'run-passport'); assert.equal(re.exec('at pages/playrun/components/run-duel/index.js:9')[1], 'run-duel');
});
