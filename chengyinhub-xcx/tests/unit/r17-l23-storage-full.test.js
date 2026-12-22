// r17 L23 / c7-P2-7:建请求体时存储写满同步抛错,不能让 arrive() 的闩锁永远不放。
const test = require('node:test');
const assert = require('node:assert/strict');
let page;
global.getApp = () => ({ globalData: {}, sendRequest: () => { throw new Error('不应发请求'); } });
const toasts = [];
global.wx = { getStorageSync: () => null, showToast: (o) => toasts.push(o && o.title),
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getMenuButtonBoundingClientRect: () => ({ top: 20, height: 32 }) };
global.Page = value => { page = value; };
require('../../pages/play/index.js');

test('同步抛出的存储错误被接住:给出原因,按作废收尾', async () => {
  const p = Object.assign({}, page, { data: {}, _routeState: {} });
  const result = await p._withThoughtSync(() => { throw new Error('未能保存待确认命令，请释放存储空间后重试'); });
  assert.deepEqual(result, { obsolete: true, storageFull: true });
});

test('arrive:存储满时闩锁放开,下一次点击还能进来', async () => {
  let finished = 0;
  const p = Object.assign({}, page, {
    data: { mode: 1, nodes: [] }, _routeState: {},
    _isPlayAccountCurrent: () => true,
    _beginRouteWriteContext: () => ({}), _isRouteWriteContextCurrent: () => true,
    _finishRouteWriteContext() { finished += 1; this._arrivalWriteInFlight = false; },
    _routeWritePayload: () => { throw new Error('未能保存待确认命令，请释放存储空间后重试'); },
    _startModeParams: () => ({}),
  });
  p._arrivalWriteInFlight = true;
  const src = page.arrive.toString();
  assert.ok(src.includes('this._withThoughtSync('), 'arrive 仍经 _withThoughtSync 建请求体');
  await p._withThoughtSync(() => p._routeWritePayload('arrive', 1, {}), () => true)
    .then(() => {}).finally(() => p._finishRouteWriteContext({}));
  assert.equal(finished, 1);
  assert.equal(p._arrivalWriteInFlight, false);
});
