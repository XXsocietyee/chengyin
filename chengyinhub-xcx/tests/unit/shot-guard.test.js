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

test('规则 5:全仓 0 条 —— 任何 Array 型属性经点路径绑定(且父对象有点路径 setData)都直接红,没有放行清单', () => {
  const f = g.staticArrayPropScan(XCX);
  assert.deepEqual(f.map((x) => x.file + ':' + x.line + ' ' + x.tag + '[' + x.prop + '] ' + x.expr), [],
    'declare these properties type: null and normalise array-like objects in an observer (utils/to-list.js; tests/unit/array-like-props-1210.test.js)');
  assert.equal(fs.existsSync(path.join(XCX, 'scripts/baselines/shot-guard-array-props.json')), false, '不再有已知清单');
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
  // lead 12-10:#308 修之前两颗按钮竖直错开 30px(竖直几乎不重叠),也必须算同一行
  const off = g.rowMismatches([R('.ac__ghost', 16, 700, 120, 44), R('.g-btn.ac__go', 148, 730, 211, 44)]);
  assert.equal(off.length, 1);
  assert.equal(off[0].dCentre, 30);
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
  const m = g.fileModel(XCX, path.join(XCX, 'pages/playkit/components/route-fly/index'));
  assert.ok(m.marks.some((k) => k.a === '.mk.mk--stop' && k.c === '.mk__c.m3pin'), JSON.stringify(m.marks));
});

/* ---------- 规则 3 ---------- */

test('规则 3:overflow:hidden 下 scrollWidth 超出宽度报裁切;可见溢出不报;量不到记 unmeasured', () => {
  const st = (o) => Object.assign({ opacity: '1', visibility: 'visible', display: 'block', overflow: 'hidden', 'text-overflow': 'ellipsis', 'white-space': 'nowrap' }, o);
  const c = g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 260, style: st() });
  assert.deepEqual(c, { scrollWidth: 260, clientWidth: 200, ellipsis: true, axis: 'x', method: 'scrollWidth' });
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 201, style: st() }), null);
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 20, scrollWidth: 260, style: st({ overflow: 'visible', 'overflow-x': 'visible', 'overflow-y': 'visible' }) }), null);
  assert.deepEqual(g.textClip({ left: 0, top: 0, width: 200, height: 20, style: st() }), { unmeasured: true });
  // automator 拿不到 scrollWidth 时按字形估:14px 的 20 个汉字 ≈ 280px > 200px
  const est = g.textClip({ left: 0, top: 0, width: 200, height: 20, text: '一二三四五六七八九十一二三四五六七八九十', style: st({ 'font-size': '14px' }) });
  assert.equal(est.method, 'estimate');
  assert.equal(est.estWidth, 280);
  assert.equal(g.textClip({ left: 0, top: 0, width: 200, height: 20, text: '一二三四五', style: st({ 'font-size': '14px' }) }), null);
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
    assert.ok(Array.isArray(j.issues) && Array.isArray(j.coverage) && Array.isArray(j.shots) && Array.isArray(j.blind));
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

/* ---------- 运行时采集:假 automator 端到端 ----------
 * DevTools 不在 CI 上。这里用一个按 automator 接口(page.$$ / data / scrollTop,element.size / offset / style / text / data / $$)
 * 做的假对象,加一个会执行 evaluate 函数的假逻辑层,保证采集路径能跑通、规则接得上、evaluate 只回字符串。 */

const WHOLE_DATA_READS = [];
function fakeEl(rect, extra) {
  const style = Object.assign({ display: 'flex', visibility: 'visible', opacity: '1', overflow: 'visible' }, (extra && extra.style) || {});
  return Object.assign({
    size: async () => ({ width: rect.width, height: rect.height }),
    offset: async () => ({ left: rect.left, top: rect.top }),
    style: async (k) => (k in style ? style[k] : ''),
    text: async () => (extra && extra.text) || '',
    $$: async (sel) => (((extra && extra.kids) || {})[sel] || []),
    $: async (sel) => ((((extra && extra.kids) || {})[sel]) || [])[0] || null,
    // 与 DevTools 一样只认按键读;不带键 = 整包克隆(真机上会被不可克隆的值炸掉),记下来让测试判红
    data: async (k) => { if (k === undefined) { WHOLE_DATA_READS.push(rect); throw new Error('whole data() read'); } const v = ((extra && extra.data) || {})[k]; return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); },
  }, extra && extra.api);
}

