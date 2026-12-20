'use strict';
// 2026-12-20 Skyline 车道 cloud-8:pages/play 切 Skyline(glass-easel)后,玩法组件 mixer … walk 这 22 个在 Skyline 下要能正常排版,WebView 逐像素不变。
// 规则出处(官方):Skyline WXSS 支持表 developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html、
// 组件支持 …/skyline/component.html(没有 inline 布局,内联文字只能在 text 里)、迁移指南 …/skyline/migration/。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const DIR = path.join(ROOT, 'pages/playkit/components');
const KITS = ['mixer', 'musiccorner', 'note', 'objectcard', 'photocheck', 'predict', 'pricepair', 'profile', 'qa', 'quiethold', 'random',
  'reaction', 'scan', 'shout', 'silentorder', 'slowtask', 'sort', 'steps', 'stopwatch', 'timewindow', 'typein', 'walk'];
const read = (kit, f) => fs.readFileSync(path.join(DIR, 'playkit-' + kit, f), 'utf8');
const files = (kit, ext) => fs.readdirSync(path.join(DIR, 'playkit-' + kit)).filter((f) => f.endsWith(ext));
const css = (kit) => read(kit, 'index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');

/* 极简 WXML 树:够判断「一个元素的直接子节点里同时有非空文字和元素」(block 透明) */
function tree(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs\b[\s\S]*?(\/>|<\/wxs>)/g, '');
  const root = { tag: '#root', kids: [] }; const st = [root];
  const re = /<\/?([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    if (m[4] !== undefined) { st[st.length - 1].kids.push({ text: m[4] }); continue; }
    if (m[0][1] === '/') { while (st.length > 1 && st[st.length - 1].tag !== m[1]) st.pop(); if (st.length > 1) st.pop(); continue; }
    const n = { tag: m[1], attrs: m[2], kids: [] }; st[st.length - 1].kids.push(n);
    if (m[3] !== '/' && !/^(image|input|icon|textarea|canvas|include|import)$/.test(m[1])) st.push(n);
  }
  return root;
}
const flat = (n) => n.kids.flatMap((k) => (k.tag === 'block' ? flat(k) : [k]));
function mixed(n, out = []) {
  if (n.tag && n.tag !== 'text' && n.tag !== 'block') {
    const ks = flat(n);
    if (ks.some((k) => k.text !== undefined && k.text.trim()) && ks.some((k) => k.tag)) out.push('<' + n.tag + n.attrs.slice(0, 60) + '>');
  }
  n.kids.forEach((k) => k.tag && mixed(k, out));
  return out;
}

function load(kit) {
  const file = path.join(DIR, 'playkit-' + kit, 'index.js');
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp };
  let def = null;
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.wx = global.wx || new Proxy({}, { get: () => () => ({}) });
  global.getApp = global.getApp || (() => ({ globalData: {} }));
  try { delete require.cache[require.resolve(file)]; require(file); } finally { Object.assign(global, prev); }
  return def;
}
function fakeThis(def, renderer, extra) {
  const calls = [];
  const data = Object.assign({}, def.data, extra);
  return { calls, renderer, data, setData(p) { calls.push(p); Object.assign(data, p); }, selectOwnerComponent: () => ({ data: { lookClass: 'look--stardust look-palette--blue' } }) };
}

test('cloud-8:22 个玩法的模板里没有「文字和子元素混排在同一个 view 里」(Skyline 没有 inline 布局,裸文字会自成一行)', () => {
  for (const k of KITS) for (const f of files(k, '.wxml')) {
    assert.deepStrictEqual(mixed(tree(read(k, f))), [], 'playkit-' + k + '/' + f);
  }
});

