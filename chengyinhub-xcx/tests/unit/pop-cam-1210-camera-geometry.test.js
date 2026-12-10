'use strict';
/* pop-cam-1210 · 拍照取景层的几何照原型钉住(games.css:777-802 + 942-955 后写生效值;390×844 上量到的盒子见 docs/handoff/proto-parity-1208/POP-CAM.md):
 *   取景卡 左右 14px · 高 min(56%, 470px) · 圆角 34px;四角括号 inset 22% 12% 18%、臂 22×2px;胶囊离卡底 16px;
 *   标题 top 18 left 20 right 66;✕ 右上 12px;底栏左右 22px、离底 28px、行高 84px、间距 10px;快门 72px 白圈 4px + 芯 56px。
 * 拍照审核(photoCheck / qaShot)与拍物成卡(objectCard)是同一个取景层,两边的数必须一样。
 * 实时 <camera> 必须是「overflow:hidden + 圆角」那一层的直接孩子(原生同层组件靠直接父层裁圆角)。 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PC = 'pages/playkit/components/playkit-photocheck/index';
const OC = 'pages/playkit/components/playkit-objectcard/index';

function rule(css, selector) {
  const at = css.indexOf('\n' + selector);
  assert.ok(at >= 0, 'missing rule ' + selector);
  const open = css.indexOf('{', at);
  return css.slice(open + 1, css.indexOf('}', open));
}
function decl(body, prop) {
  const m = new RegExp('(?:^|[;\\s])' + prop + '\\s*:\\s*([^;]+)').exec(body);
  return m ? m[1].trim() : '';
}
const px = (v) => { const m = /^(-?[\d.]+)rpx$/.exec(v); assert.ok(m, 'not an rpx value: ' + v); return Number(m[1]) * 390 / 750; };
const near = (v, want, what) => assert.ok(Math.abs(px(v) - want) <= 0.5, what + ': ' + v + ' = ' + px(v).toFixed(2) + 'px, 原型 ' + want + 'px');

/* 每个零件在两个组件里的选择器 */
const KITS = [
  { name: '拍照审核', css: read(PC + '.wxss'), card: '.pc__pop {', c: '.pc__c {', tag: '.pc__tag {', ttl: '.pc__ttl {', x: '.pc__x {', shutter: '.pc__shutter {', core: '.pc__shutter-i {', lnk: '.pc__lnk {' },
  { name: '拍物成卡', css: read(OC + '.wxss'), card: '.oc__vf {', c: '.oc__c {', tag: '.oc__tag {', ttl: '.oc__ttl {', x: '.oc__x {', shutter: '.oc__shutter {', core: '.oc__shutter-in {', lnk: '.oc__lnk {' },
];

test('pop-cam-1210:取景卡 —— 左右 14px、高 min(56%, 470px)、四角 34px 圆角并裁切', () => {
  KITS.forEach((k) => {
    const card = rule(k.css, k.card);
    near(decl(card, 'left'), 14, k.name + ' left');
    near(decl(card, 'right'), 14, k.name + ' right');
    const h = /^min\(56(%|vh), ([\d.]+rpx)\)$/.exec(decl(card, 'height'));
    assert.ok(h, k.name + ' height = min(56%, …): ' + decl(card, 'height'));
    near(h[2], 470, k.name + ' 高上限');
    assert.strictEqual(decl(card, 'overflow'), 'hidden', k.name + ' 卡裁切');
    const r = decl(card, 'border-radius');
    near(/^var\(--oc-vf-r\)$/.test(r) ? decl(rule(k.css, '.oc { --oc-vf-r'), '--oc-vf-r') : r, 34, k.name + ' 圆角');
  });
});

test('pop-cam-1210:两个组件的取景卡顶边一样高(胶囊底 + 8px 之后再 4rpx)', () => {
  assert.strictEqual(decl(rule(KITS[0].css, '.pc__pop {'), 'top'), 'calc(var(--pc-top, 96px) + 4rpx)');
  assert.strictEqual(decl(rule(KITS[1].css, '.oc__vf {'), 'top'), '4rpx', '.oc__sheet 的 top 已是胶囊底 + 8px');
  assert.match(read(OC + '.wxml'), /class="oc__sheet" style="top:\{\{topSafe\}\}px"/);
  // 两边顶边的算式同源:胶囊底 + 8,次选状态栏 + 52,兜底 96
  [PC, OC].forEach((f) => { const js = read(f + '.js'); assert.match(js, /menu\.bottom \+ 8\)/); assert.match(js, /statusBarHeight \+ 52\)/); });
});

test('pop-cam-1210:四角括号、胶囊、标题、✕ 的位置照原型', () => {
  KITS.forEach((k) => {
    const c = rule(k.css, k.c);
    assert.deepStrictEqual([decl(c, 'left'), decl(c, 'right'), decl(c, 'top'), decl(c, 'bottom')], ['12%', '12%', '22%', '18%'], k.name + ' 括号 inset 22% 12% 18%');
    assert.ok(/\/ 42rpx 4rpx no-repeat/.test(c) && /\/ 4rpx 42rpx no-repeat/.test(c), k.name + ' 括号臂 22×2px');
    assert.strictEqual((c.match(/no-repeat/g) || []).length, 8, k.name + ' 四个角各两段');
    const tag = rule(k.css, k.tag);
    near(decl(tag, 'bottom'), 16, k.name + ' 胶囊离卡底');
    assert.strictEqual(decl(tag, 'left'), '50%');
    const ttl = rule(k.css, k.ttl);
    near(decl(ttl, 'top'), 18, k.name + ' 标题 top'); near(decl(ttl, 'left'), 20, k.name + ' 标题 left'); near(decl(ttl, 'right'), 66, k.name + ' 标题 right');
    const x = rule(k.css, k.x);
    near(decl(x, 'top'), 12, k.name + ' ✕ top'); near(decl(x, 'right'), 12, k.name + ' ✕ right');
    assert.strictEqual(decl(x, 'border-radius'), '50%');
  });
});

