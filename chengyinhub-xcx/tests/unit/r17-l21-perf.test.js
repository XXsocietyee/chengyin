'use strict';
// r17-L21:cloud-5 性能报告里不归 L07 的 P1 / P2(预下载、开页遮罩、轨迹只在地图露出时发、飞越低端机降档、城市定向离线副本、
// 转场轮询句柄、在屏观察器、玩法配图缩略图 + 懒加载、站点完成按下标更新、P3 / Member 图转 webp)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('P1-3 预下载:play 只拉 playkit(roam 不再占 2MB 额度);票夹 / 场次大厅 / 选座页提前拉 playkit;Woo 滑块搬进 playkit', () => {
  const app = JSON.parse(read('app.json'));
  assert.deepEqual(app.preloadRule['pages/play/index'].packages, ['subpackagePlaykit']);
  for (const page of ['subpackageMember/signup/index', 'subpackageJourney/pages/landing/index', 'subpackageJourney/pages/seats/index']) {
    assert.ok(app.preloadRule[page].packages.includes('subpackagePlaykit'), page);
    const pkg = app.subPackages.find((s) => page.startsWith(s.root + '/'));
    assert.ok(pkg && pkg.pages.includes(page.slice(pkg.root.length + 1)), page + ' 是真实页面');
  }
  const json = JSON.parse(read('pages/play/index.json'));
  assert.equal(json.usingComponents['cy-slide-confirm'], '/pages/playkit/components/slide-confirm/index');
  assert.equal(json.componentPlaceholder['cy-slide-confirm'], 'view');
  assert.ok(!fs.existsSync(path.join(ROOT, 'subpackageRoam/components/cy/slide-confirm')));
});

test('P1-3 开页遮罩:首屏数据到了以后最多再等玩法分包 1.2s', () => {
  const boot = read('pages/play/utils/play-boot.js');
  assert.match(boot, /patch\.loading === false && !page\.data\.kitReady && !page\._kitGraceT\) page\._kitGraceT = setTimeout\([\s\S]*?kitGrace: true[\s\S]*?\}, 1200\)/);
  assert.match(read('pages/play/index.wxml'), /class="play-loading" wx:if="\{\{loading \|\| \(!kitReady && !kitGrace\) \|\| bootHold\}\}"/);
  // 行为:loading=false 后 1.2s 置 kitGrace;kitReady 先到就不置
  const pb = require('../../pages/play/utils/play-boot.js');
  const timers = [];
  const realSet = global.setTimeout;
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    const page = { data: { bootHold: false, kitReady: false }, setData(p) { Object.assign(this.data, p); } };
    pb.boot(page);   // 挂 setData 包装(loadKit 在 node 里没有 require.async,排一个 0ms 的就绪回调,这里不执行)
    page.setData({ loading: false });
    const grace = timers.find((t) => t.ms === 1200);
    assert.ok(grace, '排了 1.2s 的兜底');
    grace.fn();
    assert.equal(page.data.kitGrace, true);
  } finally { global.setTimeout = realSet; }
});

test('P1-4 轨迹:只在大地图 / 导航 / 原生雷达露出时发;读正文不再定时发;雷达展开补发一次', () => {
  const js = read('pages/play/index.js');
  const m = js.match(/_trailVisible\(\) \{([\s\S]*?)\n  \},/);
  assert.ok(m);
  const fn = new Function('return function () {' + m[1] + '}')();
  const vis = (data) => fn.call({ data });
  assert.equal(vis({ chapterFull: true }), false, '读正文时地图不在屏上');
  assert.equal(vis({ storyMap: true }), true);
  assert.equal(vis({ nav: { active: true } }), true);
  assert.equal(vis({ navMap: true }), true);
  assert.equal(vis({ navMap: true, radarImg: 'x' }), false, '烘好的雷达图上不画轨迹');
  assert.equal(vis({ navMap: true, carol: true }), false);
  assert.match(read('pages/play/utils/play-topbar.js'), /if \(on\) \{ this\._startHeading\(\); if \(this\._flushTrail\) this\._flushTrail\(true\); \}/);
});

