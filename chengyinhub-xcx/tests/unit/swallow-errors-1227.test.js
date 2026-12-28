'use strict';
// 结局没拿到、章末「继续」没走成：都要能再来一次
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const diceRun = require(path.join(ROOT, 'pages/play/utils/dice-run.js'));
const diceSeat = require(path.join(ROOT, 'pages/play/utils/dice-seat.js'));

const tick = () => new Promise((r) => setTimeout(r, 15));

test('1. dice-run.js: _diceEndAsk 请求失败不锁死缓存、可重试，提前取失败时不弹窗', async () => {
  let calls = 0;
  let endingChapterCalled = 0;
  const req = (url) => {
    assert.equal(url, '/api/play/journey/ending');
    calls += 1;
    if (calls === 1) return Promise.reject(new Error('network down'));
    return Promise.resolve({ code: 200, data: { chapter: { id: 9, blocks: [] } } });
  };
  const m = diceRun.methods(req, { toast() {} });
  const page = Object.assign({
    data: { topicId: 4, activityId: 0, order: 'dice', carol: false, dice: { on: true, page: {} }, quiz: {} },
    _playDisposed: false,
    _runSessionScope: () => 's1',
    _sessionKey: () => 's1',
    _boundPlayOwner: () => 'u1',
    _routeState: { sessionId: 10 },
    _diceSet(patch) { Object.assign(this.data.dice, patch); },
    _diceOwnBack() {},
    _taleHold() {},
    _taleRun() {},
    _taleLet() {},
    _flyHold() {},
    _quizAgain() {},
    _quizFold() {},
    _diceStage: { data: { run: {}, notice: '' } },
    _dice: { view() {} }, setData() {},
  }, m);

  // 包一层观察是否触发结局兜底流程
  const origEnding = page._diceEndingChapter.bind(page);
  page._diceEndingChapter = function () {
    endingChapterCalled += 1;
    return origEnding();
  };

  // 第一次经 onDiceView 触发 _diceEndAsk，请求 reject
  page.onDiceView({ detail: { scene: 'ending', step: 'solo' } });
  await tick();
  assert.equal(calls, 1, '第一次应发出结局请求');
  assert.equal(page._diceEnding.job, null, '请求失败后不得把失败结果锁死在 ctx.job 里');

  // 重试应能再次真正发起请求并拿到结局
  const res = await page._diceEndAsk();
  assert.equal(calls, 2, '失败后再次 _diceEndAsk 必须重新请求');
  assert.equal(res && res.code, 200);
  assert.equal(endingChapterCalled, 0, '提前取失败时画面还在演，不能弹「没连上」');
});

test('2. dice-seat.js: _goRun 先置 ran=true 后 continueChapterStory 失败，停在可重试，再点只多发一次', async () => {
  let attempts = 0;
  const page = Object.assign({
    data: {
      dice: { on: true, going: null, beat: 0 },
      nodes: [{ nodeId: 7, done: false }],
      nextNode: { nodeId: 7 },
      reducedMotion: false,
      netOff: false,
    },
    _playDisposed: false,
    _themeHidden: false,
    _acts: {},
    _diceSet(patch) { Object.assign(this.data.dice, patch); },
    continueChapterStory() {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error('continue failed'));
      return Promise.resolve('ok');
    },
  }, diceSeat.methods);

  assert.equal(page.goStop(7), true);
  await tick();
  assert.equal(attempts, 1);
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(attempts, 1, '失败后不能自己反复重发');
  assert.equal(page._going.state, 'late', '失败后应切到可重试状态 late');

  // 清理自动轮询后，玩家再点必须能重新触发
  assert.equal(page.goStop(7), true, '失败后再次点击 goStop 必须接住');
  await tick();
  assert.equal(attempts, 2, '第二次点击必须重新调用 continueChapterStory');
  page._goEnd();
});

test('3. dice-run.js: 旧的 _diceEndAsk 请求回来不能清掉新请求的定时器', async () => {
  const realSetTimeout = global.setTimeout;
  const realClearTimeout = global.clearTimeout;
  const clearedIds = [];
  const createdTimers = [];
  const resolvers = [];
  let nextId = 1000;

  global.setTimeout = (fn, ms, ...args) => {
    if (ms === 20000) {
      const id = nextId++;
      createdTimers.push(id);
      return id;
    }
    return realSetTimeout(fn, ms, ...args);
  };
  global.clearTimeout = (id) => {
    if (id >= 1000) {
      clearedIds.push(id);
      return;
    }
    return realClearTimeout(id);
  };

  try {
    const req = () => new Promise((resolve) => { resolvers.push(resolve); });
    const m = diceRun.methods(req, { toast() {} });
    const page = Object.assign({
      data: { topicId: 4, activityId: 0, order: 'dice', carol: false, dice: { on: true, page: {} }, quiz: {} },
      _playDisposed: false,
      _runSessionScope: () => 's1',
      _sessionKey: () => 's1',
      _boundPlayOwner: () => 'u1',
      _routeState: { sessionId: 10 },
      _diceStage: { data: { run: {}, notice: '' } },
      _dice: { view() {} },
    }, m);

    // 发出第一次请求（timer 1000），暂不返回
    const p1 = page._diceEndAsk();
    assert.equal(createdTimers.length, 1);
    const t1 = createdTimers[0];

    // 模拟玩家点「再试一次」清掉 job 后发起第二次请求（timer 1001）
    page._diceEnding.job = null;
    const p2 = page._diceEndAsk();
    assert.equal(createdTimers.length, 2);
    const t2 = createdTimers[1];

    // 旧请求先回来，只能清自己的 t1，绝不能清掉 t2
    resolvers[0]({ code: 200, data: { chapter: null } });
    await p1;

    assert.ok(clearedIds.includes(t1), '旧请求回来应清掉自己的定时器 t1');
    assert.ok(!clearedIds.includes(t2), '旧请求回来不能清掉新请求的定时器 t2');

    // 新请求回来后才清掉 t2
    resolvers[1]({ code: 200, data: { chapter: null } });
    await p2;
    assert.ok(clearedIds.includes(t2), '新请求回来后应清掉自己的定时器 t2');
  } finally {
    global.setTimeout = realSetTimeout;
    global.clearTimeout = realClearTimeout;
  }
});
