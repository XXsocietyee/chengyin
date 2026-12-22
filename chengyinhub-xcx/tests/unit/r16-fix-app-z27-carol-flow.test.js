'use strict';
// z27 真机 圣诞颂歌·西安(device Q55):
// (1) 拒了照片处理同意 →「不拍照，继续？」点「继续」后,卡上写已完成但故事不走,要再点「已完成」才出「没拍照，已继续」。
//     根因:到站的拍照站不是 startStoryGame 开的(_storyOpenNode 为假),自动接走那条只认故事玩法;整屏判定也没开,没人点继续。
// (2) 拾得之后整页跳回第二章章首,拾得卡下面的顶栏写着第一章「马利的鬼魂」。
//     根因:每站完成后 loadData(false) 同页重读,把 data.chapter 换回 chapters[0](第一章);rebuild 拿它比当前章 → 当成换章,
//     _openStory 先按第一章铺一遍,换回第二章时 _landCurrent 落到章首。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const PLAY = path.join(ROOT, 'pages/play/index.js');
let pageConfig;
let requests = [];

global.getApp = () => ({ globalData: {}, getUserID: () => 1, sendRequest: (o) => { requests.push(o); } });
global.wx = {
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getMenuButtonBoundingClientRect: () => ({ top: 20, height: 32 }),
  getStorageSync: () => null, setStorageSync: () => {}, removeStorageSync: () => {},
  showToast: () => {}, vibrateShort: () => {},
  getSetting: ({ success }) => success({ authSetting: {} }),
  createSelectorQuery: () => ({ selectAll: () => ({ boundingClientRect: () => {} }), select: () => ({ boundingClientRect: () => {}, scrollOffset: () => {} }), exec: () => {} }),
  createInnerAudioContext: () => ({ play() {}, pause() {}, stop() {}, onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {}, onWaiting() {}, onCanplay() {}, destroy() {} }),
};
global.Page = (config) => { pageConfig = config; };

function setAtPath(target, rawPath, value) {
  const parts = rawPath.replace(/\[(\d+)\]/g, '.$1').split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i += 1) { if (cursor[parts[i]] == null) cursor[parts[i]] = {}; cursor = cursor[parts[i]]; }
  cursor[parts[parts.length - 1]] = value;
}
function makePage(chapter, nodes) {
  const page = Object.assign({}, pageConfig);
  page.data = JSON.parse(JSON.stringify(pageConfig.data));
  page.data.chapter = chapter;
  page.data.nodes = nodes || [];
  page.setData = function (patch, cb) { Object.keys(patch).forEach((k) => setAtPath(page.data, k, patch[k])); if (cb) cb(); };
  page.measureChapter = () => {};
  page.selectComponent = () => null;
  return page;
}

beforeEach(() => {
  requests = [];
  pageConfig = null;
  delete require.cache[require.resolve(PLAY)];
  require(PLAY);
});

const TREE = { nodeId: 61, name: '第二棵树', vm: 0, hasAdvanced: true, done: false, lat: 34.2, lng: 108.9 };
const passedView = { nodeId: 61, sessionId: 9, version: 2, readyForBase: true, playKit: { photoCheck: { passed: true, tries: 0, maxTries: 3 } } };

function treeStop() {
  const page = makePage({ id: 12, blocks: [{ type: 'node', nodeId: 61 }] }, [TREE]);
  page.data.chapterFull = true;
  page.data.advancedPlay = { show: true, node: TREE };
  page.data.playKit = { show: false, card: true, readyForBase: false, kit: { type: 'photocheck', sessionId: 9, version: 1, present: 'inline' } };
  let continued = 0;
  page.continueStoryGame = () => { continued += 1; };
  return { page, continued: () => continued };
}

