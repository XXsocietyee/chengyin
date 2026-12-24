'use strict';
// z25 真机(theme-pass-1219 REPORT z25 / Q45 / Q47)由 kits 车道转来的几条 P2。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('z25 (a) 分支只有一条(纠正段):不画可勾的选项,直接一颗主按钮写选项原文,点它即确认', () => {
  const wxml = read('pages/playkit/components/playkit-branch/index.wxml');
  assert.match(wxml, /class="br__opts gk-opts \{\{gkAns\}\}" wx:elif="\{\{!isEnd && optCount > 1\}\}"/, '一条时不再出选项行');
  assert.match(wxml, /wx:if="\{\{!isEnd && !ghosts && optCount === 1\}\}" data-i="\{\{0\}\}" bindtap="onPick"[\s\S]*?>\{\{opts\[0\]\.t\}\}<\/view>/);
  assert.match(wxml, /wx:if="\{\{!isEnd && optCount > 1\}\}" bindtap="onConfirm"/, '多条仍是先选后确认');
  // 行为:点这一颗 = onPick(0) → 一条时直接 onConfirm,报 choose
  let def;
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812 }) };
  const file = path.join(ROOT, 'pages/playkit/components/playkit-branch/index.js');
  delete require.cache[file];
  require(file);
  const vm = Object.assign({}, def.methods, { data: Object.assign({ options: [{ id: 'o1', t: '就按齐大爷说的记' }], writable: true }, def.data) });
  vm.setData = (p) => Object.assign(vm.data, p);
  const events = [];
  vm.triggerEvent = (n, d) => events.push([n, d]);
  vm.onPick({ currentTarget: { dataset: { i: 0 } } });
  assert.deepEqual(events, [['choose', { index: 0, optionId: 'o1' }]]);
});

test('z25 (b) 记录页「辅助完成」写明原因:罗盘「已经看到它了」是服务端放行的跳过(SKIPPED),标签带「N 站跳过」;已通关不变', () => {
  const v = require('../../subpackageJourney/utils/journey-view.js');
  const nodes = [{ nodeId: 1, completionMode: 'SOLVED' }, { nodeId: 2, completionMode: 'SKIPPED' }];
  assert.equal(v.reportView({ runState: 'COMPLETED', completionKind: 'ASSISTED_COMPLETION', nodes }).result, '辅助完成 · 1 站跳过');
  assert.equal(v.reportView({ runState: 'COMPLETED', completionKind: 'LEGITIMATE_COMPLETION', nodes: [nodes[0]] }).result, '已通关');
  // 服务端口径:任一节点 REVEALED / SKIPPED 即辅助;罗盘跳过写 SKIPPED(PlayNodeCompletionApplication sensorStationSkipped)
  const app = fs.readFileSync(path.join(ROOT, '../chengyinhub-admin/src/main/java/com/chengyinhub/web/service/play/PlayerRunReportApplication.java'), 'utf8');
  assert.match(app, /COMPLETION_REVEALED\.equals\(completionMode\)\s*\|\| PuzzleScorePolicy\.COMPLETION_SKIPPED\.equals\(completionMode\)\) \{\s*assisted = true;/);
});

test('z25 (c) 一次答对:分支站(选剧情,选错走纠正段)与跳过放行的站不记进 firsts;答题一次过照记', () => {
  const src = read('pages/play/utils/play-fly.js');
  const body = src.slice(src.indexOf('    _noteFirstTry(node) {'), src.indexOf('    /** 一次答对 = '));
  const noteFirstTry = new Function('storyResume', 'return function ' + body.trim().replace(/,\s*$/, ''));
  const store = {};
  const storyResume = { read: () => store, patch: (_s, p) => Object.assign(store, p) };
  const fn = noteFirstTry(storyResume);
  const page = (kit) => ({ _kit: () => kit, _runSessionScope: () => ({}) });
  fn.call(page({ type: 'branch', attempts: 1, failureSeq: 0 }), { nodeId: 11 });
  fn.call(page({ type: 'compass', skipped: true }), { nodeId: 2 });
  fn.call(page({ type: 'qa', attempts: 2 }), { nodeId: 3 });
  fn.call(page({ type: 'note', attempts: 1, failureSeq: 0 }), { nodeId: 10 });
  assert.deepEqual(store.firsts, ['10']);
});

