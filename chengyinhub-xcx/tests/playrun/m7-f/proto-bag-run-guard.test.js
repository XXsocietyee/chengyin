'use strict';
// 背包开着时换了一局：旧面板上的点击不能落到新一局，面板要关掉。
const test = require('node:test');
const assert = require('node:assert/strict');
const rig = require('./rig.js');

function open(more) {
  const page = rig.page({ themeBackpackOpen: true, ...more });
  const sent = [];
  Object.assign(page, { _playOwner: 'a', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '11', version: 1 } });
  page._themeCommand = (op, id) => { sent.push([op, id]); return Promise.resolve(true); };
  page._themeGameplayCommand = (input) => { sent.push([input.operation, input.contentId]); return Promise.resolve(true); };
  page.data.themeBag = { ...page.data.themeBag, sessionId: 11, items: [{ id: 'sample', canUse: true, canDiscard: true }],
    actionRows: [{ operation: 'QUEST_START', key: 'q', enabled: true, cancelable: true, kind: 'QUEST', costOptions: [] }] };
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {});
  bag.selectOwnerComponent = () => page;
  bag._attached = true;
  bag._syncSheet = () => {};
  const show = () => bag.setData({ bag: page.data.themeBag, show: true });
  show();
  const hide = () => bag.setData({ show: false });
  return { page, bag, sent, show, hide };
}
const changes = {
  局号: (p) => { p._routeState.sessionId = '12'; },
  账号: (p) => { p._playOwner = 'b'; },
  登录代次: (p) => { p._playLoginContext = { generation: 'next' }; },
  主题: (p) => { p.data.topicId = 8; },
  活动: (p) => { p.data.activityId = 2; },
  掷骰局: (p) => { p._bagRun = { run: { sessionId: '12' } }; },
};
const use = (page) => page.onThemeBagAction({ detail: { operation: 'USE', id: 'sample' } });
const row = { currentTarget: { dataset: { index: 0 } } };

test('同一局里点击照常送出', async () => {
  const { page, sent } = open();
  await use(page);
  await page.onThemeGameplayAction(row);
  assert.deepEqual(sent, [['USE', 'sample'], ['QUEST_START', 'q']]);
  assert.equal(page.data.themeBackpackOpen, true);
});

for (const [name, change] of Object.entries(changes)) {
  for (const [what, click] of Object.entries({ 用物品: use, 开任务: (p) => p.onThemeGameplayAction(row), 取消任务: (p) => p.onThemeCancelGameplayAction(row) })) {
    test(name + '变了，旧面板' + what + '不送出，面板关掉', async () => {
      const { page, sent } = open();
      change(page);
      assert.equal(await click(page), false);
      assert.deepEqual(sent, []);
      assert.equal(page.data.themeBackpackOpen, false);
    });
  }
}

test('换局后点旧格子不开详情，只关面板', () => {
  const { page, bag } = open();
  changes.局号(page);
  bag.openItem({ currentTarget: { dataset: { id: 'sample' } } });
  assert.equal(bag.data.detail, null);
  assert.deepEqual(bag.events.map((e) => e[0]), ['close']);
});

test('换局后旧详情上的按钮不发动作', () => {
  const { page, bag } = open();
  changes.局号(page);
  bag.onAction({ currentTarget: { dataset: { operation: 'DISCARD', id: 'sample' } } });
  assert.deepEqual(bag.events.map((e) => e[0]), ['close']);
});

test('子面板盖住再回来，记的还是打开时那一局', async () => {
  const { page, sent, show, hide } = open();
  hide();                       // 子面板开着：背包没关
  changes.局号(page);
  show();
  assert.equal(await use(page), false);
  assert.deepEqual(sent, []);
});

test('关掉重开后按新一局算', async () => {
  const { page, sent, show, hide } = open();
  page.data.themeBackpackOpen = false; hide();
  changes.局号(page);
  page.data.themeBackpackOpen = true; show();
  await use(page);
  assert.deepEqual(sent, [['USE', 'sample']]);
});

test('打开时还没有局号，后来拿到不算换局', async () => {
  const page0 = open();
  const { page, sent, show, hide } = page0;
  page.data.themeBackpackOpen = false; hide();
  page._routeState = null; page.data.themeBag.sessionId = undefined;
  page.data.themeBackpackOpen = true; show();
  page._routeState = { sessionId: '11', version: 1 };
  await use(page);
  assert.deepEqual(sent, [['USE', 'sample']]);
});

test('圣诞颂歌照旧', async () => {
  const { page, sent } = open({ carol: { bag: [] } });
  changes.局号(page);
  await use(page);
  assert.deepEqual(sent, [['USE', 'sample']]);
});