test('pop-cam-1210:底栏 —— 左右 22px、离底 28px + 安全区、行高 84px、间距 10px;快门 72 / 白圈 4 / 芯 56', () => {
  const box = rule(KITS[0].css, '.pc__box {');
  assert.strictEqual(decl(box, 'padding'), '0 42rpx calc(54rpx + env(safe-area-inset-bottom))');
  const pbar = rule(KITS[0].css, '.pc__bar {');
  const obar = rule(KITS[1].css, '.oc__bar {');
  near(decl(obar, 'left'), 22, '拍物成卡 底栏 left'); near(decl(obar, 'right'), 22, '拍物成卡 底栏 right');
  assert.strictEqual(decl(obar, 'bottom'), 'calc(env(safe-area-inset-bottom) + 54rpx)');
  [['拍照审核', pbar], ['拍物成卡', obar]].forEach(([n, b]) => {
    assert.strictEqual(decl(b, 'display'), 'grid', n + ' 三栏');
    assert.match(decl(b, 'grid-template-columns'), /^(minmax\(0, )?1fr\)? auto (minmax\(0, )?1fr\)?$/, n + ' 1fr auto 1fr');
    near(decl(b, 'min-height'), 84, n + ' 行高'); near(decl(b, 'gap'), 10, n + ' 间距');
  });
  near('42rpx', 22, '左右'); near('54rpx', 28, '离底');
  KITS.forEach((k) => {
    const s = rule(k.css, k.shutter);
    near(decl(s, 'width'), 72, k.name + ' 快门宽'); near(decl(s, 'height'), 72, k.name + ' 快门高');
    assert.match(decl(s, 'box-shadow'), /^inset 0 0 0 8rpx /, k.name + ' 白圈 4px');
    const core = rule(k.css, k.core);
    near(decl(core, 'width'), 56, k.name + ' 芯'); near(decl(core, 'height'), 56, k.name + ' 芯');
    const lnk = rule(k.css, k.lnk);
    assert.strictEqual(decl(lnk, 'text-decoration'), 'underline', k.name + ' 文字链下划线');
    assert.ok(px(decl(lnk, 'min-height')) >= 44, k.name + ' 文字链热区 ≥ 44px(门禁要 88rpx)');
  });
  assert.match(KITS[0].css, /\.pc:not\(\.pc--inline\) \.pc__shutter \{ box-shadow: inset 0 0 0 8rpx #fff; \}/);
  assert.match(KITS[1].css, /\.oc__bar--cam \.oc__shutter \{ box-shadow: inset 0 0 0 8rpx #fff; \}/);
});

/* <camera> 的直接父层:取 wxml 里 <camera 之前最近一个没闭合的 <view class="…"> */
function cameraParentClass(wxml) {
  const at = wxml.indexOf('<camera');
  assert.ok(at > 0, 'no <camera>');
  const stack = [];
  const re = /<(\/?)(view|block)\b([^>]*?)(\/?)>/g;
  let m;
  const head = wxml.slice(0, at).replace(/<!--[\s\S]*?-->/g, '');
  while ((m = re.exec(head))) {
    if (m[1]) stack.pop();
    else if (!m[4]) stack.push((/class="([^"{ ]+)/.exec(m[3]) || [])[1] || m[2]);
  }
  return stack[stack.length - 1];
}
test('pop-cam-1210:实时相机的直接父层自己裁圆角(overflow:hidden + 34px),相机铺满它', () => {
  const pcParent = cameraParentClass(read(PC + '.wxml'));
  assert.strictEqual(pcParent, 'pc__pv');
  const pv = rule(KITS[0].css, '.pc__pv {');
  assert.strictEqual(decl(pv, 'overflow'), 'hidden');
  near(decl(pv, 'border-radius'), 34, '.pc__pv 圆角');
  ['left', 'top', 'right', 'bottom'].forEach((s) => assert.strictEqual(decl(pv, s), '0', '.pc__pv 铺满取景卡'));
  const cam = rule(KITS[0].css, '.pc__cam {');
  assert.deepStrictEqual([decl(cam, 'display'), decl(cam, 'width'), decl(cam, 'height')], ['block', '100%', '100%']);

  const ocParent = cameraParentClass(read(OC + '.wxml'));
  assert.strictEqual(ocParent, 'oc__vf');
  const live = rule(KITS[1].css, '.oc__live {');
  assert.deepStrictEqual([decl(live, 'width'), decl(live, 'height')], ['100%', '100%']);
  // 相机本身不写圆角 / transform:原生组件自己的圆角在安卓上不认,只认父层裁切
  [cam, live].forEach((b) => { assert.strictEqual(decl(b, 'border-radius'), ''); assert.strictEqual(decl(b, 'transform'), ''); });
});

test('pop-cam-1210:遮罩是原型 .pvpop.on 的 rgba(6,8,18,.9),四个外观同一个值', () => {
  assert.match(rule(KITS[0].css, '.pc__dim {'), /background:\s*rgba\(6, 8, 18, \.9\)/);
  assert.match(rule(KITS[1].css, '.oc__dim {'), /background:\s*rgba\(6, 8, 18, \.9\)/);
  // 外观只换墨色,不许按外观改取景卡的盒子
  KITS.forEach((k) => assert.ok(!/\.look--[a-z]+[^{]*\.(pc__pop|oc__vf)\b/.test(k.css), k.name + ' 没有按外观改取景卡'));
});
