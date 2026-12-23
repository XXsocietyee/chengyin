'use strict';
// routes16-1219 perf 车道(findings/code-perf.md + KNOWN 9 / 10 / 11 / 13 / 15 / 17 + 真机 12-19「2 个玩法」):
//   地图站钉 / 章间 / 雷达 / 导航弹层按 GCJ → WGS 落到烘图清单上;旧清单退回现算;站号按站编、读数写「x / N 站」;
//   开场飞越每拍的变量不再写在根节点;没有定位不写「0 米」;阅读面图层与雷达不再越用越多。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = require('../../pages/play/utils/route-fly.js');
require('../../pages/playkit/components/route-fly/parts.js').take(RF, require('../../pages/play/utils/fly-video.js'));   // 组件在 playkit 分包,这两份由页面递进去
const GEO = require('../../pages/playkit/utils/fly-geo.js');
const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps/9914301.json'), 'utf8'));

/** 布局像素 → WGS-84 经纬度(z17 墨卡托反算) */
function pxToWgs(L, x, y) {
  const n = 256 * Math.pow(2, L.z || 17); const X = x + L.x0; const Y = y + L.y0;
  const lng = X / n * 360 - 180; const k = Math.PI * (1 - 2 * Y / n);
  return [lng, Math.atan(Math.sinh(k)) * 180 / Math.PI];
}
/** WGS → GCJ(用 gcjToWgs 迭代求逆,米级以内) */
function wgsToGcj(lng, lat) {
  let g = [lng, lat];
  for (let i = 0; i < 4; i++) { const w = GEO.gcjToWgs(g[0], g[1]); g = [g[0] + (lng - w[0]), g[1] + (lat - w[1])]; }
  return g;
}

test('P0-2 GCJ-02 站点落到 WGS-84 烘图清单上:一站对一站;不换算会全吸到同一个烘图站', () => {
  const L = RF.layoutFromManifest(MAN);
  const gcj = L.stopPts.map((p) => { const w = pxToWgs(L, p.x, p.y); return wgsToGcj(w[0], w[1]); });
  assert.notDeepEqual(gcj.map((c) => RF.stopIndexFor(L, c[0], c[1])), L.stopPts.map((p, i) => i), '不换算对不上');
  L.dll = GEO.offset(gcj);
  assert.deepEqual(gcj.map((c) => RF.stopIndexFor(L, c[0], c[1])), L.stopPts.map((p, i) => i));
  // 上海一带 GCJ 比 WGS 偏东约 0.0045°、偏南约 0.002°
  const w = GEO.gcjToWgs(121.4737, 31.2304);
  assert.ok(w[0] < 121.4737 - 0.003 && w[1] > 31.2304 + 0.001, JSON.stringify(w));
  assert.deepEqual(GEO.gcjToWgs(10, 50), [10, 50], '国外不偏移');
  // 现算布局本来就按 GCJ 站点算,不换
  const C = RF.layoutFromCoords(gcj);
  assert.deepEqual(gcj.map((c) => RF.stopIndexFor(C, c[0], c[1])), C.stopPts.map((p, i) => i));
  // flat-map 的定位进度同一套换算
  const FM = require('../../pages/playkit/utils/flat-map.js')(RF);
  const mid = L.stopPts[1]; const q = pxToWgs(L, mid.x, mid.y); const g = wgsToGcj(q[0], q[1]);
  assert.ok(FM.progressFromGps(L, 0, g[1], g[0]) > 0.9, '站在第 1 段终点 → 进度接近 1');
});

test('P0-2 清单过期守卫:站数不对、各站离烘图站太远、好几站吸到同一个烘图站 → 退回现算', () => {
  const L = RF.layoutFromManifest(MAN);
  const gcj = L.stopPts.map((p) => { const w = pxToWgs(L, p.x, p.y); return wgsToGcj(w[0], w[1]); });
  L.dll = GEO.offset(gcj);
  assert.equal(GEO.fits(L, gcj.length, gcj), true);
  assert.equal(GEO.fits(L, gcj.length - 1, gcj.slice(1)), true, '多一个起点也对得上');
  assert.equal(GEO.fits(L, gcj.length + 3, gcj), false, '站数对不上');
  assert.equal(GEO.fits(L, gcj.length, gcj.map((c) => [c[0] + 0.01, c[1]])), false, '整体挪了 ~1 km');
  const stuck = gcj.map((c, i) => gcj[i < gcj.length - 1 ? 0 : i]);
  assert.equal(GEO.fits(L, gcj.length, stuck), false, '都吸到第一站');
  const src = read('pages/play/utils/play-fly.js');
  assert.match(src, /L\.dll = G\.offset\([\s\S]*?!G\.fits\(L, nodes\.length, co\)\) \{ this\._flyWhy = 'manifest stale'; fallback\(\); return; \}/);
  assert.match(src, /require\.async\('\.\.\/\.\.\/playkit\/utils\/fly-geo\.js'\)/, '坐标核对放在 playkit 分包,不占 pages/play 体积');
});