test('z25 (d) 纪念卡封面加载失败依次换候选图(章封面 / 站点图),都不行才落底图;票夹卡面加载失败落插画,不停在黑块', () => {
  const data = require('../../pages/play/utils/chapter-flip-data.js');
  const card = data.buildFinale({ cards: [{ id: 1, title: '一章', cover: 'https://cdn/ch1.jpg' }], nodes: [{ nodeId: 7, done: true, imgUrl: 'https://cdn/n7.jpg' }],
    topicCover: 'https://cdn/topic.jpg', topicName: '冒牌货', topicId: 9914501 });
  const c = card.card || card;
  assert.equal(c.cover, 'https://cdn/topic.jpg');
  assert.deepEqual(c.covers, ['https://cdn/ch1.jpg', 'https://cdn/n7.jpg']);
  // 组件:onSouvenirCoverErr 依次换
  let def;
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812 }), getSystemInfoSync: () => ({}) };
  const file = path.join(ROOT, 'pages/playkit/components/chapter-flip/index.js');
  delete require.cache[file];
  require(file);
  const vm = { data: { souvenir: { cover: 'https://cdn/topic.jpg', bg: '' } }, _coverAlts: ['https://cdn/ch1.jpg'],
    setData(p) { for (const k in p) { if (k === 'souvenir.cover') this.data.souvenir.cover = p[k]; } } };
  def.methods.onSouvenirCoverErr.call(vm);
  assert.equal(vm.data.souvenir.cover, 'https://cdn/ch1.jpg');
  def.methods.onSouvenirCoverErr.call(vm);
  assert.equal(vm.data.souvenir.cover, '', '候选用完、没有底图 → 无图态');
  assert.match(read('pages/playkit/components/chapter-flip/index.js'), /this\._coverAlts = arr\(c\.covers\)\.slice\(\);/);
  // 票夹
  const wxml = read('subpackageMember/signup/index.wxml');
  assert.equal((wxml.match(/wx:if="\{\{item\.wImg && !imgBad\[item\.wKey\]\}\}"[^\n]*binderror="onCardImgErr"/g) || []).length, 2);
  assert.match(read('subpackageMember/signup/index.js'), /onCardImgErr\(e\) \{[^\n]*\['imgBad\.' \+ k\]: true/);
});

test('z25 (e) 开场飞越终帧至少铺满整屏:横向短路线的底图比屏矮时放大并把中心夹在图内,上下不再露黑', () => {
  const RF = require('../helpers/route-fly.js');
  // 横向路线:底图 1400×700,屏 390×844
  const path = [{ x: 120, y: 350 }, { x: 700, y: 360 }, { x: 1280, y: 340 }];
  const L = { W: 1400, H: 700, path, cum: [0, 580, 1160], total: 1160, stopPts: [path[0], path[1], path[2]], first: 0 };
  const W = 390, H = 844;
  const ov = RF.timeline(L, { W, H }).ov;
  assert.ok(L.H * ov.s >= H - 0.5, '底图高 × 缩放 ≥ 屏高');
  assert.ok(L.W * ov.s >= W - 0.5);
  assert.ok(ov.y - H / 2 / ov.s >= -0.5 && ov.y + H / 2 / ov.s <= L.H + 0.5, '上下边不出图');
  // 竖向长路线本来就铺满的不变小
  const tall = { W: 600, H: 2400, path: [{ x: 300, y: 100 }, { x: 300, y: 2300 }], cum: [0, 2200], total: 2200, stopPts: [{ x: 300, y: 100 }, { x: 300, y: 2300 }], first: 0 };
  const ov2 = RF.timeline(tall, { W, H }).ov;
  assert.ok(ov2.s >= Math.max(W / tall.W, H / tall.H));
});

test('z25 (f) 出发前页铺照片时上半屏压渐暗(白字可读),白底外观不压', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /\{\{storyIntro\.brief && lookCity \? ' st-intro--city' : ''\}\}" style="\{\{storyIntro\.sky\}\}\{\{storyIntro\.brief && lookCity \? 'background-image:url\(/);
  const wxss = read('pages/play/index.wxss');
  assert.match(wxss, /\.st-intro--city::before\{ content:""; position:absolute; left:0; top:0; right:0; height:62%; background:linear-gradient\(180deg, rgba\(0,0,0,\.58\)/);
  assert.match(wxss, /\.look-palette--white \.st-intro--city::before\{ display:none; \}/);
  assert.match(wxss, /\.st-intro__body, \.st-intro__go\{ position:relative; \}/, '文字块在遮罩上面');
});

test('R5 V15 到站罗盘不再是空圈:原型外观的玻璃底不再盖掉到站色,中间补一枚勾;故事流里内嵌玩法开着时章节页返回钮仍在', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<view class="compass__ok" wx:if="\{\{\(dice\.near \? dice\.near\.state : flowCompass\.state\) === 'here'\}\}" aria-hidden="true"><image wx:if="\{\{dice\.ico\}\}"[^>]*\/><cy-icon name="check" size="32" wx:else \/><\/view>/);
  const flow = read('pages/play/flow.wxss');
  assert.match(flow, /\.chfull\.is-proto \.compass__dial\.is-here, \.play\.look--paper\.look-palette--red \.chfull\.is-proto \.compass__dial\.is-here\{ background:var\(--lk-a/);
  assert.match(flow, /\.compass__ok\{[^}]*color:var\(--lk-on-a, #0B0B0C\)/);
  // 返回钮:只给弹层玩法让位,内嵌玩法(advancedPlay.inline)时保留,点了走 openLeaveConfirm(过关屏 = 继续故事)
  assert.match(wxml, /class="rd-back[^"]*"[^>]*wx:if="\{\{[^}]*!\(advancedPlay\.show && !advancedPlay\.inline\)[^}]*\}\}"[^>]*bindtap="openLeaveConfirm"/);
});

test('R5 V21 拍照入口卡标题跟外观正文色(浅色外观上不再白字白底)', () => {
  assert.match(read('pages/play/index.wxss'), /\.chfull__camcard \.chfull__fsentry-title\{ color:var\(--lk-ink, #FFFFFF\); \}/);
});
