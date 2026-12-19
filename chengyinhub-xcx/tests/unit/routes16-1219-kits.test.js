'use strict';
/* 真机 1219(红米 Note 13 Pro+,16 条路线批修 · kits 车道):站内玩法组件的回归钉子。
 * 每条对应 artifacts/routes16-1219/findings/code-kits.md 的编号或 DEVICE 项。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function inst(def, data) {
  const writes = [];
  return Object.assign({
    writes,
    data: Object.assign({}, def.data, data),
    setData(p, cb) { writes.push(Object.keys(p)); Object.assign(this.data, p); if (cb) cb(); },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
}

test('DEVICE P0:文字题每敲一个字不再回写 value / 不再绑 focus —— 键盘不被收掉;答错后不自动弹键盘', () => {
  const wxml = read(KIT + 'playkit-qa/index.wxml');
  const input = wxml.match(/<input class="qa__input[\s\S]*?\/>/)[0];
  assert.doesNotMatch(input, /\bfocus=/, '绑了 focus,安卓上每次重渲染都会收键盘 / 答错后自动弹起');
  assert.doesNotMatch(input, /selection-(start|end)=/);
  assert.match(input, /cursor-spacing="140" adjust-position="\{\{true\}\}"/, 'N6:键盘不盖住输入框和提交');
  const def = load(KIT + 'playkit-qa/index.js');
  const c = inst(def, { mode: 'type', typed: '', ctaDisabled: true });
  c.onInput({ detail: { value: '绍' } });
  assert.equal(c.data.typed, '绍');
  assert.deepEqual(c.writes.flat().filter((k) => k === 'typed'), [], '按键不 setData typed');
  const before = c.writes.length;
  c.onInput({ detail: { value: '绍兴' } });
  c.onInput({ detail: { value: '绍兴二' } });
  assert.equal(c.writes.length, before, '按钮已亮、没有描红时,继续打字一次 setData 都不发');
  assert.equal(c.data.typed, '绍兴二');
  // 答错后那句留到下一次输入
  const w = inst(def, { mode: 'type', typed: '绍兴', ctaDisabled: false, typeWrong: true, feedback: '不对', fbGone: false });
  w.onInput({ detail: { value: '绍兴二' } });
  assert.equal(w.data.typeWrong, false); assert.equal(w.data.fbGone, true);
});

test('N3:「要个提示」不只选项题 —— 文字题 / 排序 / 连线 / 分类 / 猜词卡里都有,并由分发器转给页面', () => {
  assert.match(read(KIT + 'playkit-qa/index.wxml'), /class="qa__hint" wx:if="\{\{hintOn && !passed && !finished\}\}"/);
  const disp = read(KIT + 'playkit/index.wxml');
  for (const t of ['sort', 'match', 'classify', 'hangman']) {
    const tag = new RegExp('<cy-playkit-' + t + '[\\s\\S]*?/>').exec(disp)[0];
    assert.match(tag, /hint-on="\{\{hintOn\}\}" bind:hint="onHint"/, t);
  }
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /\.gk-hint \{[^}]*min-height: 88rpx/);
});

test('K5:排序 / 连线 / 分类把服务端的失败回复(lastFeedback)当 kit.feedback 送进卡里;判对时为空', () => {
  const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
  for (const [seg, extra] of [['sort', { items: [] }], ['match', { left: [], right: [] }], ['classify', { bins: [], items: [] }]]) {
    const wrong = pickPlayKit({ sessionId: 's', version: 1, playKit: { [seg]: Object.assign({ attempts: 1, passed: false, lastFeedback: '东门左侧没有 1642 牌' }, extra) } });
    assert.equal(wrong.feedback, '东门左侧没有 1642 牌', seg);
    const ok = pickPlayKit({ sessionId: 's', version: 1, playKit: { [seg]: Object.assign({ attempts: 1, passed: true, lastFeedback: 'x' }, extra) } });
    assert.equal(ok.feedback, '', seg);
  }
  const disp = read(KIT + 'playkit/index.wxml');
  for (const t of ['sort', 'match', 'classify']) assert.match(new RegExp('<cy-playkit-' + t + '[\\s\\S]*?/>').exec(disp)[0], /feedback="\{\{kit\.feedback\}\}"/, t);
});

test('N2:分类提交确定失败时页面 failureSeq 加一,分类放开防重提交锁', () => {
  assert.match(read('pages/play/index.js'), /\(action === 'SUBMIT_CLASSIFY' && kit\.type === 'classify' && !kit\.passed\)/);
  assert.match(new RegExp('<cy-playkit-classify[\\s\\S]*?/>').exec(read(KIT + 'playkit/index.wxml'))[0], /failure-seq="\{\{kit\.failureSeq\}\}"/);
  const def = load(KIT + 'playkit-classify/index.js');
  const c = inst(def, {});
  c._sending = true;
  def.observers.failureSeq.call(c, 1);
  assert.equal(c._sending, false);
});

test('K1 / N8:拍照站作者开了 allowSkip → 「不拍照，继续」;拍物成卡抛 skip,分发器换成既有的 textconfirm', () => {
  const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
  assert.equal(pickPlayKit({ sessionId: 's', version: 1, playKit: { photoCheck: { title: 't', allowSkip: true } } }).allowSkip, true);
  assert.equal(pickPlayKit({ sessionId: 's', version: 1, playKit: { photoCheck: { title: 't' } } }).allowSkip, false);
  const disp = load(KIT + 'playkit/index.js');
  const events = [];
  const d = Object.assign({ data: { kit: { type: 'photocheck', mode: 'CARD' } }, triggerEvent: (n, e) => events.push(e) }, disp.methods);
  d.onSkip();
  assert.equal(events[0].action, 'textconfirm');
  d.data.kit = { type: 'compass' }; d.onSkip();
  assert.equal(events[1].action, 'skip', '其余 kit 的 skip 照旧');
  const oc = read(KIT + 'playkit-objectcard/index.wxml');
  assert.match(oc, /class="oc__skip" wx:if="\{\{\(allowSkip \|\| skipOffer\) && !passed/);
  assert.match(oc, /<cy-option-sheet style="position:relative;z-index:var\(--cy-z-modal\)"/, '「⋯」菜单不再压在取景层底下');
});

test('K1:全黑 / 一片纯色的照片本机拦下(32×32 平均亮度 + 起伏)', () => {
  const def = load(KIT + 'playkit-objectcard/index.js');
  const px = (n, f) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = f(i); a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } return a; };
  assert.equal(def.methods._isDarkFrame(def.methods._frameStats(px(1024, () => 3))), true, '全黑');
  assert.equal(def.methods._isDarkFrame(def.methods._frameStats(px(1024, () => 200))), true, '一片纯色(镜头被捂 / 对着白墙)');
  assert.equal(def.methods._isDarkFrame(def.methods._frameStats(px(1024, (i) => (i % 7) * 30 + 20))), false, '正常画面');
});

test('K2:罗盘卡一出来就读方向;「读不到方向」只在真读不到(noData)时说', () => {
  const js = read(KIT + 'playkit-compass/index.js');
  assert.match(js, /!this\._sent && !this\.data\.noData\) this\.onStart\(\{ auto: true \}\)/);
  assert.match(js, /const FIRST_FRAME_MS = 5000;\nconst FRAME_GAP_MS = 1500;/);
  assert.match(read(KIT + 'playkit-compass/index.wxml'), /wx:elif="\{\{noData && !done\}\}" class="cp__s">这台手机读不到方向/);
});

test('K6:免费提示一点就开;只有作者配了充能挑战才充能,并显示点了几下', () => {
  const wxml = read('pages/play/play-help.wxml');
  assert.doesNotMatch(wxml, /data-charge="\{\{item\.state === 'free'/);
  assert.match(wxml, /\{\{helpPanel\.charge\.taps\}\} \/ \{\{helpPanel\.charge\.target\}\}/);
  assert.match(read('pages/play/utils/play-help-panel.js'), /if \(row\.hintChallenge\) \{/);
});

test('K7 / K4 / N7 / K12:便签按百分比不出板;连线条目可断行;证据表「选」列贴右;拿回小标签 ≥44px;判对记号跟外观', () => {
  assert.match(read(KIT + 'playkit-accusation/index.wxml'), /style="left:\{\{item\.x\}\}%;/);
  assert.match(read(KIT + 'playkit-accusation/index.wxss'), /\.ac__pin \{ max-width: 34%;/);
  assert.match(read(KIT + 'playkit-match/index.wxss'), /word-break: break-all;/);
  assert.match(read(KIT + 'playkit-qa/index.wxss'), /\.qa__pick-h, \.qa__radio \{ position: sticky; right: 0;/);
  assert.match(read(KIT + 'playkit-classify/index.wxss'), /min-height: 88rpx;/);
  assert.match(read(KIT + 'gk-mark/index.wxss'), /\.gkm--ok \.gkm__g \{ background-image: none; background-color: var\(--lk-a, #34C759\)/);
});

/* ===== 真机 1219 第二轮(device-round2.md · kits 车道) ===== */