test('P0-3 只有清单写了片子才请求;出发前就预取底图', () => {
  const src = read('pages/play/utils/play-fly.js');
  assert.match(src, /video: \(L\.video && FV\.clip\(/);   // routes16 flow 二轮:没片子给 {}(属性是 Object)
  assert.match(src, /if \(want && wx\.getImageInfo\) wx\.getImageInfo\(\{ src: want, success: \(r\) => \{ if \(this\._flyImg === want && r && r\.path\) this\._flyLocal = r\.path; \}/);   // 第六轮:开飞用预取的本地文件
  assert.equal((src.match(/img: this\._flyLocal \|\| this\._flyImg \|\| '',/g) || []).length, 2);
  assert.equal(RF.layoutFromManifest(Object.assign({}, MAN, { video: true })).video, true);
  assert.equal(RF.layoutFromManifest(MAN).video, null);
});

function mountFly(props) {
  let def;
  global.Component = (d) => { def = d; };
  global.getApp = () => ({ globalData: {} });
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {} };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const inst = {
    data: Object.assign({}, def.data, { layout: null, img: '', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '', name: 'x', stats: [], chs: [] }, look: 'cyber', pal: 'default', reducedMotion: false }, props),
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve({ bake: () => '' });
  const si = global.setInterval; global.setInterval = () => 0;
  try { def.lifetimes.attached.call(inst); } finally { global.setInterval = si; }
  return inst;
}

test('P0-2 / KNOWN 11 站号按站编,读数「x / N 站」N = 站数;章间进终点站旗子写「终点 · 第N站」', () => {
  const L = RF.layoutFromManifest(MAN); const n = L.stopPts.length;
  const fly = mountFly({ layout: Object.assign({}, L, { first: 1 }) });
  assert.deepEqual(fly.data.pins.map((p) => p.n), Array.from({ length: n - 2 }, (x, i) => i + 2), 'stopPts[0] 是第 1 站:站钉从 2 编起');
  assert.equal(fly.data.pins.at(-1).n + 1, n);   // 终点是最后一个站钉的下一站
  fly.seek(fly._tl.T_END); assert.equal(fly.data.lvN, n, '飞完 N / N');
  fly.seek(fly._tl.rideEnd - 1); assert.ok(fly.data.lvN >= 1 && fly.data.lvN < n, '起点那站一开始就算上');
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /<text>第<\/text><text class="m3lv__b">\{\{lvN \|\| 1\}\}<\/text><text>站<\/text>/);   // z53 Q110i:不写「8 / 9 站」,飞越读数会被当成走过的进度
  // 章间:下一站是红钉,站号 = 下一站的站号
  const leg = mountFly({ layout: Object.assign({}, L, { first: 1 }), card: { leg: true, a: 2, b: 3, meters: 200, minutes: 3 } });
  leg.seek(1000);
  const red = leg.data.pinState.findIndex((s) => /next/.test(s));
  assert.equal(leg.data.pins[red].n, 4, 'stopPts[3] = 第 4 站');
  assert.equal(leg.data.flagNext, false);
  const end = mountFly({ layout: Object.assign({}, L, { first: 1 }), card: { leg: true, a: n - 2, b: n - 1, meters: 200, minutes: 3 } });
  assert.equal(end.data.flagNext, true); assert.equal(end.data.flagLab, '终点 · 第' + n + '站');
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /class="mk mk--flag \{\{flagOn \? 'on' : ''\}\} \{\{flagNext \? 'next' : ''\}\}"[^>]*><view class="mk__c m3flag"><text class="m3lab">\{\{flagLab\}\}<\/text>/);
  assert.match(read('pages/playkit/components/route-fly/index.wxss'), /\.mk--flag\.next \.m3lab \{ background:#FF3B30;/);
  const pf = read('pages/play/utils/play-fly.js');
  assert.equal((pf.match(/layout: this\._flyLayoutFor\(L\)/g) || []).length, 2, '开场与章间都带 first');
});

test('P0-1 第二轮:相机 / 标记 / 光圈 / 旗布各一次 this.animate(50ms 取样);逻辑层只发离散状态;跳过 = clearAnimation + 终帧', () => {
  const wxml = read('pages/playkit/components/route-fly/index.wxml');
  assert.match(wxml, /<view class="op [^"]*" style="--glow:\{\{glow\}\};\{\{persp\}\}"/);
  assert.match(wxml, /<view class="m3__lit \{\{litMode\}\}">/);
  assert.match(wxml, /<view class="m3__sw \{\{litMode\}\}" wx:if="\{\{!leg\}\}">/);
  for (const id of ['mkm', 'mks', 'mkf', 'mkfc', 'mk{{index}}', 'mkr{{index}}']) assert.ok(wxml.includes('id="' + id + '"'), id);
  assert.match(wxml, /class="op2__black \{\{blackOff \? 'off' : ''\}\}"/);
  assert.match(wxml, /class="m3__haze \{\{hazeOn \? 'on' : ''\}\}"/);
  const css = read('pages/playkit/components/route-fly/index.wxss');
  assert.match(css, /\.m3__lit\.go \.cur \.seg__in \{ transform:none; transition:transform var\(--lt\) linear; \}/);   // perf 第五轮:只有线头所在段在播
  assert.doesNotMatch(css, /@keyframes/);
  assert.match(css, /\.op2__black \{[^}]*transition:opacity 1\.2s var\(--cy-ease-standard, ease\);/);
  // camMatrix 与投影同一个相机(透视前):平面点 → (x, y) 一致
  const L = RF.layoutFromManifest(MAN);
  const tl0 = RF.timeline(L, { W: 390, H: 844 }); const c = tl0.frameAt(tl0.rideEnd - 1000).cam; const m = RF.camMatrix(c); const q = L.stopPts[2];
  const X = m[0] * q.x + m[4] * q.y + m[12]; const Y = m[1] * q.x + m[5] * q.y + m[13]; const Z = m[2] * q.x + m[6] * q.y + m[14];
  const D = 1.5 * 844; const k = D / (D - Z); const p = RF.project(c, q, 390, 844, 0.6);
  assert.ok(Math.abs(195 + X * k - p.x) < 0.05 && Math.abs(0.6 * 844 + Y * k - p.y) < 0.05, JSON.stringify([X, Y, Z, p]));

  const timers = []; const realST = global.setTimeout; global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    const fly = mountFly({ layout: Object.assign({}, L, { first: 1 }) });
    const calls = []; const cleared = []; const sets = [];
    fly.animate = (sel, kf, dur) => calls.push({ sel, kf, dur });
    fly.clearAnimation = (sel) => cleared.push(sel);
    const sd = fly.setData; fly.setData = function (o, cb) { sets.push(Object.keys(o)); return sd.call(this, o, cb); };
    fly.play();
    const tl = fly._tl; const dur = tl.T_END - RF.T_LOAD;
    const cam = calls.filter((x) => x.sel === '.m3__cam');
    assert.equal(cam.length, 1, '相机一次');
    assert.equal(cam[0].dur, dur);
    assert.ok(cam[0].kf.length > dur / 60 && cam[0].kf.length < dur / 40, '约 50ms 一帧:' + cam[0].kf.length);
    assert.equal(cam[0].kf[0].offset, 0); assert.equal(cam[0].kf[cam[0].kf.length - 1].offset, 1);
    assert.equal(cam[0].kf[0].matrix3d.length, 16);
    const pins = fly.data.pins.length;
    for (const sel of ['#mks', '#mkf', '#mkm', '#mkfc']) assert.equal(calls.filter((x) => x.sel === sel).length, 1, sel);
    for (let i = 0; i < pins; i++) { assert.equal(calls.filter((x) => x.sel === '#mk' + i).length, 1); assert.equal(calls.filter((x) => x.sel === '#mkr' + i).length, 1); }
    assert.equal(calls.length, 4 + 1 + 2 * pins, '只在起跑时调一轮');
    assert.equal(fly.data.litMode, 'go');
    // 跑几拍离散循环:不再发相机 / 标记
    sets.length = 0;
    for (let n = 0; n < 40; n++) { fly._t0 -= 50; timers.pop().fn(); }
    assert.ok(!sets.some((keys) => keys.includes('cam') || keys.includes('mvars') || keys.includes('vars')), JSON.stringify(sets.slice(0, 3)));
    assert.ok(sets.length < 40, '状态没变的拍不发:' + sets.length);
    assert.equal(fly.data.blackOff, true); assert.equal(fly.data.cloudGo, true); assert.equal(fly.data.hazeOn, true);
    // 点地图:收掉动画、静态落到终帧,卡浮上
    fly.onSkip();
    assert.ok(cleared.includes('.m3__cam') && cleared.includes('#mk0'), '清掉动画');
    assert.notEqual(fly.data.cam, ''); assert.equal(fly.data.litMode, 'byd');
    assert.equal(fly.data.lvN, fly.data.pins.at(-1).n + 1); assert.equal(fly.data.cardOn, true);
    // 没有 this.animate 的基础库:退回逐帧写相机
    const old = mountFly({ layout: L }); old.play();
    timers.pop().fn();
    assert.notEqual(old.data.cam, '');
    // 减弱动效:不起动画,直接终帧
    const rm = mountFly({ layout: L, reducedMotion: true }); const rc = []; rm.animate = (s2) => rc.push(s2); rm.play();
    assert.equal(rc.length, 0); assert.equal(rm.data.cardOn, true);
    // 章间同一条路
    const leg = mountFly({ layout: Object.assign({}, L, { first: 1 }), card: { leg: true, a: 2, b: 3, meters: 200, minutes: 3 } });
    const lc = []; leg.animate = (s2, kf, d) => lc.push({ s2, d }); leg.clearAnimation = () => {}; leg.play();
    assert.equal(lc.find((x) => x.s2 === '.m3__cam').d, leg._tl.T_END);
    assert.ok(lc.some((x) => x.s2 === '.m3eta__bar'), '章间进度条');
  } finally { global.setTimeout = realST; }
  // 白光:每段排好延时 / 时长
  const fly2 = mountFly({ layout: L });
  const g = fly2.data.segs[Math.floor(fly2.data.segs.length / 2)];
  const gs = fly2._segs[Math.floor(fly2.data.segs.length / 2)];
  assert.equal(gs.sa, fly2._tl.sweepAt(g.c)); assert.ok(g.st > 0);
  assert.equal(g.lt, Math.round(fly2._tl.timeAtD(g.c + g.len) - fly2._tl.timeAtD(g.c)));
});

test('P1-7 镜头朝向夹在 ±90°:开场与章间都不会把烘图街名转到倒立', () => {
  const L = RF.layoutFromManifest(MAN);
  const tl = RF.timeline(L, { W: 390, H: 844 });
  for (let t = tl.rideEnd - 3000; t < tl.rideEnd; t += 50) assert.ok(Math.abs(tl.frameAt(t).cam.rot) <= Math.PI / 2 + 1e-6, 't=' + t);
  for (let a = 0; a < L.stopPts.length - 1; a++) {
    const lt = RF.legTimeline(L, { W: 390, H: 844, a, b: a + 1 });
    for (let t = 0; t < lt.T_END; t += 50) assert.ok(Math.abs(lt.frameAt(t).cam.rot) <= Math.PI / 2 + 1e-6, 'leg ' + a + ' t=' + t);
  }
  assert.ok(Math.abs(RF.upright(Math.PI) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(RF.upright(0.3) - 0.3) < 1e-9);
});

/** 按小程序的 require 载入 play-fly(带 require.async:分包里的 flat-map / fly-geo 按需取) */
function loadPlayFly() {
  const file = path.join(ROOT, 'pages/play/utils/play-fly.js'); const dir = path.dirname(file);
  const req = (p) => require(path.resolve(dir, p));
  req.async = (p) => Promise.resolve().then(() => req(p));
  const module = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function('module', 'exports', 'require', fs.readFileSync(file, 'utf8'))(module, module.exports, req);
  return module.exports;
}
/** 等 playkit 分包到(飞越组件在那边,没到就不飞) */
const packIn = () => new Promise((r) => setImmediate(r));
function flyPage(nodes, extra) {
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) };
  const PF = loadPlayFly();
  const page = Object.assign({ data: Object.assign({ nodes, storyIntro: { brief: true, show: false, bg: 'data:image/jpeg;base64,AAAA' }, chapterCards: [], topicName: 't' }, extra), _look: {}, _topicMeta: {}, selectComponent: () => ({ seek() {} }) }, PF.methods());
  page.setData = function (o) { for (const k of Object.keys(o)) { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; } };
  return page;
}

test('真机 12-19:路线卡「N 个玩法」= 实际用到的玩法种类(读页面节点的 advancedConfig,不再落到入口卡的 4 类)', async () => {
  const on = (k, extra) => ({ advancedConfig: { schemaVersion: 2, present: 'page', [k]: Object.assign({ enabled: true }, extra) } });
  const nodes = [on('qa'), on('qa', { mode: 'shot' }), on('photoCheck'), on('sort'), on('type'), on('hangman'), on('branch'), on('qa'), { vm: 0 }, { vm: 0 }, on('sort')]
    .map((n, i) => Object.assign({ nodeId: i + 1, gameKind: n.advancedConfig && n.advancedConfig.photoCheck ? 'photo' : 'play', hasTemplate: !!n.advancedConfig }, n));
  const page = flyPage(nodes);
  page._flyLayout = RF.layoutFromCoords(nodes.map((n, i) => [121.43 + i * 0.001, 31.21 + i * 0.0005]));
  await packIn();
  page._flyStart(() => {});
  const stats = page.data.routeFly.card.stats;
  assert.deepEqual(stats.find((s) => s.k === '个玩法'), { v: '6', k: '个玩法' });
  assert.equal(page.data.storyIntro.bg, '', 'P2-9:出发前页收起后放掉整屏背景 data-URL');
  assert.deepEqual(page.data.routeFly.video, {}, '清单没写片子:不请求(给 {},属性是 Object,null 会报类型告警)');
  assert.equal(page.data.routeFly.layout.first, 1);
});

test('真机 12-19 第二轮「3 个玩法」:服务端投影把 hintChallenge / timer 写在玩法前面,不算玩法;有玩法站读不出种类就不写数', async () => {
  // 爷爷的画(restored 9914001)11 站:qa photoCheck sort hangman match compass estimate classify qa note branch,公开投影的键序 = schemaVersion, present, hintChallenge, timer, 玩法
  const kinds = ['qa', 'photoCheck', 'sort', 'hangman', 'match', 'compass', 'estimate', 'classify', 'qa', 'note', 'branch'];
  const proj = (k) => ({ schemaVersion: 2, present: 'page', hintChallenge: { enabled: true, kind: 'TAPS' }, timer: { enabled: true }, leaderboard: { enabled: true }, [k]: { enabled: true } });
  const nodes = kinds.map((k, i) => ({ nodeId: i + 1, vm: 0, hasTemplate: true, hasAdvanced: true, advancedConfig: proj(k), lng: 120.16 + i * 0.001, lat: 30.24 }));
  const count = async (ns) => { const page = flyPage(ns); await packIn(); page._flyLayout = RF.layoutFromCoords(ns.map((n) => [n.lng, n.lat])); page._flyStart(() => {}); return page.data.routeFly.card.stats.find((x) => x.k === '个玩法'); };
  assert.deepEqual(await count(nodes), { v: '10', k: '个玩法' });
  // 有一站是玩法站、配置还没带下来:不写一个错的数
  const partial = nodes.map((n, i) => (i === 3 ? Object.assign({}, n, { advancedConfig: null, hasAdvanced: false, hasTemplate: false, gameTitle: '城隍阁' }) : n));   // normNode:配置没下发 → hasTemplate 也是 false,只剩模板标题
  assert.equal(await count(partial), undefined);
  // 到点即完成的站不算,也不挡
  assert.deepEqual(await count(nodes.concat([{ nodeId: 99, vm: 0, hasTemplate: false, lng: 120.2, lat: 30.24 }])), { v: '10', k: '个玩法' });
});

test('P1-6 / KNOWN 9:这一段 = 进下一站的那段;没有定位不估进度、不写「0 米」', async () => {
  const nodes = [1, 2, 3, 4].map((i) => ({ nodeId: i, name: i + ' · 站' + i, lat: 31.21 + i * 0.001, lng: 121.43 + i * 0.001 }));
  const page = flyPage(nodes, { nextNode: nodes[2], fmPlayer: null });
  page._flyLayout = RF.layoutFromCoords(nodes.map((n) => [n.lng, n.lat]));
  assert.equal(page._flatLeg(), 1, 'stopPts[0] 是第 1 站:进第 3 站的那段从 stopPts[1] 起');
  page._storyTop = 5000; page._storyScrollH = 5200;
  assert.equal(page._flatProgress(page._flyLayout, 1), 0, '读到正文末尾也不算走到');
  page._flatImage = (cb) => cb(null);
  page.openMapPopup(); await new Promise((r) => setImmediate(r));
  const info = page.data.mapPopup.info;
  assert.deepEqual([info.si, info.fix, info.p, info.stop.num, info.stop.name], [1, false, 0, 3, '站3']);
  assert.ok(info.stop.m > 0, '这一段量得出长度');
  // 弹层:没有定位不写米数
  let def; global.Component = (d) => { def = d; };
  delete require.cache[require.resolve('../../pages/playkit/components/map-popup/index.js')];
  require('../../pages/playkit/components/map-popup/index.js');
  global.wx.createOffscreenCanvas = () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ width: 10, addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } }), toDataURL: () => 'data:image/png;base64,AA' });
  const c = Object.assign({ data: Object.assign({}, def.data, { info }), setData(o) { Object.assign(this.data, o); }, _FM: require('../../pages/playkit/utils/flat-map.js')(RF) }, def.methods);
  c._draw(null);
  assert.equal(c.data.turn, '前往下一站'); assert.equal(c.data.left, '');
  assert.doesNotMatch(c.data.turn + c.data.eta, /0 米/);
  c.data.info = Object.assign({}, info, { fix: true, p: 0.5 });
  c._draw(null); assert.match(c.data.left, /^\d+ 米$/); assert.notEqual(c.data.left, '0 米');
  // 底图向页面要(不再有模块级 IMGS 缓存)
  const mp = read('pages/playkit/components/map-popup/index.js');
  assert.doesNotMatch(mp, /IMGS/);
  assert.match(mp, /owner\._flatImage\(cb\)/);
  // 第三轮:弹层在 playkit 分包(pages/play 体积),route-fly.js 向页面 _flyRF() 要;_paint 照常画
  const p2 = Object.assign({ data: Object.assign({}, def.data, { info }), setData(o) { Object.assign(this.data, o); }, selectOwnerComponent: () => page }, def.methods);
  p2._paint(); await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  assert.ok(p2._FM && p2.data.turn === '前往下一站', String(p2._err || ''));
  assert.equal(page._flyRF(), require('../../pages/play/utils/route-fly.js'));
  const pj = JSON.parse(read('pages/play/index.json'));
  assert.equal(pj.usingComponents['cy-map-popup'], '/pages/playkit/components/map-popup/index');
  assert.equal(pj.componentPlaceholder['cy-map-popup'], 'cy-kit-hold');
});

