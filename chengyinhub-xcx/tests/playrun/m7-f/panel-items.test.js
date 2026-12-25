'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rig = require('./rig.js');
const { find, flat } = require('./wxml-tree.js');
const { all, sums } = require('./before.js');
const { samples, nodes, run, sent, item } = require('./story.js');
const DIR = rig.at('pages/playrun/components/panel-items');
const panel = require(path.join(DIR, 'index.js'));
const { statRows } = require(path.join(DIR, 'stat.js'));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

const open = (r, done, more) => {
  const p = rig.page({ nodes: nodes(done, more), themeBackpackOpen: true });
  p.onDiceAct = (e) => p.acts.push(e.detail);
  p._applyBagRun(r, panel);
  return p;
};

test('没开掷骰：数据、画面、请求和改之前一字不差', async () => {
  assert.deepEqual(sums(await all()), require('./before.json'));
});

test('没开掷骰：给一份 enabled=false，什么都不写；急停以后回到原来那一包', () => {
  const p = rig.page({ nodes: nodes(1) });
  const was = JSON.stringify(p.data);
  p._applyBagRun({ v: 1, enabled: false }, panel);
  p._applyBagRun(null, panel);
  assert.equal(p.sets.length, 0);
  assert.equal(JSON.stringify(p.data), was);
  p._applyBagRun(run('背包里有东西'), panel);
  p._applyBagRun({ v: 1, enabled: false });
  const { taskRows, healRow, ...bag } = p.data.themeBag;
  assert.deepEqual([taskRows, healRow, p.data.bagRunOn], [null, null, false]);
  assert.equal(bag.items.length + bag.clues.length, 0);
});

test('PN-002 三格读数是服务器那三个数，低于四分之一标红；分点以前写「—」', () => {
  const p = open(run('走故事', { stat: { hp: 1, sta: 9, luck: 3 } }), 1);
  const cells = find(rig.bagOf(p).tree(), 'pb-st');
  assert.deepEqual(cells.map(flat).map((t) => t.replace(/\s+/g, ' ')), ['1 HP', '9 体力', '3 幸运']);
  assert.match(cells[0][1].class, /is-low/);
  assert.equal(cells[1][1]['aria-label'], '体力 9，共 10');
  assert.deepEqual(statRows(samples['还没掷开局']), []);
  assert.deepEqual(statRows(null), []);
  assert.deepEqual(statRows(samples['没开掷骰']), []);
  assert.deepEqual(statRows(samples['没心了']).map((r) => r.zero), [true, false, false]);
});

test('PN-015 归零：没有挑战、微信运动、等待，只有恢复球这一个入口', () => {
  const zero = { sessionId: 's1', status: 'ACTIVE', hpEnabled: true, hp: 0, hpMax: 5, awaitingChallenge: true, challenge: { nodeId: 1, goal: 2, progress: 0 }, zeroHp: { phase: 'RECOVERING', policy: 'STEPS', required: 100, progress: 1, allowedActions: ['ZERO_HP_STEPS'], serverNow: 1, deadlineAt: 9e5 } };
  const p = open(run('没心了'), 1);
  p._applyThemeView(zero);
  assert.equal(p.data.zeroHpView, null);
  p.openThemeBackpack();
  assert.equal(p.data.themeBackpackTab, 'game');
  const bag = rig.bagOf(p);
  const all = rig.bagTree(p).concat(bag.tree());
  assert.doesNotMatch(all.map(flat).join(' '), /挑战|微信运动|等待|休息/);
  const go = find(all, 'pb-btn--pri');
  assert.equal(go.length, 1);
  assert.match(flat(find(all, 'pb-row')[0]), /HP 归零\s+先恢复一下\s+恢复/);
  bag.onAction({ currentTarget: { dataset: { operation: go[0][1]['data-operation'] } } });
  p.onThemeBagAction({ detail: bag.events[0][1] });
  assert.equal(p.data.themeBackpackOpen, false);
  assert.deepEqual(p.acts, [{ type: 'heal-open', payload: { zero: ['hp'] } }]);
  assert.equal(open(run('走故事'), 1).data.themeBag.healRow, null);
  assert.equal(open(run('走故事', { zero: ['hp', 'sta'] }), 1).data.themeBag.healRow.title, 'HP、体力归零');
});

