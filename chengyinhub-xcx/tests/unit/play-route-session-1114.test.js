const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
let spec, store, asked, app;
global.Behavior = b => b;
global.Page = p => { spec = p; };
beforeEach(() => {
  store = new Map(); asked = 0;
  global.wx = { getStorageSync: k => store.get(k), setStorageSync: (k, v) => store.set(k, v),
    removeStorageSync: k => store.delete(k), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), showToast() {} };
  app = { getUserID: () => 7, globalData: {}, requestSeparateConsent: async (kind, current) => {
    asked++; assert.equal(kind, 'photo'); assert.equal(current(), true);
  } };
  global.getApp = () => app;
  const file = require.resolve('../../pages/play/index.js'); delete require.cache[file]; require(file);
});
function page() {
  return Object.assign({}, spec, { data: Object.assign(JSON.parse(JSON.stringify(spec.data)), {
    topicId: 9913301, activityId: 0, mode: 1, chapter: { id: 1, blocks: [] }, nodes: [],
  }), _playOwner: 7, _routeState: { sessionId: '' }, _serverRunKey: '901',
  _isPlayAccountCurrent: () => true, _playMember: () => 7, _sessionKey: () => 'topic:9913301',
  setData(patch) { Object.assign(this.data, patch); } });
}

test('A2/q2 server run key restores intro and chapter gates across page restarts, new run stays isolated', () => {
  const resume = require('../../pages/play/utils/story-resume.js');
  const first = page();
  assert.equal(first._runSessionScope().routeSessionId, '901');
  resume.patch(first._runSessionScope(), { intro: true, gates: ['1'] });
  const reopened = page(); let opened = 0;
  reopened.openChapterFull = () => { opened++; };
  reopened._openStory(); reopened.showChapterGate();
  assert.equal(opened, 1); assert.equal(reopened.data.storyIntro.show, false);
  assert.equal(reopened.data.chapterGate.show, false);
  reopened._routeState.sessionId = '902';
  assert.deepEqual(resume.read(reopened._runSessionScope()), {});
  reopened._openStory(); assert.equal(reopened.data.storyIntro.show, true);
  reopened._routeState.sessionId = ''; reopened._serverRunKey = '';
  resume.patch(reopened._runSessionScope(), { intro: true });
  assert.deepEqual(resume.read(reopened._runSessionScope()), {});
});

test('A1 consent uses nonempty server run, fresh run reasks, absent run refuses cache and upload', async () => {
  const p = page();
  await p._ensurePhotoConsent(() => true); assert.equal(asked, 1);
  await page()._ensurePhotoConsent(() => true); assert.equal(asked, 1);
  p._serverRunKey = '902'; await p._ensurePhotoConsent(() => true); assert.equal(asked, 2);
  p._serverRunKey = '';
  await assert.rejects(p._ensurePhotoConsent(() => true), /路线局尚未就绪/);
  assert.equal(asked, 2);
  assert.ok([...store.values()].every(v => !String(v).endsWith('|')));
});

test('A1 stale consent reason clears cache, asks and resubmits canonical uploaded reference once', async () => {
  const p = page(), kit = { type: 'photocheck', sessionId: 42, version: 3 };
  const commands = [], state = { sessionId: 42, version: 3 };
  const game = { data: { state }, action: (...args) => { commands.push(args); return Promise.resolve(true); } };
  p.data.advancedPlay = { show: true }; p._kit = () => kit;
  p._advancedGameComponent = () => game; p.selectComponent = () => game;
  p._notifyPhotoFail = () => {}; p._trackPhotoJudging = () => {};
  await p._ensurePhotoConsent(() => true); p._kitPhotoUrl = 'media-asset:701';
  p.onAdvancedActionFail({ detail: { action: 'SUBMIT_PHOTO_CHECK', sessionId: 42, reason: 'PHOTO_MODEL_CONSENT_REQUIRED' } });
  await new Promise(setImmediate);
  assert.equal(asked, 2);
  assert.deepEqual(commands, [['SUBMIT_PHOTO_CHECK', { imageUrl: 'media-asset:701' }]]);
  p.onAdvancedActionFail({ detail: { action: 'SUBMIT_PHOTO_CHECK', sessionId: 42, reason: 'PHOTO_MODEL_CONSENT_REQUIRED' } });
  await new Promise(setImmediate); assert.equal(commands.length, 1, 'no automatic consent loop');
});

