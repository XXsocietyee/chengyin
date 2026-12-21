// proto/flow-1210:内嵌玩法从正文里点开时就地长出来 —— 不盖转场、不闪站点卡、不把正文藏起来;同一章重铺时已显形的段落不重新显形。
// 对照原型 games.js playStop(.nx__play 插在卡后面,正文滚动容器不换)。
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const flowWalk = require('../../pages/play/utils/flow-walk.js');

test('opensInPlace:只认 正文开着 + 有会话玩法 + 作者配的是内嵌', () => {
  const node = { nodeId: 1, hasAdvanced: true };
  assert.equal(flowWalk.opensInPlace(node, 'inline', true), true);
  assert.equal(flowWalk.opensInPlace(node, 'fullscreen', true), false);
  assert.equal(flowWalk.opensInPlace(node, 'inline', false), false);
  assert.equal(flowWalk.opensInPlace({ nodeId: 1 }, 'inline', true), false, '老任务页 / 到达类不走这条');
  assert.equal(flowWalk.opensInPlace(null, 'inline', true), false);
});

test('seenParas:上一份里已显形的段落认得出;新露出的、没显形过的不认', () => {
  const prev = [
    { kind: 'text', text: '傍晚的风从弄堂口吹进来', in: true },
    { kind: 'text', text: '还没读到的一段', in: false },
    { kind: 'game', nodeId: 7, text: '旧邮筒', in: true },
  ];
  const seen = flowWalk.seenParas(prev);
  assert.equal(seen({ kind: 'text', text: '傍晚的风从弄堂口吹进来' }), true);
  assert.equal(seen({ kind: 'text', text: '还没读到的一段' }), false);
  assert.equal(seen({ kind: 'kit', nodeId: 7 }), false, '站卡换成玩法块 = 新东西,照常显形');
  assert.equal(seen({ kind: 'text', text: '玩完才露出来的下一段' }), false);
  assert.equal(flowWalk.seenParas(null)({ kind: 'text', text: 'x' }), false, '新开一章:全部照常入场');
});

test('开玩的一串:内嵌的站不走外观转场、不置 sheet.show、advancedPlay 带 inline', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /this\._flowInlineOpen = flowWalk\.opensInPlace\(node, skyPresent\(presentOf\(node\), this\.data\.sky\), this\.data\.chapterFull\) && this\._advancedReadyNodeId !== node\.nodeId \? String\(node\.nodeId\) : ''; if \(this\._flowInlineOpen\) this\.startGame\(node\); else this\._withLookTransition\(\(\) => this\.startGame\(node\)\);/);
  assert.match(js, /'sheet\.show': this\._flowInlineOpen !== String\(nodeOverride\.nodeId\)/);
  assert.match(js, /advancedPlay: \{ show: true, node, inline: this\._flowInlineOpen === String\(node\.nodeId\) \} \}\); this\._flowInlineOpen = '';/);
});

test('等会话回来时正文不藏、加载面板不盖上来;出错 / 结果未知时面板仍会出来', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /\(advancedPlay\.show && !playKit\.kit && !\(journeyCheck\.show && journeyCheck\.present === 'inline'\) && !advancedPlay\.inline\)/);
  assert.match(wxml, /hide-panel="\{\{\(!!playKit\.kit && \(chapterFull \|\| playKit\.show\)\) \|\| \(advancedPlay\.inline && !playKit\.kit\) \|\|/);
  assert.match(read('pages/play/components/advanced-game/index.wxml'), /wx:if="\{\{show && \(!hidePanel \|\| error \|\| unknown\)\}\}"/);
});

test('同一章重铺:已显形的段落保持显形;新开一章不带旧状态', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /const seen = flowWalk\.seenParas\(freshOpen \? null : this\.data\.chapterParas\);/);
  assert.match(js, /in: !!this\.data\.reducedMotion \|\| !!this\._sky \|\| !!\(item\.routeAfter && freshOpen\) \|\| seen\(item\), dir: 'up', d: 0,/);
});
