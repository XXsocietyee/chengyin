'use strict';
// 车道 VERDICT 1210 · 2:回执判了而玩法自己没画时,台面在卡里补原型那一行(✓ / ✗ + 一句),卡不收起、不盖屏。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const R = require('../../pages/playkit/utils/verdict-receipt.js');

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
/** 假定时器:收着,按时长从短到长放 */
function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  let seq = 0; const q = new Map();
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return {
    run(upTo) { [...q.entries()].filter(([, t]) => t.ms <= upTo).sort((a, b) => a[1].ms - b[1].ms).forEach(([id, t]) => { if (q.delete(id)) t.fn(); }); },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
function stageInst(def, over) {
  const inst = Object.assign({
    data: Object.assign({}, def.data, { show: true, selfResult: false, cardInline: false, reducedMotion: true }),
    setData(p) { Object.keys(p).forEach((k) => { if (k.indexOf('.') < 0) this.data[k] = p[k]; else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); } }); },
    selectOwnerComponent() { return this._owner || null; },
  }, def.methods, over || {});
  return inst;
}

test('只认「刚判」的那一下:同一局里 passed 由假变真 = 判对,failureSeq / attempts 变大 = 判错;第一次见到、换了一局都不算', () => {
  const kit = { type: 'estimate', sessionId: 's1' };
  const a = R.snap(true, kit);
  assert.equal(R.signal(null, a), null);
  assert.deepEqual(R.signal(a, R.snap(true, Object.assign({}, kit, { passed: true }))), { ok: true });
  assert.deepEqual(R.signal(a, R.snap(true, Object.assign({}, kit, { failureSeq: 1 }))), { ok: false });
  assert.deepEqual(R.signal(a, R.snap(true, Object.assign({}, kit, { attempts: 1 }))), { ok: false });
  assert.equal(R.signal(a, R.snap(true, Object.assign({}, kit, { sessionId: 's2', passed: true }))), null);
  assert.equal(R.signal(R.snap(true, Object.assign({}, kit, { passed: true })), R.snap(true, Object.assign({}, kit, { passed: true, attempts: 3 }))), null);
  assert.equal(R.snap(false, kit), null);
  assert.equal(R.snap(true, { type: 'estimate', terminal: true }), null);
});

test('名单外的玩法不兜底:就地写一句不带记号的(指认 / 时间轴对照 / 输入挑战 / 拍照审核)和没有对错的', () => {
  ['accusation', 'compare', 'typein', 'photocheck', 'journeycheck', 'diceroll', 'coinflip', 'qa', 'sort', 'barter'].forEach((type) => {
    const a = R.snap(true, { type, sessionId: 1 });
    assert.equal(R.signal(a, R.snap(true, { type, sessionId: 1, passed: true })), null, type);
    assert.equal(R.signal(a, R.snap(true, { type, sessionId: 1, failureSeq: 1 })), null, type);
  });
  // 找东西点错在原型里只是一个圈淡掉;逐字猜词判对自己收起
  assert.equal(R.signal(R.snap(true, { type: 'hidden', sessionId: 1 }), R.snap(true, { type: 'hidden', sessionId: 1, failureSeq: 1 })), null);
  assert.equal(R.signal(R.snap(true, { type: 'hangman', sessionId: 1 }), R.snap(true, { type: 'hangman', sessionId: 1, solved: true })), null);
  assert.deepEqual(R.signal(R.snap(true, { type: 'hangman', sessionId: 1 }), R.snap(true, { type: 'hangman', sessionId: 1, failureSeq: 1 })), { ok: false });
});

test('那一句:原型固定句优先,判错再用服务端那句(不改写);带实测数字的不编', () => {
  assert.equal(R.lineOf({ type: 'pricepair' }, true), '就是这里');
  assert.equal(R.lineOf({ type: 'ballshake', goal: 6 }, true), '撞够了 6 次');
  assert.equal(R.lineOf({ type: 'stopwatch' }, true), '');
  assert.equal(R.lineOf({ type: 'pricepair', feedback: 'x' }, false), '不是这一张');
  assert.equal(R.lineOf({ type: 'estimate', lastFeedback: '不对，再想想。' }, false), '不对，再想想。');
  assert.equal(R.lineOf({ type: 'hangman', wrongFeedback: '第 1 格不是「霞」', feedback: 'y' }, false), '第 1 格不是「霞」');
});