const PHOTO = { 1: { picUrl: 'http://example.com/a.jpg' }, 2: { picUrl: '' } };
test('PN-019、PN-020 证据卡是拍过的照片，三列方格；0 张也有空状态', () => {
  const r = run('支线做完', { answers: sent([[1, 'image', { optionId: 'a' }], [2, 'shot', { imageUrl: 'https://example.com/old.jpg' }], [3, 'shot', { imageUrl: 'https://example.com/b.jpg' }]]) });
  const p = open(r, 3, PHOTO);
  assert.equal(p.data.evidenceCount, 2);
  p.openEvidenceCards();
  assert.equal(p.data.evidence.count, 2);
  const t = rig.sheetOf(p.data.evidence.rows).tree();
  assert.deepEqual(find(t, 'ls-slot__img').map((i) => [i[1].src, i[1]['aria-label']]), [['https://example.com/a.jpg', '洇开的两个字'], ['https://example.com/b.jpg', '断成四截的带子']]);
  assert.equal(find(t, 'ls-row').length, 0);
  const none = open(run('走故事'), 1);
  none.openEvidenceCards();
  assert.deepEqual([none.data.bagRunOn, none.data.evidence.show, none.data.evidence.count], [true, true, 0]);
  assert.equal(flat(find(rig.sheetOf(none.data.evidence.rows, '打卡站拍的照片会变成证据卡。').tree(), 'ls-sub')[0]), '打卡站拍的照片会变成证据卡。');
});

test('PN-013 背包线索页：只有故事给的线索，照片和题目的配图不进来', () => {
  const p = open(run('支线做完'), 3, PHOTO);
  const cards = find(rig.bagTree(p), 'pb-clue');
  assert.deepEqual(cards.map(flat), [samples['支线做完'].clue, samples['支线做完'].side.gift]);
  assert.equal(p.data.themeBag.counts.clues, 2);
  assert.equal(find(rig.bagTree(open(run('走故事', { clue: null }), 1)), 'pb-cl-empty').length, 1);
});

test('PN-014 任务页：正在去的在前，接着没到的、接了的支线，做完的排最后；不写答案', () => {
  const r = run('支线做完');
  const p = open(r, 3);
  p.openThemeBackpack();
  assert.deepEqual(p.data.themeBag.taskRows.find((t) => t.id === 9003), { id: 9003, state: 'done', mark: '✓', name: '断成四截的带子', text: '已完成' });
  p.data.chapter = { id: 702 };
  p.openThemeBackpack();
  assert.deepEqual(p.data.themeBag.taskRows.map((t) => [t.mark, t.state, t.name, t.text]), [[4, 'now', '登记簿上的四个人', '正在前往'], [5, 'wait', '阁楼的箱子', '还没到'], [6, 'wait', '十一年', '还没到'], ['✓', 'done', '纸条上的规矩', '已完成']]);
  p.data.chapter = { id: 703 };
  p.openThemeBackpack();
  assert.deepEqual(p.data.themeBag.taskRows, [{ id: 9007, state: 'wait', mark: 7, name: '隔着一条河', text: '还没到' }, { id: 9008, state: 'wait', mark: 8, name: '天亮以前', text: '还没到' }, { id: 'side', state: 'done', mark: '✓', name: '纸条上的规矩', text: '已完成' }]);
  const seen = rig.bagTree(p).concat(rig.bagOf(p).tree());
  assert.deepEqual(find(seen, 'pb-task').map((x) => flat(x).replace(/\s+/g, ' ')), ['7 隔着一条河 还没到', '8 天亮以前 还没到', '✓ 纸条上的规矩 已完成']);
  assert.doesNotMatch(seen.map(flat).join(' '), /当前没有可用任务|作者写的|早就忘了|把门留着/);
});

