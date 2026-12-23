'use strict';
/* 飞越地图的组件搬进 playkit 分包以后:
 *   · 载入页面就开始取;取到以后和原来走同一条路;
 *   · 没下完 / 下不来 / 机型没有 require.async:不飞,直接进故事,后面照样走到底;
 *   · 挂出来了却一直只有占位:收掉,接着进故事;
 *   · 页面关掉以后不再写界面。 */
const { test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const H = require('../helpers/route-playthrough-page');

const ROOT = path.resolve(__dirname, '../..');
const PLAY_FLY = path.join(ROOT, 'pages/play/utils/play-fly.js');
const COMP = path.join(ROOT, 'pages/playkit/components/route-fly/index.js');
const PARTS = '../../playkit/components/route-fly/parts.js';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 小程序的 require.async 只给 play-fly.js 补上;pack = null 就是没有这个接口的机型
let pack = null; let asked = [];
const compile = Module.prototype._compile;
before(() => {
  Module.prototype._compile = function (src, file) {
    if (file !== PLAY_FLY || !pack) return compile.call(this, src, file);
    global.__flyAsync = (id) => { asked.push(id); return pack(() => require(path.join(path.dirname(file), id)), id); };
    return compile.call(this, 'require.async = global.__flyAsync;' + src, file);
  };
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
});
after(() => { Module.prototype._compile = compile; mock.timers.reset(); delete global.__flyAsync; });

const HERE = (get) => Promise.resolve().then(get);
const GONE = () => Promise.reject(new Error('分包下载失败'));
const NEVER = () => new Promise(() => {});
const settle = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
async function flush() { for (let i = 0; i < 40; i += 1) { mock.timers.tick(2000); await Promise.resolve(); await Promise.resolve(); } }

const NODES = [1, 2, 3, 4].map((i) => ({ nodeId: i, chapterId: i < 3 ? 11 : 12, name: '第' + i + '站', lat: 31.21 + i * 0.002, lng: 121.43 + i * 0.002, done: false }));
/** 真的故事页,停在出发页上;openChapterFull 只记次数 */
function brief(p) {
  pack = p; asked = [];
  H.installGlobals();
  const page = H.makePage(H.loadPageConfig(), { topicId: 7, kind: 'city' });
  page._look = {}; page._topicMeta = {};
  page.opened = 0; page.openChapterFull = () => { page.opened += 1; };
  page._castGate = () => false; page._syncStatusBar = () => {};
  Object.assign(page.data, { topicName: '测试路线', nodes: NODES.map((n) => Object.assign({}, n)), chapterCards: [{ id: 11, title: '一' }, { id: 12, title: '二' }], chapter: { id: 11 }, storyIntro: { show: true, brief: true, stats: [] } });
  page._flyLayout = require(path.join(ROOT, 'pages/play/utils/route-fly.js')).layoutFromCoords(NODES.map((n) => [n.lng, n.lat]));
  page.writes = 0; const set = page.setData; page.setData = function (o, cb) { page.writes += 1; return set.call(page, o, cb); };
  return page;
}

test('分包布局:组件在 playkit、配了占位;组件不同步引用 pages/play;载入页面就开始取,只取一次', async () => {
  const j = JSON.parse(read('pages/play/index.json'));
  assert.equal(j.usingComponents['cy-route-fly'], '/pages/playkit/components/route-fly/index');
  assert.equal(j.componentPlaceholder['cy-route-fly'], 'cy-kit-hold');
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/components/route-fly')));
  for (const f of ['index.js', 'fly-sky.js', 'parts.js']) assert.doesNotMatch(read('pages/playkit/components/route-fly/' + f), /require(\.async)?\(['"][^'"]*\/play\//, f);
  const page = brief(HERE);
  assert.deepEqual(asked, [PARTS], '还没点「出发」就已经在取');
  await settle(); page._flyPrep();
  assert.equal(asked.filter((x) => x === PARTS).length, 1);
});

test('取到了:点「出发」先飞,飞完进故事;组件拿到的路线计算就是页面那一份', async () => {
  const page = brief(HERE); await settle();
  page.selectComponent = () => ({ seek() {} });
  page.startStoryIntro();
  assert.equal(page.data.routeFly.show, true); assert.equal(page.opened, 0);
  mock.timers.tick(10000);
  assert.equal(page.data.routeFly.show, true, '真组件在:不收');

  let def; const was = global.Component; global.Component = (d) => { def = d; };
  delete require.cache[COMP]; require(COMP); global.Component = was;
  const sent = [];
  const c = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: false, look: 'stardust' }, page.data.routeFly), setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); }, triggerEvent: (n) => { sent.push(n); if (n === 'go') page.onRouteFlyGo(); },
    createSelectorQuery: () => { const q = { select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: () => q, exec() {} }; return q; } }, def.methods);
  c._sp = Promise.resolve({ bake: () => '' });
  def.lifetimes.attached.call(c);
  assert.equal(c._err, undefined); assert.equal(c.data.ready, true); assert.equal(c.data.pins.length, NODES.length - 2);
  c.onSkip(); assert.equal(c.data.cardOn, true);
  c.onGo(); mock.timers.tick(300);
  assert.deepEqual(sent, ['go']); assert.equal(page.opened, 1); assert.equal(page.data.routeFly.show, false);
  def.lifetimes.detached.call(c);
});

