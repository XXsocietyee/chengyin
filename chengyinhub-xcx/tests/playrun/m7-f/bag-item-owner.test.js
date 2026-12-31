'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig');
const { find } = require('./wxml-tree');
const { clickMixin } = require('../../../pages/play/utils/play-lazy');
const actions = require('../../../pages/playkit/utils/theme-backpack-acts');
const panel = require('../../../pages/playrun/components/panel-items');

function fixture(load = async () => actions, withoutRun = false) {
  const page = rig.page({ dice: { on: true } }), sent = [];
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {});
  bag.selectOwnerComponent = () => page;
  bag._attached = true;
  bag._syncSheet = () => {};
  page._playOwner = 'a';
  page._isPlayAccountCurrent = () => true;
  page._showGains = () => {};
  page._themeCommand = op => sent.push(op);
  page.onDiceAct = e => { sent.push(e.detail.payload.do); page._freeBagJob(); };
  const held = { id: 'a', name: 'A', stop: 1, in: 'bag', stat: 'hp', d: 1 };
  function show(open) {
    page.setData({ themeBackpackOpen: open });
    bag.setData({ bag: page.data.themeBag, show: open });
  }
  function enter(sessionId, items = [held]) {
    show(false);
    page._routeState = { sessionId, version: 1 };
    page._applyBagRun({ enabled: true, sessionId, stateVersion: 1, items, road: {}, zero: [], stat: { hp: 1 }, caps: { hp: 5 } }, panel);
    show(true);
  }
  if (!withoutRun) enter('11');
  const host = rig.bagTree(page)[0].find(n => n[0] === 'proto-bag');
  const handler = host[1]['bind:action'];
  const lazy = clickMixin(load, [handler]).methods(rig.kit.kit(assert.fail));
  // 保留渲染时的整份 dataset，让初次分包加载与换局交错。
  function tap(cls, operation, index = 0) {
    const [, attrs] = find(bag.tree(), cls).filter(([, a]) => a['data-operation'] === operation)[index];
    const dataset = {};
    for (const k of Object.keys(attrs)) if (k.startsWith('data-')) dataset[k.slice(5)] = attrs[k];
    const data = rig.clone(dataset);
    return () => bag[attrs.bindtap]({ currentTarget: { dataset: data } });
  }
  function queue() {
    const [name, detail] = bag.events.shift();
    assert.equal(name, 'action');
    return lazy[handler].call(page, { detail: rig.clone(detail) });
  }
  const open = () => tap('pb-slot')();
  const discard = () => { open(); tap('pb-sbtn', 'DISCARD')(); return queue(); };
  return { page, bag, sent, enter, held, show, tap, open, queue, discard };
}

test('同编号换局：旧按钮和旧格子失效，当前按钮只执行一次', async () => {
  const f = fixture();
  const old = f.tap('pb-slot');
  old();
  const drop = f.tap('pb-sbtn', 'DISCARD');
  f.enter('12');
  assert.equal(f.bag.data.detail, null);
  old();
  assert.equal(f.bag.data.detail, null);
  f.open();
  drop();
  assert.deepEqual(f.bag.events, []);
  f.tap('pb-sbtn', 'DISCARD')();
  await f.queue();
  assert.deepEqual(f.sent, ['drop']);
});

test('等分包时关闭、同局重入或换局，旧丢弃不得执行', async () => {
  for (const next of ['12', '11', null]) {
    const f = fixture();
    const pending = f.discard();
    if (next) f.enter(next);
    else f.show(false);
    await pending;
    assert.deepEqual(f.sent, []);
  }
});

