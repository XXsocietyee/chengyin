'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const playkitView = require('../../pages/play/utils/playkit-view.js');
const diceRun = require('../../pages/play/utils/dice-run.js');
const { createModel: createSortModel } = require('../../pages/playrun/components/q-sorting/model.js');
const { createModel: createMatchModel } = require('../../pages/playrun/components/q-match/engine/model.js');

function loadComponent(rel, wxMock) {
  const abs = path.join(ROOT, rel);
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp };
  let captured = null;
  global.Component = (o) => { captured = o; };
  global.Behavior = (c) => c;
  global.wx = wxMock || { canIUse: () => true, getSystemInfoSync: () => ({ statusBarHeight: 44 }) };
  global.getApp = () => ({ getUserID: () => 1, _loginEpoch: 1 });
  try {
    delete require.cache[require.resolve(abs)];
    require(abs);
  } finally {
    global.Component = prev.Component;
    global.Behavior = prev.Behavior;
    global.wx = prev.wx;
    global.getApp = prev.getApp;
  }
  assert.ok(captured, rel + ' 必须导出 Component');
  return captured;
}

// --- (a) Batch 3 #4 & #5: server response -> playkit-view -> play-fly -> cy-playkit -> cy-play-stage ---
test('Batch3 #4/#5: outcomeRules / couponIssued / medal end-to-end with pass/fail CSS', () => {
  const serverView = {
    sessionId: 901,
    version: 3,
    present: 'fullscreen',
    outcomeRules: {
      pass: { reply: '基础通关文案', images: ['https://img/a.jpg', 'https://img/b.jpg', 'https://img/c.jpg', 'https://img/d.jpg'] },
      fail: { reply: '差一点就过了' },
    },
    after: { reply: 'after.reply 优先展示' },
    couponIssued: true,
    medal: [
      { rank: 1, name: '金章', img: 'https://img/1.png' },
      { rank: 4, name: '第四名不展示', img: 'https://img/4.png' },
    ],
    playKit: {
      qa: { enabled: true, mode: 'PICK', title: '选一个', options: [{ id: 'a', label: 'A' }] },
    },
  };

  // 1. playkit-view forwards outcomeRules / couponIssued / medal / after
  const kit = playkitView.pickPlayKit(serverView);
  assert.ok(kit);
  assert.deepEqual(kit.outcomeRules, serverView.outcomeRules);
  assert.equal(kit.couponIssued, true);
  assert.deepEqual(kit.medal, serverView.medal);
  assert.deepEqual(kit.after, serverView.after);

  // Non-boolean couponIssued must NOT become true
  const nonBoolKit = playkitView.pickPlayKit({ ...serverView, couponIssued: 'true' });
  assert.equal(nonBoolKit.couponIssued, undefined);

  // 2. play-fly keeps outcomeRules out of NOT_KIT false-positive kit counting
  const flySrc = read('pages/play/utils/play-fly.js');
  assert.match(flySrc, /NOT_KIT\s*=\s*\[[^\]]*'outcomeRules'[^\]]*\]/);

  // 3. cy-playkit -> cy-play-stage end-to-end
  const playkitComp = loadComponent('pages/playkit/components/playkit/index.js');
  const stageComp = loadComponent('pages/playkit/components/play-stage/index.js');

  const stageVm = Object.assign({
    data: Object.assign({}, JSON.parse(JSON.stringify(stageComp.data)), { show: true, verdict: 'win', reducedMotion: true }),
    setData(p) {
      Object.assign(this.data, p);
      stageComp.observers['show, verdict, outcomeRules, couponIssued, medal'].call(
        this,
        this.data.show,
        this.data.verdict,
        this.data.outcomeRules,
        this.data.couponIssued,
        this.data.medal,
      );
    },
    triggerEvent() {},
    selectOwnerComponent: () => null,
  }, stageComp.methods);

  const playkitVm = Object.assign({
    data: { show: true, kit },
    _pkStage: stageVm,
    setData(p) { Object.assign(this.data, p); },
  }, playkitComp.methods);

  playkitVm._syncOutcome(true, kit);
  assert.equal(stageVm.data.outcomeCard.kind, 'pass');
  assert.equal(stageVm.data.outcomeCard.reply, 'after.reply 优先展示');
  assert.equal(stageVm.data.outcomeCard.images.length, 3);
  assert.equal(stageVm.data.outcomeCard.couponIssued, true);
  assert.equal(stageVm.data.outcomeCard.couponText, '已放进卡包');
  assert.deepEqual(stageVm.data.outcomeCard.medals.map((m) => m.rank), [1]);

  // Fail verdict omits coupon & medals
  stageVm.setData({ verdict: 'fail' });
  assert.equal(stageVm.data.outcomeCard.kind, 'fail');
  assert.equal(stageVm.data.outcomeCard.reply, '差一点就过了');
  assert.equal(stageVm.data.outcomeCard.couponIssued, false);
  assert.equal(stageVm.data.outcomeCard.medals.length, 0);

  // 4. CSS includes .st__outcome--pass and .st__outcome--fail
  const wxss = read('pages/playkit/components/play-stage/index.wxss');
  assert.match(wxss, /\.st__outcome--pass\s*\{[^}]*border:/);
  assert.match(wxss, /\.st__outcome--fail\s*\{[^}]*border:/);
});

