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
  assert.deepEqual(a, { kind: 'stopdone', nodeId: 11, mood: 'dusk', k: '第 1 站 · 已完成', name: '红砖街角', result: '已完成', mine: '', mineImg: '', ans: '', same: false, echo: null });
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

test('正文:完成的站先放卡再接手记;每个主题都出(STORY-FLOW 1211 业主通用规则)、只读回看不出;WXML 仍是一个 .chfull__para 里的一支', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /if \(!readOnly\) items\.push\(flowWalk\.doneStopCard\(n, nodes, curMood, this\._mineFor\(n\.nodeId\)\)\); const kitHere/);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /wx:elif="\{\{item\.kind === 'stopdone'\}\}" class="nxd" data-nodeid="\{\{item\.nodeId\}\}" catchtap="onDoneStopTap"/);
  assert.ok(!/stopdone[^\n]*\.length/.test(wxml), 'WXML 不取 .length');
  assert.equal((wxml.match(/<template is="nxdBody" data="\{\{item\}\}" \/>/g) || []).length, 2, '当前章与前几章共用一份卡面');
  const css = read('pages/play/flow.wxss');
  assert.match(css, /\.nxd--press\{ transform:scale\(\.985\); \}/);
  assert.match(css, /\.play--reduced-motion \.nxd\{ transition:none; \}/);
});

test('STORY-FLOW 1211:你的答案 + 答案;相同只写一行答案;没有本机记录只写揭晓的答案;跳过的不写', () => {
  const n = { nodeId: 12, name: '永嘉路', lat: 31.2, lng: 121.4, done: true, reveal: '西爱咸斯路' };
  const wrong = flowWalk.doneStopCard(n, nodes, '', { t: '霞飞路' });
  assert.deepEqual([wrong.mine, wrong.ans, wrong.same], ['霞飞路', '西爱咸斯路', false]);
  const right = flowWalk.doneStopCard(n, nodes, '', { t: ' 西爱咸斯路 ' });
  assert.deepEqual([right.mine, right.ans, right.same, right.result], ['', '', true, '西爱咸斯路']);
  const none = flowWalk.doneStopCard(n, nodes, '', null);
  assert.deepEqual([none.mine, none.ans, none.same, none.result], ['', '', false, '西爱咸斯路'], '换了设备:只有揭晓的答案');
  const photo = flowWalk.doneStopCard(n, nodes, '', { t: '', img: 'https://cdn/p.jpg' });
  assert.deepEqual([photo.mineImg, photo.ans], ['https://cdn/p.jpg', '西爱咸斯路']);
  assert.equal(flowWalk.doneStopCard(n, nodes, '', { img: 'javascript:alert(1)' }).mineImg, '', '只认图片地址');
  const skip = flowWalk.doneStopCard(Object.assign({}, n, { completionMode: 'SKIPPED' }), nodes, '', { t: '霞飞路', img: 'https://cdn/p.jpg' });
  assert.deepEqual([skip.mine, skip.mineImg, skip.ans, skip.result], ['', '', '', '已跳过']);
  const said = [];
  const page = Object.assign({ data: { chapterParas: [wrong] }, diegetic: (m) => said.push(m) }, flowWalk.methods({}));
  page.onDoneStopTap({ currentTarget: { dataset: { nodeid: 12 } } });
  assert.deepEqual(said, ['永嘉路 · 你的答案 霞飞路 · 答案 西爱咸斯路']);
});