test('局内物品移除、来源变化或权限收回后不转个人操作', async () => {
  for (const change of [
    p => p._applyBagRun({ ...p._bagRun.run, items: [] }, panel),
    p => { p._bagRun = null; },
    p => { p._bagRun.run.items = null; },
    p => { p.data.themeBag.items[0].in = ''; },
    p => { p._bagRun.run.items[0].from = 'ask'; },
    p => { p._bagRun.run.items[0].in = 'wait'; },
    p => { p.data.themeBag.items[0].canDiscard = false; },
    p => { p.data.themeBag.items = []; },
    p => { p._isPlayAccountCurrent = () => false; },
  ]) {
    const f = fixture();
    const pending = f.discard();
    change(f.page);
    await pending;
    assert.deepEqual(f.sent, []);
  }
});

test('当前使用、丢弃和待领点击各一次', async () => {
  const f = fixture();
  f.open();
  f.tap('pb-sbtn', 'USE')();
  await f.queue();
  await f.discard();
  f.enter('11', [{ ...f.held, in: 'wait' }]);
  f.tap('pb-btn', 'RECEIVE')();
  await f.queue();
  assert.deepEqual(f.sent, ['use', 'drop', 'take']);
});

test('同名的主题物品和局内物品各走原入口', async () => {
  const f = fixture();
  f.page._applyThemeView({ sessionId: 11, version: 1, status: 'ACTIVE', inventoryEnabled: true,
    allowDiscard: true, contents: [{ kind: 'ITEM', id: 'a', name: 'A', quantity: 1 }] });
  f.show(true);
  f.open();
  f.tap('pb-sbtn', 'DISCARD')();
  f.bag.events[0][1].run = true;
  await f.queue();
  assert.deepEqual(f.sent, []);
  await f.discard();
  assert.deepEqual(f.sent, ['DISCARD']);
});

for (const op of ['USE', 'DISCARD']) {
  const other = op === 'USE' ? 'DISCARD' : 'USE';
  const click = (f, action, index = 0) => {
    f.tap('pb-slot', undefined, index)();
    f.tap('pb-sbtn', action)();
    return f.queue();
  };

  test(op + ' 换局前后共等一次加载，只执行新局的另一动作', async () => {
    let release, loads = 0;
    const gate = new Promise(resolve => { release = resolve; });
    const f = fixture(() => { loads++; return gate; });
    const a = click(f, op);
    await Promise.resolve();
    f.enter('12');
    const b = click(f, other);
    assert.deepEqual(f.sent, []);
    release(actions);
    assert.deepEqual(await Promise.all([a, b]), [false, true]);
    assert.equal(loads, 1);
    assert.deepEqual(f.sent, [other === 'USE' ? 'use' : 'drop']);
  });

  test(op + ' 局内物品消失时不改用同号个人物品，当前个人点击照常', async () => {
    for (const mode of ['plain', 'empty', 'mixed']) {
      const f = fixture();
      f.show(false);
      if (mode === 'plain') f.page._applyBagRun(null);
      else f.enter('11', mode === 'mixed' ? [f.held] : []);
      f.page._applyThemeView({ sessionId: 11, version: 1, status: 'ACTIVE', inventoryEnabled: true,
        allowDiscard: true, contents: [{ kind: 'ITEM', id: 'run:1', name: 'A', quantity: 1, stat: 'HP' }] });
      f.show(true);
      if (mode === 'mixed') {
        const late = click(f, op, 1);
        f.page._applyBagRun({ ...f.page._bagRun.run, items: [] }, panel);
        f.show(true);
        assert.equal(await late, false);
        assert.deepEqual(f.sent, []);
      }
      await click(f, op);
      await click(f, op);
      assert.deepEqual(f.sent, [op, op]);
    }
  });
}

test('结束后局内待领不触发领取，获准的个人待领仍打开确认', async () => {
  const f = fixture();
  f.enter('11', [{ ...f.held, in: 'wait' }]);
  f.page._applyThemeView({ sessionId: 11, version: 1, status: 'COMPLETED', inventoryEnabled: true,
    pending: { gift: { itemId: 'a', quantity: 1 } }, allowedActions: [{ operation: 'RECEIVE', contentId: 'gift' }] });
  f.show(true);
  f.tap('pb-btn', 'RECEIVE', 1)();
  assert.equal(await f.queue(), false);
  assert.ok(!f.page.data.themePendingClaim);
  f.tap('pb-btn', 'RECEIVE')();
  assert.equal(await f.queue(), true);
  assert.equal(f.page.data.themePendingClaim.source, 'gift');
  assert.deepEqual(f.sent, []);
});

