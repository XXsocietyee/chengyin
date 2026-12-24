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
