'use strict';
// r17-L16 §8 抬头安全层:走路中点屏只提示一次;> 25 km/h 连续两次采样暂停到站点亮并问「你是乘客吗？」
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hu = require('../../pages/playkit/utils/heads-up-safety.js');

function mem() { let v = ''; return { get: () => v, set: () => { v = true; } }; }

test('走路(≥ 0.8 m/s)点屏:只提示一次,记住后不再提示', () => {
  const s = mem(), h = hu.create(s);
  assert.equal(h.tap(0), '', '没有读数不提示');
  h.sample({ speed: 0.5, ts: 1000 });
  assert.equal(h.tap(1000), '', '站着不提示');
  h.sample({ speed: 1.2, ts: 2000 });
  assert.equal(h.tap(2500), '抬头看路，停下再点');
  assert.equal(s.get(), true, '本地记住');
  assert.equal(h.tap(2600), '');
  const h2 = hu.create(s);
  h2.sample({ speed: 1.5, ts: 1 });
  assert.equal(h2.tap(1), '', '新的一局也不再提示');
});

test('走路判断只认新读数;拿不到速度(-1 / 缺省)的采样不算', () => {
  const h = hu.create(mem());
  h.sample({ speed: 1.2, ts: 0 });
  assert.equal(h.tap(60000), '', '一分钟前的读数不算走路');
  h.sample({ speed: -1, ts: 70000 });
  h.sample({ ts: 70000 });
  assert.equal(h.tap(70000), '', '无效速度不刷新读数');
});

test('> 6.94 m/s 连续两次才暂停并问;一次不算,6.94 本身不算', () => {
  const h = hu.create(mem());
  assert.equal(h.sample({ speed: 7, ts: 1 }), '');
  assert.equal(h.paused(), false);
  assert.equal(h.sample({ speed: 6.94, ts: 2 }), '', '6.94 不超');
  assert.equal(h.sample({ speed: 8, ts: 3 }), '');
  assert.equal(h.sample({ speed: 9, ts: 4 }), 'ask');
  assert.equal(h.paused(), true);
  assert.equal(h.sample({ speed: 9, ts: 5 }), '', '问着的时候不重复问');
  assert.equal(h.sample({ speed: 1, ts: 6 }), '');
  assert.equal(h.paused(), true, '没回答前速度回落也保持暂停');
});

test('「我是乘客」→ 本局恢复,不再问', () => {
  const h = hu.create(mem());
  h.sample({ speed: 10 }); h.sample({ speed: 10 });
  h.answer(true);
  assert.equal(h.paused(), false);
  for (let i = 0; i < 5; i++) assert.equal(h.sample({ speed: 15 }), '');
  assert.equal(h.paused(), false);
});

test('「不是」→ 保持暂停直到 ≤ 6.94;恢复后再超速会再问', () => {
  const h = hu.create(mem());
  h.sample({ speed: 10 }); h.sample({ speed: 10 });
  h.answer(false);
  assert.equal(h.paused(), true);
  h.sample({ speed: 12 });
  assert.equal(h.paused(), true);
  h.sample({ speed: 6.94 });
  assert.equal(h.paused(), false);
  h.sample({ speed: 8 });
  assert.equal(h.sample({ speed: 8 }), 'ask');
  h.sample({ speed: 2 });
  h.answer(false);
  assert.equal(h.paused(), false, '回答时已经慢下来 → 直接恢复');
});

test('接线:状态机在玩法分包按需 require.async;持续定位喂速度,暂停时不点亮「我已到达」,弹窗走项目弹窗出口 utils/modal.js(wx.showModal 门禁),点屏走 press.wxs 交来的按下', () => {
  const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  const idx = read('pages/play/index.js'), loc = read('pages/play/utils/play-location-once.js');
  assert.match(idx, /that\._noteLocAccuracy\(loc\.accuracy\); if \(typeof that\._huSample === 'function'\) that\._huSample\(loc\);/);
  assert.match(idx, /onPressOrigin\(r\) \{ recordPressOrigin\(this, r\); if \(this\._huTap\) this\._huTap\(\); \}/);
  assert.match(loc, /_updateNear\(\) \{\n\s+const loc = this\._loc;\n\s+if \(!loc \|\| \(this\._hu && this\._hu\.paused\(\)\)/);
  assert.match(loc, /require\.async\('\.\.\/\.\.\/playkit\/utils\/heads-up-safety\.js'\)/);
  assert.doesNotMatch(loc, /require\('[^']*heads-up-safety/, '不许同步跨分包 require');
  assert.match(loc, /cyModal\.show\(\{ title: '你是乘客吗？', confirmText: '我是乘客', cancelText: '不是'/);
});

test('页面方法:超速清掉已点亮的站并弹窗,回答回到状态机;走路点屏出一次提示', () => {
  const calls = [];
  const toast = require.resolve('../../utils/toast.js'), modal = require.resolve('../../utils/modal.js');
  const keepModal = require.cache[modal];
  require.cache[toast] = { id: toast, filename: toast, loaded: true, exports: (t) => calls.push(['toast', t]) };
  require.cache[modal] = { id: modal, filename: modal, loaded: true, exports: { show: (o) => { calls.push(['modal', o.title]); o.success({ confirm: true }); } } };
  global.wx = { getStorageSync: () => '', setStorageSync: () => {} };
  delete require.cache[require.resolve('../../pages/play/utils/play-location-once.js')];
  const api = require('../../pages/play/utils/play-location-once.js').methods();
  const page = Object.assign({ data: { nearNodeId: 5 }, setData(p) { Object.assign(this.data, p); } }, api);
  page._huSample({ speed: 9 });
  assert.equal(page._hu, undefined, '状态机按需从玩法分包取(Node 里没有 require.async,不取)');
  page._hu = hu.create({ get: () => '', set: () => {} });
  page._huSample({ speed: 9 }); page._huSample({ speed: 9 });
  assert.equal(page.data.nearNodeId, null);
  assert.deepEqual(calls[0], ['modal', '你是乘客吗？']);
  assert.equal(page._hu.paused(), false, '点了「我是乘客」');
  page._huSample({ speed: 1 });
  page._huTap();
  assert.deepEqual(calls[1], ['toast', '抬头看路，停下再点']);
  delete require.cache[toast];
  if (keepModal) require.cache[modal] = keepModal; else delete require.cache[modal];
});