function fakeMp(page, sq) {
  const app = {};
  const env = {
    wx: { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, screenHeight: 812, statusBarHeight: 44, safeArea: { bottom: 778 } }),
      getMenuButtonBoundingClientRect: () => ({ left: 281, top: 48, width: 87, height: 32 }),
      createSelectorQuery: () => { const jobs = []; const q = { selectAll(sel) { jobs.push(sel); return { fields() { return q; }, boundingClientRect() { return q; } }; }, exec(cb) { setTimeout(() => cb(jobs.map((s) => (sq[s] || []).map((r) => Object.assign({ opacity: '1', visibility: 'visible', display: 'flex', overflow: 'visible' }, r)))), 0); } }; return q; } },
    getApp: () => app,
    getCurrentPages: () => [{ data: page.__data }],
  };
  return {
    currentPage: async () => page,
    evaluate: async (fn, ...args) => {
      const saved = { wx: global.wx, getApp: global.getApp, getCurrentPages: global.getCurrentPages };
      Object.assign(global, env);
      try { return JSON.parse(JSON.stringify(fn(...JSON.parse(JSON.stringify(args))))); } finally { Object.assign(global, saved); }   // 与 DevTools 一样:参数与返回值都过一次序列化
    },
  };
}

function quiet(fn) { const log = console.log; console.log = () => {}; return Promise.resolve().then(fn).finally(() => { console.log = log; }); }