test('P0-4b 雷达只在定位 / 这一段变了才重画,≥ 3 秒一次;滚动正文不触发', async () => {
  const nodes = [1, 2, 3].map((i) => ({ nodeId: i, lat: 31.21 + i * 0.001, lng: 121.43 + i * 0.001 }));
  const page = flyPage(nodes, { nextNode: nodes[1], navMap: true, fmPlayer: null });
  const L = RF.layoutFromCoords(nodes.map((n) => [n.lng, n.lat])); L.img = { dark: 'x' }; page._flyLayout = L;
  let draws = 0; page._flatImage = () => { draws++; };
  const tick = () => new Promise((r) => setImmediate(r));
  page._radarPaint(true); await tick(); assert.equal(draws, 1);
  page._radarAt = 0; page._storyTop = 900; page._radarPaint(); await tick(); assert.equal(draws, 1, '只滚了正文');
  page.data.fmPlayer = { lat: 31.2115, lng: 121.4315 }; page._radarPaint(); await tick(); assert.equal(draws, 2, '有了定位');
  page.data.fmPlayer = { lat: 31.2125, lng: 121.4325 }; page._radarPaint(); await tick(); assert.equal(draws, 2, '3 秒内不再画');
  assert.match(read('pages/play/utils/play-fly.js'), /require\.async\('\.\.\/\.\.\/playkit\/utils\/flat-map\.js'\)/, '平面图在 playkit 分包按需取');
});

