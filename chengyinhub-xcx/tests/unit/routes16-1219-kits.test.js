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
  assert.equal(c._typed, '绍', '按键只记在实例上');
  assert.equal(c.data.typed, '', 'cloud-3 P2:不直接改 this.data');
  assert.deepEqual(c.writes.flat().filter((k) => k === 'typed'), [], '按键不 setData typed');
  const before = c.writes.length;
  c.onInput({ detail: { value: '绍兴' } });
  c.onInput({ detail: { value: '绍兴二' } });
  assert.equal(c.writes.length, before, '按钮已亮、没有描红时,继续打字一次 setData 都不发');
  assert.equal(c._typed, '绍兴二');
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
  // z49 Q107d:放开表搬到 playkit-view.js retryableKitSubmit(断网门禁共用),页面按表放开
  assert.match(read('pages/play/index.js'), /const retryableSubmit = retryableKitSubmit\(action, kit\);/);
  const { retryableKitSubmit } = require('../../pages/play/utils/playkit-view.js');
  assert.equal(retryableKitSubmit('SUBMIT_CLASSIFY', { type: 'classify' }), true);
  assert.equal(retryableKitSubmit('SUBMIT_CLASSIFY', { type: 'classify', passed: true }), false);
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
  assert.match(oc, /class="oc__skip" wx:if="\{\{!fullPlay && \(allowSkip \|\| skipOffer\) && !passed/);
  assert.match(oc, /<cy-option-sheet style="position:relative;z-index:var\(--cy-z-modal\)"/, '「⋯」菜单不再压在取景层底下');
});

test('K1:全黑 / 一片纯色的照片本机拦下(32×32 平均亮度 + 起伏)', () => {
  const def = load(KIT + 'playkit-objectcard/index.js');
  const DFm = require('../../pages/playkit/utils/dark-frame.js');   // 纯算法在共用的 dark-frame.js(识物卡不再转出测试口)
  const px = (n, f) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = f(i); a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } return a; };
  assert.equal(DFm.isDarkFrame(DFm.frameStats(px(1024, () => 3))), true, '全黑');
  assert.equal(DFm.isDarkFrame(DFm.frameStats(px(1024, () => 200))), true, '一片纯色(镜头被捂 / 对着白墙)');
  assert.equal(DFm.isDarkFrame(DFm.frameStats(px(1024, (i) => (i % 7) * 30 + 20))), false, '正常画面');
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
  // r17 L09 自检:免费 + 作者配了充能才充能,其余免费一点就开(确认后同样走这一支)
  assert.match(read('pages/playkit/utils/play-help-acts.js'), /row\.state === 'free' && row\.hintChallenge \? this\._startHintCharge\(row, c\) : this\._helpUse\(row, false\)/);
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
  assert.doesNotMatch(js, /gap >= FIRST_FRAME_MS\) \{ this\._failed/, 'R3:第一帧来得晚也照常收');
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

/* ===== 真机 1219 第三轮 P0:猜数字滑条红米上拖、点都不动(透明原生 slider 收不到手势 / 热区和画出来的轨对不齐) ===== */

test('R3 P0:手指横坐标 → 最近一格;钮心的行程与 wxml 的 left:calc((100% - 54rpx) * ratio) 同一把尺,轨外夹到两头', () => {
  const { _xToIndex: x2i } = load(KIT + 'playkit-estimate/index.js').methods;
  const rect = { left: 20, width: 327 };   // 375 宽屏,54rpx 钮 ≈ 27px
  const tw = 27, last = 150, travel = 327 - 27;
  assert.equal(x2i(20 + 13.5, rect, last, tw), 0, '按在最左的钮心 = 下限');
  assert.equal(x2i(20 + 13.5 + travel, rect, last, tw), last, '最右的钮心 = 上限');
  assert.equal(x2i(20 + 13.5 + travel / 2, rect, last, tw), 75, '正中 = 中间那格');
  assert.equal(x2i(0, rect, last, tw), 0, '左出轨夹到下限');
  assert.equal(x2i(999, rect, last, tw), last, '右出轨夹到上限');
  assert.equal(x2i(20 + 13.5 + travel * 0.3 + 0.9, rect, last, tw), 45, '取最近一格');
  // 每一格都回得来:钮画在哪,手指按在钮心就是那一格(钮跟手)
  for (let k = 0; k <= last; k++) assert.equal(x2i(20 + 13.5 + travel * (k / last), rect, last, tw), k);
  assert.equal(x2i(100, null, last, tw), 0);
  assert.equal(x2i(100, { left: 0, width: 0 }, last, tw), 0, '没量到轨不乱跳');
  assert.equal(x2i(100, rect, 0, tw), 0);
  assert.equal(x2i(NaN, rect, last, tw), 0);
});

function estimateTouch(props) {
  const e = estimate(props);
  const queries = [];
  e.c.createSelectorQuery = () => {
    const q = { select() { return q; }, boundingClientRect() { return q; }, exec(cb) { queries.push(cb); } };
    return q;
  };
  e.reply = () => queries.shift()([{ left: 20, width: 327 }, { width: 27 }]);
  e.queries = queries;
  return e;
}
const T = (x) => ({ touches: [{ clientX: x }], changedTouches: [{ clientX: x }] });

