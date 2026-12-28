'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rig = require('./rig');
const { samples } = require('./story');
const { find, flat } = require('./wxml-tree');
const panel = require('../../../pages/playrun/components/panel-items');
const current = Object.values(samples).find(r => r.enabled && r.stat && r.clue && !r.zero.length);

function open(look, zero = ['sta']) {
  const p = rig.page({ sky: true, dice: { on: true }, lookOn: !!look, lookClass: 'look--' + look + ' look-dice' });
  p.onDiceAct = e => p.acts.push(e.detail);
  p.refreshThemeBackpack = () => Promise.resolve(true);
  const stat = { ...current.stat };
  for (const k of zero) stat[k] = 0;
  p._applyBagRun({ ...current, stat, zero }, panel);
  p.openThemeBackpack();
  const props = rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')[1];
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', { ...props, lookClass: props['look-class'] });
  return { p, bag, props };
}

for (const look of ['stardust', 'paper', 'survival', 'cyber', '']) {
  test('PN-015 ' + (look || '无外观') + ' 体力格手动恢复，不穿透到我的状态', async () => {
    const { p, bag, props } = open(look);
    assert.equal(props.nodes.diceActive, true);
    const tree = bag.tree(), cells = find(tree, 'pb-st');
    assert.equal(cells.length, 3);
    assert.equal(find(tree, 'pb-heal').length, 0);
    assert.deepEqual(find(tree, 'pb-st--heal'), [cells[1]]);
    assert.match(flat(cells[1]), /^0\s+体力\s+恢复$/);
    const a = cells[1][1];
    assert.equal(a['aria-role'], 'button');
    assert.equal(a['data-operation'], 'HEAL');
    assert.deepEqual([bag.events, p.acts], [[], []]);
    const tap = () => bag[a.catchtap]({ currentTarget: { dataset: { operation: a['data-operation'] } } });
    bag.setData({ busy: true });
    tap();
    assert.equal(bag.events.length, 0);
    bag.setData({ busy: false });
    tap();
    assert.deepEqual(bag.events.map(e => e[0]), ['action']);
    await p[props['bind:action']]({ detail: bag.events[0][1] });
    assert.equal(p.data.themeBackpackOpen, false);
    assert.deepEqual(p.acts, [{ type: 'heal-open', payload: { zero: ['sta'] } }]);
  });
}

test('PN-015 归零回执更新后撤下恢复，生命单独归零沿用原入口', () => {
  const { p, bag } = open('paper', ['hp', 'sta']);
  assert.equal(find(bag.tree(), 'pb-st--heal').length, 1);
  assert.equal(find(bag.tree(), 'pb-heal').length, 0);
  p._applyBagRun({ ...current, zero: ['hp'], stat: { ...current.stat, hp: 0 } }, panel);
  bag.setData({ bag: p.data.themeBag });
  assert.equal(find(bag.tree(), 'pb-st--heal').length, 0);
  assert.equal(find(bag.tree(), 'pb-heal').length, 1);
  p._applyBagRun(current, panel);
  bag.setData({ bag: p.data.themeBag });
  assert.equal(find(bag.tree(), 'pb-heal').length + find(bag.tree(), 'pb-st--heal').length, 0);
  bag[find(bag.tree(), 'pb-stats')[0][1].bindtap]();
  assert.deepEqual(bag.events.map(e => e[0]), ['stats']);
  assert.equal(p.acts.length, 0);
});

test('PN-013 线索长文与换行原样入格，内边距计入两列各自的宽度', () => {
  const { p } = open('stardust', []);
  p.changeThemeBackpackTab({ detail: { key: 'clues' } });
  const clue = current.clue.repeat(12) + '\n' + current.clue;
  p._applyBagRun({ ...current, clue }, panel);
  assert.equal(p.data.themeBackpackTab, 'clues');
  const cards = find(rig.bagTree(p), 'pb-clue');
  assert.ok(find(cards, 'tb-clue-copy').some(n => flat(n) === clue));
  const css = fs.readFileSync(rig.at('pages/play/theme-backpack.wxss'), 'utf8');
  assert.match(css, /\.pb-clue \{ width: calc\(50% - 9\.5rpx\)/);
  const rule = css.match(/\.look-dice \.pb-clue \.tb-clue-copy\s*\{([^}]+)\}/)[1];
  for (const decl of ['width: 100%', 'box-sizing: border-box', 'white-space: pre-wrap', 'word-break: break-all']) assert.ok(rule.includes(decl), decl);
});

test('只在故事页让角宠和影子一起避开背包及线索，保留宠物模式', () => {
  const play = __dirname + '/../../../pages/play/';
  const stage = fs.readFileSync(play + 'index.wxml', 'utf8').match(/class="dice-stage {{dice[.]lock[^>]*?style="{{([^"]+)}}"/);
  const ghost = fs.readFileSync(play + 'dice-top.wxml', 'utf8').match(/wx:if="{{(dice\.ghost[^"]+)}}"/);
  for (const [scene, bag, clues, hidden] of [['story', true, false, true], ['story', false, true, true], ['story', false, false, false], ['pet', true, false, false]]) {
    const value = expr => Function('dice', 'themeBackpackOpen', 'clueDrawer', 'return (' + expr[1] + ')')({ scene, frame: { live: 'active' }, ghost: true }, bag, { show: clues });
    assert.equal(value(stage), hidden ? 'display:none' : 'active');
    assert.equal(value(ghost), !hidden);
  }
});
