'use strict';
// 业主 12-11(城市外观 每日签到 截图):「已经是弹窗了,不用在里面再嵌一层今日城市签」。
// 卡里(内嵌 + 认出外观)不再有第二层深色台面(底 / 圆角 / 内距)和第二个「今日城市签 日期」顶栏;票面自己那一遍留着。
// 出票 → 撕 → 刮 → 收下、#313 的「没签文先收下」、保存的签图都不动。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = 'pages/playkit/components/playkit-dailysign/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('WXML 没有第二个顶栏:「今日城市签」可见字只在票面上出一次,日期只在票面上', () => {
  const w = read(DIR + 'index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(w, /ds__nav[tbs]\b/);
  const shown = w.match(/>\s*今日城市签\s*</g) || [];
  assert.equal(shown.length, 1, '可见的「今日城市签」只有票面那一个');
  assert.match(w, /<view class="ds__row"><text class="ds__t">今日城市签<\/text><text class="ds__d">\{\{dateLabel\}\}<\/text><\/view>/);
  assert.equal((w.match(/\{\{dateLabel\}\}/g) || []).length, 1, '日期只写一次');
  // 整屏只剩返回钮(要能退出)
  assert.match(w, /<view class="ds__nav" wx:if="\{\{!inline\}\}">\s*<view class="ds__navbtn" bindtap="onClose"/);
});

test('卡里没有台面包装:ds--flat 不出台面底,没有圆角 / 裁切 / 内距;整屏与无外观照旧', () => {
  const w = read(DIR + 'index.wxml');
  assert.match(w, /class="ds \{\{inline \? 'ds--embed' : ''\}\} \{\{inline && gkLook \? 'ds--flat' : ''\}\}"/);
  assert.match(w, /<view class="ds__bg" aria-hidden="true" wx:if="\{\{!\(inline && gkLook\)\}\}"><\/view>/);
  const css = read(DIR + 'index.wxss');
  assert.match(css, /\.ds--flat \{ border-radius: 0; overflow: visible; \}/);
  assert.match(css, /\.ds--flat \.ds__stage \{ padding: 0; color: var\(--gk-ink, inherit\); \}/);
  const flat = css.match(/\.ds--flat[^{]*\{[^}]*\}/g).join('\n');
  assert.doesNotMatch(flat, /background/, '卡里不再铺第二层底');
  assert.doesNotMatch(css, /\.ds__nav[tbs]\b|\.ds__navbtn--ghost/, '删掉的顶栏不留死样式');
});

test('流程不动:出票 → 撕 → 刮 → 收下;没签文先收下(#313);签图仍按票面画(海报模块不改)', () => {
  const js = read(DIR + 'index.js');
  assert.match(js, /const writing = \(unlocked \|\| \(!!this\.data\.torn && !!this\.data\.noLine\)\) && !claimed;/);
  const w = read(DIR + 'index.wxml');
  for (const k of ['ds__printer', 'ds__paper', 'cy-scratch', 'ds__lock', 'ds__hint', 'ds__alt', 'ds__cta', '收下这张签', '保存到相册']) assert.ok(w.includes(k), k);
  assert.match(read('pages/playkit/utils/dailysign-poster.js'), /今日城市签/, '签图票头照旧');
});