for (const [name, p] of [['下不来', GONE], ['还没下完', NEVER], ['机型没有 require.async', null]]) {
  test('没取到(' + name + '):点「出发」直接进故事,不挂飞越;换章也直接接正文', async () => {
    const page = brief(p); await settle();
    page.startStoryIntro();
    assert.equal(page.opened, 1); assert.equal(page.data.routeFly.show, false); assert.equal(page.data.storyIntro.show, false);
    page.data.reducedMotion = false; page._legOrd = 0;
    page.data.nodes.forEach((n) => { n.done = n.chapterId === 11; }); page.data.nextNode = page.data.nodes[2]; page.data.chapter = { id: 12, name: '二' };
    assert.equal(page._beginChapterLeg(), false);
    assert.ok(!page._legHold); assert.equal(page.data.routeFly.show, false);
  });
}

test('取到了:换章照放章间骑行', async () => {
  const page = brief(HERE); await settle();
  page.selectComponent = () => ({ seek() {} });
  page.data.reducedMotion = false; page._legOrd = 0; page._chapterEndFirst = () => false;
  page.data.storyIntro.show = false;
  page.data.nodes.forEach((n) => { n.done = n.chapterId === 11; }); page.data.nextNode = page.data.nodes[2]; page.data.chapter = { id: 12, name: '二' };
  assert.equal(page._beginChapterLeg(), true);
  assert.equal(page.data.routeFly.show, true); assert.equal(page.data.routeFly.card.leg, true);
});

test('第一次没下来:下一次要用时再取,取到以后照样飞', async () => {
  let n = 0;
  const page = brief((get, id) => (id === PARTS && !n++ ? GONE() : HERE(get))); await settle();
  assert.equal(page._flyStart(() => {}), false);
  await settle();
  assert.equal(page._flyStart(() => {}), true);
});

test('没取到:开着动画把一整条路线走到通关,每一步都有下一步,飞越一次都没挂', async () => {
  const route = H.loadFixture().routes.find((r) => r.kind === 'city' && r.chapters.length > 2);
  pack = GONE; asked = [];
  H.installGlobals();
  const config = H.loadPageConfig(); const rebuild = config.rebuild; let page = null;
  config.rebuild = function () { page = this; this.data.reducedMotion = false; return rebuild.apply(this, arguments); };
  const r = await H.walkRoute(config, H.wxmlModel(), route, { flush, withCoords: true });
  assert.deepEqual(r.violations, []); assert.equal(r.allDone, true);
  assert.equal(page.data.routeFly.show, false); assert.ok(asked.filter((x) => x === PARTS).length >= 1);
});

test('挂出来了却一直只有占位:收掉,接着进故事;只进一次', async () => {
  const page = brief(HERE); await settle();
  page.selectComponent = () => ({});   // cy-kit-hold
  page.startStoryIntro();
  assert.equal(page.data.routeFly.show, true);
  mock.timers.tick(2999); assert.equal(page.opened, 0);
  mock.timers.tick(1); assert.equal(page.opened, 1); assert.equal(page.data.routeFly.show, false);
  mock.timers.tick(10000); assert.equal(page.opened, 1);
});

test('页面关掉以后:分包回来、清单核对回来、看占位的钟到点,都不再写界面', async () => {
  let give; const gate = new Promise((r) => { give = r; });
  const page = brief((get) => gate.then(get));
  let ok; global.wx.request = (o) => { ok = o.success; };
  page._look = {}; page._flyPrep();
  ok({ statusCode: 200, data: JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps/9914301.json'), 'utf8')) });
  page.data.storyIntro = { show: true, brief: true, stats: [{ k: '公里', v: '0' }] };
  page._playDisposed = true; page._flyFree(); page.writes = 0;
  give(); await settle();
  assert.equal(page.writes, 0);

  const p2 = brief(HERE); await settle();
  p2.selectComponent = () => null; p2.startStoryIntro();
  p2._playDisposed = true; p2._flyFree(); p2.writes = 0;
  mock.timers.tick(10000);
  assert.equal(p2.writes, 0); assert.equal(p2.opened, 0);
});
