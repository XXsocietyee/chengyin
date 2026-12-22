'use strict';
// r17 #18 推理 kit 家族(卷宗 / 证言 / 街道序列):玩家端分发、提交形状、组件状态机与作者端「文本 ⇄ 配置」。
// 判定只在服务端(DeductionKits.java);这里只钉「答案从不在客户端」与各链路逐字对齐。示例内容均为虚构占位。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pickPlayKit, serverAction, serverPayload, KIT_PRIORITY, TYPE_OF } = require('../../pages/play/utils/playkit-view.js');
const D = require('../../pages/playkit/utils/deduce.js');
const author = require('../../pages/publish/utils/publish/deduce-author.js');
const catalog = require('../../pages/publish/utils/publish/node-game-catalog.js');
const config = require('../../pages/publish/utils/publish/advanced-game-config.js');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* ---------- 最小组件宿主:合并 behaviors(属性 / data / observers / methods),stage 与罗盘可替身 ---------- */
function mount(kind, kit, wxStub) {
  global.Behavior = (b) => b;
  global.Component = (d) => { mount.def = d; };
  global.wx = Object.assign({}, wxStub || {});
  const file = require.resolve('../../pages/playkit/components/playkit-' + kind + '/index.js');
  delete require.cache[file];
  delete require.cache[require.resolve('../../pages/playkit/utils/deduce-kit.js')];
  require(file);
  const def = mount.def;
  const parts = (def.behaviors || []).concat([def]);
  const data = { reducedMotion: true };
  const methods = {};
  const observers = {};
  parts.forEach((p) => {
    Object.keys(p.properties || {}).forEach((k) => { const v = p.properties[k]; data[k] = v && typeof v === 'object' && 'value' in v ? v.value : null; });
    Object.assign(data, p.data || {});
    Object.assign(methods, p.methods || {});
    Object.assign(observers, p.observers || {});
  });
  const stage = { begins: 0, begin() { this.begins++; } };
  const events = [];
  const inst = { data, events, stage };
  Object.keys(methods).forEach((k) => { inst[k] = methods[k].bind(inst); });
  inst.setData = (patch) => { Object.keys(patch).forEach((k) => { inst.data[k] = patch[k]; }); };
  inst.selectComponent = (id) => (id === '#cy-play-stage' ? stage : null);
  inst.triggerEvent = (name, detail) => events.push({ name, detail });
  inst.set = (next) => { inst.data.kit = next; inst.data.show = true; observers['show, kit'].call(inst, true, next); };
  inst.set(kit);
  return inst;
}
const tap = (dataset) => ({ currentTarget: { dataset } });

const CASEBOOK = {
  type: 'casebook', title: '账本去哪了', attempts: 0, finished: false, passed: false, lastCorrect: false, mistakeCooldownSec: 0,
  chips: [{ id: 'p1', label: '王掌柜', kind: 'person', owned: true }, { id: 'l1', label: '老井', kind: 'place', owned: true },
    { id: 'o1', kind: 'object', owned: false, rumor: '听说桥头有人捡到过' }, { id: 'o2', label: '油灯', kind: 'object', owned: true }],
  panels: [{ id: 's1', text: '{b1}在{b2}用{b3}拿走了账本', blanks: [{ id: 'b1', accepts: ['person'] }, { id: 'b2', accepts: ['place'] }, { id: 'b3', accepts: ['object'] }], locked: false }],
  closeWithin: 2, confirmInSets: 0,
};