test('P1-1 飞越:低端机传 lite,不挂模糊 / 毛玻璃、不放彩纸、状态循环 10Hz', () => {
  assert.match(read('pages/play/index.wxml'), /<cy-route-fly [^>]*lite="\{\{liteDevice\}\}"/);
  const js = read('pages/play/components/route-fly/index.js');
  assert.match(js, /lite: \{ type: Boolean, value: false \}/);
  assert.match(js, /const STATE_MS_LITE = 100;/);
  assert.match(js, /this\.data\.reducedMotion \|\| this\.data\.lite\) return;/);
  assert.match(read('pages/play/components/route-fly/index.wxml'), /\{\{lite \? 'is-lite' : ''\}\}/);
  const wxss = read('pages/play/components/route-fly/index.wxss');
  assert.match(wxss, /\.is-lite \.op2__pop \{ filter:none; -webkit-backdrop-filter:none; backdrop-filter:none; \}/);
  assert.match(wxss, /\.is-lite \.m3cloud__i[^{]*\{ filter:none; \}/);
});

test('P1-6 城市定向离线副本:按账号 + 场次存原样回包,同账号、24h 内、非自由探索才读;过大不存;同一份不重复写', () => {
  const store = {};
  global.wx = {
    setStorage: ({ key, data }) => { store[key] = JSON.parse(JSON.stringify(data)); },
    getStorageSync: (key) => store[key],
  };
  const C = require('../../pages/play/utils/route-offline-cache.js');
  C.resetForTest();
  const scope = { memberId: '42', topicId: '7', activityId: '' };
  const d = { mode: 1, nodes: [{ nodeId: 1, name: 'A' }], topicName: 'T' };
  assert.equal(C.save(scope, d, 1000), true);
  assert.equal(C.save(scope, d, 2000), false, '同一份不重复写');
  assert.deepEqual(C.read(scope, 1000 + 60 * 1000), d);
  assert.equal(C.read({ memberId: '43', topicId: '7' }, 2000), null, '换账号读不到');
  assert.equal(C.read(scope, 1000 + C.TTL_MS + 1), null, '过期不读');
  assert.equal(C.save(scope, { mode: 2, nodes: [{ nodeId: 1 }] }), false, '自由探索走 fe-story-cache');
  assert.equal(C.save({ memberId: '', topicId: '7' }, d), false, '没账号不存');
  assert.equal(C.save(scope, { mode: 1, nodes: [{ nodeId: 1, story: 'x'.repeat(C.MAX_BYTES) }] }), false, '过大不存');
  delete global.wx;
});

test('P1-6 接线:/nodes 断网先试自由探索缓存,再试城市定向副本;成功且不是副本才存;联网后自动重读', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /const onNodes = \(res\) => \{/);
  assert.match(js, /if \(res\.netFail && that\._applyFeOfflineCache\(\)\) return;[^\n]*\n\s*if \(res\.netFail && that\._applyRouteOfflineCache\(onNodes\)\) return;/);
  assert.match(js, /else if \(!res\.offlineCopy && !that\.data\.isPreview && !that\.data\.isMock\) routeOfflineCache\.save\(that\._runSessionScope\(\), d\);/);
  assert.match(js, /req\('\/api\/play\/nodes', 'GET', this\._sessionParams\(\)\)\.then\(onNodes\)\.catch\(/);
  assert.match(js, /if \(that\._applyFeOfflineCache\(\)\) return;\n\s*if \(that\._applyRouteOfflineCache\(onNodes\)\) return;/);
  assert.match(js, /_applyRouteOfflineCache\(onNodes\) \{[\s\S]*?this\._routeOfflineEpoch === this\._playLoadEpoch\) return false;[\s\S]*?this\.setData\(\{ netOff: true \}\);\n\s*onNodes\(\{ code: 200, data: d, offlineCopy: true \}\);/);
  assert.match(js, /if \(!off && this\._routeOfflineCopy\) \{ this\._routeOfflineCopy = false; this\.loadData\(\); \}/);
});