test('cloud-8:样式里不再写 Skyline 不认的单位 / 颜色关键字 / 选择器 / 简写', () => {
  for (const k of KITS) {
    const c = css(k);
    // em:只剩 reaction 一处作为「WebView 用、Skyline 丢弃」的第二条,前面必须有 rpx 兜底
    const em = c.match(/[\d.]+em\b/g) || [];
    if (k === 'reaction') assert.match(c, /gap: 12rpx;\s*gap: \.27em;/, 'reaction 的 em 前面要有 rpx 兜底');
    else assert.deepStrictEqual(em, [], k + ' em');
    assert.doesNotMatch(c, /currentColor/i, k + ' currentColor');
    assert.doesNotMatch(c, /:nth-child\(/, k + ' :nth-child');
    assert.doesNotMatch(c, /aspect-ratio\s*:/, k + ' aspect-ratio(Skyline 不认,图块会没有高度)');
    assert.doesNotMatch(c, /overflow-[xy]\s*:/, k + ' 单独设轴的 overflow');
    assert.doesNotMatch(c, /(^|[\s;{])mask\s*:/, k + ' mask 简写(Skyline 只认 mask-image 展开属性)');
    assert.doesNotMatch(c, /animation-fill-mode:\s*(backwards|none)/, k + ' backwards(Skyline 一律按 forwards)');
    // :not 要 8.0.49 起:全部换成正向类
    const nots = (c.match(/:not\(/g) || []).length;
    assert.ok(nots === 0, k + ' :not × ' + nots);
  }
});

test('cloud-8:多个 box-shadow / 多函数 filter 前面都有一条单层写法兜底(Skyline 不认后一条就留前一条,WebView 取后一条不变)', () => {
  const pairs = [
    ['scan', /box-shadow: 0 0 0 6rpx rgba\(52, 199, 89, \.9\);\s*box-shadow: 0 0 0 6rpx rgba\(52, 199, 89, \.9\), 0 0 77rpx/],
    ['slowtask', /\.sl-card\.sl-card--flash \{ box-shadow: 0 0 0 6rpx rgba\(52, 199, 89, \.9\); \}\s*\.sl-card\.sl-card--flash \{ box-shadow: 0 0 0 6rpx rgba\(52, 199, 89, \.9\), 0 0 80rpx/],
    ['qa', /box-shadow: 0 0 0 8rpx rgba\(255, 255, 255, \.28\); box-shadow: 0 0 0 8rpx rgba\(255, 255, 255, \.28\), 0 16rpx 40rpx/],
    ['photocheck', /filter: blur\(14px\); filter: blur\(14px\) saturate\(1\.2\);/],
    ['qa', /100% \{ opacity: 0; filter: blur\(18rpx\); filter: blur\(18rpx\) brightness/],
  ];
  for (const [k, re] of pairs) assert.match(css(k), re, k);
  // 键帽 / 暂停条:inset 阴影换成同宽 border(border-box),只剩一层阴影
  assert.match(css('typein'), /\.terminal__key \{[^}]*box-sizing:border-box; border:1rpx solid var\(--cy-color-play-line\); box-shadow:0 4rpx 0 var\(--cy-color-play-terminal-key-shadow\);/);
  assert.match(css('typein'), /\.terminal__key--next \{ border:3rpx solid var\(--cy-color-play-accent\); box-shadow:0 0 24rpx /);
  assert.match(css('scan'), /\.sc__bub--playing \.sc__play \{[^}]*box-sizing: border-box;\s*border: solid var\(--gk-card\);\s*border-width: 0 6rpx;/);
  assert.doesNotMatch(css('scan'), /inset 6rpx 0 0/);
});

test('cloud-8:方图用底内距撑高(aspect-ratio 在 Skyline 失效会变成空白块),子层绝对定位铺满', () => {
  assert.match(css('pricepair'), /\.pp__i \{[^}]*height: 0;\s*padding: 0 0 calc\(49\.99% - 7\.5rpx\);/);
  assert.match(css('pricepair'), /\.pp__img, \.pp__ph \{ position: absolute; left: 0; top: 0;/);
  assert.match(css('qa'), /\.qa__pic \{[^}]*height: 0;\s*padding-bottom: calc\(\(50% - 12rpx\) \* 1\.1\);/);
});

test('cloud-8:Skyline 才挂的类 —— this.renderer === skyline 时挂上,WebView 不挂(不多一次 setData)', () => {
  for (const [k, key] of [['qa', 'sky'], ['random', 'sky']]) {
    const def = load(k);
    const web = fakeThis(def, 'webview'); def.lifetimes.attached.call(web);
    assert.deepStrictEqual(web.calls, [], k + ' WebView 不 setData');
    const sky = fakeThis(def, 'skyline'); def.lifetimes.attached.call(sky);
    assert.deepStrictEqual(sky.calls, [{ [key]: true }], k + ' Skyline 挂 ' + key);
  }
  assert.match(read('qa', 'index.wxml'), /\{\{sky \? 'qa--sky' : ''\}\}/);
  assert.match(read('random', 'index.wxml'), /\{\{sky \? 'rd--sky' : ''\}\}/);
  assert.match(css('qa'), /\.qa--sky \.qa__opt\.is-right::before \{ content: none; \}/, '彩虹发丝边(conic + mask-composite)Skyline 不画');
  assert.match(css('random'), /\.rd--sky \.dk__face \{ box-shadow: 0 35rpx 77rpx rgba\(0, 0, 0, \.45\); backdrop-filter: blur\(31rpx\); \}/);

  const mc = load('musiccorner');
  const web = fakeThis(mc, 'webview', { inline: true, gkLook: '' }); mc.lifetimes.attached.call(web);
  assert.equal(web.data.gkLook, 'gk-look--stardust gk-pal--blue', 'WebView 外观类不变');
  const sky = fakeThis(mc, 'skyline', { inline: true, gkLook: '' }); mc.lifetimes.attached.call(sky);
  assert.equal(sky.data.gkLook, 'gk-look--stardust gk-pal--blue mc--sky');
  const half = fakeThis(mc, 'skyline', { inline: false, gkLook: '' }); mc.lifetimes.attached.call(half);
  assert.deepStrictEqual(half.calls, [], '半屏没有外观卡,也就没有要换的装饰');
  assert.match(css('musiccorner'), /\.mc--sky\.mc--look::after \{ content: none; \}/);
  assert.match(read('musiccorner', 'body.wxml'), /\{\{gkLook \? 'mc--look ' \+ gkLook : 'mc--nolook'\}\}/);
});

test('cloud-8:原 :not / :nth-child 换成正向类后,模板真的挂这些类', () => {
  const pc = read('photocheck', 'index.wxml');
  assert.match(pc, /\{\{inline \? 'pc--inline' : 'pc--full'\}\}/);
  assert.match(pc, /\{\{passed \? 'pc--passed' : 'pc--np'\}\}/);
  assert.match(css('photocheck'), /\.pc\.pc--full\.pc--np \.pc__box \{/);
  assert.match(css('photocheck'), /\.pc\.pc--full \.pc__verdict\.pc__verdict--no \{ color: var\(--cy-color-status-danger\); \}/, '整屏判错那句仍是红字');
  assert.match(read('predict', 'index.wxml'), /class="opt \{\{item\.cls\}\} pd__o\{\{index\}\}"/);
  assert.match(css('qa'), /\.qa--in\.qa--won \.qa__opt\.is-right \{ display: flex; \}/);
});

test('cloud-8:淡出与入场在同一节点时,淡出摘掉 pk-in(Skyline 的 forwards 末帧不再压住 opacity)', () => {
  assert.match(css('reaction'), /\.rk__res--fade \{ opacity: 0; animation: none; \}/);
  assert.match(css('stopwatch'), /\.sw__res--fade \{ opacity: 0; animation: none; \}/);
});
