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
  const js = read('pages/playkit/components/route-fly/index.js');
  assert.match(js, /lite: \{ type: Boolean, value: false \}/);
  assert.match(js, /const STATE_MS_LITE = 100;/);
  assert.match(js, /this\.data\.reducedMotion \|\| this\.data\.lite\) return;/);
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /\{\{lite \? 'is-lite' : ''\}\}/);
  const wxss = read('pages/playkit/components/route-fly/index.wxss');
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

test('P1-6 接线:/nodes 断网先试自由探索缓存,再试城市定向副本;成功且不是副本才存;网回来(类型恢复 / 任一请求成功)重读', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /const onNodes = \(res\) => \{/);
  assert.match(js, /if \(res\.netFail && that\._applyFeOfflineCache\(\)\) return;[^\n]*\n\s*if \(res\.netFail && that\._applyRouteOfflineCache\(onNodes\)\) return;/);
  assert.match(js, /else if \(!res\.offlineCopy && !that\.data\.isPreview && !that\.data\.isMock\) routeOfflineCache\.save\(that\._runSessionScope\(\), d\);/);
  assert.match(js, /const params = this\._sessionParams\(\), url = '\/api\/play\/nodes';[\s\S]{0,300}return shared \|\| req\(url, 'GET', params\);\n\s*\};\n\s*const read = \(\) => requestNodes\(\)\.then\(onNodes\)\.catch\(/);
  assert.match(js, /if \(that\._applyFeOfflineCache\(\)\) return;\n\s*if \(that\._applyRouteOfflineCache\(onNodes\)\) return;/);
  // 自检 8:副本不再把 netOff 置真(netOff 只跟网络类型走)
  const apply = methodSrc(js, '_applyRouteOfflineCache(onNodes)');
  assert.doesNotMatch(apply, /netOff/);
  assert.match(js, /subscribe\(\(off\) => \{ this\._netTypeOff = !!off;[\s\S]{0,400}?if \(!off\) \{ this\._routeCopyBack\(true\);[^\n]*?\}\); this\._netOk = \(\) => this\._routeCopyBack\(\); playNetOk = this\._netOk;/);
  assert.match(js, /if \(playNetOk && response && !response\.netFail && !response\.obsolete\) playNetOk\(\);[^\n]*\n\s*resolve\(response\);/, 'req 任一次服务端回话都通知本页');
  assert.match(js, /if \(playNetOk === this\._netOk\) playNetOk = null;/, '卸载时摘掉');
  assert.match(js, /if \(!res\.offlineCopy && !res\.netFail && that\._routeOfflineCopy\) \{ that\._routeOfflineCopy = false; if \(that\.data\.routeCopy\) that\.setData\(\{ routeCopy: false, routeCopyAt: '' \}\); \}/, '真回包落地撤副本条');
});

test('Round-2 · 断网提交只有一份实现(z25):门禁只读 netOff(网络类型),副本条 / 副本缓存不另设提交门禁', () => {
  const js = read('pages/play/index.js');
  const gates = js.match(/联网后再提交/g) || [];
  assert.equal(gates.length, 1, '页面里只有 z25 _submitPlayKitAction 那一处断网不发');
  assert.match(js, /if \(this\.data\.netOff && retryableKitSubmit\(name, kit\)\) \{ cyToast\('网络断了，联网后再提交'\); this\.onAdvancedActionFail\(\{ detail: \{ action: name, reason: 'OFFLINE' \} \}\); return; \}/);
  // L21 的副本逻辑既不写 netOff,也不碰提交 / failureSeq / retryKitAction
  for (const m of ['_applyRouteOfflineCache(onNodes)', '_routeCopyBack(force)', 'retryRouteCopy()']) {
    assert.doesNotMatch(methodSrc(js, m), /netOff|failureSeq|retryKitAction|_submitPlayKitAction|acting/, m);
  }
  const cache = read('pages/play/utils/route-offline-cache.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.doesNotMatch(cache, /netOff|submit|failureSeq/i, '副本缓存不涉及提交');
  // 「网络断了」条只跟网络类型走:netOff 只在网络订阅里写
  const writes = js.match(/netOff: [^,}]+/g) || [];
  assert.ok(writes.every((w) => /netOff: (!!off|false)/.test(w)), writes.join(' | '));
});

function methodSrc(js, sig) {
  const at = js.indexOf('\n  ' + sig + ' {');
  assert.ok(at >= 0, sig);
  const end = js.indexOf('\n  },', at);
  return js.slice(at + 1, end + 4);
}