test('R3 P0:手势在轨上自己接 —— 第一下量一次轨并补上这一下,之后拖动跟手不再量;松手落在最后一格', () => {
  const e = estimateTouch();
  e.show();
  e.c.onTrackStart(T(20 + 13.5 + 150));   // 轨正中
  assert.equal(e.queries.length, 1, '第一下按下才量(开场动画走完)');
  assert.equal(e.c.data.curText, '1100', '量回来之前不乱动');
  e.reply();
  assert.equal(e.c.data.curText, '1175', '量回来把按下那一下补上:点哪跳哪');
  assert.equal(e.c.data.moved, true, '拖过 ⇒「就猜这个」亮');
  e.c.onTrackMove(T(20 + 13.5 + 300));
  assert.equal(e.c.data.curText, '1250');
  e.c.onTrackMove(T(20 + 13.5 + 100));
  e.c.onTrackEnd({ changedTouches: [{ clientX: 20 + 13.5 + 60 }] });
  assert.equal(e.c.data.curText, '1130');
  assert.equal(e.c.data.ratio, 0.2, '画出来的钮停在手指下面');
  assert.equal(e.queries.length, 0, '量过就缓存,拖动不再量');
  e.c.onTrackStart(T(20 + 13.5));
  assert.equal(e.c.data.curText, '1100', '再按直接跳,不等量');
  assert.equal(e.queries.length, 0);
  e.c.onSubmit();
  assert.deepEqual(e.events[0], { n: 'submit', d: { guess: 1100 } });
  // 关了再开:缓存作废,下一次按下重新量
  e.def.observers['show, min, max'].call(e.c, false, 1100, 1250);
  e.show();
  e.c.onTrackStart(T(40));
  assert.equal(e.queries.length, 1, '重新打开重量一次');
});

test('R3 P0:没碰过滑条不让交;交过(locked)以后手势一律不接,滑钮留在交的那一格', () => {
  const e = estimateTouch();
  e.show();
  e.c.onSubmit();
  assert.equal(e.events.length, 0, 'moved=false 不交');
  e.c.onTrackStart(T(20 + 13.5 + 150)); e.reply();
  e.c.onSubmit();
  e.def.observers['submitted, tier, guess, answer, reveal, unit, attempts'].call(e.c, true, 'HIT', 1175, 1170, '', '年', 1);
  assert.equal(e.c.data.locked, true);
  const writes = e.c.writes.length;
  e.c.onTrackStart(T(20 + 13.5)); e.c.onTrackMove(T(20 + 13.5)); e.c.onTrackEnd(T(20 + 13.5));
  assert.equal(e.c.data.curText, '1175');
  assert.equal(e.c.writes.length, writes, 'locked 时手势一次 setData 都不发');
});

test('R3 P0:不再有透明原生 slider;轨上 touchstart / catchtouchmove / touchend,aria slider + valuenow', () => {
  const wxml = read(KIT + 'playkit-estimate/index.wxml');
  assert.doesNotMatch(wxml, /<slider|est__native/);
  const r = /<view class="est__r"[^>]*>/.exec(wxml)[0];
  assert.match(r, /bindtouchstart="onTrackStart" catchtouchmove="onTrackMove" bindtouchend="onTrackEnd" bindtouchcancel="onTrackEnd"/);
  assert.match(r, /aria-role="slider"/);
  assert.match(r, /aria-valuenow="\{\{curText\}\}"/);
  assert.match(r, /aria-valuemin="\{\{min\}\}" aria-valuemax="\{\{max\}\}"/);
  assert.match(r, /aria-disabled="\{\{locked\}\}"/);
  assert.doesNotMatch(read(KIT + 'playkit-estimate/index.wxss'), /est__native/);
});

/* ===== 1219 R5(模拟器跑路线):章节门 TypeError「undefined is not iterable」(drawDust ← _drawVariant ← _paint) ===== */
test('R5:尘场没生成前是 null,drawDust 拿到没有粒子的尘场不抛、返回 false 让调用方收掉', () => {
  const G = require('../../pages/playkit/utils/flip-gates.js');
  const ctx = { beginPath() {}, arc() {}, fill() {} };
  assert.doesNotThrow(() => G.drawDust(ctx, [], 0));
  assert.equal(G.drawDust(ctx, [], 0), false);
  assert.equal(G.drawDust(ctx, null, 0), false);
  assert.equal(G.drawDust(ctx, {}, 0), false);
  const f = G.dustField(390, 844, 1600, 0, 1);
  assert.equal(G.drawDust(ctx, f, 16), true, '生成过的尘场照常画');
  const js = read(KIT + 'chapter-flip/index.js');
  assert.match(js, /this\._dust = null; this\._fine = \[\];/);
  assert.doesNotMatch(js, /this\._dust = \[\]/);
});

/* ===== 真机 1219 R6(z21) ===== */
test('R6a:罗盘读数提醒排在「已经看到它了」下面,20 秒冒出来不再把链接推到手指下面', () => {
  const wxml = read(KIT + 'playkit-compass/index.wxml');
  const skip = wxml.indexOf('class="cp__skip"');
  assert.ok(skip > 0);
  assert.ok(wxml.indexOf('class="cp__drift"') > skip, '磁场不稳定那句在链接下面');
  assert.ok(wxml.indexOf('class="cp__acc"') > skip, '方向有点飘那句在链接下面');
});

