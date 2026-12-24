'use strict';
// 护照还缺的几样：没拾到的留淡影、宠物贴纸
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const X = path.resolve(__dirname, '../..'), P = path.join(X, 'subpackagePass/run-passport'), M = require(path.join(X, 'pages/playrun/components/run-passport/model.js')), { playOf } = require(path.join(X, 'pages/playrun/story/passport-play.js'));
const DATA = { nodes: [{ name: '旧书店', done: true, doneAt: 5 }], themeBag: { items: [{ id: 'umbrella', name: '旧雨伞' }], clues: [] }, dice: {} }, RUN = { enabled: true, sessionId: 's', phase: 'DONE', card: { serial: '1', completedAt: '2026-12-23' }, echo: [] };

test('开了掷骰的：战报里的 missed 一路到护照，只有淡影，编号和名字都不带', () => {
  const trip = M.passport(RUN, playOf(DATA, RUN, { missed: ['umbrella', 'secret-key', 'old-clock'] }));
  assert.deepEqual(trip.items.map((q) => [q.name, q.url, !!q.missed]), [['旧雨伞', '', false], ['', '', true], ['', '', true]]);
  assert.doesNotMatch(JSON.stringify(trip), /secret-key|old-clock/); assert.equal(new Set(trip.items.map((q) => q.id)).size, 3);
});
test('没走完不认上一局的；老服务器没这一格和原来一样', () => {
  const mid = { ...RUN, phase: 'RUN', card: null };
  assert.ok(!('missed' in playOf(DATA, mid, { missed: ['x'] }).bag)); assert.equal(M.passport(mid, { ...playOf(DATA, mid), bag: { items: [], missed: ['x'] }, open: true }).items.length, 0);
  for (const more of [undefined, null, {}, { missed: null }, { missed: [] }]) assert.deepEqual(M.passport(RUN, playOf(DATA, RUN, more)).items.map((q) => q.id), ['umbrella']);
});
test('故事页把这一局自己的战报交给护照：先换局再拼', () => {
  const s = fs.readFileSync(path.join(X, 'pages/play/utils/dice-run.js'), 'utf8'), f = s.slice(s.indexOf('  _diceBook(more) {'), s.indexOf('  _diceBookMore(run'));
  assert.match(f, /playOf\(this\.data, run, this\._bookMore\)/); assert.ok(f.indexOf('_diceBookMore(run)') < f.indexOf('playOf('), '拼的时候手里还是上一局的');
});

/** 只记画了什么的画布：第 7 格中间一块有东西 */
function canvas(log) { return (width, height) => { const c = { width, height, calls: [] }, x = { drawImage: (...a) => c.calls.push(a), fillRect() {}, save() {}, restore() {}, getImageData: (_, __, w, h) => { const data = new Uint8ClampedArray(w * h * 4); if (!log.empty) for (let j = 100; j < 300; j += 1) for (let i = 120; i < 220; i += 1) data[(j * w + i) * 4 + 3] = 255; return { data }; } }; c.getContext = () => x; log.push(c); return c; }; }
test('贴纸：照这只宠物举手的那一格切；四边在画布里；空图不贴；切完只留一张', () => {
  const S = require(path.join(P, 'sticker.js')), { petArt } = require(path.join(X, 'subpackagePass/run/skins/assets-manifest.js'));
  for (const pet of ['peng', 'mian']) { const log = [], out = S.cut({ width: 1 }, pet, canvas(log)), { w, h } = petArt(pet, 'cheer'); assert.deepEqual(log[0].calls[0].slice(1, 5), [7 * w, 0, w, h], pet); const [, , , , , x, y, a, b] = out.calls.at(-1); assert.ok(x > 13 && y > 13 && x + a < out.width - 13 && y + b < out.height - 13); assert.deepEqual(log.filter((c) => c.width > 1), [out]); }
  const log = []; log.empty = true; assert.equal(S.cut({ width: 1 }, 'peng', canvas(log)), null); assert.ok(log.every((c) => c.width === 1));
});
test('贴纸接上了：四本书都收到；分享图也有；没开掷骰的传现在选的那只；走到一半不贴', () => {
  const s = fs.readFileSync(path.join(P, 'index.js'), 'utf8'), any = fs.readFileSync(path.join(P, 'lib/any-page.js'), 'utf8');
  assert.equal(s.match(/sticker: job\.sticker/g).length, 2); assert.ok(s.indexOf('job.packed = true') < s.indexOf('BOOKS[look]().open({'), '书开了以后还在切'); assert.match(s, /src = job\.open \? '' :/); assert.match(any, /pet: current\(\)/);
});

