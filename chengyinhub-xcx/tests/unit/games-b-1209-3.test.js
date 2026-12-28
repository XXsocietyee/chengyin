'use strict';
// GAMES-B 1209 · 第 3 组:竞猜 / 混音台 / 找不同 / 作品命名 / 留言。docs/handoff/proto-parity-1208/AUDIT-GAMES.md lane B。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function load(kit) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b;
  global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function mount(def, props) {
  const inst = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: true }, props),
    setData(p) { Object.assign(this.data, p); }, triggerEvent() {}, selectComponent: () => null }, def.methods);
  return inst;
}

test('竞猜:押完那句照原型 due「明天 15:00 公布」', () => {
  const def = load('predict');
  const key = Object.keys(def.observers).find((k) => k.includes('closeAtHour'));
  const inst = mount(def, { options: [{ key: 'A', label: '甲' }], closeAtHour: 12, revealDays: 1, revealHour: 15 });
  inst._paint = () => {};
  def.observers[key].call(inst, true);
  assert.equal(inst.data.waitLabel, '明天 15:00 公布');
});

test('混音台:「播放这一段」再点是从头再放,不变成「停止」(原型 play())', () => {
  const wxml = read(KIT + 'playkit-mixer/index.wxml');
  assert.ok(!/停止/.test(wxml));
  assert.match(read(KIT + 'playkit-mixer/index.js'), /onPlay\(\) \{\n(?:\s+if \(this\.data\.art[^\n]*\n)?\s+const src/);
});

test('找不同:第三次没点中 → 红字「提示：<作者提示>」(原型 tries === 3);没写提示只出 ✗', () => {
  const def = load('hidden');
  const inst = mount(def, { show: true, hint: '在画面右半边' });
  inst._dropPending = () => {};
  for (const n of [0, 1, 2]) def.observers.used.call(inst, n);
  assert.equal(inst.data.gres, null);
  def.observers.used.call(inst, 3);
  assert.equal(inst.data.gres.ok, false);
  assert.equal(inst.data.gres.t, '提示：在画面右半边');
  def.lifetimes.detached.call(inst);
  const none = mount(def, { show: true, hint: '' });
  none._dropPending = () => {};
  for (const n of [0, 1, 2]) def.observers.used.call(none, n);
  assert.equal(none.data.gres, null);
  // 2026-12-10 FEEDBACK-C:没写提示也照原型 api.bad 那一下出 ✗(震 + 红波),只是不编那一句
  def.observers.used.call(none, 3);
  assert.equal(none.data.gres.ok, false);
  assert.equal(none.data.gres.t, '');
  assert.match(read(KIT + 'playkit/index.wxml'), /used="\{\{kit\.used\}\}" hint="\{\{kit\.hint\}\}"/);
  assert.match(read('pages/play/utils/playkit-view.js'), /hint: seg\.hint \|\| ''/);
});

test('作品命名:宿主把服务端的 maxLength 传下去;留言缺省 60 字(原型 maxlength 60)', () => {
  // 作品命名(diyName)业主 12-27 同意删除;留言那一条照旧把服务端上限传下去
  assert.match(read(KIT + 'playkit/index.wxml'), /<cy-playkit-note [^>]*max-length="\{\{kit\.maxLength\}\}"/);
  assert.equal(load('note').properties.maxLength.value, 60);
  assert.match(read('pages/play/utils/playkit-view.js'), /maxLength: Number\(seg\.maxLength\) \|\| 60/);
});
