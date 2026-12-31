'use strict';
// Skyline 迁移 WP-A(2026-12-20 业主批准「按官方文档改或换组件」):pages/play 正文滚动与页面壳。
// 文档:scroll-view  https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(Skyline 需显式 type;list 按直接子节点按需渲染)
//       最佳实践    https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/migration/best-practice.html(直接子节点只有一个时按需渲染不起作用;列表项 list-item)
//       WXSS        https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs\b[^>]*\/>|<wxs\b[\s\S]*?<\/wxs>/g, '');

const WP_A_WXML = ['pages/play/index.wxml', 'pages/playkit/components/story-sheet/index.wxml', 'pages/play/theme-backpack.wxml', 'pages/play/play-overlays.wxml', 'pages/play/play-help.wxml'];

test('WP-A 的每个 scroll-view 都显式写了 type(Skyline 不写 type 不按列表渲染;WebView 忽略该属性)', () => {
  const missing = [];
  for (const f of WP_A_WXML) {
    const src = strip(read(f)); const re = /<scroll-view\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g; let m;
    while ((m = re.exec(src))) if (!/\btype="(list|custom|nested)"/.test(m[1])) missing.push(f + ':' + src.slice(0, m.index).split('\n').length);
  }
  assert.deepEqual(missing, []);
});

/** 极简 WXML 树:只认标签配对,足够看 scroll-view 的直接子节点 */
function tree(src) {
  const root = { tag: '#root', attrs: '', children: [], parent: null }; let cur = root;
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g; let m;
  const VOID = /^(image|input|import|include|wxs|cy-icon)$/;
  while ((m = re.exec(strip(src)))) {
    if (m[1] && VOID.test(m[2])) continue;
    if (m[1]) { if (cur.tag !== m[2]) throw new Error('关的是 ' + m[2] + ' 开的是 ' + cur.tag); cur = cur.parent; continue; }
    const node = { tag: m[2], attrs: m[3], children: [], parent: cur }; cur.children.push(node);
    if (!m[4] && !VOID.test(m[2])) cur = node;
  }
  return root;
}
function find(n, pred) { if (pred(n)) return n; for (const c of n.children) { const r = find(c, pred); if (r) return r; } return null; }
/** 展开 <block>:scroll-view 渲染出来的直接子节点 */
function rendered(n) { return n.children.flatMap((c) => (c.tag === 'block' ? rendered(c) : [c])); }

