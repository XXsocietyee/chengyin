// proto/flow-1210:完成的站在正文里留一张卡,写着这一站的结果(原型 stop.js paintCard / nextCard 点击提示)。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const flowWalk = require('../../pages/play/utils/flow-walk.js');

const nodes = [
  { nodeId: 11, name: '1 · 红砖街角', lat: 31.2, lng: 121.4, done: true },
  { nodeId: 12, name: '永嘉路的老名字', lat: 31.21, lng: 121.41, done: true, reveal: ' 西爱咸斯路\n' },
  { nodeId: 13, name: '慎成里', lat: 31.22, lng: 121.42, done: true, completionMode: 'SKIPPED', reveal: '不该给跳过的人看' },
];

test('卡面:第 N 站 · 已完成 + 结果;编号按整条路线,站名去掉手写序号', () => {
  const a = flowWalk.doneStopCard(nodes[0], nodes, 'dusk');
  assert.deepEqual(a, { kind: 'stopdone', nodeId: 11, mood: 'dusk', k: '第 1 站 · 已完成', name: '红砖街角', result: '已完成' });
  const b = flowWalk.doneStopCard(nodes[1], nodes, '');
  assert.equal(b.k, '第 2 站 · 已完成');
  assert.equal(b.result, '西爱咸斯路', '完成后服务端下发的那句,去掉首尾空白和换行');
});

test('跳过的站写「已跳过」,不写答案;过长的结果截到 60 字', () => {
  assert.equal(flowWalk.doneStopCard(nodes[2], nodes).result, '已跳过');
  const long = flowWalk.doneStopCard({ nodeId: 12, name: 'x', reveal: '字'.repeat(80) }, nodes).result;
  assert.equal(long.length, 61);
  assert.ok(long.endsWith('…'));
});

test('点卡 = 轻提示「站名 · 结果」(原型 stop.js:30)', () => {
  const said = [];
  const page = Object.assign({ data: { chapterParas: [flowWalk.doneStopCard(nodes[1], nodes)] }, diegetic: (m) => said.push(m) }, flowWalk.methods({}));
  page.onDoneStopTap({ currentTarget: { dataset: { nodeid: '12' } } });
  page.onDoneStopTap({ currentTarget: { dataset: { nodeid: '99' } } });
  assert.deepEqual(said, ['永嘉路的老名字 · 西爱咸斯路']);
});

test('正文:完成的站先放卡再接手记;只在有外观的主题、非只读回看时出;WXML 仍是一个 .chfull__para 里的一支', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /if \(this\.data\.lookOn && !readOnly\) items\.push\(flowWalk\.doneStopCard\(n, nodes, curMood\)\); const kitHere/);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /wx:elif="\{\{item\.kind === 'stopdone'\}\}" class="nxd" data-nodeid="\{\{item\.nodeId\}\}" catchtap="onDoneStopTap"/);
  assert.ok(!/stopdone[^\n]*\.length/.test(wxml), 'WXML 不取 .length');
  const css = read('pages/play/flow.wxss');
  assert.match(css, /\.nxd--press\{ transform:scale\(\.985\); \}/);
  assert.match(css, /\.play--reduced-motion \.nxd\{ transition:none; \}/);
});
