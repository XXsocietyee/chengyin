'use strict';
// AUDIT-GAMES 1208 · 第 1 组(问答 / 推理):docs/handoff/proto-parity-1208/AUDIT-GAMES.md 摘要 #1–#4。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const KIT = 'pages/playkit/components/';

test('toList:数组原样,{0:…} 对象按序拉平,其它为空', () => {
  const { toList } = require('../../pages/playkit/utils/kit-list.js');
  const a = [1, 2];
  assert.equal(toList(a), a);
  assert.deepEqual(toList({ 1: 'b', 0: 'a', x: 'skip' }), ['a', 'b']);
  assert.deepEqual(toList(null), []);
  assert.deepEqual(toList('ab'), []);
});

test('分支 / 排序 / 分类 / 以物换物的 WXML 不读 .length(计数在 JS 里算好)', () => {
  for (const k of ['playkit-branch', 'playkit-sort', 'playkit-classify', 'playkit-barter']) {
    const wxml = read(KIT + k + '/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/\.length/.test(wxml), k + ' 的 WXML 里还有 .length');
  }
  assert.match(read(KIT + 'playkit-branch/index.wxml'), /optCount > 1/);
  assert.match(read(KIT + 'playkit-sort/index.wxml'), /index === lastIdx/);
});

test('以物换物预演视图带 goalCount,且 {0:…} 形状的目标也认', () => {
  const plan = require('../../pages/playkit/utils/barter-plan.js');
  const v = plan.view({ items: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], start: ['a'], goals: [{ id: 'g', item: 'b', label: 'B' }], offers: [] }, [], {});
  assert.equal(v.goalCount, v.goals.length);
});

test('错答冷却随错次数涨:clamp(基数 × 第几次错, 2, 30);基数 0 不冷却(原型 hints.js cool)', () => {
  const { escalatedSeconds } = require('../../pages/playkit/utils/mistake-cooldown.js');
  assert.equal(escalatedSeconds(0, 3), 0);
  assert.equal(escalatedSeconds(1, 1), 2);
  assert.equal(escalatedSeconds(3, 2), 6);
  assert.equal(escalatedSeconds(8, 5), 30);
  assert.equal(escalatedSeconds(3, 0), 3);
});

test('问答:冷却走共享模块、原型文案、冷却中与判错那条都不接点', () => {
  const js = read(KIT + 'playkit-qa/index.js');
  const wxml = read(KIT + 'playkit-qa/index.wxml');
  assert.ok(!/function startCooldown/.test(js), '问答里不再留一份冷却拷贝');
  assert.match(js, /escalatedSeconds\(this\.data\.mistakeCooldownSec/);
  assert.match(wxml, /先别急，\{\{cooldownLeft\}\} 秒后再/);
  assert.ok(!/线索核对冷却中/.test(wxml));
  assert.match(wxml, /qa__opts--cool/);
  const onPick = js.slice(js.indexOf('onPick(e) {'), js.indexOf('onPick(e) {') + 600);
  assert.match(onPick, /cooldownLeft > 0\) return/);
  assert.match(onPick, /picked\.state === 'is-wrong'\) return/);
});

test('排序 / 连线 / 分类判错那句 2.2s 淡、2.7s 收(原型 api.bad)', () => {
  const gk = require('../../pages/playkit/utils/gk-result.js');
  const realSetTimeout = global.setTimeout;
  const queue = [];
  // 假钟:只记下时长,手动一个个跑(不靠真时间,CI 慢机也稳)
  global.setTimeout = (fn, ms) => { queue.push({ fn, ms }); return queue.length; };
  try {
    const comp = { data: { verdict: 'no', fbFade: false }, setData(d) { Object.assign(this.data, d); } };
    gk.fadeBad(comp, 'no');
    assert.equal(queue.length, 1);
    assert.equal(queue[0].ms, 2200);
    queue[0].fn();
    assert.equal(comp.data.fbFade, true);
    assert.equal(queue[1].ms, 500);
    queue[1].fn();
    assert.equal(comp.data.verdict, '');
    assert.equal(comp.data.fbFade, false);
  } finally { global.setTimeout = realSetTimeout; }
  // 真机 1219(K5):排序 / 连线 / 分类判错那句(作者的失败回复或兜底句)不再定时淡掉,留到下一次判定 —— 三个组件都不再调 fadeBad
  for (const k of ['playkit-sort', 'playkit-match', 'playkit-classify']) {
    assert.doesNotMatch(read(KIT + k + '/index.js'), /gkResult\.fadeBad\(/, k);
    assert.match(read(KIT + k + '/index.wxml'), /\(feedback \|\| /, k + ' 有作者回复就写作者回复');
  }
});

test('结果行的时长接慢放钩子 getApp().globalData.motionScale', async () => {
  const gk = require('../../pages/playkit/utils/gk-result.js');
  const realSetTimeout = global.setTimeout;
  const realGetApp = global.getApp;
  const fired = [];
  global.getApp = () => ({ globalData: { motionScale: 4 } });
  global.setTimeout = (fn, ms) => { fired.push(ms); return 0; };
  try {
    gk.fadeBad({ data: { verdict: 'no' }, setData() {} }, 'no');
    assert.deepEqual(fired, [8800]);
  } finally { global.setTimeout = realSetTimeout; global.getApp = realGetApp; }
});
