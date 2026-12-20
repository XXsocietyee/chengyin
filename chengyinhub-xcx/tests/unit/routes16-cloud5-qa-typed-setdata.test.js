'use strict';
// routes16 cloud-3 审查 P2-4:playkit-qa 按键不得直接改 this.data.typed(官方 setData 文档:直接改 this.data 会造成数据不一致)。
// 输入值只记在实例上(不渲染),写回视图一律走 setData;玩家删空后重渲染不得拿看不见的旧答案顶上、再交一次。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '../../pages/playkit/components/playkit-qa/index.js');

function load() {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  delete require.cache[FILE];
  try { require(FILE); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function inst(def, data) {
  const writes = [];
  return Object.assign({
    writes,
    data: Object.assign({}, def.data, data),
    setData(p, cb) { writes.push(Object.keys(p)); Object.assign(this.data, p); if (cb) cb(); },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
}
const SYNC_KEY = 'show, options, mode, multi, passed, finished, judge, lastOptionId, lastOptionIds, feedbackText, feedbackImages, sessionId, nodeId';

test('源码:onInput 不再直接赋值 this.data.typed', () => {
  const src = fs.readFileSync(FILE, 'utf8');
  assert.doesNotMatch(src, /this\.data\.typed\s*=[^=]/);
});

test('按键不碰 this.data,也不 setData typed(安卓键盘不被收掉)', () => {
  const def = load();
  const c = inst(def, { mode: 'type', typed: '', ctaDisabled: true });
  c.onInput({ detail: { value: '外' } });
  c.onInput({ detail: { value: '外滩' } });
  assert.equal(c.data.typed, '');
  assert.deepEqual(c.writes.flat().filter((k) => k === 'typed'), []);
  let sent = null; c.triggerEvent = (n, d) => { sent = d; };
  c.onSubmitText();
  assert.deepEqual(sent, { mode: 'type', input: '外滩' }, '提交的是玩家此刻框里的字');
});

test('答错后玩家删空,页面回写 kit 时:框为空、按钮灰、不再交看不见的旧答案', () => {
  const def = load();
  const c = inst(def, { show: true, mode: 'type', typed: 'abc', sessionId: 1, nodeId: 2, attempts: 1, options: [] });
  c._qaIdentity = JSON.stringify(['1', '2']); c._qaVisible = true; c._submittedText = 'abc';
  c.onInput({ detail: { value: '' } });
  def.observers[SYNC_KEY].call(c, true, [], 'type', false, false, false);
  assert.equal(c.data.typed, '', 'data 与玩家删空后的输入框一致');
  assert.equal(c.data.ctaDisabled, true);
  let submitted = 0; c.triggerEvent = () => { submitted++; };
  c.onSubmitText();
  assert.equal(submitted, 0);
});

test('没再改输入时,回写照旧保留已提交那句(F02 负控)', () => {
  const def = load();
  const c = inst(def, { show: true, mode: 'type', typed: '', sessionId: 1, nodeId: 2, attempts: 1, options: [] });
  c._qaIdentity = JSON.stringify(['1', '2']); c._qaVisible = true; c._submittedText = 'abc';
  def.observers[SYNC_KEY].call(c, true, [], 'type', false, false, false);
  assert.equal(c.data.typed, 'abc');
  assert.equal(c.data.ctaDisabled, false);
});
