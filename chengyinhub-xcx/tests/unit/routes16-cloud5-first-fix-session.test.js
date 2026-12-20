'use strict';
// routes16 cloud-3 审查 P2-5:首站开局闸的「首次定位读数」回调要核局号 / 页面卸载;「取过」按局记,换局后可再取一次。
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const modPath = path.join(ROOT, 'pages/play/utils/play-location-once.js');

function setup() {
  const loadingPath = require.resolve(path.join(ROOT, 'utils/loading.js'));
  const saved = require.cache[loadingPath];
  const loading = { shown: 0, hidden: 0 };
  require.cache[loadingPath] = { id: loadingPath, filename: loadingPath, loaded: true, exports: { show() { loading.shown++; }, hide() { loading.hidden++; } } };
  delete require.cache[modPath];
  const fixes = [];
  global.wx = { getLocation: (o) => fixes.push(o) };
  const api = require(modPath).methods();
  const state = { key: 'run-1', resumed: 0 };
  const page = Object.assign({}, api, { data: { mode: 1, gpsOk: true, nodes: [] }, _freeStart: () => false, _startLocationNeeded: () => true,
    _isStoryGame: () => false, _startTooFar: () => '', _questArrivalCandidates: () => [], _nodeById: () => null, _sessionKey: () => state.key });
  const undo = () => { delete global.wx; delete require.cache[modPath]; if (saved) require.cache[loadingPath] = saved; else delete require.cache[loadingPath]; };
  return { page, fixes, state, loading, undo };
}
const node = { nodeId: 1, lat: 30, lng: 120 };
const reading = { longitude: 120, latitude: 30, accuracy: 20 };

test('回调前换了局:丢弃读数、不 resume(loading 照样收起)', () => {
  const { page, fixes, state, loading, undo } = setup();
  try {
    assert.equal(page._startGate(node, () => state.resumed++), true);
    state.key = 'run-2';
    fixes[0].success(reading);
    assert.equal(state.resumed, 0);
    assert.equal(page._loc, undefined);
    assert.equal(loading.hidden, 1);
  } finally { undo(); }
});

test('回调前页面卸载(_playDisposed):丢弃,失败回调同样', () => {
  const { page, fixes, state, undo } = setup();
  try {
    page._startGate(node, () => state.resumed++);
    page._playDisposed = true;
    fixes[0].success(reading);
    fixes[0].fail();
    assert.equal(state.resumed, 0);
    assert.equal(page._loc, undefined);
  } finally { undo(); }
});

test('同一局只试一次;同一页面换局后再预取一次', () => {
  const { page, fixes, state, undo } = setup();
  try {
    page._startGate(node, () => state.resumed++);
    fixes[0].fail();
    assert.equal(state.resumed, 1, '取不到也照旧往下走');
    assert.equal(page._startGate(node, () => state.resumed++), false, '本局不循环');
    state.key = 'run-2';
    assert.equal(page._startGate(node, () => state.resumed++), true, '新一局再取一次');
    fixes[1].success(reading);
    assert.equal(state.resumed, 2);
    assert.ok(page._loc);
  } finally { undo(); }
});
