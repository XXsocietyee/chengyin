'use strict';
require('../helpers/loaded-acts.js');
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

global.wx = global.wx || {};
Object.assign(global.wx, {
  showToast: () => {},
  vibrateShort: () => {},
});

const bag = require('../../pages/play/utils/theme-backpack.js');
const diceUpgrades = require('../../pages/play/utils/dice-upgrades.js');

const ROOT = path.resolve(__dirname, '../..');
const BASE_TABS = [
  { key: 'items', label: '物品' },
  { key: 'clues', label: '线索' },
  { key: 'game', label: '任务' },
];

function mkPage(dataOverride) {
  const p = Object.assign({
    data: Object.assign({}, bag.data, {
      themeBag: Object.assign({}, bag.data.themeBag, { items: [], pendingRows: [], actionRows: [], planRows: [], tradeTargets: [], tradeRows: [] }),
      isMock: true,
      carol: false,
      castUnread: 0,
    }, dataOverride || {}),
    setData(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k.indexOf('.') >= 0) {
          const parts = k.split('.');
          let cur = this.data;
          for (let i = 0; i < parts.length - 1; i++) {
            cur[parts[i]] = Object.assign({}, cur[parts[i]]);
            cur = cur[parts[i]];
          }
          cur[parts[parts.length - 1]] = v;
        } else {
          this.data[k] = v;
        }
      }
    },
    refreshThemeBackpack() { return Promise.resolve(true); },
  }, bag.methods(() => Promise.resolve({})));
  return p;
}

test('#1 initial themeBagTabs matches exact original 3-tab baseline', () => {
  assert.deepEqual(bag.data.themeBagTabs, BASE_TABS);
});

test('#1 Carol themeBagTabs and openThemeBackpack match exact 3-tab baseline', () => {
  const p = mkPage({
    carol: true,
    castUnread: 3,
    cast: { on: true, cards: [{ id: 'c_1', name: '林雾' }] },
  });
  assert.deepEqual(p.bagTabsFor(), BASE_TABS);
  p.openThemeBackpack();
  assert.deepEqual(p.data.themeBagTabs, BASE_TABS);
  assert.equal(p.data.themeBackpackOpen, true);
  assert.equal(p.data.themeBackpackTab, 'items');
  p.changeThemeBackpackTab({ currentTarget: { dataset: { key: 'cast' } } });
  assert.equal(p.data.themeBackpackTab, 'items');

  const tbWxml = fs.readFileSync(path.join(ROOT, 'pages/play/theme-backpack.wxml'), 'utf8');
  assert.match(tbWxml, /slot="cast"\s+wx:if="\{\{!carol && cast\.on && cast\.cards && cast\.cards\[0\]\}\}"/);
});

test('#1 non-Carol only gets cast tab when cast.on and cards.length > 0', () => {
  const noCast = mkPage({ castUnread: 2, cast: null });
  noCast.openThemeBackpack();
  assert.deepEqual(noCast.data.themeBagTabs, BASE_TABS);
  assert.equal(noCast.data.themeBackpackTab, 'items');

  const emptyCast = mkPage({ castUnread: 2, cast: { on: true, cards: [] } });
  emptyCast.openThemeBackpack();
  assert.deepEqual(emptyCast.data.themeBagTabs, BASE_TABS);
  assert.equal(emptyCast.data.themeBackpackTab, 'items');

  const withCast = mkPage({ castUnread: 2, cast: { on: true, cards: [{ id: 'c_1', name: '林雾' }] } });
  withCast.openThemeBackpack();
  assert.deepEqual(withCast.data.themeBagTabs, BASE_TABS.concat([{ key: 'cast', label: '角色', unread: true }]));
  assert.equal(withCast.data.themeBackpackTab, 'cast');
});

test('#3 addPickupSurprise writes page data, skips Carol, and deduplicates with E4 roadPickupState', () => {
  const carol = mkPage({ carol: true });
  assert.equal(carol.addPickupSurprise({ id: 'p_carol', name: '铃铛' }, { rng: () => 0.1 }), null);
  assert.equal(carol.data.pickupSurprise, undefined);
  assert.equal(carol._storyPickedIds, undefined);

  const p = mkPage();
  const res = p.addPickupSurprise({ id: 'p_1', name: '旧钥匙' }, { rng: () => 0.1 });
  assert.ok(res && res.surpriseLine);
  assert.equal(p.data.pickupSurprise.surpriseLine, res.surpriseLine);
  assert.equal(p.data.themeBag.items.some((x) => x.id === 'p_1'), true);
  assert.deepEqual(p._storyPickedIds, ['p_1']);
  assert.deepEqual(p._roadPickupState.storyPickedIds, ['p_1']);

  // Duplicate via G is blocked
  assert.equal(p.addPickupSurprise({ id: 'p_1', name: '旧钥匙' }, { rng: () => 0.9 }), null);

  // Duplicate via E4 roadPickupState is also blocked
  const e4Dig = diceUpgrades.roadPickupState(p._roadPickupState, { type: 'dig', item: { id: 'p_1', name: '旧钥匙' } });
  assert.equal(e4Dig.carrying, null);

  // E4-owned item (carrying / bag / storyPickedIds) cannot be re-granted by G
  const p2 = mkPage();
  p2._roadPickupState = diceUpgrades.roadPickupState({}, { type: 'dig', item: { id: 'e4_1', name: '松果' } });
  assert.equal(p2.addPickupSurprise({ id: 'e4_1', name: '松果' }), null);
  assert.equal(p2.data.pickupSurprise, undefined);

  p2._roadPickupState = diceUpgrades.roadPickupState(p2._roadPickupState, { type: 'arrive' });
  assert.equal(p2.addPickupSurprise({ id: 'e4_1', name: '松果' }), null);
  assert.equal(p2.data.pickupSurprise, undefined);
});

test('#3 _showGains triggers addPickupSurprise for story-triggered pickups', () => {
  const p = mkPage();
  const prev = { items: [], pendingRows: [] };
  const next = { items: [{ id: 'sg_1', name: '铜哨', storyPickup: true, effectText: '线索小物' }], pendingRows: [] };
  const cards = bag.gainCards(prev, next);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].storyPickup, true);

  p._showGains(cards);
  assert.ok(p.data.pickupSurprise);
  assert.equal(p.data.pickupSurprise.item.id, 'sg_1');
  assert.equal(p.data.pReward, undefined);
  assert.deepEqual(p._storyPickedIds, ['sg_1']);
});
