'use strict';
// r17 L09(#9 代价与计分 / #10 提示梯 v2):客户端只显示服务端算好的代价、冷却、机会与提示层文案。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const panel = require('../../pages/play/utils/play-help-panel.js');

const view = (layers, extra) => Object.assign({ enabled: true, runId: 1, nodeId: 2, layers }, extra);

test('提示梯 v2:级别 · 分类标签、到站免费、ANSWER 门槛全部搬服务端原句', () => {
  const p = panel.project(view([
    { level: 1, type: 'TEXT', usable: true, unlocked: false, free: true, costPoints: 0, freeReason: 'ARRIVAL', tag: '去哪看 · 地点' },
    { level: 2, type: 'TEXT', usable: true, unlocked: false, free: false, costPoints: 10, tag: '怎么做 · 操作' },
    { level: 4, type: 'ANSWER', usable: true, unlocked: false, free: false, costPoints: 30, locked: true, unlockInSec: 60, lockText: '先试一次或 60 秒后', tag: '答案 · 动机' },
  ], { hintReady: { wrong: 2, idleSec: 90, wrongCount: 0, sinceArrivalSec: 30, ready: false, autoOpen: false }, direction: { available: true, free: true } }));
  assert.equal(p.rows[0].tag, '去哪看 · 地点');
  assert.equal(p.rows[0].action, '到站免费');
  assert.equal(p.rows[1].state, 'gated');
  assert.equal(p.rows[2].answer, true);
  assert.equal(p.ready, false);
  assert.equal(p.direction, true);
  const locked = panel.project(view([{ level: 4, type: 'ANSWER', usable: true, unlocked: false, locked: true, lockText: '先试一次', costPoints: 0 }]));
  assert.equal(locked.rows[0].state, 'locked');
  assert.equal(locked.rows[0].action, '先试一次');
});

test('旧阶梯没有 v2 字段时行与文案不变', () => {
  const p = panel.project(view([{ level: 1, type: 'TEXT', usable: true, unlocked: false, free: false, costPoints: 5 }]));
  assert.equal(p.rows[0].state, 'cost');
  assert.equal(p.rows[0].tag, '');
  assert.equal(p.rows[0].action, '5 积分');
  assert.ok(!p.ready);
});

test('成绩明细多一行答错扣分(只在服务端给了才显示)', () => {
  const lines = panel.receiptView({ scoreState: 'SCORED', baseScore: 100, helpDeduction: 30, wrongDeduction: 30, wrongCount: 2, netScore: 40, levels: [] }).lines;
  assert.ok(lines.some(l => l.k === '答错扣分' && l.v === '-30'));
  assert.ok(!panel.receiptView({ scoreState: 'SCORED', baseScore: 100, netScore: 100, levels: [] }).lines.some(l => l.k === '答错扣分'));
});

test('看答案先确认「这一站记 0 分」并带 confirmZeroScore;入口脉动不自动打开', () => {
  const sent = [];
  const m = panel.methods((url, method, data) => { sent.push({ url, data }); return Promise.resolve({ code: 200, data: { level: 4, type: 'ANSWER', content: '甲' } }); });
  let modalOpts = null;
  const store = {};
  global.wx = { showModal: o => { modalOpts = o; o.success({ confirm: true }); },
    getStorageSync: k => (store[k] ? JSON.parse(store[k]) : undefined), setStorageSync: (k, v) => { store[k] = JSON.stringify(v); } };
  global.getApp = () => ({ getUserID: () => '7' });
  const page = Object.assign({}, m, { data: { helpPanel: { enabled: true, busy: false, readyAfter: { wrong: 2 },
    rows: [{ level: 4, type: 'ANSWER', state: 'cost', cost: 30, label: '答案', answer: true }] }, game: { nodeId: 2 } },
    _routeState: { sessionId: 1 }, setData(patch) { Object.assign(this.data, patch); } });
  page.noteHelpWrong(1);
  assert.ok(!page.data.helpPanel.ready);
  page.noteHelpWrong(2);
  assert.equal(page.data.helpPanel.ready, true);
  assert.equal(page.data.helpPanel.show, undefined, '脉动不打开面板');
  page.tapHelpRow({ currentTarget: { dataset: { level: 4 } } });
  assert.equal(modalOpts.content, '这一站记 0 分');
  assert.equal(sent[0].data.confirmZeroScore, true);
});

test('作答:服务端冷却 / 机会用完 / 代价行都走服务端字段', () => {
  const js = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.js'), 'utf8');
  assert.match(js, /r\.errorCode === 'ANSWER_COOLDOWN'/);
  assert.match(js, /r\.errorCode === 'ANSWER_TRIES_EXHAUSTED'/);
  assert.match(js, /costLine: \(node\.answerCost \|\| \{\}\)\.line/);
  assert.match(js, /d\.retryAfterSec != null \? d\.retryAfterSec : cooldownSecondsFor/);
  assert.match(js, /r\.errorCode === 'ANSWER_LOCKED'/);
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.wxml'), 'utf8');
  assert.match(wxml, /\{\{costLine \|\| '当前最高 ' \+ puzzleScoreCap \+ ' 解谜分'\}\}/);
  assert.match(wxml, /gp2__ctl-a--ready/);
});