test('玩家端:段名、优先级、屏与动作逐字对齐服务端', () => {
  for (const s of ['casebook', 'testimony', 'streetSeq']) assert.ok(KIT_PRIORITY.includes(s), s);
  assert.deepEqual([TYPE_OF.casebook, TYPE_OF.testimony, TYPE_OF.streetSeq], ['casebook', 'testimony', 'streetseq']);
  assert.equal(serverAction('casebook', 'submit'), 'SUBMIT_CASEBOOK');
  assert.equal(serverAction('testimony', 'press'), 'PRESS_TESTIMONY');
  assert.equal(serverAction('testimony', 'submit'), 'SUBMIT_TESTIMONY');
  assert.equal(serverAction('streetseq', 'submit'), 'SUBMIT_STREET_SEQ');
  assert.deepEqual(serverPayload('casebook', 'submit', { panelId: 's1', fill: { b1: 'p1' }, junk: 1 }), { panelId: 's1', fill: { b1: 'p1' } });
  assert.deepEqual(serverPayload('casebook', 'submit', { fills: { s1: {} } }), { fills: { s1: {} } });
  assert.deepEqual(serverPayload('testimony', 'press', { statementId: 't1' }), { statementId: 't1' });
  assert.deepEqual(serverPayload('testimony', 'submit', { statementId: 't2', evidenceId: 'e1' }), { statementId: 't2', evidenceId: 'e1' });
  assert.deepEqual(serverPayload('streetseq', 'submit', { bearings: [0, 90] }), { bearings: [0, 90] });
  assert.deepEqual(serverPayload('streetseq', 'submit', { seq: ['N'] }), { seq: ['N'] });
  const view = { sessionId: 9, version: 3, playKit: { testimony: { speaker: { name: '老李' }, statements: [], evidence: [], passed: false, mistakeCooldownSec: 4 } } };
  const kit = pickPlayKit(view, new Date());
  assert.equal(kit.type, 'testimony');
  assert.equal(kit.sessionId, 9);
  assert.equal(kit.mistakeCooldownSec, 4);
  const disp = read('pages/playkit/components/playkit/index.js');
  for (const t of ['casebook', 'testimony', 'streetseq']) {
    assert.match(disp, new RegExp("'" + t + "'"));
    assert.match(read('pages/playkit/components/playkit/index.wxml'), new RegExp("kit.type === '" + t + "'"));
  }
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /cy-playkit-testimony[^>]*bind:press="onPress"/);
});

test('纯函数:句子拆段、交卷形状、方位角取向', () => {
  const by = { p1: { label: '王掌柜', kind: 'person' } };
  const segs = D.segs(CASEBOOK.panels[0], { b1: 'p1' }, by);
  assert.deepEqual(segs.map((s) => s.t || s.b), ['b1', '在', 'b2', '用', 'b3', '拿走了账本']);
  assert.equal(segs[0].label, '王掌柜');
  assert.equal(segs[2].kind, 'place', '空格按可填种类上色');
  assert.equal(D.complete(CASEBOOK.panels[0], { b1: 'a', b2: 'b' }), false);
  const panels = [{ id: 's1', blanks: [{ id: 'b1' }] }, { id: 's2', blanks: [{ id: 'c1' }], locked: true }, { id: 's3', blanks: [{ id: 'd1' }] }];
  assert.deepEqual(D.casebookPayload(panels, { s1: { b1: 'x' } }, panels[0], 0), { panelId: 's1', fill: { b1: 'x' } });
  assert.deepEqual(D.casebookPayload(panels, { s1: { b1: 'x' }, s2: { c1: 'y' }, s3: {} }, panels[0], 2), { fills: { s1: { b1: 'x' } } });
  assert.equal(D.dirOf(350, 4), 'N');
  assert.equal(D.dirOf(130, 8), 'SE');
  assert.equal(D.dirOf(-95, 4), 'W');
  assert.deepEqual(D.rose(4).map((r) => r.label), ['北', '东', '南', '西']);
  assert.deepEqual(D.streetPayload([{ deg: 12.4 }, { deg: 91 }], true), { bearings: [12, 91] });
  assert.deepEqual(D.streetPayload([{ id: 'i1' }], false), { seq: ['i1'] });
});

test('卷宗:点卡再点空、种类不符不让放、「?」卡只给传闻、填满才交', () => {
  const c = mount('casebook', CASEBOOK);
  assert.equal(c.stage.begins, 1);
  assert.equal(c.data.can, false);
  c.onChip(tap({ id: 'o1' }));
  assert.equal(c.data.note, '听说桥头有人捡到过');
  assert.equal(c.data.sel, '');
  c.onChip(tap({ id: 'l1' }));
  c.onBlank(tap({ b: 'b1' }));
  assert.equal(c.data.note, '这张卡放不进这个空');
  c.onBlank(tap({ b: 'b2' }));
  c.onChip(tap({ id: 'p1' })); c.onBlank(tap({ b: 'b1' }));
  c.onChip(tap({ id: 'o2' })); c.onBlank(tap({ b: 'b3' }));
  assert.equal(c.data.cur.segs[0].label, '王掌柜');
  assert.equal(c.data.can, true);
  c.onSubmit();
  assert.deepEqual(c.events.pop(), { name: 'submit', detail: { panelId: 's1', fill: { b1: 'p1', b2: 'l1', b3: 'o2' } } });
  c.onSubmit();
  assert.equal(c.events.length, 0, '回执没回来不许连交');
  c.set(Object.assign({}, CASEBOOK, { attempts: 1, lastClose: true, lastFeedback: '差一点：最多 2 处不对' }));
  assert.equal(c.data.gres.ok, false);
  assert.equal(c.data.gres.t, '差一点：最多 2 处不对');
  c.onBlank(tap({ b: 'b3' }));
  assert.equal(c.data.can, false, '点已填的空把卡收回');
  c.set(Object.assign({}, CASEBOOK, { attempts: 2, lastCorrect: true, passed: true, finished: true,
    panels: [Object.assign({}, CASEBOOK.panels[0], { locked: true, fill: { b1: 'p1', b2: 'l1', b3: 'o2' } })] }));
  assert.equal(c.data.gres.ok, true);
  assert.equal(c.data.cur.locked, true);
});

