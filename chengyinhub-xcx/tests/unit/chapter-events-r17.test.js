// r17-L04 章节层埋点:chapter_enter / chapter_end_shown / chapter_continue_tap / tap_dead 的字段与去重;
// continueChapterGate 每个静默 return 前都留痕(只记录,不改行为);kit_fail{subpkg_load};client_perf 属性包进 properties。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const ROOT = path.join(__dirname, '../..');
const tracked = [];
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/(^|\/)analytics\.js$/.test(request)) return { track: (name, payload) => { tracked.push({ name, payload }); return true; } };
  if (/(^|\/)client-error\.js$/.test(request)) return { reportClientError: (kind, msg) => { tracked.push({ name: 'client_error:' + kind, payload: msg }); return true; } };
  return origLoad.apply(this, arguments);
};

function freshEvents() {
  const p = require.resolve('../../pages/playkit/utils/chapter-events.js')   // r17 包体:埋点本体在 playkit,游玩页经 play-lazy.js 按需载入;
  delete require.cache[p];
  return require(p);
}

function page(extra) {
  const ce = freshEvents();
  return Object.assign({ data: { topicId: 12, chapter: { id: 302 }, chapterCards: [{ id: 300, opening: true }, { id: 301 }, { id: 302 }] },
    _routeState: { sessionId: 88 }, _look: { palette: 'XMAS' } }, ce.methods(), extra || {});
}

beforeEach(() => { tracked.length = 0; });

test('chapter_enter / chapter_end_shown:bizType=topic_chapter、只放 id 与枚举码,同局同章只发一次', () => {
  const p = page();
  p._chapterEnter(); p._chapterEnter();
  p._chapterShown(true, false); p._chapterShown(true, false);
  p._chapterShown(true, true);
  assert.deepEqual(tracked.map((t) => t.name), ['chapter_enter', 'chapter_end_shown', 'chapter_end_shown']);
  const enter = tracked[0].payload;
  assert.equal(enter.bizType, 'topic_chapter');
  assert.equal(enter.bizId, 302);
  assert.deepEqual(enter.properties, { topicId: '12', runId: '88', chapterIdx: 2, look: 'XMAS' });
  assert.equal(enter.idempotencyKey, 'chapter_enter:88:302:1');
  assert.equal(tracked[2].payload.properties.isFinal, true);
});

test('chapter_continue_tap 每次都记 blocked;3 秒内被挡 3 次 → 一条 tap_dead;每屏最多 10 条', () => {
  const p = page({ _chapterReadCursor: { id: 1 } });
  p.data.chapterGate = { show: true };
  p._chapterShown(false);
  for (let i = 0; i < 12; i++) p._chapterTap();
  const taps = tracked.filter((t) => t.name === 'chapter_continue_tap');
  const dead = tracked.filter((t) => t.name === 'tap_dead');
  assert.equal(taps.length, 10);
  assert.equal(taps[0].payload.properties.blocked, 'read_cursor');
  assert.equal(taps[0].payload.properties.screen, 'open');
  assert.equal(typeof taps[0].payload.properties.msSinceShown, 'number');
  assert.equal(dead.length, 1);
  assert.deepEqual(dead[0].payload.properties, { topicId: '12', runId: '88', chapterIdx: 2, control: 'chapter_continue', blocked: 'read_cursor', taps: 3 });
});

test('放行的点击不算哑点;试玩 / 模拟不发', () => {
  const p = page();
  p.data.chapterGate = { show: true, endOnly: true };
  for (let i = 0; i < 4; i++) p._chapterTap();
  assert.equal(tracked[0].payload.properties.screen, 'end');
  assert.equal(tracked[0].payload.properties.blocked, 'none');
  assert.equal(tracked.filter((t) => t.name === 'tap_dead').length, 0);
  tracked.length = 0;
  const preview = page({ data: { topicId: 1, isPreview: true, chapter: { id: 1 } } });
  preview._chapterEnter(); preview._chapterTap();
  assert.equal(tracked.length, 0);
});

test('lead_hold:等待放行屏上被挡也记', () => {
  const p = page({ _leadHolds: () => true });
  p.data.chapterGate = { show: true, held: true };
  p._chapterTap();
  assert.equal(tracked[0].payload.properties.blocked, 'lead_hold');
});

test('play 页:continueChapterGate 第一句(在所有静默 return 之前)记 chapter_continue_tap,门收起记 chapter_enter,完成屏 / 结局屏记 chapter_end_shown', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8');
  const body = src.slice(src.indexOf('  continueChapterGate() {'), src.indexOf('  /** 滑动核销确认'));
  assert.match(body, /^  continueChapterGate\(\) \{\n    this\._chapterTap\(\);/);
  assert.match(body, /this\._chapterEnter\(\)/);
  assert.match(src, /\.\.\.chapterEvents\.methods\(\)/);
  assert.match(src, /if \(this\.data\.allDone && !isShopDay && !\(this\._finSeen && this\._finSeen\(\)\)\) this\._chapterShown\(true, true\);/);   // z54:纪念卡撤掉后在完成面板首次放出时记,同一处
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/play/utils/xmas-play.js'), 'utf8'), /xmasFinale: model \}\); if \(this\._chapterShown\) this\._chapterShown\(true, true\);/);
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-fly.js'), 'utf8'), /this\._chapterShown\(true, false\)/);
});

test('play-boot:分包重试用尽 → kit_fail{code:subpkg_load} + 实时日志,之后照常放行 kitReady', () => {
  delete require.cache[require.resolve('../../pages/play/utils/play-boot.js')];
  const boot = require('../../pages/play/utils/play-boot.js');
  const p = { data: { topicId: 12 }, _routeState: { sessionId: 88 } };
  boot.kitFail(p, 3);
  const fail = tracked.find((t) => t.name === 'kit_fail');
  assert.ok(fail);
  assert.deepEqual(fail.payload.properties, { topicId: '12', runId: '88', kitKey: 'playkit', code: 'subpkg_load', attempt: 3 });
  assert.ok(tracked.find((t) => t.name === 'client_error:kit_fail'));
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-boot.js'), 'utf8');
  assert.match(src, /else \{ kitFail\(page, n\); done\(\); \}/);
});

test('client_perf:指标在 properties 里(以前平铺在顶层,被埋点通道清成 {});errs 只报条数', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/playkit/utils/perf-probe.js'), 'utf8');
  assert.match(src, /analytics\.track\('client_perf', \{ bizType: 'play_perf', bizId: [^}]+, properties: props \}\)/);
  assert.match(src, /errs: st\.errs\.length/);
});
