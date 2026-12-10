'use strict';
// scripts/_shot_guard.js(截图守卫)的纯规则与静态扫描。规则 1–4、6、7 的判据用业主 12-10 抓到的三个真毛病做样本:
// #308 指认栏两个按钮不一样高、#298 选章弹窗开着 0 行、3D 路段图站钉埋进地面半个圆。规则 5 是全仓静态扫描(棘轮)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const g = require('../../scripts/_shot_guard.js');

const XCX = path.resolve(__dirname, '../..');

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-'));
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

/* ---------- 规则 5(静态) ---------- */

const POP_JS = (type) => "Component({ properties: { show: { type: Boolean, value: false }, acts: { type: " + type + ", value: [] }, title: String } });";
function popApp(type, bind, setKey) {
  return fixture({
    'app.json': JSON.stringify({ pages: ['pages/p/index'] }),
    'components/pop/index.js': POP_JS(type),
    'components/pop/index.json': '{"component":true}',
    'components/pop/index.wxml': '<view class="pp" wx:if="{{show}}"><view class="pp__go" wx:for="{{acts}}" wx:key="value">{{item.text}}</view></view>',
    'pages/p/index.json': JSON.stringify({ usingComponents: { 'proto-pop': '/components/pop/index' } }),
    'pages/p/index.wxml': '<view class="play">\n<proto-pop id="chpick" show="{{chapterPick.show}}" acts="' + bind + '" />\n</view>',
    'pages/p/index.js': "Page({ data: { chapterPick: { show: false, acts: [] } }, open() { this.setData({ '" + setKey + "': true }); } });",
  });
}

