'use strict';
// 2026-12-08 proto/kitsA 第二轮:猜数字 / 猜图 / 找东西 / 预测 / 翻卡 对照原型 web/src/world/games.js KIT.* + games.css / gameskin.css / v4.css 逐项核过之后钉住的几处。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const kit = (name, ext) => read('pages/playkit/components/playkit-' + name + '/index.' + ext);
const code = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

function load(name) {
  const file = path.join(ROOT, 'pages/playkit/components/playkit-' + name + '/index.js');
  const prev = { Component: global.Component, Behavior: global.Behavior };
  let def = null;
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  try { delete require.cache[require.resolve(file)]; require(file); } finally { Object.assign(global, prev); }
  return def;
}

test('猜数字:滑轨没有「已滑过」的填色,圆钮光圈读 --gk-hi;交过之后「就猜这个」不撤', () => {
  const wxml = kit('estimate', 'wxml'), css = code(kit('estimate', 'wxss'));
  assert.doesNotMatch(wxml, /est__fill/, '原型 gameskin.css:98 range 是 appearance:none,整条轨都是 --gk-tile');
  assert.doesNotMatch(css, /est__fill|est__r--off/);
  assert.match(css, /\.est__thumb::before, \.est__thumb::after \{[^}]*background: var\(--gk-hi\);/);
  assert.match(css, /\.est__thumb::before \{[^}]*opacity: \.28;/, '原型 0 0 0 5px color-mix(--gk-hi 28%)');
  assert.doesNotMatch(css, /--lk-a-rgb/, '光圈不是外观强调色');
  // 真机 z31 Q63:acts 行加了 capture-bind(惯性中被吞的第一下也认),行与钮都还在、都不带 wx:if —— 交过之后「就猜这个」不撤
  const acts = wxml.match(/<view class="acts"([^>]*)>\s*(<view class="sbtn2 pri[^>]*>)\{\{art \? '确认' : '就猜这个'\}\}<\/view>/);
  assert.ok(acts, 'acts 行里第一颗就是「就猜这个」');
  assert.doesNotMatch(acts[1], /wx:if/, 'acts 行不按交没交显隐');
  assert.doesNotMatch(acts[2], /wx:(?:if|elif)/, '「就猜这个」交过之后不撤');
  assert.match(acts[2], /bindtap="onSubmit"/);
});

test('猜图:方图没有底色;按压走独立 scale,点错过的那张也挤得动', () => {
  const css = code(kit('pricepair', 'wxss'));
  const tile = css.match(/\.pp__i \{[^}]*\}/)[0];
  assert.doesNotMatch(tile, /background/);
  assert.match(tile, /transition: transform \.25s, opacity \.25s, scale /);
  assert.match(css, /\.pp__press \{ scale: \.93 \.9;/);
  assert.match(css, /\.pp__i\.no \{ opacity: \.3; transform: scale\(\.96\); \}/);
});

test('找东西:没中的圈点下去满 700ms 整圈收走(不淡),中了 0.6s 过渡成绿圈', () => {
  const def = load('hidden');
  const delay = def.methods._ringDropDelay;
  assert.equal(delay(1000, 1000), 700);
  assert.equal(delay(1000, 1250), 450, '回执来得早:等满 700ms');
  assert.equal(delay(1000, 2400), 0, '回执来得晚:立刻收');
  assert.equal(delay(undefined, 2400), 700);
  const css = code(kit('hidden', 'wxss'));
  assert.doesNotMatch(css, /hd__ring--gone/);
  assert.match(css, /\.hd__ring--ok \{[^}]*box-shadow \.6s/);
  assert.doesNotMatch(css.match(/\.hd__scene--busy \{[^}]*\}/)[0], /opacity/, '等判的时候样子不变');
});

test('预测:押定之后选项不变淡、「就选它」不撤;选项逐行入场、圆点弹一下都是类切换', async () => {
  const wxml = kit('predict', 'wxml'), css = code(kit('predict', 'wxss'));
  assert.doesNotMatch(css, /\.opt--locked/);
  assert.match(wxml, /aria-disabled="\{\{picked < 0 \|\| committed\}\}"/);
  assert.match(css, /\.pd--pre \.opt \{ opacity: 0; transform: translateY\(31rpx\) scale\(\.97\); transition: none; \}/);
  assert.match(css, /\.pd--in \.opt \{ transition: opacity \.5s cubic-bezier\(\.22, 1\.2, \.36, 1\), transform \.5s cubic-bezier\(\.22, 1\.2, \.36, 1\); \}/);
  // 逐行晚 50ms:Skyline 的 :nth-child 要微信 8.0.50 → wx:for 序号类 pd__o{{index}}(.opts 只有 .opt,第 2 个子节点 = pd__o1,特异性同)
  assert.match(css, /\.pd--in \.opt\.pd__o1 \{ transition-delay: \.05s; \}/);
  assert.match(wxml, /class="opt pd__o\{\{index\}\} /);
  assert.match(css, /\.pd \.pd__i--pop \{ transform: scale\(\.6\); transition: none; \}/);
  assert.doesNotMatch(css.replace(/@keyframes pd-seal/g, ''), /@keyframes/, '只多整屏盖印那一下');

  const def = load('predict');
  const c = { data: Object.assign({}, def.data, { reducedMotion: false, options: [{ key: 'A', label: 'a' }, { key: 'B', label: 'b' }], closeAtHour: -1, revealDays: -1, revealHour: -1, shopAnswers: true, myOptionKey: '', closed: false, skipped: false }),
    setData(p) { Object.assign(this.data, p); }, triggerEvent() {}, selectComponent: () => null };
  Object.assign(c, def.methods);
  const show = Object.keys(def.observers).find((k) => k.includes('closeAtHour'));
  def.observers[show].call(c, true);
  assert.equal(c.data.optIn, 'pd--pre', '先摆到起点');
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(c.data.optIn, 'pd--in', '下一拍过渡回原位');
  c.onPick({ currentTarget: { dataset: { i: 1 } } });
  assert.equal(c.data.popI, 1);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(c.data.popI, -1, '下一拍放回');
  c.onPick({ currentTarget: { dataset: { i: 1 } } });
  assert.equal(c.data.popI, -1, '重点已选的那一行不再弹');
  c.onCommit();
  assert.equal(c.data.committed, true);
  assert.equal(c.data.cards[0].cls, 'opt--locked');
  def.observers[show].call(c, false);   // 收起:清掉计时器
  assert.equal(c._inT, null);

  // 减少动态:原样显示,不走入场、不弹
  const r = { data: Object.assign({}, c.data, { reducedMotion: true, optIn: '', popI: -1, committed: false }), setData(p) { Object.assign(this.data, p); }, triggerEvent() {} };
  Object.assign(r, def.methods);
  def.observers[show].call(r, true);
  assert.equal(r.data.optIn, '');
  r.onPick({ currentTarget: { dataset: { i: 0 } } });
  assert.equal(r.data.popI, -1);
});

test('翻卡:牌面带磨砂(下面那张牌的字透上来是糊的);「城印」的 92% 只是星尘的字色', () => {
  const css = code(kit('random', 'wxss'));
  assert.match(css, /\.dk__back \{[^}]*backdrop-filter: var\(--gk-rd-back-bd, blur\(31rpx\) saturate\(1\.4\)\);/);
  assert.match(css, /\.dk__front \{[^}]*backdrop-filter: var\(--gk-rd-front-bd, blur\(35rpx\) saturate\(1\.4\)\);/);
  assert.doesNotMatch(css.match(/\.dk__seal \{[^}]*\}/)[0], /opacity/);
  assert.match(css, /color: var\(--gk-rd-back-ink, rgba\(var\(--lk-ink-rgb, 255, 255, 255\), \.92\)\);/);
});

test('共用主钮:禁用时没有光晕(原型 .sbtn2.pri:not([disabled]) 才有)', () => {
  assert.match(code(read('pages/playkit/style/gk-kit.wxss')), /\.sbtn2\.pri\.sbtn2--off \{ box-shadow: none; \}/);
});