test('PN-017 每种来源只进一栏：东西进物品，故事给的进线索，要做的进任务，归零三栏都不进', () => {
  const r = run('支线做完', { zero: ['hp'], items: [item(1, 'cake'), item(2, 'ticket')], words: [{ stop: 3, text: '末班船' }], gifts: [{ stop: 1, k: 'luck', n: 1 }],
    answers: sent([[1, 'image', { optionId: 'c', imageUrl: 'https://example.com/a.jpg' }], [2, 'match', { pairs: [['a', '1']] }], [3, 'spell', { slots: { 0: '末', 1: '船' } }]]) });
  const p = open(r, 3, PHOTO), b = p.data.themeBag, own = { items: b.items.map((x) => x.name), clues: b.clues.map((x) => x.name), tasks: b.taskRows.map((x) => x.name) };
  assert.deepEqual(own.items, r.items.map((x) => x.name));
  assert.deepEqual(own.clues, [r.clue, r.side.gift]);
  assert.deepEqual(own.tasks.slice().sort(), nodes(3).filter((n) => String(n.chapterId) === String(p.data.chapter.id || r.road.chapterId)).map((n) => n.name).concat(r.side.title).sort());
  const all = Object.values(own).flat(); assert.equal(new Set(all).size, all.length, '有一样进了两栏');
  assert.deepEqual(b.taskRows.map((t) => t.state), b.taskRows.map((t) => t.state).slice().sort((x, y) => ['now', 'wait', 'done'].indexOf(x) - ['now', 'wait', 'done'].indexOf(y)));
  const shown = JSON.stringify([b.items, b.clues, b.taskRows, panel.clueRows(r, nodes(3), b.clues)]);
  assert.doesNotMatch(shown, /第 \d 张|全部连上|末班船|末船|归零|a\.jpg|作者写的/);
  assert.deepEqual(panel.clueRows(r, nodes(3), b.clues).map((x) => x.t), own.clues, '「本局线索」和线索栏同一份');
  assert.ok(b.healRow);
  const tree = rig.bagOf(p).tree(), panes = find(tree, 'pb-pane');
  assert.equal(panes.length, 3); panes.forEach((x) => assert.equal(find([x], 'pb-heal').length, 0)); assert.equal(find(tree, 'pb-heal').length, 1);
});

test('PN-017 一路收的车票、邮票、徽章在物品栏里，不悬在三栏上面', () => {
  const look = (cls) => { const p = open(run('走故事'), 2); p.data.lookClass += cls; const c = rig.bagOf(p), tree = c.tree(); assert.equal(c.data.counts.stamps, 2); return [find(tree, 'pb-sr').length, find([find(tree, 'pb-pane')[0]], 'pb-sr').length, find(tree, 'pb-empty').length] };
  assert.deepEqual(look(' look-dice'), [1, 1, 0]);
  assert.deepEqual(look(''), [1, 0, 1], '没开掷骰的主题不动');
});

test('PN-017 接了没做完的支线算任务，没接的不出现', () => {
  const side = (r) => open(r, 3).data.themeBag.taskRows.filter((t) => t.id === 'side').map((t) => [t.state, t.text]);
  assert.deepEqual(side(run('路上险胜')), [['wait', '支线']]);
  assert.deepEqual(side(run('走故事', { side: null })), []);
});

test('PN-021 背包得的和宠物捡的「获得」排一队，不叠着；宠物模式里挂到上面那一份，走完清掉', async () => {
  const p = rig.page({ nodes: nodes(1), dice: { on: true, scene: 'read' } }), seen = [], set = p.setData, wait0 = global.setTimeout, fire = [];
  p._gainOver = (card) => { if (card ? p.data.dice.scene !== 'pet' : !p.data.dice.got) return false; p.setData({ 'dice.got': card }); return true; };
  p.setData = function (v, cb) { ['pReward', 'dice.got'].forEach((k) => { if (k in v) seen.push([k, v[k] && v[k].t]); }); if ('dice.got' in v) this.data.dice.got = v['dice.got']; return set.call(this, v, cb); };
  global.setTimeout = (f, ms) => (ms > 3000 ? (fire.push(f), 1) : wait0(f, ms));
  try {
    p._showGains([{ t: '获得 护身符' }]); p._showGains([{ t: '获得 灯泡' }, { t: '获得 明信片' }]);
    assert.deepEqual(seen, [['pReward', '获得 护身符']]);
    p.data.dice.scene = 'pet'; fire.shift()(); assert.deepEqual(seen.at(-1), ['dice.got', '获得 灯泡']); assert.equal(seen.length, 2);
    p.data.dice.scene = 'read'; fire.shift()(); assert.deepEqual(seen.slice(2), [['dice.got', null], ['pReward', '获得 明信片']]);
    fire.shift()(); assert.equal(fire.length, 0); assert.equal(p.data.dice.got, null);
  } finally { global.setTimeout = wait0; }
});