test('(1) 到站拍照站:没走「不拍照，继续」时,判过的回包不会自己接走(复现:原来只认故事玩法)', async () => {
  const { page, continued } = treeStop();
  page.onAdvancedSession({ detail: passedView });
  assert.equal(page.data.playKit.kit.type, 'photocheck');
  assert.equal(page.data.playKit.readyForBase, true);
  await new Promise((r) => setTimeout(r, 2900));
  assert.equal(continued(), 0);
});

test('(1) 拒了照片处理同意、确认框点「继续」:服务端记完这一站后故事自己往下走,只走一次', async () => {
  const modalPath = require.resolve(path.join(ROOT, 'utils/modal.js'));
  const saved = require.cache[modalPath];
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show: (o) => o.success({ confirm: true }) } };
  try {
    const { page, continued } = treeStop();
    const sent = [];
    page._submitPlayKitAction = (action) => { sent.push(action); };
    require(path.join(ROOT, 'pages/play/utils/carol-boot.js')).skipPhoto(page, new Error('用户拒绝了照片处理'));
    assert.deepEqual(sent, ['textconfirm']);
    assert.equal(page._skipPhotoNode, '61');
    page.onAdvancedSession({ detail: passedView });
    page.onAdvancedSession({ detail: passedView });
    assert.equal(page._skipPhotoNode, '', '接走一次后清掉,别处的回包不受影响');
    await new Promise((r) => setTimeout(r, 2900));
    assert.equal(continued(), 1);
  } finally {
    if (saved) require.cache[modalPath] = saved; else delete require.cache[modalPath];
  }
});

test('(1) 「再想想」不提交、不挂接走', () => {
  const modalPath = require.resolve(path.join(ROOT, 'utils/modal.js'));
  const saved = require.cache[modalPath];
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show: (o) => o.success({ confirm: false }) } };
  try {
    const { page } = treeStop();
    const sent = [];
    page._submitPlayKitAction = (action) => { sent.push(action); };
    require(path.join(ROOT, 'pages/play/utils/carol-boot.js')).skipPhoto(page, new Error('用户拒绝了照片处理'));
    assert.deepEqual(sent, []);
    assert.equal(page._skipPhotoNode, undefined);
  } finally {
    if (saved) require.cache[modalPath] = saved; else delete require.cache[modalPath];
  }
});

function chapterCard(id, name, nodeId) {
  return { id, name, blocks: [{ type: 'text', content: name + '的正文' }, { type: 'node', nodeId }] };
}
function nodesPayload(done) {
  return {
    topicId: 9920101, topicName: '圣诞颂歌', mode: 1, productType: 1, registered: true,
    chapters: [chapterCard(11, '马利的鬼魂', 60), chapterCard(12, '过去之灵', 61), chapterCard(13, '现在之灵', 62)],
    nodes: [
      { nodeId: 60, name: '街角的枞树', chapterId: 11, done: true, sortId: 1 },
      { nodeId: 61, name: '第二棵树', chapterId: 12, done, sortId: 2, lat: 34.2, lng: 108.9 },
      { nodeId: 62, name: '第三棵树', chapterId: 13, done: false, sortId: 3, lat: 34.3, lng: 108.9 },
    ],
    routeState: { routeMode: 'LINEAR' },
  };
}
function loadPage() {
  const page = makePage({ id: 12, name: '过去之灵', blocks: [] }, []);
  page.data.topicId = 9920101;
  page.data.mode = 1;
  page._routeState = { routeMode: 'LINEAR' };
  const titles = [];
  page.rebuild = () => { titles.push(page.data.chapter.name); };
  ['_openStory', '_loadCompletedHistory', '_ensureSessionClock', '_syncIdleStats', '_syncRunState', '_restoreRunSession',
    '_resumeCarolLead', '_initWalkingSync', '_consumePendingStart'].forEach((k) => { page[k] = () => {}; });
  return { page, titles };
}
const flush = () => new Promise((r) => setImmediate(r));
async function answer(payload) {
  await flush();
  const call = requests.find((o) => /\/api\/play\/nodes/.test(o.url || ''));
  assert.ok(call, '发了 /api/play/nodes');
  call.success({ code: 200, data: payload });
  await flush(); await flush();
}

