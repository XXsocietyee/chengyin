'use strict';
// 车道 FEEDBACK 1210 · lead 12-10 两条 P0(origin/proto/brief-1208 docs/handoff/proto-parity-1208/shots/check/):
//   paper-hidden-black-1210.png:纸本整屏玩法(找东西)落在皮肤缺省的近黑底上,纸本墨色字 / 纸色框看不见;
//   paper-check-button-under-indicator-1210.png:故事流里 D20 卡高过一屏,「按住摇骰」停在底部渐隐 / Home 条下。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const STAGE = 'pages/playkit/components/play-stage/';

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

test('纸本整屏:台面认出外观且不是内嵌 → 挂 st--fulllook,底 = 纸色 --gk-card(原型 .gfull);内嵌 / 没外观不挂', () => {
  const wxml = read(STAGE + 'index.wxml');
  assert.match(wxml, /\{\{fullLook \? 'st--fulllook' : ''\}\}/);
  const css = read(STAGE + 'index.wxss');
  assert.match(css, /\.gk-look--paper\.st--fulllook \{ background: var\(--pk-stage-bg, var\(--gk-card\)\); \}/);
  assert.match(css, /\.st--fulllook \{ background: var\(--pk-stage-bg, var\(--lk-bg, var\(--bg\)\)\); \}/);
  const def = load(STAGE + 'index.js');
  const src = read(STAGE + 'index.js');
  assert.match(src, /const fullLook = !!\(show && c\.look && !c\.inline && !this\.data\.cardInline\);/);
  assert.equal(def.data.fullLook, false);
  // 规则在 .st 基础规则(background: var(--pk-stage-bg, var(--bg)))之后,同权重后写者胜
  assert.ok(css.indexOf('.gk-look--paper.st--fulllook') > css.indexOf('background: var(--pk-stage-bg, var(--bg));'));
});

test('主按钮露出来:按钮底落在「屏高 − 135rpx 渐隐 − 8px」之上;不够就多滚,但块顶最多滚到故事流顶', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  A.liftBy = (block, viewH, f) => A.liftPlan(block, block && block.top, viewH, f).by;   // liftBy(兼容壳)生产无人调用,review-1221 删掉;这里照原口径走 liftPlan
  const fade = A.FADE_RPX * 390 / 750;   // 390 宽机
  // 截图那张:块顶 172,块底 700(含下内边距 60),可见 676 → 按钮底 640 > 676 − 70 − 8
  const by = A.liftBy({ top: 172, bottom: 700, padBottom: 60 }, 676, fade);
  assert.ok(by > 0);
  assert.ok(Math.abs(640 - by - (676 - fade - 8)) < 1e-6, '滚完按钮底正好在渐隐之上');
  // 已经露着:不动
  assert.equal(A.liftBy({ top: 172, bottom: 500, padBottom: 60 }, 676, fade), 0);
  // 卡高过一屏:最多把块顶滚到 0
  assert.equal(A.liftBy({ top: 40, bottom: 2000, padBottom: 60 }, 676, fade), 40);
  assert.equal(A.liftBy(null, 676, fade), 0);
  assert.equal(A.FADE_RPX, 135);
  assert.match(read('pages/play/index.wxss'), /calc\(100% - 135rpx\), transparent\)/, '渐隐值与故事流遮罩同步');
});

test('主按钮露出来:对准之后真的去量、去滚;玩家碰过故事流就不动', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  const calls = [];
  const realWx = global.wx;
  global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) };
  const q = { _f: [], select(s) { this._f.push(s); return this; }, fields() { return this; }, boundingClientRect() { return this; }, exec(cb) {
    cb([{ node: { scrollTo: (o) => calls.push(o) }, height: 676, top: 0, scrollTop: 1000 }, { top: 172, bottom: 700, paddingBottom: '60px' }, { top: 120 }, null]); } };
  const page = { data: { chapterFull: true, reducedMotion: true }, createSelectorQuery: () => q };
  try {
    A.liftAction(page, 'chapter-kit-77', Date.now());
    assert.deepEqual(q._f, ['.chfull__scroll', '#kitblk-77', '#chapter-kit-77', '#kitblk-77 >>> .kit-fit-body']);
    assert.equal(calls.length, 1); assert.ok(calls[0].top > 1000); assert.equal(calls[0].animated, false);
    calls.length = 0; page._storyTouchAt = Date.now() + 5;
    A.liftAction(page, 'chapter-kit-77', Date.now());
    assert.equal(calls.length, 0);
  } finally { global.wx = realWx; }
  // 两种内嵌块(玩法 / D20 检定)都带 kitblk-<nodeId>
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<view id="kitblk-\{\{item\.nodeId\}\}" wx:elif="\{\{item\.kind === 'kit'\}\}" class="chfull__kit /);
  assert.match(wxml, /<view id="kitblk-\{\{item\.nodeId\}\}" wx:elif="\{\{item\.kind === 'journeyCheck'\}\}" class="chfull__kit /);
  assert.match(read('pages/play/utils/kit-aim.js'), /setTimeout\(\(\) => liftAction\(page, anchor, t0\), LIFT_AFTER_MS\)/);
});

