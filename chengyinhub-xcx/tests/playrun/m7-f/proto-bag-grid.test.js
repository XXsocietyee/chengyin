'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig.js');
const { run, item } = require('./story.js');
const panel = require('../../../pages/playrun/components/panel-items/index.js');

const mount = (props) => rig.mount('pages/playkit/components/proto-bag/index.js', props);
const tap = (bag, id) => bag.openItem({ currentTarget: { dataset: { id } } });

test('普通背包初次排格前可读类数组，排过的空格和筛选结果不回查旧物品', () => {
  const bag = mount({});
  bag.data.bag = { items: { 0: { id: 7 }, 1: { id: 8 } } };
  tap(bag, 7);
  assert.equal(bag.data.detail.id, 7);
  bag.backToBag();
  for (const gridItems of [[], {}, { 0: { id: 8 } }]) {
    bag.setData({ gridItems });
    tap(bag, 7);
    assert.equal(bag.data.detail, null);
  }
  tap(bag, 8);
  assert.equal(bag.data.detail.id, 8);
});

test('同名物品按来源打开，待领不打开，刷新更新详情，移除后重进不复活', () => {
  const page = rig.page();
  const held = item(1, 'cake');
  page._applyBagRun(run('走故事', { items: [held, item(2, 'cake', 'wait')] }), panel);
  page._applyThemeView({ inventoryEnabled: true, contents: [{ kind: 'ITEM', id: 7, name: held.name }] });
  const bag = rig.bagOf(page);
  tap(bag, 'run:2');
  assert.equal(bag.data.detail, null);
  tap(bag, 7);
  assert.equal(bag.data.detail.id, 7);
  bag.backToBag();
  tap(bag, 'run:1');
  assert.equal(bag.data.detail.id, 'run:1');
  bag.setData({ bag: { items: { 0: { id: 'run:1', canUse: false } } } });
  assert.equal(bag.data.detail.canUse, false);
  bag.setData({ show: false, bag: { items: [] } });
  assert.equal(bag.data.detail, null);
  bag.setData({ show: true });
  tap(bag, 'run:1');
  assert.equal(bag.data.detail, null);
});

test('线索、任务和圣诞格子不借用普通物品', () => {
  const bag = mount({ bag: { items: [{ id: 7 }] } });
  for (const tab of ['clues', 'game']) {
    bag.setData({ tab });
    tap(bag, 7);
    assert.equal(bag.data.detail, null);
  }
  bag.setData({ tab: 'items', carol: { bag: [{ id: 8 }] } });
  tap(bag, 7);
  assert.equal(bag.data.detail, null);
  tap(bag, 8);
  assert.equal(bag.data.detail.carol, true);
});