test('同编号的两个格子各自可操作，个人待领也可用同样的编号', async () => {
  const f = fixture();
  f.page._applyThemeView({ sessionId: 11, version: 1, status: 'ACTIVE', inventoryEnabled: true,
    contents: [{ kind: 'ITEM', id: 'run:1', name: 'A', quantity: 1, stat: 'HP' }],
    pending: { 'run:1': { itemId: 'a', quantity: 1 } } });
  f.show(true);
  assert.notEqual(f.bag.data.gridItems[0].rowKey, f.bag.data.gridItems[1].rowKey);
  assert.notEqual(f.bag.data.gridItems[0].id, f.bag.data.gridItems[1].id);
  for (const index of [1, 0]) {
    f.tap('pb-slot', undefined, index)();
    f.show(true);
    f.tap('pb-sbtn', 'USE')();
    await f.queue();
  }
  f.tap('pb-btn', 'RECEIVE')();
  await f.queue();
  assert.deepEqual(f.sent, ['use', 'USE', 'RECEIVE']);
});

for (const status of ['ACTIVE', 'COMPLETED']) test(status + ' 待领换物换量后旧击失效，原物重绘仍可领', async () => {
  for (const look of ['paper', 'stardust', 'survival', 'cyber']) for (const dice of [false, true]) {
    for (const delayed of [false, true]) for (const change of ['same', 'item', 'quantity', 'back']) {
      const f = fixture();
      if (!dice) { f.show(false); f.page._applyBagRun(null); }
      f.bag.setData({ lookClass: 'look--' + look + (dice ? ' look-dice' : '') });
      const draw = (itemId, quantity) => {
        f.page._applyThemeView({ sessionId: 11, version: 1, status, inventoryEnabled: true,
          pending: { gift: { itemId, name: 'A', quantity } }, allowedActions: [{ operation: 'RECEIVE', contentId: 'gift' }] });
        f.show(true);
      };
      draw('a', 1);
      const old = f.tap('pb-btn', 'RECEIVE');
      if (delayed) old();
      const pending = delayed && f.queue();
      if (delayed) await Promise.resolve();
      if (change === 'back') draw('b', 1);
      const id = change === 'item' ? 'b' : 'a', count = change === 'quantity' ? 2 : 1;
      draw(id, count);
      if (delayed) await pending;
      else {
        old();
        if (f.bag.events.length) await f.queue();
      }
      if (change !== 'same') {
        assert.deepEqual(f.sent, []);
        assert.ok(!f.page.data.themePendingClaim);
        f.tap('pb-btn', 'RECEIVE')();
        await f.queue();
      }
      assert.deepEqual(f.sent, status === 'ACTIVE' ? ['RECEIVE'] : []);
      if (status === 'COMPLETED') {
        assert.equal(f.page.sets.filter(patch => patch.themePendingClaim).length, 1);
        const reward = f.page.data.themePendingClaim.reward;
        assert.deepEqual([reward.itemId, reward.quantity], [id, count]);
      }
    }
  }
});

function definition(type, path) {
  const previous = global[type], file = rig.at(path);
  let def;
  global[type] = value => { def = value; };
  try { delete require.cache[file]; require(file); } finally { global[type] = previous; }
  return def;
}