test('R6a:另一发动作还在路上时玩家点的「跳过」排队,回来后照发(以前被 game.action 一声不吭丢掉,要点两下)', () => {
  const real = global.setTimeout, realClear = global.clearTimeout, timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  global.clearTimeout = () => {};
  try {
    const src = read('pages/play/index.js');
    const body = /\n  _queueSkip\(kit, detail, n, action\) \{[\s\S]*?\n  \},\n/.exec(src)[0];
    const page = {};
    // eslint-disable-next-line no-new-func
    page._queueSkip = new Function('return ({' + body.trim().replace(/,$/, '') + '})')()._queueSkip;
    const game = { data: { acting: true } };
    const sent = [];
    page._kit = () => ({ type: 'compass', sessionId: 7 });
    page.selectComponent = () => game;
    page._submitPlayKitAction = (a, d) => sent.push([a, d]);
    page._queueSkip({ type: 'compass', sessionId: 7 }, {}, 0);
    timers.shift().fn();
    assert.equal(sent.length, 0, '还在 acting 接着等');
    game.data.acting = false;
    timers.shift().fn();
    assert.deepEqual(sent, [['skip', {}]], '那一发回来就把跳过发出去');
    page._queueSkip({ type: 'compass', sessionId: 7 }, {}, 0);
    page._kit = () => ({ type: 'qa', sessionId: 8 });
    timers.shift().fn();
    assert.equal(sent.length, 1, '换了站不再发');
    page._queueSkip({ type: 'compass', sessionId: 7 }, {}, 20);
    assert.equal(timers.length, 0, '最多等 5 秒');
    // 真机 z37 Q77g:玩家点的「交」同样排队(猜数字「就猜这个」撞上在途的一发不再被静默丢掉)
    const sent2 = []; page._submitPlayKitAction = (a, d) => sent2.push([a, d]); page._kit = () => ({ type: 'estimate', sessionId: 9 });
    game.data.acting = true; timers.length = 0;
    page._queueSkip({ type: 'estimate', sessionId: 9 }, { guess: 4 }, 0, 'submit');
    timers.shift().fn(); assert.equal(sent2.length, 0, '在途时等');
    game.data.acting = false; timers.shift().fn();
    assert.deepEqual(sent2, [['submit', { guess: 4 }]], '回来后照交同一个猜数');
  } finally { global.setTimeout = real; global.clearTimeout = realClear; }
  // z49 Q107d:答案没送到时先交给 game.resendKit(原样重发 / 按原版本发新的),否则照旧 game.action
  assert.match(read('pages/play/index.js'), /if \(\(action === 'skip' \|\| action === 'submit'\) && \(game\.data \|\| \{\}\)\.acting\) \{ this\._queueSkip\(kit, detail, 0, action\); return; \}\n    if \(game\.resendKit && game\.resendKit\(name, payload\)\) return; game\.action\(name, payload\);/);
});