// --- (b) E5 caller: dice-run onDiceRun triggers _diceShowLostScene on dice loss ---
test('E5 caller: onDiceRun invokes _diceShowLostScene on dice loss and deduplicates', () => {
  const m = diceRun.methods(() => Promise.resolve({}), { toast() {} });
  const shown = [];
  const ctx = {
    data: { dice: { on: true, page: { hpName: 'HP' } }, themeBag: { names: { hp: 'HP' } }, chapterFull: false },
    _routeState: { sessionId: 's1' },
    _diceSet(patch) { Object.assign(this.data.dice, patch); },
    _diceLostScene: m._diceLostScene,
    _diceShowLostScene(raw) {
      shown.push(raw);
      return m._diceShowLostScene.call(this, raw);
    },
    _dicePanels() {},
    _taleRun() {},
  };

  // Win run does not trigger lost scene
  m.onDiceRun.call(ctx, { detail: { run: { sessionId: 's1', stateVersion: 1, roadRoll: 'player_win' } } });
  assert.equal(shown.length, 0);

  // Loss via roadRoll === 'pet_win' triggers _diceShowLostScene
  const lostRun = {
    sessionId: 's1',
    stateVersion: 2,
    roadRoll: 'pet_win',
    lostScene: { lines: ['一', '二', '三', '四', '五', '六'], item: { id: 'i1', name: '信物' }, seen: false },
  };
  m.onDiceRun.call(ctx, { detail: { run: lostRun } });
  assert.equal(shown.length, 1);
  assert.equal(ctx.data.dice.lostLines.length, 5);
  assert.equal(ctx.data.dice.lostScene.grantItem, false);

  // Duplicate event with same lostKey does not re-trigger
  m.onDiceRun.call(ctx, { detail: { run: lostRun } });
  assert.equal(shown.length, 1);

  // Loss via mid.final && mid.ok === false triggers _diceShowLostScene
  m.onDiceRun.call(ctx, {
    detail: {
      run: {
        sessionId: 's1',
        stateVersion: 3,
        mid: { final: true, ok: false },
        lostLines: ['输了一局'],
        lostItem: { id: 'i2', name: '徽章' },
        lostSceneSeen: true,
      },
    },
  });
  assert.equal(shown.length, 2);
  assert.equal(ctx.data.dice.lostScene.grantItem, true);
  assert.deepEqual(ctx.data.dice.lostScene.bagItem, { id: 'i2', name: '徽章' });
});

