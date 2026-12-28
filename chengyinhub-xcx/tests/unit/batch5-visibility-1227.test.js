'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const WXML = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8');
const LEAD_SRC = fs.readFileSync(path.join(ROOT, 'pages/play/utils/dice-lead.js'), 'utf8');

const diceRun = require('../../pages/play/utils/dice-run.js');
const diceLead = require('../../pages/play/utils/dice-lead.js');
const diceUpgrades = require('../../pages/play/utils/dice-upgrades.js');
const cast = require('../../pages/play/utils/cast-play.js');

function setByPath(obj, k, v) {
  const parts = String(k).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = v;
}

function evalExpr(expr, data) {
  const fn = new Function('data', `with (data) { return (${expr}); }`);
  return fn(data);
}

test('Batch 5 #1: lostScene (#lost-*) renders visibly from _diceShowLostScene, grants item only when seen === true', () => {
  const m = WXML.match(/<view wx:if="\{\{([^}]*lostScene[^}]*)\}\}"[^>]*id="lost-scene"[^>]*>([\s\S]*?)<\/view>\s*<view wx:if="\{\{!carol && dice\.lastLine\}\}"/);
  assert.ok(m, 'WXML must contain #lost-scene guarded by lostScene.show');
  const guardExpr = m[1];
  const body = m[2];
  assert.match(guardExpr, /!carol\s*&&\s*dice\.lostScene\s*&&\s*dice\.lostScene\.show/);
  assert.match(body, /wx:for="\{\{dice\.lostLines\}\}"/);
  assert.match(body, /id="lost-line-\{\{index\}\}"/);
  assert.match(body, /\{\{item\.text\}\}/);
  assert.match(body, /id="lost-item"[^>]*><text wx:if="\{\{dice\.lostScene\.seen && dice\.lostScene\.bagItem && dice\.lostScene\.bagItem\.name\}\}">获得 \{\{dice\.lostScene\.bagItem\.name\}\}<\/text>/);

  const methods = diceRun.methods(() => Promise.resolve({}), { toast() {} });
  const ctx = {
    data: { carol: false, dice: { on: true } },
    _diceSet(patch) { Object.assign(this.data.dice, patch); },
    _diceLostScene: methods._diceLostScene,
    _diceShowLostScene: methods._diceShowLostScene,
  };
  const item = { id: 'p1', name: '旧车票' };

  // seen: false -> lines visible, item hidden
  ctx._diceShowLostScene({ lines: ['一', '二', '三', '四', '五', '六'], item, seen: false });
  assert.equal(ctx.data.dice.lostScene.show, true);
  assert.equal(ctx.data.dice.lostLines.length, 5);
  assert.equal(Boolean(evalExpr(guardExpr, ctx.data)), true);
  assert.equal(Boolean(evalExpr('dice.lostScene.seen && dice.lostScene.bagItem && dice.lostScene.bagItem.name', ctx.data)), false);

  // carol: true -> hidden
  assert.equal(Boolean(evalExpr(guardExpr, { ...ctx.data, carol: true })), false);

  // seen: true -> item visible
  ctx._diceShowLostScene({ lines: ['一', '二'], item, seen: true });
  assert.equal(Boolean(evalExpr('dice.lostScene.seen && dice.lostScene.bagItem && dice.lostScene.bagItem.name', ctx.data)), true);
});

