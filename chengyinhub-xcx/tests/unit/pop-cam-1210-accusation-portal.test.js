'use strict';
/* pop-cam-1210-3 · 故事流里内嵌的指认玩法:确认 / 线索弹窗居中在整屏(原型 moregames.css:16-19 .mg-popw 挂在 #ph 上,压暗整台手机)。
 * 原来内嵌时 .ac-cf 是 absolute,只能居中在玩法卡上:卡比屏高,卡滚到哪弹窗就落在哪(业主说的「有时偏高、不居中」之一);
 * 故事段落 .st-line.is-in 带 transform / filter(fixed 被困住),.chfull__scroll 带渐隐遮罩(弹窗上下沿被吃掉),所以只能挂到页面根(root-portal)。
 * 挂出去后外观变量不再继承:开弹窗前从同一层的 .ac-probe 读出最终颜色 / 圆角 / 字体,写回弹窗那一层;读不到就留在卡里(原样)。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const DIR = 'pages/playkit/components/playkit-accusation/';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function rule(css, selector) {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, 'missing rule ' + selector);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
}
function decl(body, prop) {
  const m = new RegExp('(?:^|[;\\s])' + prop.replace(/[-]/g, '\\-') + '\\s*:\\s*([^;]+)').exec(body);
  return m ? m[1].trim() : '';
}

test('pop-cam-1210-3:两个弹窗都包在 root-portal 里,读到外观才挂出去;内嵌才放探针', () => {
  const wxml = read(DIR + 'index.wxml');
  const portals = wxml.match(/<root-portal enable="\{\{!!cfVars\}\}" wx:if="\{\{(confirmOpen|clueOpen >= 0)\}\}">\s*<view class="ac-cf[ "]/g) || [];
  assert.strictEqual(portals.length, 2, '确认、线索两个弹窗各一个 root-portal');
  assert.strictEqual((wxml.match(/<\/root-portal>/g) || []).length, 2);
  assert.ok(/<view class="ac-probe" wx:if="\{\{inline\}\}"/.test(wxml), '探针只在内嵌时出现');
  assert.ok(wxml.indexOf('ac-probe') < wxml.indexOf('<root-portal'), '探针与弹窗同一层(play-stage 的插槽里),继承同一组外观变量');
  const shells = wxml.match(/<view class="ac-cf [^"]*"[^>]*>/g) || [];
  assert.strictEqual(shells.length, 2);
  shells.forEach((tag) => {
    assert.ok(tag.indexOf("cfVars ? 'ac-cf--portal' : (inline ? 'ac-cf--card' : '')") > 0, '挂出去 / 退回卡里由 cfVars 决定');
    assert.ok(tag.indexOf('style="{{cfVars}}"') > 0, '外观值写回弹窗那一层');
    assert.ok(tag.indexOf("reducedMotion ? 'ac-cf--reduced'") > 0, '减弱动态不再靠兄弟选择器');
  });
  assert.ok(!/\.length/.test(wxml), 'WXML 不读 .length');
});

test('pop-cam-1210-3:几何 —— 挂出去的弹窗是整屏 fixed;只有退路才 absolute;探针的兜底与面板一致', () => {
  const css = read(DIR + 'index.wxss');
  const w = rule(css, '.ac-cf {');
  assert.strictEqual(decl(w, 'position'), 'fixed');
  ['left', 'top', 'right', 'bottom'].forEach((s) => assert.strictEqual(decl(w, s), '0', s));
  assert.strictEqual(decl(w, 'padding'), '38rpx', '原型 .mg-popw 四边 20px');
  assert.strictEqual(decl(w, 'align-items'), 'flex-start');
  const p = rule(css, '.ac-cf__panel {');
  assert.strictEqual(decl(p, 'margin'), 'auto');
  assert.strictEqual(decl(p, 'max-height'), '80%');
  assert.ok(!/\.ac--inline\s*~\s*\.ac-cf/.test(css), '不再有「内嵌就 absolute」:root-portal 包一层后兄弟选择器也选不中了');
  assert.ok(!/\.ac-cf--portal\s*\{/.test(css), '挂出去的那一层不另写位置,就用 .ac-cf 的整屏 fixed');
  assert.strictEqual(decl(rule(css, '.ac-cf--card {'), 'position'), 'absolute', '读不到外观 → 留在卡里');
  const probe = rule(css, '.ac-probe {');
  assert.strictEqual(decl(probe, 'visibility'), 'hidden');
  assert.strictEqual(decl(probe, 'width'), '0');
  assert.strictEqual(decl(probe, 'background-color'), decl(p, 'background'), '探针底色 = 面板底色的同一条 var 链');
  assert.ok(/\.ac-cf--reduced \.ac-cf__mask, \.ac-cf--reduced \.ac-cf__panel \{[^}]*transition: none/.test(css));
});

/* 组件:SelectorQuery 读探针 → cfVars;整屏玩法不读 */
function load(inline, box) {
  let def;
  const prev = { Component: global.Component, wx: global.wx, Behavior: global.Behavior };
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.wx = { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}), vibrateShort() {}, getStorageSync: () => '' };
  const file = path.join(ROOT, DIR + 'index.js');
  delete require.cache[require.resolve(file)];
  require(file);
  Object.assign(global, prev);
  const queried = [];
  const vm = Object.assign({}, def.methods, {
    data: Object.assign({}, def.data, { inline, reducedMotion: true, suspects: [{ id: 's1', name: '老周', initial: '老' }], cur: 0, pins: [{ name: '票根' }] }),
    setData(p) { Object.assign(this.data, p); },
    createSelectorQuery() {
      const q = { select(sel) { queried.push(sel); return q; }, fields(opt, cb) { queried.push(opt.computedStyle.join(',')); q._cb = () => cb(box); return q; }, exec() { q._cb(); } };
      return q;
    },
  });
  return { vm, queried };
}
const STARDUST = { backgroundColor: 'rgb(42, 42, 42)', color: 'rgb(242, 242, 240)', borderTopColor: 'rgb(154, 160, 170)', borderBottomColor: 'rgb(10, 10, 10)', borderTopLeftRadius: '24.96px', fontFamily: '"Songti SC", serif' };