test('正文 scroll-view 是 type="list",每段 / 每张卡 / 章名 / 前几章每项都是它的直接子节点并带 list-item(不再包一层 .ch-cin__in)', () => {
  const wxml = read('pages/play/index.wxml');
  const sv = find(tree(wxml), (n) => n.tag === 'scroll-view' && /class="chfull__scroll /.test(n.attrs));
  assert.ok(sv, '正文 scroll-view 还在');
  assert.match(sv.attrs, /\btype="list"/);
  const kids = rendered(sv);
  assert.ok(kids.length >= 8, '直接子节点不止一个:' + kids.length);
  assert.match(kids[0].attrs, /^\s*class="chfull__pad"/, '顶部留白仍是第一个子节点(.chfull__pad:first-child)');
  assert.match(kids[kids.length - 1].attrs, /^\s*class="chfull__pad"/, '尾垫仍在滚动容器里、最后一个');
  // 1224:开了掷骰的,尾垫后面多一截平时高 0 的 #storyTail(story-tail.js:停在底下时正文变矮会卡死,先垫高再撤)
  const tail = kids[kids.length - 1], pad = kids[kids.length - 2];
  assert.match(tail.attrs, /wx:if="\{\{dice\.on \|\| tail\}\}" id="storyTail" style="height:\{\{tail\}\}px"/);
  assert.match(pad.attrs, /^\s*class="chfull__pad"/, '没开掷骰时尾垫还是最后一个');
  for (const k of kids.slice(1, -2)) assert.match(k.attrs, /\blist-item\b/, '直接子节点带 list-item:' + k.attrs.slice(0, 80));
  assert.doesNotMatch(wxml, /ch-cin__in/);
  // 当前章:每项一行,行里仍是唯一不带条件的 .chfull__para(measureChapter / 显形按段对齐)
  const loop = find(sv, (n) => n.tag === 'block' && /plim\.head\(chapterParas, paraLimit\)/.test(n.attrs));
  assert.equal(loop.children.length, 1);
  const row = loop.children[0];
  // 1221 真机 z33:内嵌玩法行不开 list-item 样式共享(块开后长高、Skyline 按共享样式不重排,要等别的层盖上来才重画)
  // 官方:后续版本会按 wx:for 自动启用样式共享 → 玩法行再换一个类,结构上也不算「相似节点」(sky-a 复核)
  assert.match(row.attrs, /^\s*class="ch-li \{\{item\.kind === 'kit' \|\| item\.kind === 'journeyCheck' \? 'ch-li--kit' : ''\}\}" list-item="\{\{item\.kind !== 'kit' && item\.kind !== 'journeyCheck'\}\}"\s*$/);
  assert.match(sv.attrs, /style="--ch-shift:\{\{chShift\}\}px["{]/, '章首入场的整块位移:滚动框给变量,每行 .ch-li 自己带');
  const para = row.children.filter((c) => /class="chfull__para /.test(c.attrs));
  assert.equal(para.length, 1);
  assert.doesNotMatch(para[0].attrs, /wx:(if|elif|else)\b/);
  // 前几章:章名行(带 chapter-prior-<id> 落点)/ 每项一行 / 章尾空档
  const prior = find(sv, (n) => n.tag === 'block' && /wx:for="\{\{chapterPrior\}\}"/.test(n.attrs));
  assert.match(prior.children[0].attrs, /class="chprior ch-li" list-item id="\{\{'chapter-prior-' \+ c\.id\}\}"/);
  assert.match(prior.children[1].attrs, /class="chprior ch-li kit-tapsurface" list-item wx:if="\{\{modern && dice\.leads\[c\.id\] && !c\.fold\}\}"/);   // 掷骰 · 章首那张去哪的卡
  assert.match(prior.children[2].attrs, /wx:for="\{\{c\.items\}\}"/);
  assert.match(prior.children[2].children[0].attrs, /class="chprior ch-li" list-item/);
  assert.match(prior.children[3].attrs, /class="chprior__end" list-item/);
});

test('WXSS:入场位移的过渡挂在 .ch-li;前几章的章间空档由 .chprior__end 撑(原 .chprior 的 padding-bottom,同一个 token)', () => {
  const css = read('pages/play/index.wxss'); const flow = read('pages/play/flow.wxss');
  assert.match(css, /\.chfull\.ch-cin--go \.ch-li \{ transition: transform 1\.25s cubic-bezier\(0\.65, 0, 0\.2, 1\); \}/);
  assert.match(css, /\.play--reduced-motion \.chfull\.ch-cin \.ch-li,/);
  assert.match(css, /\.chfull\.ch-cin \.ch-li \{ transform: translateY\(var\(--ch-shift\)\); \}/);
  assert.doesNotMatch(css + flow, /ch-cin__in/);
  assert.match(flow, /\.chprior__end\{ height:var\(--cy-space-8\); \}/);
  assert.doesNotMatch(flow, /\.chprior\{ padding-bottom/);
  assert.match(flow, /\.chfull\.ch-cin \.chprior\{ opacity:0; \}/, '入场时前几章每一行都不露');
});

test('alignRows:几何按 id 对回下标 —— 全量结果与按顺序一致;Skyline 回收掉的行留空,不再整体错位', () => {
  const { alignRows } = require('../../pages/play/utils/story-rows.js');
  const lines = [{ i: 0 }, { i: 1, nodeId: 7 }, { i: 2 }, { i: 3, nodeId: 7 }, { i: 4 }];
  const ids = ['chapter-block-0', 'chapter-game-7', 'chapter-block-2', 'chapter-game-7', 'chapter-block-4'];
  const all = ids.map((id, k) => ({ id, top: k * 100 }));
  assert.deepEqual(alignRows(lines, all, true), all, 'WebView 全量渲染:结果不变');
  const tail = all.slice(2);   // 前两行离屏被回收
  const got = alignRows(lines, tail, true);
  assert.equal(got[0], undefined); assert.equal(got[1], undefined);
  assert.equal(got[2].top, 200); assert.equal(got[3].top, 300); assert.equal(got[4].top, 400);
  assert.equal(alignRows(lines, [all[3]], true)[1].top, 300, '同一站两段同 id:按出现顺序依次放(只回来一个时落在第一个)');
  const noId = [{ top: 1 }, { top: 2 }];
  assert.equal(alignRows(lines, noId, true), noId, '认不出 id(老模板)照旧按顺序');
  const story = [{}, {}, {}];
  assert.equal(alignRows(story, [{ id: 'st-line-2', top: 9 }], false)[2].top, 9, '短故事层按 st-line-<下标>');
  assert.match(read('pages/play/index.js'), /list = alignRows\(lines, skyIds \? \(r \|\| \[\]\)\.slice\(1\)\.filter\(Boolean\) : \(r && r\[1\]\) \|\| \[\], chapterFull\)/);
  const wxml = read('pages/play/index.wxml');
  assert.equal((wxml.match(/id="st-line-\{\{index\}\}"/g) || []).length, 3, '短故事层三种行都带 id');
});

test('完成卡照片行:横向 scroll-view 按文档 enable-flex + row,邮票是 flex 项(Skyline 无 inline-block)', () => {
  const wxml = read('pages/play/index.wxml'); const css = read('pages/play/index.wxss');
  assert.match(wxml, /class="finish-stamps"[^>]*scroll-x enable-flex[^>]*type="list"/);
  assert.match(css, /\.finish-stamps\{[^}]*display:flex; flex-direction:row;/);
  assert.match(css, /\.finish-stamp\{ position:relative; display:block; flex-shrink:0;/);
});

test('WP-A 样式不用 inset 简写(Skyline 属性表没有 inset:position:fixed 的 .chfull / 弹层幕布会量成 0×0),展开成四边', () => {
  const files = ['pages/play/index.wxss', 'pages/play/cast-play.wxss', 'pages/playkit/components/story-sheet/index.wxss', 'pages/play/flow.wxss', 'pages/play/look-tokens.wxss', 'pages/play/play-overlays.wxss', 'pages/play/theme-backpack.wxss', 'pages/play/play-help.wxss', 'pages/play/play-topbar.wxss', 'pages/play/proto-rows.wxss', 'pages/play/cy-back.wxss'];
  const hits = files.filter((f) => /(^|[{;\s])inset\s*:/.test(read(f).replace(/\/\*[\s\S]*?\*\//g, '')));
  assert.deepEqual(hits, []);
  assert.match(read('pages/play/index.wxss'), /\.chfull\{position:fixed;top:0; right:0; bottom:0; left:0;z-index:106;/);
});

/* ---------- 阅读面效果的 Skyline 路径(story-lines.wxs 留给 WebView;Skyline 走 worklet / CSS 关键帧) ---------- */
function loadLines() {
  const module = { exports: {} };
  new Function('module', 'getDate', read('pages/play/utils/wxs/story-lines.wxs'))(module, () => new Date());
  return module.exports;
}

test('story-lines.wxs:data-sky=1 时 scroll 只转发 onChapterScroll,不读布局;drift / tilt 不起逐帧循环', () => {
  const w = loadLines();
  const calls = []; let layoutReads = 0, rafs = 0;
  const host = { getDataset: () => ({ sky: 1, rm: 0, star: 1, pf: '' }), getBoundingClientRect() { layoutReads++; return undefined; } };
  const ins = { selectAllComponents() { layoutReads++; return []; }, callMethod: (n, a) => calls.push([n, a]), requestAnimationFrame: () => { rafs++; } };
  w.scroll({ instance: host, detail: { scrollTop: 120, scrollHeight: 900 } }, ins);
  assert.deepEqual(calls, [['onChapterScroll', { detail: { scrollTop: 120, scrollHeight: 900 } }]]);
  assert.equal(layoutReads, 0, 'Skyline 上 WXS 询问页面信息是异步的:一个都不读');
  const owner = { requestAnimationFrame: () => { rafs++; }, selectAllComponents: () => [] };
  w.drift('star', '', owner, { getDataset: () => ({ sky: 1 }) });
  w.tilt('0.5,0.2', '', owner, { getDataset: () => ({ sky: 1 }), getBoundingClientRect() { layoutReads++; } });
  assert.equal(rafs, 0); assert.equal(layoutReads, 0);
  // WebView(data-sky=0)照旧走原路径(负控:同一事件会读布局)
  const wv = { getDataset: () => ({ sky: 0, rm: 0, star: 1, pf: '' }), getBoundingClientRect() { layoutReads++; return { top: 0, height: 800 }; } };
  w.scroll({ instance: wv, detail: { scrollTop: 10, scrollHeight: 900 } }, ins);
  assert.ok(layoutReads > 0);
});

test('story-sky 漂浮物:一个共享时钟 + 每颗 applyAnimatedStyle,终速 / 斜率与 WXS stepDots 一致;不新增关键帧,WebView 不挂', () => {
  const sky = require('../../pages/play/utils/story-sky.js');
  assert.deepEqual(sky.dotSpec('star', 1), { v: 36, sx: 0, rot: '' });
  assert.equal(sky.dotSpec('xmas', 0).v, 6); assert.equal(sky.dotSpec('snow', 0.5).v, 48);
  assert.deepEqual(sky.dotSpec('rain', 1), { v: 900, sx: -0.16, rot: ' rotate(9deg)' });
  assert.equal(sky.dotSpec('pour', 0).sx, -0.5); assert.equal(sky.dotSpec('', 1), null);
  const clock = { value: 0 };
  const up = sky.dotUpdater(clock, 800, 400, 100, -0.5, ' rotate(27deg)');
  assert.equal(up().transform, 'translate3d(-208.0px,400.0px,0) translate(-50%,-50%) rotate(27deg)');
  clock.value = 5; assert.equal(up().transform.split(' translate(')[0], 'translate3d(-42.0px,68.0px,0)', '落出下沿从上沿 -16 回来:(400+16+500) % (800+32) - 16 = 68;横移 -0.5·(68+16)');
});
test('story-sky:只在 this.renderer === skyline 时开;按量到的高度给每层挂一次 applyAnimatedStyle,updater 与 WXS surfaces / place 同式', () => {
  const sky = require('../../pages/play/utils/story-sky.js');
  const shared = (v) => ({ value: v });
  const applied = [];
  global.wx = { worklet: { shared, timing: (to) => to, Easing: { out: (f) => f, quad: 1 } } };
  try {
    const page = Object.assign({ renderer: 'webview', data: { chapterFull: true, reducedMotion: false }, setData(d) { Object.assign(this.data, d); } }, sky.methods);
    page._skyBoot(); assert.equal(page._sky, false); assert.equal(page.data.sky, undefined, 'WebView 不写 sky');
    page.renderer = 'skyline'; page.applyAnimatedStyle = (sel, fn) => applied.push([sel, fn]);
    const rects = { '.chfull__scroll': { height: 800 }, '#pw-sheet': { id: 'pw-sheet', height: 2400, dataset: { loop: '1', tx: '-4', ty: '-4' } }, '#pw-city': { id: 'pw-city', height: 1000, dataset: { k: '0.08', tx: '-22', ty: '-18' } }, '#pw-bg': { id: 'pw-bg', height: 900, dataset: { tx: '-7.5', ty: '-5' } } };
    page.createSelectorQuery = () => { const sels = []; const q = { select: (s) => { sels.push(s); return { boundingClientRect: () => q, fields: () => q }; }, exec: (cb) => cb(sels.map((s) => rects[s] || null)) }; return q; };
    page._skyBoot(); assert.equal(page._sky, true); assert.equal(page.data.sky, true);
    page._skyBind();
    assert.deepEqual(applied.map((a) => a[0]).sort(), ['#pw-bg', '#pw-city', '#pw-sheet']);
    page._skyBind(); assert.equal(applied.length, 3, '高度没变不重挂');
    const fn = (sel) => applied.find((a) => a[0] === sel)[1];
    page._skyTop.value = 2000; page._skyGx.value = 0.5; page._skyGy.value = -1;
    assert.equal(fn('#pw-sheet')().transform, 'translate3d(-2.0px,-396.0px,0)', '纸:首尾相接,2000 % 1600 = 400;倾斜 gx·-4 / gy·-4');
    assert.equal(fn('#pw-city')().transform, 'translate3d(-11.0px,-142.0px,0)', '街景:2000·0.08 = 160(span 200 以内不封顶);gy·-18 = 18 → 18 - 160');
    assert.equal(fn('#pw-bg')().transform, 'translate3d(-3.8px,5.0px,0)', '星云层只吃倾斜');
    page._skyTilt('0.3,-0.2'); assert.equal(page._skyGx.value, 0.3); assert.equal(page._skyGy.value, -0.2);
    page._skyTilt(''); assert.equal(page._skyGx.value, 0);
    page._skyReset(); page._skyBind(); assert.equal(applied.length, 6, '外观换了重挂');
    page.data.reducedMotion = true; page._skyReset(); page._skyBind(); assert.equal(applied.length, 6, '减弱动态不做');
  } finally { delete global.wx; }
  assert.match(read('pages/play/utils/tilt.js'), /if \(this\._skyTilt\) this\._skyTilt\(s\)/);
  assert.match(read('pages/play/index.js'), /playBoot\.boot\(this\); this\._skyBoot\(\);/);
  assert.match(read('pages/play/utils/story-sky.js'), /skyScroll\(e\) \{\n    'worklet';/);
  assert.match(read('pages/play/index.wxml'), /data-sky="\{\{sky \? 1 : 0\}\}" worklet:onscrollupdate="skyScroll"/);
  assert.doesNotMatch(read('pages/play/index.wxss'), /wfx-sky|wfx--sky/, '不新增关键帧(motion-property-ratchet)');
});

// ---- 2026-12-20 真机 Skyline 走查(Redmi,z23):章节门死路 / 出发前返回钮与标题缺失 / HUD 压门 / 背包方块 ----
// 文档:关键帧动画 this.animate「仅 WebView 渲染引擎支持」https://developers.weixin.qq.com/miniprogram/dev/framework/view/animation.html
//       z-index「只对兄弟节点生效」、mask-image「不支持多张图片」https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html
//       this.renderer 判断实际渲染后端 https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/migration/
const CF = 'pages/playkit/components/chapter-flip/';

test('pages/play 可达的 WXSS 里没有 inset 简写(Skyline 属性表没有;.cf 实测 0×0,章首与「开始阅读」被推出屏外)', () => {
  const files = ['pages/playkit/components/chapter-flip/index.wxss', 'components/cy/sheet/index.wxss', 'components/cy/modal/index.wxss', 'components/proto-pop/index.wxss', 'pages/playkit/components/carol-film/index.wxss', 'pages/playkit/components/walk-player/index.wxss'];
  for (const f of files) assert.equal(/(^|[{;\s])inset\s*:/.test(read(f).replace(/\/\*[\s\S]*?\*\//g, '')), false, f);
});

test('章节门:Skyline 下不调 this.animate,走原有的无动画分支(印章 / 出发 / 氛围层直接落定)', () => {
  const js = read(CF + 'index.js'), amb = read(CF + 'ambient.js');
  // z24 合并后共用 motion-scale.js 的 noAnim(= 没有 animate 或 renderer === 'skyline'),行为与原 canAnimate 取反相同
  assert.match(read('pages/playkit/utils/motion-scale.js'), /const noAnim = \(c\) => typeof c\.animate !== 'function' \|\| c\.renderer === 'skyline';/);
  assert.equal(/typeof this\.animate !== 'function'/.test(js), false, '三处 animate 都改走 noAnim');
  assert.match(js, /if \(noAnim\(this\)\) \{ this\.setData\(\{ 'gp\.press': true \}\); return; \}/);
  assert.match(amb, /noAnim\(comp\)\) return;/);
  assert.match(read('pages/play/utils/menu-open.js'), /ctx\.renderer === 'skyline'\) return false;/);
  // r17-L20(c4 P1-3):故事流淡入在 Skyline 上不再硬切,改走 worklet(story-sky.js skyFade),仍不调 this.animate
  assert.match(read('pages/play/utils/game-shell.js'), /if \(this\.renderer === 'skyline'\) \{ skyFade\(this, '\.chfull', FADE_MS\); return; \}/);
});

test('章节门:拿不到画布(或 1.5s 不回)也照样淡入、出章首与「开始阅读」,只起一次', () => {
  // 行为:画布查询回 [null] → 走 _noCanvas,只起一次,门照常 _gate,is-pre 撤掉
  let def = null; const prevC = global.Component, prevWx = global.wx;
  global.Component = (d) => { def = d; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), getSystemInfoSync: () => ({}) };
  try {
    delete require.cache[require.resolve('../../' + CF + 'index.js')];
    require('../../' + CF + 'index.js');
    const timers = [];
    const self = Object.assign({}, def.methods, {
      data: Object.assign({}, def.data, { mode: 'gate', pre: true, look: null }),
      setData(p) { Object.assign(this.data, p); },
      createSelectorQuery() { const q = { select: () => q, fields: () => q, exec: (cb) => cb([null]) }; return q; },
    });
    let gates = 0; self._gate = () => { gates++; };
    const realST = global.setTimeout; global.setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; };
    try { def.lifetimes.ready.call(self); self._noCanvas(); } finally { global.setTimeout = realST; }
    assert.equal(self._booted, true);
    assert.equal(gates, 1, '只起一次');
    timers.filter(([, ms]) => ms === 30).forEach(([fn]) => fn());
    assert.equal(self.data.pre, false, '门淡入(撤掉 is-pre 的 opacity:0)');
  } finally { global.Component = prevC; global.wx = prevWx; }
  const js = read(CF + 'index.js');
  assert.match(js, /if \(!item \|\| !item\.node\) \{ this\._noCanvas\(\); return; \}/);
  assert.match(js, /setTimeout\(\(\) => \{ if \(!this\._gone && !this\._booted\) this\._noCanvas\(\); \}, NO_CANVAS_MS\)/);
  const body = js.slice(js.indexOf('    _noCanvas() {'), js.indexOf('    _clear() {'));
  assert.match(body, /if \(this\._booted\) return;\s*this\._booted = true;/);
  assert.match(body, /setData\(\{ pre: false \}\)/);
  assert.match(body, /this\._gate\(\)/);
  assert.match(js, /if \(!this\.data\.endCard\.xm && this\._ctx\) \{ this\._spawnFineDust\(\); this\._scatter\(\); \}/);
});

test('章节门 / 通关卡:Skyline 下宿主 fixed 铺满给层级、组件根改 absolute;WebView 不挂这两个类', () => {
  const wxml = read('pages/play/index.wxml'), wxss = read('pages/play/index.wxss');
  assert.match(wxml, /look="\{\{chapterGate\.look\}\}" class="\{\{sky \? 'cf-host' : ''\}\}"/);
  assert.doesNotMatch(wxml, /cf-host--fin/, 'z54 Q111c:游玩页不再叠纪念卡');
  assert.match(wxss, /\.cf-host\{ position:fixed; top:0; right:0; bottom:0; left:0; z-index:130; display:block; \}/);
  assert.match(read(CF + 'index.wxml'), /\{\{sky \? 'cf--sky' : ''\}\}"/);
  assert.match(read(CF + 'index.wxss'), /\.cf\.cf--sky \{ position: absolute; \}/);
  assert.match(read(CF + 'index.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ sky: true \}\);/);
});

test('出发前:返回钮与标题相对铺满视口的 .st-intro 绝对定位(fixed 套 fixed 在 Skyline 不上屏)', () => {
  assert.match(read('pages/play/index.wxss'), /\.st-intro \.play-back, \.st-intro \.st-intro__top\{ position:absolute; \}/);
});

test('图标:mask 简写拆成展开属性(三份 cy-back 逐字相同);Skyline 下改预上色 SVG 背景图,颜色随外观', () => {
  const a = read('pages/play/cy-back.wxss');
  assert.equal(a, read('pages/playkit/style/cy-back.wxss'));
  assert.equal(a, read('subpackageJourney/pages/xmas/cy-back.wxss'));
  assert.equal(/(^|[\s;{])(-webkit-)?mask:/.test(a), false);
  assert.equal(/\.ptb-bag\{[^}]*-webkit-mask:/.test(read('pages/play/play-topbar.wxss')), false);
  const wxss = read('pages/play/index.wxss');
  assert.match(wxss, /\.play--sky \.ptb-bag\{ background-image:var\(--sky-bag\); \}/);
  assert.match(wxss, /\.play--sky \.cyb::after\{ background-image:var\(--sky-back\); \}/);
  assert.match(read('pages/play/index.wxml'), /\{\{sky \? 'play--sky' : ''\}\}" style="[^"]*px\);\{\{skyIco\}\}--mk:\{\{mk \|\| 1\}\}"/);
  const sky = require('../../pages/play/utils/story-sky.js');
  assert.equal(sky.inkOf('look--paper story-font--kai look-palette--default'), 'EEE6D2');
  assert.equal(sky.inkOf('look--survival look-palette--white'), '14202B');
  assert.equal(sky.inkOf(''), 'F2F2F0');
  const v = sky.icoVars('look--cyber look-palette--yellow');
  assert.match(v, /^--sky-bag:url\("data:image\/svg\+xml,[^"]+"\);--sky-back:url\("data:image\/svg\+xml,[^"]+"\);$/);
  assert.ok(decodeURIComponent(v).includes("stroke='#FFEBDD'"));
  // 颜色表与 look-tokens.wxss 同值
  const tok = read('pages/play/look-tokens.wxss');
  for (const [look, pal, hex] of [['paper', 'blue', '2A1E12'], ['stardust', 'xmas', 'F4F6FC'], ['cyber', 'white', 'FFFFFF']]) {
    assert.match(tok, new RegExp('\\.look--' + look + '\\.look-palette--' + pal + '[^{]*\\{[^}]*--lk-ink:#' + hex + ';'));
    assert.equal(sky.inkOf('look--' + look + ' look-palette--' + pal), hex);
  }
});

// Skyline 第二轮(真机 Q42 / runner Q19):scroll-view type="list"「只会渲染在屏节点」,给未渲染列表项量 boundingClientRect 不回调
// (开发者工具 Skyline 实测 selectAll('.st-line') 永不返回 → 一行都不显形);WXS bindscroll 不进 onChapterScroll(实测 0 次)。
test('Skyline 正文显形:IntersectionObserver 记在屏行,只按 id 量;滚动经 worklet runOnJS 回逻辑层;WebView 照旧 selectAll', () => {
  const sky = require('../../pages/play/utils/story-sky.js');
  assert.equal(sky.LINE_SEL, '.st-line');
  const settled = [], ios = [];
  const mkIO = () => { const io = { cb: null, sel: '', relativeToViewport() { return io; }, observe(sel, cb) { io.sel = sel; io.cb = cb; }, disconnect() { io.off = true; } }; ios.push(io); return io; };
  const page = Object.assign({ data: { chapterFull: true }, _settleStory() { settled.push(1); }, createIntersectionObserver: (o) => { assert.equal(o.observeAll, true); return mkIO(); } }, sky.methods);
  assert.equal(page._skyLineIds([], true), null, 'WebView(_sky 假)返回 null = 照旧 selectAll');
  page._sky = true;
  assert.deepEqual(page._skyLineIds([], true), [], '还没登记:先挂观察器,这一次不量');
  assert.equal(ios.length, 1); assert.equal(ios[0].sel, '.st-line');
  ios[0].cb({ id: 'chapter-block-2', intersectionRatio: 1 }); ios[0].cb({ id: 'chapter-game-9', intersectionRatio: 0.3 }); ios[0].cb({ id: 'chapter-block-0', intersectionRatio: 1 });
  ios[0].cb({ id: 'chapter-block-0', intersectionRatio: 0 });
  const lines = [{ i: 0 }, { i: 1, nodeId: 9 }, { i: 2 }];
  assert.deepEqual(page._skyLineIds(lines, true), ['chapter-game-9', 'chapter-block-2'], '按文档顺序;出了视口的去掉');
  page._skyWatch(); assert.equal(ios[0].off, true, '重新登记先断开旧的'); assert.deepEqual(page._skyLineIds(lines, true), []);
  page._skyUnwatch(); assert.equal(page._skyIO, null);
  const calls = []; page.onChapterScroll = (e) => calls.push(e.detail.scrollTop);
  page._skyScrollJS(320, 4000); assert.deepEqual(calls, [320]);
  page.data.chapterFull = false; page._skyScrollJS(10); assert.deepEqual(calls, [320], '故事流不在不转');
  const src = read('pages/play/utils/story-sky.js');
  assert.match(src, /skyScroll\(e\) \{\n    'worklet';[\s\S]*?if \(runOnJS\) runOnJS\(this\._skyScrollJS\.bind\(this\)\)\(e\.detail\.scrollTop, e\.detail\.scrollHeight\);/);
  const idx = read('pages/play/index.js');
  assert.match(idx, /const skyIds = this\._skyLineIds\(lines, chapterFull\);/);
  assert.match(idx, /if \(skyIds\) skyIds\.forEach\(\(id\) => \{ sq = sq\.select\('#' \+ id\)\.boundingClientRect\(\); \}\); else sq = sq\.selectAll\('\.st-line'\)\.boundingClientRect\(\);/);
  assert.match(idx, /this\._skyWatch\(\);   \/\/ Skyline:在屏行重新登记/);
  assert.match(idx, /if \(typeof this\._skyUnwatch === 'function'\) this\._skyUnwatch\(\);   \/\/ Skyline 在屏行观察器/);
  assert.match(read('pages/play/utils/chapter-dissolve.js'), /if \(page\._sky && page\._skySeen\) \{ cb\(Math\.min\(LINE_CAP, Object\.keys\(page\._skySeen\)\.length\)\); return; \}/);
  assert.match(read('pages/play/utils/play-look.js'), /if \(seen\) seen\.forEach\(\(id\) => \{ hq = hq\.select\('#' \+ id \+ ' \.hero'\)\.boundingClientRect\(\); \}\); else hq = hq\.selectAll\('\.hero'\)\.boundingClientRect\(\);/);
});

test('Skyline 漂浮物:.wfx 不在(故事流没开 / wfxOff)就不挂 applyAnimatedStyle(真机「can not find corresponding nodes」)', () => {
  const sky = require('../../pages/play/utils/story-sky.js');
  const applied = [];
  global.wx = { worklet: { shared: (v) => ({ value: v }), timing: (to) => to, Easing: { linear: 1 } }, getWindowInfo: () => ({ windowHeight: 800 }) };
  try {
    const page = Object.assign({ _sky: true, applyAnimatedStyle: (s) => applied.push(s), data: { chapterFull: false, wfxKind: 'snow', wfxDots: [{ y: 10, z: 0 }] } }, sky.methods);
    page._skyDots(); assert.equal(applied.length, 0);
    page.data.chapterFull = true; page.data.wfxOff = true; page._skyDots(); assert.equal(applied.length, 0);
    page.data.wfxOff = false; page._skyDots(); assert.deepEqual(applied, ['#wfx-0']);
  } finally { delete global.wx; }
});

test('Skyline 页面级浮层:z-index 在 .play--sky 下写 token 同值字面量(var() 不生效,岔路弹窗被 .chfull 盖住);WebView 仍读 token', () => {
  const wxss = read('pages/play/index.wxss'), tok = read('style/tokens.wxss');
  const z = (n) => Number(new RegExp('--cy-z-' + n + ':\\s*(\\d+)').exec(tok)[1]);
  assert.match(wxss, new RegExp('\\.play--sky \\.lk-popwrap, \\.play--sky \\.phl-pop, \\.play--sky \\.cstart, \\.play--sky \\.rolemask, \\.play--sky \\.chapter-video\\{ z-index:' + z('modal') + '; \\}'));
  assert.match(wxss, new RegExp('\\.play--sky \\.corridor-cue\\{ z-index:' + z('popover') + '; \\}'));
  assert.match(wxss, new RegExp('\\.play--sky \\.fd-ritual\\{ z-index:' + z('toast') + '; \\}'));
  assert.match(wxss, new RegExp('\\.play--sky \\.psheet--confirm\\{ z-index:' + (z('sheet') + 1) + '; \\}'));
  assert.match(read('pages/play/play-stage.wxss'), /\.lk-popwrap \{ position: fixed;[^}]*z-index: var\(--cy-z-modal\);/, 'WebView 源规则不动');
});

// Skyline 第三轮(真机 Q44 站卡点了不出 / 返回键无反应 / 出发页三行;runner R5 st1「Only one instance」)
test('Skyline 浮层:absolute 页面层改 fixed(fixed 兄弟总压在 absolute 之上);min()/max() 宽高换同值单值', () => {
  const wxss = read('pages/play/index.wxss');
  assert.match(wxss, /\.play--sky \.mask, \.play--sky \.sheet, \.play--sky \.voucher, \.play--sky \.woo, \.play--sky \.finmask, \.play--sky \.finsheet\{ position:fixed; \}/);
  assert.match(wxss, /\.play--sky \.sheet\{ min-height:var\(--cy-comp-sheet-half\); max-height:var\(--cy-comp-sheet-full\); \}\n\.play--sky \.sheet\.sheet--game\{ min-height:100vh; max-height:none; \}/, '站卡全屏档在后,特异性更高仍是 100vh');
  assert.match(wxss, /\.play--sky \.chfull__pad:first-child\{ height:440rpx; \}/);
  assert.match(wxss, /\.chfull\{[^}]*--chfull-fade-end:340rpx;/, '440rpx = max(440rpx, 340rpx + space-6) 的前提');
  assert.match(read('style/tokens.wxss'), /--cy-space-6: 64rpx;/);
  assert.match(wxss, /\.sheet\{ position:absolute;/, 'WebView 源规则不动');
});

test('Skyline 返回守卫:原生 page-container 只在 WebView 挂,Skyline 走 cy-back-guard 排队;beforeleave 也接、开发版打日志', t => {
  const wxml = read('pages/play/index.wxml');
  for (const [cond, h] of [['mode==2 && !chapStory.show && !shopNpc.show && hero.show', 'onHeroNativeBack'], ['!shopNpc.show && chapStory.show', 'onStoryNativeBack'], ['shopNpc.show', 'onShopNpcNativeBack']]) {
    const esc = cond.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(wxml, new RegExp('<page-container wx:if="\\{\\{!sky && ' + esc + '\\}\\}"[^>]*bind:afterleave="' + h + '" />'));
    assert.match(wxml, new RegExp('<cy-back-guard wx:if="\\{\\{sky\\}\\}" show="\\{\\{' + esc + '\\}\\}" bind:back="' + h + '" />'));
  }
  const g = read('utils/native-back-guard.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const guard = require('../../utils/native-back-guard');
  for (const renderer of ['webview', 'skyline']) {
    let backs = 0;
    const vm = { renderer, data: { _backGuard: true }, _nbgWanted: true, _nbgDepth: 0,
      setData(p, cb) { Object.assign(this.data, p); cb?.(); }, _onNativeBack() { backs++; } };
    guard._stack.push(vm);
    guard.onBackGuardBefore(vm);
    t.mock.timers.tick(guard.LEAVE_SETTLE_MS);
    assert.equal(backs, renderer === 'skyline' ? 1 : 0);
    guard._reset();
  }
  assert.match(g, /beforeleave: \(\) => console\.info\('\[page-container\] beforeleave'\)/);
  assert.match(g, /envVersion !== 'release'/);
  for (const c of ['back-guard']) {   // 故事页 / 游玩页浮层的返回都经 cy-back-guard;共享弹层守卫不动(体积)
    assert.match(read('components/cy/' + c + '/index.wxml'), /bind:beforeleave="_onBackGuardBefore" bind:afterleave="_onBackGuardLeave"/, c);
    assert.match(read('components/cy/' + c + '/index.js'), /_onBackGuardBefore\(\) \{ onBackGuardBefore\(this\); \}/, c);
  }
});

test('出发页「这条线有 N 个视角」:三段 text 包进一个 text(Skyline 没有 inline 布局,view 里并排的 text 各占一行)', () => {
  assert.match(read('pages/play/index.wxml'), /<view class="st-intro__pov"[^>]*><text><text>这条线有 <\/text><text class="st-intro__povb">\{\{storyIntro\.pov\.n\}\}<\/text><text>：\{\{storyIntro\.pov\.names\}\}。合起来才能破案。<\/text><\/text><\/view>/);
});

test('Skyline 诊断:开发 / 体验版记 setData 写入 undefined 的键与 3 秒 >90 次的最勤键;正式版不挂', () => {
  const sky = require('../../pages/play/utils/story-sky.js');
  const warns = [], prevWarn = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  try {
    for (const env of ['release', 'trial']) {
      const store = {};
      global.wx = { getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }), setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); } };
      const page = Object.assign({ data: {}, setData(d) { Object.assign(this.data, d); } }, sky.methods);
      const before = page.setData;
      page._skyDiag();
      if (env === 'release') { assert.equal(page.setData, before, '正式版不包'); continue; }
      page.setData({ 'list[3].rows': undefined, ok: 1 }); page.setData({ 'list[5].rows': undefined });
      assert.deepEqual(store['sky-diag'].undef, ['list[].rows'], '键名(下标归一)进存储,控制台只打固定标签');
      assert.equal(warns.filter((w) => /\[sky-diag\] undefined/.test(w)).length, 1);
      assert.equal(warns.length, 1, '同一类键只报一次');
      assert.equal(page.data.ok, 1, '原 setData 照常');
    }
  } finally { console.warn = prevWarn; delete global.wx; }
});

// Skyline 第四轮(外观):色散边(mask-composite)整块铺成彩虹、content:none 不生效只能 display:none;三棱锥门平卡;完成页不被 80vh 覆盖
test('Skyline 外观:星尘色散边在 Skyline 下 display:none(游玩工具半屏 / 弹窗 / 路线卡 / 剧情卡),WebView 不挂类', () => {
  for (const [wxml, wxss, cls, rule] of [
    ['components/proto-pop/sheet/index.wxml', 'components/proto-pop/sheet/index.wxss', "{{_sky ? 'is-sky' : ''}}", '.is-sky .sh--stardust::after { display: none; }'],
    ['components/proto-pop/index.wxml', 'components/proto-pop/index.wxss', "{{_sky ? 'is-sky' : ''}}", '.is-sky .pp--stardust::after { display: none; }'],
    ['pages/playkit/components/route-fly/index.wxml', 'pages/playkit/components/route-fly/index.wxss', "{{sky ? 'op--sky' : ''}}", '.op.op--sky .op2__pop::after { display: none; }'],
    ['pages/playkit/components/story-sheet/index.wxml', 'pages/playkit/components/story-sheet/index.wxss', "{{sky ? 'sts--sky' : ''}}", '.sts--sky .sts__panel--stardust::after { display: none; }'],
  ]) {
    assert.ok(read(wxml).includes(cls), wxml);
    assert.ok(read(wxss).includes(rule), wxss);
  }
  assert.match(read('pages/playkit/components/route-fly/index.js'), /attached\(\) \{\n      if \(this\.renderer === 'skyline'\) this\.setData\(\{ sky: true \}\);/);
  assert.match(read('pages/playkit/components/story-sheet/index.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ sky: true \}\);/);
});

test('Skyline 三棱锥门:只留正对那一面平放、不转(prism 不下发);没画布也起;完成页整屏不被 80vh 覆盖', () => {
  const js = read(CF + 'index.js'), css = read(CF + 'index.wxss');
  assert.match(js, /if \(this\.data\.sky\) \{ const f = pyr\.faces\[ci % 3\]; pyr\.faces = \[\{ i: 0, img: f\.img, style: f\.style\.replace\(\/transform:\[\^;\]\*;\/, ''\) \}\]; \}/);
  assert.match(js, /prism: this\.data\.sky \? null : G\.prismMotion\(/);
  assert.match(js, /if \(info\.number && \(this\._ctx \|\| this\._v === 'pyramid'\)\) this\._gateIntro\(info\);/);
  assert.match(css, /\.cf--sky \.cfp__sh, \.cf--sky \.cfp__ln \{ display: none; \}/);
  const wxss = read('pages/play/index.wxss');
  assert.doesNotMatch(wxss, /\.play--sky \.finsheet,/, '完成页是整屏(.finsheet 后一条 100vh),Skyline 不再压成 80vh');
});