test('Batch 5 #2: lastLine (#last-*) renders visibly with passport label 阿蓬记得', () => {
  const m = WXML.match(/<view wx:if="\{\{([^}]*dice\.lastLine[^}]*)\}\}"[^>]*id="last-line"[^>]*>([\s\S]*?)<\/view>\s*<view wx:if="\{\{!carol && roadPickupBanner/);
  assert.ok(m, 'WXML must contain #last-line guarded by !carol && dice.lastLine');
  assert.match(m[1], /!carol\s*&&\s*dice\.lastLine/);
  assert.match(m[2], /id="last-line-text"[^>]*>\{\{dice\.lastLine\}\}</);
  assert.match(m[2], /id="last-passport"/);
  assert.match(m[2], /阿蓬记得/);
  assert.match(m[2], /\{\{dice\.lastLine\}\}/);

  const methods = diceRun.methods(() => Promise.resolve({ code: 200, data: {} }), { toast() {} });
  const ctx = {
    data: { carol: false, dice: { on: true, page: { ending: { authorLines: { roadWin: '作者：你赢了' } }, passport: {} } }, nodes: [], topicId: 1, activityId: 0 },
    _runPanels: { run: { sessionId: 's1', phase: 'PLAYING', roadRoll: 'player_win' } },
    _diceStage: { tell() {} },
    _diceKit: { playOf: () => ({ nodes: [] }) },
    _runSessionScope: () => 'scope-1',
    _diceSet(patch) { Object.assign(this.data.dice, patch); },
    setData(patch) { Object.keys(patch).forEach((k) => setByPath(this.data, k, patch[k])); },
    _diceEndingChapter: () => Promise.resolve(null),
    _diceTale: methods._diceTale,
    _diceTell() {},
  };
  ctx._diceTale({ over: true });
  assert.equal(ctx.data.dice.lastLine, '作者：你赢了');
  assert.equal(Boolean(evalExpr(m[1], ctx.data)), true);
  assert.equal(Boolean(evalExpr(m[1], { ...ctx.data, carol: true })), false);
});

test('Batch 5 #3: bag button red badge at line 207 includes !carol && castUnread, leaves Carol unchanged', () => {
  const lines = WXML.split('\n');
  const line207 = lines.find((l) => l.includes('id="storyBag"'));
  const carol = line207.match(/<block wx:if="\{\{carol \|\| !castUnread\}\}"><text class="pbag-n" wx:if="\{\{([^}]+)\}\}" aria-hidden="true">\{\{([^}]+)\}\}<\/text><\/block>/);
  const modern = line207.match(/<text wx:else class="pbag-n" aria-hidden="true">\{\{([^}]+)\}\}<\/text>/);
  assert.ok(carol && modern, 'line 207 must contain both Carol and modern .pbag-n badges');
  assert.equal(carol[1], carol[2]);
  const badge = (d) => (d.carol || !d.castUnread ? evalExpr(carol[2], d) : evalExpr(modern[1], d));

  const base = { themeBag: { counts: { items: 1, clues: 0 } }, carolBag: { used: 0 }, castUnread: 2, carol: false };
  assert.equal(badge(base), 3);
  assert.equal(badge({ ...base, themeBag: { counts: { items: 0, clues: 0 } } }), 2);
  // Carol unchanged
  assert.equal(badge({ ...base, carol: true }), 1);
  assert.equal(badge({ ...base, carol: true, carolBag: { used: 2 } }), 3);
});

test('Batch 5 #4: _castSet hydrates saved conversations and unread counts via _castSyncDialogue on reload and same-cfg call', () => {
  const storage = {};
  const prevWx = global.wx;
  global.wx = {
    getStorageSync: (k) => storage[k],
    setStorageSync: (k, v) => { storage[k] = v; },
    removeStorageSync: (k) => { delete storage[k]; },
  };
  try {
    const cfg = cast.normalizeCast({
      enabled: true,
      cast: [{ id: 'c_a', name: '阿蓬', identity: '领路人', color: '#3D8BFD' }],
    });
    const key = 'cast-dlg:99:7:run_9';
    storage[key] = {
      metIds: ['c_a'],
      unreadEntryIds: ['l_1'],
      unreadIds: ['c_a'],
      castUnread: 1,
      conversations: [{ id: 'l_1', chapterId: '1', chapterName: '第一章', castId: 'c_a', speakerName: '阿蓬', text: '旧对白', read: true }],
    };

    const makePage = () => {
      let syncCalls = 0;
      const p = Object.assign({
        data: { carol: false, topicId: 7, chapter: { id: 1, name: '第一章' }, castUnread: 0, cast: { on: false, cards: [] } },
        _routeState: { sessionId: 'run_9' },
        _cast: null,
        _boundPlayOwner: () => 99,
        setData(patch) { Object.keys(patch).forEach((k) => setByPath(this.data, k, patch[k])); },
      }, cast.methods(() => Promise.resolve({})));
      const origSync = p._castSyncDialogue;
      p._castSyncDialogue = function () { syncCalls += 1; return origSync.call(this); };
      p.syncCalls = () => syncCalls;
      return p;
    };

    // Fresh reload
    const p1 = makePage();
    p1._castSet(cfg);
    assert.equal(p1.syncCalls(), 1);
    assert.equal(p1.data.castUnread, 1);
    assert.equal(p1.data.cast.cards[0].met, true);
    assert.equal(p1.data.cast.cards[0].unread, true);
    assert.equal(p1._castDialogueLog.length, 1);

    // Same-cfg repeat call also hydrates via _castSyncDialogue
    p1._castDlgKey = '';
    p1._castDialogueLog = null;
    p1.data.castUnread = 0;
    p1._castSet(cfg);
    assert.equal(p1.syncCalls(), 2);
    assert.equal(p1.data.castUnread, 1);
  } finally {
    global.wx = prevWx;
  }
});

