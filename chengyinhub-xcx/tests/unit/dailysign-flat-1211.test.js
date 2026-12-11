'use strict';
// 业主 12-11 两轮(#325):
//   ①「已经是弹窗了,不用在里面再嵌一层今日城市签」—— 不再有第二层台面 / 第二个「今日城市签 日期」顶栏;
//   ②「城市签就是白色,不需要风格变化,也不需要弹窗」—— 票永远白纸黑字,四个外观一样;不套玩法卡,故事流里是入口卡、点开整屏
//      (原型 KIT_FULL 那一档:返回 + 标题,打印机与白票直接在页面底上)。
// 出票 → 撕 → 刮 → 收下、#313 没签文先收下、保存的签图(白)都不动。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = 'pages/playkit/components/playkit-dailysign/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('不套玩法卡:没有眉标 / ⚡ 角标 / 卡框;没有第二个「今日城市签 日期」顶栏', () => {
  const w = read(DIR + 'index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(w, /gks--card|ds-card|gk__k|gk__ic|gk-badge|gkLook|ds--flat/);
  const shown = w.match(/>\s*今日城市签\s*</g) || [];
  assert.equal(shown.length, 1, '可见的「今日城市签」只有票面那一个');
  assert.match(w, /<view class="ds__row"><text class="ds__t">今日城市签<\/text><text class="ds__d">\{\{dateLabel\}\}<\/text><\/view>/);
  assert.equal((w.match(/\{\{dateLabel\}\}/g) || []).length, 1, '日期只写一次');
  // 整屏顶栏 = 原型 .tophd:返回 + 玩法名
  assert.match(w, /<view class="ds__nav" wx:if="\{\{!inline\}\}">\s*<view class="ds__navbtn" bindtap="onClose"[\s\S]*?<\/view>\s*<text class="ds__navt">每日签到<\/text>/);
  const js = read(DIR + 'index.js');
  assert.doesNotMatch(js, /gkLook|lookClassOfHost|flash/);
});

test('票永远白纸黑字、打印机中性金属:组件样式不读任何外观变量(--gk-*)', () => {
  const css = read(DIR + 'index.wxss');
  assert.doesNotMatch(css, /var\(--gk-/, '一处外观变量都不读');
  assert.doesNotMatch(css, /gk-selfcard\.wxss|\.ds-card|\.ds--flat/);
  const slip = /\.ds__slip \{[^}]*\}/.exec(css)[0];
  assert.match(slip, /background: #FFFFFF;/);
  assert.match(slip, /color: #17191C;/);
  // 签图同一套色(海报模块写死白纸 / 黑字)
  const poster = read('pages/playkit/utils/dailysign-poster.js');
  assert.match(poster, /paper: '#FFFFFF'/);
  assert.match(poster, /ink: '#17191C'/);
});

test('故事流里不画在卡里:入口卡 → 整屏(与 找东西 / 翻卡 / 精准停表 / 倒计时 同一档)', () => {
  const k = require('../../pages/play/utils/story-kit-card.js');
  assert.ok(k.KIT_FULLSCREEN_FROM_CARD.includes('dailysign'));
  const s = k.playKitState({}, { type: 'dailysign' }, true, false);
  assert.equal(s.card, true, '流里是入口卡');
  assert.equal(s.show, false, '没点开时不整屏');
  assert.equal(s.cardLabel, '今日城市签');
});

test('流程不动:出票 → 撕 → 刮 → 收下;没签文先收下(#313)', () => {
  const js = read(DIR + 'index.js');
  assert.match(js, /const writing = \(unlocked \|\| \(!!this\.data\.torn && !!this\.data\.noLine\)\) && !claimed;/);
  const w = read(DIR + 'index.wxml');
  assert.match(read(DIR + 'index.wxss'), /calc\(var\(--cy-space-4\) \+ max\(var\(--cy-safe-bottom, 0px\), env\(safe-area-inset-bottom\)\)\)/, '提示行在安全区之上');
  for (const k of ['ds__printer', 'ds__paper', 'cy-scratch', 'ds__lock', 'ds__hint', 'ds__alt', 'ds__cta', '收下这张签', '保存到相册']) assert.ok(w.includes(k), k);
});
