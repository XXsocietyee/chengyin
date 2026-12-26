'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { playOf } = require('../../pages/playrun/story/passport-play.js');
const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
const source = require('../../pages/playrun/components/run-passport/model.js');
const M = require('../../subpackagePass/run-passport/lib/model.js');
const { tripOf } = require('../../subpackagePass/run-passport/lib/any.js');
const { act } = require('../../subpackagePass/run-passport/lib/any-page.js');
const albumSave = require('../../pages/play/utils/album-save.js');
const sessionId = 'synthetic';
const run = { enabled: true, sessionId, card: {} };
const scope = { doneOnly: true, sessionId, done: 2 };
const card = { url: 'visited', routeCardScope: scope };
const skipped = { done: true, completionMode: 'SKIPPED', name: 'hidden', picUrl: 'hidden' };

test('只跳过一站，不能凭 done 取得中途卡、站名或照片', () => {
  const play = { open: true, nodes: [skipped], card: { ...card, routeCardScope: { ...scope, done: 1 } } };
  for (const model of [source, M]) {
    const trip = model.passport(run, play);
    assert.deepEqual([trip.done, trip.total, trip.card, trip.stops], [0, 0, null, []]);
    assert.deepEqual(model.trail(play, () => '').all, []);
    assert.deepEqual(model.passport(run, { ...play, open: false }).photos, []);
  }
  assert.equal(tripOf(play, { id: sessionId, half: true }), null);
});

test('跳过模式与布尔值混用，两入口只认同一局实际到站数', () => {
  const nodes = [
    { done: true, name: '甲', completionMode: 'SOLVED', doneAt: 60000 },
    { ...skipped, skipped: false }, { ...skipped, completionMode: 'skipped' },
    { ...skipped, skipped: true, completionMode: 'SOLVED' },
    { done: true, name: '乙', completionMode: 'REVEALED', doneAt: '2000-01-01 12:30:00' },
    { done: false, name: 'hidden', imgUrl: 'hidden' },
  ];
  const data = { nodes, dice: {} }, play = playOf(data, run);
  const dice = (card) => dress({ name: 'run-passport', data: { open: true } }, run, { passport: { play: { ...play, card } } }).trips[0];
  const plain = tripOf(data, { id: sessionId, half: true });
  for (const trip of [dice(card), { ...plain, card }]) {
    assert.deepEqual([trip.done, trip.total], [2, 3]);
    assert.deepEqual(trip.stops.map((s) => [s.name, s.day, s.time]), [['甲', '1970.01.01', '08:01'], ['乙', '2000.01.01', '12:30']]);
    const book = M.contents(trip, (url) => url);
    assert.equal(book.card.image, 'visited');
    assert.doesNotMatch(JSON.stringify([trip, book]), /hidden/);
  }
  assert.deepEqual(source.trail({ ...play, open: true }, () => '').all.map((s) => s.name), ['甲', '乙']);
  for (const routeCardScope of [undefined, { ...scope, sessionId: 'other' }, { ...scope, done: 4 }, { ...scope, doneOnly: false }]) {
    const invalid = { ...card, routeCardScope };
    assert.equal(dice(invalid).card, null);
    assert.equal(M.contents({ ...plain, card: invalid }, () => assert.fail('不得读图')).card, null);
  }
  assert.equal(source.passport({}, { open: true, nodes, card }).card, null);
  assert.equal(source.passport(run, { sessionId: 'other', open: true, nodes, card }), null);
  const noId = tripOf(data, { half: true });
  assert.equal(M.contents({ ...noId, card }, () => assert.fail('无局号不得读图')).card, null);
});

let methods;
global.Behavior = (b) => b;
global.Component = (c) => { methods = c.methods; };
require('../../subpackagePass/run-passport/index.js');

// 只加载页面的相册方法，所有平台接口都是内存桩。
const page = readFileSync(require.resolve('../../pages/play/index.js'), 'utf8');
const saveMethod = page.match(/^  _saveToAlbum\(path, current\) \{[\s\S]*?^  \},/m)[0];
function canvas(width, height) {
  const ctx = new Proxy({ measureText: (s) => ({ width: [...s].length * 10 }) },
    { get: (obj, k) => k in obj ? obj[k] : () => ({ addColorStop() {} }) });
  return { width, height, getContext: () => ctx };
}

for (const mode of ['有效', '失效', '普通失败', '拒绝授权']) test('用户再次保存时检查缓存：' + mode, async () => {
  const files = new Set(), saved = [], feedback = [];
  let exports = 0, prompts = 0;
  const wx = global.wx = {
    getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568 }),
    createOffscreenCanvas: ({ width, height }) => canvas(width, height),
    canvasToTempFilePath(o) {
      const tempFilePath = 'P' + (++exports);
      files.add(tempFilePath);
      o.success({ tempFilePath });
      if (mode === '失效' && exports === 1) files.delete(tempFilePath);
    },
    getFileSystemManager: () => ({ accessSync(path) { if (!files.has(path)) throw new Error('missing'); } }),
    saveImageToPhotosAlbum(o) {
      saved.push(o.filePath);
      if (!files.has(o.filePath)) o.fail({ errMsg: 'file not found' });
      else if (mode === '拒绝授权') o.fail({ errMsg: 'auth deny' });
      else if (mode === '普通失败' && saved.length === 1) o.fail({ errMsg: 'temporary error' });
      else o.success();
    },
    openSetting(o) { o.success({ authSetting: { 'scope.writePhotosAlbum': false } }); },
  };
  const cyModal = { show(o) { prompts += 1; o.success({ confirm: true }); } };
  const host = runInNewContext('({' + saveMethod + '})', { wx, cyModal, albumSave });
  host.diegetic = (s) => feedback.push(s);
  const trip = M.passport(run, { nodes: [{ done: true, name: '甲' }] });
  const job = { all: M.faces([trip]), box: { pw: 300, ph: 184 }, seal: canvas(30, 30) };
  const c = { ...methods, _job: job, data: { look: 'paper', pal: 'default' }, fireFeel() {},
    setData(d) { Object.assign(this.data, d); },
    fireAct(type, payload) { assert.equal(type, 'save'); act(host, job, { type, ...payload }); } };
  async function click() {
    c.onAct({ currentTarget: { dataset: { type: 'save' } } });
    await new Promise((ok) => setImmediate(ok));
    assert.equal(c.data.busy, false);
  }
  await click();
  assert.equal(exports, 1);
  assert.deepEqual(saved, ['P1']);
  if (mode === '拒绝授权') {
    assert.equal(prompts, 1);
    assert.deepEqual(feedback, []);
    return;
  }
  assert.deepEqual(feedback, [mode === '有效' ? '已保存到相册' : '保存失败，再试一次']);
  await click();
  assert.deepEqual(saved, ['P1', mode === '失效' ? 'P2' : 'P1']);
  assert.equal(exports, mode === '失效' ? 2 : 1);
  assert.equal(feedback[1], '已保存到相册');
});