test('A1 decline/late consent cannot cache or resubmit after leaving the question', async () => {
  const p = page(); let current = true, finish;
  app.requestSeparateConsent = () => new Promise(resolve => { finish = resolve; });
  const pending = p._ensurePhotoConsent(() => current); current = false; finish();
  await assert.rejects(pending, /玩法已变化/); assert.equal(store.size, 0);
});

test('q1 first arrival still requires start verification, subsequent stations do not request GPS', () => {
  const p = page(), node = { nodeId: 1, lat: 31, lng: 121 };
  p._arriveTarget = () => node; p._isStoryGame = () => false; p._startTooFar = () => '';
  let prompts = 0, arrivals = 0;
  p._locateThen = () => { prompts++; }; p.arrive = () => { arrivals++; };
  p.onArriveTap(); assert.equal(prompts, 1); assert.equal(arrivals, 0);
  p.data.nodes = [{ nodeId: 1, done: true }]; p.onArriveTap();
  assert.equal(prompts, 1); assert.equal(arrivals, 1);
  assert.match(fs.readFileSync(path.join(root, 'pages/play/index.wxml'), 'utf8'), /首站尚未到达：仅开局需在起点 300 米内核验定位，或扫码到达。/);
});

test('u1 fallback share/save returns actual thumbnail and reserves a matching landscape frame', () => {
  const p = page(); p.data.routeCard = { on: true, error: true, ready: false }; p.data.finishSnap = '/tmp/footprint.png';
  p._routeCardPath(result => assert.equal(result, '/tmp/footprint.png'));
  p.paintFinishCard(result => assert.equal(result, '/tmp/footprint.png'));
  assert.match(fs.readFileSync(path.join(root, 'pages/play/index.wxss'), 'utf8'), /is-fallback\{[^}]*aspect-ratio:690 \/ 320/);
});

