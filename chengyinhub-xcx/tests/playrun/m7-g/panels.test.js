'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { find, flat } = require('./wxml-tree.js');
const { page, sheet, reward, pageTree, tick, clone, at } = require('./rig.js');
const { marks, FILE, layer, HELP, RECEIPT } = require('./before.js');
const R = require(at('pages/playrun/components/panel-run/index.js'));
const SAMPLES = require(at('../contract/dice-run/samples.json'));
const run = (name, more) => ({ ...clone(SAMPLES[name]), ...more });

// 故事页手里的站，站号和合同样例一样；分数是服务器随站点下发的
const nodes = (done, more) => Array.from({ length: 8 }, (_, i) => ({ nodeId: 9001 + i, name: `${i + 1} · 第${i + 1}件`, done: i < done, puzzleScore: i < done ? 90 : null, ...(more || {}) }));
const story = (r, data, answer) => {
  const p = Object.assign(page({ topicName: '最后一件失物', nodes: nodes(8), clueDrawer: { show: false }, evidence: { show: false }, ...data }, answer),
    { _right: 7, _wrongN: 7, _topicMeta: { totalMileage: '2.4' }, _runElapsedSeconds: () => 2400, _lifeEndingMeta: { code: 'e1', title: '结局 · 等到开门' } });
  p.onDiceAct = (a) => p.acts.push(a);
  p._applyRunPanels(r, R);
  return p;
};
const words = (tree) => tree.map(flat).join(' ');

test('没开掷骰：改到的函数、模板、请求和改之前逐字一样', async () => {
  assert.deepEqual(await marks(), JSON.parse(fs.readFileSync(FILE, 'utf8')));
});

test('没开掷骰：run 是空、是 enabled:false，页面一个字都不动', async () => {
  for (const r of [null, undefined, SAMPLES['没开掷骰']]) {
    const p = page({});
    p._applyRunPanels(r, R);
    assert.deepEqual([p.sets, p.calls, p._runPanels], [[], [], undefined]);
  }
});

test('034 四格：站数和一次答对读服务器，不读页面记的', () => {
  const v = sheet(story(run('圆满', { tally: { first: 3, wrong: 2, act: 8 } })), 'recap').data.v;
  assert.deepEqual(v.facts, [{ v: '8/8', k: '走过的站' }, { v: '2.4', k: '公里' }, { v: '40', k: '分钟' }, { v: '3', k: '一次答对' }]);
});

test('034 没给的格子不出：没有里程、没有计数、没有分数', () => {
  const p = story(run('圆满', { tally: undefined }), { nodes: nodes(8, { puzzleScore: null }) });
  p._topicMeta = {}; p._runElapsedSeconds = () => 0;
  const c = sheet(p, 'recap');
  assert.deepEqual(c.data.v.facts, []);
  assert.equal(find(c.tree(), 'rc__score').length, 0);
  assert.equal(find(c.tree(), 'rc__say').length, 0);
});

test('035 三颗骰子：没定的不出，幸运传进去', () => {
  const c = sheet(story(run('圆满')), 'recap', 'look--paper look-palette--yellow');
  const [box] = find(c.tree(), 'rc__dice');
  assert.equal(box[1].pal, 'yellow');
  assert.deepEqual(box[1].data.dice.map((d) => [d.kind, d.ok]), [['start', true], ['mid', true], ['end', true]]);
  const lucky = sheet(story(run('路上落在幸运面')), 'recap').data.v.dice.dice;
  assert.deepEqual(lucky.map((d) => d.lucky), [false, true]);
  assert.deepEqual(sheet(story(run('路上没过，问要不要重掷')), 'recap').data.v.dice.dice.map((d) => d.kind), ['start']);
  assert.equal(sheet(story(run('还没掷开局')), 'recap').data.v.dice, null);
});

test('036 本局结局：按服务器的代码找名字，找不到写这一版第一句，没掷完不出', () => {
  const end = (r, meta) => { const p = story(r); if (meta) p._lifeEndingMeta = meta; return sheet(p, 'recap').data.v.ending; };
  assert.equal(end(run('圆满')), '等到开门');
  assert.equal(end(run('遗憾'), { code: 'e2', title: '别的结局' }), SAMPLES['遗憾'].ending.lines[0]);
  assert.equal(end(run('圆满', { ending: { version: 'plain', endingId: null, replace: false, lines: [] } })), '');
  assert.equal(find(sheet(story(run('走故事')), 'recap').tree(), 'rc__end').length, 0);
});