test('P0-4a 阅读面:出了屏的章节图清掉 3D transform;列表缓存,陀螺仪帧不再全页查询', () => {
  const src = read('pages/play/utils/wxs/story-lines.wxs');
  const module = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function('module', 'getDate', src)(module, () => new Date());
  const w = module.exports;
  const el = (rect) => { const e = { style: null, st: {}, rect, getBoundingClientRect: () => e.rect, setStyle(s) { e.style = s; }, getState: () => e.st, getDataset: () => ({}) }; return e; };
  const hero = el({ top: 300, height: 200 }); const img = el({ top: 300, height: 200 });
  let queries = 0; const q = [];
  const owner = { selectAllComponents: (sel) => { queries++; return sel === '.hero' ? [hero] : sel === '.hero__img' ? [img] : []; }, requestAnimationFrame: (f) => q.push(f) };
  w.tilt('1,0', '', owner, el({ top: 0, height: 844 }));
  q.shift()();
  assert.match(hero.style.transform, /perspective/);
  const n = queries; q.shift()(); q.shift()();
  assert.equal(queries - n, 2, '陀螺仪帧复用缓存的章节图列表(两帧只剩 .pw-tilt 各一次)');
  hero.rect = { top: 3000, height: 200 }; q.shift()();
  assert.deepEqual([hero.style, img.style], [{ transform: '' }, { transform: '' }], '出屏复位');
  assert.match(src, /if \(!pst\.off\) \{ pst\.off = 1; el\.setStyle\(\{ opacity: '', transform: '' \}\); \}/);
});