test('分发器:kit 一变就交给台面;没报到的台面 / 没有信号都不动', () => {
  const calls = [];
  const host = { _pkStage: { receipt: (ok, t) => calls.push([ok, t]) } };
  const kit = { type: 'quiethold', sessionId: 9 };
  assert.equal(R.watch(host, true, kit), null);
  assert.deepEqual(R.watch(host, true, Object.assign({}, kit, { passed: true })), { ok: true, text: '够安静' });
  assert.deepEqual(calls, [[true, '够安静']]);
  assert.equal(R.watch(host, true, Object.assign({}, kit, { passed: true })), null);
  assert.equal(R.watch({}, true, kit), null);
  assert.match(read(KIT + 'playkit/index.js'), /'show, kit, inline'\(show, kit, inline\) \{\n(?:\s+this\._syncThrow\(show, kit\);\n)?\s+verdictReceipt\.watch\(this, show, kit\);/);
});

test('台面:玩法没画才补一行;判错 2.2s 淡、2.7s 收,判对留着;卡不盖判定屏', () => {
  const def = load(KIT + 'play-stage/index.js');
  const t = fakeTimers();
  try {
    const st = stageInst(def);
    st.receipt(false, '不对，再想想。');
    assert.equal(st.data.rcpt, null, '先等玩法自己画');
    t.run(200);
    assert.deepEqual(st.data.rcpt, { ok: false, t: '不对，再想想。', fade: false, inl: false });
    assert.equal(st.data.verdict, '', '不走判定屏');
    t.run(2200); assert.equal(st.data.rcpt.fade, true);
    t.run(2700); assert.equal(st.data.rcpt, null);
    st.receipt(true, '够安静'); t.run(200);
    assert.equal(st.data.rcpt.ok, true);
    t.run(5000); assert.equal(st.data.rcpt.ok, true, '判对那一行留着');
    def.observers.show.call(st, false);
    assert.equal(st.data.rcpt, null, '收起就清掉');
  } finally { t.restore(); }
});

test('台面:玩法自己画了(判定记号 / gres / 判定屏)就不补;后来才画的,补的那一行让位', () => {
  const def = load(KIT + 'play-stage/index.js');
  const t = fakeTimers();
  try {
    let st = stageInst(def);
    st.markSeen('no', 1); st.receipt(false, 'x'); t.run(200);
    assert.equal(st.data.rcpt, null, '已有 ✗');
    st.receipt(true, 'y'); t.run(200);
    assert.equal(st.data.rcpt.ok, true, '极性不同照补');
    st.markSeen('ok', 1);
    assert.equal(st.data.rcpt, null, '玩法后来自己画了 ✓');
    st.markSeen('no', -1); st.markSeen('ok', -1);

    st = stageInst(def); st._owner = { data: { gres: { ok: false, t: '不是这一种', quiet: true } } };
    st.receipt(false, 'x'); t.run(200);
    assert.equal(st.data.rcpt, null, '玩法挂着同极性的 gres');
    st.receipt(true, ''); t.run(200);
    assert.equal(st.data.rcpt.ok, true);

    st = stageInst(def); st.data.verdict = 'win';
    st.receipt(true, ''); t.run(200);
    assert.equal(st.data.rcpt, null, '判定屏正盖着');
    st.data.selfResult = true; st.receipt(true, ''); t.run(200);
    assert.equal(st.data.rcpt.ok, true, '结果自己画的台面没有判定屏');
  } finally { t.restore(); }
});

test('判定记号挂上 / 换极性 / 摘掉都报给这张卡的台面;台面自己那一行的记号不计', () => {
  const def = load(KIT + 'gk-mark/index.js');
  const seen = [];
  const stage = { markSeen: (pol, d) => seen.push(pol + (d > 0 ? '+' : d < 0 ? '-' : '=')) };
  const inst = Object.assign({ data: { ok: true, step: 0, reducedMotion: true }, setData(p) { Object.assign(this.data, p); },
    selectOwnerComponent: () => ({ selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null) }) }, def.methods);
  def.observers['ok, seq'].call(inst);
  assert.deepEqual(seen, [], '还没挂上');
  def.lifetimes.attached.call(inst);
  inst.data.ok = false; def.observers['ok, seq'].call(inst);
  def.lifetimes.detached.call(inst);
  assert.deepEqual(seen, ['ok+', 'ok-', 'no+', 'no-']);
  const lone = Object.assign({ data: { ok: true, step: 0, reducedMotion: true }, setData(p) { Object.assign(this.data, p); }, selectOwnerComponent: () => ({ selectComponent: () => null }) }, def.methods);
  def.lifetimes.attached.call(lone); def.lifetimes.detached.call(lone);
  assert.equal(seen.length, 4);
});

