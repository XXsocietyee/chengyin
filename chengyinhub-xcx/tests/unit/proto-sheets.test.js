'use strict';
// proto/sheetsB-r7-1208:原型 stop.js record / rewards / hintsList、stamps.js recapSheet、platform.js shareCard 的内容,逐条对原型文案。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../../pages/playkit/components/proto-sheets/build.js');

const nodes = [
  { nodeId: 1, name: '东方华尔街的第一排石柱', done: true, picUrl: 'a.jpg', usedHints: ['看石柱'], puzzleScore: 80 },
  { nodeId: 2, name: '窗间浮雕的小心思', done: false, usedHints: [] },
  { nodeId: 3, name: '给 80 号留一张复古底片', done: false },
];

test('record:四行 时 / 站 / 答 / 照,标题是主题名', () => {
  const v = B.recordView({ topicName: '迟到情书', nodes, sec: 20, right: 1, wrong: 2 });
  assert.equal(v.kicker, '我的游玩记录');
  assert.equal(v.title, '迟到情书');
  assert.deepEqual(v.rows.map((r) => r.i + ' ' + r.t), ['时 已玩 1 分钟', '站 完成 1 / 3 站', '答 一次答对 1 题 · 答错 2 次', '照 拍照 1 张']);
});

test('rewards:每站一行,只有站名和右侧状态(完成为 ✓ · 已得,其余序号 · 未到);站名里的「1 · 」去掉', () => {
  const named = nodes.map((n, i) => Object.assign({}, n, { name: (i + 1) + ' · ' + n.name }));
  const v = B.rewardsView({ nodes: named, rewardRows: [{ nodeId: 2, reward: '咖啡券', state: '已领' }] });
  assert.equal(v.title, '每站完成，得一枚城印');
  assert.deepEqual(v.rows.map((r) => [r.i, r.t, r.d, r.r]), [
    ['✓', '东方华尔街的第一排石柱', undefined, '已得'], ['2', '窗间浮雕的小心思', undefined, '已领'], ['3', '给 80 号留一张复古底片', undefined, '未到']]);
});

test('hints:进行中的站;没用过提示时是空态那句', () => {
  const v = B.hintsView({ nodes });
  assert.equal(v.kicker, '提示 · 窗间浮雕的小心思');
  assert.equal(v.title, '这一站还没用提示');
  assert.equal(v.rows.length, 0);
  assert.equal(v.empty, '到站答题时，可以在题目下面要提示，一次一条。');
  const g = B.hintsView({ nodes, gameNodeId: 1, extra: ['看石柱', '数一数'] });
  assert.equal(g.title, '已看过的提示');
  assert.deepEqual(g.rows.map((r) => r.i + r.t), ['1看石柱', '2数一数']);
  assert.equal(B.hintsView({ nodes: [{ nodeId: 9, name: 'x', done: true }] }), null);
});

test('recap:分数 / 站×100,四格读数,评语按比例,收藏按外观叫法', () => {
  const v = B.recapView({ topicName: '迟到情书', nodes, sec: 600, right: 1, km: '0.66', ending: '卷 012 永存', who: '慢邮差老周', kind: 'paper' });
  assert.deepEqual(v.score, { total: '80', of: '分 / 300', w: '26.7%' });
  assert.deepEqual(v.facts.map((f) => f.v + f.k), ['1/3走过的站', '0.66公里', '10分钟', '1一次答对']);
  assert.equal(v.ending, '卷 012 永存');
  assert.equal(v.line, '不急，这条街不会跑，改天我们再走一遍。');
  assert.deepEqual(v.chips, ['全程一次答对', '用了 1 条提示', '拍了 1 张']);
  assert.equal(v.stamps, '路上的邮票 1 / 3');
  assert.equal(B.recapView({ nodes: [], kind: 'stardust' }).ending, '走完了');
  assert.equal(B.recapView({ nodes, ending: '结局 · 卷 012 永存' }).ending, '卷 012 永存');   // 与通关卡同一来源,去掉「结局 · 」
  assert.deepEqual(B.recapView({ nodes: [], hpFull: true }).chips, ['没用一条提示', '生命值全满']);   // 原型新开局两枚
});

