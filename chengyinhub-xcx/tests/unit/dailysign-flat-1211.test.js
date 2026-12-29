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

test('整屏签到由玩法台面固定，避免外层拦截撕票，保存按钮仍贴屏', () => {
  const css = read(DIR + 'index.wxss');
  assert.match(css, /\.ds--full\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.ds__album\s*\{[^}]*position:\s*fixed/);
});

test('不套玩法卡:没有眉标 / ⚡ 角标 / 卡框;没有第二个「今日城市签 日期」顶栏', () => {
  const w = read(DIR + 'index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(w, /gks--card|ds-card|gk__k|gk__ic|gk-badge|gkLook|ds--flat/);
  const shown = w.match(/>\s*今日城市签\s*</g) || [];
  assert.equal(shown.length, 1, '可见的「今日城市签」只有票面那一个');
  assert.match(w, /<view class="ds__row"><text class="ds__t">今日城市签<\/text><text class="ds__d">\{\{dateLabel\}\}<\/text><\/view>/);
  assert.equal((w.match(/\{\{dateLabel\}\}/g) || []).length, 1, '日期只写一次');
  // 整屏顶栏 = 别的整屏玩法同一套(play-stage .st__back / .st__title + cy-back.wxss):返回 + 玩法名在胶囊那一行(top = 胶囊中线)
  assert.match(w, /<view wx:if="\{\{!inline\}\}" class="ds__back cyb cyb--full cyb--at \{\{_sky \? 'is-sky' : ''\}\}" style="top:\{\{backMid\}\}px" bindtap="onClose"/);
  assert.match(w, /<view wx:if="\{\{!inline\}\}" class="ds__title cyb-t" style="top:\{\{backMid\}\}px">每日签到<\/view>/);
  assert.doesNotMatch(w, /ds__nav/, '不再有占流的顶栏行');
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

test('业主 12-11 第三轮:故事流里直接排在正文里 —— 不是入口卡、不整屏;没有台面底 / 圆角 / 内距,左右同正文页边', () => {
  const k = require('../../pages/play/utils/story-kit-card.js');
  assert.ok(!k.KIT_FULLSCREEN_FROM_CARD.includes('dailysign'));
  const s = k.playKitState({}, { type: 'dailysign' }, true, false);
  assert.equal(s.card, false, '流里不是入口卡');
  assert.equal(s.show, false, '不盖整屏(内嵌的 cy-playkit 自己画)');
  const w = read(DIR + 'index.wxml');
  assert.match(w, /<view class="ds__bg" aria-hidden="true" wx:if="\{\{!inline\}\}"><\/view>/, '内嵌没有台面底');
  const css = read(DIR + 'index.wxss');
  const embed = /\.ds--embed \{[^}]*\}/.exec(css)[0];
  assert.match(embed, /margin: 0 var\(--cy-page-x\);/);
  assert.doesNotMatch(embed, /border-radius|overflow|min-height|background/);
  assert.match(css, /\.ds--embed \.ds__stage \{ padding: 0; color: inherit; \}/);
  // 拉票只在出完纸、还连着时由票自己接住;别的时候不拦,故事流照常滚
  assert.equal((w.match(/catchtouchmove="\{\{pullArmed \? 'onPaperMove' : ''\}\}"/g) || []).length, 2);
  assert.doesNotMatch(w, /bindtouchmove="onPaperMove"/);
  let def = null; const pc = global.Component, pb = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, DIR + 'index.js'); delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = pc; global.Behavior = pb; }
  const c = { data: { pullArmed: false }, setData(p) { Object.assign(this.data, p); } };
  const obs = def.observers['printed, printing, torn'];
  obs.call(c, true, true, false); assert.equal(c.data.pullArmed, false, '出纸中不拦');
  obs.call(c, true, false, false); assert.equal(c.data.pullArmed, true, '出完还连着:票接住拖拽');
  obs.call(c, true, false, true); assert.equal(c.data.pullArmed, false, '撕下后不拦,故事流照常滚');
});

test('重进已收下:静态一张撕好的白票,不再出纸', () => {
  const js = read(DIR + 'index.js');
  assert.match(js, /const skip = reduced \|\| revealed;/);
  assert.match(js, /printing: false, printed: skip, torn: skip,/);
  assert.match(js, /if \(skip\) return;/);
});