// 真机 z39 Q84b:Skyline 上拍照那一层压在「照片模型处理」同意弹窗上面(root-portal 也没用)。问同意期间把拍照组件藏起来(veil,
// 只动组件自己的数据:迟到的同意结果不许改页面 data —— separate-consent-feature 契约),答完(同意 / 拒绝)都露出;问过的一局不再弹也不藏
test('Q84b 问照片单独同意时藏起拍照组件,同意或拒绝后都露出;不改页面 data;问过的一局不再藏', async () => {
  const fsx = require('node:fs'), K = path.join(root, 'pages/playkit/components/');
  const disp = fsx.readFileSync(K + 'playkit/index.wxml', 'utf8');
  assert.equal((disp.match(/<cy-playkit-(?:objectcard|photocheck) wx:elif="\{\{[^}]*\}\}" class="pk-photo"/g) || []).length, 3, '三处拍照宿主都挂 pk-photo');
  assert.match(fsx.readFileSync(K + 'playkit-objectcard/index.wxml', 'utf8'), /<view style="\{\{veiled \|\| moreShow \? 'display:none' : ''\}\}" class="oc /);
  assert.match(fsx.readFileSync(K + 'playkit-photocheck/index.wxml', 'utf8'), /<cy-play-stage[^>]*style="\{\{veiled \|\| moreShow \? 'display:none;' : ''\}\}/);
  const kits = [{ v: [], veil(on) { this.v.push(on); } }, { v: [], veil(on) { this.v.push(on); } }];
  const sels = [];
  const p = page(); p.selectAllComponents = (sel) => { sels.push(sel); return sel.startsWith('#playKit') ? [kits[0]] : [kits[1]]; };
  let during = null, finish, fail;
  app.requestSeparateConsent = () => { during = kits.map((k) => k.v.slice(-1)[0]); return new Promise((res, rej) => { finish = res; fail = rej; }); };
  const before = JSON.stringify(p.data);
  const ok = p._ensurePhotoConsent(() => true);
  assert.deepEqual(during, [true, true], '弹窗出来时整屏与故事流里的拍照组件都已藏');
  assert.deepEqual(sels.slice(0, 2), ['#playKit >>> .pk-photo', '.chfull__kit >>> .pk-photo']);
  finish(); await ok;
  assert.deepEqual(kits.map((k) => k.v.slice(-1)[0]), [false, false], '同意后露出');
  assert.equal(JSON.stringify(p.data), before, '页面 data 一点不动');
  const n = kits[0].v.length; await p._ensurePhotoConsent(() => true);
  assert.equal(kits[0].v.length, n, '这一局问过了:不弹、不藏');
  const q = page(); q._serverRunKey = '903'; q.selectAllComponents = p.selectAllComponents;
  app.requestSeparateConsent = () => new Promise((res, rej) => { fail = rej; });
  const no = q._ensurePhotoConsent(() => true);
  fail(new Error('已拒绝，仅停止此功能'));
  await assert.rejects(no, /已拒绝/);
  assert.deepEqual(kits.map((k) => k.v.slice(-1)[0]), [false, false], '拒绝后也露出');
});


// 真机 z41(bz7s):⋯ 菜单在同一块拍照层下面打开(页面变暗、看不到菜单)—— 菜单开着时同样藏起拍照层(同问照片同意时的 veil),关了就露出;camera 挂载条件不动(carol-freeze-keys / skyline-camera-lazy 契约)
test('z41 ⋯ 菜单开着:识物卡 / 拍照审核的拍照层藏起;取消后回来(真模板表达式)', () => {
  const fsx = require('node:fs'), K = path.join(root, 'pages/playkit/components/');
  const evalIn = (expr, data) => new Function(...Object.keys(data), 'return (' + expr + ')')(...Object.values(data));
  for (const [kit, camData] of [['objectcard', { phase: 'cam', camOn: true, camReady: true, _sky: true, camGo: true }], ['photocheck', { liveCam: true, passed: false }]]) {
    const wxml = fsx.readFileSync(K + 'playkit-' + kit + '/index.wxml', 'utf8');
    const styles = [...wxml.matchAll(/style="\{\{(veiled \|\| moreShow \? 'display:none;?' : '')\}\}/g)].map((m) => m[1]);
    assert.equal(styles.length, 2, kit + ':两层都挂');
    assert.ok(wxml.indexOf('<cy-option-sheet') > wxml.lastIndexOf('</view>') - 200 || /^<cy-option-sheet/m.test(wxml), kit + ':菜单是顶层兄弟,不在被藏的层里');
    const def = (() => { let d; const pc = global.Component, pb = global.Behavior; global.Behavior = (b) => b; global.Component = (x) => { d = x; };
      const f = K + 'playkit-' + kit + '/index.js'; delete require.cache[require.resolve(f)]; try { require(f); } finally { global.Component = pc; global.Behavior = pb; } return d; })();
    const c = Object.assign({ data: Object.assign({}, def.data, { allowSkip: true, skipOffer: false, veiled: false }, camData) }, def.methods);
    c.setData = function (p) { Object.assign(this.data, p); };
    const look = () => ({ layer: styles.map((e) => evalIn(e, c.data)) });
    assert.deepEqual(look(), { layer: ['', ''] }, kit + ':平时拍照层在');
    c.onMore();
    assert.equal(c.data.moreShow, true);
    assert.ok(look().layer.every((v) => /display:none/.test(v)), kit + ':菜单开着拍照层藏起');
    c.onMoreCancel();
    assert.deepEqual(look(), { layer: ['', ''] }, kit + ':取消后回来');
  }
});