function estimate(props) {
  const def = load(KIT + 'playkit-estimate/index.js');
  const events = [];
  const c = inst(def, Object.assign({ show: true, min: 1100, max: 1250, unit: '年', guess: 0, feedback: '', reducedMotion: true }, props));
  c.triggerEvent = (n, d) => events.push({ n, d });
  return { def, c, events, show() { def.observers['show, min, max'].call(c, true, c.data.min, c.data.max); } };
}

test('K-R2-1:猜数字开局停在量程下限,没拖过不让交;页面回写 kit 不再把滑钮拽回去', () => {
  const e = estimate();
  e.show();
  assert.equal(e.c.data.curText, '1100', '不再停在量程正中(答案常在中间,不动就判中)');
  e.c.onSubmit();
  assert.equal(e.events.length, 0, '没拖过不交');
  e.c.onSlide({ detail: { value: 75 } });
  e.show(); e.show();   // 页面每回写一次 kit 观察器都会再跑
  assert.equal(e.c.data.curText, '1175', '滑钮留在玩家拖到的地方');
  e.c.onSubmit();
  assert.deepEqual(e.events[0], { n: 'submit', d: { guess: 1175 } });
  assert.match(read(KIT + 'playkit-estimate/index.wxml'), /data-off="\{\{\(submitting \|\| locked \|\| !moved\) \? 1 : 0\}\}"/);
});