test('P0-4c / P1-5 / P2-8:离页放底图;盖住只藏不卸;粒子停', () => {
  const idx = read('pages/play/index.js');
  assert.match(idx, /onUnload\(\) \{[\s\S]*?this\._flatImgObj = null;/);
  const wxml = read('pages/play/index.wxml');
  const line = wxml.split('\n').find((l) => l.includes('<view class="chfull '));
  assert.doesNotMatch(line, / hidden="/);
  const cover = "screen === 'gamePlay' || album.show || (playKit.show && !playKit.pop && !playKit.cam)";
  assert.ok(line.includes('{{' + cover), '同一个盖住条件');
  assert.ok(wxml.includes('kind="{{reducedMotion || ' + cover), '盖住时漂浮物停');
  assert.match(read('pages/play/flow.wxss'), /\.chfull\.is-covered\{ visibility:hidden; pointer-events:none; \}/);
  assert.match(read('pages/play/utils/flow-walk.js'), /const from = box\.scrollTop < 1 && this\._storyTop > 0 \? this\._storyTop : box\.scrollTop/);
});

test('真机 12-19 第三轮:3D 底图贴图长边 ≤ 2048、平面图 ≤ 1024(OSS 现缩);重烘清单带 iw/ih 就用原图;现缩失败退回原图', async () => {
  const P = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/maps/';
  global.wx = { getWindowInfo: () => ({ pixelRatio: 2.75 }) };
  const L = RF.layoutFromManifest(MAN);   // 9914301:1948×1654,pr 1.848 → 原图 3600×3056
  assert.equal(GEO.capped(P + 'a.jpg', L, P), P + 'a.jpg?x-oss-process=image/resize,l_2048');
  assert.equal(GEO.capped(P + 'a.webp', L, P, true), P + 'a.webp?x-oss-process=image/resize,l_1024');
  const small = RF.layoutFromManifest(Object.assign({}, MAN, { pr: 1.05, iw: 2048, ih: 1739 }));   // rebake.py 写回的清单
  assert.deepEqual([small.pr, small.iw, small.ih], [1.05, 2048, 1739]);
  assert.equal(GEO.capped(P + 'a.jpg', small, P), P + 'a.jpg', '重烘后已在上限内:不再走图片处理');
  assert.equal(GEO.capped('http://127.0.0.1:8765/oss/maps/a.jpg', L, P), 'http://127.0.0.1:8765/oss/maps/a.jpg', '截图脚本的本地清单不动');
  assert.equal(GEO.capped(P + 'a.jpg?x=1', L, P), P + 'a.jpg?x=1');
  // 进页取清单:<image> 与预取同一个封顶地址;没有平面图时雷达 / 导航弹层用 3D 底图缩到 1024,不再整张原图常驻
  const page = flyPage([], { topicId: '9914301' });
  const got = [];
  global.wx = { getWindowInfo: () => ({ pixelRatio: 3 }), getImageInfo: (o) => got.push(o.src), request: (o) => o.success({ statusCode: 200, data: Object.assign({}, MAN, { img: { dark: '9914301-dark.jpg', light: '9914301-light.jpg' } }) }) };
  page._flyPrep();
  await new Promise((r) => setTimeout(r, 5));
  assert.match(page._flyImg, /9914301-(dark|light)\.jpg\?x-oss-process=image\/resize,l_2048$/);
  assert.deepEqual(got, [page._flyImg]);
  assert.match(page._flyFlat, /9914301-(dark|light)\.jpg\?x-oss-process=image\/resize,l_1024$/);
  // 组件:现缩地址出错先退回原图一次,再错才换现画街区
  const fly = mountFly({ img: P + 'x.jpg?x-oss-process=image/resize,l_2048' });
  fly.data.src = fly.data.img; fly.onImgErr();
  assert.equal(fly.data.src, P + 'x.jpg'); assert.ok(!fly._imgFail);
  fly.onImgErr(); assert.ok(fly._imgFail);
});

test('真机 12-19 第三轮:底图没在等待时限里到 —— 这一程不显示它(不半路解码上传),落到终帧再显示', () => {
  const L = RF.layoutFromManifest(MAN);
  const fly = mountFly({ layout: L, img: 'https://x/9914301-dark.jpg' });
  fly._try && fly._try();
  assert.equal(fly.data.imgHold, false);
  fly.play(); if (fly._begin) fly._begin();   // 等待时限到:照常起跑
  assert.equal(fly.data.imgHold, true);
  fly.onSkip();
  assert.equal(fly.data.imgHold, false);
  const wxml = read('pages/playkit/components/route-fly/index.wxml');
  assert.match(wxml, /<image class="m3__img" src="\{\{src\}\}" wx:if="\{\{src\}\}" hidden="\{\{imgHold\}\}"/);   // hidden = display:none:不解码、不上传纹理
});

test('第四轮:章节图 / 证据图不常驻 will-change(每张图 2 个常驻合成层,前几章全铺时越读越多);证据图平铺,封面只在屏内由 wxs 写 3D', () => {
  const css = read('pages/play/index.wxss');
  const rules = css.split('\n').filter((l) => /\.hero(__img)?\b/.test(l) && /\{/.test(l));
  rules.forEach((l) => assert.doesNotMatch(l, /will-change/, l.slice(0, 80)));
  assert.match(css, /\.chfull\.is-proto \.hero\.hero--fit \{ transform-style: flat; \}/);
  // 封面:出屏清 transform(不留 3D 层),这一条是去掉 will-change 后层数有界的前提
  assert.match(read('pages/play/utils/wxs/story-lines.wxs'), /if \(st\.on\) \{ st\.on = 0; hs\[j\]\.setStyle\(\{ transform: '' \}\); if \(ps\[j\]\) ps\[j\]\.setStyle\(\{ transform: '' \}\); \}/);
});

test('perf 第五轮:路线不再起跑时给每段挂带延时的过渡(几百个待播动画 = 几百个常驻合成层);同一时刻只有线头一段 + 白光几段在播,直路短段合并', () => {
  const L = RF.layoutFromManifest(MAN);
  const raw = RF.segments(L, 6); const sg = RF.segments(L, 6, 0.6);
  assert.ok(sg.length * 2 < raw.length, raw.length + ' → ' + sg.length);
  for (let i = 1; i < sg.length; i++) assert.ok(sg[i].c > sg[i - 1].c);
  // 往返的直路不能并成一段(回头)
  const back = { path: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }, { x: 5, y: 0 }], cum: [0, 10, 20, 35] };
  assert.equal(RF.segments(back, 6, 0.6).length, 2);
  const wxml = read('pages/playkit/components/route-fly/index.wxml'); const css = read('pages/playkit/components/route-fly/index.wxss');
  assert.doesNotMatch(wxml, /--ld:|--sd:/);
  assert.doesNotMatch(css, /var\(--ld\)|var\(--sd\)/);
  assert.match(wxml, /<view class="m3__rt"><view class="seg seg--base"/);
  assert.match(css, /\.m3__rt \{[^}]*transform:translateZ\(0\);/);
  const timers = []; const realST = global.setTimeout; global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  // 虚拟时钟:组件按 Date.now() 取时间线时间;每一拍只推进 50ms,不掺真实流逝(整套并跑时机器忙,真实时间会把一拍撑大,白光窗口偶尔多算一段)
  const realNow = Date.now; let vnow = realNow(); Date.now = () => vnow;
  try {
    const fly = mountFly({ layout: Object.assign({}, L, { first: 1 }) });
    fly.animate = () => {}; fly.clearAnimation = () => {}; fly._fxDone = true;
    fly.play();
    const n = fly.data.segs.length; let lastLit = 0; let sawSweep = false; let sawCur = false;
    for (let k = 0; k < 2000 && fly._anim; k++) {
      const next = timers.pop(); if (!next) break;
      vnow += 50; next.fn();
      const d = fly.data;
      assert.ok(d.litN >= lastLit, '亮段只增不减'); lastLit = d.litN;
      assert.ok(d.litCur === -1 || d.litCur === d.litN, '线头段 = 第一段没亮完的');
      assert.ok(d.swB - d.swA <= Math.ceil(n / 3), '白光同时 ' + (d.swB - d.swA) + ' / ' + n);
      if (d.swB > d.swA) sawSweep = true; if (d.litCur >= 0) sawCur = true;
    }
    assert.ok(sawSweep && sawCur);
    assert.equal(lastLit, n, '骑完全线亮');
  } finally { global.setTimeout = realST; Date.now = realNow; }
});

test('perf 第六轮:离屏正文图卸载(wxs 报两屏外 / 一屏半内,逻辑层只认章节路径)、离页全卸回来再装、框留量到的高度', () => {
  const SC = require('../../pages/play/utils/story-continuous.js');
  const img = (u) => ({ kind: 'image', url: u }); const txt = { kind: 'text', text: 'x' };
  const prior = [{ items: [] }, { items: [txt, txt, txt, img('a.jpg')] }]; const paras = [txt, txt, txt, txt, txt, txt, txt, img('b.jpg')];
  const sets = []; const page = Object.assign({ data: { chapterPrior: prior, chapterParas: paras }, setData(o) { sets.push(o); if ("imgOff" in o) this.data.imgOff = o.imgOff; } }, SC.methods);
  page._imgFar({ p: 'chapterPrior[1].items[3]', u: 'a.jpg', far: 1, h: 412 });
  assert.deepEqual(sets.pop(), { 'chapterPrior[1].items[3].far': true, 'chapterPrior[1].items[3].h': 412 });
  page._imgFar({ p: 'chapterParas[7]', u: 'b.jpg', far: 0, h: 0 });
  assert.deepEqual(sets.pop(), { 'chapterParas[7].far': false });
  page._imgFar({ p: 'storyIntro.bg', far: 1 }); page._imgFar({ p: 'chapterParas[1].url', far: 1 });
  assert.equal(sets.length, 0, '别的路径不写');
  page._imgSleep(true); assert.equal(page.data.imgOff, true); page._imgSleep(true); assert.equal(sets.length, 1, '没变不发');
  page._imgSleep(false); assert.equal(page.data.imgOff, false);
  const wxml = read('pages/play/index.wxml');
  assert.equal((wxml.match(/src="\{\{img\.fit\(imgOff \|\| item\.far \? '' : item\.url, imgCtx, 'hero', true\)\}\}"/g) || []).length, 2);
  assert.match(wxml, /data-p="chapterPrior\[\{\{ci\}\}\]\.items\[\{\{index\}\}\]" data-u="\{\{item\.url\}\}" data-far="\{\{item\.far \? 1 : 0\}\}" data-h="\{\{item\.h \|\| 0\}\}" style="\{\{item\.h \? 'min-height:' \+ item\.h \+ 'px' : ''\}\}"/);
  assert.match(wxml, /data-p="chapterParas\[\{\{index\}\}\]" data-u="\{\{item\.url\}\}" data-far=/);
  assert.match(wxml, /wx:for="\{\{chapterPrior\}\}" wx:for-item="c" wx:for-index="ci"/);
  const wxs = read('pages/play/utils/wxs/story-lines.wxs');
  assert.match(wxs, /want = d > H \* 2 \? 1 : \(d < H \* 1\.5 \? 0 : cur\)/);
  assert.match(wxs, /if \(host\.getBoundingClientRect\) farImgs\(host, ins\);/);
  const js = read('pages/play/index.js');
  assert.match(js, /if \(leaving && this\._imgSleep\) this\._imgSleep\(true\);/);
  assert.match(js, /if \(this\.data\.chapterFull\) this\._tiltStart\(\); if \(this\._imgSleep\) this\._imgSleep\(false\);/);
  assert.match(js, /imgCtx: Object\.assign\(imageUrl\.wxsContext\(\), \{ dpr: Math\.min\(2, imageUrl\.wxsContext\(\)\.dpr\) \}\)/);
});

test('perf 第六轮:卸载还内存 —— 模块不再挂住旧页、画布缩 0、翻牌组件画布 / 封面解掉、面朝下监听真能关', () => {
  const FW = require('../../pages/play/utils/flow-walk.js');
  let hits = 0; const a = { _maybeLeg() { hits++; } }; const b = {};
  FW.attachRide(a); FW.detachRide(b); FW.notifyRide(); assert.equal(hits, 1, '别的页卸载不放');
  FW.detachRide(a); FW.notifyRide(); assert.equal(hits, 1, '本页卸载后模块不再挂着它');
  const js = read('pages/play/index.js');
  assert.match(js, /if \(this\._flyFree\) this\._flyFree\(\); this\._flatImgObj = null;/);   // BUG-17b:先放再摘(原顺序 _flyFree 拿不到底图)
  assert.match(js, /const cv = res\[0\]\.node, dpr = 2; this\._routeCv = cv;/);
  const PFm = loadPlayFly();
  const cv = { width: 300, height: 200 }; const rc = { width: 3000, height: 4000 }; const img = { src: 'x' };
  const page = Object.assign({ _flatImgObj: { img, cv }, _routeCv: rc }, PFm.methods());
  page._flyFree();
  assert.deepEqual([cv.width, cv.height, rc.width, rc.height, img.src, page._flatImgObj, page._routeCv], [0, 0, 0, 0, '', null, null]);
  const look = read('pages/play/utils/play-look.js');
  assert.match(look, /this\._faceDownAccel = holdAccelerometer\(wx, onAccel\);/);
  assert.doesNotMatch(look, /wx\.onAccelerometerChange\(onAccel\)/);
  const cf = read('pages/playkit/components/chapter-flip/index.js');
  assert.match(cf, /detached\(\) \{[^\n]*this\._free\(\); \}/);
  assert.match(cf, /z\(this\._cv\); \(this\._art \|\| \[\]\)\.forEach\(\(a\) => z\(a && a\.canvas\)\);/);
});

test('perf 第六轮:开飞不黑屏 —— 用预取的本地底图、最多等 1.2s;本地文件坏了退回网络地址;彩纸搬去 playkit 按需载入', () => {
  const src = read('pages/playkit/components/route-fly/index.js');
  assert.match(src, /setTimeout\(begin, \(this\._leg \? 1000 : 1200\) \* motionScale\(\)\)/);
  assert.match(src, /if \(r && s !== r && !\/\^https\?:\/\.test\(s\)\) \{ this\.setData\(\{ src: r \}\); return; \}/);
  assert.match(src, /require\.async\('\.\.\/\.\.\/utils\/confetti\.js'\)/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/utils/confetti.js')));
  assert.match(read('pages/play/utils/play-fly.js'), /remote: this\._flyImg \|\| '' \}\);/);
});