test('R6b:「太暗了，再拍一张」留在卡上直到下一张开拍(不再是一秒就没的 toast)', () => {
  const def = load(KIT + 'playkit-objectcard/index.js');
  const wxml = read(KIT + 'playkit-objectcard/index.wxml');
  assert.match(wxml, /class="oc__dark [^"]*" wx:if="\{\{darkNote && \(phase === 'cam' \|\| phase === 'retry'\)\}\}" aria-role="status">太暗了，再拍一张</);
  assert.doesNotMatch(read(KIT + 'playkit-objectcard/index.js'), /cyToast\('太暗了/);
  assert.equal(def.data.darkNote, false);
  const js = read(KIT + 'playkit-objectcard/index.js');
  assert.match(js, /this\.setData\(\{ busy: true, darkNote: false \}\);/, '下一张开拍才收');
  assert.match(js, /if \(dark && !this\._darkSeen\) \{ this\._darkSeen = true; this\.setData\(\{ busy: false, darkNote: true \}\); return; \}/);
  assert.match(read(KIT + 'playkit-objectcard/index.wxss'), /\.oc__dark--up \{ bottom:/, '有「不拍照，继续」时排在它上面,不盖住');
});

test('R6c:问答判错那句一出现(含重进已判错)就让台面把卡底推进可见范围;同一句只推一回', () => {
  const def = load(KIT + 'playkit-qa/index.js');
  let reveals = 0;
  const c = inst(def, { mode: 'pick', feedback: '对，他是位写出《神曲》的诗人', attempts: 1, passed: false });
  c.selectComponent = () => ({ _revealSoon() { reveals += 1; } });
  const obs = def.observers['feedback, attempts, passed'];
  const real = global.setTimeout; global.setTimeout = () => 0;
  try {
    obs.call(c, c.data.feedback, 1, false);
    assert.equal(reveals, 1);
    obs.call(c, c.data.feedback, 1, false);   // 页面同值回写
    assert.equal(reveals, 1, '同一句不再推');
    obs.call(c, '再想想', 2, false);
    assert.equal(reveals, 2, '新一次判错再推');
    obs.call(c, '再想想', 2, true);
    assert.equal(reveals, 2, '答对不推');
  } finally { global.setTimeout = real; }
});

test('R6 BUG-12(抢稿 st9):三个人物 / 三个选项一个不少 —— 问答选项不再压成两行高的内滚,头像解析不到也不丢人', () => {
  // ① 起因:卡高过一屏时玩家页把问答选项压到 FIT_MIN_PX(120px ≈ 两行 56px 选项)在里面滚,第三个藏在「确认」下面、没有滚动条
  const A = require('../../pages/play/utils/kit-aim.js');
  const realWx = global.wx; global.wx = { getWindowInfo: () => ({ windowWidth: 406 }) };
  const sets = [], sel = [];
  try {
    const page = { data: { chapterFull: true, reducedMotion: true, kitFitId: '', kitFitPx: 0 }, setData(p) { sets.push(p); Object.assign(this.data, p); },
      createSelectorQuery: () => ({ select(s) { sel.push(s); return this; }, fields() { return this; }, boundingClientRect() { return this; },
        // 三选项问答卡:块比可见区高,中段量不到(问答不再参与压矮)
        exec(cb) { cb([{ node: { scrollTo() {} }, height: 700, top: 0, scrollTop: 0 }, { top: 120, bottom: 980, paddingBottom: '60px' }, { top: 0 }, null]); } }) };
    A.liftAction(page, 'chapter-kit-9', Date.now());
    assert.ok(!sel.some((s) => /qa__opts/.test(s)), '问答选项不进压矮名单');
    assert.equal(sets.length, 0, '不给 --kit-fit-max');
  } finally { global.wx = realWx; }
  assert.doesNotMatch(read(KIT + 'playkit-qa/index.wxss'), /--kit-fit-max/);
  // ② 客户端不丢选项:三个选项进 optionList 三行
  const Q = require('../../pages/play/utils/playkit-questo.js');
  const opts = Q.qaOptions([{ id: 'suspect_zhou', label: '周砚（临时抄稿人）' }, { id: 'suspect_lin', label: '林姐（书店东家）' }, { id: 'suspect_amao', label: '阿毛（夜班卖报童）' }], () => '');
  assert.equal(opts.length, 3);
  // ③ 指认页:三个人物,头像(media-asset)解析不到也照样一行
  const kit = Q.accusationKit({ accusation: { enabled: true, earlyAccuse: { allowed: true }, suspects: [
    { id: 'suspect_zhou', avatar: 'media-asset:1748' }, { id: 'suspect_lin', avatar: 'media-asset:1747' }, { id: 'suspect_amao', avatar: 'media-asset:1746' }] } },
  { options: [{ id: 'suspect_zhou', label: '周砚' }, { id: 'suspect_lin', label: '林姐' }, { id: 'suspect_amao', label: '阿毛' }] }, () => '');
  assert.deepEqual(kit.suspects.map((s) => s.name), ['周砚', '林姐', '阿毛']);
  assert.equal(kit.earlyAllowed, true);
});

/* ===== 1219 R6 补(模拟器 9915101) ===== */
test('R6b:时间轴对照判错还没用完次数 —— 卡被重建 / 题面回流后仍是「还没标对，再对照一遍」,不再一句都没有', () => {
  const def = load(KIT + 'playkit-compare/index.js');
  const left = { rows: [{ id: 'a', t: '一' }] }, right = { rows: [{ id: 'b', t: '二' }] };
  const c = inst(def, { show: true, left, right, attempts: 1, passed: false, finished: false, lastMarked: ['a'] });
  def.observers['show, left, right'].call(c, true, left, right);
  assert.equal(c.data.verdict, 'no');
  assert.match(read(KIT + 'playkit-compare/index.wxml'), /'还没标对，再对照一遍'/);
  const ok = inst(def, { show: true, left, right, attempts: 2, passed: true, finished: true, lastMarked: ['a'] });
  def.observers['show, left, right'].call(ok, true, left, right);
  assert.equal(ok.data.verdict, 'ok');
  const fresh = inst(def, { show: true, left, right, attempts: 0 });
  def.observers['show, left, right'].call(fresh, true, left, right);
  assert.equal(fresh.data.verdict, '', '没交过不出');
});

test('R6c:U+2060 只连 2–8 个字的汉字数字串,更长的一串照常能断;规范源与分包副本一致', () => {
  const K = require('../../pages/play/utils/keep-numerals.js');
  const WJ = '⁠';
  assert.equal(K.keepNumerals('一千二百年'), ['一', '千', '二', '百'].join(WJ) + '年');
  const long = '一二三四五六七八九十一二';
  assert.equal(K.keepNumerals(long), long, '超过 8 个字不连');
  assert.equal(K.keepNumerals('第二页').replace(new RegExp(WJ, 'g'), ''), '第二页', '去掉连接符就是原文');
  assert.equal(read('pages/play/utils/keep-numerals.js').includes('MAX_JOIN = 8'), true);
  assert.equal(read('pages/playkit/utils/keep-numerals.js').includes('MAX_JOIN = 8'), true);
});

test('R6 BUG-13:岔路弹窗 / 结局卡底与字在每个外观每个色板上都读得清(对比 ≥ 4.5)', () => {
  const flow = read('pages/play/flow.wxss');
  const stage = read('pages/play/play-stage.wxss');
  const hex = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(h); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  // 纸本 / 末世 / 2077:卡底 = --gk-card
  assert.match(stage, /\.look--paper \.lk-popwrap--branch \.bp__b, \.look--survival \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: var\(--gk-card\); /);
  let n = 0;
  for (const m of flow.matchAll(/\.look--(paper|survival|cyber)(?:\.look-palette--(\w+))?[^{]*\{ --gk-card: (#[0-9A-Fa-f]{6});[^}]*--gk-ink: (#[0-9A-Fa-f]{6});[^}]*--gk-mute: (#[0-9A-Fa-f]{6});/g)) {
    const [, look, pal, card, ink, mute] = m;
    assert.ok(ratio(hex(card), hex(ink)) >= 4.5, look + '·' + (pal || 'default') + ' 题目 / 选项');
    assert.ok(ratio(hex(card), hex(mute)) >= 4.5, look + '·' + (pal || 'default') + ' 分支正文(--gk-mute)');
    n += 1;
  }
  assert.ok(n >= 15, '纸本 / 末世 / 2077 各色板都核过:' + n);
  // 星尘(黑 / 白 / 圣诞):卡底是 play-stage 里给的 --gk-pop-card
  const ink = (pal) => new RegExp('\\.look--stardust' + (pal ? '\\.look-palette--' + pal : '') + '[^{]*\\{ --gk-card:[^}]*--gk-ink: (#[0-9A-Fa-f]{6})').exec(flow)[1];
  const pop = (sel) => new RegExp(sel + ' \\.lk-popwrap--branch, [^{]*\\{ --gk-pop-card: (#[0-9A-Fa-f]{6}); \\}').exec(stage)[1];
  assert.ok(ratio(hex(pop('\\.look--stardust')), hex(ink(''))) >= 4.5, '星尘·黑');
  assert.ok(ratio(hex(pop('\\.look--stardust\\.look-palette--white')), hex(ink('white'))) >= 4.5, '星尘·白');
  assert.ok(ratio(hex(pop('\\.look--stardust\\.look-palette--xmas')), hex(ink('xmas'))) >= 4.5, '星尘·圣诞');
});

test('R6 BUG-8:判错推卡不跟动效走 —— 减弱动态时 nudge 也把卡底推进可见范围;回复晚到再看一次', () => {
  const def = load(KIT + 'play-stage/index.js');
  let reveals = 0;
  const c = inst(def, { show: true, reducedMotion: true, card: true });
  c._revealSoon = () => { reveals += 1; };
  c.nudge();
  assert.equal(reveals, 1, '减弱动态也推');
  const plain = inst(def, { show: true, reducedMotion: true, card: false, cardInline: false });
  plain._revealSoon = () => { reveals += 1; };
  plain.nudge();
  assert.equal(reveals, 1, '不是内嵌卡不推');
  assert.match(read(KIT + 'play-stage/index.js'), /this\._revealT3 = setTimeout\(\(\) => \{ this\._revealT3 = null; this\._reveal\(\); \}, 1100\);/);
  assert.match(read(KIT + 'play-stage/index.js'), /clearTimeout\(this\._revealT3\); this\._clearReceipt\(true\);/);
});

test('R6 BUG-10:分类牌堆按两行字留位,一行 / 两行的卡换着来分类箱不跳', () => {
  const css = read(KIT + 'playkit-classify/index.wxss');
  assert.match(css, /\.cf__stack \{ font-size: var\(--cy-type-section-title\); min-height: calc\(62rpx \+ var\(--cy-type-section-title\) \* 2\.8\); \}/);   // sky-kits:2.8em 换成同值(本规则 font-size × 2.8),Skyline 不认 em
  assert.match(css, /\.cf__card-t \{ line-height: 1\.4; \}/);
  assert.match(css, /\.cf__card \{[^}]*padding: 31rpx 42rpx;/, '留位里的 62rpx 就是卡的上下内距');
});

test('R6 BUG-11:冷却走完、判错句还在时冷却条留空位(看不见),「清空重填」与「要个提示」不往上跳;没配冷却不留', () => {
  assert.match(read('pages/playkit/style/play-surface.wxss'), /\.pk-cd\.is-idle \{ visibility: hidden; \}/);
  assert.match(read(KIT + 'playkit-hangman/index.wxml'), /class="pk-cd \{\{cooldownLeft > 0 \? '' : 'is-idle'\}\}" wx:if="\{\{!solved && \(cooldownLeft > 0 \|\| errOn && mistakeCooldownSec > 0\)\}\}"/);
  for (const k of ['sort', 'match', 'classify']) {
    assert.match(read(KIT + 'playkit-' + k + '/index.wxml'), /class="pk-cd \{\{cooldownLeft > 0 \? '' : 'is-idle'\}\}" wx:if="\{\{cooldownLeft > 0 \|\| verdict === 'no' && mistakeCooldownSec > 0\}\}"/, k);
  }
});

/* ===== 1219 R6 补二(z21) ===== */
test('R6 BUG-18:字符池画过就钉住顺序 —— 洗牌种子(带题目)晚一拍变了,点第 k 个仍是屏上那个字,不重洗', () => {
  const LP = require('../../pages/playkit/utils/letter-pool.js');
  const chars = ['官', '吏', '调', '匠', '提', '甲', '窑', '司'];
  const a = LP.poolChars(chars, { shuffle: true, seed: 's:n:' });
  const b = LP.poolChars(chars, { shuffle: true, seed: 's:n:城砖侧面层层刻着名字' });
  assert.notDeepEqual(a, b, '前提:题目一到种子就换了顺序');
  assert.equal(LP.keepOrder(a, b), a, '同一组字沿用画出来的那版');
  assert.deepEqual(LP.keepOrder(a, chars.slice(0, 7)), chars.slice(0, 7), '字变了(提示去掉干扰字)用新的');
  // 按画出来的顺序填:点第 7 个(屏上的「司」)填进去的就是「司」
  const slots = LP.blankSlots(2);
  const k = a.indexOf('司');
  const res = LP.fill(LP.empty(), slots, a, k, null);
  assert.equal(res.state.picks[0], '司');
  const qa = read(KIT + 'playkit-qa/index.js');
  assert.match(qa, /this\._qaPoolShown = letterPool\.keepOrder\(this\._qaPoolShown, letterPool\.poolChars\(spec\.chars, spec\.opts\)\);\n      const v = letterPool\.view\(state, spec\.slots, this\._qaPoolShown, null\);/);
  assert.match(qa, /letterPool\.fill\(this\._qaPool \|\| letterPool\.empty\(\), spec\.slots, shown \|\| spec\.chars, Number\(e\.currentTarget\.dataset\.k\), shown \? null : spec\.opts\)/);
  const hm = read(KIT + 'playkit-hangman/index.js');
  assert.match(hm, /this\._poolShown = letterPool\.keepOrder\(this\._poolShown,/);
  assert.match(hm, /shown \|\| toList\(this\.data\.pool\), k, shown \? null : this\._poolOpts\(\)\)/);
});

test('R6 BUG-16 / 15:拍照审核「不拍照，继续」不再弹压在相机上的确认框(安卓点不动);整屏取景常驻这条链接;有太暗快检', () => {
  const def = load(KIT + 'playkit-photocheck/index.js');
  const events = [];
  const c = inst(def, { allowSkip: true, busy: false, judging: false, passed: false });
  c.triggerEvent = (n) => events.push(n);
  c.onTextConfirm();
  assert.deepEqual(events, ['textconfirm'], '点了就走,不经确认框');
  const js = read(KIT + 'playkit-photocheck/index.js');
  assert.doesNotMatch(js, /cyModal|再试试拍照/);
  assert.match(js, /require\('\.\.\/\.\.\/utils\/dark-frame\.js'\)/);
  assert.match(js, /if \(dark && !this\._darkSeen\) \{ this\._darkSeen = true; this\.setData\(\{ busy: false, darkNote: true \}\); return; \}/);
  const wxml = read(KIT + 'playkit-photocheck/index.wxml');
  assert.match(wxml, /class="pc__skip" wx:if="\{\{!inline && !fullPlay && \(allowSkip \|\| skipOffer\) && !passed && !judging\}\}" bindtap="onTextConfirm"/);
  assert.match(wxml, />太暗了，再拍一张</);
  // 识物卡与拍照审核同一道快检
  assert.match(read(KIT + 'playkit-objectcard/index.js'), /require\('\.\.\/\.\.\/utils\/dark-frame\.js'\)/);
  const DF = require('../../pages/playkit/utils/dark-frame.js');
  const px = (n, f) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = f(i); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return d; };
  assert.equal(DF.isDarkFrame(DF.frameStats(px(1024, () => 3))), true);
  assert.equal(DF.isDarkFrame(DF.frameStats(px(1024, (i) => (i % 7) * 30 + 20))), false);
});

test('R6 留言:交上去回 400「这一句已经留下了」(重玩 / 第二张票)—— 页面回读,done 到了摆通过,说是上次那句', () => {
  const def = load(KIT + 'playkit-note/index.js');
  const c = inst(def, { show: true, done: false, mine: '', draftKey: '' });
  const obs = def.observers['show, done, mine, maxLength'];
  c.data.text = '我来过'; c.triggerEvent = () => {};
  c.onSubmit();
  def.observers.failureSeq.call(c, 1);
  c.data.done = true; c.data.mine = '上次那句';
  obs.call(c, true, true, '上次那句', 60);
  assert.deepEqual([c.data.gres.ok, c.data.gres.t], [true, '这一句你上次已经留下了']);
  assert.equal(c.data.text, '上次那句');
  // 正常留下:默认那句
  const d = inst(def, { show: true, done: false, mine: '', draftKey: '' });
  d.triggerEvent = () => {}; d.data.text = '一句'; d.onSubmit();
  obs.call(d, true, true, '一句', 60);
  assert.equal(d.data.gres.t, '留在了这里，下一个人会看到');
  const page = read('pages/play/index.js');
  { const { retryableKitSubmit } = require('../../pages/play/utils/playkit-view.js');   // z49:表在 playkit-view.js
    assert.equal(retryableKitSubmit('SUBMIT_NOTE', { type: 'note' }), true); assert.equal(retryableKitSubmit('SUBMIT_NOTE', { type: 'note', done: true }), false); }
  assert.match(page, /if \(action === 'SUBMIT_NOTE' && game && !game\.data\.unknown && typeof game\.refreshState === 'function'\) game\.refreshState\(\);/);
  assert.match(read(KIT + 'playkit/index.wxml'), /draft-key="\{\{kit\.draftKey\}\}" failure-seq="\{\{kit\.failureSeq\}\}"/);
});

/* ===== z22 ===== */
test('BUG-19:纪念卡在星尘每个色板上字都读得清 —— 白色板卡面取外观弹层面 --lk-pop,其余色板定值黑面配浅字', () => {
  const tokens = read('pages/play/look-tokens.wxss');
  const css = read(KIT + 'chapter-flip/index.wxss');
  const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const tok = (pal, k) => new RegExp('\\.look--stardust\\.look-palette--' + pal + '[^{]*\\{[^}]*--' + k + ':(#[0-9A-Fa-f]{6})').exec(tokens)[1];
  assert.match(css, /\.cf--pal-white\.cf--v-pyramid \.cfs__face, \.cf--pal-white\.cf--v-knit \.cfs__face \{ background: var\(--lk-pop, #D5D6D9\); \}/);
  const pop = tok('white', 'lk-pop');
  for (const k of ['lk-ink', 'lk-mute', 'lk-a']) assert.ok(ratio(pop, tok('white', k)) >= 4.5, '星尘·白 ' + k + ' on ' + pop);
  // 其余色板:定值黑面(radial #1D1F26 → #08080A,取较亮的一头)上的浅字
  for (const pal of ['default', 'blue', 'red', 'yellow', 'xmas']) {
    for (const k of ['lk-ink', 'lk-mute', 'lk-a']) assert.ok(ratio('#1D1F26', tok(pal, k)) >= 4.5, '星尘·' + pal + ' ' + k);
  }
  // 色板落到根上
  const def = load(KIT + 'chapter-flip/index.js');
  const c = inst(def, {});
  def.properties.look.observer.call(c, { style: 'STARDUST', palette: 'WHITE' });
  assert.equal(c.data.palCls, 'cf--pal-white');
  assert.match(read(KIT + 'chapter-flip/index.wxml'), /class="cf cf--\{\{mode\}\} cf--v-\{\{variant\}\} \{\{palCls\}\}/);
});

test('BUG-20 z23:推子跟手只改电平(WXS,拖动不 setData、不交);只有点 M 才指认;M 命中区 ≥44px', () => {
  const vm = require('vm');
  const mod = { exports: {} };
  vm.runInNewContext(read(KIT + 'playkit-mixer/fader.wxs'), { module: mod, getDate: () => new Date() });
  const F = mod.exports;
  assert.equal(F.level(30, 300, 254, 92), 80, '往上推 46px(半槽)= +50%');
  assert.equal(F.level(30, 300, 346, 92), 0, '往下拉夹到 0');
  assert.equal(F.level(30, 300, 0, 92), F.MAX, '推到顶夹到 MAX(推钮不出槽)');
  assert.equal(F.level(30, 300, 254, 0), 80, '量不到槽高按设计高度算');
  // 跟手:按下读位置,移动只 setStyle 推钮
  const styles = [];
  const state = {};
  const strip = { getDataset: () => ({ id: 'v', h: 30 }), getState: () => state, getBoundingClientRect: () => ({ height: 92 }) };
  const owner = { selectComponent: (sel) => (sel === '#mxk-v' ? { setStyle: (o) => styles.push(o) } : null) };
  F.start({ instance: strip, touches: [{ clientY: 300 }] }, owner);
  F.move({ instance: strip, touches: [{ clientY: 254 }] }, owner);
  assert.equal(JSON.stringify(styles), JSON.stringify([{ bottom: '80.0%' }]));   // vm 里建的对象跨 realm,按值比
  const wxml = read(KIT + 'playkit-mixer/index.wxml');
  assert.match(wxml, /<wxs module="fader" src="\.\/fader\.wxs" \/>/);
  assert.match(wxml, /class="mx__fz" data-id="\{\{item\.id\}\}" data-h="\{\{item\.h\}\}" bindtouchstart="\{\{fader\.start\}\}" catchtouchmove="\{\{fader\.move\}\}"/);
  assert.match(wxml, /class="mx__k" id="mxk-\{\{item\.id\}\}"/);
  assert.match(wxml, /class="mx__m [^"]*" data-id="\{\{item\.id\}\}" bindtap="onPick"/, '只有 M 绑着指认');
  assert.equal((wxml.match(/bindtap="onPick"/g) || []).length, 1, '整列 / 推子 / 轨名都不再指认');
  assert.doesNotMatch(wxml, /movable-view|onFader/);
  const js = read(KIT + 'playkit-mixer/index.js');
  assert.doesNotMatch(js, /onFaderStart|onFaderEnd|FADER_PUSH_PX/, '推子不再交');
  assert.match(read(KIT + 'playkit-mixer/index.wxss'), /\.mx__m \{ width: 88rpx; height: 64rpx;/);
  // 点 M 照旧交,形状不变
  const def = load(KIT + 'playkit-mixer/index.js');
  const events = [];
  const c = inst(def, { rows: [{ id: 'v', label: 'V 人声', state: '' }], locked: false, submitting: false, cooldownLeft: 0 });
  c.triggerEvent = (n, d) => events.push([n, d]); c._stopAudio = () => {};
  c.onPick({ currentTarget: { dataset: { id: 'v' } } });
  assert.deepEqual(events, [['submit', { trackId: 'v', unmuted: ['v'] }]]);
});

test('BUG-8 第二轮(z22 抢稿 st2 排序):判错那一块一出现 / 换了一句就推卡底进可见范围 —— 排序 / 连线 / 分类 / 逐字猜词 / 猜数字;同一句只推一回', () => {
  const G = require('../../pages/playkit/utils/gk-result.js');
  const mk = (def, data) => { let n = 0; const c = inst(def, data); c.selectComponent = () => ({ _revealSoon() { n += 1; }, nudge() {}, ring() {} }); return { c, count: () => n }; };
  for (const k of ['sort', 'match', 'classify']) {
    const def = load(KIT + 'playkit-' + k + '/index.js');
    const { c, count } = mk(def, {});
    const obs = def.observers['verdict, fbSeq, feedback'];
    obs.call(c, 'no', 1, '');
    assert.equal(count(), 1, k + ' 判错就推');
    obs.call(c, 'no', 1, '');
    assert.equal(count(), 1, k + ' 同值回写不再推');
    obs.call(c, 'no', 1, '时序乱了一格');
    assert.equal(count(), 2, k + ' 作者回复晚一拍到再推');
    obs.call(c, 'no', 2, '时序乱了一格');
    assert.equal(count(), 3, k + ' 又错一次再推');
    obs.call(c, 'ok', 3, '');
    assert.equal(count(), 3, k + ' 判对不推');
  }
  const hm = load(KIT + 'playkit-hangman/index.js');
  const h = mk(hm, { errOn: false, errSeq: 0, wrongShown: '', reducedMotion: true });
  hm.observers.verdict.call(h.c, 'no');
  assert.equal(h.count(), 1, '判错就推');
  hm.observers.wrongFeedback.call(h.c, '还差一个字');
  assert.equal(h.count(), 2, '回复晚到再推');
  hm.observers.wrongFeedback.call(h.c, '还差一个字');
  assert.equal(h.count(), 2, '同一句不再推');
  // 走 gkResult.bad 的(猜数字等):每一次判错句都推
  const e = mk({ methods: {}, data: {} }, {});
  G.bad(e.c, '差一点', { stay: true, silent: true }); G.bad(e.c, '差一点', { stay: true, silent: true });
  assert.equal(e.count(), 2);
});

test('z23 排序判错(抢稿 st2):失败回复排在按钮上面、留到下一次作答;题面回流不吞判错、不打乱玩家的顺序;冷却条字读外观墨色', () => {
  const wxml = read(KIT + 'playkit-sort/index.wxml');
  const res = wxml.indexOf("wx:if=\"{{verdict && (!inline || verdict !== 'ok')}}\"");
  assert.ok(res > 0 && res < wxml.indexOf('class="g-btn gk-btn'), '判错那一块在按钮前(内嵌也是)');
  assert.match(wxml, /wx:if="\{\{verdict === 'ok' && inline\}\}"/, '按钮后只剩判对');
  const def = load(KIT + 'playkit-sort/index.js');
  const items = [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }, { id: 'c', label: '丙' }];
  const c = inst(def, { show: true, items, attempts: 1, passed: false, finished: false, lastOrder: [] });
  const obs = def.observers['show, items'];
  obs.call(c, true, items);
  c.data.rows = [c.data.rows[2], c.data.rows[0], c.data.rows[1]];   // 玩家挪过
  const again = items.map((x) => Object.assign({}, x, { label: x.label + ' ' }));   // 同一组条目换了写法
  obs.call(c, true, again);
  assert.deepEqual(c.data.rows.map((r) => r.id), ['c', 'a', 'b'], '顺序留着');
  assert.equal(c.data.verdict, 'no', '判错那一块留着');
  const css = read('pages/playkit/style/play-surface.wxss');
  assert.match(css, /\.pk-cd__t \{[^}]*color: var\(--pk-cd-fg, var\(--gk-ink, #FFD2D2\)\);/);
  assert.match(css, /\.pk-cd__bar \{[^}]*rgba\(var\(--gk-ink-rgb, 255, 255, 255\), \.14\)/);
});


// 真机 z37 Q77d(乐队重聚 st4,暗场,作者 maxTries 2 + fallback pass、没开「不拍照」):本机快检把每张黑照都拦下,
// 一张都到不了服务端 —— 次数不涨、fallback 永不生效,路线卡在 3/8。现在本机只拦第一张,之后的黑照照常交给服务端判、记次数。
function blackCanvasWx(extra) {
  return Object.assign({
    createOffscreenCanvas: () => ({
      width: 32, height: 32,
      getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(32 * 32 * 4).map((_, i) => (i % 4 === 3 ? 255 : 2)) }) }),
      createImage() { const img = {}; Object.defineProperty(img, 'src', { set(v) { if (v && img.onload) Promise.resolve().then(() => img.onload()); } }); return img; },
    }),
  }, extra || {});
}
const flush = () => new Promise((r) => setTimeout(r, 0));

test('Q77d 识物卡(CARD):第一张黑照本机拦下;第二张黑照不再拦 → 定格、提交即交给服务端(次数在服务端涨,用完按 fallback 放行)', async () => {
  const prevWx = global.wx; global.wx = blackCanvasWx({ vibrateShort() {} });
  try {
    const def = load(KIT + 'playkit-objectcard/index.js');
    const c = inst(def, { phase: 'cam', busy: false, passed: false, tries: 0, maxTries: 2, fallback: 'pass', allowSkip: false, reducedMotion: true });
    c._shown = true; c._later = () => {}; c._startSpin = () => {};
    const shots = []; c.triggerEvent = (n, d) => { if (n === 'shoot') shots.push(d.tempFilePath); };
    c._shoot('wxfile://dark1.jpg', 100); await flush(); await flush();
    assert.equal(c.data.darkNote, true, '第一张:太暗了，再拍一张');
    assert.notEqual(c.data.phase, 'taken');
    c._shoot('wxfile://dark2.jpg', 100); await flush(); await flush();
    assert.equal(c.data.phase, 'taken', '第二张黑照定格,等提交');
    c.onSubmit();
    assert.deepEqual(shots, ['wxfile://dark2.jpg'], '交给服务端(SUBMIT_PHOTO_CHECK 记次数,maxTries 用完 fallback=pass 放行)');
    c._shoot('wxfile://dark3.jpg', 100); await flush(); await flush();
    assert.equal(c.data.phase, 'taken', '之后的黑照也不再本机拦');
  } finally { global.wx = prevWx; }
});

test('Q77d 拍照审核:同一规则 —— 第一张黑照拦,第二张进预览可提交', async () => {
  const prevWx = global.wx; global.wx = blackCanvasWx({ vibrateShort() {} });
  try {
    const def = load(KIT + 'playkit-photocheck/index.js');
    const c = inst(def, { show: true, busy: false, passed: false, reducedMotion: true });
    c._emitShot('wxfile://d1.jpg', 100); await flush(); await flush();
    assert.equal(c.data.darkNote, true); assert.ok(!c.data.pendingPath);
    c._emitShot('wxfile://d2.jpg', 100); await flush(); await flush();
    assert.equal(c.data.pendingPath, 'wxfile://d2.jpg', '第二张进预览,玩家点「提交这张」交给服务端');
  } finally { global.wx = prevWx; }
});

