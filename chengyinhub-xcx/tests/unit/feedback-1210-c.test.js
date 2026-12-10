'use strict';
// 车道 FEEDBACK 1210 · C 组(互动):判对 / 判错的反馈两样、每次都演。原型 web/src/world/games.js gameApi / KIT.* 、moregames.js KIT.*。
// 盘点表见 docs/handoff/proto-parity-1208/AUDIT-FEEDBACK-1210.md(C 组)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const judgeHaptic = require('../../pages/playkit/utils/judge-haptic.js');

function load(kit) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b;
  global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
/** 假实例:setData 记下每一笔(看「先收掉旧行再摆新行」的次序),支持 'a.b' 路径 */
function mount(def, props) {
  const log = [];
  const inst = Object.assign({
    data: Object.assign({}, def.data, { reducedMotion: false }, props),
    log,
    setData(p) { log.push(Object.assign({}, p)); Object.keys(p).forEach((k) => { if (k.indexOf('.') < 0) this.data[k] = p[k]; else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); } }); },
    triggerEvent() {}, selectComponent: () => null,
  }, def.methods);
  return inst;
}
/** 假定时器 + 假 wx.vibrateShort:记下每一下触感的档位 */
function env() {
  const real = { s: global.setTimeout, c: global.clearTimeout, wx: global.wx };
  let seq = 0; const q = new Map(); const buzz = [];
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  global.wx = { vibrateShort: (o) => { buzz.push(o.type); } };
  judgeHaptic.reset();
  return {
    buzz,
    run(upTo) { [...q.entries()].filter(([, t]) => t.ms <= upTo).sort((a, b) => a[1].ms - b[1].ms).forEach(([id, t]) => { if (q.delete(id)) t.fn(); }); },
    pending() { return [...q.values()].map((t) => t.ms); },
    restore() { judgeHaptic.reset(); global.setTimeout = real.s; global.clearTimeout = real.c; if (real.wx === undefined) delete global.wx; else global.wx = real.wx; },
  };
}
const obsKey = (def, part) => Object.keys(def.observers).find((k) => k.includes(part));
/** 在 setData 记录里,gres 先被置空、再摆上新的那一块 */
function replayed(log, ok) {
  const i = log.findIndex((p) => 'gres' in p && p.gres === null);
  const j = log.findIndex((p, k) => k > i && p.gres && p.gres.ok === ok);
  return i >= 0 && j > i;
}