/** 按微信 setData 的路径语义写入(下标越界会把数组撑长,中间补 undefined 空位) */
function applyPaths(data, o) {
  for (const k of Object.keys(o)) {
    const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.'); let t = data;
    for (let i = 0; i < keys.length - 1; i++) { if (t[keys[i]] == null) t[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {}; t = t[keys[i]]; }
    t[keys[keys.length - 1]] = o[k];
  }
}

test('z22 回归:离屏卸图的旧路径(整章重铺后条目变少 / 换位)不写,chapterParas / chapterPrior[].items 不出 undefined 空位', () => {
  const SC = require('../../pages/play/utils/story-continuous.js');
  const img = (u) => ({ kind: 'image', url: u }); const txt = (t) => ({ kind: 'text', text: t });
  const page = Object.assign({ data: { chapterParas: [txt('a'), img('x.jpg'), txt('b')], chapterPrior: [{ items: [img('p.jpg')] }] }, setData(o) { applyPaths(this.data, o); } }, SC.methods);
  // wxs 1 秒内缓存的旧节点:重铺前这一章有 12 段,第 11 段是图;重铺后只剩 3 段
  page._imgFar({ p: 'chapterParas[11]', u: 'old.jpg', far: 1, h: 300 });
  page._imgFar({ p: 'chapterPrior[0].items[4]', u: 'p.jpg', far: 1, h: 300 });
  page._imgFar({ p: 'chapterPrior[3].items[0]', u: 'p.jpg', far: 1, h: 300 });
  // 换位:同一下标此刻是文字 / 另一张图
  page._imgFar({ p: 'chapterParas[0]', u: 'x.jpg', far: 1, h: 300 });
  page._imgFar({ p: 'chapterParas[1]', u: 'y.jpg', far: 1, h: 300 });
  assert.equal(page.data.chapterParas.length, 3);
  assert.equal(page.data.chapterPrior.length, 1);
  assert.equal(page.data.chapterPrior[0].items.length, 1);
  const all = page.data.chapterParas.concat(...page.data.chapterPrior.map((c) => c.items || []));
  assert.doesNotThrow(() => all.find((p) => p.kind === 'stopdone'));
  assert.ok(all.every((p) => p && !('far' in p)), '旧路径一个都没写进去');
  // 路径上就是这张图:照常卸 / 装
  page._imgFar({ p: 'chapterParas[1]', u: 'x.jpg', far: 1, h: 300 });
  assert.equal(page.data.chapterParas[1].far, true); assert.equal(page.data.chapterParas[1].h, 300);
  page._imgFar({ p: 'chapterPrior[0].items[0]', u: 'p.jpg', far: 1, h: 0 });
  assert.equal(page.data.chapterPrior[0].items[0].far, true);
  assert.equal(page.data.chapterParas.length, 3);
  const wxs = read('pages/play/utils/wxs/story-lines.wxs');
  assert.equal((wxs.match(/ins\.callMethod\('_imgFar', \{ p: ds\.p, u: ds\.u,/g) || []).length, 2, 'wxs 两处都带上图址');
});