test('038 成就：全程一次答对只数有对错的题；提示用了几条服务器没给，不写', () => {
  const chips = (r, data) => sheet(story(r, data), 'recap').data.v.chips;
  const photo = clone(SAMPLES['圆满'].answers); photo[3].kind = 'photo';
  assert.deepEqual(chips(run('圆满', { answers: photo, tally: { first: 7, wrong: 0, act: 8 } })), ['全程一次答对']);
  assert.deepEqual(chips(run('圆满', { stat: { hp: 5, sta: 3, luck: 2 } }), { finishAchievements: [{ name: '第一次走完' }] }), ['生命值全满', '第一次走完']);
  const c = sheet(story(run('圆满')), 'recap');
  assert.deepEqual(c.data.v.chips, []);
  assert.ok(!words(c.tree()).includes('成就'));
});

test('039 收藏：标题带数量，跳过的站不发，下面一排按主题换样子', () => {
  const list = nodes(8); list[2].skipped = true;
  const c = sheet(story(run('圆满'), { nodes: list }), 'recap', 'look--cyber');
  assert.equal(c.data.v.stamps, '一路的车票 7 / 8');
  assert.equal(find(c.tree(), 'keep--ticket').length, 7);
  assert.deepEqual(find(c.tree(), 'keep__n').slice(0, 2).map(flat), ['第1件', '第2件']);
});

test('028 游玩记录：退出重进（页面记的归零）还是服务器的数', () => {
  const p = story(run('圆满', { tally: { first: 3, wrong: 2, act: 8 } }));
  p._right = 0; p._wrongN = 0;
  assert.deepEqual(sheet(p, 'record').data.v.rows.map((r) => r.t), ['已玩 40 分钟', '完成 8 / 8 站', '一次答对 3 题 · 答错 2 次', '拍照 0 张']);
  p._runPanels.run.tally = undefined;
  assert.deepEqual(sheet(p, 'record').data.v.rows.map((r) => r.i), ['时', '照']);
});

test('030 获得道具：左边是这件东西的图；认不出、图没下来就用第一个字', () => {
  const got = (t) => reward(story(run('走故事')), { g: t[3], t, s: '体力 +2 · 已装进背包' });
  const c = got('获得 桂花糕');
  assert.match(find(c.tree(), 'rwd__art')[0][1].src, /items\/cake\.png$/);
  c.onRewardArtErr();
  assert.deepEqual([find(c.tree(), 'rwd__art').length, flat(find(c.tree(), 'rwd__g')[0])], [0, '桂']);
  assert.equal(flat(find(got('获得 钥匙').tree(), 'rwd__g')[0]), '钥');
});

/* 提示：假服务器照 M2-f 的写法，有免单就把下一条标成 DICE */
const DICE = { free: true, costPoints: 0, freeReason: 'DICE' };
function hintPage(r, { layers, receipt, topic } = {}) {
  const now = { layers: layers || [layer(1, 'TEXT'), layer(2, 'TEXT'), layer(3, 'ANSWER', { costPoints: 40 })] };
  const p = story(r, { nodes: nodes(1), game: { nodeId: 9002 } }, (url, method, q) => {
    if (url.endsWith('/use')) { now.layers[q.level - 1] = layer(q.level, 'TEXT', { unlocked: true }); return { code: 200, data: { level: q.level, type: 'TEXT', content: '看带子的断口', chargedPoints: 0 } }; }
    if (url.endsWith('/receipt')) return { code: 200, data: receipt || RECEIPT };
    return { code: 200, data: { ...HELP, ...topic, nodeId: '9002', layers: clone(now.layers) } };
  });
  return { p, now };
}
const settle = async () => { for (let i = 0; i < 8; i += 1) await tick(); };
const open = async (p) => { await p.loadHelpLadder(); p.openHelpPanel(); await settle(); };
const btns = (p) => find(pageTree(p, 'play-help.wxml'), 'hl__btn').map(flat);
const tap = (level) => ({ currentTarget: { dataset: { level } } });
const posts = (p) => p.calls.filter((c) => c[1] === 'POST');