test('就地开的内嵌玩法(块早在流里、不对准)也抬主按钮:每站一次,700 / 1600ms 各量一次(lead 12-10 纸本 听歌识曲「确认」)', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  const js = read('pages/play/index.js');
  assert.match(js, /\} else if \(inline && this\.data\.chapterFull && this\._kitLiftedFor !== String\(this\._playKitNodeId\)\) \{/);
  assert.match(js, /kitAim\.liftSoon\(this, 'chapter-kit-' \+ this\._playKitNodeId\);/);
  assert.match(js, /this\._kitLiftedFor = String\(this\._playKitNodeId\);   \/\/ reaim 之后自己会抬一次主按钮/);
  assert.deepEqual(A.LIFT_SOON_MS, [700, 1600]);
  const real = global.setTimeout, realC = global.clearTimeout; const q = [];
  global.setTimeout = (fn, ms) => { q.push([fn, ms]); return q.length; }; global.clearTimeout = () => {};
  const scrolled = [];
  const realWx = global.wx; global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) };
  try {
    const page = { data: { chapterFull: true, reducedMotion: false }, createSelectorQuery: () => ({ select() { return this; }, fields() { return this; }, boundingClientRect() { return this; },
      exec(cb) { cb([{ node: { scrollTo: (o) => scrolled.push(o.top) }, height: 676, top: 0, scrollTop: 0 }, { top: 120, bottom: 760, paddingBottom: '60px' }, { top: 100 }, null]); } }), setData() {} };
    A.liftSoon(page, 'chapter-kit-5');
    assert.deepEqual(q.map((x) => x[1]), [700, 1600]);
    q[0][0]();
    assert.equal(scrolled.length, 1); assert.ok(scrolled[0] > 0);
  } finally { global.setTimeout = real; global.clearTimeout = realC; global.wx = realWx; }
});

// 真机 z31(爷爷的画 ch2 罗盘):章首入场(chEnter)途中量的位置不准、卡一半在屏外 —— liftSoon 等入场走完才排那两次
test('liftSoon 等章首入场走完再量:chEnter 期间每 200ms 看一眼,落定后才排 700 / 1600', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  const real = global.setTimeout, realC = global.clearTimeout; const q = [];
  global.setTimeout = (fn, ms) => { q.push([fn, ms]); return q.length; }; global.clearTimeout = () => {};
  try {
    const page = { data: { chapterFull: true, chEnter: 'on' } };
    A.liftSoon(page, 'chapter-kit-5');
    assert.deepEqual(q.map((x) => x[1]), [200]);
    q[0][0](); assert.deepEqual(q.map((x) => x[1]), [200, 200]);
    page.data.chEnter = ''; q[1][0]();
    assert.deepEqual(q.map((x) => x[1]).slice(2), [700, 1600]);
    assert.ok(page._kitLiftSoon.length === 2);
  } finally { global.setTimeout = real; global.clearTimeout = realC; }
});

test('眉题空串也不只剩城市那颗方点:治愈音乐角 / 沉默点单 / 跨日慢任务 / 盲品 空了就用原型 KIT_LABEL(lead 12-10 cyber-empty-kicker-dot)', () => {
  const K = 'pages/playkit/components/playkit-';
  for (const [f, label] of [['musiccorner/body.wxml', '治愈音乐角'], ['silentorder/body.wxml', '沉默点单'], ['slowtask/body.wxml', '跨日慢任务'], ['blindtaste/index.wxml', '盲品']]) {
    assert.ok(read(K + f).includes("{{eyebrow || '" + label + "'}}"), f);
  }
  // 再没有别的眉题直接渲染一个可能为空的变量
  const dir = path.join(ROOT, 'pages/playkit/components');
  const bare = [];
  for (const k of fs.readdirSync(dir)) for (const f of ['index.wxml', 'body.wxml']) {
    const p = path.join(dir, k, f); if (!fs.existsSync(p)) continue;
    for (const m of fs.readFileSync(p, 'utf8').matchAll(/<view class="[^"]*\bgk__k\b[^"]*"[^>]*>\{\{\s*[\w.]+\s*\}\}<\/view>/g)) if (!/wx:if/.test(m[0])) bare.push(k + '/' + f);
  }
  assert.deepEqual(bare, []);
});