function routeCopyPage(opts) {
  const js = read('pages/play/index.js');
  const body = ['_applyRouteOfflineCache(onNodes)', '_routeCopyBack(force)', 'retryRouteCopy()'].map((m) => {
    const src = methodSrc(js, m);
    return src.endsWith(',') ? src : src.replace(/\}\s*$/, '},');
  }).join('\n');
  const methods = new Function('routeOfflineCache', 'ROUTE_COPY_RETRY_MS', 'return {' + body + '};')(opts.cache, 30000);
  const page = Object.assign(Object.create(methods), {
    data: { isPreview: false, isMock: false, routeCopy: false, routeCopyAt: '', netOff: false },
    _playLoadEpoch: 1, _playLoadStarted: 1, _playLoadSettled: 1, loads: 0,
    setData(p) { Object.assign(this.data, p); },
    loadData() { this.loads += 1; this._playLoadEpoch += 1; },
    _runSessionScope: () => ({ memberId: '42', topicId: '7' }),
  });
  return page;
}

test('自检 8 · 弱网:一次加载失败只开副本条(带重试),不碰 netOff;任一请求成功即撤条并重读;30s 节流但窗口末尾补一次', async () => {
  const d = { mode: 1, nodes: [{ nodeId: 1 }] };
  Object.defineProperty(d, 'savedAt', { value: new Date(2026, 11, 22, 9, 5).getTime(), enumerable: false });
  const page = routeCopyPage({ cache: { read: () => d } });
  const landed = [];
  assert.equal(page._applyRouteOfflineCache((r) => landed.push(r)), true);
  assert.equal(landed[0].offlineCopy, true);
  assert.equal(page.data.netOff, false, '弱网不等于断网:netOff 不被副本置真');
  assert.equal(page.data.routeCopy, true);
  assert.equal(page.data.routeCopyAt, '09:05');
  assert.equal(page._applyRouteOfflineCache(() => {}), false, '同一轮只回放一次');
  // 重试按钮(原「加载失败，请重试」)
  page.retryRouteCopy();
  assert.equal(page.loads, 1);
  // 任一请求拿到服务端回话:条立刻撤,发起重读
  page._routeCopyBack();
  assert.equal(page.data.routeCopy, false, '成功回包撤条');
  assert.equal(page.loads, 2);
  // 重读又失败、副本再回放 → 条又亮;紧接着又一个小请求成功:撤条,但 30s 内不再整页重读,而是排一个窗口末尾的补读
  page._applyRouteOfflineCache(() => {});
  assert.equal(page.data.routeCopy, true);
  const timers = [];
  const realSet = global.setTimeout;
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return 1; };
  try {
    page._routeCopyBack();
    assert.equal(page.data.routeCopy, false);
    assert.equal(page.loads, 2, '节流窗口内不整页重读');
    assert.equal(timers.length, 1);
    assert.ok(timers[0].ms > 0 && timers[0].ms <= 30000);
    page._routeCopyBack();
    assert.equal(timers.length, 1, '只排一个补读');
    page._routeCopyRetryAt = 0; timers[0].fn();
    assert.equal(page.loads, 3, '窗口末尾补读');
    // 网络类型恢复(force)不受节流
    page._applyRouteOfflineCache(() => {});
    page._routeCopyBack(true);
    assert.equal(page.loads, 4);
  } finally { global.setTimeout = realSet; }
});

test('自检 8 · 相机 / 扫码期间网回来:订阅里不重读(页面藏着)但撤条;onShow 只要还在看副本且网络不是 none 就重读', () => {
  const page = routeCopyPage({ cache: { read: () => ({ mode: 1, nodes: [{ nodeId: 1 }] }) } });
  page._applyRouteOfflineCache(() => {});
  page._themeHidden = true;
  page._routeCopyBack(true);
  assert.equal(page.loads, 0, '藏着不读');
  assert.equal(page._routeOfflineCopy, true, '副本态留给 onShow');
  const js = read('pages/play/index.js');
  const onShow = methodSrc(js, 'onShow()');
  assert.match(onShow, /const routeCopyStale = !!this\._routeOfflineCopy && !this\._netTypeOff;\n\s*const reloadDue = routeCopyStale \|\| \(hidden \?/);
  assert.match(onShow, /&& reloadDue\) this\.loadData\(false\);/);
});