test('卷宗:提交失败(failureSeq)解锁', () => {
  const c = mount('casebook', CASEBOOK);
  c.onChip(tap({ id: 'p1' })); c.onBlank(tap({ b: 'b1' }));
  c.onChip(tap({ id: 'l1' })); c.onBlank(tap({ b: 'b2' }));
  c.onChip(tap({ id: 'o2' })); c.onBlank(tap({ b: 'b3' }));
  c.onSubmit();
  c.set(Object.assign({}, CASEBOOK, { failureSeq: 1 }));
  c.onSubmit();
  assert.equal(c.events.filter((e) => e.name === 'submit').length, 2);
});

const TESTIMONY = {
  type: 'testimony', speaker: { name: '更夫老李' }, attempts: 0, passed: false, finished: false, credibility: 2, credibilityMax: 2, mistakeCooldownSec: 0,
  statements: [{ id: 't1', text: '我一直在桥头。', pressed: false }, { id: 't2', text: '我没见过钥匙。', pressed: false }],
  evidence: [{ id: 'e1', label: '雾', owned: true }, { id: 'e2', kind: 'object', owned: false, rumor: '老井边上' }],
};

test('证言:翻句、追问、出示;没到手的证据只给传闻;归零从第一句重来', () => {
  const t = mount('testimony', TESTIMONY);
  assert.deepEqual(t.data.pips.map((p) => p.on), [true, true]);   // integ/r17:每格带位次 k 作 wx:key
  t.onGo(tap({ d: '1' }));
  assert.equal(t.data.cur.id, 't2');
  t.onPress();
  assert.deepEqual(t.events.pop(), { name: 'press', detail: { statementId: 't2' } });
  t.set(Object.assign({}, TESTIMONY, { statements: [TESTIMONY.statements[0], { id: 't2', text: '我没见过钥匙。', pressed: true, press: '钥匙？' }, { id: 't3', text: '（新）我捡了个东西。' }] }));
  assert.equal(t.data.cur.press, '钥匙？', '追问回来后留在这一句');
  t.onPresent();
  assert.equal(t.data.picking, true);
  t.onEvidence(tap({ id: 'e2' }));
  assert.equal(t.data.note, '老井边上');
  t.onEvidence(tap({ id: 'e1' }));
  assert.deepEqual(t.events.pop(), { name: 'submit', detail: { statementId: 't2', evidenceId: 'e1' } });
  t.set(Object.assign({}, t.data.kit, { attempts: 1, credibility: 2, restarts: 1, lastRestart: true, lastFeedback: '他摇了摇头' }));
  assert.equal(t.data.idx, 0, '可信度归零:证言从第一句重来');
  assert.equal(t.data.gres.t, '证言重新开始。他摇了摇头');
  assert.equal(t.data.picking, false);
  t.set(Object.assign({}, t.data.kit, { attempts: 2, passed: true, finished: true, lastCorrect: true, lastRestart: false }));
  assert.equal(t.data.gres.t, '矛盾！');
});

