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

const WP_A_WXML = ['pages/play/index.wxml', 'pages/play/components/story-sheet/index.wxml', 'pages/play/theme-backpack.wxml', 'pages/play/play-overlays.wxml', 'pages/play/play-help.wxml'];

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
  for (const k of kids.slice(1, -1)) assert.match(k.attrs, /\blist-item\b/, '直接子节点带 list-item:' + k.attrs.slice(0, 80));
  assert.doesNotMatch(wxml, /ch-cin__in/);
  // 当前章:每项一行,行里仍是唯一不带条件的 .chfull__para(measureChapter / 显形按段对齐)
  const loop = find(sv, (n) => n.tag === 'block' && /plim\.head\(chapterParas, paraLimit\)/.test(n.attrs));
  assert.equal(loop.children.length, 1);
  const row = loop.children[0];
  assert.match(row.attrs, /^\s*class="ch-li" list-item\s*$/);
  assert.match(sv.attrs, /style="--ch-shift:\{\{chShift\}\}px"/, '章首入场的整块位移:滚动框给变量,每行 .ch-li 自己带');
  const para = row.children.filter((c) => /class="chfull__para /.test(c.attrs));
  assert.equal(para.length, 1);
  assert.doesNotMatch(para[0].attrs, /wx:(if|elif|else)\b/);
  // 前几章:章名行(带 chapter-prior-<id> 落点)/ 每项一行 / 章尾空档
  const prior = find(sv, (n) => n.tag === 'block' && /wx:for="\{\{chapterPrior\}\}"/.test(n.attrs));
  assert.match(prior.children[0].attrs, /class="chprior ch-li" list-item id="\{\{'chapter-prior-' \+ c\.id\}\}"/);
  assert.match(prior.children[1].attrs, /wx:for="\{\{c\.items\}\}"/);
  assert.match(prior.children[1].children[0].attrs, /class="chprior ch-li" list-item/);
  assert.match(prior.children[2].attrs, /class="chprior__end" list-item/);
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
  assert.match(read('pages/play/index.js'), /list = alignRows\(lines, \(r && r\[1\]\) \|\| \[\], chapterFull\)/);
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
  const files = ['pages/play/index.wxss', 'pages/play/cast-play.wxss', 'pages/play/components/story-sheet/index.wxss', 'pages/play/flow.wxss', 'pages/play/look-tokens.wxss', 'pages/play/play-overlays.wxss', 'pages/play/theme-backpack.wxss', 'pages/play/play-help.wxss', 'pages/play/play-topbar.wxss', 'pages/play/proto-rows.wxss', 'pages/play/cy-back.wxss'];
  const hits = files.filter((f) => /(^|[{;\s])inset\s*:/.test(read(f).replace(/\/\*[\s\S]*?\*\//g, '')));
  assert.deepEqual(hits, []);
  assert.match(read('pages/play/index.wxss'), /\.chfull\{position:fixed;top:0; right:0; bottom:0; left:0;z-index:106;/);
});
