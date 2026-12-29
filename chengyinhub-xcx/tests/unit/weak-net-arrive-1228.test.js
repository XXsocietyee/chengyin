'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const diceSeat = require('../../pages/play/utils/dice-seat.js');

function makePage({ arrive, netOff = false }) {
  let calls = 0;
  const page = {
    data: {
      modern: true,
      netOff,
      reducedMotion: false,
      nodes: [{ nodeId: 5, name: '终点', done: false }],
      nextNode: { nodeId: 5 },
      dice: { on: true, scene: 'story', going: null, cards: { 5: { place: true } } },
      act: {},
    },
    _acts: {},
    _diceSet(p) { Object.assign(this.data.dice, p); },
    continueChapterStory() { calls += 1; return arrive(); },
    selectComponent() { return null; },
  };
  Object.assign(page, diceSeat.methods);
  return { page, calls: () => calls };
}

test('弱网慢 3 秒：按钮显示等待且连点不重复提交', async () => {
  let resolveArrive;
  const pending = new Promise((r) => { resolveArrive = r; });
  const { page, calls } = makePage({ arrive: () => pending });
  try {
    assert.equal(page.goStop(5), true);
    assert.equal(page.data.dice.going.state, 'sent');
    assert.equal(page.goStop(5), false, '在途期间连点必须拦住');
    assert.equal(calls(), 1, '不能重复发起到站请求');
  } finally {
    resolveArrive();
    page._goEnd();
  }
});

test('弱网失败：切到 late（可重试），再点只补发一次', async () => {
  let attempt = 0;
  const { page, calls } = makePage({
    arrive: () => {
      attempt += 1;
      return attempt === 1 ? Promise.reject(new Error('network fail')) : Promise.resolve();
    },
  });
  try {
    assert.equal(page.goStop(5), true);
    await new Promise((r) => setImmediate(r));
    page._going.at -= 10000; // 模拟等待结束
    page._goLook(page._going);
    assert.equal(page.data.dice.going.state, 'late', '失败后应进入 late 显示「再试一次」');
    assert.equal(page.goStop(5), true, 'late 状态允许重试');
    assert.equal(calls(), 2, '重试只多发一次');
  } finally {
    page._goEnd();
  }
});

test('断网标记 netOff：非在途立即进入 late 可重试，不重复提交', async () => {
  const { page, calls } = makePage({ arrive: () => Promise.resolve(), netOff: true });
  try {
    assert.equal(page.goStop(5), true);
    page._going.at -= 10000;
    page._goLook(page._going);
    assert.equal(page.data.dice.going.state, 'late', '断网后非在途应进入 late');
    assert.equal(calls(), 1);
  } finally {
    page._goEnd();
  }
});
