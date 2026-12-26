const test = require('node:test');
const assert = require('node:assert/strict');
const E = '../../../pages/playrun/components/story-echo/', D = '../../../pages/playrun/components/story-side/';
const echo = require(E + 'model.js'), press = require(E + 'press.js'), side = require(D + 'model.js'), { carry, seen, css } = require(D + 'carry.js');

test('做完的站：答案只认传进来的，缺了就留空', () => {
  assert.equal(echo.view(null).kind, 'none');
  assert.equal(echo.view({ station: '渡', kind: 'text' }).label, '渡，已完成');
  assert.equal(echo.view({ kind: 'text', answer: '渡口。' }).answer, '渡口');
  assert.equal(echo.view({ kind: 'image' }).kind, 'none');
  assert.equal(echo.view({ kind: 'said', said: [], answer: '不该出现' }).kind, 'none');
});
test('错过几次、一次答对：只认数字和真假，别的当没给；最多九个口', () => {
  const v = (x) => { const r = echo.view(Object.assign({ kind: 'text', answer: '渡口' }, x)); return [r.misses, r.clean]; };
  assert.deepEqual([v({}), v({ misses: 2, clean: false }), v({ misses: 0, clean: true }), v({ misses: 30 }), v({ misses: -1, clean: 1.5 }), v({ clean: .5 }), v({ misses: '2' })], [[null, null], [2, false], [0, true], [9, null], [null, null], [null, .5], [null, null]]);
  const s = side.view({ state: 'done', answer: '渡口', misses: 1, clean: false }); assert.deepEqual([s.misses, s.clean], [1, false]);
});
test('圆记号的画法：四主题缺几个口就擦几下，一次答对才画圈', () => {
  const dot = require(E + 'dot.js');
  const run = (o) => { let bite = 0, ring = 0; const g = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {}, fill() {}, arc(x, y, r) { if (g.globalCompositeOperation === 'destination-out') { bite++; assert.ok(Math.abs(Math.hypot(x, y) - dot.R * 1.02) < 1e-6); } if (Math.abs(r - dot.R * 1.4) < 1e-6) ring++; } }; dot.paint(g, Object.assign({ ink: '#ffffff' }, o)); return [bite, ring]; };
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) assert.deepEqual([run({ look, misses: null, clean: null }), run({ look, misses: 0, clean: false }), run({ look, misses: 3, clean: false }), run({ look, misses: 0, clean: true })], [[0, 0], [0, 0], [3, 0], [0, 1]]);
});
test('数组被按路径更新弄成对象，照样读得出', () => {
  const v = echo.view({ kind: 'said', said: { 0: { text: '等', after: { 0: '好' } }, 1: null } });
  assert.deepEqual([v.said.length, v.said[0].text, v.said[0].after], [1, '等', ['好']]);
  assert.deepEqual(side.view({ lines: { 1: '二', 0: '一' } }).lines, ['一', '二']);
  assert.equal(side.view({ said: { text: '等' } }).said.length, 1);
});
test('画布不超过 1365', () => {
  for (const l of [{ w: 334, h: 74 }, { w: 334, h: 900 }, { w: 1200, h: 40 }]) { const z = echo.sizeOf(l, 3); assert.ok(z.pw <= 1365 && z.ph <= 1365 && z.k > 0); }
});
test('印刷机：一次只画一张；一张坏了不挡后面的', async () => {
  let now = 0, max = 0;
  const job = (bad) => async () => { now++; max = Math.max(max, now); await new Promise((r) => setTimeout(r, 5)); now--; if (bad) throw new Error('x'); return 1; };
  assert.deepEqual(await Promise.all([press.turn(job()), press.turn(job(true)), press.turn(job()), press.turn(() => new Promise(() => {}), 20), press.turn(job())]), [1, null, 1, null, 1]);
  assert.equal(max, 1);
});
test('支线入口：连点只发一次；失败改回 idle 才能再点', () => {
  let g = side.gate();
  assert.deepEqual([g.tap(0), g.tap(50), g.tap(700)], [true, false, false]);
  g.state('opening', 100); assert.equal(g.tap(5000), false);
  g.state('idle', 6000); assert.equal(g.tap(6001), true);
  g = side.gate(); g.tap(0);
  assert.equal(g.state('idle', 100), 700); assert.equal(g.tap(200), false);
  g.state('idle', 801); assert.equal(g.tap(802), true);
  g = side.gate(); g.state('done', 0); assert.equal(g.tap(9999), false);
});
test('滑到底：停稳才发，一次到底只发一次，离开再回来是新的一次', () => {
  const a = side.arrival();
  a.see(false, 0); a.see(true, 1000);
  assert.equal(a.due(1100), false);
  a.move(1150); assert.equal(a.due(1200), false);
  assert.equal(a.due(1330), true);
  assert.equal(a.due(1500), false); assert.equal(a.due(9000), false);
  a.see(false, 9100); a.see(true, 9200); assert.equal(a.due(9400), true);
});
test('没滑到最底、下一章的名字已经亮出来：停够了也走；手还在动、滑回去、刚做完就在屏上的都不走', () => {
  let a = side.arrival(); a.out(); a.peek(.8, 1000);
  assert.equal(a.waiting, true); assert.equal(a.due(1000 + side.NEAR - 1), false); assert.equal(a.due(1000 + side.NEAR), true); assert.equal(a.due(99999), false);
  a = side.arrival(); a.out(); a.peek(.5, 0); a.peek(.9, 3000); assert.equal(a.due(side.NEAR + 10), false); assert.equal(a.due(3000 + side.NEAR), true);
  a = side.arrival(); a.out(); a.peek(.8, 0); a.peek(.1, 500); assert.equal(a.waiting, false); assert.equal(a.due(9000), false);
  a = side.arrival(); a.out(); a.peek(.8, 0); a.see(true, 1000); assert.equal(a.due(1000 + side.STILL), true);
  a = side.arrival(); a.peek(.8, 0); assert.equal(a.due(9000), false);
});
test('一打开就在底部不自动走；弹层开着不走，关了再走', () => {
  let a = side.arrival(); a.see(true, 0); assert.equal(a.due(5000), false); assert.equal(a.tap(5001), true);
  a = side.arrival(); a.see(false, 0); a.see(true, 10); assert.equal(a.due(500, true), false); assert.equal(a.due(600, false), true);
});
test('点了以后不会再自动发一次；自动发了以后也点不出第二次', () => {
  let a = side.arrival(); a.see(false, 0); a.see(true, 10); assert.equal(a.tap(100), true); assert.equal(a.due(400), false); assert.equal(a.due(5000), false);
  a = side.arrival(); a.see(false, 0); a.see(true, 10); assert.equal(a.due(300), true); assert.equal(a.tap(400), false); assert.equal(a.tap(3000), true);
});
test('下一章没有名字：不显示，也不会走', () => {
  assert.equal(side.view({ way: { kind: 'next', title: '' } }).way, null);
  assert.equal(side.view({ way: { kind: 'other', title: '甲' } }).way, null);
  assert.equal(side.view({ way: { kind: 'end', title: '结局' } }).way, null);
  assert.deepEqual(Object.keys(require(D + 'demo.js').states).filter((k) => (require(D + 'demo.js').states[k].data.way || {}).kind === 'end'), []);
});
test('「第 N 章」那行：取 skins 的强调色，末世是橙；只有看不清的才往墨色靠', () => {
  const { skin, contrast } = require('../../../pages/playrun/skins/index.js'), css = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/play/look-tokens.wxss'), 'utf8'), moved = [];
  assert.equal(side.eyebrow('survival', 'default').toUpperCase(), '#FF8A3D');
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) {
    const at = '\\.look--' + l + '\\.look-palette--' + p + ', [^{]*\\{ --lk-bg:([^;]+)', bg = (new RegExp('\\.look-dice' + at).exec(css) || new RegExp(at).exec(css))[1], c = side.eyebrow(l, p);
    assert.ok(contrast(c, bg) >= 4.5, l + p + contrast(c, bg));
    if (c !== skin(l, p).acc) moved.push(l + ' ' + p);
  }
  assert.deepEqual(moved, ['paper blue', 'survival white']);
});
test('「收下」那一行：字号、折行和结局同一套算法；五种屏都离底四分之一', () => {
  const { takeRow, dims } = require('../../../pages/playrun/components/story-ending/model.js');
  for (const [W, H] of [[320, 568], [375, 667], [390, 844], [360, 640], [430, 932]]) for (const t of ['收下最后一张签', '收下《一个特别特别特别长的主题名字放在这里》的纪念']) {
    const a = side.takeAt(t, W, H), l = takeRow(t, dims({ W, H }).inner);
    assert.deepEqual([a.show, a.fs, a.lh, a.h], [l.show, l.fs, l.lh, l.h]);
    assert.ok(Math.abs((a.base + a.h / 2) / H - 214 / 844) < 0.002);
  }
});
test('名字升起：四成以前看不见，到底正好到位', () => {
  assert.equal(side.rise(0.3), 0); assert.equal(side.rise(1), 1);
  let last = 0; side.STEPS.forEach((s) => { assert.ok(s >= 0 && s <= 1); assert.ok(side.rise(s) >= last); last = side.rise(s); });
});
test('carry：起点盖在旧字上，终点归位，中间一路走', () => {
  const from = { x: 30, y: 420, fs: 24 }, to = { x: 40, y: 226, fs: 30 };
  assert.deepEqual(carry(from, to, 0), { x: -10, y: 194, k: 0.8, still: false });
  const z = carry(from, to, 1); assert.ok(Math.abs(z.x) + Math.abs(z.y) === 0 && z.k === 1 && z.still);
  let y = 195; for (let p = 0; p <= 1; p += 0.05) { const r = carry(from, to, p); assert.ok(r.y <= y && r.y >= 0); y = r.y; }
  assert.equal(carry(null, to, 0).still, true); assert.equal(carry(from, { x: NaN, y: 1 }, 0).still, true);
  assert.equal(css(carry(from, to, 0)), 'translate(-10.0px,194.0px) scale(0.8000)');
  assert.equal(seen({ x: 0, y: 30 }, { h: 800 }), false); assert.equal(seen(from, { h: 800 }), true); assert.equal(seen({ x: 0, y: 780 }, { h: 800 }), false);
});