test('「回到路线」自己在下面一排；别的几颗并成上面一排，和没开掷骰的那本同一套按钮', () => {
  const x = fs.readFileSync(path.join(P, 'index.wxml'), 'utf8'), js = fs.readFileSync(path.join(P, 'index.js'), 'utf8');
  assert.match(x, /wx:if="\{\{!pair && row\}\}" class="rp__pair">[\s\S]*item\.type !== 'route'/); assert.match(x, /pair \|\| row \? item\.type === 'route' : true/); assert.match(js, /row: \(actions \|\| \[\]\)\.length > 2 && actions\.some/);
});

/* ---------- 拿起来看 ---------- */
const Kit = require(path.join(P, 'kit.js')), pick = require(path.join(P, 'pick.js')), { createHold, UP, DOWN } = require(path.join(P, 'hold.js')), S = require('../playrun/passport-samples.js');
const Z = Kit.measure(390, 844), F = Kit.fit(Z, Kit.FOOT), stage = (name, at, things = []) => { const o = S.open(name, () => ({ width: 40, height: 30 })), n = o.pages.length; return { look: 'paper', book: { Z, F, sheets: n, things }, content: o, trip: o.trip, pet: '阿蓬', at: at === 'n' ? n : at === 'end' ? n + 1 + o.tail.length : at, end: n + 1 + o.tail.length, sw: 390, sh: 844 }; };
const back = (o, id) => pick.list(o).find((q) => q.id === id).facts.filter(Boolean);
test('背面只写真有的：章和照片是那一站那一刻；没有时刻就不写；没拾到的拿不起来', () => {
  const o = stage('补齐', 'n', [{ id: 'photo-0', x: -90, y: 60, w: 100, h: 120, up: 1 }, { id: 'sticker', x: 90, y: 60, w: 90, h: 100, up: 1, z: 2 }]);
  assert.deepEqual(back(o, 'seal'), ['唱片行', '2026.12.23 14:35', '最后一站盖的']); assert.deepEqual(back(o, 'photo-0'), ['旧书店', '2026.12.23 13:10', '自己拍的']); assert.deepEqual(back(o, 'sticker'), ['阿蓬', '最后一件失物']);
  assert.deepEqual(back(stage('全无', 'n'), 'seal'), ['河边长椅', '最后一站盖的'], '没有时刻却写了');
  const bag = stage('补齐', 'end', [{ id: 'item-0', name: '旧雨伞' }, { id: 'item-4', name: '' }, { id: 'miss-5', name: '' }, { id: 'die-1', name: '' }, { id: 'die-9' }, { id: 'trip' }].map((q) => ({ x: 0, y: 0, w: 40, h: 40, up: 1, ...q }))), got = pick.list(bag); assert.deepEqual(got.map((q) => q.id), ['item-0', 'die-1']);
  assert.deepEqual(back(bag, 'item-0'), ['旧雨伞', '路上得到的']); assert.deepEqual(back(bag, 'die-1'), ['7 点', '路上掷的', '最后一件失物', '2026.12.23']);
  for (const name of S.names) for (let at = 0; at <= 8; at += 1) pick.list(stage(name, at)).forEach((q) => assert.doesNotMatch(q.facts.join(), /undefined|null|NaN/));
});
test('开了掷骰的东西写在哪一站捡的；没开的不知道就不写', () => {
  const data = { ...DATA, nodes: [{ name: '1 · 旧书店', done: true, doneAt: Date.UTC(2026, 11, 23, 5, 10) }], themeBag: { items: [{ id: 'run:1', name: '热茶', from: '1 · 旧书店' }, { id: 'x', name: '伞', from: '不认得的来路' }], clues: [] } }, trip = M.passport(RUN, playOf(data, RUN)); assert.deepEqual(trip.items.map((q) => q.at), ['旧书店', undefined]);
  const o = { ...stage('一站', 'end', [0, 1].map((i) => ({ id: `item-${i}`, name: trip.items[i].name, x: 0, y: 0, w: 9, h: 9 }))), content: M.contents(trip), trip }; assert.deepEqual([back(o, 'item-0'), back(o, 'item-1')], [['热茶', '旧书店', '2026.12.23 13:10', '路上得到的'], ['伞', '路上得到的']]);
});
test('点得中：正中归它，挨着的归近的、压在上面的先算，小的也有 44 见方', () => {
  const o = stage('补齐', 'n', [{ id: 'photo-0', x: 60, y: 60, w: 120, h: 120, up: 1, z: 0 }, { id: 'sticker', x: 80, y: 50, w: 10, h: 10, up: 1, z: 2 }]), at = pick.place(o, { up: true, x: 80, y: 50, w: 10, h: 10 });
  assert.equal(pick.pick(o, at.x + 18, at.y).id, 'sticker'); assert.equal(pick.pick(o, 195, 5), null); const s = pick.place(o, pick.list(o)[0]); assert.equal(pick.pick(o, s.x, s.y).id, 'seal');
});
/** 只记画了什么的显卡 */
const rig = (still) => { const log = [], G = { lend() { log.push('lend'); }, back() { log.push('back'); }, copy: () => 'under', tex: (c) => c, drop: (t) => log.push(`drop ${t}`), ready() {}, quad: (t, at, R, o) => { if (o.uM === undefined) log.at = { t, at, o }; } }, h = createHold(G, { sw: 390, sh: 844, thing: { front: 'front', back: 'rear', w: 100, h: 100 }, from: { x: 80, y: 600, w: 50, h: 50, rz: .1 }, book() { log.push('book'); }, print: { c: [1, 1, 1], a: .5 }, gloss: [0, 1], still }); let t = 0; return { h, log, run: (ms) => { let on = true, n = 0; while (n < ms && on) { on = h.frame(16); n += 16; t += 16; } return on ? 0 : n; }, get t() { return t; } }; };
test('揭起 680 毫秒到面前，宽是屏的七成；拨一下翻到背面；点一下 520 毫秒贴回原处，借的都还了', () => {
  const r = rig(false); r.run(16); assert.ok(Math.abs(r.log.at.at[2] - 50) < 3, '一上来就变大了'); r.run(UP + 1200); assert.ok(Math.abs(r.log.at.at[2] - 273) < 1); assert.equal(r.log.at.t, 'front');
  r.h.down(1, 100, 300, 0); for (let i = 1; i <= 12; i += 1) r.h.move(1, 100 + i * 18, 300, i * 16); r.h.up(1, 400); r.run(3000); assert.equal(r.log.at.t, 'rear', '没翻到背面'); assert.equal(r.h.turned, true);
  r.h.down(1, 200, 300, 500); assert.equal(r.h.up(1, 540), 'close'); const ms = r.run(2000); assert.ok(ms >= DOWN - 16 && ms <= DOWN + 40, `${ms}`); assert.equal(r.log.at.t, 'front', '放下时是背面'); assert.deepEqual(r.log.filter((s) => s !== 'book'), ['lend', 'drop under', 'drop front', 'drop rear', 'back']);
});
test('往下甩是放下，慢慢往下拖不是；两指放大到 4 倍为止；减弱动态直接到位、直接放回', () => {
  const r = rig(false); r.run(1500); r.h.down(1, 200, 200, 0); for (let i = 1; i <= 6; i += 1) r.h.move(1, 200, 200 + i * 6, i * 60); assert.equal(r.h.up(1, 400), ''); assert.ok(r.h.open);
  r.h.down(1, 150, 300, 0); r.h.down(2, 200, 300, 0); r.h.move(2, 900, 300, 16); r.run(16); assert.ok(Math.abs(r.log.at.at[2] - 273 * 4) < 2); r.h.up(1, 20); r.h.up(2, 20); assert.ok(r.h.open, '放大完松手就收走了');
  const q = rig(false); q.run(1500); q.h.down(1, 200, 200, 0); for (let i = 1; i <= 6; i += 1) q.h.move(1, 200, 200 + i * 25, i * 16); assert.equal(q.h.up(1, 100), 'close');
  const s = rig(true); s.run(16); assert.ok(Math.abs(s.log.at.at[2] - 273) < 1); s.h.close(); assert.equal(s.run(500), 16);
});

