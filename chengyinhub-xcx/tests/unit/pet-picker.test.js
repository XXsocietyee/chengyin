'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../../subpackageMember/components/cy/pet-picker');
const pets = require(path.join(dir, 'pets.js'));
const { createPlayer, frameAt } = require(path.join(dir, 'player.js'));
const { PETS } = require('../../utils/pet-choice.js');

const wxs = (() => {
  const m = { exports: {} };
  new Function('module', 'exports', fs.readFileSync(path.join(dir, 'pick.wxs'), 'utf8'))(m, m.exports);
  return m.exports;
})();

function stage() {
  const s = { t: 0, frames: [], jobs: new Map(), n: 0, wait: [], live: [], drawn: [] };
  s.player = createPlayer({
    ctx: { clearRect() {}, drawImage: (img, x, y) => s.drawn.push([img, x / pets.CELL.w + (y / pets.CELL.h) * pets.COLS]) },
    w: 10, h: 10, raf: (f) => { s.n += 1; s.jobs.set(s.n, f); return s.n; }, caf: (id) => s.jobs.delete(id), now: () => s.t,
    load: (url) => new Promise((ok, no) => s.wait.push({ url, ok: () => ok(url), no })), onLive: (v) => s.live.push(v),
  });
  s.run = (ms) => { for (const end = s.t + ms; s.t < end;) { s.t += 16; const jobs = [...s.jobs.values()]; s.jobs.clear(); jobs.forEach((f) => f()); } };
  s.last = () => s.drawn[s.drawn.length - 1];
  s.load = async (i) => { s.wait[i].ok(); await new Promise((r) => setImmediate(r)); };
  return s;
}

test('五个宠物和存的那五个一样，不认识的当阿蓬', () => {
  assert.deepEqual(pets.PETS.map((p) => p.id), PETS);
  assert.equal(pets.indexOf('citou'), 0);
});
test('待机从睁眼那一帧开始，来回放，不越界', () => {
  assert.equal(frameAt('idle', 0, false), pets.STILL);
  let old = pets.STILL;
  for (let ms = 0; ms < 12000; ms += 16) {
    const f = frameAt('idle', ms, false);
    assert.ok(f >= 0 && f < 32 && Math.abs(f - old) <= 1, ms + 'ms ' + f);
    old = f;
  }
});
test('一次性动作放完就停', () => {
  assert.equal(frameAt('cheer', 13 / 15 * 1000 + 1, true), 13);
  assert.equal(frameAt('cheer', 14 / 15 * 1000 + 1, true), -1);
});
test('换到中间先高兴一下，再回到待机', async () => {
  const s = stage();
  s.player.show('mian', true); await s.load(0); await s.load(1);
  s.run(100); assert.match(s.last()[0], /mian\/cheer/);
  s.run(1000); assert.match(s.last()[0], /mian\/idle/);
  assert.equal(s.player.held(), 1);
});
test('点一下有反应，手里最多两张大图', async () => {
  const s = stage();
  s.player.show('peng'); await s.load(0);
  s.player.poke(); await s.load(1); s.player.poke(); await s.load(2);
  s.run(50); assert.match(s.last()[0], /peng\/poke/);
  assert.equal(s.player.held(), 2);
});
test('图来晚了：已经换成别的，不画旧的', async () => {
  const s = stage();
  s.player.show('peng'); s.player.show('gudu');
  await s.load(1); await s.load(0); s.run(50);
  assert.ok(s.drawn.every(([img]) => /gudu/.test(img)));
});
test('没取到图：不出画布，留着静止图', async () => {
  const s = stage();
  s.player.show('peng'); s.wait[0].no(new Error('断网')); await new Promise((r) => setImmediate(r)); s.run(50);
  assert.equal(s.live.includes(true), false);
  assert.equal(s.drawn.length, 0);
});
test('停了就不再画', async () => {
  const s = stage();
  s.player.show('peng'); await s.load(0); s.run(50); s.player.stop();
  const n = s.drawn.length; s.run(500);
  assert.equal(s.drawn.length, n); assert.equal(s.jobs.size, 0);
});
test('五个位置左右对称、中间最大、互不重叠到看不清', () => {
  for (const at of [0, 1, 2, 3, 4]) {
    const p = [0, 1, 2, 3, 4].map((i) => wxs.place(wxs.wrap(i - at, 5))).sort((a, b) => a.x - b.x);
    assert.equal(p[2].x, 0); assert.equal(p[2].k, 1); assert.equal(p[0].x, -p[4].x);
    p.forEach((q) => assert.equal(q.o, 1));
    for (let i = 1; i < 5; i += 1) assert.ok(p[i].x - p[i - 1].x >= 90);
  }
});
test('拨动时跟手，松手停在整格，最后一个接第一个', () => {
  const items = [0, 1, 2, 3, 4].map(() => ({ setStyle(s) { this.s = s; } }));
  const st = {}; const calls = []; let jobs = [];
  const owner = { selectAllComponents: () => items, requestAnimationFrame: (f) => jobs.push(f), callMethod: (n, d) => calls.push([n, d]) };
  const inst = { getState: () => st, getDataset: () => ({ rm: false }) };
  const ev = (x, t) => ({ instance: inst, touches: [{ pageX: x, pageY: 0 }], timeStamp: t });
  wxs.go('0:set:1', '', owner, inst);
  wxs.start(ev(200, 0), owner);
  for (let i = 1; i <= 10; i += 1) wxs.move(ev(200 + i * 8, i * 16), owner);
  assert.ok(st.pos < -1 && st.pos > -1.2);
  wxs.end(ev(280, 400), owner);
  for (let t = 1; t < 800; t += 16) { const q = jobs; jobs = []; q.forEach((f) => f(t)); }
  assert.equal(st.pos, -1);
  assert.deepEqual(calls, [['onDrag', undefined], ['onSettle', { at: 4 }]]);
  assert.match(items[4].s.transform, /translateX\(0rpx\) scale\(1\)/);
});
test('网址只写在一处', () => {
  const hit = fs.readdirSync(dir).filter((f) => /https?:\/\//.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(hit, ['pets.js']);
});
