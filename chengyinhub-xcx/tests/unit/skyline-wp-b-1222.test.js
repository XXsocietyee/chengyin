'use strict';
/* sky-b 复审(review-1221/sky-b.md)批量修:Skyline 图标方框 / 对比度 / 圆角单边描边 / 顶条 / 行数省略 / 减弱动态。
 * 文档:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(2026-10-16 版)
 *   「border-radius 非 0 时……四边的 border-color 和 border-style 需一致」;<border-style> 支持 solid / dashed / dotted;
 *   mask-image 不支持多张;媒体查询只支持 DarkMode。
 * 图标方框根因见 docs/delivery/skyline-evidence/sky-c-1222-icon-frame.md(sky-c 9bcc1cd5)。 */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const G = 'linear-gradient(currentColor,currentColor) center/92% 92% no-repeat';

test('P0-1 遮罩着色:Skyline 只填居中 92%,WebView 由 @supports 还原满铺 currentColor', () => {
  const rows = [
    ['pages/play/play-overlays.wxss', '.ccp__ic::before'],
    ['pages/playkit/style/gameskin.wxss', '.gk-badge__i::before'],
    ['pages/playkit/components/playkit-barter/index.wxss', '.bt-ic::before'],
    ['style/proto-icons.wxss', '.pic--scan::before'],
  ];
  for (const [f, sel] of rows) {
    const s = noComments(read(f));
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const main = new RegExp(esc + '\\s*\\{[^}]*background:\\s*' + G.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(s);
    assert.ok(main, f + ' 主规则应为居中 92% 渐变');
    const sup = new RegExp('@supports \\(display:\\s?block\\)\\s*\\{\\s*' + esc + '\\s*\\{\\s*background:\\s*currentColor;?\\s*\\}').test(s);
    assert.ok(sup, f + ' 应有 @supports 还原 WebView');
    assert.ok(s.lastIndexOf('@supports') > s.indexOf(sel), f + ' 还原块须在主规则之后');
  }
});

test('P1-1/2 主色当小字:每档主色对底与卡片 ≥ 4.5:1,玩法卡高亮对卡 ≥ 4.5:1', () => {
  const g = require(path.join(ROOT, 'scripts/gen-look-palettes.js'));
  for (const p of g.all()) {
    const c = Math.min(g.contrast(p.a, p.bg), g.contrast(p.a, p.card));
    assert.ok(c >= 4.5, `${p.style}·${p.key} 主色 ${p.a} 只有 ${c.toFixed(2)}`);
  }
  const looks = read('pages/playkit/style/gk-looks.wxss');
  assert.match(looks, /\.gk-look--paper\.gk-pal--blue \{[^}]*--gk-hi: #5F1C14;/);
  assert.match(looks, /\.gk-look--cyber\.gk-pal--white \{[^}]*--gk-hi: #FF6473;/);
  assert.equal(g.contrast('#5F1C14', '#BC9A70') >= 4.5, true);
  assert.equal(g.contrast('#FF6473', '#142644') >= 4.5, true);
});

test('P2-1 编辑器色卡字取主色', () => {
  const g = require(path.join(ROOT, 'scripts/gen-look-palettes.js'));
  const sheet = read('pages/publish/fabu/look-sheet.wxss');
  const p = g.resolve('SURVIVAL', 'YELLOW');
  assert.ok(sheet.includes(`.look-pal--survival .atmosphere-swatch--yellow{ background:${p.bg}; color:${p.a}; }`));
});

test('P1-3 圆角转圈:主规则四边同色同型、右上两边粗(宽度可不一致),单边弧色只在 @supports 里给 WebView', () => {
  const rows = [
    ['components/cy/btn/index.wxss', '.btn__spinner'],
    ['components/cy/empty/index.wxss', '.cy-empty-spinner'],
    ['components/cy/loading-mask/index.wxss', '.lm__spinner'],
    ['components/cy/modal/index.wxss', '.mo__spinner'],
    ['components/cy/qr-voucher/index.wxss', '.qr__spin'],
    ['components/cy/result-sheet/index.wxss', '.rs__spinner'],
    ['pages/playkit/components/playkit-objectcard/index.wxss', '.oc__spin'],
    ['pages/playkit/style/wash-circle.wxss', '.pcw__spin'],
    ['style/morph-mark.wxss', '.cy-mm__spin'],
  ];
  for (const [f, sel] of rows) {
    const s = noComments(read(f));
    const i = s.indexOf('@supports (display: block)');
    assert.ok(i > 0, f + ' 缺 @supports 还原');
    const head = s.slice(0, i);
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blocks = head.match(new RegExp('(^|\\})\\s*[^{}]*' + esc + '\\s*\\{[^}]*\\}', 'g')) || [];
    assert.ok(blocks.length, f + ' 找不到 ' + sel);
    blocks.forEach((b) => {
      assert.doesNotMatch(b, /border-(top|right|bottom|left)-color/, f + ' 主规则不许再有单边颜色');
      assert.doesNotMatch(b, /dashed|dotted/, f + ' 虚线 / 点线环 Skyline 画成方框');
    });
    const own = blocks.find((b) => new RegExp('(^|\\})\\s*' + esc + '\\s*\\{').test(b));
    assert.match(own || '', /border-width: (\d+)rpx \1rpx \d+rpx \d+rpx;/, f + ' 右上两边粗');
    assert.match(s.slice(i), new RegExp(esc + '\\s*\\{[^}]*border-top-color'), f + ' WebView 还原单边弧色');
  }
});

test('P1-3 地点钩子:Skyline 下左竖线改内阴影(圆角元素不能只描一边)', () => {
  const s = read('pages/play/index.wxss');
  assert.match(s, /\.play--sky \.place-hook \{ border-left: 0; box-shadow: inset 4rpx 0 0 var\(--cy-color-play-accent\); \}/);
});

test('P2-2 整屏顶条:有世界底图时画同一张图 + 同一层压色', () => {
  const x = read('pages/playkit/components/play-stage/index.wxml');
  assert.match(x, /class="st__band"[^>]*><view wx:if="\{\{worldBg\}\}" class="st__world"><view class="st__world-img" style="background-image:url\('\{\{worldBg\}\}'\)"><\/view><view class="st__world-tint"><\/view><\/view><\/view>/);
  const s = read('pages/playkit/components/play-stage/index.wxss');
  assert.match(s, /\.st__band \.st__world-img \{ bottom: auto; height: 100vh; \}/);
});

test('P2-4 -webkit-line-clamp 在 Skyline 不生效:对应 text 带 max-lines + ellipsis(同行数)', () => {
  const rows = [
    ['pages/play/index.wxml', 'st-intro__t', 2],
    ['pages/play/index.wxml', 'fx-tile__p', 2],
    ['pages/play/index.wxml', 'sheet-kit__s', 2],
    ['pages/play/play-topbar.wxml', 'xd__p', 3],
    ['pages/playkit/components/xmas-finale/index.wxml', 'xbau__cap', 2],
  ];
  assert.match(read('pages/play/index.wxml'), /<view class="fx-story__kitq"[^>]*><text max-lines="2" overflow="ellipsis">\{\{playKit\.kit\.title\}\}<\/text><\/view>/)
  for (const [f, cls, n] of rows) {
    assert.match(read(f), new RegExp('<text class="' + cls + '" max-lines="' + n + '" overflow="ellipsis"'), f + ' ' + cls);
  }
});

test('P2-6 减弱动态:Skyline 页面动画在 .play--reduced-motion 下跳到终帧(不用 animation:none)', () => {
  const s = noComments(read('pages/play/index.wxss'));
  const m = s.match(/([^{}]*\.play--sky\.play--reduced-motion \.fx-bloom[^{}]*)\{([^}]*)\}/);
  assert.ok(m, '缺减弱动态门');
  assert.match(m[2], /animation-duration: \.01ms; animation-iteration-count: 1;/);
  ['.fx-card3d__float', '.fx-npc__ring--o', '.woo__hero', '.drow'].forEach((c) => assert.ok(m[1].includes('.play--reduced-motion ' + c), c));
});