test('settings:四个开关接页面原有数据', () => {
  const v = B.settingsView({ who: '慢邮差老周', reducedMotion: false, readingBig: true, narrationOn: false });
  assert.equal(v.title, '游玩设置');
  assert.deepEqual(v.toggles.map((t) => [t.t, t.d, t.on]), [['动态效果', '章节开场与背景动画', true], ['大字号', '阅读文字放大一档', true], ['角色语音', '慢邮差老周 开口说话', false], ['背景音乐', '主题配乐', true]]);
});

test('share:我点亮了 N 处 · 城市;没有码就不出码', () => {
  assert.deepEqual(B.shareView({ topicName: '迟到情书', nodes, city: '天津', cover: 'c.jpg' }), { cover: 'c.jpg', title: '迟到情书', line: '我点亮了 1 处 · 天津', qr: '' });
});

test('卡壳与工具卡、背包同一个 proto-pop/sheet;页面工具行接到这几张卡', () => {
  const root = path.join(__dirname, '../..');
  const json = JSON.parse(fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.json'), 'utf8'));
  assert.equal(json.usingComponents['proto-sheet'], '/components/proto-pop/sheet/index');
  const wxml = fs.readFileSync(path.join(root, 'pages/play/index.wxml'), 'utf8');
  assert.match(wxml, /bindtap="openPSheet" data-k="record"/);
  assert.match(wxml, /bindtap="openPSheet" data-k="hints"/);
  const tools = fs.readFileSync(path.join(root, 'pages/play/components/tools-sheet/index.wxml'), 'utf8');
  assert.match(tools, /catchtap="openSettings"/);
  assert.match(fs.readFileSync(path.join(root, 'pages/play/components/tools-sheet/index.js'), 'utf8'), /page\.openPSheet\('settings'\)/);   // 原型:点「设置」工具卡先收,设置卡单独长出
  const sheets = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxml'), 'utf8');
  assert.match(sheets, /aria-label="好的"/);
  assert.match(sheets, /catchtap="onPref"/);
  // 通关卡的两个按钮(原型 finale「生成分享卡」/「看这一趟的记录」)开这里的分享卡 / 这一趟,而且层级压在通关卡上
  assert.match(wxml, /recap-host bind:continue="closeFinale" bind:save="openPSheet" bind:recap="openPSheet" data-k="share"/);
  assert.match(fs.readFileSync(path.join(root, 'pages/playkit/components/chapter-flip/index.js'), 'utf8'), /if \(this\.data\.recapHost\) \{ this\.triggerEvent\('recap', \{ k: 'recap' \}\)/);
  assert.match(fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxss'), 'utf8'), /\.ps-layer \{[^}]*z-index: 330/);
  assert.ok(!/\.length/.test(sheets), 'WXML 不读 .length:视图层渲染为空(lead DevTools 实测),计数和布尔先在 JS 算好');
});

test('rewardCard:新进背包的物品出「获得 X」小卡;背包满了说先放在待领取;没有新东西不出', () => {
  const { gainCard } = require('../../pages/play/utils/theme-backpack.js');
  const prev = { items: [{ id: 'a', name: '地图' }], pendingRows: [] };
  const got = gainCard(prev, { items: [{ id: 'a', name: '地图' }, { id: 'b', name: '桂花糕', effectText: '体力 +2' }], pendingRows: [] });
  assert.deepEqual([got.g, got.t, got.s], ['桂', '获得 桂花糕', '体力 +2 · 已装进背包']);
  const full = gainCard(prev, { items: prev.items, pendingRows: [{ id: 'p1', name: '创可贴' }] });
  assert.equal(full.s, '背包满了，先放在待领取');
  assert.equal(gainCard(prev, { items: prev.items, pendingRows: [] }), null);
  const css = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/proto-sheets/index.wxss'), 'utf8');
  assert.ok(!/@keyframes/.test(css) && !/transition:\s*all/.test(css));
});