test('自检 8 · 离线条:真断网只出「网络断了」(不接点击);弱网看副本时另出「加载失败，请重试」+ 缓存时间 + 重试(接点击)', () => {
  const wxml = read('pages/play/play-topbar.wxml');
  assert.match(wxml, /<view wx:if="\{\{netOff\}\}"[^>]*pointer-events:none"><cy-offline-banner message="网络断了，联网后再提交" \/><\/view>/);
  const copy = wxml.match(/<view wx:if="\{\{routeCopy && !netOff\}\}"([^>]*)><cy-offline-banner ([^>]*)\/><\/view>/);
  assert.ok(copy, '副本条');
  assert.doesNotMatch(copy[1], /pointer-events:none/);
  assert.match(copy[2], /message="加载失败，请重试" cacheTime="\{\{routeCopyAt\}\}" action="重试" bind:action="retryRouteCopy"/);
});

test('自检 8 · 离线副本有上限:过期即删、最多 MAX_COPIES 份(删最旧)、读到过期当场删、启动后首写扫孤儿', () => {
  const store = {};
  global.wx = {
    setStorage: ({ key, data }) => { store[key] = JSON.parse(JSON.stringify(data)); },
    setStorageSync: (key, data) => { store[key] = JSON.parse(JSON.stringify(data)); },
    getStorageSync: (key) => store[key],
    removeStorage: ({ key }) => { delete store[key]; },
    getStorageInfoSync: () => ({ keys: Object.keys(store) }),
  };
  const C = require('../../pages/play/utils/route-offline-cache.js');
  C.resetForTest();
  store[C.PREFIX + 'orphan'] = { owner: '42', at: 1, data: '{}' };
  const d = (n) => ({ mode: 1, nodes: [{ nodeId: n }] });
  const sc = (t) => ({ memberId: '42', topicId: String(t), activityId: '' });
  const t0 = 10 * C.TTL_MS;
  for (let i = 1; i <= C.MAX_COPIES + 2; i += 1) assert.equal(C.save(sc(i), d(i), t0 + i), true);
  const copies = () => Object.keys(store).filter((k) => k.indexOf(C.PREFIX) === 0).sort();
  assert.equal(copies().length, C.MAX_COPIES, '只留最新几份');
  assert.ok(!(C.PREFIX + 'orphan' in store), '孤儿副本被扫掉');
  assert.equal(C.read(sc(1), t0 + 10), null, '最旧的被删');
  assert.deepEqual(C.read(sc(C.MAX_COPIES + 2), t0 + 10), d(C.MAX_COPIES + 2));
  assert.equal(Object.keys(store[C.INDEX_KEY]).length, C.MAX_COPIES);
  // 读到过期:当场删,索引同步修剪
  const k5 = C.keyOf(sc(C.MAX_COPIES + 2));
  assert.equal(C.read(sc(C.MAX_COPIES + 2), t0 + C.MAX_COPIES + 2 + C.TTL_MS), null);
  assert.ok(!(k5 in store), '过期副本被删');
  assert.equal(Object.keys(store[C.INDEX_KEY]).length, 0, '全部过期 → 索引清空');
  assert.equal(copies().length, 0);
  // 索引被写坏混进别的名字:只从索引去掉,不删那个存储键
  store.token = 'keep'; store[C.INDEX_KEY] = { token: t0 };
  C.prune('', 0, t0);
  assert.equal(store.token, 'keep');
  assert.deepEqual(store[C.INDEX_KEY], {});
  delete global.wx;
});

test('P2-3 / P1-5 余项:转场轮询替换自己的句柄;切后台断开在屏观察器', () => {
  const D = require('../../pages/play/utils/chapter-dissolve.js');
  assert.ok(D);
  const src = read('pages/play/utils/chapter-dissolve.js');
  assert.doesNotMatch(src, /concat\(setTimeout\(tick, 50\)\)/);
  assert.match(src, /if \(at >= 0\) list\[at\] = t; else list\.push\(t\);/);
  assert.match(read('pages/play/index.js'), /onHide\(\) \{[\s\S]*?finally \{ this\._holdRunServerSave = false; \}\n    if \(typeof this\._skyUnwatch === 'function'\) this\._skyUnwatch\(\);/);
});

test('P2-1 玩法配图:本桶签名原图按槽位和屏幕真实倍数出 webp 缩略图,其余原样;出错换回原图一次', () => {
  global.wx = { getWindowInfo: () => ({ pixelRatio: 3 }) };
  global.getApp = () => ({ globalData: {} });
  require('../../utils/canvas-scale.js').forget();
  const K = require('../../pages/playkit/utils/kit-img.js');
  const raw = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/0123456789abcdef0123456789abcdef.jpg?Expires=1&OSSAccessKeyId=a&Signature=b';
  const out = K.fit(raw, 'half');
  assert.match(out, /\/api\/common\/img\/640\/webp\/upload\/0123456789abcdef0123456789abcdef\.jpg\?Expires=1&OSSAccessKeyId=a&Signature=b$/, '172px × 3 → 640 档');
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
