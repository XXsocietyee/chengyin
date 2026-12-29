'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { methods: seatMethods } = require('../../pages/play/utils/dice-seat.js');

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const STOPS = [
  { nodeId: 9003, name: '海关大楼', chapterId: 101, address: '中山东一路13号', lat: 31.2367, lng: 121.4903 },
  { nodeId: 9004, name: '和平饭店', chapterId: 101, address: '南京东路20号', lat: 31.2400, lng: 121.4906 },
  { nodeId: 9005, name: '外白渡桥', chapterId: 101, address: '中山东一路北端', lat: 31.2442, lng: 121.4910 },
  { nodeId: 9006, name: '豫园', chapterId: 101, address: '福佑路168号', lat: 31.2272, lng: 121.4921 },
];

function makePage({ look, stop, box, seatRect, btnRect, stampFly = false, badgeNextHeld = false, carol = false, touching = false, scrollOnTouch = false }) {
  const scrolls = [];
  const timers = [];
  const p = {
    data: {
      carol,
      modern: true,
      chapterFull: true,
      reducedMotion: false,
      diceReview: false,
      badgeNextHeld,
      chapter: { id: 101, title: '第一章 关门以前' },
      lookClass: `play look-dice look--${look}`,
      dice: {
        on: true,
        look,
        scene: 'story',
        edge: { top: 96, bottom: 24 },
        seat: { id: stop.nodeId, name: stop.name, addr: '', map: false, own: false, see: true, sign: '101,0,6', h: Math.round(seatRect.bottom - seatRect.top) },
        cards: {
          [stop.nodeId]: { id: stop.nodeId, ch: 101, name: stop.name, place: true, done: false },
        },
      },
      nodes: [stop],
      nextNode: { nodeId: stop.nodeId, name: stop.name },
    },
    _stampFly: stampFly,
    _storyTouching: touching,
    _storyTouchAt: 100,
    _storyTop: box.scrollTop || 0,
    _playDisposed: false,
    setData(patch, cb) {
      Object.assign(this.data, patch);
      if (cb) cb();
    },
    _storyTo(node, opt) { scrolls.push(opt); node.scrollTo(opt); },
    createSelectorQuery() {
      const sels = [];
      const q = {
        select(sel) { sels.push(sel); return q; },
        fields() { return q; },
        boundingClientRect() { return q; },
        exec(cb) {
          if (scrollOnTouch) p._storyTouchAt = Date.now() + 10;
          const node = { scrollTo(opt) { scrolls.push(opt); } };
          cb([Object.assign({}, box, { node }), seatRect, btnRect]);
        },
      };
      return q;
    },
    ...seatMethods,
  };
  return { p, scrolls, timers };
}

async function flush() {
  await new Promise((r) => setTimeout(r, 120));
}

test('四套外观 × 第 3–6 站：下一站卡顶在 2/3 屏、按钮在屏外时，徽章收完后平滑滚到整张含「已到达」都在屏内', async () => {
  for (const look of LOOKS) {
    for (const stop of STOPS) {
      // 纸本字高更大，前几段把卡顶到 560px（「已到达」在 920px，超出 844px 视口）
      const cardTop = look === 'paper' ? 560 : 520;
      const cardH = 380;
      const { p, scrolls } = makePage({
        look,
        stop,
        box: { top: 0, height: 844, scrollTop: 300 },
        seatRect: { top: cardTop, bottom: cardTop + cardH },
        btnRect: { top: cardTop + cardH - 64, bottom: cardTop + cardH - 16 },
      });
      assert.equal(typeof p._seatReveal, 'function', 'dice-seat 应提供 _seatReveal');
      p._seatReveal(p.data.dice.seat, true);
      await flush();
      assert.ok(scrolls.length >= 1, `${look} 第 ${stop.nodeId} 站（${stop.name}）应触发平滑滚动`);
      const opt = scrolls[scrolls.length - 1];
      assert.equal(opt.animated, true, `${look} 应平滑滚动`);
      // 滚动后卡片底边必须 <= 可视底边（844 - 68 = 776）
      const newBottom = (cardTop + cardH) - (opt.top - 300);
      assert.ok(newBottom <= 776, `${look} ${stop.name} 滚动后底边 ${newBottom} 应 <= 776`);
    }
  }
});

test('徽章还在飞（_stampFly 或 badgeNextHeld）时不抢滚，收完后补滚一次', async () => {
  const { p, scrolls } = makePage({
    look: 'paper',
    stop: STOPS[0],
    box: { top: 0, height: 844, scrollTop: 200 },
    seatRect: { top: 560, bottom: 940 },
    btnRect: { top: 876, bottom: 924 },
    stampFly: true,
  });
  p._seatReveal(p.data.dice.seat, true);
  await flush();
  assert.equal(scrolls.length, 0, '徽章还在飞时不应该滚');

  p._stampFly = false;
  p._seatReveal();
  await flush();
  assert.ok(scrolls.length >= 1, '徽章收完后应补滚让整张卡露出来');
});

test('卡比可视区高时先保证「已到达」按钮可见', async () => {
  const { p, scrolls } = makePage({
    look: 'paper',
    stop: STOPS[0],
    box: { top: 0, height: 667, scrollTop: 100 },
    seatRect: { top: 100, bottom: 820 }, // 720px > 667px 屏高
    btnRect: { top: 752, bottom: 800 },
  });
  p._seatReveal(p.data.dice.seat, true);
  await flush();
  assert.ok(scrolls.length >= 1);
  const opt = scrolls[scrolls.length - 1];
  const newBtnBottom = 800 - (opt.top - 100);
  assert.ok(newBtnBottom <= 599, `按钮底边 ${newBtnBottom} 应落入可视区（<= 599）`);
});

test('玩家手指正在滚、已经滚走、或圣诞颂歌时不动', async () => {
  const t1 = makePage({
    look: 'paper', stop: STOPS[0],
    box: { top: 0, height: 844, scrollTop: 200 },
    seatRect: { top: 560, bottom: 940 }, btnRect: { top: 876, bottom: 924 },
    touching: true,
  });
  t1.p._seatReveal(t1.p.data.dice.seat, true);
  await flush();
  assert.equal(t1.scrolls.length, 0, '手指按着不动');

  const t2 = makePage({
    look: 'paper', stop: STOPS[0],
    box: { top: 0, height: 844, scrollTop: 200 },
    seatRect: { top: 560, bottom: 940 }, btnRect: { top: 876, bottom: 924 },
    scrollOnTouch: true,
  });
  t2.p._seatReveal(t2.p.data.dice.seat, true);
  await flush();
  assert.equal(t2.scrolls.length, 0, '查询途中玩家滚走不动');

  const t3 = makePage({
    look: 'paper', stop: STOPS[0],
    box: { top: 0, height: 844, scrollTop: 200 },
    seatRect: { top: 560, bottom: 940 }, btnRect: { top: 876, bottom: 924 },
    carol: true,
  });
  t3.p._seatReveal(t3.p.data.dice.seat, true);
  await flush();
  assert.equal(t3.scrolls.length, 0, '圣诞颂歌不动');
});
