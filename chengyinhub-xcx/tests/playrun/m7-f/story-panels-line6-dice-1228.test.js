'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig');
const { tree, find, flat } = require('./wxml-tree');
const hud = require('../m7-g/rig');
const cast = require('../../../pages/play/utils/cast-play');
const moments = require('../../../pages/play/utils/cast-moments');
const panel = require('../../../pages/playrun/components/panel-run');

const item = { id: 'sample', name: '样品', kind: 'ITEM', quantity: 1 };
const view = { topicId: 8, sessionId: '3', version: 2, status: 'ACTIVE', inventoryEnabled: true, contents: [item] };
function reader(dice, carol = false) {
  const mark = { type: 'storyPickup', item: { id: item.id, name: '正文占位' } };
  const p = rig.page({ topicId: 8, dice, carol, chapterFull: true,
    chapter: { id: 1, blocks: [mark] }, chapterParas: [{ kind: 'text' }] });
  Object.assign(p, moments.methods(assert.fail), {
    _playOwner: 1, _routeState: { sessionId: view.sessionId, version: view.version },
    _runSessionScope: () => ({ memberId: 1, topicId: 8, routeSessionId: view.sessionId }),
    _isPlayAccountCurrent: () => true,
    read() { this._readStoryMoments({ top: 0, height: 600 }, [{ top: 0, bottom: 20 }]); },
  });
  p._beginStoryMoments(false);
  p._markStoryMoment(mark, p.data.chapterParas);
  return p;
}

for (const [mode, dice, carol] of [['普通', { on: false }, false], ['未配掷骰', undefined, false],
  ['圣诞', { on: false }, true], ['圣诞带掷骰开关', { on: true }, true]]) {
  test('G07/G08 ' + mode + '保留首件提示，读正文、刷新、关背包均不触发故事拾取', () => {
    const p = reader(dice, carol);
    const before = p._storyPickedIds;
    p._resumeStoryMoments = () => assert.fail('背包不应重放故事提示');
    p._applyThemeView({ ...view, contents: [] });
    p.read();
    assert.equal(p.data.themeBag.items.length, 0);
    p.setData({ themeBackpackOpen: true });
    p._applyThemeView({ ...view, contents: [item, { ...item, id: 'other', name: '另一件' }] });
    assert.equal(p.data.pReward.t, '获得 样品');
    assert.equal(p._storyItem(item.id), null);
    p._storyItem = () => assert.fail('正文不应读取背包道具');
    p.closeThemeBackpack();
    p.read();
    assert.equal(p.data.themeBackpackOpen, false);
    assert.deepEqual(p.data.themeBag.items.map(x => x.id), [item.id, 'other']);
    assert.ok(!p.data.storyCue && !p.data.pickupSurprise && !p.data.storyBounce);
    assert.deepEqual(p._storyPickedIds, before);
    assert.deepEqual(rig.calls, []);
    p._endStoryMoments();
  });
}

test('G07/G08 掷骰局仅关包后展示已确认物品，点收下只飞一次', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = reader({ on: true });
  p.read();
  assert.ok(!p.data.storyCue);
  p.setData({ themeBackpackOpen: true });
  const bag = rig.kit.opsKit(assert.fail).inventory(p, false, view);
  assert.ok(bag.accepts(view));
  bag.confirmed = view;
  p._applyThemeView(view);
  assert.ok(!p.data.storyCue);
  p.closeThemeBackpack();
  const cue = p.data.storyCue;
  assert.equal(cue.item.name, item.name);
  assert.ok(['你', '阿蓬'].includes(cue.name));
  p.onStoryCue({ detail: { id: cue.id } });
  assert.ok(p.data.storyCue.go);
  t.mock.timers.tick(620);
  p.closeThemeBackpack();
  assert.equal(p.data.storyCue, null);
  assert.deepEqual(p._storyPickedIds, [item.id]);
  assert.equal(p.data.themeBag.items.length, 1);
  assert.deepEqual(rig.calls, []);
  p._endStoryMoments();
});