test('街道序列:点选模式填满自动交;方向模式按住记下原始读数;读不到可改点选', () => {
  const tapKit = { type: 'streetseq', mode: 'tap', icons: [{ id: 'i1', label: '石狮' }, { id: 'i2', label: '牌坊' }], length: 2, attempts: 0, finished: false, passed: false, mistakeCooldownSec: 0 };
  const s = mount('streetseq', tapKit);
  assert.equal(s.data.sensor, false);
  s.onPad(tap({ id: 'i2' }));
  assert.deepEqual(s.data.dots.map((d) => d.on), [true, false]);
  s.onReset();
  assert.deepEqual(s.data.dots.map((d) => d.on), [false, false]);
  s.onPad(tap({ id: 'i2' })); s.onPad(tap({ id: 'i1' }));
  assert.deepEqual(s.events.pop(), { name: 'submit', detail: { seq: ['i2', 'i1'] } });

  let cb = null;
  const timers = [];
  const realSet = global.setTimeout;
  global.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  try {
    const wxStub = { onCompassChange(fn) { cb = fn; }, offCompassChange() { cb = null; }, startCompass() {}, stopCompass() {} };
    const h = mount('streetseq', { type: 'streetseq', mode: 'heading', directions: 4, holdSeconds: 1, sensorFallback: 'tap', length: 2, attempts: 0, finished: false, passed: false }, wxStub);
    assert.equal(h.data.sensor, true);
    cb({ direction: 93.6 });
    assert.equal(h.data.dir, '东');
    h.onHold(); timers.pop()();
    cb({ direction: 181 });
    h.onHold(); timers.pop()();
    assert.deepEqual(h.events.pop(), { name: 'submit', detail: { bearings: [94, 181] } });
    h.set(Object.assign({}, h.data.kit, { attempts: 1, lastCorrect: false, lastClose: true, lastFeedback: '差一点：最多 1 处不对' }));
    assert.deepEqual(h.data.dots.map((d) => d.on), [false, false], '回执回来清空本地序列');
    h.onFallback();
    assert.equal(h.data.sensor, false);
    assert.equal(cb, null, '改点选即停罗盘');
    assert.deepEqual(h.data.pads.map((p) => p.id), ['N', 'E', 'S', 'W']);
  } finally { global.setTimeout = realSet; }
});

test('作者端:样例文本 ⇄ 配置无损往返,选中即铺样例且别的玩法段全关', () => {
  for (const s of author.SECTIONS) {
    const cfg = author.seed(s, { maxTries: 0, xp: 0 });
    assert.deepEqual(author.texts({ [s]: cfg })[s], author.SEED[s], s);
    assert.deepEqual(author.toConfig(s, author.texts({ [s]: cfg })[s], { maxTries: 0, xp: 0 }), cfg, s);
  }
  assert.deepEqual(JSON.parse(read('tests/unit/fixtures/deduce-seeds.json')),
    Object.fromEntries(author.SECTIONS.map((s) => [s, author.seed(s, { maxTries: 0, xp: 0 })])),
    '样例改了要同步 fixture(服务端 DeductionKitsTest 拿它过校验器)');
  const cb = author.toConfig('casebook', { title: 't', chips: '王掌柜 人 12 听说他去过老井\n老井 地', panels: '【王掌柜】去了【老井】' }, {});
  assert.deepEqual(cb.chips[0], { id: 'c1', label: '王掌柜', kind: 'person', fromNode: 12, rumor: '听说他去过老井' });
  assert.deepEqual(cb.panels[0], { id: 'p1', text: '{b1}去了{b2}', blanks: [{ id: 'b1', accepts: ['person'] }, { id: 'b2', accepts: ['place'] }], answer: { b1: 'c1', b2: 'c2' } });
  const sq = author.toConfig('streetSeq', { variants: 'https://x.invalid/a.jpg 石狮 牌坊\nhttps://x.invalid/b.jpg 牌坊 石狮' }, { xp: 5 });
  assert.equal(sq.mode, 'tap');
  assert.deepEqual(sq.icons, [{ id: 'i1', label: '石狮' }, { id: 'i2', label: '牌坊' }]);
  assert.deepEqual(sq.variants[1].answer, ['i2', 'i1']);
  assert.equal(sq.xp, 5, '标量字段原样保留');
  assert.equal(author.toConfig('streetSeq', { variants: 'https://x.invalid/a.jpg 东北 南' }, {}).directions, 8);
  const base = config.defaultConfig();
  base.mixer.enabled = true;
  for (const key of ['casebook', 'testimony', 'streetSeq']) {
    const next = catalog.applyToConfig(base, key);
    assert.equal(next[key].enabled, true);
    assert.equal(next.mixer.enabled, false);
    assert.ok(next[key].chips || next[key].statements || next[key].variants, key + ' 选中就有一份能玩通的样例');
    assert.equal(catalog.detectGame(next), key);
  }
  const edited = catalog.applyToConfig(Object.assign(config.defaultConfig(), { casebook: Object.assign(author.seed('casebook', {}), { enabled: false, title: '我的卷宗' }) }), 'casebook');
  assert.equal(edited.casebook.title, '我的卷宗', '已经写过的不被样例覆盖');
});