// --- (c) Batch 3 #6: multi-round q-sorting & multi-pair q-match (tests ONLY) ---
test('Batch3 #6 q-sorting: modern multi-round judges on single confirm, round 2 does NOT auto-submit', () => {
  const answers = [];
  let t = 0;
  const bins = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }];
  const items = [
    { id: 'i1', label: '一' },
    { id: 'i2', label: '二' },
    { id: 'i3', label: '三' },
  ];
  const m = createSortModel({
    data: { modern: true, step: true, bins, items, done: {} },
    area: { w: 390, h: 844, top: 185, bottom: 786 },
    look: 'paper',
    face: 'x',
    dice: true,
    reduced: true,
    measure: (f, s) => s.length * 16,
    now: () => t,
    emit: (name, d) => { if (name === 'answer') answers.push(d); },
  });
  const go = (sec) => {
    for (let k = Math.round(sec * 60); k > 0; k -= 1) {
      t += 1 / 60;
      m.step(1 / 60, t);
    }
  };
  go(0.5);
  assert.equal(answers.length, 0, '未确认前不得自动提交');
  // In modern mode, tapping items toggles draft sides without auto-submitting
  m.tap(0);
  m.tap(1);
  go(2);
  assert.equal(answers.length, 0, 'modern 模式切边后仍不自动提交');

  // After round 1 ok verdict arrives, round 2 does NOT auto-submit
  m.receive({ seq: 1, ok: true, all: false }, { placement: { i1: 'a' } });
  go(2);
  assert.equal(answers.length, 0, '第 1 轮判对进入第 2 轮后不得自动提交');
});

test('Batch3 #6 q-match: draft single confirm judges sequentially, stops at first error, max 1 heart lost', () => {
  const answers = [];
  const matchComp = loadComponent('pages/playrun/components/q-match/index.js', {
    checkIsOpenAccessibility: () => {},
  });

  // Model level: draft mode holds all pairs until submit()
  const model = createMatchModel({
    mat: 'paper',
    N: 3,
    SN: 3,
    H: 100,
    xs: 180,
    sw: 326,
    y: 40,
    step: 'draft',
    reduced: true,
    bite: (k, i) => answers.push([k, i]),
    all: (p) => answers.push(p),
    kick() {},
    feel() {},
    count() {},
    moved() {},
    settle() {},
  });

  // Put 3 pairs in wait state without sending
  model.restore({ pairs: [], slots: [0, 1, 2], wait: [[0, 0, false], [1, 1, false], [2, 2, false]] });
  assert.equal(answers.length, 0, 'draft 模式摆满前不自动提交');

  // First confirm sends only the earliest pair (sequential judging)
  model.submit('draft');
  assert.deepEqual(answers, [[0, 0]], '单次确认只发第一对');

  // Component level: on ok & !all, modern mode calls submit() for the next pair; on error, stops immediately (max 1 heart)
  let submitCalls = 0;
  const vm = Object.assign({
    data: {
      data: {
        modern: true,
        step: true,
        left: [{ id: 'l1', label: 'L1' }, { id: 'l2', label: 'L2' }],
        right: [{ id: 'r1', label: 'R1' }, { id: 'r2', label: 'R2' }],
        done: { pairs: [] },
      },
    },
    seen: { seq: 0, fail: 0 },
    r: {
      m: {
        g: { R: [{ k: 0, t: 1, sent: true, tv: 0, off: 0, s: { i: 0 } }, { k: 1, t: 2, sent: false, tv: 0, off: 0, s: { i: 1 } }] },
        receive() {},
      },
    },
    pairs: () => [],
    triggerEvent() {},
  }, matchComp.methods);
  vm.submit = () => { submitCalls += 1; };

  // Pair 1 wrong -> MUST stop, must NOT call submit() again (max 1 heart lost per confirm)
  vm.hear({ seq: 1, ok: false, all: false, wrong: ['l1'] });
  assert.equal(submitCalls, 0, '遇到首个错误必须立即停止，不继续提交后续配对');

  // Pair 1 ok & !all -> modern mode advances sequentially to next pair
  vm.data.data.done.pairs = [['l1', 'r1']];
  vm.hear({ seq: 2, ok: true, all: false });
  assert.equal(submitCalls, 1, '第 1 对判对后才顺序提交下一对');
});
