'use strict';
/* Skyline WP-B(2026-12-20):共享组件 / 玩法组件按官方 Skyline 文档改写,WebView 表现不变。
 * 文档:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(display 只有 none/flex/block、不支持属性选择器、媒体查询只支持 DarkMode)
 *       https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(Skyline 需显式 type)
 * DevTools Skyline(基础库 3.18.2)实测:grid → block 竖排;overflow-y:auto → visible 不能滚;
 */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

const GRID_FREE = [
  'components/cy/skeleton/index.wxss',
  'pages/playkit/components/playkit-bingo/index.wxss',
  'pages/playkit/components/playkit-classify/index.wxss',
  'pages/playkit/components/playkit-diceroll/index.wxss',
  'pages/playkit/components/playkit-mixer/index.wxss',
  'pages/playkit/components/playkit-objectcard/index.wxss',
  'pages/playkit/components/playkit-photocheck/index.wxss',
  'pages/playkit/components/playkit-pricepair/index.wxss',
  'pages/playkit/components/proto-bag/index.wxss',
  'pages/playkit/components/proto-sheets/index.wxss',
  'subpackageRoam/components/cy/scene-roam-stamp-album/index.wxss',
];

test('WP-B 组件不再用 display:grid(Skyline 只有 none / flex / block)', () => {
  for (const f of GRID_FREE) assert.doesNotMatch(noComments(read(f)), /display:\s*grid|grid-(template|column|row)/, f);
});