test('模板:那一行在内容下面,记号 + 一句;角标跟着填满;WXML 不用 .length,WXSS 不加 keyframes、不过渡布局属性', () => {
  const wxml = read(KIT + 'play-stage/index.wxml');
  assert.match(wxml, /<view wx:else class="st__body"><slot><\/slot><\/view>\n[\s\S]{0,260}<view wx:if="\{\{rcpt\}\}" class="st__rcpt[^>]*>\s*<cy-gk-mark ok="\{\{rcpt\.ok\}\}" size="big" \/><view class="st__rcpt-t" wx:if="\{\{rcpt\.t\}\}">\{\{rcpt\.t\}\}<\/view><\/view>/);
  assert.equal((wxml.match(/doneTap \|\| \(rcpt && rcpt\.ok\) \? 'gk-badge--done'/g) || []).length, 3);
  assert.doesNotMatch(wxml, /\.length/);
  assert.equal(JSON.parse(read(KIT + 'play-stage/index.json')).usingComponents['cy-gk-mark'], '/pages/playkit/components/gk-mark/index');
  const css = read(KIT + 'play-stage/index.wxss');
  const rule = css.slice(css.indexOf('.st__rcpt {'));
  assert.match(rule, /transition: opacity \.45s ease;/);
  assert.doesNotMatch(rule, /@keyframes|transition:[^;]*(height|margin|top|bottom|all)/);
});

test('判对不盖判定屏:改在卡里出那一行;分支结局(neutral)、结果自己画的照旧', () => {
  const def = load(KIT + 'play-stage/index.js');
  const t = fakeTimers();
  const mk = (over) => Object.assign(stageInst(def, { triggerEvent() {}, _stopTick() {}, _stopDeadline() {} }), over || {});
  try {
    let st = mk(); st.data.cardInline = true;
    st.win('换到了老唱片'); t.run(200);
    assert.equal(st.data.verdict, 'win'); assert.equal(st.data.rowWin, true);
    assert.deepEqual(st.data.rcpt, { ok: true, t: '换到了老唱片', fade: false, inl: true });
    st.markSeen('ok', 1);
    assert.equal(st.data.rcpt, null, '玩法自己的 ✓ 到了就让位');
    st.begin({ immediate: true });
    assert.equal(st.data.rowWin, false);

    // VERDICT 1210-5:整屏也不再盖判定屏,改出那一行 + 「继续」(见 verdict-1210-5.test.js)
    st = mk(); st.win('整屏'); t.run(200);
    assert.equal(st.data.rowWin, true); assert.equal(st.data.rowFull, true);
    st = mk(); st.data.cardInline = true; st.win('结局', { neutral: true }); t.run(200);
    assert.equal(st.data.rowWin, false);
    st = mk(); st.data.cardInline = true; st.data.selfResult = true; st.win('x'); t.run(200);
    assert.equal(st.data.rowWin, false); assert.equal(st.data.rcpt, null);
  } finally { t.restore(); }
  const wxml = read(KIT + 'play-stage/index.wxml');
  assert.match(wxml, /<cy-play-verdict show="\{\{verdict !== '' && !selfResult && !rowWin\}\}"/);
  assert.match(wxml, /\{\{verdict && !selfResult && !rowWin \? 'st--verdict' : ''\}\}/);
});