/* ---------- 颜色:对的那一圈是原型 #34C759(--gk-mark-ok),不是 status-success #22C55E / 暗色 green-700 ---------- */
test('猜图 / 调音台 / 找东西:对的绿圈读 --gk-mark-ok(gk-kit .gk 写死 #34C759),错只变淡不着红', () => {
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /--gk-mark-ok: #34C759;/);
  assert.match(read(KIT + 'playkit-pricepair/index.wxss'), /\.pp__i\.yes \{ box-shadow: 0 0 0 6rpx var\(--gk-mark-ok\); transform: scale\(1\.02\); \}/);
  assert.match(read(KIT + 'playkit-pricepair/index.wxss'), /\.pp__i\.no \{ opacity: \.3; transform: scale\(\.96\); \}/);
  assert.match(read(KIT + 'playkit-mixer/index.wxss'), /\.mx__t\.yes \{ box-shadow: inset 0 0 0 4rpx var\(--gk-mark-ok\); \}/);
  assert.match(read(KIT + 'playkit-mixer/index.wxss'), /\.mx__t\.no \{ opacity: \.35; \}/);
  assert.match(read(KIT + 'playkit-hidden/index.wxss'), /\.hd__ring--ok \{ box-shadow: 0 0 0 6rpx var\(--gk-mark-ok\), 0 0 0 1921rpx rgba\(0, 0, 0, \.45\);/);
  // 没有哪个外观改写 --gk-mark-ok(过恒为同一种绿)
  ['gk-looks.wxss', 'gameskin.wxss'].forEach((f) => assert.doesNotMatch(read('pages/playkit/style/' + f), /--gk-mark-ok\s*:/, f));
});

/* ---------- 连错 / 错后对:每一次都是新的一块(原型 bad() 先 remove 旧行再 append) ---------- */
test('猜数字:连着猜错两次,第二次先收掉旧行再摆新 ✗(行入场与点阵重演),每次都重震;错后猜中同样换新行', () => {
  const e = env();
  try {
    const def = load('estimate');
    const key = obsKey(def, 'submitted, tier');
    const inst = mount(def, { show: true });
    inst._pending = true;
    def.observers[key].call(inst, false, 'CLOSE', 0, 0, '', '米', 1);
    assert.equal(inst.data.gres.ok, false);
    assert.equal(inst.data.gres.t, '差一点');
    assert.deepEqual(e.buzz, ['heavy']);
    e.buzz.length = 0; inst.log.length = 0; judgeHaptic.reset();
    inst._pending = true;
    def.observers[key].call(inst, false, 'MISS', 0, 0, '', '米', 2);
    assert.ok(replayed(inst.log, false), '第二次判错没有换新的一块');
    assert.equal(inst.data.gres.t, '差得有点远');
    assert.deepEqual(e.buzz, ['heavy']);
    inst.log.length = 0; e.buzz.length = 0;
    inst._pending = true;
    def.observers[key].call(inst, true, 'HIT', 84, 84, '', '米', 3);
    assert.ok(replayed(inst.log, true), '错后猜中没有换新的一块');
    assert.equal(inst.data.gres.t, '几乎猜中！答案是 84 米');
    e.run(60);
    assert.deepEqual(e.buzz, ['light', 'medium']);
    // 重进带着旧回执:静默,不先清空
    const again = mount(def, { show: true });
    def.observers[key].call(again, true, 'HIT', 84, 84, '', '米', 3);
    assert.equal(again.data.gres.ok, true);
    assert.ok(!again.log.some((p) => 'gres' in p && p.gres === null));
  } finally { e.restore(); }
});

test('猜图:点错两张,第二张先收掉旧 ✗ 行再摆新的;点错的都留 .no,对的那张 .yes + 「就是这里」', () => {
  const e = env();
  try {
    const def = load('pricepair');
    const key = obsKey(def, 'lastPickId');
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const inst = mount(def, { show: true, items, attempts: 0 });
    def.observers[key].call(inst, true, items);
    Object.assign(inst.data, { attempts: 1, lastPickId: 'a' });
    def.observers[key].call(inst, true, items);
    assert.equal(inst.data.gres.t, '不是这一张');
    assert.deepEqual(e.buzz, ['heavy']);
    inst.log.length = 0; judgeHaptic.reset();
    Object.assign(inst.data, { attempts: 2, lastPickId: 'b' });
    def.observers[key].call(inst, true, items);
    assert.ok(replayed(inst.log, false));
    assert.deepEqual(inst.data.posters.map((p) => p.state), ['no', 'no', '']);
    inst.log.length = 0;
    Object.assign(inst.data, { attempts: 3, lastPickId: 'c', passed: true });
    def.observers[key].call(inst, true, items);
    assert.ok(replayed(inst.log, true));
    assert.equal(inst.data.gres.t, '就是这里');
    assert.equal(inst.data.posters[2].state, 'yes');
  } finally { e.restore(); }
});

test('调音台:连错两轨,第二次先收掉旧行再摆新 ✗(✗ 另由 seq=attempts 重显);错后对换成 ✓ 新行', () => {
  const e = env();
  try {
    const def = load('mixer');
    const tracks = [{ id: 'p', label: '钢琴' }, { id: 't', label: '小号' }, { id: 'd', label: '鼓' }];
    const inst = mount(def, { show: true, tracks, mistakeCooldownSec: 0 });
    def.observers['show, tracks'].call(inst, true, tracks);
    const key = 'attempts, passed, lastFeedback';
    Object.assign(inst.data, { attempts: 1, lastTrackId: 'p' });
    def.observers[key].call(inst, 1, false, '');
    assert.equal(inst.data.gres.t, '钢琴一直在响');
    inst.log.length = 0; judgeHaptic.reset();
    Object.assign(inst.data, { attempts: 2, lastTrackId: 't' });
    def.observers[key].call(inst, 2, false, '');
    assert.ok(replayed(inst.log, false));
    assert.equal(inst.data.gres.t, '小号一直在响');
    inst.log.length = 0;
    Object.assign(inst.data, { attempts: 3, lastTrackId: 'd', passed: true });
    def.observers[key].call(inst, 3, true, '');
    assert.ok(replayed(inst.log, true));
    assert.equal(inst.data.gres.t, '对，鼓被静音了');
    assert.match(read(KIT + 'playkit-mixer/index.wxml'), /<cy-gk-mark class="gres__m" ok="\{\{gres\.ok\}\}" size="big" seq="\{\{attempts\}\}" \/>/);
  } finally { e.restore(); }
});

/* ---------- 找东西:第三次没点中(没写提示也出 ✗ + 重震),重进已全找到照样摆 ✓ ---------- */
test('找东西:前两次没点中只散圈不震;第三次没点中 ✗ + 重震(作者没写提示也出,只是不编那一句)', () => {
  const e = env();
  try {
    const def = load('hidden');
    const inst = mount(def, { show: true, hint: '' });
    inst._dropPending = () => {};
    for (const n of [0, 1, 2]) def.observers.used.call(inst, n);
    assert.equal(inst.data.gres, null);
    assert.deepEqual(e.buzz, []);
    def.observers.used.call(inst, 3);
    assert.equal(inst.data.gres.ok, false);
    assert.equal(inst.data.gres.t, '');
    assert.deepEqual(e.buzz, ['heavy']);
    def.observers.used.call(inst, 4);   // 原型 tries === 3 只这一次
    assert.deepEqual(e.buzz, ['heavy']);
  } finally { e.restore(); }
});

test('找东西:重进时已经全找到 → ✓「找到了」+ 继续静默摆着(不震);没找全不摆', () => {
  const e = env();
  try {
    const def = load('hidden');
    const done = mount(def, { show: true, total: 1, targets: [{ id: 't1', found: true }] });
    done._fitFrame = () => {};
    def.observers['show, targets'].call(done, true);
    assert.equal(done.data.won, true);
    assert.equal(done.data.gres.ok, true);
    assert.equal(done.data.gres.t, '找到了');
    e.run(1000);
    assert.deepEqual(e.buzz, []);
    const half = mount(def, { show: true, total: 2, targets: [{ id: 't1', found: true }, { id: 't2' }] });
    half._fitFrame = () => {};
    def.observers['show, targets'].call(half, true);
    assert.equal(half.data.gres, null);
  } finally { e.restore(); }
});

/* ---------- 拍物成卡:藏品卡揭晓那一下有判对触感(原型 api.ok);回看不震 ---------- */
test('拍物成卡:刚揭晓(fresh)判对触感 轻 + 55ms 后中;回看不震;过了没卡也震', () => {
  const e = env();
  try {
    const def = load('objectcard');
    const inst = mount(def, { show: true, card: { sourceUrl: 'x' } });
    inst._later = () => {};
    inst._showInfo(true);
    e.run(60);
    assert.deepEqual(e.buzz, ['light', 'medium']);
    judgeHaptic.reset(); e.buzz.length = 0;
    inst._showInfo(false);
    e.run(60);
    assert.deepEqual(e.buzz, []);
    const js = read(KIT + 'playkit-objectcard/index.js');
    assert.match(js, /if \(out === 'passedNoCard'\) \{ judgeHaptic\.ok\(this\); this\._note\('这张过了'\); return; \}/);
  } finally { e.restore(); }
});

/* ---------- 就地 api.ok 的自画卡:判对触感 + 内嵌卡 750ms 后一圈绿闪 225ms,卡不收 ---------- */
const FLASH = 'box-shadow: 0 0 0 6rpx rgba(52, 199, 89, .9), 0 0 80rpx rgba(52, 199, 89, .55); transition: box-shadow .22s ease-out;';

test('作品命名:服务端存下名字 → 判对触感(不是 medium 一下);内嵌 750ms 绿闪 225ms;卡不收(VERDICT 1210-6);重进不震不闪', () => {
  const e = env();
  try {
    const def = load('diyname');
    const obs = def.observers['named, show'];
    const inst = mount(def, { show: true, inline: true, named: false });
    obs.call(inst, false, true);
    inst.data.named = true;
    obs.call(inst, true, true);
    e.run(60);
    assert.deepEqual(e.buzz, ['light', 'medium']);
    assert.ok(!('won' in inst.data), '不再收成一条');
    e.run(750);
    assert.equal(inst.data.flash, true);
    e.run(225);
    assert.equal(inst.data.flash, false);
    // 重进(第一次见到就已 named)
    judgeHaptic.reset(); e.buzz.length = 0;
    const back = mount(def, { show: true, inline: true, named: true });
    obs.call(back, true, true);
    e.run(2000);
    assert.deepEqual(e.buzz, []);
    assert.equal(back.data.flash, false);
    const wxml = read(KIT + 'playkit-diyname/body.wxml');
    assert.doesNotMatch(wxml, /won/);
    assert.match(wxml, /\{\{flash \? 'dn--flash' : ''\}\}/);
    assert.match(read(KIT + 'playkit-diyname/index.wxss'), new RegExp('\\.dn--card\\.dn--flash \\{ ' + FLASH.replace(/[.()]/g, '\\$&')));
    assert.match(read(KIT + 'playkit-diyname/index.wxss'), /\.dn--card \{ transition: box-shadow \.68s ease-out; \}/);
  } finally { e.restore(); }
});

test('作品命名:整屏不闪,减弱动态不闪', () => {
  const e = env();
  try {
    const def = load('diyname');
    const obs = def.observers['named, show'];
    [{ inline: false }, { inline: true, reducedMotion: true }].forEach((p) => {
      const inst = mount(def, Object.assign({ show: true, named: false }, p));
      obs.call(inst, false, true);
      inst.data.named = true;
      obs.call(inst, true, true);
      assert.deepEqual(e.pending().filter((ms) => ms === 750), []);
    });
  } finally { e.restore(); }
});

test('跨日慢任务:刮开 → 判对触感 + 内嵌卡 750ms 绿闪 225ms(原型 api.ok(…, true));只一次', () => {
  const e = env();
  try {
    const def = load('slowtask');
    const inst = mount(def, { show: true, inline: true, gkLook: 'gk-look--paper gk-pal--default' });
    inst.onRevealed();
    inst.onRevealed();
    e.run(60);
    assert.deepEqual(e.buzz, ['light', 'medium']);
    assert.equal(inst.data.revealed, true);
    e.run(750);
    assert.equal(inst.data.flash, true);
    e.run(225);
    assert.equal(inst.data.flash, false);
    assert.match(read(KIT + 'playkit-slowtask/index.wxml'), /'gk-skin gks--card sl-card ' \+ gkLook \+ \(flash \? ' sl-card--flash' : ''\)/);
    assert.match(read(KIT + 'playkit-slowtask/index.wxss'), new RegExp('\\.sl-card\\.sl-card--flash \\{ ' + FLASH.replace(/[.()]/g, '\\$&')));
  } finally { e.restore(); }
});

test('今日城市签:收下 → 服务端记下(claimed)那一下判对触感 + 内嵌 750ms 绿闪;重进带 claimed 不震', () => {
  const e = env();
  try {
    const def = load('dailysign');
    const inst = mount(def, { show: true, inline: true, writing: true, claimed: false });
    inst._syncStep = () => {};
    inst.onAccept();
    assert.deepEqual(e.buzz, ['medium']);   // 原型 accept 里的 vibrate(20)
    e.buzz.length = 0;
    inst.data.claimed = true;
    def.observers.claimed.call(inst, true);
    e.run(60);
    assert.deepEqual(e.buzz, ['light', 'medium']);
    e.run(750);
    assert.equal(inst.data.flash, true);
    e.run(225);
    assert.equal(inst.data.flash, false);
    judgeHaptic.reset(); e.buzz.length = 0;
    const back = mount(def, { show: true, inline: true, claimed: true });
    back._syncStep = () => {};
    def.observers.claimed.call(back, true);
    e.run(2000);
    assert.deepEqual(e.buzz, []);
    assert.match(read(KIT + 'playkit-dailysign/index.wxml'), /'gk-skin gks--card ds-card ' \+ gkLook \+ \(flash \? ' ds-card--flash' : ''\)/);
    assert.match(read(KIT + 'playkit-dailysign/index.wxss'), new RegExp('\\.ds-card\\.ds-card--flash \\{ ' + FLASH.replace(/[.()]/g, '\\$&')));
  } finally { e.restore(); }
});

/* ---------- 已经一致的(锁住,别被改回去) ---------- */
test('沉默点单认输:码压暗 .35(.3s)+ 一句 + 继续,不判对错(原型 api.done);认输那一下 medium', () => {
  const css = read(KIT + 'playkit-silentorder/index.wxss');
  assert.match(css, /\.so__qr\.is-off \{ opacity: \.35; \}/);
  assert.match(css, /transition: opacity \.3s ease;/);
  assert.match(read(KIT + 'playkit-silentorder/body.wxml'), /你开口了，这一轮沉默点单到此为止 · 已表演 \{\{clock\}\}/);
  assert.doesNotMatch(read(KIT + 'playkit-silentorder/index.js'), /judgeHaptic|gkResult/);
});

test('相册:翻到最后一张 600ms 后 ✓「看完了」+ 继续(原型 setTimeout 600)', () => {
  const e = env();
  try {
    const def = load('album');
    const inst = mount(def, { show: true, images: [{ url: 'a' }, { url: 'b' }], reducedMotion: true });
    inst.onNext();
    assert.equal(inst.data.gres, null);
    e.run(599);
    assert.equal(inst.data.gres, null);
    e.run(600);
    assert.equal(inst.data.gres.t, '看完了');
    e.run(60);
  } finally { e.restore(); }
});