test('afterShot(automator):#298 选章弹窗(页面 3 行、组件 acts 0、0 行)经 #chpick 的 $$ / data() 报出', async () => {
  const chapterPick = { show: true, acts: [{ text: '一' }, { text: '二' }, { text: '三' }] };
  const pop = fakeEl({ left: 20, top: 200, width: 335, height: 300 }, { data: { show: true, acts: [], title: '跳到哪一章？', kicker: '切换章节', look: 'paper' }, kids: { '.pp__go': [] } });
  const page = { path: 'pages/play/index', __data: { lookClass: 'paper', chapterPick },
    data: async () => { throw new Error('page.data() whole read'); }, scrollTop: async () => 0,
    $$: async (sel) => (sel === '#chpick' ? [pop] : sel === '.play' ? [fakeEl({ left: 0, top: 0, width: 375, height: 812 })] : []) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  try {
    const out = await quiet(async () => { const guard = g.createGuard({}, dir, 'states'); await guard.afterShot(fakeMp(page, {}), { name: 'yimao-chpick' }); return guard.finish(); });
    const r4 = out.issues.find((x) => x.rule === 4);
    assert.ok(r4, JSON.stringify(out.shots));
    assert.equal(r4.selector, '#chpick[acts]');
    assert.deepEqual([r4.srcLen, r4.propLen, r4.rows], [3, 0, 0]);
    assert.equal(out.shots[0].automator > 0 || out.shots[0].measured >= 0, true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('afterShot(automator):修好的选章弹窗(acts 3、渲染 3 行)不报', async () => {
  const chapterPick = { show: true, acts: [{ text: '一' }, { text: '二' }, { text: '三' }] };
  const row = () => fakeEl({ left: 40, top: 300, width: 295, height: 48 });
  const pop = fakeEl({ left: 20, top: 200, width: 335, height: 300 }, { data: { show: true, acts: chapterPick.acts, title: '跳到哪一章？' }, kids: { '.pp__go': [row(), row(), row()] } });
  const page = { path: 'pages/play/index', __data: { chapterPick }, data: async () => { throw new Error('page.data() whole read'); }, scrollTop: async () => 0,
    $$: async (sel) => (sel === '#chpick' ? [pop] : sel === '.play' ? [fakeEl({ left: 0, top: 0, width: 375, height: 812 })] : []) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  try {
    const out = await quiet(async () => { const guard = g.createGuard({}, dir, 'states'); await guard.afterShot(fakeMp(page, {}), { name: 'fixed' }); return guard.finish(); });
    assert.equal(out.issues.filter((x) => x.rule === 4).length, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* lead 12-10 在 b7492893 上实拍(docs/handoff/proto-parity-1208/shots/check/guard-proof/b7492893-accusation.png,390 宽 ×1.6):
 * 「再想想」与「指认 邮差老周」在同一个 .ac__bar 里,竖直错开约 24px。盒子按截图像素量出(逻辑 px)。 */
const PROOF_308 = { ghost: { left: 38.1, top: 661.9, width: 131.3, height: 50.6 }, go: { left: 178.8, top: 686.9, width: 172.5, height: 48.1 } };

test('规则 1:#308 实拍数值(b7492893 纸本指认,开局)—— 同一行两颗按钮竖直中线差 ~24px,必须报', () => {
  const out = g.rowMismatches([R('.ac__ghost', PROOF_308.ghost.left, PROOF_308.ghost.top, PROOF_308.ghost.width, PROOF_308.ghost.height),
    R('.g-btn.ac__go', PROOF_308.go.left, PROOF_308.go.top, PROOF_308.go.width, PROOF_308.go.height)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].a, '.ac__ghost');
  assert.equal(out[0].b, '.g-btn.ac__go');
  assert.ok(out[0].dCentre > 20 && out[0].dCentre < 28, 'dCentre ' + out[0].dCentre);
  assert.equal(out[0].dHeight, 2.5);
});

test('afterShot:#308 经 automator 一层层进组件 —— #playKit → $$(\'cy-playkit-accusation\')(分发器里没有 id / class)→ $$(.ac__ghost / .g-btn.ac__go),用实拍数值报出', async () => {
  const B = (r) => fakeEl(r);
  const acc = fakeEl({ left: 0, top: 0, width: 390, height: 844 }, { data: { show: true }, kids: { '.ac__ghost': [B(PROOF_308.ghost)], '.g-btn.ac__go': [B(PROOF_308.go)] } });
  const kit = fakeEl({ left: 0, top: 0, width: 390, height: 844 }, { data: { show: true }, kids: { 'pages\\/playkit\\/components\\/playkit-accusation\\/index': [acc] } });
  const page = { path: 'pages/play/index', __data: {}, data: async () => { throw new Error('page.data() whole read'); }, scrollTop: async () => 0,
    $$: async (sel) => (sel === '#playKit' ? [kit] : []) };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  try {
    const out = await quiet(async () => { const guard = g.createGuard({}, dir, 'games'); await guard.afterShot(fakeMp(page, {}), { name: 'games/paper-default-accusation-start' }); return guard.finish(); });
    const r1 = out.issues.find((x) => x.rule === 1);
    assert.ok(r1, JSON.stringify(out.shots).slice(0, 1500));
    assert.equal(r1.selector, '.ac__ghost | .g-btn.ac__go');
    assert.ok(r1.dCentre > 20);
    assert.equal(r1.file, 'pages/playkit/components/playkit-accusation/index');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

async function runUnreachable(show) {
  const m = g.pageModel('pages/play/index');
  const h = m.page.hosts.find((x) => x.tag === 'cy-playkit-journey-check' && !x.id && !x.cls.length && !x.clsDyn.length && x.anc && x.binds.show === '{{journeyCheck.show}}');
  assert.ok(h, '游玩页内嵌的 <cy-playkit-journey-check> 没有 id / class,有带类的祖先,开关是 journeyCheck.show');
  const ancEl = fakeEl({ left: 0, top: 300, width: 390, height: 400 }, { kids: {} });   // 祖先在屏上,里面按标签选不到
  const data = { journeyCheck: { show } };
  const page = { path: 'pages/play/index', __data: data, data: async () => { throw new Error('page.data() whole read'); }, scrollTop: async () => 0,
    $$: async (sel) => (sel === h.anc ? [ancEl] : sel === '.play' ? [fakeEl({ left: 0, top: 0, width: 390, height: 844 })] : sel === m.page.btns[0].s ? [fakeEl({ left: 20, top: 400, width: 120, height: 44 })] : []) };   // 量得到一颗页面按钮:不落到「一个盒子都没量到」
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  const lines = [];
  const log = console.log;
  console.log = (...x) => lines.push(x.join(' '));
  try {
    const guard = g.createGuard({}, dir, 'games');
    await guard.afterShot(fakeMp(page, {}), { name: 'inline-check' });
    return { h, out: guard.finish(), lines };
  } finally { console.log = log; fs.rmSync(dir, { recursive: true, force: true }); }
}

test('够不到屏上的组件 = GUARD FAIL:宿主没有 id / class、开关为真、祖先在屏上、按标签又选不到 → unreachedVisible 写清每一步试了什么', async () => {
  const { h, out, lines } = await runUnreachable(true);
  assert.equal(out.ok, false);
  const u = (out.blind[0].unreachedVisible || []).find((x) => x.host === 'cy-playkit-journey-check' && x.line === h.line);
  assert.ok(u, JSON.stringify(out.blind).slice(0, 1500));
  assert.deepEqual(u.tries.map((t) => t.sel), ['$$ pages\\/playkit\\/components\\/playkit-journey-check\\/index', '$$ ' + h.anc, '$$ pages\\/playkit\\/components\\/playkit-journey-check\\/index', '$ pages\\/playkit\\/components\\/playkit-journey-check\\/index']);
  assert.ok(lines.some((l) => /^GUARD FAIL: .*on-screen component not reachable/.test(l)), lines.join('\n'));
});

test('开关为假(没渲染)的宿主够不到只记 unreached,不判失败 —— 否则 .play 底下所有没打开的弹窗都会算进来', async () => {
  const { out } = await runUnreachable(false);
  assert.equal(out.ok, true, JSON.stringify(out.blind).slice(0, 800));
  // lead 12-11 提速:开关确定为假的宿主直接跳过(不进去、不记 unreached),一页几十个没打开的弹窗不再一个个去够
  assert.ok(!(out.shots[0].unreachedHosts['pages/playkit/components/playkit-journey-check/index'] >= 1));
});

test('规则 1:上下两行的按钮(排序 ▲▼,中线差 64、高 45、竖直不重叠)不算同一行', () => {
  const r = (left, top) => ({ sel: '.so__mv', left, top, width: 45, height: 45 });
  assert.deepEqual(g.rowMismatches([r(250, 368.1), r(301, 304.1)], 2), []);
  const a = { sel: '.ac__ghost', left: 38, top: 661.1, width: 130.8, height: 49 }; const b = { sel: '.g-btn.ac__go', left: 177.8, top: 685.1, width: 174.3, height: 49 };
  assert.equal(g.rowMismatches([a, b], 2).length, 1);
});

test('hostOpen:开关绑定为真 / 字面量 true / 简单 wx:if 为真才算开着;判不了的算不确定', () => {
  assert.equal(g.hostOpen({ binds: { show: '{{a.show}}' }, cond: '' }, { a: { show: true } }), true);
  assert.equal(g.hostOpen({ binds: { show: '{{a.show}}' }, cond: '' }, { a: { show: false } }), false);
  assert.equal(g.hostOpen({ binds: { show: '{{true}}' }, cond: '' }, {}), true);
  assert.equal(g.hostOpen({ binds: {}, cond: '{{x.on}}' }, { x: { on: 1 } }), true);
  // 本仓里真有的复合表达式:内嵌 cy-playkit 的 show、分发器里 cy-playkit-accusation 的 wx:elif
  assert.equal(g.hostOpen({ binds: { show: '{{!(playKit.show && !playKit.pop)}}' }, cond: '' }, { playKit: { show: false } }), true);
  assert.equal(g.hostOpen({ binds: { show: '{{show}}' }, cond: "{{kit.type === 'accusation'}}" }, { show: true, kit: { type: 'accusation' } }), true);
  assert.equal(g.hostOpen({ binds: { show: '{{show}}' }, cond: "{{kit.type === 'accusation'}}" }, { show: true, kit: { type: 'qa' } }), false);
  // 判不了的(数据里没有的标识符、函数 / wxs 调用)= 不确定,不判开
  assert.equal(g.hostOpen({ binds: { show: '{{helpHere.on(a)}}' }, cond: '' }, { helpHere: {} }), false);
  assert.equal(g.hostOpen({ binds: {}, cond: '{{missing.x}}' }, {}), false);
  assert.equal(g.evalExpr('{{constructor}}', {}), undefined);
});

test('不再有逻辑层 >>> SelectorQuery 兜底(lead 12-10:DevTools 里 20 批一批都不回)', () => {
  const src = fs.readFileSync(path.join(XCX, 'scripts/_shot_guard.js'), 'utf8');
  assert.doesNotMatch(src, /function selectorQueryInPage|GUARD_DEEP/);
  assert.equal(g.selectorQueryInPage, undefined);
});

test('一张图一个盒子都没量到 = GUARD FAIL(ok:false,blind 列出),不是 0 issues 通过', async () => {
  const page = { path: 'pages/play/index', __data: {}, data: async () => { throw new Error('page.data() whole read'); }, scrollTop: async () => 0, $$: async () => [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-guard-e2e-'));
  const lines = [];
  const log = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  try {
    const guard = g.createGuard({}, dir, 'states');
    await guard.afterShot(fakeMp(page, {}), { name: 'yimao-read' });
    const out = guard.finish();
    assert.equal(out.ok, false);
    assert.equal(out.blind[0].name, 'yimao-read');
    assert.ok(lines.some((l) => /^GUARD FAIL: 1 of 1 shots measured nothing/.test(l)), lines.join('\n'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'guard.json'), 'utf8')).ok, false);
  } finally { console.log = log; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('evaluate 只回 JSON 字符串:每个在小程序里跑的函数都返回 string;evalJSON 拒收非字符串', async () => {
  const mp = fakeMp({ __data: { lookClass: '' } }, {});
  for (const [fn, args] of [[g.chromeInPage, []], [g.takeQueryInPage, ['k']], [g.popsInPage, ['p', ['.play >>> .pp']]]]) {
    assert.equal(typeof (await mp.evaluate(fn, ...args)), 'string', fn.name);
  }
  await assert.rejects(g.evalJSON({ evaluate: async () => ({ obj: 1 }) }, () => 1), /must be a JSON string/);
  const src = fs.readFileSync(path.join(XCX, 'scripts/_shot_guard.js'), 'utf8');
  assert.equal((src.match(/\bmp\.evaluate\(/g) || []).length, 1, '只有 evalJSON 一处直接调 mp.evaluate');
});

test('harness:守卫失败时整轮抛错(退出码 1)', () => {
  const src = fs.readFileSync(path.join(XCX, 'scripts/_shot_states.js'), 'utf8');
  assert.match(src, /guardResult = GUARD\.finish\(\)/);
  assert.match(src, /if \(guardResult && !guardResult\.ok\) throw new Error\('GUARD FAIL/);
});

test('withTimeout:超时赢了以后,原调用晚到的 reject 不变成未处理的 rejection(lead 12-10 「An object could not be cloned」把整轮带崩)', async () => {
  const seen = [];
  const onUnhandled = (e) => seen.push(e);
  process.on('unhandledRejection', onUnhandled);
  try {
    const late = new Promise((_, rej) => setTimeout(() => rej(new Error('Uncaught Error: An object could not be cloned.')), 30));
    await assert.rejects(g.withTimeout(late, 5, 'el.data()'), /el\.data\(\): .*timed out/);
    await new Promise((r) => setTimeout(r, 60));
    assert.deepEqual(seen, []);
    await assert.rejects(g.withTimeout(Promise.reject(new Error('could not be cloned')), 1000, '#chpick.data()'), /#chpick\.data\(\): could not be cloned/);
  } finally { process.off('unhandledRejection', onUnhandled); }
});

test('规则 2:顶栏那一行按胶囊中线居中的 44px 返回钮点按区不算压状态栏(lead 12-10 .preview-back.cyb.cyb--at top 45 / 状态栏 47);真压进状态栏的照报', () => {
  const chrome = { width: 375, height: 812, statusBar: 47, capsule: { left: 281, top: 51, width: 87, height: 32 }, homeTop: 778 };
  assert.deepEqual(g.chromeHits(R('.preview-back.cyb.cyb--at', 13.6, 45, 44, 44), chrome), []);   // 中线 67 = 胶囊中线 67
  assert.deepEqual(g.chromeHits(R('.title', 60, 30, 200, 24), chrome).map((x) => x.area), ['status-bar']);
  assert.deepEqual(g.chromeHits(R('.big', 13.6, 37, 60, 60), chrome).map((x) => x.area), ['status-bar']);   // 太高,不是顶栏控件
});

test('不整包读 data:采集里每个组件 data 都按键读(lead 12-10:el.data() 整包克隆把整轮带崩),源码里也没有不带参数的 .data()', () => {
  assert.deepEqual(WHOLE_DATA_READS, [], '上面几条端到端里有整包 data() 读');
  const src = fs.readFileSync(path.join(XCX, 'scripts/_shot_guard.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
  assert.doesNotMatch(src, /\.data\(\s*\)/, '不许 .data() 不带键');
});

test('readKeys:element.data(key) 全局串行(同一元素、跨元素都不并发;lead 12-10 并发读把 DevTools 带崩),单键失败照样往下读', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  const mk = (data, bad) => ({ data: (k) => { inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    return new Promise((res, rej) => setTimeout(() => { inFlight--; if (k === bad) rej(new Error('could not be cloned')); else res(data[k]); }, 5)); } });
  const a = mk({ show: true, acts: [1, 2, 3], title: 't' }, 'title');
  const b = mk({ show: false, items: ['x'] });
  const [ra, rb] = await Promise.all([g.readKeys(a, ['show', 'acts', 'title', 'acts'], 0), g.readKeys(b, ['show', 'items'], 0)]);
  assert.equal(maxInFlight, 1, '有并发的 data() 调用');
  assert.deepEqual(ra, { show: true, acts: [1, 2, 3] });
  assert.deepEqual(rb, { show: false, items: ['x'] });
});

test('规则 5(sweep-1211):pages/playkit 里 Array 型属性按 {{kit.x}} 传入,本文件没有点路径 setData 也报(游玩页在别的文件里改 playKit.kit.*)', () => {
  const dir = fixture({
    'app.json': JSON.stringify({ pages: ['pages/playkit/components/playkit/index'] }),
    'pages/playkit/components/playkit-barter/index.js': "Component({ properties: { goals: { type: Array, value: [] }, title: String } });",
    'pages/playkit/components/playkit-barter/index.json': '{"component":true}',
    'pages/playkit/components/playkit-barter/index.wxml': '<view wx:for="{{goals}}">{{item}}</view>',
    'pages/playkit/components/playkit/index.json': JSON.stringify({ component: true, usingComponents: { 'cy-playkit-barter': '../playkit-barter/index' } }),
    'pages/playkit/components/playkit/index.wxml': '<cy-playkit-barter goals="{{kit.goals}}" title="{{kit.title}}" />',
    'pages/playkit/components/playkit/index.js': "Component({ properties: { kit: { type: Object, value: null } } });",
  });
  try {
    const f = g.staticArrayPropScan(dir);
    assert.equal(f.length, 1);
    assert.equal(f[0].kind, 'array-prop-kit-path');
    assert.equal(f[0].prop, 'goals');
    assert.equal(f[0].expr, '{{kit.goals}}');
    fs.writeFileSync(path.join(dir, 'pages/playkit/components/playkit-barter/index.js'), "Component({ properties: { goals: { type: null, value: [] }, title: String } });");
    assert.deepEqual(g.staticArrayPropScan(dir), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