test('PN-022 别的还在演，「获得」不出；演完了才一张张来', () => {
  const p = rig.page({ nodes: nodes(1), dice: { on: true } }), seen = [], set = p.setData, wait0 = global.setTimeout, fire = [];
  let busy = true; p._gainBusy = () => busy;
  p.setData = function (v, cb) { if ('pReward' in v) seen.push(v.pReward.t); return set.call(this, v, cb); };
  global.setTimeout = (f) => (fire.push(f), 1);
  try {
    p._showGains([{ t: '获得 灯泡' }, { t: '获得 明信片' }]); fire.shift()(); assert.deepEqual(seen, []);
    busy = false; fire.shift()(); assert.deepEqual(seen, ['获得 灯泡']);
    fire.shift()(); assert.deepEqual(seen, ['获得 灯泡', '获得 明信片']); fire.shift()(); assert.equal(fire.length, 0);
  } finally { global.setTimeout = wait0; }
});

test('PN-018 线索：大字是内容，小字是谁给的；宠物名字跟着这一局', () => {
  const clues = [{ id: 'c', name: '明信片', blocks: [{ source: '簿子上的名字', text: '我丢了一盘带子。' }] }, { id: 'd', name: '船笛', content: '响了两声。' }, { id: 'e', name: '空的', blocks: [] }];
  for (const [pet, name] of Object.entries({ peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' })) {
    const rows = panel.clueRows(run('支线做完', { pet }), nodes(3), clues);
    assert.deepEqual(rows, [
      { a: '明', t: '我丢了一盘带子。', d: '簿子上的名字 · 明信片' }, { a: '船', t: '响了两声。', d: '船笛' }, { a: '空', t: '空的', d: '' },
      { a: name[1], t: samples['支线做完'].clue, d: `${name} · 开局` },
      { a: '纸', t: samples['支线做完'].side.gift, d: '纸条上的规矩' }]);
  }
  const late = run('支线做完', { gifts: [{ stop: 2, k: 'hint', n: 1 }, { stop: 3, k: 'luck', n: 0 }] });
  late.start.ok = false;
  assert.deepEqual(panel.clueRows(late, nodes(3), []).map((x) => x.d), ['阿蓬 · 路上', '纸条上的规矩']);
  assert.equal(rig.evidence.clueRows(nodes(3), [], { run: late, panel }).length, 2);
});

const SIX = [1, 2, 3, 4, 5, 6].map((n) => item(n, ['cake', 'charm', 'ticket', 'plaster', 'tea', 'cake'][n - 1]));
test('PN-007 待领取写效果；满了点「装进背包」给那句话，不去问服务器', () => {
  const p = open(run('走故事', { items: SIX.concat(item(7, 'charm', 'wait')) }), 7);
  const c = rig.bagOf(p);
  assert.equal(flat(find(c.tree(), 'pb-row__s')[0]), '幸运 +1');
  assert.match(flat(find(c.tree(), 'pb-cap')[0]), /已用 6 \/ 6 格/);
  const btn = find(c.tree(), 'pb-btn')[0];
  assert.doesNotMatch(btn[1].class, /is-busy/);
  rig.toasts.length = 0;
  p.onThemeBagAction({ detail: { operation: 'RECEIVE', id: btn[1]['data-id'] } });
  assert.deepEqual([rig.toasts, p.acts], [['背包满了，先用掉或丢掉一件'], []]);
  c.onPendingArtError({ currentTarget: { dataset: { i: 0 } } });
  assert.equal(flat(find(c.tree(), 'pb-row')[0]).slice(0, 1), '护');
});

test('PN-031 一次来两件，一件件提示；重进页面已有的不提示', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = open(run('走故事', { items: [item(1, 'cake')] }), 1);
  assert.equal(p.data.pReward, undefined);
  p._applyBagRun(run('走故事', { items: [item(1, 'cake'), item(2, 'charm'), item(3, 'ticket', 'wait')], stateVersion: 4 }));
  assert.deepEqual([p.data.pReward.t, p.data.pReward.s], ['获得 护身符', '幸运 +1 · 已装进背包']);
  t.mock.timers.tick(3100);
  assert.equal(p.data.pReward.t, '获得 护身符');
  t.mock.timers.tick(100);
  assert.deepEqual([p.data.pReward.t, p.data.pReward.s], ['获得 旧车票', '背包满了，先放在待领取']);
  t.mock.timers.tick(9000);
  const n = p.sets.length;
  p._applyBagRun(run('走故事', { items: [item(1, 'cake'), item(2, 'charm'), item(3, 'ticket')], stateVersion: 5 }));
  assert.ok(!p.sets.slice(n).some((s) => s.pReward), '从待领取装进来的不算新的');
});

test('PN-011、PN-012 用、丢、装：发 act，数等服务器回应；满的给一句话；连点只发一次；没回音会松开', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const items = [item(1, 'cake'), item(2, 'charm'), item(3, 'ticket')];
  const p = open(run('走故事', { items, stat: { hp: 4, sta: 7, luck: 5 } }), 3);
  const act = (operation, id) => p.onThemeBagAction({ detail: { operation, id } });
  rig.toasts.length = 0;
  act('USE', 'run:2');
  assert.deepEqual([rig.toasts, p.acts], [['幸运已经是满的'], []]);
  act('USE', 'run:1'); act('USE', 'run:1');
  assert.deepEqual(p.acts, [{ type: 'item', payload: { do: 'use', stop: 1 } }]);
  assert.equal(p.data.themeBag.valueRows[1].value, 7, '不在手机上加数');
  assert.equal(p.data.themeBagBusy, true);
  p._applyBagRun(run('走故事', { items: items.slice(1), stat: { hp: 4, sta: 9, luck: 5 }, stateVersion: 5 }));
  assert.deepEqual([p.data.themeBag.valueRows[1].value, p.data.themeBagBusy, p.data.themeBag.used], [9, false, 2]);
  act('DISCARD', 'run:3');
  p._applyBagRun(run('走故事', { items: items.slice(1, 2), stat: { hp: 4, sta: 9, luck: 5 }, stateVersion: 6 }));
  assert.equal(rig.toasts[1], '丢掉了 旧车票');
  act('DISCARD', 'run:2');
  assert.equal(p.data.themeBagBusy, true);
  t.mock.timers.tick(9000);
  assert.equal(p.data.themeBagBusy, false);
  const d = rig.bagOf(p);
  d.openItem({ currentTarget: { dataset: { id: 'run:2' } } });
  assert.match(flat(find(d.tree(), 'pb-det')[0]).replace(/\s+/g, ' '), /护身符 效果 幸运 \+1 占格 1 来自 洇开的两个字/);
});

