'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const store = {};
const went = [];
let backs = 0;
global.getCurrentPages = () => [{ data: { lookCity: 'a.jpg', wfxKind: 'pour', wfxDots: [{ i: 0 }] } }, {}];
global.wx = {
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = v; },
  navigateTo: (o) => went.push(o),
  navigateBack: () => { backs += 1; },
};
const { pick } = require(path.join(RUN, 'core/canvas-host.js'));
const visit = require(path.join(RUN, 'core/visit.js'));
let def;
global.Page = (d) => { def = d; };
require(path.join(RUN, 'index/index.js'));

const phone = { device: { platform: 'ios' }, sdk: '3.18.3' };
const sky = (node) => ({
  renderer: 'skyline',
  createSelectorQuery: () => ({ select: () => ({ node: () => ({ exec: (f) => node !== undefined && f([{ node }]) }) }) }),
});

test('手机上默认都在故事页，不去试画布', async () => {
  const page = { renderer: 'skyline', createSelectorQuery() { throw new Error('不该试'); } };
  assert.equal(await pick(page, phone), 'here');
  assert.equal(await pick({ renderer: 'webview' }, phone), 'here');
});

test('模拟器的 Skyline 换普通页面', async () => {
  assert.equal(await pick(sky({}), { ...phone, device: { platform: 'devtools' } }), 'page');
});

test('打开以后：拿不到、不回话都换页，拿到了记住这个版本', async () => {
  const on = { ...phone, tryOut: true, ms: 10 };
  assert.equal(await pick(sky(null), on), 'page');
  assert.equal(await pick(sky(undefined), on), 'page');
  assert.equal(await pick(sky({}), on), 'here');
  assert.equal(await pick(sky(null), on), 'here');
  assert.equal(await pick(sky(null), { ...on, sdk: '3.19.0' }), 'page');
});

// 打开普通页面，stage 是假总控
function enter() {
  const log = [];
  const stage = { start: (o) => log.push(['start', o]), tell: (...a) => log.push(['tell', ...a]), state: () => ({ scene: 'now' }), stop: () => log.push(['stop']) };
  const state = { scene: 'duel' };
  visit.open({
    look: 'paper', pal: 'blue', pet: 'mian', page: { a: 1 }, start: { topicId: 7 }, state,
    onPage: (d) => log.push(['page', d.type]), onBack: (s, left) => log.push(['back', s.scene, left]),
  });
  const page = { ...def, data: {}, setData(d, f) { Object.assign(this.data, d); if (f) f(); }, selectComponent: () => stage };
  page.onLoad();
  return { page, log, state };
}

test('过去接着演，演完自己回来，整份状态带回故事页', () => {
  const { page, log, state } = enter();
  assert.deepEqual(log, [['start', { topicId: 7, state }]]);
  assert.equal(page.data.bg, '#D2B286');
  assert.match(require('node:fs').readFileSync(path.join(__dirname, '../../pages/playrun/index/index.wxml'), 'utf8'), /<scene-pic look="\{\{job\.look\}\}"[^>]*part="story"/, '和故事页同一张底');
  const n = backs;
  page.onView({ detail: { scene: 'boot' } });
  page.onView({ detail: { scene: 'duel' } });
  assert.equal(backs, n);
  page.onView({ detail: { scene: 'story' } });
  page.onView({ detail: { scene: 'story' } });
  assert.equal(backs, n + 1);
  page.onUnload();
  assert.deepEqual(log.slice(1), [['stop'], ['back', 'now', false]]);
});

test('玩家自己按返回，故事页知道是半路走的', () => {
  const { page, log } = enter();
  page.onUnload();
  assert.deepEqual(log.slice(1), [['stop'], ['back', 'now', true]]);
});

test('页面收了以后总控才说的话，照样到故事页，不报错', () => {
  const { page, log } = enter();
  page.onUnload();
  page.onStagePage({ detail: { type: 'run' } });
  page.onStagePage({ detail: { type: 'leave' } });
  assert.deepEqual(log.slice(3), [['page', 'run'], ['page', 'leave']]);
});

test('画面还没好就返回：任务要收掉，再开一次还能进', () => {
  const back = [];
  const job = () => ({ look: 'paper', pal: 'blue', start: {}, state: { scene: 'duel' }, onPage() {}, onBack: (s, left) => back.push([s.scene, left]) });
  visit.open(job());
  let later;
  const page = { ...def, data: {}, setData(d, f) { later = f; }, selectComponent() { throw new Error('已经走了'); } };
  page.onLoad();
  page.onUnload();
  later();
  assert.deepEqual(back, [['duel', true]]);
  assert.equal(visit.now(), null);
  const n = went.length;
  visit.open(job());
  assert.equal(went.length, n + 1);
  visit.close({ scene: 'duel' }, true);
});

test('登录这种要用故事页画面的，回去以后才做；别的当场交', () => {
  const { page, log } = enter();
  page.onStagePage({ detail: { type: 'kitaction' } });
  page.onStagePage({ detail: { type: 'login' } });
  page.onUnload();
  assert.deepEqual(log.slice(1), [['page', 'kitaction'], ['stop'], ['back', 'now', false], ['page', 'login']]);
});

test('故事页的话交给正在演的那边；没开着就让它自己说', () => {
  assert.equal(visit.tell('stopped'), false);
  const { page, log } = enter();
  assert.equal(visit.tell('question-update', { hints: ['一句'] }), true);
  assert.deepEqual(log[1], ['tell', 'question-update', { hints: ['一句'] }]);
  page.onUnload();
  assert.equal(visit.tell('stopped'), false);
});

test('连点只开一次；页面打不开就当没去', () => {
  const back = [];
  const n = went.length;
  const job = { state: { scene: 'duel' }, onBack: (s, left) => back.push([s.scene, left]) };
  visit.open(job);
  visit.open(job);
  assert.equal(went.length, n + 1);
  went[n].fail();
  assert.deepEqual(back, [['duel', true]]);
  assert.equal(visit.now(), null);
});

test('没有任务误入，还是「页面不存在」', () => {
  const page = { ...def, data: { job: null }, setData() { throw new Error('不该动'); } };
  page.onLoad();
  page.onUnload();
});