function foreground({ page, bag }) {
  const host = definition('Page', 'pages/play/index.js');
  const life = definition('Component', 'pages/playkit/components/proto-bag/index.js').pageLifetimes;
  for (const [name, fn] of Object.entries(host)) {
    if (['onHide', 'onShow', '_suspendForeground'].includes(name)) page[name] = fn;
    else if (typeof fn === 'function' && !page[name]) page[name] = () => {};
  }
  page._playMember = () => page._playOwner;
  page.data.chapStory = { show: false };
  page.onHide();
  life?.hide?.call(bag);
  assert.equal(page._themeHidden, true);
  return () => { page.onShow(); life?.show?.call(bag); };
}

for (const queued of [false, true]) for (const step of ['换局', '隐藏', '返回']) {
  for (const dice of step === '换局' ? [false] : [false, true]) {
    for (const op of ['USE', 'DISCARD', 'RECEIVE', '结束待领']) {
      test([step, dice ? '混合背包' : '仅主题物品', op, queued ? '已排队' : '迟到触摸'].join(' '), async () => {
        let release, loads = 0;
        const gate = new Promise(resolve => { release = resolve; });
        const f = fixture(() => { loads++; return gate; }, !dice);
        const { page, bag, sent } = f, ended = op === '结束待领';
        const receive = ended || op === 'RECEIVE';
        const read = async (sessionId, open) => {
          rig.answers.push({ code: 200, data: { sessionId, version: 1, status: ended ? 'COMPLETED' : 'ACTIVE',
            inventoryEnabled: true, allowDiscard: true, pending: { gift: { itemId: 'a', quantity: 1 } },
            allowedActions: [{ operation: 'RECEIVE', contentId: 'gift' }],
            contents: [{ kind: 'ITEM', id: 'a', name: 'A', quantity: 1, stat: 'HP' }] } });
          const result = open ? page.openThemeBackpack() : page.refreshThemeBackpack();
          const props = () => rig.bagTree(page)[0].find(n => n[0] === 'proto-bag')[1];
          if (open) bag.setData({ show: props().show });
          assert.ok(await result);
          assert.equal(props().show, true);
          bag.setData({ bag: props().bag });
        };
        const button = () => {
          if (receive) return f.tap('pb-btn', 'RECEIVE');
          if (!bag.data.detail) f.open();
          return f.tap('pb-sbtn', op);
        };
        await read(11, !dice);
        const old = button();
        if (queued) old();
        const late = queued && f.queue();
        await Promise.resolve();
        const resume = step === '换局' ? null : foreground(f);
        if (!resume) {
          // 路线确认新局后再读背包，保持原面板，只刷新物品。
          assert.deepEqual(sent, []);
          assert.ok(!page.data.themePendingClaim);
          page._routeState = require('../../../pages/play/utils/play-route-state').normalizeRouteState({ sessionId: 12, version: 1 });
          await read(12, false);
          assert.equal(page._routeState.sessionId, '12');
          assert.equal(String(page.data.themeBag.sessionId), page._routeState.sessionId);
        }
        if (step === '返回') resume();
        if (!queued) { old(); assert.deepEqual(bag.events, []); }
        const current = () => { button()(); return f.queue(); };
        const fresh = step !== '隐藏' && current();
        release(actions);
        if (queued) assert.equal(await late, false);
        if (step === '隐藏') { resume(); await current(); }
        else await fresh;
        assert.equal(loads, 1);
        assert.deepEqual(sent, ended ? [] : [op]);
        assert.equal(page.sets.filter(patch => patch.themePendingClaim).length, ended ? 1 : 0);
      });
    }
  }
}