test('K-R2-1:猜错 ⇒ ✗ + 站点失败回复(lastFeedback),不淡;滑条与「就猜这个」照常可用', () => {
  const e = estimate({ feedback: '再往前推几年' });
  e.show();
  e.c.onSlide({ detail: { value: 75 } });
  e.c.onSubmit();
  e.c.data.attempts = 1; e.c.data.tier = 'CLOSE'; e.c.data.guess = 1175;
  e.def.observers['submitted, tier, guess, answer, reveal, unit, attempts'].call(e.c, false, 'CLOSE', 1175, 0, '', '年', 1);
  assert.deepEqual([e.c.data.gres.ok, e.c.data.gres.t], [false, '再往前推几年']);
  assert.equal(e.c._gresFade, undefined, '失败回复不再 2.2 秒淡掉');
  assert.equal(e.c.data.locked, false);
  assert.equal(e.c.data.submitting, false);
  e.c.onSlide({ detail: { value: 50 } });
  e.c.onSubmit();
  assert.deepEqual(e.events[1], { n: 'submit', d: { guess: 1150 } });
  // 服务端没写失败回复时退回档位那句
  const f = estimate();
  f.show(); f.c.onSlide({ detail: { value: 10 } }); f.c.onSubmit();
  f.def.observers['submitted, tier, guess, answer, reveal, unit, attempts'].call(f.c, false, 'MISS', 1110, 0, '', '年', 1);
  assert.equal(f.c.data.gres.t, '差得有点远');
  // 视图把 lastFeedback 交给 kit.feedback,分发器接上
  const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');
  const kit = pickPlayKit({ sessionId: 's', version: 1, playKit: { estimate: { question: 'q', min: 1100, max: 1250, attempts: 1, tier: 'CLOSE', guess: 1175, lastFeedback: '再往前推几年' } } });
  assert.equal(kit.feedback, '再往前推几年');
  assert.match(new RegExp('<cy-playkit-estimate[\\s\\S]*?/>').exec(read(KIT + 'playkit/index.wxml'))[0], /feedback="\{\{kit\.feedback\}\}" hint-on="\{\{hintOn\}\}" bind:hint="onHint"/);
});