test('流程不动:出票 → 撕 → 刮 → 收下;没签文先收下(#313)', () => {
  const js = read(DIR + 'index.js');
  assert.match(js, /const writing = \(unlocked \|\| \(!!this\.data\.torn && !!this\.data\.noLine\)\) && !claimed;/);
  const w = read(DIR + 'index.wxml');
  assert.match(read(DIR + 'index.wxss'), /calc\(var\(--cy-space-4\) \+ max\(var\(--cy-safe-bottom, 0px\), env\(safe-area-inset-bottom\)\)\)/, '提示行在安全区之上');
  for (const k of ['ds__printer', 'ds__paper', 'cy-scratch', 'ds__lock', 'ds__hint', 'ds__alt', 'ds__cta', '收下这张签', '保存到相册']) assert.ok(w.includes(k), k);
});

test('lead 12-11 顶栏在胶囊那一行:backMid = 胶囊中线,内容起点 = 胶囊下沿(不再 +48 再加一行顶栏)', () => {
  const css = read(DIR + 'index.wxss');
  assert.match(css, /@import "\/pages\/playkit\/style\/cy-back\.wxss";/);
  assert.match(css, /\.ds__back, \.ds__title \{ position: absolute; z-index: 2; \}/);
  const js = read(DIR + 'index.js');
  assert.match(js, /if \(menuButtonInfo && menuButtonInfo\.height > 0\) backMid = Math\.round\(menuButtonInfo\.top \+ menuButtonInfo\.height \/ 2\);/);
  assert.match(js, /this\.setData\(\{ stagePadTop: chrome\.contentTop, backMid \}\);/);
  assert.doesNotMatch(js, /contentTop \+ 48/);
  // 行为:挂上时按胶囊算
  let def = null; const pc = global.Component, pb = global.Behavior, pw = global.wx;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 47 }), getMenuButtonBoundingClientRect: () => ({ top: 51, bottom: 83, height: 32, left: 296, right: 383, width: 87 }), getStorageSync: () => '' };
  const file = path.join(ROOT, DIR + 'index.js'); delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = pc; global.Behavior = pb; }
  const realST = global.setTimeout; global.setTimeout = () => 0;
  try {
    const c = Object.assign({ data: Object.assign({}, def.data, { show: true, inline: false, lines: [], revealed: false }), setData(p) { Object.assign(this.data, p); } }, def.methods);
    c._open();
    assert.equal(c.data.backMid, 67, '胶囊中线 51 + 32/2');
    assert.ok(c.data.stagePadTop >= 83 && c.data.stagePadTop < 83 + 48, '内容紧跟胶囊下沿:' + c.data.stagePadTop);
  } finally { global.setTimeout = realST; global.wx = pw; }
});

test('lead 12-11 出纸 / 撕的时候没有刮层画布(画布跟不住票的位移):票停稳(torn)或已揭示才挂 cy-scratch,之前是同色 CSS 灰块', () => {
  const w = read(DIR + 'index.wxml');
  assert.match(w, /<cy-scratch wx:if="\{\{torn \|\| revealed\}\}" class="ds__scratch" cover-color="#C9CDD3"/);
  assert.match(w, /<view wx:else class="ds__poem ds__poem--coat" aria-hidden="true">/);
  assert.match(read(DIR + 'index.wxss'), /\.ds__poem--coat \{ background: #C9CDD3; color: transparent; min-height: 96rpx; \}/);
  // 出纸中(printing)/ 出完还连着(printed、未撕):torn=false → 不挂画布;「先撕下来」那层照旧在上面
  const showCanvas = (st) => !!(st.torn || st.revealed);
  assert.equal(showCanvas({ printing: true, printed: true, torn: false, revealed: false }), false);
  assert.equal(showCanvas({ printing: false, printed: true, torn: false, revealed: false }), false);
  assert.equal(showCanvas({ torn: true, revealed: false }), true);
  assert.equal(showCanvas({ torn: false, revealed: true }), true, '已领过直接是撕好的票');
  assert.match(w, /<view class="ds__lock" wx:if="\{\{\(!torn \|\| noLine\) && !revealed\}\}"/);
  // 组件:撕断先停稳(280ms 后才置 torn),所以画布挂上时量到的是静止的位置
  assert.match(read(DIR + 'index.js'), /this\._tearTimer = setTimeout\(\(\) => \{\n\s*this\.setData\(\{ torn: true, paperStyle: ''/);
});

test('票面不继承外观故事段的暗晕:.ds__slip text-shadow none(末世 / 城市里小字发糊)', () => {
  const css = read(DIR + 'index.wxss');
  const m = css.match(/\.ds__slip \{([^}]*)\}/);
  assert.ok(m, '.ds__slip 规则存在');
  assert.match(m[1], /text-shadow:\s*none/);
});