test('答案不在玩家端:组件与纯函数里没有读答案字段', () => {
  for (const rel of ['pages/playkit/utils/deduce.js', 'pages/playkit/utils/deduce-kit.js',
    'pages/playkit/components/playkit-casebook/index.js', 'pages/playkit/components/playkit-testimony/index.js', 'pages/playkit/components/playkit-streetseq/index.js']) {
    const src = read(rel).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /\.answer\b|\baccept\b|\bvariants\b|specialReplies/, rel);
  }
});

/* ---------- r17 L14 round-2 ---------- */
test('round-2 Skyline:卷宗整句是一个 text(段落嵌套 text),点空在空格钮上;证言 / 街道序列没有裸文字挨着 view', () => {
  const cb = read('pages/playkit/components/playkit-casebook/index.wxml');
  const card = /<view class="dk__card[^"]*">([\s\S]*?)<\/view>/.exec(cb)[1];
  assert.match(card, /^<text class="cb__s"><text wx:for="\{\{cur\.segs\}\}"[^>]*>[^<]*<\/text><\/text>$/, '卡面只有一个外层 text');
  assert.doesNotMatch(card, /bindtap/, '嵌套 text 上不挂点击(Skyline 嵌套 text 点击不可靠)');
  assert.match(cb, /class="dk__chip cb__slot[^"]*" data-b="\{\{item\.b\}\}" bindtap="onBlank"/);
  const ts = read('pages/playkit/components/playkit-testimony/index.wxml');
  assert.match(ts, /<view class="dk__card"><text>\{\{cur\.text\}\}<\/text>/);
  assert.match(read('pages/playkit/components/playkit-streetseq/index.wxml'), /<\/view><text>\{\{dir\}\}<\/text><\/view>/);
  for (const k of ['casebook', 'testimony', 'streetseq']) {
    const src = read('pages/playkit/components/playkit-' + k + '/index.wxml');
    (src.match(/<view[^>]*bind(tap|touchstart)[^>]*>/g) || []).forEach((tag) => assert.match(tag, /aria-label="/, k + ' ' + tag));
  }
});

test('round-2 要个提示:三屏都有 .gk-hint,点了 triggerEvent(hint),分发器接 hint-on / bind:hint;收摊后不出', () => {
  for (const k of ['casebook', 'testimony', 'streetseq']) {
    assert.match(read('pages/playkit/components/playkit-' + k + '/index.wxml'),
      /class="gk-hint" wx:if="\{\{hintOn && !k\.finished && !k\.passed\}\}" bindtap="onHint"/, k);
    assert.match(read('pages/playkit/components/playkit/index.wxml'),
      new RegExp("kit.type === '" + k + "'\\}\\}\"[^>]*hint-on=\"\\{\\{hintOn\\}\\}\" bind:hint=\"onHint\""), k);
  }
  const t = mount('testimony', TESTIMONY);
  assert.equal(t.data.hintOn, false, '默认不出');
  t.onHint();
  assert.deepEqual(t.events.map((e) => e.name), ['hint']);
});

test('round-2 证言「证人退场」:finished 不 passed 时收起作答区、回判定行', () => {
  assert.match(read('pages/playkit/components/playkit-testimony/index.wxml'), /<block wx:if="\{\{!k\.passed && !k\.finished\}\}">/);
  const t = mount('testimony', TESTIMONY);
  t.set(Object.assign({}, TESTIMONY, { attempts: 4, restarts: 2, finished: true, withdrawn: true, lastFeedback: '证人不肯再开口了，先去别处找找线索' }));
  assert.equal(t.data.gres && t.data.gres.ok, false);
  assert.match(t.data.gres.t, /不肯再开口/);
  assert.equal(t._ready(), false, '收摊后不再交');
});

test('round-2 断网 / 失败放开:推理 kit 也进 retryableKitSubmit 同一张表(按玩法类型)', () => {
  const { retryableKitSubmit } = require('../../pages/play/utils/playkit-view.js');
  assert.equal(retryableKitSubmit('SUBMIT_CASEBOOK', { type: 'casebook' }), true);
  assert.equal(retryableKitSubmit('SUBMIT_CASEBOOK', { type: 'casebook', finished: true }), false);
  assert.equal(retryableKitSubmit('SUBMIT_CASEBOOK', { type: 'qa' }), false, '别的玩法类型不误放');
  assert.equal(retryableKitSubmit('PRESS_TESTIMONY', { type: 'testimony' }), true);
  assert.equal(retryableKitSubmit('SUBMIT_TESTIMONY', { type: 'testimony', passed: true }), false);
  assert.equal(retryableKitSubmit('SUBMIT_STREET_SEQ', { type: 'streetseq' }), true);
});
