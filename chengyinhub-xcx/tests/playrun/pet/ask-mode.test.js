// node --test tests/playrun/pet/ask-mode.test.js。只挂真实组件，用合成局状态和仓库的假时钟。
const test = require('node:test');
const A = require('node:assert/strict');
const root = require('path').resolve(__dirname, '../../..');
const { createEnv } = require('./lib/host.js');
const { LEG, IDS } = require('./lib/player.js');
const games = require('../../../pages/playrun/components/run-pet-mode/games/index.js');
const { askChoices } = require('../../../pages/playrun/components/panel-items/index.js');
const { nameOf } = require('../../../pages/playrun/components/panel-items/index.js');
const text = require('./lib/wxml.js').text;
const tea = { id: 'tea', stop: 1, name: '热茶', in: 'bag', stat: 'sta', d: 2 };
const ask = { open: '你好', more: '下次见', items: [
  { q: '甲', say: '一' }, { q: '不完整' },
  { q: '乙', say: '二', back: [{ t: '晴', say: '晒太阳' }, { t: '雨', say: '打伞' }] }
] };

async function open(items = [], play = 'ask', look = 'paper', config = ask) {
  const env = createEnv({ root, size: { w: 320, h: 568 } });
  const data = { seed: 9, anchor: 'A', leg: { ...LEG(play), stop: 3, arrived: true, got: true, ask: config } };
  const sessionId = '9';
  const props = run => ({
    run: { sessionId, ...run },
    data: { ...data, offer: { session: sessionId, stop: data.leg.stop, items: askChoices(run, [], nameOf) } }
  });
  const inst = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, look, pet: 'peng', ...props({ items })
  });
  const update = run => inst.props(props(run));
  const wait = ms => env.clock.wait(ms);
  const find = c => inst.find(n => String(n.at.class).split(' ').includes('rm__' + c));
  const tap = n => { A.ok(n, play + ' 缺少按钮'); inst.tap(n); };
  const s = inst.self, options = () => find('opt').map(text);
  const pick = t => tap(find('opt').find(n => text(n) === t));
  const events = n => inst.events.filter(e => e.n === n).map(e => e.d);
  await wait(1800);
  tap(find('part')[0]);
  A.equal(s.gs.id, play);
  return { inst, s, data, update, wait, find, tap, pick, options, events, clean() {
    A.deepEqual(env.errors, []);
    A.equal(env.clock.count(), 0);
  } };
}

test('只出示已入包物品，追问前没有选项或回答，出示不消耗主问题、不上报', async () => {
  const items = [tea, { ...tea, id: 'a', in: 'wait', name: '未领取' }, { ...tea, pending: true, name: '待定' }];
  const x = await open(items);
  const before = x.options();
  A.deepEqual(before, ['甲', '乙', '出示']);
  x.pick('出示');
  A.deepEqual(x.options(), ['收起', '热茶']);
  x.pick('收起');
  A.deepEqual(x.options(), before);
  x.pick('出示');
  x.pick('热茶');
  await x.wait(500);
  A.deepEqual(x.options(), ['哪儿来的？', '能补什么？']);
  A.doesNotMatch(x.inst.text(), /体力|未领取|待定|晒太阳|打伞/);
  const old = x.find('opt')[1];
  x.tap(old);
  await x.wait(500);
  A.equal(x.s.data.log.at(-1).t, '体力 +2');
  x.tap(old);
  A.deepEqual(x.options(), before);
  A.deepEqual(x.events('act'), []);
  A.deepEqual(x.s.gs.left, [0, 1]);
  A.deepEqual(x.s.data.run.items, items);
  x.s.back();
  x.clean();
});

test('背包更新、同名物品、晚到旧点击和切站隔离', async () => {
  const x = await open([null, { ...tea, in: 'wait' }, { ...tea, name: '' }], 'ask', 'cyber');
  A.deepEqual(x.options(), ['甲', '乙']);
  const part = { id: 'key', name: tea.name, stop: 3, in: 'bag', from: 'part' };
  x.update({ items: [tea, part] });
  await x.wait(80);
  x.pick('出示');
  A.deepEqual(x.options(), ['收起', '热茶 · 1', '热茶 · 3']);
  const stale = x.find('opt')[1];
  x.update({ items: [part] });
  x.tap(stale);
  A.deepEqual(x.options(), ['收起', '热茶']);
  x.pick('热茶');
  await x.wait(500);
  x.pick('在哪儿用？');
  await x.wait(500);
  A.equal(x.s.data.log.at(-1).t, '第3站用的零件。');
  const old = x.find('opt')[0];
  x.inst.props({ data: { ...x.data, leg: { ...x.data.leg, stop: 4 } } });
  x.tap(x.find('part')[0]);
  x.tap(old);
  A.deepEqual(x.s.data.log, []);
  A.deepEqual(x.events('act'), []);
  x.s.back();
  x.clean();
});

