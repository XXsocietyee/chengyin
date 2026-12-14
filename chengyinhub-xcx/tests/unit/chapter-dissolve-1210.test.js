'use strict';
/* MOTION-DISSOLVE 1210:章末溶解(原型 mp.html「Chapter end: the words dissolve into the theme's particles」dissolveText + .chveil)。
 * 逐值对原型:每行晚 45ms、淡出 .55s / 上提 18px .7s / 失焦 5px,幕 .35s 后 .6s 升起,整段 650 + min(行数,10)×45 + 250ms 后换章。
 * 四种外观各自的粒子;减弱动态只平淡出;时长全部经 utils/motion-scale.js;只用 transition,不新增 keyframes。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const MOD = path.join(ROOT, 'pages/play/utils/chapter-dissolve.js');

function load(scale) {
  global.getApp = () => ({ globalData: { motionScale: scale } });
  delete require.cache[MOD];
  delete require.cache[path.join(ROOT, 'utils/motion-scale.js')];
  return require(MOD);
}
test.after(() => { delete global.getApp; delete require.cache[MOD]; });

const LOOK = (style, extra) => Object.assign({ style, palette: '', params: {} }, extra);

test('每种外观散成自己的粒子:星尘星点 / 纸本墨点 / 末世本章天气 / 城市霓虹;老主题只落幕', () => {
  const cd = load(1);
  assert.equal(cd.kindFor(LOOK('STARDUST')), 'star');
  assert.equal(cd.kindFor(LOOK('PAPER')), 'ink');
  assert.equal(cd.kindFor(LOOK('CYBER')), 'neon');
  assert.equal(cd.kindFor(LOOK('SURVIVAL'), 'rain'), 'rain');
  assert.equal(cd.kindFor(LOOK('SURVIVAL'), 'pour'), 'pour');
  assert.equal(cd.kindFor(LOOK('SURVIVAL'), 'snow'), 'snow');
  assert.equal(cd.kindFor(LOOK('SURVIVAL'), ''), 'sand');
  assert.equal(cd.kindFor(LOOK('STARDUST', { legacy: true })), '');
  assert.equal(cd.kindFor(null), '');
  for (const k of ['star', 'ink', 'rain', 'pour', 'snow', 'sand', 'neon']) {
    const a = cd.dotsFor(k, 6), b = cd.dotsFor(k, 6);
    assert.ok(a.length >= 18, k + ' 有粒子');
    assert.deepEqual(a, b, k + ' 固定伪随机');
    for (const d of a) assert.match(d.st, /--dx:-?[\d.]+px;--dy:-?[\d.]+px;.*--o:[\d.]+;--d:\d+ms;--t:\d+ms$/);
  }
});

test('时刻逐值对原型:45ms 错开、.55s / .7s、幕 .35s + .6s、650 + min(n,10)×45 + 250', () => {
  const cd = load(1);
  const p = cd.plan({ look: LOOK('STARDUST'), lines: 4 });
  assert.equal(p.lineStep, 45); assert.equal(p.lineOpacity, 550); assert.equal(p.lineMove, 700);
  assert.equal(p.veilDelay, 350); assert.equal(p.veilMs, 600);
  assert.equal(p.total, 650 + 4 * 45 + 250);
  assert.equal(cd.plan({ look: LOOK('PAPER'), lines: 40 }).total, 650 + 10 * 45 + 250, '最多算 10 行');
  assert.ok(p.fadeAt > 0 && p.fadeAt < p.total, '粒子在换章前淡尽');
  assert.equal(p.kind, 'star');
});

test('减弱动态:只平淡出 —— 不错开、不上提、没有粒子', () => {
  const cd = load(1);
  const p = cd.plan({ look: LOOK('CYBER'), lines: 8, reduced: true });
  assert.equal(p.reduced, true);
  assert.equal(p.kind, '');
  assert.deepEqual(p.dots, []);
  assert.equal(p.lineStep, 0); assert.equal(p.lineMove, 0); assert.equal(p.veilDelay, 0);
  assert.ok(p.total < 400, '平淡出很短');
});

test('慢放:所有时长都乘 globalData.motionScale', () => {
  const one = load(1).plan({ look: LOOK('SURVIVAL'), wfxKind: 'rain', lines: 5 });
  const ten = load(10).plan({ look: LOOK('SURVIVAL'), wfxKind: 'rain', lines: 5 });
  for (const k of ['pre', 'lineStep', 'lineOpacity', 'lineMove', 'veilMs', 'veilDelay', 'dotIn', 'dotOut', 'total', 'lift']) assert.equal(ten[k], one[k] * 10, k);
  const t1 = +/--t:(\d+)ms/.exec(one.dots[0].st)[1], t10 = +/--t:(\d+)ms/.exec(ten.dots[0].st)[1];
  assert.equal(t10, t1 * 10, '粒子飞行时长也慢放');
  const rm1 = load(1).plan({ reduced: true }), rm4 = load(4).plan({ reduced: true });
  assert.equal(rm4.total, rm1.total * 4);
});

function fakePage(opts) {
  const o = opts || {};
  const calls = [], timers = [];
  const layer = { plays: [], lifts: 0, play(p) { this.plays.push(p); }, lift() { this.lifts++; } };
  const page = {
    data: { chapterFull: o.chapterFull !== false, reducedMotion: !!o.reduced, wfxKind: '' }, _look: LOOK('PAPER'),
    selectComponent: (id) => (id === '#chDissolve' && !o.noLayer ? layer : null),
    createSelectorQuery: () => {
      const q = { select: () => q, selectAll: () => q, boundingClientRect: () => q,
        exec: (cb) => cb([{ top: 0, bottom: 800 }, [{ top: 100, bottom: 140, height: 40 }, { top: 200, bottom: 240, height: 40 }, { top: 900, bottom: 940, height: 40 }]]) };
      return q;
    },
    setData(d, cb) { calls.push(d); Object.assign(this.data, d); if (cb) cb(); },
  };
  return { page, layer, calls, timers };
}

test('run:溶解 → 换章 → 还原行样式并揭幕;溶解中再点不换第二次', () => {
  const cd = load(1);
  const realSet = global.setTimeout, queued = [];
  global.setTimeout = (fn, ms) => { queued.push({ fn, ms }); return queued.length; };
  try {
    const { page, layer, calls } = fakePage();
    let swaps = 0;
    assert.equal(cd.run(page, () => { swaps++; }), true);
    assert.equal(cd.busy(page), true);
    assert.equal(cd.run(page, () => { swaps++; }), false, '连点被挡');
    assert.equal(layer.plays.length, 1);
    assert.equal(layer.plays[0].kind, 'ink');
    assert.deepEqual(calls[0].chDissolve, { on: 1, rm: 0, step: 45, op: 550, tr: 700 });
    assert.equal(queued.length, 1); assert.equal(queued[0].ms, 650 + 2 * 45 + 250, '屏外那行不算');
    assert.equal(swaps, 0, '溶解完之前不换章');
    queued[0].fn();
    assert.equal(swaps, 1);
    assert.equal(page.data.chDissolve, null, '行样式还原');
    assert.equal(layer.lifts, 1, '揭幕');
    assert.equal(cd.busy(page), false);
  } finally { global.setTimeout = realSet; }
});

test('run:不在故事流 / 没有溶解层时直接换章;溶解中途关了故事流就只收幕不换章', () => {
  const cd = load(1);
  let n = 0;
  cd.run(fakePage({ chapterFull: false }).page, () => n++);
  cd.run(fakePage({ noLayer: true }).page, () => n++);
  assert.equal(n, 2);
  const realSet = global.setTimeout, queued = [];
  global.setTimeout = (fn) => { queued.push(fn); return 1; };
  try {
    const { page, layer } = fakePage({ reduced: true });
    cd.run(page, () => n++);
    assert.equal(layer.plays[0].reduced, true);
    page.data.chapterFull = false;
    queued[0]();
    assert.equal(n, 2, '没换章');
    assert.equal(layer.lifts, 1);
  } finally { global.setTimeout = realSet; }
});

function loadWxs() {
  const module = { exports: {} };
  new Function('module', read('pages/play/utils/wxs/chapter-dissolve.wxs'))(module);
  return module.exports;
}
function owner(rects) {
  const frames = [];
  const mk = (r) => ({ r, styles: [], getBoundingClientRect() { return r; }, setStyle(s) { this.styles.push(s); } });
  const els = { '.chh': [mk({ top: 120, height: 60 })], '.ch-route': [], '.chfull__para': rects.map(mk) };
  return { frames, els, selectComponent: () => mk({ top: 0, height: 800 }), selectAllComponents: (s) => els[s] || [], requestAnimationFrame: (f) => frames.push(f) };
}

test('wxs:看得见的行从上到下每行晚 step,下一帧上提 18px、失焦 5px、淡出;屏外的不动;值清空时还原', () => {
  const w = loadWxs();
  const o = owner([{ top: 300, height: 40 }, { top: 200, height: 40 }, { top: 1200, height: 40 }]);
  w.lift({ on: 1, rm: 0, step: 45, op: 550, tr: 700 }, null, o, null);
  o.frames.shift()();
  const [p300, p200, off] = o.els['.chfull__para'];
  assert.match(o.els['.chh'][0].styles[1].transition, /opacity 550ms 0ms var\(--cy-ease-dissolve-fade\), transform 700ms 0ms var\(--cy-ease-dissolve-lift\), filter 550ms 0ms/);
  assert.match(p200.styles[1].transition, /opacity 550ms 45ms/);
  assert.match(p300.styles[1].transition, /transform 700ms 90ms/);
  assert.deepEqual([p300.styles[1].opacity, p300.styles[1].transform, p300.styles[1].filter], [0, 'translateY(-18px)', 'blur(5px)']);
  assert.equal(off.styles.length, 0, '屏外那行不动');
  w.lift(null, { on: 1 }, o, null);
  assert.deepEqual(p300.styles[p300.styles.length - 1], {});
  assert.deepEqual(off.styles[off.styles.length - 1], {});
});

test('wxs 减弱动态:只淡出,不错开、不上提、不失焦', () => {
  const w = loadWxs();
  const o = owner([{ top: 300, height: 40 }, { top: 200, height: 40 }]);
  w.lift({ on: 1, rm: 1, step: 0, op: 240, tr: 0 }, null, o, null);
  o.frames.shift()();
  for (const el of o.els['.chfull__para'].concat(o.els['.chh'])) {
    const last = el.styles[el.styles.length - 1];
    assert.deepEqual(last, { transition: 'opacity 240ms ease', opacity: 0 });
  }
});

test('接线:玩家页挂溶解层与 wxs 钩子,两处进下一章都先溶解;组件只用 transition、取外观变量', () => {
  const json = JSON.parse(read('pages/play/index.json'));
  assert.equal(json.usingComponents['cy-chapter-dissolve'], '/pages/play/components/chapter-dissolve/index');
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<include src="theme-player-ops\.wxml" \/><wxs src="\.\/utils\/wxs\/chapter-dissolve\.wxs" module="cdis" \/><cy-chapter-dissolve id="chDissolve" \/><view hidden change:cd="\{\{cdis\.lift\}\}" cd="\{\{chDissolve\}\}">/);
  const js = read('pages/play/index.js');
  const cont = js.slice(js.indexOf('  continueChapterStory() {'), js.indexOf('// 结局章读完'));
  assert.match(cont, /chapterDissolve\.run\(this, \(\) => \{[^\n]*\n\s+const next = this\._chapterTrailNext;\n\s+if \(!next\) return;\n\s+this\._chapterTrailNext = null;/);
  assert.match(cont, /chapterDissolve\.run\(this, \(\) => \{[\s\S]*(this\._withLookTransition\(\(\) => )?this\.setData\(\{ chapter: (?:next|to) \}, \(\) => this\.openChapterFull\(\)\)\)?;/);
  const prev = js.slice(js.indexOf('  advancePreview() {'), js.indexOf('  previewEditNode() {'));
  assert.match(prev, /chapterDissolve\.run\(this, \(\) => \{[\s\S]*this\.openChapterFull\(\);/);
  const wxss = read('pages/play/components/chapter-dissolve/index.wxss');
  assert.doesNotMatch(wxss, /@keyframes|animation\s*:/, 'keyframes 棘轮:只用 transition');
  for (const v of ['--lk-bg', '--lk-a-rgb', '--lk-ink-rgb', '--lk-b-rgb']) assert.ok(wxss.includes(v), v);
  for (const k of ['star', 'ink', 'rain', 'pour', 'snow', 'sand', 'neon']) assert.ok(wxss.includes('.cd--' + k), k);
  assert.match(wxss, /\.cd--rm \.cd__p \{ display: none; \}/);
  assert.match(read('pages/play/utils/chapter-dissolve.js'), /require\('\.\.\/\.\.\/\.\.\/utils\/motion-scale\.js'\)/);
  const tokens = read('style/tokens.wxss');
  assert.match(tokens, /--cy-ease-dissolve-fade: cubic-bezier\(\.4, 0, \.6, 1\);/, '原型字淡出曲线');
  assert.match(tokens, /--cy-ease-dissolve-lift: cubic-bezier\(\.5, 0, \.75, 0\);/, '原型上提曲线');
});

test('截图脚本:chEnd 可点名逐帧;toNextChapter 在溶解开始那一刻返回,awaitLeg 等溶解放完再等骑行', () => {
  const h = require('../../scripts/_shot_states.js');
  assert.deepEqual(h.PROTO_STEPS.chEnd, h.PROTO_STEPS.leaveConfirm.slice(0, 7).concat(['toNextChapter']));
  assert.deepEqual(h.MOTION_STATES, ['chEnd']);
  assert.deepEqual(h.stateList('chEnd'), ['chEnd']);
  assert.deepEqual(h.plan({ MODE: 'frames', STATES: 'chEnd', THEMES: 'yimao', FRAMES: 2 }), ['frames/yimao-chEnd/f000', 'frames/yimao-chEnd/f001']);
  assert.ok(!h.plan({ STATES: 'all' }).some((x) => /chEnd/.test(x)), '不进 STATES=all / proto');
  const src = read('scripts/_shot_states.js');
  assert.match(src, /frameSteps\(STATE_STEPS\[state\] \|\| PROTO_STEPS\[state\]\)/);
  const step = src.slice(src.indexOf("case 'toNextChapter':"), src.indexOf("case 'awaitLeg':"));
  assert.match(step, /p\.advancePreview\(\); return !!p\._chDissolve;/);
  assert.match(step, /if \(st\.d \|\| st\.ch !== ch0\) return '';/);
  const leg = src.slice(src.indexOf("case 'awaitLeg':"), src.indexOf("case 'scrollGame':"));
  assert.match(leg, /getCurrentPages\(\)\.slice\(-1\)\[0\]\._chDissolve\); i\+\+\) await sleep\(100\);/);
});

test('真实游玩走完本章最后一站(rebuild 换章):先溶解,data.chapter 留在本章,溶解完才换章 → openChapterFull(骑行 / 章节门)', () => {
  const js = read('pages/play/index.js');
  const rb = js.slice(js.indexOf('  rebuild() {'), js.indexOf('  _chapterFromCard(card) {'));
  assert.match(rb, /const dissolveTo = chapterChanged && !this\._chapterReadCursor && String\(activeChapter\.id\) !== String\(this\.data\.chapter\.id\) \? activeChapter : null;/);
  assert.match(rb, /chapter: dissolveTo \? this\.data\.chapter : activeChapter,/);
  assert.match(rb, /if \(dissolveTo\) chapterDissolve\.run\(this, \(\) => (this\._withLookTransition\(\(\) => )?this\.setData\(\{ chapter: dissolveTo \}, \(\) => this\.openChapterFull\(\)\)\)?\); else if \(chapterChanged\) this\.openChapterFull\(\);/);
  assert.equal((rb.match(/this\.openChapterFull\(\)/g) || []).length, 2, 'rebuild 里没有别的地方绕过溶解直接开下一章');
});

test('换章后章节门 / 骑行盖上来时,幕等它完全盖住(慢放后的 400ms)才揭;没有下一层就立刻揭', () => {
  const cd = load(2);
  const realSet = global.setTimeout, queued = [];
  global.setTimeout = (fn, ms) => { queued.push({ fn, ms }); return queued.length; };
  try {
    for (const [patch, covered] of [[{ chapterGate: { show: true } }, true], [{ routeFly: { show: true } }, true], [{ chRide: true }, true], [{}, false]]) {
      queued.length = 0;
      const { page, layer } = fakePage();
      cd.run(page, () => Object.assign(page.data, patch));
      queued.shift().fn();
      assert.equal(cd.busy(page), false);
      if (covered) { assert.equal(layer.lifts, 0, '门还在淡入,幕不揭'); assert.equal(queued[0].ms, 800); queued[0].fn(); }
      assert.equal(layer.lifts, 1);
    }
  } finally { global.setTimeout = realSet; }
});

test('溶解接外观转场:转场换章之前不揭幕(旧正文不在幕与转场之间露出)', () => {
  const CD = require('../../pages/play/utils/chapter-dissolve.js')
  let lifted = 0
  const tx = { _pending: () => {} }
  const page = { data: { chapterFull: true }, selectComponent: (id) => (id === '#lookTx' ? tx : null), setData: (d, cb) => { if (cb) cb() } }
  const layer = { lift() { lifted++ } }
  const timers = []
  const realSet = global.setTimeout
  global.setTimeout = (fn) => { timers.push(fn); return timers.length }
  try {
    CD.finish(page, layer, () => {})
    assert.equal(lifted, 0, '转场还在盖、没换章:幕不能揭')
    tx._pending = null
    while (timers.length) timers.shift()()
    assert.equal(lifted, 1, '转场换完章:幕揭开一次')
  } finally { global.setTimeout = realSet }
})