test('规则 5:Array 型属性 + 点路径绑定 + 同一父对象的点路径 setData(#298 的形状)被抓到', () => {
  const dir = popApp('Array', '{{chapterPick.acts}}', 'chapterPick.show');
  try {
    const f = g.staticArrayPropScan(dir);
    assert.equal(f.length, 1);
    assert.equal(f[0].file, 'pages/p/index.wxml');
    assert.equal(f[0].line, 2);
    assert.equal(f[0].prop, 'acts');
    assert.equal(f[0].expr, '{{chapterPick.acts}}');
    assert.deepEqual(f[0].setKeys, ['chapterPick.show']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('规则 5:type:null(#298 的修法)、非点路径绑定、没有点路径 setData 都不报', () => {
  for (const [type, bind, key] of [['null', '{{chapterPick.acts}}', 'chapterPick.show'], ['Array', '{{acts}}', 'chapterPick.show'], ['Array', '{{chapterPick.acts}}', 'other.show']]) {
    const dir = popApp(type, bind, key);
    try { assert.deepEqual(g.staticArrayPropScan(dir), [], type + ' ' + bind + ' ' + key); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('规则 5:全仓扫描结果与已知清单完全一致(新增要红,修好的要从清单删掉)', () => {
  const now = g.staticArrayPropScan(XCX).map(g.staticKey).sort();
  const known = g.staticBaseline().slice().sort();
  assert.deepEqual(now.filter((k) => known.indexOf(k) < 0), [], 'new Array-typed props bound through a dotted path: declare them type: null (see components/proto-pop/index.js acts)');
  assert.deepEqual(known.filter((k) => now.indexOf(k) < 0), [], 'fixed entries: delete them from ' + path.relative(XCX, g.BASELINE_FILE));
  assert.ok(!known.some((k) => /proto-pop\|acts\|\{\{chapterPick\.acts\}\}/.test(k)), '#298 的选章弹窗已修,不得回到清单');
});

test('规则 5:组件属性解析认 { type: X } 与简写 X', () => {
  const dir = fixture({ 'c/index.js': "Component({ properties: { a: { type: Array, value: [] }, b: Array, c: { type: null }, d: { value: 1, type: Number }, e: { type: Object, observer() { if (x) { y(); } } }, f: String } });" });
  try { assert.deepEqual(g.componentProps(path.join(dir, 'c/index')), { a: 'Array', b: 'Array', c: 'null', d: 'Number', e: 'Object', f: 'String' }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ---------- 规则 1 ---------- */

const R = (sel, left, top, width, height) => ({ sel, left, top, width, height, style: { opacity: '1', visibility: 'visible', display: 'flex' } });

test('规则 1:#308 指认栏「再想想」与「指认」高度不同被抓到,数字写清楚', () => {
  const out = g.rowMismatches([R('.ac__ghost', 16, 700, 120, 44), R('.g-btn.ac__go', 148, 698, 211, 48)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].a, '.ac__ghost');
  assert.equal(out[0].b, '.g-btn.ac__go');
  assert.equal(out[0].dHeight, 4);
  assert.equal(out[0].dCentre, 0);
});

test('规则 1:同高同中线、在不同行、离得远、叠放的翻页卡都不报;差 2px 以内放过', () => {
  assert.deepEqual(g.rowMismatches([R('.a', 16, 700, 120, 48), R('.b', 148, 700, 211, 48)]), []);
  assert.deepEqual(g.rowMismatches([R('.a', 16, 700, 120, 48), R('.b', 148, 701.5, 211, 46.5)]), []);
  assert.deepEqual(g.rowMismatches([R('.a', 16, 600, 120, 44), R('.b', 16, 700, 120, 48)]), []);
  assert.deepEqual(g.rowMismatches([R('.a', 16, 700, 60, 44), R('.b', 300, 698, 60, 48)]), []);
  assert.deepEqual(g.rowMismatches([R('.a', 16, 300, 300, 400), R('.b', 16, 300, 300, 420)]), []);
  assert.equal(g.rowMismatches([R('.a', 16, 700, 120, 44), R('.b', 148, 698, 211, 48)], 5).length, 0);
});

test('规则 1:静态模型把指认栏两个按钮认成同一组兄弟', () => {
  const m = g.fileModel(XCX, path.join(XCX, 'pages/playkit/components/playkit-accusation/index'));
  const groups = m.groups.map((grp) => grp.map((i) => m.btns[i].s));
  assert.ok(groups.some((grp) => grp.indexOf('.ac__ghost') >= 0 && grp.indexOf('.g-btn.ac__go') >= 0), JSON.stringify(groups));
});

/* ---------- 规则 2 ---------- */

const CHROME = { width: 375, height: 812, statusBar: 44, capsule: { left: 281, top: 48, width: 87, height: 32 }, homeTop: 778 };

test('规则 2:出屏、压胶囊、压状态栏、压 Home 条各自报出;整块在屏外的不报', () => {
  const kinds = (r) => g.chromeHits(r, CHROME).map((x) => x.kind + (x.area ? ':' + x.area : ''));
  assert.deepEqual(kinds(R('.x', 300, 400, 100, 40)), ['off-viewport']);
  assert.deepEqual(kinds(R('.x', 250, 52, 60, 24)), ['nav-overlap:capsule']);
  assert.deepEqual(kinds(R('.x', 16, 20, 60, 20)), ['nav-overlap:status-bar']);
  assert.deepEqual(kinds(R('.x', 16, 760, 343, 44)), ['home-band']);
  assert.deepEqual(kinds(R('.x', 16, 400, 343, 44)), []);
  assert.deepEqual(kinds(R('.x', 400, 400, 100, 40)), []);
  assert.deepEqual(kinds(Object.assign(R('.x', 300, 400, 100, 40), { style: { opacity: '0' } })), []);
});

test('规则 2 marker-sunk:3D 路段图站钉埋进地面半个圆被抓到,修好的 / 起点圆点不报', () => {
  const anchor = { left: 180, top: 300, width: 0, height: 0 };
  const sunk = g.markerSunk(anchor, R('.mk__c.m3pin', 168, 288, 24, 24));   // 原 --mb:-12px:下半个圆在锚点以下
  assert.ok(sunk);
  assert.equal(sunk.sunk, 12);
  assert.equal(g.markerSunk(anchor, R('.mk__c.m3pin', 168, 274, 24, 24)), null);   // 修好:--mb:2px
  assert.equal(g.markerSunk(anchor, R('.mk__c.m3start', 160, 267, 40, 42)), null);   // 起点圆点中心落在点上(-9px,原型)
  assert.equal(g.markerSunk(anchor, R('.m3__plane', 0, 0, 800, 800)), null);
});

test('规则 2:静态模型从 wxss 认出 0×0 锚点 .mk,站钉配对为 .mk.mk--stop > .mk__c.m3pin', () => {
  const m = g.fileModel(XCX, path.join(XCX, 'pages/play/components/route-fly/index'));
  assert.ok(m.marks.some((k) => k.a === '.mk.mk--stop' && k.c === '.mk__c.m3pin'), JSON.stringify(m.marks));
});

/* ---------- 规则 3 ---------- */

test('规则 3:overflow:hidden 下 scrollWidth 超出宽度报裁切;可见溢出不报;量不到记 unmeasured', () => {
  const st = (o) => Object.assign({ opacity: '1', visibility: 'visible', display: 'block', overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' }, o);
  const c = g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 260, style: st() });
  assert.deepEqual(c, { scrollWidth: 260, clientWidth: 200, ellipsis: true, axis: 'x' });
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 201, style: st() }), null);
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 260, style: st({ overflow: 'visible', 'overflow-x': 'visible', 'overflow-y': 'visible' }) }), null);
  assert.deepEqual(g.textClip({ left: 0, top: 0, width: 200, height: 20, style: st() }), { unmeasured: true });
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 40, scrollWidth: 200, scrollHeight: 60, style: st({ '-webkit-line-clamp': '2', 'white-space': 'normal' }) }).axis, 'y');
});

/* ---------- 规则 4 ---------- */

test('规则 4:#298 选章弹窗开着、页面 3 行、组件属性 0 → 报;0 行渲染也报;关着或数组空不报', () => {
  assert.equal(g.emptyOpen({ open: true, srcLen: 3, propLen: 0, rows: 0 }).propLen, 0);
  assert.equal(g.emptyOpen({ open: true, srcLen: 3, propLen: 3, rows: 0 }).rows, 0);
  assert.equal(g.emptyOpen({ open: true, srcLen: 3, propLen: 3, rows: 3 }), null);
  assert.equal(g.emptyOpen({ open: false, srcLen: 3, propLen: 0, rows: 0 }), null);
  assert.equal(g.emptyOpen({ open: true, srcLen: 0, propLen: 0, rows: 0 }), null);
});

test('规则 4:页面模型能从 #chpick 宿主读到 acts 绑定,proto-pop 的行是 wx:for="{{_acts}}" 的 .pp__go', () => {
  const m = g.pageModel('pages/play/index', XCX);
  const host = m.page.hosts.find((h) => h.id === 'chpick');
  assert.ok(host);
  assert.equal(host.binds.acts, '{{chapterPick.acts}}');
  assert.equal(host.binds.show, '{{chapterPick.show}}');
  const pp = m.comps[host.comp];
  assert.ok(pp.rows.some((r) => r.s === '.pp__go' && /_acts/.test(r.list)), JSON.stringify(pp.rows));
  assert.ok(pp.via.length > 0, 'proto-pop 有跨组件祖先选择器');
});

/* ---------- 规则 6 ---------- */

test('规则 6:correct / wrong 终帧在反馈区的像素差(同图 0,反馈区换色 > 阈值,区域外的差不算)', () => {
  const { writePng } = require('../../scripts/lib/png.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-png-'));
  try {
    const a = path.join(dir, 'a.png');
    const b = path.join(dir, 'b.png');
    const c = path.join(dir, 'c.png');
    writePng(a, 40, 40, () => [20, 20, 20]);
    writePng(b, 40, 40, (x, y) => (y >= 20 ? [200, 40, 40] : [20, 20, 20]));   // 下半(反馈区)变红
    writePng(c, 40, 40, (x, y) => (y < 10 ? [200, 200, 200] : [20, 20, 20]));   // 只有顶上变
    assert.equal(g.pngDiff(a, a, null).ratio, 0);
    assert.equal(g.pngDiff(a, b, { left: 0, top: 20, width: 40, height: 20 }).ratio, 1);
    assert.equal(g.pngDiff(a, c, { left: 0, top: 20, width: 40, height: 20 }).ratio, 0);
    assert.equal(g.pngDiff(a, b, { left: 0, top: 10, width: 20, height: 10 }, { scale: 2 }).ratio, 1);   // 逻辑 px × 截图倍率
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('规则 6:反馈区优先取 verdict 等几何,没有就整屏去掉顶栏', () => {
  const r = g.feedbackRegion([{ key: 'verdict', left: 20, top: 300, width: 335, height: 200 }], [{ key: 'verdict', left: 20, top: 310, width: 335, height: 220 }], CHROME);
  assert.deepEqual(r, { left: 20, top: 300, width: 335, height: 230, from: 'geom' });
  assert.equal(g.feedbackRegion([], [], CHROME).from, 'screen');
  assert.equal(g.feedbackRegion([], [], CHROME).top, 84);
});

/* ---------- 规则 7 ---------- */

test('规则 7:慢放下第 0、1 帧弹窗一样 = 第 0 帧就是终态 → 报;在动 / 原速 / 不可见不报', () => {
  const s = (o) => Object.assign({ sel: '.play >>> .pp', i: 0, left: 20, top: 200, width: 335, height: 300, transform: 'none', opacity: '1', style: { opacity: '1' } }, o);
  assert.equal(g.popNoMotion([s()], [s()], 10).length, 1);
  assert.deepEqual(g.popNoMotion([s({ transform: 'matrix(0.6, 0, 0, 0.6, 0, 40)' })], [s({ transform: 'matrix(0.8, 0, 0, 0.8, 0, 20)' })], 10), []);
  assert.deepEqual(g.popNoMotion([s({ height: 120 })], [s()], 10), []);
  assert.deepEqual(g.popNoMotion([s()], [s()], 1), []);
  assert.deepEqual(g.popNoMotion([s({ style: { opacity: '0' } })], [s({ style: { opacity: '0' } })], 10), []);
});

/* ---------- 接线与打包 ---------- */

test('harness 每种模式拍完都调守卫,结束写 guard.json;GUARD=0 关掉', () => {
  const src = fs.readFileSync(path.join(XCX, 'scripts/_shot_states.js'), 'utf8');
  for (const fn of ['shootStates', 'shootFrames', 'shootGamesLook', 'shootLooks', 'shootFlow', 'shootSheet', 'shootXmas']) {
    const at = src.indexOf('async function ' + fn + '(');
    assert.ok(at >= 0, fn);
    const next = src.indexOf('\nasync function ', at + 10);
    assert.ok(/guardShot\(mp,/.test(src.slice(at, next < 0 ? undefined : next)), fn + ' 没调 guardShot');
  }
  assert.ok(/GUARD\.afterFrame\(/.test(src), 'frames 模式要采第 0、1 帧');
  assert.ok(/GUARD\.finish\(\)/.test(src));
  assert.ok(/── 守卫/.test(src), 'harness 头部有守卫的用法说明');
  assert.equal(g.createGuard({ GUARD: '0' }, os.tmpdir(), 'states').finish(), null);
});

test('finish 写 OUT/guard.json 并打印 GUARD <n> issues', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-out-'));
  const log = console.log;
  const lines = [];
  console.log = (...a) => lines.push(a.join(' '));
  try {
    const out = g.createGuard({}, dir, 'states').finish();
    const j = JSON.parse(fs.readFileSync(path.join(dir, 'guard.json'), 'utf8'));
    assert.equal(j.count, out.count);
    assert.ok(Array.isArray(j.issues) && Array.isArray(j.coverage) && Array.isArray(j.staticKnown));
    assert.ok(lines.some((l) => /^GUARD \d+ issues/.test(l)), lines.join('\n'));
  } finally { console.log = log; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('GUARD_IGNORE:子串或 /正则/ 过滤', () => {
  const list = g.ignoreList('.ac__ghost, /m3pin$/');
  assert.ok(g.ignored({ selector: '.ac__ghost | .g-btn.ac__go' }, list));
  assert.ok(g.ignored({ selector: '.mk.mk--stop > .mk__c.m3pin' }, list));
  assert.ok(!g.ignored({ selector: '.pp__go' }, list));
});

test('不进包:守卫脚本与已知清单都不在上传文件里,也没有上传代码引用它们', () => {
  const graph = require('../../scripts/lib/package-graph.js');
  const built = graph.build();
  for (const f of ['scripts/_shot_guard.js', 'scripts/baselines/shot-guard-array-props.json', 'scripts/_shot_states.js', 'scripts/lib/png.js']) {
    assert.equal(built.files.has(f), false, f + ' 在包文件里');
    assert.equal(built.shipped.has(f), false, f + ' 会被上传');
  }
  for (const f of built.shipped) assert.ok(!/(^|\/)_shot_guard(\.js)?$/.test(f), f);
});

/* ---------- 运行时采集:假逻辑层端到端(DevTools 不在 CI 上;这里保证 collectInPage 的代码路径能跑、规则接得上) ---------- */

test('afterShot 端到端:#298 选章弹窗(页面 3 行、组件 0)与 #308 指认栏按钮在假逻辑层里被报出', async () => {
  const RECTS = {
    '.play >>> .ac__ghost': [{ left: 16, top: 700, width: 120, height: 44 }],
    '#playKit >>> .ac__ghost': [{ left: 16, top: 700, width: 120, height: 44 }],
    '.play >>> .g-btn.ac__go': [{ left: 148, top: 698, width: 211, height: 48 }],
    '#playKit >>> .g-btn.ac__go': [{ left: 148, top: 698, width: 211, height: 48 }],
  };
  const style = { opacity: '1', visibility: 'visible', display: 'flex', overflow: 'visible' };
  function query() {
    const jobs = [];
    const q = {
      in() { return q; },
      selectAll(sel) { const j = { sel }; jobs.push(j); return { fields() { return q; }, boundingClientRect() { return q; } }; },
      exec(cb) { setTimeout(() => cb(jobs.map((j) => (RECTS[j.sel] || []).map((r) => Object.assign({}, r, style)))), 0); },
    };
    return q;
  }
  const pop = { data: { show: true, acts: [], title: '跳到哪一章？', kicker: '切换章节', look: 'paper' } };
  const page = { route: 'pages/play/index', data: { lookClass: 'paper', chapterPick: { show: true, acts: [{ text: '一' }, { text: '二' }, { text: '三' }] } },
    selectAllComponents(sel) { return sel === '#chpick' ? [pop] : []; } };
  const app = {};
  const saved = { wx: global.wx, getApp: global.getApp, getCurrentPages: global.getCurrentPages };
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, screenHeight: 812, statusBarHeight: 44, safeArea: { bottom: 778 } }),
    getMenuButtonBoundingClientRect: () => ({ left: 281, top: 48, width: 87, height: 32 }), createSelectorQuery: query };
  global.getApp = () => app;
  global.getCurrentPages = () => [page];
  const mp = { currentPage: async () => ({ path: 'pages/play/index' }), evaluate: async (fn, ...args) => fn(...args) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  const log = console.log;
  console.log = () => {};
  try {
    const guard = g.createGuard({}, dir, 'states');
    await guard.afterShot(mp, { name: 'yimao-chpick', state: 'chpick' });
    const out = guard.finish();
    const r4 = out.issues.find((x) => x.rule === 4);
    assert.ok(r4, JSON.stringify(out.issues.concat(out.coverage)).slice(0, 2000));
    assert.equal(r4.selector, '#chpick[acts]');
    assert.equal(r4.srcLen, 3);
    assert.equal(r4.propLen, 0);
    assert.equal(r4.state, 'yimao-chpick');
    const r1 = out.issues.find((x) => x.rule === 1);
    assert.ok(r1, 'row-mismatch');
    assert.equal(r1.dHeight, 4);
    assert.ok(!out.coverage.some((c) => c.error), JSON.stringify(out.coverage));
  } finally {
    console.log = log;
    Object.assign(global, saved);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
