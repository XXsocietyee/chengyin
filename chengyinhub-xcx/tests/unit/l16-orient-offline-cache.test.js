'use strict';
// r17-L16 §8 定向模式(mode 1)离线缓存:/api/play/nodes 成功按「账号 + 场次」存;断网只读打开同一份并挂离线条,写操作仍要联网。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const store = new Map();
global.wx = {
  getStorageSync: (k) => (store.has(k) ? store.get(k) : ''),
  setStorageSync: (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); },
  removeStorageSync: (k) => { store.delete(k); },
};
const cache = require('../../pages/play/utils/orient-cache.js');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');
const d = { mode: 1, topicId: 9, topicName: '示例', routeState: { sessionId: 77 }, nodes: [{ nodeId: 1, name: '一站' }], chapters: [{ id: 11, name: '第一章' }] };
const scope = { memberId: 100, topicId: 9, routeSessionId: '77' };

test('mode 1 回包整份存下,同账号同主题(断网时局号未知)读回同形回包', () => {
  store.clear();
  assert.equal(cache.save(scope, d), true);
  assert.deepEqual(cache.read({ memberId: 100, topicId: 9 }), d);
  const raw = store.get(cache.keyOf(scope));
  assert.equal(raw.runId, '77');
  assert.equal(raw.owner, '100');
});

test('按账号 + 场次隔离;没有账号 / 局号不存;自由探索不进这里', () => {
  store.clear();
  cache.save(scope, d);
  assert.equal(cache.read({ memberId: 101, topicId: 9 }), null, '换账号读不到');
  assert.equal(cache.read({ memberId: 100, topicId: 10 }), null, '换主题读不到');
  assert.equal(cache.read({ memberId: 100, activityId: 5 }), null, '换场次读不到');
  assert.equal(cache.save({ topicId: 9, routeSessionId: '77' }, d), false);
  assert.equal(cache.save({ memberId: 100, topicId: 9, routeSessionId: '' }, d), false);
  assert.equal(cache.save(scope, Object.assign({}, d, { mode: 2 })), false, 'mode 2 走 fe-story-cache');
  assert.equal(cache.save(scope, { mode: 1 }), false, '没有节点不存');
});

test('有上限:只留最近 3 局,旧局的键被删掉;同一局重存不重复计数', () => {
  store.clear();
  for (let t = 1; t <= 5; t++) cache.save({ memberId: 100, topicId: t, routeSessionId: String(t) }, d);
  cache.save({ memberId: 100, topicId: 5, routeSessionId: '5' }, d);
  const kept = [...store.keys()].filter(k => k.startsWith('cy_orient_nodes:'));
  assert.equal(kept.length, 3);
  assert.equal(cache.read({ memberId: 100, topicId: 1 }), null, '最旧的已删');
  assert.deepEqual(cache.read({ memberId: 100, topicId: 5 }), d);
  assert.equal(store.get('cy_orient_idx').length, 3);
});

test('超大回包不存;存储抛错 / 记录损坏都当没有', () => {
  store.clear();
  assert.equal(cache.save(scope, Object.assign({}, d, { big: 'x'.repeat(600 * 1024) })), false);
  store.set(cache.keyOf(scope), { owner: '100', d: { nodes: 'bad' } });
  assert.equal(cache.read(scope), null);
  const keep = global.wx;
  global.wx = { getStorageSync() { throw new Error('x'); }, setStorageSync() { throw new Error('x'); } };
  assert.equal(cache.save(scope, d), false);
  assert.equal(cache.read(scope), null);
  global.wx = keep;
});

test('页面方法:没有自由探索缓存时读定向缓存,塞一份 offline 回包重走 loadData 并挂离线条;回放那轮失败不再回放;预览 / 已知过期不读', () => {
  store.clear();
  cache.save(scope, d);
  const api = require('../../pages/play/utils/fe-story-gate.js').methods(() => Promise.resolve({}));
  const seen = [];
  const page = Object.assign({ data: {}, _playLoadEpoch: 1, setData(p) { Object.assign(this.data, p); }, _runSessionScope: () => ({ memberId: 100, topicId: 9 }),
    loadData(first) { this._playLoadEpoch += 1; seen.push([first, this._orientReplay ? this._takeOrientReplay() : null]); } }, api);
  assert.equal(page._applyFeOfflineCache(true), false, '已知过期只走自由探索只读册');
  assert.equal(seen.length, 0);
  assert.equal(page._applyFeOfflineCache(), true);
  assert.equal(seen[0][0], true);
  assert.deepEqual(seen[0][1], { code: 200, data: d, offline: true });
  assert.equal(page._orientReplay, null, '用过即清,下一次加载照常走网络');
  assert.equal(page.data.netOff, true);
  assert.equal(page._orientOffline(), false, '回放那一轮自己失败了不再回放(不打转)');
  page._playLoadEpoch += 1;
  assert.equal(page._orientOffline(), true, '下一次真的加载失败可以再读');
  page.data.isPreview = true;
  assert.equal(page._orientOffline(), false);
});

test('loadData 接线:成功存(离线回放不再存);断网 / reject 沿用 _applyFeOfflineCache 入口;回放替掉这一次 /nodes 请求', () => {
  const src = read('pages/play/index.js');
  assert.match(src, /\(this\._orientReplay \? Promise\.resolve\(this\._takeOrientReplay\(\)\) : req\('\/api\/play\/nodes', 'GET', this\._sessionParams\(\)\)\)\.then\(\(res\) => \{/);
  assert.match(src, /if \(mode === 2\) that\._saveFeStoryCache\(d\); else if \(!res\.offline\) that\._saveOrientCache\(d\);/);
  assert.match(read('pages/play/utils/fe-story-gate.js'), /if \(!cached\) return expired !== true && typeof this\._orientOffline === 'function' && this\._orientOffline\(\);/);
});
