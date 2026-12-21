'use strict';
// 业主 2026-12-14 实测后「fix all」:幽灵二选一画成两张卡;圣诞章末金色徽章代替通用对勾。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const XCX = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(XCX, p), 'utf8');

test('跟哪个幽灵走:两条都是「跟…之灵」→ 两张幽灵卡(年份 + 徽章字),其它分支照旧是发丝行', () => {
  let def; global.Component = (d) => { def = d }; global.Behavior = (b) => b;
  try {
    const p = require.resolve('../../pages/playkit/components/playkit-branch/index.js'); delete require.cache[p]; require(p);
    const c = { data: {}, setData(x) { Object.assign(this.data, x) } };
    def.observers.options.call(c, [{ id: 'future', t: '跟未来之灵去 2027 年' }, { id: 'past', t: '跟过去之灵回到 2026 年' }]);
    assert.deepEqual(c.data.ghosts.map((g) => [g.year, g.name, g.glyph]), [['2027', '跟未来之灵', '灯'], ['2026', '跟过去之灵', '页']]);
    def.observers.options.call(c, [{ id: 'a', t: '去左边' }, { id: 'b', t: '去右边' }]);
    assert.equal(c.data.ghosts, null);
  } finally { delete global.Component; delete global.Behavior; }
  const wxml = read('pages/playkit/components/playkit-branch/index.wxml');
  assert.match(wxml, /<view class="br__ghosts" wx:if="\{\{!isEnd && ghosts\}\}">[\s\S]*bindtap="onPick"[\s\S]*<view class="br__opts gk-opts \{\{gkAns\}\}" wx:elif="\{\{!isEnd && optCount > 1\}\}">/);   // z25:一条时改为主按钮
});

test('圣诞章末:上一章的站拍到的徽章 → 章节完成屏金色徽章 + 「得到徽章 · …」,不出跑表', () => {
  const F = require('../../pages/play/utils/chapter-flip-data.js');
  const cards = [{ id: 1, title: '马利的鬼魂' }, { id: 2, title: '过去之灵' }];
  const nodes = [{ nodeId: 11, chapterId: 1, done: true, hookText: '拍下这里，得徽章「街角的枞树」' }];
  const flip = F.buildGateFlip({ cards, chapterId: 2, nodes, elapsed: '01:28' });
  assert.equal(flip.endInfo.badge, '街角的枞树');
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml');
  assert.match(wxml, /<view class="cf__medal" wx:if="\{\{endCard\.badge\}\}"/); assert.match(wxml, /得到徽章 · \{\{endCard\.badge\}\}/);
  assert.match(read('pages/playkit/components/chapter-flip/index.js'), /rows\.filter\(\(r\) => !\(end\.badge && r\.k === '用时'\)\)/);
});
