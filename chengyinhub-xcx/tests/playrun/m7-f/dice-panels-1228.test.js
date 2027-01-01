'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig');
const { find, flat } = require('./wxml-tree');
const { samples, nodes } = require('./story');
const items = require('../../../pages/playrun/components/panel-items');
const { ON } = require('../../../pages/playrun/components/run-pet-mode/lines');
const { methods } = require('../../../pages/playrun/story/bag');
const runs = Object.values(samples);
const partRun = runs.find(r => r.leg?.thing && r.items.some(i => i.from === 'part'));
const current = runs.find(r => r.stat && r.clue && r.tally && r.answers.length === 1);

function open(run, list, look = 'paper') {
  const p = rig.page({ nodes: list, dice: { on: true }, themeBackpackOpen: true,
    clueDrawer: { show: true }, lookClass: 'look--' + look + ' look-dice' });
  Object.assign(p, methods(items, { toast: assert.fail }));
  p._bagLive(run);
  return p;
}

test('背包和宠物复用分包入口已装载的问话选项，同名物品仍按来源区分', () => {
  const { panelItems, petKit } = require('../../../pages/playrun/entry');
  assert.equal(panelItems.askChoices, petKit.things.askChoices);
  assert.equal(panelItems.themeChoices, petKit.things.themeChoices);
  const theme = panelItems.themeChoices({ version: 2, items: [{ id: 't', name: '纸条', quantity: 1 }] }, 3);
  const run = { items: ['ask', 'touch'].map(from => ({ id: 'a', name: '纸条', stop: 2, in: 'bag', from })) };
  const choices = panelItems.askChoices(run, theme, panelItems.nameOf);
  assert.deepEqual(choices.map(x => x.label || x.t), ['纸条 · 2 · 问话', '纸条 · 2 · 触摸', '纸条 · 主题']);
  assert.equal(new Set(choices.map(x => x.key)).size, 3);
});

test('L5-618–620 零件按站显示用途，只能收着，回执移除后同站聊天物品仍在', () => {
  const part = partRun.items.find(i => i.from === 'part');
  const chatItem = runs.flatMap(r => r.items || []).find(i => i.from === 'ask' && i.in === 'bag');
  const chat = { ...chatItem, stop: part.stop };
  const p = open({ ...partRun, items: [part, chat] }, nodes(0));
  const bag = p.data.themeBag, c = rig.bagOf(p);
  assert.deepEqual([bag.capacity, bag.used], [6, 2]);
  assert.equal(find(c.tree(), 'pb-slot').length, 6);
  const parts = find(c.tree(), 'pb-slot--part');
  assert.equal(parts.length, 1);
  assert.equal(flat(find(parts, 'pb-slot__n')[0]), part.name);
  const id = parts[0][1]['data-id'];
  c.openItem({ currentTarget: { dataset: { id } } });
  const detail = c.data.detail;
  assert.equal(detail.content, '装到' + ON[partRun.leg.thing] + '上。');
  assert.deepEqual([detail.from, detail.slotCost, detail.effectText], ['路上', 1, '第 ' + part.stop + ' 站用']);
  assert.equal(find(c.tree(), 'pb-det__art')[0][1].src, find(parts, 'pb-art')[0][1].src);
  assert.deepEqual(find(c.tree(), 'pb-sbtn').map(n => n[1]['data-operation']), ['KEEP']);
  assert.equal(items.itemAct(partRun, detail.id, 'DISCARD'), null);
  p._bagLive({ ...partRun, items: [chat] });
  c.setData({ bag: p.data.themeBag });
  assert.equal(c.data.detail, null);
  assert.equal(find(c.tree(), 'pb-slot--part').length, 0);
  assert.equal(c.data.gridItems[0].name, chat.name);
});

test('L5-622 空物品页使用背包空态', () => {
  const p = open({ ...partRun, items: [] }, []);
  assert.equal(flat(find(rig.bagOf(p).tree(), 'pb-empty__b')[0]), '背包还是空的');
});

for (const look of ['paper', 'survival', 'cyber', 'stardust']) {
  test('PN-013/014/018 ' + look + ' 照片仅进背包，任务回显与线索抽屉隔离', () => {
    const list = nodes(1);
    const pic = require('./before').NODES.find(n => n.picUrl).picUrl;
    list[0].picUrl = pic;
    const p = open(current, list, look);
    const cards = find(rig.bagTree(p), 'pb-clue');
    assert.equal(find(cards, 'pb-clue__img')[0][1].src, pic);
    assert.equal(cards.length, p.data.clueDrawer.rows.length + 1);
    assert.equal(p.data.clueDrawer.rows[0].t, current.clue);
    assert.ok(p.data.clueDrawer.rows[0].d);
    const task = find(rig.bagOf(p).tree(), 'pb-task');
    assert.equal(task.length, list.filter(n => n.chapterId === p.data.chapter.id).length);
    assert.equal(find(task, 'is-now').length, 1);
    assert.equal(find(task, 'is-wait').length, 1);
    const done = find(task, 'is-done');
    const chosen = list[0].advancedConfig.qa.options.find(o => o.id === current.answers[0].payload.optionId);
    assert.equal(find(done, 'pb-row__art')[0][1].src, chosen.imageUrl);
    assert.notEqual(pic, chosen.imageUrl);
    list[0].skipped = true;
    list[0].picUrl = '';
    p._bagAgain();
    assert.equal(find(rig.bagTree(p), 'pb-clue__img').length, 0);
    assert.equal(find(rig.bagOf(p).tree(), 'pb-row__art').length, 0);
  });
}

test('PN-014 同局回显，换局不串用，没存到的作答不补写', () => {
  const p = open(current, nodes(1));
  const completed = () => p.data.themeBag.taskRows.find(t => t.state === 'done');
  const own = current.answers[0];
  const text = String(current.tally.act);
  p._runSessionScope = () => ({ memberId: 1, routeSessionId: current.sessionId });
  p._mineFor = () => ({ t: text });
  p._bagAgain();
  assert.equal(completed().text, '已完成 · ' + text);
  p._runSessionScope = () => ({ memberId: 1, routeSessionId: '' });
  p._mineFor = assert.fail;
  p._bagAgain();
  assert.equal(completed().text, '已完成');
  p._bagLive({ ...current, answers: [{ ...own, payload: null }] });
  assert.equal(completed().mineImg, undefined);
  p._bagLive({ ...current, answers: [{ ...own, kind: 'estimate', payload: { value: 0 } }] });
  assert.equal(completed().text, '已完成 · 0');
});

test('PN-040 实际状态弹层按本局重绘雷达、属性和三格数字', () => {
  const p = require('../m7-g/rig').page({ nodes: nodes(1), themeBag: { actions: 0 } });
  const acts = require('../../helpers/play-acts');
  if (acts.PAIRS['play-hud-overlays']) Object.assign(p, acts.taken('play-hud-overlays', assert.fail));
  p._applyRunPanels(current, require('../../../pages/playrun/components/panel-run'));
  p.openCharOverlay();
  const { radar, bars, facts } = p.data.charOv.view.pop;
  assert.equal(radar.labels.length, 5);
  assert.deepEqual(bars.map(b => b.v), [current.stat.hp, current.stat.sta, current.stat.luck]);
  assert.deepEqual(facts.map(f => f.v), ['0', current.tally.act + '/' + p.data.nodes.length, String(current.tally.first)]);
  assert.equal(p.calls.length, 0);
});
