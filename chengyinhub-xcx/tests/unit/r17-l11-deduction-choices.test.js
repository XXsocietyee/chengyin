'use strict';
// r17 L11:#12 多槽指认 + closeHint,#13 分支 remember + 章节条件 ENV_IN。客户端只搬运服务端事实。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const questo = require('../../pages/playkit/utils/playkit-questo.js');
const view = require('../../pages/play/utils/playkit-view.js');
const vocabulary = require('../../pages/publish/utils/publish/story-vocabulary.js');
const route = require('../../pages/publish/utils/publish/topic-route-graph.js');

test('#12 指认 kit 带出陈述槽(服务端公开面原样)与「≤N 处错」那一句', () => {
  const slots = [{ id: 'how', label: '怎么做到的', options: [{ id: 'h1', label: '换药' }, { id: 'h2', label: '翻窗' }] }];
  const kit = view.pickPlayKit({ status: 'RUNNING', accusation: { enabled: true, suspects: [{ id: 'o1', name: '甲' }], slots, closeHint: 2 },
    playKit: { qa: { mode: 'PICK', options: [{ id: 'o1', label: '甲' }], attempts: 1 } } }, new Date());
  assert.equal(kit.type, 'accusation');
  assert.deepEqual(kit.slots, slots);
  assert.equal(kit.closeLine, '很接近了：2 处或更少错误');
  const legacy = view.pickPlayKit({ status: 'RUNNING', accusation: { enabled: true, suspects: [], closeHint: 7 },
    playKit: { qa: { mode: 'PICK', options: [] } } }, new Date());
  assert.deepEqual(legacy.slots, []);
  assert.equal(legacy.closeLine, '');
  assert.deepEqual(questo.accusationKit({ accusation: {} }, {}, null).slots, []);
});

test('#12 多槽指认走 SUBMIT_ACCUSATION,旧的只选人仍是 SUBMIT_QA', () => {
  assert.equal(view.serverAction('accusation', 'accuse'), 'SUBMIT_ACCUSATION');
  assert.equal(view.serverAction('accusation', 'submit'), 'SUBMIT_QA');
  assert.deepEqual(view.serverPayload('accusation', 'accuse', { suspectId: 'o2', slots: { how: 'h1', why: 'w2' } }),
    { suspectId: 'o2', slots: { how: 'h1', why: 'w2' } });
});

test('#12 closeHint 接在排序 / 分类 / 连线的失败回复后面;答对不出', () => {
  const base = { status: 'RUNNING' };
  const sort = view.pickPlayKit(Object.assign({}, base, { playKit: { sort: { prompt: '排', items: [{ id: 'a' }, { id: 'b' }], attempts: 1, lastCorrect: false, closeHint: 2 } } }), new Date());
  assert.equal(sort.type, 'sort');
  assert.match(sort.feedback, /2 处或更少错误/);
  const passed = view.pickPlayKit(Object.assign({}, base, { playKit: { classify: { prompt: '分', bins: [], items: [], passed: true, closeHint: 2 } } }), new Date());
  assert.equal(passed.type, 'classify');
  assert.doesNotMatch(passed.feedback || '', /处或更少/);
});

test('#12 指认组件:陈述槽没选齐不能确认;选齐抛 accuse', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-accusation/index.js'), 'utf8');
  assert.match(src, /if \(n && !this\.data\.slotsReady \|\| !holdSubmit\(this\)\) return;/);
  assert.match(src, /triggerEvent\(n \? 'accuse' : 'submit', n \? \{ suspectId: pick\.id, slots: this\.data\.picks \} : \{ optionId: pick\.id \}\)/);
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit/index.wxml'), 'utf8');
  assert.match(wxml, /slot-list="\{\{kit\.slots\}\}" close-line="\{\{kit\.closeLine\}\}"[\s\S]*bind:accuse="onAccuse"/);
});

test('#13 分支 remember → 「X会记住这件事」,没写就不出', () => {
  const step = { id: 's2', title: '', body: '', options: [{ id: 'a', label: 'A' }] };
  const kit = view.pickPlayKit({ status: 'RUNNING', playKit: { branch: { currentStepId: 's2', currentStep: step, remember: '老周' } } }, new Date());
  assert.equal(kit.type, 'branch');
  assert.equal(kit.remember, '老周会记住这件事');
  const none = view.pickPlayKit({ status: 'RUNNING', playKit: { branch: { currentStepId: 's2', currentStep: step } } }, new Date());
  assert.equal(none.remember, '');
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-branch/index.wxml'), 'utf8');
  assert.match(wxml, /wx:if="\{\{remember\}\}"/);
});

test('#13 story-vocabulary 补 ENV_IN:形状校验与预演求值同服务端(缺快照 = unknown)', () => {
  assert.ok(vocabulary.conditions.includes('ENV_IN'));
  const errors = [];
  vocabulary.validateCondition({ op: 'ENV_IN', key: 'weather', values: ['rain'] }, 'c', 0, new Set(), (p, m) => errors.push(m), () => {});
  assert.deepEqual(errors, []);
  vocabulary.validateCondition({ op: 'ENV_IN', key: 'mood', values: ['RAIN', 'RAIN'] }, 'c', 0, new Set(), (p, m) => errors.push(m), () => {});
  assert.equal(errors.length, 2);
  const cond = { op: 'ENV_IN', key: 'weather', values: ['rain', 'unknown'] };
  assert.equal(vocabulary.conditionValue(cond, { environment: { weather: 'rain' } }), true);
  assert.equal(vocabulary.conditionValue(cond, {}), true, '缺快照按 unknown');
  assert.equal(vocabulary.conditionValue({ op: 'ENV_IN', key: 'weather', values: ['sunny'] }, {}), false);
  const graph = { schemaVersion: 1, startNodeId: '11', terminalNodeIds: ['12'], variables: {},
    edges: [{ id: 'go', fromNodeId: '11', toNodeId: '12', trigger: { type: 'CHOICE', outcomeCode: 'GO' }, conditions: [cond], effects: [] }], fallbacks: [] };
  assert.equal(route.validate(graph, [{ id: '11' }, { id: '12' }]).valid, true);
});