test('Batch 5 #5: dice-lead pickup tap uses roadPickupBanner (900ms fly / 2200ms clear) with NO wx.showToast', () => {
  assert.ok(!/wx\.showToast/.test(LEAD_SRC), 'dice-lead.js must not call wx.showToast');
  const m = WXML.match(/<view wx:if="\{\{([^}]*roadPickupBanner[^}]*)\}\}"[^>]*id="road-pickup-banner"[^>]*>([\s\S]*?)<\/view>/);
  assert.ok(m, 'WXML must contain #road-pickup-banner');
  assert.match(m[1], /!carol\s*&&\s*roadPickupBanner\s*&&\s*roadPickupBanner\.text/);
  assert.match(m[2], /\{\{roadPickupBanner\.text\}\}/);

  const timers = [];
  const prevSetTimeout = global.setTimeout;
  const prevClearTimeout = global.clearTimeout;
  global.setTimeout = (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; };
  global.clearTimeout = () => {};
  try {
    let pickupState = {};
    const page = Object.assign({
      data: {
        carol: false,
        dice: { on: true, look: 'paper', pal: 'default' },
        chapter: { id: 1 },
        nodes: [{ nodeId: 1, chapterId: 1, name: '站1', address: '路1', lat: 31.2, lng: 121.4, done: false, roadPickup: { id: 'it-1', name: '松果' } }],
        gpsOk: true,
        roadPickupBanner: null,
      },
      _loc: { latitude: 31.2, longitude: 121.4, accuracy: 5, capturedAt: Date.now() },
      _diceSet(patch) { Object.assign(this.data.dice, patch); },
      setData(patch) { Object.keys(patch).forEach((k) => setByPath(this.data, k, patch[k])); },
      _diceLeadProgress: diceUpgrades.leadProgress,
      _diceRoadPickup(ev) { pickupState = diceUpgrades.roadPickupState(pickupState, ev); return pickupState; },
    }, diceLead.methods);

    // 12-27 业主 E03，网页定稿 stops 的 fly、gain：到站不出提示，点击后飞包并显示数字。
    page.data.chapterFull = true;
    page._leadLay();
    const item = page.data.nodes[0].roadPickup;
    assert.equal(page.data.roadPickupBanner, null);
    assert.deepEqual(page.data.dice.leads[1].carrying, item);
    assert.equal(Boolean(evalExpr(m[1], page.data)), false);
    const start = timers.length;
    page._leadAct({ currentTarget: { dataset: { nodeid: 1, ch: 1, pickup: item.id } } });
    const flight = { text: '获得 ' + item.name, image: '', flying: true, badgeDelta: 1 };
    assert.deepEqual(page.data.roadPickupBanner, flight);
    assert.deepEqual(page.data.themeBag.items.map(i => i.id), [item.id]);
    assert.equal(Boolean(evalExpr(m[1], page.data)), true);
    assert.equal(Boolean(evalExpr(m[1], { ...page.data, carol: true })), false);

    const flyTimer = timers.slice(start).find((t) => t.ms === 900);
    const clearTimer = timers.slice(start).find((t) => t.ms === 2200);
    assert.ok(flyTimer, 'should schedule 900ms fly end timer');
    assert.ok(clearTimer, 'should schedule 2200ms banner clear timer');

    flyTimer.fn();
    assert.deepEqual(page.data.roadPickupBanner, { ...flight, flying: false });
    clearTimer.fn();
    assert.equal(page.data.roadPickupBanner, null);
    assert.equal(Boolean(evalExpr(m[1], page.data)), false);
  } finally {
    global.setTimeout = prevSetTimeout;
    global.clearTimeout = prevClearTimeout;
  }
});

test('Batch 5 #6: _diceOpenStuckHint opens author hint via openHelpPanel when hasHint is true', () => {
  const methods = diceRun.methods(() => Promise.resolve({}), { toast() {} });
  let helpOpened = 0;
  const ctx = Object.assign({
    data: { dice: { on: true } },
    _stuckState: null,
    openHelpPanel() { helpOpened += 1; },
  }, methods);

  // No hint -> does nothing
  ctx._diceStuckArm(false);
  assert.equal(ctx._diceOpenStuckHint(), false);
  assert.equal(helpOpened, 0);

  // Has hint -> onDicePet hint tap clears state and calls openHelpPanel
  ctx._diceStuckArm(true);
  ctx.onDicePet({ type: 'tap', currentTarget: { dataset: { do: 'hint' } } });
  assert.equal(helpOpened, 1);
  assert.equal(ctx._stuckState, null);
});