test('(2) 正读第二章时站完成后同页重读:章还是第二章(块流换成新下发的),不换回第一章', async () => {
  const { page, titles } = loadPage();
  page.data.chapterFull = true;
  page.loadData(false);
  await answer(nodesPayload(true));
  assert.equal(String(page.data.chapter.id), '12');
  assert.equal(page.data.chapter.name, '过去之灵');
  assert.equal(page.data.chapter.blocks.length, 2, '用新回包里这一章的块流');
  assert.deepEqual(titles, ['过去之灵'], 'rebuild 看到的是正读着的章,不会当成换章');
});

test('(2) 首屏加载 / 故事流没开:照旧从第一张章卡起(由 rebuild 再落到当前章)', async () => {
  const { page } = loadPage();
  page.data.chapterFull = false;
  page.loadData(false);
  await answer(nodesPayload(true));
  assert.equal(String(page.data.chapter.id), '11');
});

// (3)(4) 「第 N 章完成」(1455b94a 起单独先放):
// (3) 进页时上一章早已走完(服务端早有完成记录,本机没有 ends:换机 / 清缓存 / z27 前的存档)→ 一进来先弹「第 1 章完成」,像是第一章被自动做完了。
// (4) 第二章最后一站(幽灵选择)完成后:完成屏刚放上,同页重读再铺一次时 showChapterGate 又被叫,第三章的门把完成屏盖掉 —— 看着就是没有「第 2 章完成」。
function endPage(done60) {
  const cards = [{ id: 11, title: '马利的鬼魂', meta: '第一章', blocks: [{ type: 'node', nodeId: 60 }] },
    { id: 12, title: '过去之灵', meta: '第二章', blocks: [{ type: 'node', nodeId: 61 }] }];
  const page = makePage({ id: 11, name: '马利的鬼魂', blocks: [] }, [
    { nodeId: 60, name: '街角的枞树', chapterId: 11, done: done60 },
    { nodeId: 61, name: '第二棵树', chapterId: 12, done: false },
  ]);
  page.data.chapterCards = cards;
  page.data.topicId = 9920101;
  page._gateStatusBar = () => {};
  page._gateElapsed = () => '';
  return page;
}

test('(3) 进页那一刻上一章就已走完:不补放「第 1 章完成」', () => {
  const page = endPage(true);
  page.data.chapter = { id: 12, name: '过去之灵', blocks: [] };
  assert.equal(page._chapterEndFirst(() => {}), false);
  assert.notEqual(page.data.chapterGate.endOnly, true);
});

test('(3)(4) 这次来走完的上一章:照放一次完成屏;还在屏上时再叫 showChapterGate 不被下一章的门盖掉', () => {
  const page = endPage(false);
  assert.equal(page._chapterEndFirst(() => {}), false);   // 进页在第一章:记下进页时的完成站
  page.data.nodes[0].done = true;
  page.data.chapter = { id: 12, name: '过去之灵', blocks: [] };
  assert.equal(page._chapterEndFirst(() => {}), true);
  assert.equal(page.data.chapterGate.endOnly, true);
  const gate = JSON.stringify(page.data.chapterGate);
  page.showChapterGate();
  assert.equal(JSON.stringify(page.data.chapterGate), gate);
  assert.equal(page._chapterEndFirst(() => {}), false, '每章只放一次');
});

test('(4) 没放成的那一次不把这一章的完成屏记成「放过」', () => {
  const page = endPage(false);
  page._chapterEndFirst(() => {});
  page.data.chapter = { id: 12, name: '过去之灵', blocks: [] };
  assert.equal(page._chapterEndFirst(() => {}), false);   // 上一章还没完成:没有完成屏可放
  page.data.nodes[0].done = true;
  assert.equal(page._chapterEndFirst(() => {}), true);
});
