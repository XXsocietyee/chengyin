'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const diceSeat = require('../../pages/play/utils/dice-seat.js');
const chapterSwitch = require('../../pages/play/utils/chapter-switch.js');

test('进出 30 次：_seatReveal 定时器、_seatIO 与 _toneIO 全部归零无泄漏', () => {
  const origSetTimeout = global.setTimeout;
  const origClearTimeout = global.clearTimeout;
  let nextId = 1;
  const liveTimers = new Set();
  const liveObservers = new Set();

  global.setTimeout = (fn) => {
    const id = nextId++;
    liveTimers.add(id);
    return id;
  };
  global.clearTimeout = (id) => {
    liveTimers.delete(id);
  };

  try {
    const seatMethods = diceSeat.methods;
    for (let i = 0; i < 30; i += 1) {
      const page = {
        data: {
          carol: false,
          chapterFull: true,
          modern: true,
          topicId: 100 + i,
          chapter: { id: 10 + i },
          chapterPrior: [{ id: 1 + i }],
          reducedMotion: false,
          dice: { on: true, scene: 'story', seat: { id: 20 + i, see: true } },
        },
        _look: { look: 'paper', palette: 'default' },
        _diceSet() {},
        setData() {},
        createSelectorQuery() { return { select() { return this; }, fields() { return this; }, boundingClientRect() { return this; }, exec() {} }; },
        createIntersectionObserver() {
          const io = {
            relativeToViewport() { return io; },
            relativeTo() { return io; },
            observe() { liveObservers.add(io); return io; },
            disconnect() { liveObservers.delete(io); },
          };
          return io;
        },
      };
      // 模拟挂载 _seatIO + 触发 _seatReveal + 挂载 _toneIO
      page._seatOff = seatMethods._seatOff;
      page._seatSee = seatMethods._seatSee;
      page._seatGate = seatMethods._seatGate;
      page._seatReveal = seatMethods._seatReveal;
      page.data.nodes = [{ nodeId: 20 + i, name: '站' + i, chapterId: 10 + i }];
      page.data.nextNode = { nodeId: 20 + i };
      page.data.chapterParas = [];
      page._quizLaid = null;
      page._chapterTrailNext = null;
      page._chapterReadCursor = null;
      seatMethods._seatLay.call(page);
      seatMethods._seatReveal.call(page, { id: 20 + i, see: true }, true);
      chapterSwitch.watch(page, 844);
      // 模拟离页（_seatOff + chapterSwitch.clear）
      page._playDisposed = true;
      seatMethods._seatOff.call(page, false);
      chapterSwitch.clear(page);
    }
    assert.equal(liveTimers.size, 0, `30 次进出后应无残留定时器（实际=${liveTimers.size}）`);
    assert.equal(liveObservers.size, 0, `30 次进出后应无残留观察器（实际=${liveObservers.size}）`);
  } finally {
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
  }
});