for (const on of [false, true]) for (const op of ['USE', 'DISCARD', 'RECEIVE', '结束待领']) test((on ? '掷骰' : '普通') + '同局前台重连后原面板可点击 ' + op, async () => {
  const f = fixture(undefined, true), { page, bag } = f, ended = op === '结束待领';
  page.data.dice.on = on;
  if (on) page._routeState = { sessionId: '11', version: 1 };
  page._applyThemeView({ sessionId: 11, version: 1, status: ended ? 'COMPLETED' : 'ACTIVE',
    inventoryEnabled: true, allowDiscard: true, pending: { gift: { itemId: 'a', quantity: 1 } },
    allowedActions: [{ operation: 'RECEIVE', contentId: 'gift' }],
    contents: [{ kind: 'ITEM', id: 'a', name: 'A', quantity: 1, stat: 'HP' }] });
  f.show(true);
  // 只模拟同局重读推进加载代次，不重开面板或重发属性。
  page.data.nodes = [{}];
  page.loadData = () => { page._playLoadEpoch = (page._playLoadEpoch || 0) + 1; };
  assert.ok(require('../../../pages/play/utils/street-conditions').methods._keepShownOnNetFail.call(page, { netFail: true }));
  require('../../../pages/playkit/utils/street-conditions-lazy').methods()._netBack.call(page, false);
  assert.equal(page._playLoadEpoch, 1);
  if (ended || op === 'RECEIVE') f.tap('pb-btn', 'RECEIVE')();
  else { f.open(); assert.ok(bag.data.detail); f.tap('pb-sbtn', op)(); }
  assert.equal(bag.events.length, 1);
  await f.queue();
  assert.deepEqual(f.sent, ended ? [] : [op]);
  assert.equal(page.sets.filter(patch => patch.themePendingClaim).length, ended ? 1 : 0);
});

const personal = { sessionId: 11, version: 1, status: 'ACTIVE', inventoryEnabled: true, allowDiscard: true,
  contents: [{ kind: 'ITEM', id: 'a', name: 'A', quantity: 1, stat: 'HP' }],
  pending: { gift: { itemId: 'a', quantity: 1 } } };

for (const mode of [{}, { carol: true }, { isPreview: true }, { isMock: true }]) {
  test('未启用物品保护时保留原格子和点击 ' + (Object.keys(mode)[0] || '普通'), async () => {
    const f = fixture(undefined, true), { page, bag } = f;
    Object.assign(page.data, { dice: { on: !!Object.keys(mode).length } }, mode);
    page._applyThemeView(personal);
    f.show(true);
    const props = rig.bagTree(page)[0].find(n => n[0] === 'proto-bag')[1];
    assert.equal(props.bag, page.data.themeBag);
    assert.equal(props.nodes, page.data.nodes);
    bag.setData({ bag: props.bag, nodes: props.nodes });
    assert.deepEqual(bag.data.gridItems, page.data.themeBag.items);
    assert.ok(!('itemEpoch' in page._panelKey));
    f.open();
    f.tap('pb-sbtn', 'USE')();
    assert.deepEqual(bag.events[0], ['action', { operation: 'USE', id: 'a' }]);
    await f.queue();
    f.tap('pb-btn', 'RECEIVE')();
    assert.deepEqual(bag.events[0], ['action', { operation: 'RECEIVE', id: 'gift' }]);
    await f.queue();
    assert.deepEqual(f.sent, ['USE', 'RECEIVE']);
    if (mode.carol) {
      bag.setData({ carol: { bag: [{ id: 'b', name: 'B' }] } });
      assert.ok(bag.data.gridItems.every(i => !('tap' in i || 'rowKey' in i)));
      f.tap('pb-slot', undefined, 1)();
      f.tap('pb-sbtn', 'DISCARD')();
      assert.deepEqual(bag.events, [['carol', { id: 'b' }]]);
    }
  });
}

for (const on of [true, false]) for (const queued of [false, true]) {
  test((on ? '关骰' : '开骰') + (queued ? '分包排队' : '迟到触摸') + '只接受新面板', async () => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const f = fixture(() => gate, true), { page } = f;
    page.data.dice.on = on;
    page._routeState = { sessionId: '11', version: 1 };
    page._applyThemeView(personal);
    f.show(true);
    f.open();
    const old = f.tap('pb-sbtn', 'USE');
    if (queued) old();
    const late = queued && f.queue();
    await Promise.resolve();
    f.show(false);
    page.data.dice.on = !on;
    f.show(true);
    f.open();
    if (!queued) { old(); assert.deepEqual(f.bag.events, []); }
    f.tap('pb-sbtn', 'DISCARD')();
    const current = f.queue();
    release(actions);
    if (queued) assert.equal(await late, false);
    await current;
    assert.deepEqual(f.sent, ['DISCARD']);
  });
}