test('L5-299 仅掷骰局更多菜单的人物表把本局宠物排第一', () => {
  const p = rig.page({ dice: { on: true }, cast: { on: true } });
  Object.assign(p, cast.methods(assert.fail));
  p._cast = cast.normalizeCast({ enabled: true, cast: [{ id: 'c_a', name: '甲' }] });
  p._castShowBill();
  const original = p.data.cast.bill.rows;
  for (const name of ['阿蓬', '豆芽', '咕嘟', '麻薯', '绵绵']) {
    p.data.dice.name = name;
    p.openCastBill();
    const rows = p.data.cast.bill.rows;
    assert.equal(flat(find(rig.sheetOf(rows).tree(), 'ls-row')[0]), (name === '阿蓬' ? '蓬' : name[0]) + ' ' + name + ' 城瘾居民');
    assert.deepEqual(rows.slice(1), original);
  }
  for (const carol of [true, false]) {
    p.data.carol = carol;
    p.data.dice.on = carol;
    p.openCastBill();
    assert.deepEqual(p.data.cast.bill.rows, original);
  }
});

test('L5-288/289 背包只读选中页，资料和对话切换时底层不接触摸', () => {
  const p = rig.page({ cast: { on: true, cards: [{ id: 'c_a' }] } });
  p.data.themeBagTabs = p.bagTabsFor();
  const bag = rig.bagOf(p);
  for (const tab of ['items', 'clues', 'game', 'cast']) {
    bag.setData({ tab });
    const t = bag.tree();
    assert.equal(find(t, 'pb-tabs')[0][1]['aria-role'], 'tablist');
    const tabs = find(t, 'pb-tab').map(n => n[1]);
    assert.ok(tabs.every(a => a['aria-role'] === 'tab'));
    assert.deepEqual(tabs.filter(a => a['aria-selected']).map(a => a['data-key']), [tab]);
    assert.deepEqual(find(t, 'pb-pane').map(n => n[1]['aria-hidden']), tabs.map(a => a['data-key'] !== tab));
  }
  for (const log of [false, true]) {
    p.data.cast.card = { show: true, met: true, in: true, out: false, log, conversations: [] };
    const [profile, chat] = find(tree(rig.at('pages/play/cast-play.wxml'), p.data), 'cast-full');
    assert.equal(profile[1]['aria-hidden'], log);
    assert.equal(chat[1]['aria-hidden'], !log);
    assert.equal(profile[1].style.includes('pointer-events:none'), log);
  }
});

test('PN-038 结算只数本局已记录的不同章节彩蛋，普通事件不算', () => {
  const egg = { id: 'egg:1:a', status: 'RECORDED' };
  const p = hud.page({ themeBag: { sessionId: 3, events: [egg, egg, { ...egg, id: 'egg:2:a' },
    { ...egg, id: 'a' }, { id: 'egg:3:b' }] } });
  p._applyRunPanels({ enabled: true, road: {}, sessionId: '3', answers: [] }, panel);
  const chips = () => hud.sheet(p, 'recap').data.v.chips;
  assert.deepEqual(chips(), ['找到 2 个彩蛋']);
  p.data.themeBag.sessionId = 4;
  assert.deepEqual(chips(), []);
});

test('PN-040 行动次数缺失保留三格，收到零值后按实显示', () => {
  const p = hud.page({ themeBag: {}, nodes: [{ done: true }] });
  p._applyRunPanels({ enabled: true, road: {}, stat: { hp: 5, sta: 4, luck: 2 }, caps: { hp: 5, sta: 10, luck: 5 },
    zero: [], tally: { act: 1, first: 0 } }, panel);
  const read = () => p._charView().pop.facts.map(f => f.v);
  assert.deepEqual(read(), ['—', '1/1', '0']);
  p.data.themeBag.actions = 0;
  assert.deepEqual(read(), ['0', '1/1', '0']);
});
