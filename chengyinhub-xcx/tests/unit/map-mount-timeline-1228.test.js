'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8');

function extractMapOn(marker) {
  const i = wxml.indexOf(marker);
  assert.ok(i > 0, '未找到挂载点: ' + marker);
  const m = /mapOn:(.*?)(?:,busy:|,small:|\}\}")/s.exec(wxml.slice(i));
  assert.ok(m, '未解析到 mapOn: ' + marker);
  return m[1].trim();
}

function evalExpr(expr, scope) {
  return new Function('d', 'with(d){return !!(' + expr + ')}')(scope);
}

const mapOnStopdone = (() => {
  const i = wxml.indexOf(`is="stopCard" wx:elif="{{item.kind === 'stopdone' && modern}}" data="{{subject`);
  assert.ok(i > 0);
  return /mapOn:(.*?)\}\}"/s.exec(wxml.slice(i))[1].trim();
})();
const mapOnGame = extractMapOn(`is="stopCard" wx:if="{{dice.cards[item.nodeId] && !(dice.seat.see && dice.seat.id == item.nodeId)}}"`);
const mapOnLead = extractMapOn(`id="diceLead"`);
const mapOnSeat = extractMapOn(`id="nextSeat"`);
const mapOnMini = extractMapOn(`class="fx-story__compass dc-mini"`);

function baseState(over = {}) {
  return Object.assign({
    modern: true,
    carol: false,
    chapter: { id: 101 },
    item: { nodeId: 7, kind: 'game', done: false },
    dice: {
      on: true, maps: true, veil: false, lock: false,
      mini: null,
      seat: { id: 7, see: true },
      leads: { 101: { id: 7, ch: 101, pin: { lat: 31.23, lng: 121.49 }, covered: false, done: false } },
      cards: { 7: { id: 7, ch: 101, pin: { lat: 31.23, lng: 121.49 }, done: false } },
    },
    mapBusy: false, storyMap: false, chapterGate: {}, advancedPlay: {}, playKit: {},
    sessionToolsOpen: false, themeBackpackOpen: false, quiz: {},
  }, over);
}

test('时间线：答完一站回到故事，dice.seat 先切到下一站而 item.done=true / card.done=false 时，game 行不许闪挂活地图', () => {
  const s = baseState({
    item: { nodeId: 7, kind: 'game', done: true },
    dice: {
      on: true, maps: true, veil: false, lock: false,
      seat: { id: 8, see: true }, // 已切到第 8 站
      leads: {},
      cards: {
        7: { id: 7, ch: 101, pin: { lat: 31.23, lng: 121.49 }, done: false }, // 第 7 站 card.done 还没翻
        8: { id: 8, ch: 101, pin: { lat: 31.24, lng: 121.49 }, done: false },
      },
    },
  });
  assert.equal(evalExpr(mapOnGame, s), false, 'game 行在 item.done=true 时不得闪挂活地图');
});

test('时间线：stopdone 行在 dice.cards[id].done 翻真前不挂活地图（c0e6d40ac 回归保护）', () => {
  const s = baseState({
    item: { nodeId: 7, kind: 'stopdone', done: true },
    dice: { on: true, maps: true, veil: false, lock: false, seat: { id: 8, see: true }, leads: {}, cards: { 7: { done: false } } },
  });
  assert.equal(evalExpr(mapOnStopdone, s), false);
  s.dice.cards[7].done = true;
  assert.equal(evalExpr(mapOnStopdone, s), true);
});

test('时间线：diceLead 已 covered 或 done 时 mapOn 必须为 false', () => {
  const s = baseState();
  assert.equal(evalExpr(mapOnLead, s), true);
  s.dice.leads[101].covered = true;
  assert.equal(evalExpr(mapOnLead, s), false, 'diceLead covered=true 时不应挂活地图');
  s.dice.leads[101].covered = false;
  s.dice.leads[101].done = true;
  assert.equal(evalExpr(mapOnLead, s), false, 'diceLead done=true 时不应挂活地图');
});

test('时间线：fd8091a0e 规矩 — 题目盖上且 mapBusy=true 时，nextSeat 和 dc-mini 保持挂载不撤图', () => {
  const s = baseState({ mapBusy: true, quiz: { show: true }, playKit: { show: true }, advancedPlay: { show: true } });
  assert.equal(evalExpr(mapOnSeat, s), true, 'nextSeat 在 mapBusy=true 时必须保留');
  assert.equal(evalExpr(mapOnMini, s), true, 'dc-mini 在 mapBusy=true 时必须保留');
});

test('时间线：背包开合 / 支线骰子 / 断网 / 换章 8 场景挂载点互斥', () => {
  // 背包打开（mapBusy=false）：所有活地图均关闭
  const bag = baseState({ themeBackpackOpen: true });
  assert.equal(evalExpr(mapOnSeat, bag), false);
  assert.equal(evalExpr(mapOnLead, bag), false);
  assert.equal(evalExpr(mapOnMini, bag), false);

  // 支线骰子 lock=true（mapBusy=false）：所有活地图均关闭
  const lock = baseState({ dice: Object.assign(baseState().dice, { lock: true }) });
  assert.equal(evalExpr(mapOnSeat, lock), false);
  assert.equal(evalExpr(mapOnLead, lock), false);
  assert.equal(evalExpr(mapOnMini, lock), false);

  // 断网重连/慢网晚到：game 行已 done 时不闪挂
  const late = baseState({
    item: { nodeId: 7, kind: 'game', done: true },
    dice: Object.assign(baseState().dice, { seat: { id: 8, see: true }, cards: { 7: { id: 7, ch: 101, pin: { lat: 31.23, lng: 121.49 }, done: false } } }),
  });
  assert.equal(evalExpr(mapOnGame, late), false);
});
