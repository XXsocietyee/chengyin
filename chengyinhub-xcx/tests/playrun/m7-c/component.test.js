'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { mount } = require('./host.js');
const DIR = path.join(__dirname, '../../../pages/playrun/components/story-ending'), { states } = require(DIR + '/demo.js');
let spec; global.Component = (s) => { spec = s; };
global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, statusBarHeight: 47, screenHeight: 844, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ bottom: 87 }) };
require(DIR + '/index.js');
const count = (i, n) => i.names().filter((x) => x === n).length;
const start = (t, name, more, env) => { t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const i = mount(spec, Object.assign({}, states[name], more), env || {}); return { i, go: (ms) => { for (let k = 0; k < ms; k += 20) t.mock.timers.tick(20); } }; };
const touch = (i, y0, y1) => { i.onTouchStart({ touches: [{ clientX: 100, clientY: y0 }] }); i.onTouchEnd({ changedTouches: [{ clientX: 100, clientY: y1 }] }); };

test('照常演：走完能点；done 一次，memento 连点只有一次', (t) => {
  const { i, go } = start(t, '圆满'); assert.equal(i.data.at, 'solo'); assert.equal(count(i, 'done'), 0);
  go(12000); assert.equal(i.data.at, 'last'); assert.equal(count(i, 'done'), 1);
  i.onTake(); i.onTake(); i.onTake(); go(20000); assert.equal(count(i, 'act:memento'), 1); assert.equal(count(i, 'feel'), 1); assert.equal(count(i, 'done'), 1); i.detach();
});
test('同一份数据再传一遍不重演、不重发；换了内容才重来', (t) => {
  const { i, go } = start(t, '遗憾'); go(12000); i.update({ data: JSON.parse(JSON.stringify(states.遗憾.data)) }); go(5000); assert.equal(count(i, 'done'), 1); assert.equal(i.data.at, 'last');
  i.update({ data: states.圆满.data }); go(12000); assert.equal(count(i, 'done'), 2); i.detach();
});
test('杀掉重进：直接是最后的样子，done 照发一次', (t) => {
  const { i } = start(t, '重进'); assert.equal(i.data.at, 'last'); assert.equal(i.data.cut, true); assert.equal(count(i, 'done'), 1); i.detach();
});
test('没写过话：没有第一屏', (t) => { const { i, go } = start(t, '没写过话'); assert.equal(i.data.solo, null); assert.equal(i.data.at, 'last'); go(3000); assert.equal(count(i, 'done'), 1); i.detach(); });
test('减弱动态：不写、不示范，两屏都在，事件一个不少', (t) => {
  const { i, go } = start(t, '减弱动态'); assert.equal(i.data.cut, true); assert.equal(i.data.at, 'solo'); go(2000); assert.equal(i.data.at, 'solo', '写好了停在那里，不自己走'); touch(i, 600, 400); assert.equal(i.data.at, 'last'); assert.equal(count(i, 'done'), 1);
  let nudged = 0; const set = i.setData; i.setData = (p) => { if (p.nudge) nudged++; set(p); }; go(12000); assert.equal(nudged, 0); touch(i, 700, 702); i.onTake(); assert.equal(count(i, 'act:memento'), 1); i.detach();
});
test('点一下快进；那一下落在「收下」上也不算收下', (t) => {
  const { i, go } = start(t, '圆满'); go(200); touch(i, 700, 702); i.onTake(); assert.equal(i.data.at, 'last'); assert.equal(i.data.cut, true); assert.equal(count(i, 'done'), 1); assert.equal(count(i, 'act:memento'), 0);
  touch(i, 700, 702); i.onTake(); assert.equal(count(i, 'act:memento'), 1); i.detach();
});
test('按钮看得见就能按：字还在出也算收下；上一屏连着点过来的那一下不算，停过手再按才算', (t) => {
  const { i, go } = start(t, '没写过话'); assert.equal(count(i, 'done'), 0); i.onTouchStart({ touches: [{ clientX: 100, clientY: 700 }] }); i.onTake(); assert.equal(count(i, 'act:memento'), 1); assert.equal(count(i, 'done'), 1); assert.equal(i.data.took, true); i.detach(); t.mock.timers.reset();
  const b = start(t, '没写过话'); b.go(100); b.i.update({ page: { tap: Date.now() } }); b.go(300); b.i.onTake(); assert.equal(count(b.i, 'act:memento'), 0); b.go(300); b.i.onTake(); assert.equal(count(b.i, 'act:memento'), 1); b.i.detach();
});
test('没有结局数据：什么都不显示，也不发事件', (t) => { const { i, go } = start(t, '没有结局'); go(6000); assert.equal(i.data.on, false); assert.deepEqual(i.names(), []); i.detach(); });
test('放不下的前几句：overflow 只说一次', (t) => {
  const { i, go } = start(t, '最长遗憾'); go(12000); const o = i.events.filter((e) => e[0] === 'overflow'); assert.equal(o.length, 1); assert.equal(o[0][1].text, o[0][1].lines.join('')); assert.ok(o[0][1].text.startsWith('八点')); assert.ok(!JSON.stringify([i.data.last, i.data.solo, o]).includes('{pet}')); i.detach();
});
test('分两段演：同一个实例从 solo 换到 last（总控的用法），各发一次 done', (t) => {
  const { i, go } = start(t, '圆满', { part: 'solo' }); go(12000); assert.equal(i.data.on, false); assert.deepEqual(i.names(), ['act:drift', 'done']); i.update({ pal: 'red' }); assert.equal(i.data.on, false, '换配色不会又盖上来');
  i.update({ part: 'last' }); assert.equal(i.data.on, true); assert.equal(i.data.at, 'last'); assert.equal(i.data.solo, null); go(3000); assert.equal(count(i, 'done'), 2);
  touch(i, 600, 400); assert.equal(count(i, 'act:memento'), 1); i.detach();
});
test('分两段演：放不下的前几句在演那句话时就说，换到 last 不重复说', (t) => {
  const { i, go } = start(t, '最长遗憾', { part: 'solo' }); assert.equal(count(i, 'overflow'), 1); go(12000); i.update({ part: 'last' }); go(3000); assert.equal(count(i, 'overflow'), 1); i.detach();
});
test('先收着、后打开；页面给 run + page 也能演', (t) => {
  const { i, go } = start(t, '圆满', { show: false }); go(5000); assert.equal(i.data.on, false); assert.deepEqual(i.names(), []);
  i.update({ show: true }); assert.equal(i.data.on, true); go(12000); assert.equal(count(i, 'done'), 1); i.detach();
  const j = mount(spec, { show: true, page: { name: '最后一件失物' }, run: { echo: [{ stop: 8, text: '抱上录音机' }], end: { kind: 'end', total: 10, ok: false, final: true }, ending: { version: 'regret', lines: ['走了。'] } } }, {});
  assert.equal(j.data.lost, true); assert.equal(j.data.solo.label, '你写的：抱上录音机'); assert.equal(j.data.take, '收下纪念'); assert.match(j.data.last.paras[0].label, /掷出 10/); j.detach();
});
test('点下「收下纪念」那一下按钮就变样，留到换屏', (t) => {
  const { i, go } = start(t, '圆满'); go(12000); assert.equal(i.data.took, false); i.onTake(); assert.equal(i.data.took, true); go(2000); assert.equal(i.data.took, true); i.detach();
});
test('离开页面以后不再动', (t) => { const { i, go } = start(t, '圆满'); go(300); const n = i.sets; i.detach(); go(9000); assert.equal(i.sets, n); });
test('拿不到画布：用普通文字，话不能丢', (t) => { const { i, go } = start(t, '圆满'); go(100); assert.equal(i.data.plain, true); assert.match(i.data.solo.text, /抱上录音机/); i.detach(); });
test('样式：没有新动画、没有标签选择器；不写死宠物名', () => {
  const css = fs.readFileSync(DIR + '/index.wxss', 'utf8'); assert.doesNotMatch(css, /@keyframes|clip-path|mix-blend/);
  ['demo.js', 'index.js', 'index.wxml', 'flow.js', 'draw.js'].forEach((f) => assert.doesNotMatch(fs.readFileSync(DIR + '/' + f, 'utf8'), /阿蓬/));
  assert.doesNotMatch(fs.readFileSync(DIR + '/index.js', 'utf8'), /console\.|wx\.vibrate|wx\.request/);
});
test('整段换掉：那句话让开以后，同一个组件接着出最后几行，能收下', (t) => {
  const { i, go } = start(t, '圆满', { part: 'solo' }); go(12000); assert.equal(i.data.on, false);
  i.update({ part: 'last', show: true }); go(12000); assert.equal(i.data.on, true); assert.equal(i.data.at, 'last'); assert.ok(i.data.last);
  i.onTake(); assert.equal(count(i, 'act:memento'), 1); i.detach();
});
test('没写过话却叫它演 solo：马上说 done，不卡住', (t) => { const { i } = start(t, '没写过话', { part: 'solo' }); assert.equal(count(i, 'done'), 1); assert.equal(i.data.on, false); i.detach(); });
