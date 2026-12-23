// r7 外观字 / 主色(lane LOOKTYPE):纸本眉标宋体字距 .24em、题目楷体常规字重;纸本只用砖红;星尘 d20 白钮;末世照片框 / 主钮暖橙光。
// 只查 token 和读它的规则,样子在 DevTools 里对原型逐外观比。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const css = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('纸本 token:眉标宋体字距系数 .24(= .24em,Skyline 不支持 em)、题目楷体 400(台面与玩家页两处一致)', () => {
  for (const f of ['pages/playkit/style/gk-looks.wxss', 'pages/play/flow.wxss']) {
    const s = css(f);
    assert.match(s, /--gk-k-font: "Songti SC"/, f);
    assert.match(s, /--gk-k-ls: \.24;/, f);
    assert.match(s, /--gk-t-w: 400/, f);
    // AUDIT-SYSTEM:原型 games.css:813 文楷排最前(CyWenKai 网络字体),系统楷体紧随其后
    assert.match(s, /--gk-t-font: "CyWenKai", "Kaiti SC"/, f);
  }
  assert.match(css('pages/playkit/style/gk-looks.wxss'), /\.gk-look--cyber \{[^}]*--gk-k-font: var\(--lk-fm, monospace\); --gk-k-ls: \.1;/);
});

test('眉标 / 题目都读外观字 token,其余外观落回原值', () => {
  const kit = css('pages/playkit/style/gk-kit.wxss');
  assert.match(kit, /\.gk__k \{[^}]*font-family: var\(--gk-k-font, inherit\);[^}]*letter-spacing: calc\(var\(--cy-type-label\) \* var\(--gk-k-ls, \.04\)\)/);
  assert.match(kit, /\.gk__t \{[^}]*font-weight: var\(--gk-t-w, 700\)/);
  for (const c of ['bt__title', 'cf__prompt', 'so__prompt', 'ma__prompt', 'br__q', 'hm__q', 'qa__q', 'ac__q']) {
    assert.match(kit, new RegExp('\\.' + c + '\\.' + c + '[^{]*\\{ font-family: var\\(--gk-t-font, inherit\\); font-weight: var\\(--gk-t-w, 700\\)'), c);
  }
  const eb = css('pages/playkit/style/gk-eyebrow.wxss');
  for (const c of ['qt__t', 'sh__t', 'sp__t', 'jc__t', 'd20__title', 'dzi__k', 'mc__title']) assert.match(eb, new RegExp('\\.' + c + '\\.' + c), c);
  assert.match(css('pages/playkit/style/gk-frame.wxss'), /\.gk-look--paper \.gk-k \{[^}]*font-family: var\(--gk-k-font, inherit\)/);
  for (const k of ['playkit-diceroll', 'playkit-musiccorner']) {
    assert.match(fs.readFileSync(path.join(root, 'pages/playkit/components', k, 'index.wxss'), 'utf8'), /^@import "\/pages\/playkit\/style\/gk-eyebrow\.wxss";/, k);
  }
});

test('主色:d20 / 作品命名 / 沉默点单 / 慢任务读卡面高亮色,不再读页面金色或暮蓝', () => {
  assert.match(css('pages/playkit/components/playkit-diceroll/index.wxss'), /\.d20__roll \{[^}]*background: var\(--gk-hi\); color: var\(--gk-on\)/);
  const dn = css('pages/playkit/components/playkit-diyname/index.wxss');
  assert.doesNotMatch(dn, /\.dn, \.dn__cta \{[^}]*--gk-hi/, '派生只挂在认不出外观时');
  assert.match(dn, /\.dn--nolook \{[^}]*--gk-hi: var\(--lk-a/);
  assert.match(fs.readFileSync(path.join(root, 'pages/playkit/components/playkit-diyname/body.wxml'), 'utf8'), /\{\{gkLook \|\| 'dn--nolook'\}\}/);
  const sl = css('pages/playkit/components/playkit-slowtask/index.wxss');
  assert.match(sl, /--cy-comp-btn-primary-bg: var\(--gk-hi, var\(--cy-color-playkit-slow\)\)/);
  assert.doesNotMatch(sl, /:\s*var\(--cy-color-playkit-slow\)/, '暮蓝只做兜底');
});

test('末世暖橙光只由末世给,相册 / 找东西的照片框和主钮读它', () => {
  const looks = css('pages/playkit/style/gk-looks.wxss');
  const defs = looks.split('\n').filter((l) => l.includes('--gk-glow:'));
  assert.ok(defs.every((l) => l.includes('.gk-look--survival')));
  assert.equal(defs.filter((l) => !l.startsWith('.gk-dice')).length, 1);
  assert.match(looks, /\.gk-look--survival \{ --gk-glow: 0 0 46rpx rgba\(169, 155, 255, \.42\); \}/);
  assert.match(css('pages/playkit/components/playkit-album/index.wxss'), /\.al \{[^}]*box-shadow: var\(--gk-glow, none\)/);
  assert.match(css('pages/playkit/components/playkit-album/index.wxss'), /\.al-k \.sbtn2\.pri \{ box-shadow: var\(--gk-glow, var\(--gk-sel-sh, none\)\)/);
  assert.match(css('pages/playkit/components/playkit-hidden/index.wxss'), /\.hd__scene \{[^}]*box-shadow: var\(--gk-glow, none\)/);
});