test('挂载后无标记的动作不执行，关骰后旧局物品也不进入个人背包', async () => {
  const f = fixture();
  const bare = { detail: { operation: 'USE', id: 'run:1' } };
  assert.equal(await f.page.onThemeBagAction(bare), false);
  const late = f.discard();
  f.show(false);
  f.page._applyBagRun(null);
  f.page.data.dice.on = false;
  f.page._applyThemeView({ ...personal, contents: [{ ...personal.contents[0], id: 'run:1' }] });
  f.show(true);
  assert.equal(await late, false);
  assert.deepEqual(f.sent, []);
  await f.discard();
  assert.deepEqual(f.sent, ['DISCARD']);
});

test('按钮版未挂载背包时只接受本局持有物的直接使用', async () => {
  const p = rig.page({ dice: { on: true } }), run = { enabled: true, sessionId: '11', road: {}, zero: [], answers: [],
    stat: { hp: 1 }, caps: { hp: 5 }, items: [{ id: 'a', name: 'A', stop: 1, in: 'bag', stat: 'hp', d: 1 }] };
  p._applyBagRun(run, panel);
  const sent = [], use = { detail: { operation: 'USE', id: 'run:1' } };
  p.onDiceAct = e => { sent.push(e.detail.payload.do); p._freeBagJob(); };
  p._plain = { run: { ...run } };
  assert.equal(await p.onThemeBagAction(use), false);
  p._plain.run = run;
  assert.equal(await p.onThemeBagAction({ ...use, type: 'action' }), false);
  assert.equal(await p.onThemeBagAction({ detail: { ...use.detail, operation: 'DISCARD' } }), false);
  assert.equal(await p.onThemeBagAction(use), true);
  const f = fixture();
  f.page._plain = { run: f.page._bagRun.run };
  for (const open of [true, false, true]) {
    f.show(open);
    for (const operation of ['USE', 'DISCARD']) assert.equal(await f.page.onThemeBagAction({ detail: { operation, id: 'run:1' } }), false);
  }
  assert.deepEqual(f.sent, []);
  assert.deepEqual(sent, ['use']);
});

for (const queued of [false, true]) for (const redraw of [false, true]) {
  test('同面板关骰再开只认新按钮，已排队=' + queued + '，关时重绘=' + redraw, async () => {
    let release;
    const wait = new Promise(resolve => { release = resolve; });
    const f = fixture(() => wait), { page, bag } = f;
    f.open();
    const old = f.tap('pb-sbtn', 'USE');
    if (queued) old();
    const late = queued && f.queue();
    await Promise.resolve();
    const { run } = page._bagRun;
    page._applyBagRun(null);
    page.setData({ dice: { on: false } });
    if (redraw) bag.setData({ bag: page.data.themeBag });
    page.setData({ dice: { on: true } });
    page._applyBagRun(run, panel);
    bag.setData({ bag: page.data.themeBag });
    if (!bag.data.detail) f.open();
    if (!queued) { old(); assert.deepEqual(bag.events, []); }
    f.tap('pb-sbtn', 'DISCARD')();
    const now = f.queue();
    release(actions);
    if (queued) assert.equal(await late, false);
    assert.equal(await now, true);
    assert.deepEqual(f.sent, ['drop']);
  });
}

