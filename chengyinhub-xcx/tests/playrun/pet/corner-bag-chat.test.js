'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const root = path.resolve(__dirname, '../../..');
const { find, flat } = require('../m7-f/wxml-tree.js');
const rig = require('../m7-f/rig.js');
const { run, item } = require('../m7-f/story.js');
const { itemArtFor } = require('../../../pages/play/utils/item-art.js');
const panel = require('../../../pages/playrun/components/panel-items');
const { countsOf } = require('../../../pages/play/utils/theme-backpack.js');

for (const pet of ['peng', 'douya', 'gudu', 'mashu', 'mian']) {
  test(pet + '：摇球只留球场宠物，回故事恢复角宠，收起偏好不变', async () => {
    const e = createEnv({ root });
    const stage = { data: { d: { 'run-pet': {} } } };
    const i = e.make('pages/playrun/components/run-pet/index', { show: true, pet, mode: 'corner' });
    const c = i.self;
    c.selectOwnerComponent = () => stage;
    const count = cls => i.find(n => String(n.at.class).split(' ').includes(cls)).length;
    i.props({ run: { pet } });
    c.carry('card.webp');
    await e.clock.wait(300);
    const corner = c.box();
    assert.equal(count('rp__fold'), 1);
    assert.ok(c._card);
    for (const tucked of [false, true]) {
      stage.data.d = { 'run-ball': {}, 'run-pet': {} };
      i.props({ data: { tucked } });
      const field = c.box();
      await e.clock.wait(300);
      assert.ok(field.h > corner.h && field.x < corner.x);
      assert.equal(c.tucked(), false);
      assert.equal(count('rp__cv'), 1);
      for (const cls of ['rp__fold', 'rp__hit', 'rp__lit']) assert.equal(count(cls), 0);
      c.carry('');
      stage.data.d = { 'run-pet': {} };
      await e.clock.wait(300);
      assert.equal(c.tucked(), tucked);
      assert.equal(count('rp__hit'), 1);
      assert.equal(count('rp__fold'), tucked ? 0 : 1);
      assert.equal(c._card, null);
    }
    i.destroy();
    assert.deepEqual(e.errors.map(String), []);
  });
}

test('三栏背包：同站零件与加值物品分开，待领不占格，图失败也能查看用途', () => {
  const part = { stop: 2, from: 'part', id: 'crank', name: '摇把', in: 'bag' };
  const items = [item(2, 'tea'), part, { ...part, stop: 3, in: 'wait' }];
  const bag = panel.bag({}, run('走故事', { items }), { nodes: [], art: itemArtFor });
  const p = rig.page({ themeBag: bag, lookClass: 'look--paper look-dice' });
  const c = rig.bagOf(p);
  const pick = cls => find(c.tree(), cls);
  const open = id => c.openItem({ currentTarget: { dataset: { id } } });
  assert.deepEqual([countsOf(bag).items, bag.used, bag.pendingRows.length], [2, 2, 1]);
  assert.equal(pick('pb-pane').length, 3);
  assert.match(flat(pick('pb-row__s')[0]), /第 3 站用/);
  const [tea, crank] = pick('pb-art').map(n => n[1]);
  assert.match(tea.src, /\/items\/tea\.png$/);
  assert.match(crank.src, /\/pic\/p-crank\.webp$/);
  assert.equal(crank.mode, 'aspectFit');
  open('run:2part');
  const detail = pick('pb-det__art')[0][1];
  assert.equal(detail.mode, 'aspectFit');
  assert.equal(detail.src, crank.src);
  const fail = (image, src = image.src) => c[image.binderror]({ currentTarget: { dataset: { id: image['data-id'], src } } });
  fail(detail, 'old.webp');
  assert.equal(pick('pb-det__art').length, 1);
  fail(detail);
  assert.equal(flat(pick('pb-tile')[0]), '摇');
  assert.match(flat(pick('pb-det')[0]), /第 2 站用/);
  assert.deepEqual(pick('pb-sbtn').map(n => n[1]['data-operation']), ['KEEP']);
  c.backToBag();
  assert.equal(pick('pb-art').length, 1);
  fail(tea);
  open('run:2');
  assert.equal(flat(pick('pb-tile')[0]), '凉');
  assert.match(flat(pick('pb-det')[0]), /体力 \+3/);
  assert.ok(bag.items[0].art && bag.items[1].image);
});