test('pop-cam-1210-3:内嵌 —— 开确认前读探针,带着外观挂到页面根', () => {
  const { vm, queried } = load(true, STARDUST);
  vm.onConfirm();
  assert.deepStrictEqual(queried, ['.ac-probe', 'backgroundColor,color,borderTopColor,borderBottomColor,borderTopLeftRadius,fontFamily']);
  assert.strictEqual(vm.data.confirmOpen, true);
  assert.strictEqual(vm.data.cfVars, "--lk-pop:rgb(42, 42, 42);--lk-ink:rgb(242, 242, 240);--gk-ink:rgb(242, 242, 240);--ink:rgb(242, 242, 240);--lk-mute:rgb(154, 160, 170);--gk-mute:rgb(154, 160, 170);--sub:rgb(154, 160, 170);--lk-bg:rgb(10, 10, 10);--gk-btn-r:24.96px;font-family:'Songti SC', serif");
  vm.onConfirmCancel();
  vm.onOpenClue({ currentTarget: { dataset: { i: 0 } } });
  assert.strictEqual(vm.data.clueOpen, 0);
  assert.ok(vm.data.cfVars.indexOf('--lk-pop:rgb(42, 42, 42)') === 0, '线索弹窗同一条路');
});

test('pop-cam-1210-3:读不到(空、透明、缺项)→ 不挂出去,留在卡里;整屏玩法不读', () => {
  [{}, null, Object.assign({}, STARDUST, { backgroundColor: 'rgba(0, 0, 0, 0)' }), Object.assign({}, STARDUST, { color: '' })].forEach((box) => {
    const { vm } = load(true, box);
    vm.onConfirm();
    assert.strictEqual(vm.data.confirmOpen, true, '弹窗照开');
    assert.strictEqual(vm.data.cfVars, '');
  });
  const { vm, queried } = load(false, STARDUST);
  vm.onConfirm();
  assert.deepStrictEqual(queried, [], '整屏玩法本来就在页面根的 fixed 层,不读');
  assert.strictEqual(vm.data.cfVars, '');
  assert.strictEqual(vm._portalVars({ backgroundColor: 'red;x', color: 'a', borderTopColor: 'b', borderBottomColor: 'c', borderTopLeftRadius: '1px' }).indexOf('red;x'), -1, '值里的分号不能拼出新声明');
});

/* 落点:挂出去后壳 = 整屏,卡在 20px 留白里 margin:auto;原来内嵌时壳 = 玩法卡,卡滚到哪落到哪 */
function place(screenW, screenH, cardH, shell) {
  const pad = 38 * screenW / 750;
  const box = shell.h - pad * 2;
  const h = Math.min(cardH, box * 0.8);
  const top = shell.top + pad + (box - h) / 2;
  return top + h / 2 - screenH / 2;
}
test('pop-cam-1210-3:矮屏 / 高屏都在屏幕正中;原来随卡的滚动位置偏', () => {
  [[320, 568], [375, 667], [390, 844], [430, 932]].forEach(([w, h]) => {
    [300, 520, 2000].forEach((cardH) => assert.ok(Math.abs(place(w, h, cardH, { top: 0, h })) < 0.01, w + 'x' + h + ' 卡高 ' + cardH));
    const before = place(w, h, 300, { top: -900, h: 1400 });
    assert.ok(Math.abs(before) > 50, '原来:玩法卡 1400 高、上沿滚出 900 → 弹窗偏 ' + before.toFixed(0) + 'px');
  });
});