test('同一站两件：答对送的护身符、问话送的纸条，各丢各的，问话那件带 from', () => {
  const note = { stop: 2, from: 'ask', id: 'note', in: 'bag', name: '纸条', img: 'https://example.com/note.jpg', stat: null, d: 0 };
  const p = open(run('走故事', { items: [item(2, 'charm'), note, { ...note, stop: 1, in: 'wait' }] }), 2);
  assert.deepEqual(p.data.themeBag.items.map((i) => i.id), ['run:2', 'run:2ask']);
  const c = rig.bagOf(p);
  assert.deepEqual(find(c.tree(), 'pb-art--img').concat(find(c.tree(), 'pb-row__art')).map((i) => i[1].src), [note.img, note.img]);
  rig.toasts.length = 0;
  p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'run:2ask' } });
  assert.deepEqual(p.acts, [{ type: 'item', payload: { do: 'drop', stop: 2, from: 'ask' } }]);
  p._applyBagRun(run('走故事', { items: [item(2, 'charm')], stateVersion: 9 }));
  assert.deepEqual([rig.toasts, p.data.themeBagBusy], [['丢掉了 纸条'], false]);
  p.onThemeBagAction({ detail: { operation: 'DISCARD', id: 'run:2' } });
  assert.deepEqual(p.acts[1].payload, { do: 'drop', stop: 2 });
  p._freeBagJob();
});