for (const bound of [false, true]) for (const path of ['新点击', '刷新失败', '旧按钮', '已排队']) {
  for (const op of ['USE', 'DISCARD', 'RECEIVE', '结束待领']) {
    test(['关骰保留面板', bound ? '空局内背包' : '未绑定局内背包', path, op].join(' '), async () => {
      const queued = path === '已排队', stale = queued || path === '旧按钮';
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      const f = fixture(() => gate, true), { page, bag, sent } = f;
      const host = definition('Page', 'pages/play/index.js');
      for (const k of ['_diceOff', '_diceFree', '_diceReleaseHost', '_dicePetOff', '_dicePanels', '_applyRunPanels']) page[k] = host[k];
      page._quizQuit = require('../../../pages/playrun/story/quiz').methods({})._quizQuit;
      for (const k of ['_diceLeft', '_goEnd', '_seatOff', '_diceHush', '_plainStop', '_quizMove', '_orderDone']) page[k] = () => {};
      Object.assign(page, require('../../../pages/playrun/story/bag').methods(panel, { toast: assert.fail }));
      page.data.clueDrawer = {};
      page._routeState = { sessionId: '11', version: 1 };
      if (bound) page._applyBagRun({ enabled: true, sessionId: '11', items: [], road: {}, zero: [] }, panel);
      const ended = op === '结束待领', receive = ended || op === 'RECEIVE';
      page._applyThemeView({ ...personal, status: ended ? 'COMPLETED' : 'ACTIVE',
        allowedActions: [{ operation: 'RECEIVE', contentId: 'gift' }] });
      const props = () => rig.bagTree(page)[0].find(n => n[0] === 'proto-bag')[1];
      const draw = (before = {}) => {
        const patch = {};
        for (const [key, value] of Object.entries(props())) {
          const name = key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          if (name in bag.data && value !== before[key]) patch[name] = value;
        }
        bag.setData(patch);
      };
      page.setData({ themeBackpackOpen: true });
      draw();
      const button = () => {
        if (receive) return f.tap('pb-btn', 'RECEIVE');
        f.open();
        assert.ok(bag.data.detail, '当前物品应能打开详情');
        return f.tap('pb-sbtn', op);
      };
      assert.equal(bag.data.nodes.diceActive, true);
      assert.equal(bag.data.nodes.list, page.data.nodes);
      assert.ok(!('diceActive' in page.data.themeBag));
      const old = stale && button();
      if (queued) old();
      const late = queued && f.queue();
      await Promise.resolve();
      // 仅传递宿主本次更新的属性，不重发 show 或额外刷新背包。
      const raw = page.setData;
      page.setData = (patch, cb) => {
        const before = props();
        raw.call(page, patch, cb);
        draw(before);
      };
      const freed = [];
      for (const key of ['_diceLook', '_diceWallet']) page[key] = { free: () => freed.push(key) };
      host._dicePage.call(page).off();
      assert.deepEqual(freed, ['_diceLook', '_diceWallet']);
      assert.equal(page._dice, null);
      assert.equal(page._diceLook, null);
      assert.equal(page._diceWallet, null);
      if (path === '刷新失败') {
        rig.answers.push({ netFail: true });
        assert.equal(await page.refreshThemeBackpack(), false);
      }
      page.setData = raw;
      assert.equal(page.data.dice.on, false);
      assert.equal(bag.data.nodes, page.data.nodes);
      assert.equal(bag.data.bag, page.data.themeBag);
      assert.ok(!('diceActive' in bag.data.bag));
      assert.equal(props().show, true);
      assert.ok(!page._bagRun);
      release(actions);
      if (queued) assert.equal(await late, false);
      else (old || button())();
      if (stale) assert.deepEqual(bag.events, []);
      else {
        assert.deepEqual(bag.events, [['action', { operation: receive ? 'RECEIVE' : op, id: receive ? 'gift' : 'a' }]]);
        await f.queue();
      }
      assert.deepEqual(sent, stale || ended ? [] : [op]);
      assert.equal(page.sets.filter(patch => patch.themePendingClaim).length, !stale && ended ? 1 : 0);
    });
  }
}