test('024 宠物换来的那条：写是谁换来的，点一次就看，不确认、不充能', async () => {
  const gift = { pet: 'mian', gifts: [{ stop: 2, k: 'hint', n: 1 }], passes: { 2: 1 } };
  const { p } = hintPage(run('走故事', gift), { layers: [layer(1, 'TEXT', DICE), layer(2, 'TEXT')], topic: { hintChallenge: { target: 6 } } });
  await open(p);
  assert.deepEqual(btns(p), ['绵绵换来的，免费']);
  p.tapHelpRow(tap(1)); p.tapHelpRow(tap(1));
  await settle();
  assert.equal(posts(p).length, 1);
  assert.ok(posts(p)[0][0].endsWith('/use'));
  assert.deepEqual(btns(p), ['扣 10 积分', '用 1 点幸运值']);
});

test('024 服务器没标免费就不写免费', async () => {
  const { p } = hintPage(run('走故事', { gifts: [{ stop: 2, k: 'hint', n: 1 }], passes: { 2: 1 } }));
  await open(p);
  assert.deepEqual(btns(p), ['扣 10 积分', '用 1 点幸运值']);
});

test('024 开着提示时宠物送来一条，按钮跟着变', async () => {
  const { p, now } = hintPage(run('走故事'));
  await open(p);
  now.layers[0] = layer(1, 'TEXT', DICE);
  p._applyRunPanels(run('走故事', { gifts: [{ stop: 2, k: 'hint', n: 1 }], passes: { 2: 1 } }));
  await settle();
  assert.deepEqual(btns(p), ['阿蓬换来的，免费']);
});

test('023 用 1 点幸运：只发一次，等服务器换成了才去看，看的那次不收费', async () => {
  const { p, now } = hintPage(run('走故事'));
  await open(p);
  p.tapHelpLuck(tap(1)); p.tapHelpLuck(tap(1));
  p.tapHelpRow(tap(1));
  assert.deepEqual(p.acts, [{ type: 'hint', payload: { stop: 2 } }]);
  assert.equal(posts(p).length, 0);
  now.layers[0] = layer(1, 'TEXT', DICE);
  p._applyRunPanels(run('用幸运换了提示')); p._applyRunPanels(run('用幸运换了提示'));
  await settle();
  assert.equal(posts(p).length, 1);
  assert.equal(p.data.helpPanel.rows[0].content, '看带子的断口');
  assert.equal(p.data.helpPanel.busy, false);
});

test('023 换了但阶梯还标着收费：不自动去看，免得多扣', async () => {
  const { p } = hintPage(run('走故事'));
  await open(p);
  p.tapHelpLuck(tap(1));
  p._applyRunPanels(run('用幸运换了提示'));
  await settle();
  assert.equal(posts(p).length, 0);
  assert.equal(p.data.helpPanel.busy, false);
});

test('023 没换成：松开按钮，还能再点', async () => {
  const { p } = hintPage(run('走故事'));
  await open(p);
  p.tapHelpLuck(tap(1));
  p._applyRunPanels(run('走故事'));
  assert.equal(p.data.helpPanel.busy, false);
  p.tapHelpLuck(tap(1));
  assert.equal(p.acts.length, 2);
  p._luckFree();
});

test('023 幸运不够：按钮在，点不动，也不会误点到扣分；答案、别的站没有这个按钮', async () => {
  const { p } = hintPage(run('走故事', { stat: { hp: 4, sta: 9, luck: 0 } }));
  await open(p);
  const [luck] = find(pageTree(p, 'play-help.wxml'), 'hl__btn--luck');
  assert.match(luck[1].class, /is-no/);
  assert.equal(luck[1].catchtap, 'tapHelpLuck');
  p.tapHelpLuck(tap(1));
  assert.deepEqual([p.acts, posts(p)], [[], []]);
  const last = hintPage(run('走故事'), { layers: [layer(1, 'TEXT', { unlocked: true }), layer(2, 'ANSWER', { costPoints: 40 })] }).p;
  await open(last);
  assert.deepEqual(btns(last), ['扣 40 积分']);
  const away = hintPage(run('走故事', { road: { now: 3, over: false, nodeId: '9003', chapterId: '701' } })).p;
  await open(away);
  assert.deepEqual(btns(away), ['扣 10 积分']);
});