test('和故事页真的接线放在一起：开背包、开证据卡，接线还在；动作送得到', () => {
  const wiring = require(rig.at('pages/play/utils/dice-run.js')).methods(() => Promise.resolve({}), { toast() {} });
  const p = rig.page({ nodes: nodes(2) });
  const clash = Object.keys(rig.kit.methods(() => {})).concat(Object.keys(rig.evidence.methods())).filter((k) => k in wiring);
  assert.deepEqual(clash, [], '方法不重名');
  Object.assign(p, wiring);
  const got = [];
  const host = { act: (type, payload) => got.push([type, payload]), run() {}, paint() {}, ready: () => true };
  p._dice = host;
  p.openThemeBackpack();
  p.openEvidenceCards();
  assert.equal(p._dice, host, '还没给一局状态的时候也不碰');
  p._applyBagRun(run('走故事', { items: [item(1, 'cake')], zero: ['hp'] }), panel);
  p.openThemeBackpack();
  p.openThemeGameplay();
  p.openEvidenceCards();
  p.onThemeBagAction({ detail: { operation: 'USE', id: 'run:1' } });
  p.onThemeBagAction({ detail: { operation: 'HEAL' } });
  p._applyBagRun({ v: 1, enabled: false });
  assert.equal(p._dice, host);
  assert.deepEqual(got, [['item', { do: 'use', stop: 1 }], ['heal-open', { zero: ['hp'] }]]);
  assert.doesNotMatch(require('node:fs').readFileSync(rig.at('pages/play/utils/theme-backpack.js'), 'utf8'), /this\._dice\w*/);
});

test('主题自己也配了物品：两份放在一起显示，各走各的请求', async () => {
  const p = open(run('背包里有东西'), 2);
  p._applyThemeView({ sessionId: 's1', version: 1, status: 'ACTIVE', inventoryEnabled: true, capacity: 4, used: 1, allowDiscard: true, contents: [{ id: 'lamp', kind: 'ITEM', name: '台灯', stat: 'HP', delta: 1 }] });
  assert.deepEqual(p.data.themeBag.items.map((i) => i.id), ['lamp', 'run:2']);
  assert.deepEqual([p.data.themeBag.capacity, p.data.themeBag.used, p.data.themeBag.counts.items], [10, 2, 2]);
  rig.calls.length = 0;
  p.onThemeBagAction({ detail: { operation: 'USE', id: 'lamp' } });
  assert.equal(rig.calls[0][0], '/api/play/theme/action');
  assert.equal(p.acts.length, 0);
  await wait(0);
});

test('合同里每一份样例都排得出来', () => {
  Object.entries(samples).forEach(([name, r]) => {
    const p = open(r, 8);
    assert.equal(p.data.bagRunOn, r.enabled, name);
    ['items', 'clues', 'game'].forEach((k) => { p.data.themeBackpackTab = k; rig.bagTree(p); rig.bagOf(p).tree(); });
    assert.doesNotMatch(JSON.stringify([p.data.themeBag, r.enabled ? panel.clueRows(r, nodes(8), []) : 0]), /undefined|NaN|\{pet\}/, name);
  });
});

