'use strict';
// z53 真机两条 P3:地点卡「第 N 站」药丸压到返回钮(h52c);背包星图徽章名截半个字没省略号(h64c)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { resolveMenuChrome } = require('../../utils/nav-safe-area.js');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('地点卡站序药丸跟胶囊同一行,任何胶囊位置都不压到返回钮', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<view class="cover-tag" wx:if="\{\{mode!=2\}\}" style="top:calc\(\{\{chrome\.actionTop\}\}px \+ 16px - 28rpx\)">/);
  // 返回钮 .sheet-x 的 top = chrome.contentTop;药丸高 56rpx,底边 = actionTop + 16px + 28rpx
  const cases = [
    { w: 393, sb: 28, menu: { left: 300, top: 32, bottom: 64 } },    // 安卓:胶囊偏上(h52c 这一类)
    { w: 360, sb: 24, menu: { left: 268, top: 28, bottom: 60 } },
    { w: 390, sb: 47, menu: { left: 297, top: 51, bottom: 83 } },    // iPhone
  ];
  for (const c of cases) {
    const ch = resolveMenuChrome({ windowWidth: c.w, statusBarHeight: c.sb }, c.menu);
    const rpx = c.w / 750;
    const pillBottom = ch.actionTop + 16 + 28 * rpx;
    assert.ok(pillBottom <= ch.contentTop, `w=${c.w}:药丸底 ${pillBottom.toFixed(1)}px 不得低于返回钮顶 ${ch.contentTop}px`);
    assert.ok(ch.actionTop + 16 - 28 * rpx >= c.sb, '药丸不进状态栏');
  }
});

test('背包徽章名:Skyline 的单行省略走 text 的 max-lines / overflow(CSS text-overflow 在 Skyline 不生效)', () => {
  const wxml = read('pages/playkit/components/proto-bag/index.wxml') + read('pages/playkit/components/proto-bag/stamps.wxml');
  assert.match(wxml, /<text class="tok__n" max-lines="1" overflow="ellipsis">\{\{item\.name\}\}<\/text>/);
  assert.match(wxml, /<text class="pin__t" max-lines="1" overflow="ellipsis">\{\{item\.name\}\}<\/text>/);
  const wxss = read('pages/playkit/components/proto-bag/index.wxss');
  assert.match(wxss, /\.tok__n \{[^}]*max-width: 100%;[^}]*text-overflow: ellipsis;/, 'WebView 照旧 CSS 省略,格内定宽');
});