test('同站同名同编号，问话赠品和普通物品可分别辨认、出示', async () => {
  const x = await open([tea, { ...tea, from: 'ask' }]);
  x.pick('出示');
  A.deepEqual(x.options(), ['收起', '热茶 · 1', '热茶 · 1 · 问话']);
  for (const [label, origin] of [['热茶 · 1 · 问话', '第1站聊着聊着拿到的。'], ['热茶 · 1', '第1站拿到的。']]) {
    x.pick(label);
    await x.wait(500);
    x.pick('哪儿来的？');
    await x.wait(500);
    A.equal(x.s.data.log.at(-1).t, origin);
    x.pick('出示');
  }
  A.deepEqual(x.events('act'), []);
  x.s.back();
  x.clean();
});

test('新局状态先到，旧出示列表不能保留待领物品、撤回的线索或支线', async () => {
  const x = await open();
  x.update({ items: [tea], clue: '合成线索', side: { done: true, gift: '合成赠品' } });
  await x.wait(80);
  x.pick('出示');
  const old = x.find('opt').slice(1);
  A.equal(old.length, 3);
  x.inst.props({ run: { sessionId: '9', items: [{ ...tea, pending: true }], side: { done: false, gift: '合成赠品' } } });
  old.forEach(x.tap);
  await x.wait(500);
  A.deepEqual(x.options(), ['收起']);
  A.doesNotMatch(x.inst.text(), /合成线索|合成赠品|热茶/);
  A.deepEqual(x.events('act'), []);
  x.s.back();
  x.clean();
});

test('仍在包里就能继续追问；失效时撤下待答，迟到的按钮不触发主问话', async () => {
  const x = await open([tea]);
  const { update } = x;
  x.pick('出示');
  x.pick(tea.name);
  await x.wait(500);
  const valid = x.find('opt')[1];
  update({ items: [{ ...tea }], stateVersion: 2 });
  x.tap(valid);
  await x.wait(500);
  A.equal(x.s.data.log.at(-1).t, '体力 +2');

  x.pick('出示');
  x.pick(tea.name);
  await x.wait(500);
  const late = x.find('opt')[0];
  x.tap(late);
  update({ items: [{ ...tea, in: 'wait' }] });
  await x.wait(600);
  A.deepEqual(x.options(), ['甲', '乙']);
  A.doesNotMatch(x.inst.text(), /第1站拿到/);
  x.tap(late);
  A.deepEqual(x.events('act'), []);
  await x.wait(1600);
  A.equal(x.s.gs.pet.act, 'idle');

  update({ items: [tea] });
  await x.wait(80);
  x.pick('出示');
  x.pick(tea.name);
  update({ items: [] });
  await x.wait(600);
  A.deepEqual(x.options(), ['甲', '乙']);
  A.deepEqual(x.s.gs.left, [0, 1]);
  x.s.back();
  x.clean();
});

test('已完成支线和线索的回显也只认仍可见的内容', async () => {
  const x = await open();
  for (const name of ['线索说了什么？', '支线留下了什么？']) {
    x.update({ clue: '旧线索', side: { done: true, gift: '旧支线' } });
    await x.wait(80);
    x.pick('出示');
    x.pick(name);
    x.update({ clue: '新线索', side: { done: false, gift: '旧支线' } });
    await x.wait(600);
    A.doesNotMatch(x.inst.text(), /旧线索|旧支线|新线索/);
    A.deepEqual(x.options(), ['甲', '乙', '出示']);
  }
  A.deepEqual(x.events('act'), []);
  x.s.back();
  x.clean();
});

