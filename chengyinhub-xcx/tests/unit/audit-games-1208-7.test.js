'use strict';
// AUDIT-GAMES 1208 · 第 7 组(业主 2026-12-09 截图「弹窗位置不对,没有成功 / 失败反馈」):
//   ① 选项问答回执一到整列重建,交上去的那条要按回执标 ✓ / ✗,本地选中重建后还在;
//   ② 故事流里对准玩法块时对准块内锚点(让出顶栏 / 雷达行),不对准块本身。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function loadQa() {
  let def = null;
  const file = path.join(ROOT, 'pages/playkit/components/playkit-qa/index.js');
  const sandbox = {
    Component(d) { def = d; }, Behavior: (b) => b, console, Date, Math, JSON, Number, String, Array, Object, Promise,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    getApp: () => ({ globalData: {} }), getCurrentPages: () => [],
    wx: { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {} },
    require(id) {
      if (id.includes('reduced-motion') || id.endsWith('/gk-answer.js')) return {};
      if (id.includes('/motion.js')) return { haptic() {} };
      if (id.includes('media-denied')) return { guideIfDenied() { return false; } };
      if (id.endsWith('/utils/toast.js')) return () => {};
      if (id.includes('playkit-questo')) return require('../../pages/play/utils/playkit-questo.js');
      if (id.endsWith('/utils/letter-pool.js')) return require('../../pages/playkit/utils/letter-pool.js');
      if (id.endsWith('/utils/hand-mark.js')) return require('../../pages/playkit/utils/hand-mark.js');
      if (id.endsWith('/utils/gk-result.js')) return { judge() {}, ok() {}, bad() {}, reset() {}, clearTimers() {} };
      if (id.endsWith('/utils/mistake-cooldown.js')) return require('../../pages/playkit/utils/mistake-cooldown.js');
      throw new Error('unexpected require ' + id);
    },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  const key = Object.keys(def.observers).find((k) => k.startsWith('show, options,'));
  function mount(props) {
    const data = {};
    for (const [k, v] of Object.entries(def.properties)) data[k] = v && typeof v === 'object' && 'value' in v ? JSON.parse(JSON.stringify(v.value === undefined ? null : v.value)) : null;
    Object.assign(data, JSON.parse(JSON.stringify(def.data)), props);
    const inst = Object.assign({ data, setData(p) { Object.assign(this.data, p); }, triggerEvent() {}, selectComponent: () => null }, def.methods);
    const run = () => def.observers[key].apply(inst, key.split(', ').map((k) => inst.data[k]));
    return { inst, run };
  }
  return mount;
}
const OPTS = [{ id: 'a', text: '《东方红》' }, { id: 'b', text: '《茉莉花》' }, { id: 'c', text: '钟声' }];
const base = { show: true, mode: 'pick', options: OPTS, judge: true, multi: false, sessionId: 's1', nodeId: 'n1' };

test('答对(没揭晓答案):交上去的那条标 is-right —— 收起后不再是一条空卡', () => {
  const { inst, run } = loadQa()(Object.assign({}, base));
  run();
  Object.assign(inst.data, { passed: true, finished: true, lastOptionId: 'a', attempts: 1 });
  run();
  assert.deepEqual(inst.data.optionList.map((o) => o.state), ['is-right', '', '']);
});

test('答错没结束:交上去的那条标 is-wrong(行内 ✗),确认按钮灰着等重选', () => {
  const { inst, run } = loadQa()(Object.assign({}, base));
  run();
  Object.assign(inst.data, { passed: false, finished: false, lastOptionId: 'b', attempts: 1 });
  run();
  assert.deepEqual(inst.data.optionList.map((o) => o.state), ['', 'is-wrong', '']);
  assert.equal(inst.data.ctaDisabled, true);
});

test('点了一条再被页面重赋 options:选中还在,确认还能按', () => {
  const { inst, run } = loadQa()(Object.assign({}, base));
  run();
  inst.onPick({ currentTarget: { dataset: { i: 2 } } });
  assert.equal(inst.data.optionList[2].state, 'is-on');
  inst.data.options = OPTS.map((o) => Object.assign({}, o));
  run();
  assert.equal(inst.data.optionList[2].state, 'is-on');
  assert.equal(inst.data.ctaDisabled, false);
});

test('行内 ✓ / ✗ 记号由行状态出(原型 markIn)', () => {
  assert.match(read('pages/playkit/components/playkit-qa/index.wxml'), /<cy-gk-mark wx:if="\{\{item\.state === 'is-right' \|\| item\.state === 'is-wrong'\}\}"/);
});

test('故事流对准玩法块用块内锚点 chapter-kit-(让出顶栏),块已铺好时每站也对准一次', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /\(hit\.kind === 'kit' \|\| hit\.kind === 'journeyCheck'\) \? 'chapter-kit-' : 'chapter-game-'/);
  assert.match(js, /\(kitPara \? 'chapter-kit-' : 'chapter-game-'\) \+ nodeId/);
  assert.match(js, /const aimOnly = inline && this\.data\.chapterFull && kitLaid && this\._kitAimedFor !== String\(this\._playKitNodeId\);/);
  assert.match(read('pages/play/index.wxml'), /<template name="chfullKitAnchor"><view class="chfull__kit-anchor" id="\{\{'chapter-kit-' \+ item\.nodeId\}\}"/);
});
