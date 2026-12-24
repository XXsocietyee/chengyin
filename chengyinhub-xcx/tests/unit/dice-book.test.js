'use strict';
// 护照要的数、得到的、路线卡图：没读到的键不出，不补 0；只读这一局
const test = require('node:test'), assert = require('node:assert/strict');
const { sumOf, gotOf, rewardsOf, cardOf } = require('../../pages/play/utils/dice-book.js');

const page = (over, data) => ({
  data: { topicId: 1, allDone: false, nodes: [], themeBag: null, ...data },
  _reviewOrderedNodes() { return this.data.nodes; }, _reviewDistanceKm: () => 2.4, _runElapsedSeconds: () => 3570, _puzzlePersonalBest: 88, ...over,
});

test('这一局的数：有的给数字，没读到的键不出', () => {
  const nodes = [{ nodeId: 1, done: true, puzzleScore: 30 }];
  const all = sumOf(page({}, { nodes }), { stat: { hp: 3, sta: 0, luck: 2 } });
  assert.deepEqual([all.km, all.minutes, all.best, all.hp, all.stamina, all.luck], [2.4, 60, 88, 3, 0, 2], '体力真的是 0 要给 0');
  const none = sumOf(page({ _reviewDistanceKm: () => 0, _runElapsedSeconds: () => 0, _puzzlePersonalBest: 0 }), {});
  assert.deepEqual(none, {});
  assert.ok(!('steps' in all), '步数没有接口');
});

test('奖励：券和东西分开，勋章归徽章那一格，探索值不算；没走完那站的不给', () => {
  assert.deepEqual(rewardsOf([
    { reward: '到店券:一杯热茶 · 勋章:失物 · 探索值 10', status: 'claimed' },
    { reward: '一张旧车票', status: 'pending', claimableAt: 1 },
    { reward: '还没走到的', status: 'pending' },
    { reward: null, status: 'none' },
    { reward: '探索值 5', status: 'claimed' },
  ]), [{ name: '一杯热茶', kind: 'coupon', taken: true }, { name: '一张旧车票', kind: 'item', taken: false }]);
  assert.deepEqual(rewardsOf(undefined), []);
});

test('徽章：只给这一局拿到的；什么都没有就两格都不出', () => {
  const bag = { contents: [{ kind: 'MEDAL', id: 'm1', name: '失物徽章', image: 'a.png', quantity: 1 }, { kind: 'MEDAL', id: 'm2', name: '没拿到', quantity: 0 }] };
  assert.deepEqual(gotOf(page({}, { themeBag: bag }), null), { badges: [{ name: '失物徽章', image: 'a.png' }] });
  assert.deepEqual(gotOf(page({}), []), {});
});

test('路线卡图：画的时候出错就回空，不抛出来', async () => {
  const p = page({ _routeCardReady: () => Promise.resolve(), _routeCardModel: () => ({}), _routeCardExtras: () => Promise.reject(new Error('断网')) });
  assert.equal(await cardOf(p, {}, ''), '');
  assert.equal(await cardOf(page({ _routeCardReady: () => Promise.resolve(), _routeCardModel() { throw new Error('没有卡'); } }), {}, ''), '', '结局不能被它带倒');
});

test('路线卡图：先等画法下到再要卡的内容；下不到就回空', async () => {
  let ready = false; const seen = [];
  const p = page({ _routeCardReady: () => new Promise((give) => setImmediate(() => { ready = true; give(); })), _routeCardModel() { seen.push(ready); return {}; } });
  await cardOf(p, {}, '');
  assert.deepEqual(seen, [true]);
  assert.equal(await cardOf(page({ _routeCardReady: () => Promise.reject(new Error('断网')) }), {}, ''), '');
});