/* ---------- 声音 ---------- */
const { createSound } = require(path.join(P, 'sound.js')), { createFilm } = require(path.join(P, 'film.js')), T = require(path.join(P, 'times.js'));
const box = (bad) => { const made = [], api = { createInnerAudioContext() { if (bad === 'none') throw new Error('建不了'); const c = { log: [], play() { if (bad) throw new Error('放不出来'); c.log.push(['play', c.volume]); }, stop() { c.log.push(['stop']); }, destroy() { c.log.push(['destroy']); } }; made.push(c); return c; } }; return { api, made }; };
test('四声都在护照的分包里，小；关着一个都不建；建不起来、放不出来不抛；走人都收', () => {
  const { api, made } = box(), s = createSound(api, true); assert.equal(made.length, 5); let size = 0; made.forEach((c) => { assert.match(c.src, /^\/subpackagePass\/run-passport\/sound\/\w+\.mp3$/); size += fs.statSync(path.join(X, c.src)).size; }); assert.ok(size < 30000, `${size}`);
  s.play('turn'); s.play('turn', .5); const two = made.filter((c) => /turn/.test(c.src)); assert.ok(two.every((c) => c.log.some(([k]) => k === 'play')), '接连两张没轮着来'); s.play('没有的'); s.off(); s.off(); assert.ok(made.every((c) => c.log.filter(([k]) => k === 'destroy').length === 1)); const n = JSON.stringify(made.map((c) => c.log)); s.play('land'); assert.equal(JSON.stringify(made.map((c) => c.log)), n, '走了还响');
  const off = box(), q = createSound(off.api, false); q.play('turn'); q.hush(); q.off(); assert.equal(off.made.length, 0);
  for (const bad of ['none', 'play']) { const b = createSound(box(bad).api, true); b.play('stamp'); b.hush(); b.off(); } createSound(undefined, true).play('turn');
  assert.match(fs.readFileSync(path.join(P, 'BOOK.md'), 'utf8'), /CC0 1\.0[\s\S]*turn\.mp3[\s\S]*land\.mp3[\s\S]*stamp\.mp3[\s\S]*shut\.mp3/, '没写出处');
});
function heard({ still = false, seen = false, sheets = 2 } = {}) {
  let now = 0, q = null; const log = [], clock = { now: () => now, raf: (f) => { q = f; return 1; }, caf() { q = null; } }, book = { ms: T.long('paper', still), Z, F, sheets, cues: still ? { press: [] } : { press: [[T.press.hit, 'slam']] }, scene() {}, shot() {}, pace() {}, load: async () => {}, drop() {} };
  const film = createFilm({ book, clock, still, seen, on: { frame() {}, button() {}, title() {}, wallet() {}, feel() {}, time() {}, done() {}, sound: (what) => log.push([what, now]) } }); film.run(); const run = (ms) => { const end = now + ms; while (now < end && q) { now += 16; const f = q; q = null; f(); } }; return { film, run, log, names: () => log.map(([n]) => n) };
}
test('哪一刻响：落桌、掀封面和每一张、章碰到纸、封面合到底；看过的再进来不重放开场；减弱动态照响', async () => {
  const p = heard(); p.run(6200); assert.deepEqual(p.names(), ['land', 'turn', 'turn', 'turn']); assert.ok(Math.abs(p.log[0][1] - T.pass.land) < 60); p.film.press(); p.run(2200); assert.equal(p.names().at(-1), 'stamp'); assert.equal(p.log.length, 5);
  p.film.press(); p.run(3000); assert.equal(p.names().at(-1), 'shut'); assert.equal(p.log.length, 6);
  const s = heard({ seen: true }); s.run(1000); assert.deepEqual(s.names(), []); for (let i = 0; i < 20; i += 1) { s.run(16); await new Promise((r) => setImmediate(r)); } s.film.hand.go(1); s.run(900); assert.deepEqual(s.names(), ['turn']); s.film.press(); s.run(2500); assert.deepEqual(s.names(), ['turn', 'shut']);
  const r = heard({ still: true }); r.run(300); assert.deepEqual(r.names(), ['stamp']); r.film.press(); r.run(800); assert.deepEqual(r.names(), ['stamp', 'shut']);
});
test('只跟「音频」那一个开关，和故事页读同一份', () => { const s = fs.readFileSync(path.join(P, 'index.js'), 'utf8'); assert.match(s, /createSound\(wx, prefs\.read\(String\(\(app\.getUserID && app\.getUserID\(\)\) \|\| ''\)\)\.musicOn\)/); });