test('026 现在能拿几分：直接看得见，数是服务器的；不计分就不写', async () => {
  const { p } = hintPage(run('走故事'));
  await open(p);
  assert.equal(flat(find(pageTree(p, 'play-help.wxml'), 'hl__score')[0]).replace(/\s+/g, ' '), '这一站现在能拿 80 分');
  const none = hintPage(run('走故事'), { receipt: { scoreState: 'NOT_SCORED', netScore: null } }).p;
  await open(none);
  assert.equal(flat(find(pageTree(none, 'play-help.wxml'), 'hl__score')[0]), '分数明细');
});

test('024 打开时重读，上次没确认的那条还标着没确认', async () => {
  const { p } = hintPage(run('走故事'));
  await p.loadHelpLadder();
  p._helpRemember(p._helpCapture(), 'use', 1, 'h-old');
  p.openHelpPanel(); await settle();
  assert.equal(p.data.helpPanel.rows[0].pending, true);
  p._helpForget(p._helpCapture(), 'use', 1);
});

test('040 我的状态：三条、雷达、三格都读这一局，不再请求角色卡', () => {
  const p = story(run('走故事', { tally: { first: 1, wrong: 0, act: 1 } }), { themeBag: { names: { hp: '心气' }, actions: 4 } });
  p.calls.length = 0;
  p.openCharOverlay();
  const { pop } = p.data.charOv.view;
  assert.deepEqual(pop.bars.map((b) => [b.k, b.n, b.v, b.m]), [['hp', '心气', 4, 5], ['sta', '体力', 9, 10], ['luck', '幸运值', 1, 5]]);
  assert.deepEqual(pop.facts.map((f) => f.v + f.k), ['4行动次数', '1/8走过的站', '1一次答对']);
  assert.deepEqual(pop.radar.labels.map((l) => l.t), ['心气', '体力', '幸运', '眼力', '脚程']);
  assert.deepEqual(pop.acts.map((a) => a.text), ['打开背包', '好的']);
  assert.deepEqual(p.calls, []);
  p._applyRunPanels(run('满幸运'));
  assert.equal(p.data.charOv.view.pop.bars[2].v, SAMPLES['满幸运'].stat.luck);
});

test('040 分点以前没有数，不打开', () => {
  const p = story(run('还没掷开局'));
  p.openCharOverlay();
  assert.equal(p.data.charOv.show, false);
});

test('041 最近四次变化：新的在前，一样的两句都留着；没有变化时是原来那句', () => {
  const log = ['一次答对 +1', '走到旧书店 -1', '一次答对 +1', '答错 -1', '换提示 -1'].map((text) => ({ text }));
  const p = story(run('走故事', { log }));
  p.openCharOverlay();
  const chips = find(pageTree(p, 'play-overlays.wxml'), 'ccp__chip').map(flat);
  assert.deepEqual(chips.map((t) => t.replace(/\u200b/g, '')), ['一次答对 +1', '走到旧书店 -1', '一次答对 +1', '答错 -1']);
  assert.equal(new Set(chips).size, 4);
  p._applyRunPanels(run('走故事', { log: [] }));
  assert.match(p.data.charOv.view.pop.log[0], /^答错会掉生命值/);
});

test('急停：中途关掉掷骰，面板回到老样子', async () => {
  const { p } = hintPage(run('走故事'));
  await open(p);
  p._applyRunPanels(SAMPLES['没开掷骰']);
  await settle();
  p.openHelpPanel(); await settle();
  assert.equal(p._runPanels, null);
  assert.deepEqual(btns(p), ['扣 10 积分']);
  assert.equal(flat(find(pageTree(p, 'play-help.wxml'), 'hl__score')[0]), '分数明细');
});

test('26 个样例状态都能开这几张面板，不报错', () => {
  Object.keys(SAMPLES).forEach((name) => {
    const p = story(run(name));
    ['record', 'rewards', 'hints', 'recap', 'settings'].forEach((k) => sheet(p, k).tree());
    p.openCharOverlay();
  });
});

test('体积：panel-run 不算替身 ≤ 6 KB', () => {
  assert.ok(fs.statSync(path.join(at('pages/playrun/components/panel-run'), 'index.js')).size <= 6144);
});
