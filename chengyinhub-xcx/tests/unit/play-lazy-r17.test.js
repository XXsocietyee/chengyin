'use strict';
// r17 包体(pages/play est 上限 1925KB):只记一笔的埋点 / 角色反应 / 定位看门狗 / 低电量与联网补读挪进 playkit 分包,
// 游玩页经 play-lazy.js 留同名桩按需 require.async。钉住:按调用顺序转发、载好后同步直调、载不到不抛也不留未处理 rejection、下次再试;
// 判定久等 watchVerdict / 网络失败 netFail / 离线副本 / _keepShownOnNetFail 仍同步留在 pages/play。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const { lazyMixin, chapterEvents, feedbackTrack, locHealth, streetLazy } = require('../../pages/play/utils/play-lazy.js');
const tick = () => new Promise((r) => setTimeout(r, 0));

test('载入前的调用按顺序转给真方法(同 this、同参数),载好后同步直调;methods(req) 的参数原样交给真模块', async () => {
  const log = [];
  let gotReq = null;
  const real = { methods(req) { gotReq = req; return { a(x) { log.push(['a', this.id, x]); }, b(x) { log.push(['b', this.id, x]); } }; } };
  const lz = lazyMixin(() => Promise.resolve(real), ['a', 'b']);
  const page = Object.assign({ id: 7 }, lz.methods('REQ'));
  page.a(1); page.b(2); page.a(3);
  assert.deepEqual(log, [], '还没载好');
  await tick();
  assert.deepEqual(log, [['a', 7, 1], ['b', 7, 2], ['a', 7, 3]]);
  assert.equal(gotReq, 'REQ');
  page.b(4);
  assert.deepEqual(log[3], ['b', 7, 4], '载好之后同步');
});

test('分包载不到:这一笔跳过,不抛、不留未处理的 rejection;下次调用重新载', async () => {
  let n = 0, unhandled = 0;
  const onU = () => { unhandled += 1; };
  process.on('unhandledRejection', onU);
  try {
    const hits = [];
    const lz = lazyMixin(() => (++n === 1 ? Promise.reject(new Error('subpackage load fail')) : Promise.resolve({ methods: () => ({ a(x) { hits.push(x); } }) })), ['a']);
    const page = lz.methods();
    assert.doesNotThrow(() => page.a('lost'));
    await tick(); await tick();
    assert.deepEqual(hits, []);
    page.a('ok');
    await tick();
    assert.deepEqual(hits, ['ok']);
    assert.equal(n, 2);
    // 没有 require.async(node)的真桩:同样静默
    const p = Object.assign({ data: {} }, chapterEvents.methods(), feedbackTrack.methods(), locHealth.methods(), streetLazy.methods());
    ['_chapterShown', '_chapterEnter', '_chapterTap', '_fbRunStart', '_fbRunFinish', '_flowDeadEnd', '_fbPlayHide', '_fbLeave',
      '_startLocationHealth', '_stopLocationHealth', '_onLocationLost', '_onLocationAlive', '_netBack', '_readBattery'].forEach((k) => assert.doesNotThrow(() => p[k]()));
    await tick(); await tick();
    assert.equal(unhandled, 0);
  } finally { process.off('unhandledRejection', onU); }
});

test('桩的名字与 playkit 真模块的方法一一对应;真模块在 playkit、只 require 自己目录或主包', () => {
  const pairs = [
    ['pages/playkit/utils/chapter-events.js', chapterEvents], ['pages/playkit/utils/play-feedback-track.js', feedbackTrack],
    ['pages/playkit/utils/play-location-health.js', locHealth], ['pages/playkit/utils/street-conditions-lazy.js', streetLazy],
  ];
  const lazySrc = read('pages/play/utils/play-lazy.js');
  for (const [file, lz] of pairs) {
    assert.match(lazySrc, new RegExp("require\\.async\\('\\.\\./\\.\\./" + file.slice('pages/'.length).replace(/[.]/g, '\\.') + "'\\)"));
    const src = read(file);
    for (const m of src.matchAll(/require\('([^']+)'\)/g)) assert.ok(m[1].startsWith('./') || m[1].startsWith('../../../utils/'), file + ' → ' + m[1]);
    const mod = require(path.join(ROOT, file));
    assert.deepEqual(Object.keys(lz.methods()).sort(), Object.keys(mod.methods(() => {})).sort(), file);
  }
  const ct = require('../../pages/playkit/utils/cast-moment-track.js').methods(() => {});
  assert.deepEqual(Object.keys(ct).sort(), ['_momentReact', '_momentShow', '_momentTick', '_momentWrong']);
});

test('要同步的留在 pages/play:判定久等 / 网络失败上报 / 离线副本 / 断网保留屏上内容 / 遇到问题入口', () => {
  const fb = require('../../pages/play/utils/play-feedback.js');
  assert.equal(typeof fb.watchVerdict, 'function'); assert.equal(typeof fb.netFail, 'function');
  for (const k of ['openPlayReport', 'closePlayReport', 'onLeaveReport', '_fbCtx', '_fbOff', '_fbPlayShow']) assert.equal(typeof fb.methods()[k], 'function', k);
  assert.equal(typeof require('../../pages/play/utils/street-conditions.js').methods._keepShownOnNetFail, 'function');
  assert.ok(fs.existsSync(path.join(ROOT, 'pages/play/utils/route-offline-cache.js')));
  const js = read('pages/play/index.js');
  assert.match(js, /const \{ chapterEvents, feedbackTrack \} = require\('\.\/utils\/play-lazy\.js'\);/);
  assert.match(js, /const \{ locHealth \} = require\('\.\/utils\/play-lazy\.js'\);/);
  assert.match(js, /\.\.\.playFeedback\.methods\(\), \.\.\.feedbackTrack\.methods\(\),/);
});
