'use strict';
// 车道 VERDICT 1210 · 4:截图 harness 的判定补丁带上各玩法自己画判定要读的字段,
// PHASES=correct,wrong 拍到的是玩法自己的 ✓ / ✗(VERDICT.md Open 2),原型没有判错的玩法 wrong 不拍。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const h = require('../../scripts/_shot_states.js');

const P = (key, phase) => h.verdictPatch(key, phase, h.kitFor(key));

test('猜图:对 / 错都带 lastPickId(对 = 第一张,错 = 第二张),玩法据此摆 .yes / .no', () => {
  const ids = h.kitFor('pricePair').items.map((i) => i.id);
  assert.equal(P('pricePair', 'correct').lastPickId, ids[0]);
  assert.equal(P('pricePair', 'wrong').lastPickId, ids[1]);
  assert.equal(P('pricePair', 'wrong').passed, false);
});

test('估一估:判对带 tier=HIT + 猜的数 + 答案(玩法的结果行要这三样);判错不交卷、tier 不是 HIT', () => {
  assert.deepEqual((({ submitted, tier, guess, answer }) => ({ submitted, tier, guess, answer }))(P('estimate', 'correct')), { submitted: true, tier: 'HIT', guess: 84, answer: 84 });
  const w = P('estimate', 'wrong');
  assert.equal(w.submitted, false); assert.notEqual(w.tier, 'HIT');
});

test('盲品判对:selectedKey + locked(玩法翻到答案那一步才画);检定:回执已落定,带成败那句', () => {
  const b = P('blindTaste', 'correct');
  assert.equal(b.selectedKey, 'a'); assert.equal(b.locked, true);
  assert.equal(P('blindTaste', 'wrong').selectedKey, undefined);
  const c = P('check', 'correct').receipt, f = P('check', 'wrong').receipt;
  assert.equal(c.settled, true); assert.equal(c.success, true); assert.equal(c.text, '你稳稳翻了过去。');
  assert.equal(f.settled, true); assert.equal(f.success, false); assert.equal(f.text, '脚下一滑，再试一次。');
});

test('逐字猜词判对带 display(原型 DEMO.hangman 答案),判错不带', () => {
  assert.equal(P('hangman', 'correct').display, '霞飞路');
  assert.equal(P('hangman', 'wrong').display, undefined);
});

test('预测「完成」= 服务端记下本人那一项(myOptionKey),玩法据此出「已记下你的预测」', () => {
  assert.equal(P('predict', 'correct').myOptionKey, 'a');
  assert.equal(P('predict', 'wrong'), null);
});

test('指南针 / 摇一摇 / 喊一声:原型只有 api.ok,wrong 不拍(plan 也跳过)', () => {
  for (const k of ['compass', 'shake', 'shout']) {
    assert.ok(h.NO_WRONG.includes(k));
    assert.equal(P(k, 'wrong'), null, k);
    assert.ok(P(k, 'correct'), k);
  }
  const names = h.plan({ MODE: 'games', GAMES: 'compass,pricePair', LOOK: 'paper/yellow' });
  assert.deepEqual(names.sort(), ['games/paper-yellow-compass-correct', 'games/paper-yellow-compass-start',
    'games/paper-yellow-pricePair-correct', 'games/paper-yellow-pricePair-start', 'games/paper-yellow-pricePair-wrong']);
});