test('等分列换成 flex 换行:一格宽 = (100% − 间距和) / 列数,留 0.01% 防取整折行', () => {
  assert.match(read('pages/playkit/components/playkit-bingo/index.wxss'), /\.bg__c \{[^}]*width: calc\(33\.33% - 10rpx\)/);
  assert.match(read('pages/playkit/components/playkit-mixer/index.wxss'), /\.mx__t \{[^}]*width: calc\(24\.99% - 11\.25rpx\)/);
  assert.match(read('pages/playkit/components/proto-bag/index.wxss'), /\.pb-slot \{ box-sizing: border-box; width: calc\(33\.33% - 12\.67rpx\)/);
});

test('拍照底栏 1fr auto 1fr:两侧格各 flex:1,快门 / 提交在中间,左右缺一个也不挪位', () => {
  const w = read('pages/playkit/components/playkit-photocheck/index.wxml');
  assert.match(w, /<view class="pc__side">[\s\S]*?<\/view>\s*<view class="\{\{!pendingPath[\s\S]*?<view class="pc__side pc__side--r">/);
  assert.match(read('pages/playkit/components/playkit-photocheck/index.wxss'), /\.pc__side \{ flex: 1; display: flex; \}/);
});

test('WP-B 的 scroll-view 都写了 type(Skyline 必填)', () => {
  const files = ['components/cy/tabs/index.wxml', 'components/cy/dropdown/index.wxml', 'components/cy/map-address-search/index.wxml', 'components/cy/modal/index.wxml',
    'components/cy/sheet/index.wxml', 'components/cy/scene-sheet/index.wxml', 'components/proto-pop/index.wxml', 'components/proto-pop/sheet/index.wxml',
    'pages/play/components/advanced-game/index.wxml', 'pages/play/components/scene-roam-discover/index.wxml', 'pages/playkit/components/playkit-qa/index.wxml',
    'pages/playkit/components/proto-bag/index.wxml', 'subpackageMember/components/cy/scene-roam-poi-detail/index.wxml'];
  for (const f of files) {
    const tags = read(f).replace(/<!--[\s\S]*?-->/g, '').match(/<scroll-view\b(?:[^>"']|"[^"]*"|'[^']*')*>/g) || [];
    assert.ok(tags.length, f);
    for (const t of tags) assert.match(t, /\btype="(list|custom|nested)"/, f + ' ' + t.slice(0, 60));
  }
});

test('原来靠 overflow-y:auto 滚的弹层正文改成 scroll-view(Skyline 上 overflow 只有 hidden / visible)', () => {
  assert.match(read('components/proto-pop/index.wxml'), /<scroll-view wx:if="\{\{body\}\}" class="pp__b" scroll-y type="list"><text>\{\{body\}\}<\/text><\/scroll-view>/);
  assert.match(read('components/cy/scene-sheet/index.wxml'), /<scroll-view class="ss__body" scroll-y type="list"><slot><\/slot><\/scroll-view>/);
  assert.doesNotMatch(noComments(read('components/proto-pop/index.wxss')), /\.pp__b \{[^}]*overflow/);
});

// DevTools Skyline 实测:WXS 的 requestAnimationFrame 回调不触发,getBoundingClientRect / selectAllComponents 不返回。
// 先画「起点」再等 rAF 收尾的节点会停在起点(屏外 / 透明),所以 Skyline 上走它们自带的减动效直达分支。
test('Skyline 标记:减动效 behavior 只在 Skyline 上 setData _sky(WebView 不多一次渲染)', () => {
  const b = read('behaviors/reduced-motion.js');
  assert.match(b, /data: \{ _sky: false \}/);
  assert.match(b, /attached\(\) \{\n\s+if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\)/);
});

test('靠 WXS 收尾、起点不可见的三处节点在 Skyline 上直接落终态', () => {
  assert.match(read('components/proto-pop/sheet/index.wxml'), /change:cmd="\{\{mo\.sheetCmd\}\}"[^>]*data-rm="\{\{reducedMotion \|\| _sky\}\}"/, '底部卡内容等 shm-in 才显形');
  assert.match(read('components/proto-pop/index.wxml'), /change:cmd="\{\{mo\.popCmd\}\}"[^>]*data-rm="\{\{reducedMotion \|\| _sky\}\}"/);
  const pc = read('pages/playkit/components/playkit-photocheck/index.wxml');
  assert.match(pc, /change:go="\{\{pop\.drop\}\}"[^>]*data-rm="\{\{reducedMotion \|\| _sky \? 1 : 0\}\}"/, '取景卡先画在 -105% 再等 rAF 落下');
  assert.match(pc, /change:snap="\{\{pop\.snap\}\}"[^>]*data-rm="\{\{reducedMotion \|\| _sky \? 1 : 0\}\}"/, '快门闪白先画 brightness(2.2) 再等 rAF 收');
});

test('cy-sheet:Skyline 不挂屏外进场类(否则等 1.5s 兜底才出现),打开着改 page 直接落位(等不到 _onPageSettled)', () => {
  const s = read('components/cy/sheet/index.js');
  assert.match(s, /_springIn: this\.renderer !== 'skyline' && \(!this\.data\.anchorSelector \|\| this\.data\.reducedMotion === true\)/);
  assert.match(s, /if \(!this\.data\._render \|\| this\.renderer === 'skyline'\) this\.setData\(\{ _pageOn: this\._clampPage\(p\) \}\)/);
});

// DevTools Skyline 实测:只写 -webkit-mask / -webkit-mask-image 的规则遮罩不生效,底色铺满成实心方块(顶栏背包钮);不带前缀的 mask / mask-image(含 var())正常。
test("图标遮罩都带不加前缀的 mask,图形放进变量只写一份(WebView 仍读 -webkit-)", () => {
  // z24:.ptb-bag 用展开属性(Skyline 属性表只列 mask-image,没有 mask 简写;CSS 变量 ✓,skyline/wxss.html)
  assert.match(read("pages/play/play-topbar.wxss"), /\.ptb-bag\{[^}]*--m:url\([^}]*-webkit-mask-image:var\(--m\); mask-image:var\(--m\); -webkit-mask-position:center; mask-position:center; -webkit-mask-size:contain; mask-size:contain; -webkit-mask-repeat:no-repeat; mask-repeat:no-repeat;/);
  assert.match(read("pages/play/play-overlays.wxss"), /\.ccp__ic::before\{[^}]*-webkit-mask:var\(--m\) center\/100% 100% no-repeat;mask:var\(--m\) center\/100% 100% no-repeat\}/);
  assert.match(read("pages/playkit/style/gameskin.wxss"), /\.gk-badge__i::before \{[^}]*-webkit-mask-image: var\(--gkb\); mask-image: var\(--gkb\);/);
  // 12-20 sky-c:Skyline 元素带 animation-* 声明(app.wxss 减弱动态块按标签写到 view)即丢遮罩;图形在 ::before,元素本身不铺底色
  assert.doesNotMatch(read("pages/play/play-overlays.wxss"), /\.ccp__ic\{[^}]*background/);
  assert.doesNotMatch(read("pages/playkit/style/gameskin.wxss"), /\.gk-badge__i \{[^}]*(background|mask)/);
  assert.match(read("pages/playkit/components/gk-mark/index.wxss"), /\.gkm__g \{[^}]*-webkit-mask-image: var\(--gkm\); mask-image: var\(--gkm\); \}/);
  for (const f of ["pages/play/play-topbar.wxss", "pages/play/play-overlays.wxss", "pages/playkit/style/gameskin.wxss", "pages/playkit/components/gk-mark/index.wxss", "components/cy/icon/index.wxss"]) {
    for (const b of noComments(read(f)).match(/\{[^{}]*\}/g) || []) if (/-webkit-mask(-image)?\s*:\s*(url|var)/.test(b)) assert.match(b, /(^|[;\s{])mask(-image)?\s*:/, f + " " + b.slice(0, 80));
  }
});

// DevTools Skyline 实测(2026-12-20):content:none(字面量或 var)不生效,伪元素照画;mask-composite 抠环不生效,整块渐变铺满。display:none / display:var() 生效。
// --gk-i-mark 是选项序号字(counter),关掉时 Skyline 只多一个空框,在居中圆盒里看不见,不配 display
test('playkit 共用样式里靠 content:var(--x, none) 关掉的伪元素都配了 display:var(--x-d, none)', () => {
  for (const f of ['pages/playkit/style/gk-kit.wxss', 'pages/playkit/style/gk-selfcard.wxss', 'pages/playkit/style/gk-eyebrow.wxss', 'pages/playkit/style/gk-frame.wxss']) {
    for (const b of noComments(read(f)).match(/::(?:before|after)\s*\{[^}]*\}/g) || []) {
      const m = /content:\s*var\((--[\w-]+),\s*none\)/.exec(b);
      if (m && m[1] !== '--gk-i-mark') assert.match(b, new RegExp('display: var\\(' + m[1] + '-d, none\\)'), f + ' ' + b.slice(0, 60));
    }
  }
  const looks = read('pages/playkit/style/gk-looks.wxss');
  for (const v of ['gki-edge', 'gki-strip', 'gk-k-mark']) assert.match(looks, new RegExp('--' + v + ': ""; --' + v + '-d: block;'));
});

test('台面在 Skyline 上挂 st--sky,关掉虹彩发丝边与判定圈(抠环靠 mask-composite)', () => {
  assert.match(read('pages/playkit/components/play-stage/index.wxml'), /\{\{_sky \? 'st--sky' : ''\}\}/);
  const s = read('pages/playkit/components/play-stage/index.wxss');
  assert.match(s, /\.st\.st--sky\.st--sky \{ --gki-edge-d: none; --gks-edge-d: none;/);
  assert.match(s, /\.st--sky \.gk-ring \{ display: none; \}/);
  assert.match(read('pages/playkit/style/gk-frame.wxss'), /content: ""; display: var\(--gks-edge-d, block\);/);
});

test('Skyline 填充一律 forwards:台面里结果行不做入场,判错淡出才压得住;背包飞入卡父级是 flex,inline-flex 换 flex', () => {
  assert.match(read('pages/playkit/components/play-stage/index.wxss'), /\.st--sky \.st__rcpt\.pk-in \{ animation: none; \}/);
  assert.match(read('pages/playkit/components/proto-bag/index.wxss'), /\.pb-fly__card \{ position: relative; display: flex;/);
});

test('em 字距(官方 WXSS 表 em ×)在同条规则字号已知处换成等值:calc(字号变量 × 系数) 或 30rpx 按钮的 rpx', () => {
  const fr = read('pages/playkit/style/gk-frame.wxss');
  assert.match(fr, /font-size: var\(--gk-fs-k\); font-weight: 600; line-height: 1\.2; letter-spacing: calc\(var\(--gk-fs-k\) \* \.04\);/);
  assert.match(read('pages/playkit/style/gk-selfcard.wxss'), /font-size: var\(--cy-type-section-title\); letter-spacing: calc\(var\(--cy-type-section-title\) \* -\.005\);/);
  assert.match(read('pages/playkit/components/map-popup/index.wxss'), /\.mpv--paper \.sbtn2 \{ border-radius: 4rpx; font-weight: 700; letter-spacing: 7\.2rpx;/);
  assert.match(read('pages/playkit/components/proto-sheets/index.wxss'), /\.ps--cyber \.ps__ok \{ border-radius: 19rpx; letter-spacing: 1\.2rpx;/);
});

test('外观字距 token 改成无单位系数,用的地方 calc(本元素字号 × 系数)(= 原 em,Skyline 不支持 em)', () => {
  const looks = noComments(read('pages/playkit/style/gk-looks.wxss'));
  assert.doesNotMatch(looks, /-ls:\s*[-.\d]+em/);
  assert.match(read('pages/play/flow.wxss'), /--gk-k-ls: \.24;/);
  assert.match(read('pages/playkit/components/playkit-silentorder/index.wxss'), /letter-spacing: calc\(23rpx \* var\(--gk-k-ls, \.12\)\)/);
  assert.match(read('pages/playkit/components/playkit-stopwatch/index.wxss'), /letter-spacing: calc\(var\(--cy-play-display-2xl\) \* var\(--gk-num-ls, -\.03\)\)/);
  assert.match(read('pages/playkit/components/playkit-random/index.wxss'), /letter-spacing: calc\(var\(--cy-type-sheet-title\) \* var\(--gk-rd-seal-ls, \.5\)\)/);
});

test('Skyline 整屏玩法列能滚:台面主体在 _sky && fullIn 时换 scroll-view,st--skyfull 让列进正常流、按钮 fixed;WebView 仍是原 view', () => {
  const w = read('pages/playkit/components/play-stage/index.wxml');
  assert.match(w, /<scroll-view wx:if="\{\{_sky && fullIn\}\}" class="st__body" scroll-y type="list"><slot><\/slot><\/scroll-view><view wx:else class="st__body"><slot><\/slot><\/view>/);
  assert.match(read('pages/playkit/components/play-stage/index.wxss'), /\.st\.st--skyfull \{ --pk-col-pos: relative; --pk-col-overflow: visible; --pk-col-minh: 100vh; --gkb-pos: relative; --gkb-ov: visible; --gkb-minh: 100vh; --pk-btn-pos: fixed; \}/);
  assert.match(read('pages/playkit/style/play-surface.wxss'), /min-height: var\(--pk-col-minh, auto\);/);
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /min-height: var\(--gkb-minh, auto\);/);
});

test('玩法里的结果行经 --gres-an 关入场(样式隔离:台面选择器够不到玩法节点);错答冷却条过渡经 --pk-cd-rm 还回;末世卡 Skyline 只留一层背景', () => {
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /animation-fill-mode: backwards; animation-name: var\(--gres-an, pk-in\);/);
  const s = read('pages/playkit/components/play-stage/index.wxss');
  assert.match(s, /--gres-an: none; --pk-cd-rm: transform 1s linear;/);
  assert.doesNotMatch(s, /\.st--sky \.gres\.pk-in/);
  assert.match(s, /\.st\.st--sky\.gk-look--survival\.gk-card \{ background-image: radial-gradient\(60% 40% at 90% 100%, rgba\(0,0,0,\.18\), transparent\); \}/);
  assert.match(read('pages/playkit/style/play-surface.wxss'), /@media \(prefers-reduced-motion: reduce\) \{ \.pk-cd__fill \{ transition: var\(--pk-cd-rm, none\); \} \}/);
});

test('清单脚本:门控规则(.st--sky / .play--sky)不计;已核条目读 scripts/skyline-allow.json(每组写证据);inline-flex 与 rgba(var()) 里的逗号不误报', () => {
  const src = read('scripts/skyline-inventory.js');
  assert.match(src, /const SKY_GATE = \/\\\.\(\?:st\|play\)--sky\\b\//);
  assert.match(src, /inline\(\?!-\)/);
  assert.match(src, /keep: \(m\) => topLevelComma\(m\[1\]\)/);
  const allow = JSON.parse(read('scripts/skyline-allow.json'));
  for (const g of allow.groups) { assert.ok(g.evidence && g.evidence.length > 20, g.what); assert.ok(g.at.length, g.what); }
});

// z27 真机 Q53(1):Skyline 不认 max(),故事流玩法锚点偏移改用 JS 先算好的 px(只在 sky 下);WebView 仍是原 calc(0px - max(...)) 字串
test("Skyline 玩法锚点让出顶栏:kitAim = max(340rpx, contentTop + 120rpx),外观页至少 350rpx", () => {
  const { kitHeadChrome } = require("../../pages/play/utils/kit-head.js");
  const win = { windowWidth: 390 };
  const lo = kitHeadChrome({ actionTop: 28, contentTop: 60 }, win, null);
  assert.equal(lo.kitAim, Math.round(340 * 390 / 750));
  assert.equal(lo.kitAimLk, Math.round(350 * 390 / 750));
  const hi = kitHeadChrome({ actionTop: 28, contentTop: 140 }, win, null);
  assert.equal(hi.kitAim, Math.round(140 + 120 * 390 / 750));
  assert.equal(hi.kitAimLk, hi.kitAim);
  const wxml = read("pages/play/index.wxml");
  assert.match(wxml, /style="\{\{ka \? 'top:-' \+ ka \+ 'px' : 'top:calc\(0px - max\(var\(--chfull-fade-end\), calc\(' \+ chrome\.contentTop \+ 'px \+ var\(--cy-btn-h\) \+ var\(--cy-space-3\)\), var\(--chfull-kit-top, 0px\)\)\)'\}\}"/);
  assert.equal((wxml.match(/data="\{\{item, chrome, ka: sky \? \(lookOn \? chrome\.kitAimLk : chrome\.kitAim\) : 0\}\}"/g) || []).length, 2);
});

test('pages/play/components 接手(2026-12-21):em 字距换同值、两处 grid 换 flex、金章单层背景、卡内滚动在 Skyline 走 scroll-view', () => {
  for (const f of ['pages/play/cast-play.wxss', 'pages/play/flow.wxss', 'pages/play/play-overlays.wxss', 'pages/play/components/list-sheet/index.wxss', 'pages/play/components/play-verdict/index.wxss', 'pages/play/components/xmas-finale/stop/index.wxss']) {
    assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /letter-spacing:\s*[\d.]+em/, f);
  }
  assert.match(read('pages/play/play-help.wxss'), /\.hl \{ display: flex; flex-direction: column; row-gap: 19rpx;/);
  const tb = read('pages/play/theme-backpack.wxss');
  assert.match(tb, /\.pb-clues \{ display: flex; flex-wrap: wrap; gap: 19rpx; \}/);
  assert.match(tb, /\.pb-clue \{ width: calc\(50% - 9\.5rpx\);/);
  const hex = read('pages/play/components/finish-medals/index.wxss');
  assert.doesNotMatch(hex, /repeating-linear-gradient\(100deg|background-blend-mode/);
  assert.match(hex, /background: #C9A54E;[^\n]*\n\s*background: conic-gradient\(from 20deg/);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<view class="sheet-body \{\{mode!=2 \? 'lk-pop sheet-glass' : ''\}\}"><scroll-view scroll-y="\{\{sky\}\}" type="list"[^>]*style="\{\{sky && mode!=2 \? 'max-height:calc\(100vh - var\(--sheet-top, 0px\) - 296rpx\)' : ''\}\}">/);
  const ov = read('pages/play/play-overlays.wxml');
  assert.match(ov, /class="ccp" style="max-height:[^"]*"><scroll-view scroll-y="\{\{sky\}\}" type="list"/);
  assert.match(read('pages/play/play-overlays.wxss'), /\.play--sky \.sc-foot\{display:flex;justify-content:center\}/);
});

test('look-tokens / proto-rows 接手(2026-12-21):属性选择器换类名(外观逐个列、工具行 dt-cN),按钮字距同值 calc', () => {
  const css = read('pages/play/look-tokens.wxss');
  assert.doesNotMatch(css, /\[class\*=/);
  const { STYLES } = require(path.join(ROOT, 'pages/play/utils/theme-look.js'));
  const embed = /^(\.play\.look--[^{]+)\{ --pk-embed-bg/m.exec(css)[1];
  const alb = /^(\.pk-lookhost\.look--[^{]+)\{ --alb-bg/m.exec(css)[1];
  for (const s of STYLES) { const k = 'look--' + s.value.toLowerCase(); assert.ok(embed.includes('.play.' + k) && embed.includes('.pk-lookhost.' + k) && alb.includes('.pk-lookhost.' + k), k); }
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--lk-ls:\.\d+em/g, ''), /letter-spacing:\s*[\d.]+em/);
  const rows = read('pages/play/proto-rows.wxss');
  assert.doesNotMatch(rows, /\[data-t=/);
  const wxml = read('pages/play/index.wxml');
  for (const m of wxml.matchAll(/<view class="drow([^"]*)"[^>]*data-t="(c\d)"/g)) assert.ok(m[1].includes('dt-' + m[2]), m[2]);
  assert.equal((wxml.match(/data-t="c\d"/g) || []).length, (wxml.match(/ dt-c\d/g) || []).length);
});

test('1221 P0 开玩法诊断:只在 Skyline 非正式版打,一条固定标签,记录只有布尔与固定枚举(不含服务端数据)', async () => {
  const { kitOpenDiag } = require(path.join(ROOT, 'pages/play/utils/kit-open-diag.js'));
  const logs = []; const origInfo = console.info; const origWx = global.wx; const origST = global.setTimeout;
  const run = (env, sky, kit, rect) => {
    global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }), getWindowInfo: () => ({ windowHeight: 800 }) };
    global.setTimeout = (fn) => fn();
    const page = { data: { sky, chapterFull: true, chapterParas: [{ kind: 'kit', nodeId: 7 }], playKit: { card: true, show: false } },
      createSelectorQuery: () => { const q = { select: () => ({ boundingClientRect: () => q }), exec: (cb) => cb([rect, null, null]) }; return q; } };
    kitOpenDiag(page, kit, 7, 'main');
  };
  try {
    console.info = (...a) => logs.push(a);
    run('release', true, { type: 'estimate', present: 'inline', title: '秘密题面' }, { top: 10, bottom: 20 });
    run('trial', false, { type: 'estimate', present: 'inline' }, { top: 10, bottom: 20 });
    assert.equal(logs.length, 0, '正式版 / WebView 不打');
    run('trial', true, { type: 'estimate', present: 'inline', title: '秘密题面', answer: 42 }, null);
    // Skyline 列表里不在屏:回调永远不来 → 仍有 pending 那一条
    const before = logs.length; global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }), getWindowInfo: () => ({ windowHeight: 800 }) };
    kitOpenDiag({ data: { sky: true }, createSelectorQuery: () => { const q = { select: () => ({ boundingClientRect: () => q }), exec: () => {} }; return q; } }, null, 8, 'r5');
    assert.equal(logs.length - before, 2, 'open / settled 各一条 pending');
    logs.splice(before);
  } finally { console.info = origInfo; global.wx = origWx; global.setTimeout = origST; }
  // 每个阶段先打一条 pending(不等量),量到再打 yes/no:open ×2 + settled ×2
  assert.equal(logs.length, 4);
  assert.equal(logs[0][0], '[sky-diag] kit-open');
  assert.deepEqual(logs[0][1], { phase: 'open', path: 'main', present: 'inline', storyOpen: true, hasKitView: true, estimate: true, blockInFlow: true, entryCard: true, fullShown: false, blockOnScreen: 'pending' });
  assert.equal(logs[1][1].blockOnScreen, 'no');
  assert.equal(logs[1][1].block, 'none'); assert.equal(logs[1][1].stage, 'none'); assert.equal(logs[1][1].card, 'none');
  assert.equal(logs[2][1].phase, 'settled');
  for (const v of Object.values(logs[0][1])) assert.ok(typeof v === 'boolean' || ['open', 'settled', 'main', 'r5', 'challenge', 'inline', 'fullscreen', 'none', 'pending', 'yes', 'no', 'some', 'zero'].includes(v));
  const src = read('pages/play/index.js');
  assert.equal((src.match(/kitOpenDiag\(this, /g) || []).length, 4);
});

test('1221 helpPanel.receipt 缺省是 { lines: [] }(Skyline wx:for 数据源不许 undefined;真机 z30 for-undefined helpPanel.receipt.lines)', () => {
  const src = read('pages/play/utils/play-help-panel.js');
  assert.doesNotMatch(src, /receipt: null/);
  assert.equal((src.match(/receiptView\([^)]*\) \|\| \{ lines: \[\] \}/g) || []).length, 2);
});

test('1221 z31:_landAt 在 Skyline 直接 scroll-into-view(不等永不回调的 boundingClientRect),玩法开着不抢;hero.node / hudChar 缺省带空数组', () => {
  const sc = require(path.join(ROOT, 'pages/play/utils/story-continuous.js'));
  const mk = (sky, adv) => { const p = { data: { sky, advancedPlay: { show: adv }, chapterGameAnchor: '' }, set: [], createSelectorQuery: () => ({ select: () => ({ fields: () => ({ select: () => ({ boundingClientRect: () => ({ exec: () => {} }) }) }) }) }) };
    p.setData = (d) => { p.set.push(d); Object.assign(p.data, d); }; return p; };
  const a = mk(true, false); sc.methods._landAt.call(a, 'chapter-block-3');
  assert.deepEqual(a.set, [{ chapterGameAnchor: 'chapter-block-3' }]);
  const b = mk(true, true); sc.methods._landAt.call(b, 'chapter-block-3');
  assert.deepEqual(b.set, [], '玩法开着:内嵌玩法自己对准');
  const c = mk(false, false); sc.methods._landAt.call(c, 'chapter-block-3');
  assert.deepEqual(c.set, [], 'WebView 仍先量(回调里才滚)');
  const js = read('pages/play/index.js');
  assert.doesNotMatch(js, /hero: \{ show: false, open: false, node: null,/);
  const hud = read('pages/play/utils/play-hud-overlays.js');
  assert.doesNotMatch(hud, /hudChar: null/);
  assert.match(read('pages/play/index.wxml'), /class="hud2-line" wx:if="\{\{hudChar\.state && !lookOn\}\}"/);
});