test('原始序号、两条反问分支、待领取转入包、尾句和正常收场', async () => {
  for (const [choice, reply] of [['晴', '晒太阳'], ['雨', '打伞']]) {
    const x = await open();
    const item = { id: 'bell', stop: 3, from: 'ask', name: '铃铛', in: 'wait' };
    const main = x.find('opt')[1];
    x.tap(main);
    x.tap(main);
    x.update({ items: [item] });
    A.match(x.s.data.toast, /待领取/);
    await x.wait(500);
    A.deepEqual(x.options(), ['晴', '雨']);
    x.pick(choice);
    await x.wait(500);
    A.equal(x.s.data.log.at(-1).t, reply);
    A.deepEqual(x.options(), ['甲']);
    x.update({ items: [{ ...item, in: 'bag' }] });
    await x.wait(80);
    x.pick('出示');
    x.pick('铃铛');
    await x.wait(500);
    x.pick('哪儿来的？');
    await x.wait(500);
    A.match(x.s.data.log.at(-1).t, /第3站.*聊/);
    x.pick('甲');
    await x.wait(3000);
    A.equal(x.s.data.log.at(-1).t, '下次见');
    A.deepEqual(x.events('act').map(e => [e.type, e.payload]), [
      ['pet.ask', { stop: 3, i: 2 }], ['pet.ask', { stop: 3, i: 0 }]
    ]);
    x.pick('聊完了');
    await x.wait(1000);
    A.equal(x.s.data.end.win, true);
    A.equal(x.events('act').filter(e => e.type === 'pet.play').length, 1);
    x.tap(x.find('btn').find(n => text(n) === '回到故事'));
    A.equal(x.events('done')[0].quiz, true);
    x.clean();
  }
});

test('未获得的线索不提示，只有选中已见线索才回显，无上报且可继续主问话', async () => {
  const x = await open();
  const props = async run => { x.update(run); await x.wait(80); };
  await props({ hasClue: true, side: { done: false, gift: '不可见' }, answers: [{ text: '不可见' }] });
  A.deepEqual(x.options(), ['甲', '乙']);
  const visible = { clue: '纸上的记号', side: { done: true, gift: '门边的字' } };
  await props(visible);
  A.doesNotMatch(x.inst.text(), /线索|支线|不可见/);
  x.pick('出示');
  A.doesNotMatch(x.inst.text(), /纸上的记号|门边的字/);
  const stale = x.find('opt')[1];
  await props({});
  x.tap(stale);
  A.deepEqual(x.options(), ['收起']);
  x.pick('收起');
  await props(visible);
  for (const [ask, reply] of [['线索说了什么？', visible.clue], ['支线留下了什么？', visible.side.gift]]) {
    x.pick('出示');
    x.pick(ask);
    await x.wait(500);
    A.equal(x.s.data.log.at(-1).t, reply);
    A.deepEqual(x.options(), ['甲', '乙', '出示']);
  }
  A.deepEqual(x.events('act'), []);
  x.pick('甲');
  A.deepEqual(x.events('act')[0].payload, { stop: 3, i: 0 });
  x.s.back();
  x.clean();
});

test('十句轮换后最新一条仍有独立滚动锚点，空配置不开放', async () => {
  A.equal(games.can({ play: 'ask', ask: { items: [] } }), false);
  const items = Array.from({ length: 10 }, (_, i) => ({ q: '问' + i, say: '说' + i }));
  const x = await open([], 'ask', 'paper', { items });
  for (let i = 0; i < 10; i++) { x.pick('问' + i); await x.wait(500); }
  A.deepEqual(x.events('act').map(e => e.payload.i), items.map((_, i) => i));
  A.equal(x.find('log')[0].at['scroll-into-view'], 'm19');
  A.equal(x.find('msg').at(-1).at.id, 'm19');
  A.deepEqual(x.options(), ['聊完了']);
  x.s.back();
  x.clean();
});

test('14 个玩法从到站按钮进入，退出回到站，再进按返回只回故事一次', async () => {
  A.deepEqual(games.list().sort(), IDS.slice().sort());
  A.equal(IDS.length, 14);
  for (const id of IDS) {
    const x = await open([], id);
    await x.wait(100);
    x.tap(x.find('quit')[0]);
    A.equal(x.s.data.face, 'arrive', id);
    x.tap(x.find('part')[0]);
    A.equal(x.s.gs.id, id);
    A.equal(x.s.back(), true);
    A.equal(x.s.back(), false);
    A.deepEqual(x.events('done').map(d => d.anchor), ['A']);
    A.deepEqual(x.events('act'), []);
    x.clean();
  }
});