test('lead 12-10 回归:卡顶 ≥ 顶栏下沿 —— 抬按钮最多把块内锚点(让出顶栏那条线)滚到故事流顶;还压着就压矮卡中段、在里面滚', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  A.liftBy = (block, viewH, f) => A.liftPlan(block, block && block.top, viewH, f).by;   // liftBy(兼容壳)生产无人调用,review-1221 删掉;这里照原口径走 liftPlan
  const fade = A.FADE_RPX * 390 / 750;
  // 截图那张:锚点已对准在顶(0),按钮底压进渐隐 —— 一点都不许往上滚,剩下的全交给中段
  let p = A.liftPlan({ bottom: 700, padBottom: 60 }, 0, 676, fade);
  assert.equal(p.by, 0, '锚点在顶:卡顶已贴顶栏下沿,不能再往上');
  assert.ok(p.rest > 0);
  // 锚点在顶下 30:最多滚 30
  p = A.liftPlan({ bottom: 700, padBottom: 60 }, 30, 676, fade);
  assert.equal(p.by, 30);
  // 任意组合:滚完锚点仍 ≥ 0(卡顶 ≥ 顶栏下沿)
  for (const anchor of [0, 5, 40, 200]) for (const bottom of [500, 700, 1400]) {
    const q = A.liftPlan({ bottom, padBottom: 60 }, anchor, 676, fade);
    assert.ok(anchor - q.by >= 0, 'anchor ' + anchor + ' bottom ' + bottom);
    assert.ok(q.by >= 0 && q.rest >= 0);
  }
  // 中段压矮这一截,不低于 FIT_MIN_PX
  assert.equal(A.fitHeight(400, 90), 310);
  assert.equal(A.fitHeight(150, 90), A.FIT_MIN_PX);
  assert.equal(A.fitHeight(400, 0), 0);
});

test('卡中段压矮的接线:量到中段 → 页面 kitFitId / kitFitPx → 宿主 style 给 --kit-fit-max + --kit-fit-ov:auto;检定 .jc__fit / 问答 .qa__opts 读它', () => {
  const A = require('../../pages/play/utils/kit-aim.js');
  const realWx = global.wx; global.wx = { getWindowInfo: () => ({ windowWidth: 390 }) };
  const sets = [];
  try {
    const page = { data: { chapterFull: true, reducedMotion: true, kitFitId: '', kitFitPx: 0 }, setData(p) { sets.push(p); Object.assign(this.data, p); },
      createSelectorQuery: () => ({ select() { return this; }, fields() { return this; }, boundingClientRect() { return this; },
        exec(cb) { cb([{ node: { scrollTo() {} }, height: 676, top: 0, scrollTop: 0 }, { top: 120, bottom: 760, paddingBottom: '60px' }, { top: 0 }, { height: 420 }]); } }) };
    A.liftAction(page, 'chapter-kit-9', Date.now());
    assert.equal(sets.length, 1);
    assert.equal(sets[0].kitFitId, '9');
    assert.ok(sets[0].kitFitPx >= A.FIT_MIN_PX && sets[0].kitFitPx < 420);
  } finally { global.wx = realWx; }
  const wxml = read('pages/play/index.wxml');
  assert.equal((wxml.match(/style="\{\{kitFitId == item\.nodeId \? '--kit-fit-max:' \+ kitFitPx \+ 'px;--kit-fit-ov:auto' : ''\}\}"/g) || []).length, 2, 'cy-playkit 与检定两处宿主');
  assert.match(read('pages/play/index.js'), /kitFitId: '', kitFitPx: 0,/);
  assert.match(read('pages/playkit/components/playkit-journey-check/index.wxml'), /<view class="jc__fit kit-fit-body">\n    <block wx:if="\{\{!\(inline && won\)\}\}">/);
  assert.match(read('pages/playkit/components/playkit-journey-check/index.wxss'), /\.jc__fit\.kit-fit-body \{ max-height: var\(--kit-fit-max, none\); overflow-y: var\(--kit-fit-ov, visible\); \}/);
  // 真机 1219 R6:问答选项不压(压了第三个选项藏在「确认」下面)
  assert.doesNotMatch(read('pages/playkit/components/playkit-qa/index.wxss'), /--kit-fit-max/);
});