test('体积不过 6 KB，不碰 wx，不写死宠物', () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && f !== 'demo.js');
  const text = files.map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('');
  assert.ok(Buffer.byteLength(text) <= 6144, `${Buffer.byteLength(text)} 字节`);
  assert.doesNotMatch(text, /\bwx\.|阿蓬|示例文字/);
});

test('背包照掷骰的画面：按钮和题头只在 look-dice 下换；没有 look-dice 的根节点一个字不多', () => {
  const bagIn = (lookClass, list) => { const c = rig.mount('pages/playkit/components/proto-bag/index.js', { bag: panel.bag({}, run('背包里有东西'), { nodes: list, art: () => '' }), nodes: list, lookClass, show: true }); return find(c.tree(), 'pb')[0][1]; };
  const list = nodes(3);
  assert.deepEqual([bagIn('look--paper', list).class, bagIn('look--paper', list).style], ['pb ', '']);
  const paper = bagIn('look--paper look-palette--yellow look-dice', list);
  assert.equal(paper.class, 'pb  is-dice look-dice pb--paper');
  assert.equal(paper.style, '');   // 纸本按钮的形是画成图铺在按钮上的，见 m7-bag、m7-look
  assert.deepEqual([bagIn('look--cyber look-dice', list).class, bagIn('look--cyber look-dice', list).style], ['pb  is-dice look-dice pb--cyber', '']);
});

test('收藏：掷骰局玩家拍的照片优先、天色压暗；没开的照旧', () => {
  const { stampModel } = require(rig.at('pages/playkit/components/proto-bag/stamps.js'));
  const list = nodes(2).map((n) => ({ ...n, picUrl: 'https://example.com/mine.jpg', photo: 'https://example.com/chapter.jpg' }));
  const pic = (look) => stampModel(list, look, '').rows[0].pic;
  assert.deepEqual([pic('look--paper look-dice'), pic('look--paper')], ['https://example.com/mine.jpg', 'https://example.com/chapter.jpg']);
  assert.match(stampModel(list, 'look--survival look-dice', '').pinStyle, /#1A2233/);
  assert.match(stampModel(list, 'look--survival', '').pinStyle, /#5D707D/);
});

test('L5-051 顶栏背包数字：挖到的零件算一件，放在待领取里的不算', () => {
  const { countsOf } = require('../../../pages/play/utils/theme-backpack.js');
  const tea = { stop: 1, id: 'tea', name: '凉茶', in: 'bag', stat: 'sta', d: 3 }, part = { stop: 2, from: 'part', part: true, id: 'coil', name: '线圈', in: 'bag', stat: null, d: 0 };
  const num = (items) => { const c = countsOf(require(DIR).bag({}, { enabled: true, items, answers: [], road: {}, zero: [], stat: { hp: 4, sta: 5, luck: 2 }, caps: { hp: 5, sta: 10, luck: 5 }, pet: 'peng', start: { ok: true }, clue: '一句' }, { nodes: [], chapterId: 1, art: () => '' })); return c.items + c.clues; };
  assert.deepEqual([num([]), num([tea]), num([tea, part]), num([tea, { ...part, in: 'wait' }])], [1, 2, 3, 2]);
});
test('掷输给的：在物品里，不占格子，不能用也丢不掉', () => {
  const r = run('背包里有东西'), had = panel.bag({ names: {} }, r, { nodes: nodes(3), art: () => '' });
  const lost = [{ stop: 3, from: 'mid', id: 'umbrella', name: '还回来的伞', stat: null, d: 0, in: 'bag' }, { stop: 8, from: 'end', id: 'postcard', name: '对岸寄来的明信片', stat: null, d: 0, in: 'bag' }];
  const got = panel.bag({ names: {} }, { ...r, items: r.items.concat(lost) }, { nodes: nodes(3), art: () => '' });
  assert.equal(got.used, had.used);
  assert.deepEqual(got.items.slice(-2).map((i) => [i.name, i.initial, i.canUse, i.canDiscard, i.slotCost, i.content]), [['还回来的伞', '还', false, false, 0, undefined], ['对岸寄来的明信片', '对', false, false, 0, undefined]]);
  assert.equal(got.pendingRows.length, had.pendingRows.length);
});