test('P2-3 / P1-5 余项:转场轮询替换自己的句柄;切后台断开在屏观察器', () => {
  const D = require('../../pages/play/utils/chapter-dissolve.js');
  assert.ok(D);
  const src = read('pages/play/utils/chapter-dissolve.js');
  assert.doesNotMatch(src, /concat\(setTimeout\(tick, 50\)\)/);
  assert.match(src, /if \(at >= 0\) list\[at\] = t; else list\.push\(t\);/);
  assert.match(read('pages/play/index.js'), /onHide\(\) \{[\s\S]*?finally \{ this\._holdRunServerSave = false; \}\n    if \(typeof this\._skyUnwatch === 'function'\) this\._skyUnwatch\(\);/);
});

test('P2-1 玩法配图:本桶签名原图按槽位出 ≤2 倍 webp 缩略图,其余原样;出错换回原图一次', () => {
  global.wx = { getWindowInfo: () => ({ pixelRatio: 3 }) };
  global.getApp = () => ({ globalData: {} });
  const K = require('../../pages/playkit/utils/kit-img.js');
  const raw = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg?Expires=1&OSSAccessKeyId=a&Signature=b';
  const out = K.fit(raw, 'half');
  assert.match(out, /\/api\/common\/img\/480\/webp\/upload\/0123456789abcdef0123456789abcdef\.jpg\?Expires=1&OSSAccessKeyId=a&Signature=b$/, '172px × 2 → 480 档');
  assert.equal(K.fit('/images/x.png', 'half'), '/images/x.png');
  assert.equal(K.fit('', 'half'), '');
  assert.equal(K.fallback(out, raw), raw);
  assert.equal(K.fallback(raw, raw), '');
  delete global.wx; delete global.getApp;
  for (const [dir, list] of [['playkit-pricepair', 'posters'], ['playkit-sort', 'rows'], ['playkit-accusation', 'suspects']]) {
    const wxml = read('pages/playkit/components/' + dir + '/index.wxml');
    assert.ok(wxml.includes('webp lazy-load binderror="onKitImgErr" data-i="{{index}}"'), dir);
    assert.ok(read('pages/playkit/components/' + dir + '/index.js').includes('if (next) this.setData({ ' + list + ': list.map('), dir);
  }
  assert.match(read('pages/playkit/components/playkit-qa/index.js'), /kitImg\.fallback\(o\.img, o\.raw\)/);
});

test('P2-2 按下标更新:只发变了的项;超过一半或长度变了照旧整表;内容相同的新对象不发', () => {
  const { listPatch } = require('../../pages/play/utils/list-patch.js');
  const a = [{ id: 1, done: false }, { id: 2, done: false }, { id: 3, done: false }, { id: 4, done: false }];
  const b = a.map((x) => Object.assign({}, x));
  b[1] = { id: 2, done: true };
  assert.deepEqual(listPatch('nodes', a, b), { 'nodes[1]': { id: 2, done: true } });
  assert.deepEqual(listPatch('nodes', a, a.map((x) => Object.assign({}, x))), {});
  const c = a.map((x) => Object.assign({}, x, { done: true }));
  assert.deepEqual(listPatch('nodes', a, c), { nodes: c });
  assert.deepEqual(listPatch('nodes', a, a.slice(0, 3)), { nodes: a.slice(0, 3) });
  const js = read('pages/play/index.js');
  assert.match(js, /\.\.\.listPatch\('nodes', this\.data\.nodes, nodesForView\)/);
});

test('I-3 P3 / Member 图标转 webp:旧 png 不在包里,引用全部换成 webp', () => {
  const names = ['subpackageP3/images/memoji-1', 'subpackageP3/images/album-intro/medal', 'subpackageP3/images/cat/all',
    'subpackageMember/images/album/stamp-3d', 'subpackageMember/images/group2'];
  for (const n of names) {
    assert.ok(fs.existsSync(path.join(ROOT, n + '.webp')), n + '.webp');
    assert.ok(!fs.existsSync(path.join(ROOT, n + '.png')), n + '.png 应已删除');
  }
  assert.match(read('subpackageP3/pages/growthcenter/leaderboard/index.js'), /memoji-1\.webp/);
  assert.match(read('subpackageP3/pages/object-cards/index/index.js'), /cat\/all\.webp/);
});