test('K-R2-1:交了没回音不再一直锁着;被拒(failureSeq)当场说一句;卡里有「要个提示」', () => {
  const real = global.setTimeout, timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    const e = estimate();
    e.show(); e.c.onSlide({ detail: { value: 3 } }); e.c.onSubmit();
    assert.equal(e.c.data.submitting, true);
    timers.find((t) => t.ms === 10000).fn();
    assert.equal(e.c.data.submitting, false, '10 秒没回执把按钮还给玩家');
    e.c.onSubmit();
    e.def.observers.failureSeq.call(e.c, 1);
    assert.deepEqual([e.c.data.submitting, e.c.data.gres.ok, e.c.data.gres.t], [false, false, '没交上，再点一次']);
  } finally { global.setTimeout = real; }
  assert.match(read(KIT + 'playkit-estimate/index.wxml'), /class="gk-hint" wx:if="\{\{hintOn && !result\}\}" bindtap="onHint"/);
});

test('K-R2-2:罗盘读到过方向以后不再说「读不到方向」—— 静默时停在最后的朝向,提示转一转', () => {
  const js = read(KIT + 'playkit-compass/index.js');
  assert.match(js, /if \(attempt\.lastFrame === null && gap >= FIRST_FRAME_MS\) \{ this\._failed\(attempt\); return; \}/);
  assert.match(js, /this\.setData\(\{ noData: !this\._everHeading \}\);/);
  assert.doesNotMatch(js, /if \(!this\._fresh\(attempt\)\) \{ this\._failed\(attempt\); return; \}/);
  assert.match(read(KIT + 'playkit-compass/index.wxml'), /\{\{stale \? '转一转手机' : \(aligned \?/);
});

test('K-R2-3:判错后把卡底推到渐隐与右下圆钮之上(160rpx + 16px),排完再看一次', () => {
  const def = load(KIT + 'play-stage/index.js');
  assert.equal(def.methods._revealDelta({ bottom: 700 }, { bottom: 667 }, 96), 129);
  assert.equal(def.methods._revealDelta({ bottom: 500 }, { bottom: 667 }, 96), 0);
  assert.match(read(KIT + 'play-stage/index.js'), /this\._revealT2 = setTimeout\(\(\) => \{ this\._revealT2 = null; this\._reveal\(\); \}, 450\);/);
});

test('K-R2-4 / K-R2-5:整屏玩法底边让出右下圆钮;罗盘站「边走边听」收成右下角圆钮,不压罗盘盘面', () => {
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /42rpx calc\(168rpx \+ env\(safe-area-inset-bottom\)\)\)/);
  assert.match(read('pages/play/index.wxml'), /<cy-walk-player [^>]*min="\{\{walkPill\.min \|\| playKit\.kit\.type === 'compass' && !playKit\.kit\.done\}\}"/);
});
