#!/usr/bin/env node
'use strict';
/* skyline-inventory.js —— pages/play 切 Skyline 的不兼容清单(r16-perf-skyline Step 1,2026-12-20)。
 * 只读源码。范围 = pages/play 页面 + 它 usingComponents 递归用到的全部自定义组件(含 placeholder 异步组件)+ 页面 / 组件 require 到的 .wxs。
 * 规则全部取自官方文档(2026-12-20 读):
 *   组件:   https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/component.html
 *   WXSS:   https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html
 *   滚动:   https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(Skyline 需显式 type="list",按直接子节点按需渲染)
 *   WXS:    https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/introduction.html(WXS 移到 AppService,询问页面信息变异步 → 用 worklet)
 *   最佳实践:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/migration/best-practice.html
 * 用法:node scripts/skyline-inventory.js [--json]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const D = 'https://developers.weixin.qq.com/miniprogram/dev/';
const DOC = { comp: D + 'framework/runtime/skyline/component.html', wxss: D + 'framework/runtime/skyline/wxss.html', sv: D + 'component/scroll-view.html', intro: D + 'framework/runtime/skyline/introduction.html', worklet: D + 'framework/runtime/skyline/worklet.html', bp: D + 'framework/runtime/skyline/migration/best-practice.html' };

const exists = (p) => fs.existsSync(path.join(ROOT, p));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** pages/play 用到的全部组件目录(递归 usingComponents) */
function componentClosure() {
  const seen = new Set(); const out = [];
  const visit = (jsonRel) => {
    let j; try { j = JSON.parse(read(jsonRel)); } catch (e) { return; }
    const base = path.posix.dirname(jsonRel);
    for (const v of Object.values(j.usingComponents || {})) {
      if (/^plugin:|^weui-/.test(v)) continue;
      const rel = (v.startsWith('/') ? v.slice(1) : path.posix.normalize(path.posix.join(base, v))).replace(/\/$/, '');
      if (seen.has(rel)) continue; seen.add(rel);
      if (!exists(rel + '.json')) continue;
      out.push(rel); visit(rel + '.json');
    }
  };
  visit('pages/play/index.json');
  return out.sort();
}

function lineOf(src, idx) { return src.slice(0, idx).split('\n').length; }

const WXML_RULES = [
  { re: /<movable-(?:area|view)\b/g, what: 'movable-area / movable-view', doc: 'comp', fix: '「暂不考虑」→ pan-gesture-handler + worklet applyAnimatedStyle(WebView 退回原组件)' },
  { re: /<progress\b/g, what: 'progress', doc: 'comp', fix: '「暂不考虑」→ 两层 view(底 + 宽度百分比)' },
  { re: /<web-view\b/g, what: 'web-view', doc: 'comp', fix: '「暂不考虑」→ 承载页单独 renderer: webview' },
  { re: /<editor\b/g, what: 'editor', doc: 'comp', fix: '「暂不考虑」' },
  { re: /<match-media\b/g, what: 'match-media', doc: 'comp', fix: '「待考虑」→ JS 读窗口尺寸' },
  { re: /<page-meta\b/g, what: 'page-meta', doc: 'comp', fix: '与全局滚动相关属性不支持' },
  { re: /<navigation-bar\b/g, what: 'navigation-bar', doc: 'comp', fix: 'Skyline 只能自定义导航' },
  { re: /<video\b/g, what: 'video(基本支持)', doc: 'comp', fix: '基本支持;开发者工具不能调,真机验;投屏不支持' },
  { re: /wx:key="index"/g, what: 'wx:key="index"', doc: 'comp', fix: 'glass-easel 取 item.index(只有 *this 特殊),元素没有 index 字段就全是 "" → 撞 key、真机不重绘(z35 Q74)→ 用元素自带唯一字段,或下标数组 + *this' },
  { re: /<canvas\b/g, what: 'canvas(完全支持)', doc: 'comp', fix: '支持,但开发者工具不能调(DevTools 报「暂未支持 Skyline 下的 canvas 组件调试」)→ 真机验', info: true },
  { re: /<rich-text\b/g, what: 'rich-text', doc: 'comp', fix: '渲染结果可能略不同(样式支持度)', info: true },
];

/** WXSS:按官方属性 / 选择器表 */
const WXSS_RULES = [
  { re: /display\s*:\s*(inline-block|inline(?!-)|grid|inline-grid|table[\w-]*|contents|list-item)\b/g, what: (m) => 'display:' + m[1], doc: 'wxss', fix: '只支持 none / flex / block(inline-block 只在 text 嵌套里)→ flex / block' },
  { re: /position\s*:\s*sticky/g, what: () => 'position:sticky', doc: 'wxss', fix: 'sticky-header / sticky-section' },
  { re: /overflow(-[xy])?\s*:\s*(auto|scroll)/g, what: (m) => 'overflow' + (m[1] || '') + ':' + m[2], doc: 'wxss', fix: 'scroll 不支持,只能 scroll-view' },
  { re: /overflow-[xy]\s*:/g, what: () => 'overflow-x/y 单独设置', doc: 'wxss', fix: '不支持单独设置 → overflow:hidden' },
  { re: /(^|[,{}\s])\*\s*[,{]/g, what: () => '通配选择器 *', doc: 'wxss', fix: '× → 列出具体标签' },
  { re: /[a-zA-Z0-9_\-)\]]\[[a-zA-Z-]+(?:[~|^$*]?=[^\]]+)?\]\s*[^;:]*\{/g, what: () => '属性选择器 [attr]', doc: 'wxss', fix: '× → 换类名' },
  { re: /::(?!before\b|after\b)[a-z-]+/g, what: (m) => '伪元素 ' + m[0], doc: 'wxss', fix: '只支持 ::before / ::after' },
  { re: /:nth-(?:child|of-type|last-child)\(/g, what: (m) => m[0].slice(0, -1), doc: 'wxss', fix: ':nth-child 需微信 8.0.50(Skyline 1.3.3);of-type 不支持 → 类名', soft: true },
  { re: /:(not|only-child|empty)\(/g, what: (m) => ':' + m[1], doc: 'wxss', fix: '需微信 8.0.49(Skyline 1.3.0)', soft: true },
  { re: /background(?:-image)?\s*:[^;{}]*(?:url\([^)]*\)|gradient\([^;{}]*?\))\s*,\s*(?:url\(|[a-z-]*gradient\()/g, what: () => '多张背景图', doc: 'wxss', fix: '不支持多张图片 → 叠一层子 view / ::before' },
  { re: /box-shadow\s*:([^;{}]*)/g, keep: (m) => topLevelComma(m[1]), what: () => '多个 box-shadow 叠加', doc: 'wxss', fix: '不支持多个叠加 → 保留主阴影 / 子层' },
  { re: /(?:^|[;{\s])(-webkit-)?(backdrop-filter|filter)\s*:\s*[a-z-]+\([^)]*\)\s+[a-z-]+\(/g, what: (m) => m[2] + ' 多个函数', doc: 'wxss', fix: '不支持 multi function → 只留一个(blur)' },
  { re: /drop-shadow\(/g, what: () => 'filter: drop-shadow', doc: 'wxss', fix: '不支持 → box-shadow / 图里自带' },
  { re: /\d(?:\.\d+)?em\b/g, what: () => 'em 单位', doc: 'wxss', fix: '× → rpx / px' },
  { re: /currentColor/gi, what: () => 'currentColor', doc: 'wxss', fix: '× → 写死颜色 / CSS 变量' },
  { re: /animation-fill-mode\s*:\s*(none|backwards)|animation\s*:[^;{}]*\bbackwards\b/g, what: () => 'animation-fill-mode none/backwards', doc: 'wxss', fix: '暂未支持,表现均为 forwards' },
  { re: /@media(?![^{]*prefers-color-scheme)[^{]*\{/g, what: (m) => '@media ' + m[0].slice(6, 40).trim(), doc: 'wxss', fix: '只支持 DarkMode 媒体查询 → JS 判断窗口加类' },
  { re: /src\s*:[^;]*\.(woff2?|otf)\b/g, what: (m) => '@font-face ' + m[1], doc: 'wxss', fix: '只支持 ttf' },
  { re: /(?<![\w-])(float|vertical-align|mix-blend-mode|clip-path|writing-mode|column-count|columns|text-stroke|-webkit-text-stroke|background-clip|-webkit-background-clip|backface-visibility|transform-style|perspective|-webkit-line-clamp|text-indent|object-fit|aspect-ratio|inset|resize|caret-color|hyphens)\s*:/g, what: (m) => m[1], doc: 'wxss', fix: '官方属性表未列出(Skyline 不认 → 忽略)→ 逐条换写法 / 真机核对', soft: true },
  { re: /font-size\s*:\s*[\d.]+%/g, what: () => 'font-size 百分比', doc: 'wxss', fix: '不支持百分比' },
];

const WXS_RULES = [
  { re: /\.getBoundingClientRect\(/g, what: 'WXS 同步读布局 getBoundingClientRect', doc: 'intro', fix: 'Skyline 下 WXS 在 AppService,询问页面信息变异步 → worklet:onscrollupdate + applyAnimatedStyle;WebView 保留 WXS' },
  { re: /\.getComputedStyle\(/g, what: 'WXS getComputedStyle', doc: 'intro', fix: '同上(异步)' },
  { re: /\.selectAllComponents\(|\.selectComponent\(/g, what: 'WXS 选节点', doc: 'intro', fix: '可用,但每帧选节点的开销在 AppService 上更大 → worklet' },
  { re: /requestAnimationFrame\(/g, what: 'WXS requestAnimationFrame 逐帧写样式', doc: 'worklet', fix: 'worklet(UI 线程)/ CSS 动画' },
];

const JS_RULES = [
  { re: /setInterval\([^;]*?setData|setData\([^)]*\)[^;]*;[^}]{0,120}setTimeout\(\s*loop/g, what: 'setData 驱动的循环动画', doc: 'worklet', fix: 'worklet shared + applyAnimatedStyle / CSS 动画' },
  { re: /\bonPageScroll\b|wx\.pageScrollTo\(/g, what: '全局页面滚动', doc: 'bp', fix: 'Skyline 不提供全局滚动 → scroll-view' },
  { re: /\bwx\.createAnimation\(/g, what: 'wx.createAnimation(animation 属性)', doc: 'worklet', fix: 'CSS 过渡 / worklet' },
];

/** 括号外的逗号(rgba(var(--x), .1) 里的逗号不算多个阴影) */
function topLevelComma(v) { let d = 0; for (const ch of v) { if (ch === "(") d++; else if (ch === ")") d--; else if (ch === "," && d === 0) return true; } return false; }

/** 只在 Skyline 生效的门控规则(台面 .st--sky / 玩家页 .play--sky,由 this.renderer === skyline 挂上)不算待改:它们本身就是 Skyline 的写法 */
const SKY_GATE = /\.(?:st|play)--sky\b/;
function selectorAt(code, idx) { const open = code.lastIndexOf("{", idx); if (open < 0 || code.lastIndexOf("}", idx) > open) return ""; return code.slice(Math.max(code.lastIndexOf("}", open), code.lastIndexOf("{", open - 1)) + 1, open); }

/** 已核过的条目(scripts/skyline-allow.json):每条写清证据(DevTools Skyline 实测截图 / 门控规则 / 官方文档),计入 ok,不计入待改 */
const ALLOW = (() => { try { return JSON.parse(read("scripts/skyline-allow.json")).groups || []; } catch (e) { return []; } })();
function allowOf(item, lineText) {
  for (const g of ALLOW) {
    if (g.what !== item.what) continue;
    for (const at of g.at) { const i = at.indexOf(":"); if (at.slice(0, i) === item.file && lineText.includes(at.slice(i + 1))) return g.evidence; }
  }
  return "";
}

function scanFile(rel, rules, kind, out) {
  const src = read(rel);
  const code = kind === 'wxss' ? src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')) : kind === 'wxml' ? src.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')) : src;
  for (const r of rules) {
    r.re.lastIndex = 0; let m;
    while ((m = r.re.exec(code))) {
      if (r.keep && !r.keep(m)) continue;
      if (kind === 'wxss' && SKY_GATE.test(selectorAt(code, m.index))) continue;
      out.push({ file: rel, line: lineOf(code, m.index), kind, what: typeof r.what === 'function' ? r.what(m) : r.what, doc: DOC[r.doc], fix: r.fix, soft: !!r.soft, info: !!r.info });
      if (m[0].length === 0) r.re.lastIndex++;
    }
  }
}

/** scroll-view:没写 type 的(Skyline 需显式 type="list");直接子节点只有 1 个包层的(按需渲染不起作用) */
function scanScrollViews(rel, out) {
  const src = read(rel).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
  const re = /<scroll-view\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g; let m;
  while ((m = re.exec(src))) {
    const attrs = m[1];
    if (!/\btype\s*=/.test(attrs)) out.push({ file: rel, line: lineOf(src, m.index), kind: 'wxml', what: 'scroll-view 没写 type', doc: DOC.sv, fix: 'Skyline 需显式 type="list"(按直接子节点按需渲染;列表项加 list-item 共享样式)' });
  }
}

/** view 里裸文字和子元素混排(Skyline 没有 inline 布局,内联文本只能用 text / span) */
function scanInlineText(rel, out) {
  const src = read(rel).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')).replace(/<wxs[\s\S]*?<\/wxs>/g, '');
  const re = /<view\b(?:[^>"']|"[^"]*"|'[^']*')*>([^<]*\S[^<]*)<(view|image|cy-icon|button)\b/g; let m; let n = 0;
  while ((m = re.exec(src)) && n < 400) {
    if (!/\S/.test(m[1].replace(/\{\{[^}]*\}\}/g, 'x'))) continue;
    out.push({ file: rel, line: lineOf(src, m.index), kind: 'wxml', what: 'view 内裸文字与子元素混排', doc: DOC.comp, fix: 'Skyline 没有 inline 布局:文字包进 <text>,与图混排用 <span>', soft: true }); n++;
  }
}

/** 渐变色标写 rpx(含 calc 里的):DevTools Skyline 实测 rpx 色标被丢、按无位置均分 → 硬边变软渐变;% / px 正常(docs/delivery/skyline-evidence/sky-d-1220-gradient-stops-*) */
/** min() / max():Skyline WXSS 类型支持表只列 calc();z38/z39 真机 + DevTools 实测 max-height:min(…) 被当成 0(弹窗卡 / 底部面板塌成一条,只露标题和 ✕)。
 *  @supports 块里的不算(Skyline 整块丢弃,是给 WebView 还原原句用的) */
function scanMinMax(rel, out) {
  const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const re = /(?<![\w-])(min|max)\(/g; let m;
  while ((m = re.exec(src))) {
    const sup = src.lastIndexOf('@supports', m.index); let sd = 0; if (sup >= 0) for (let k = src.indexOf('{', sup); k >= 0 && k < m.index; k++) sd += src[k] === '{' ? 1 : src[k] === '}' ? -1 : 0;
    if (sd > 0 || SKY_GATE.test(selectorAt(src, m.index))) continue;
    out.push({ file: rel, line: lineOf(src, m.index), kind: 'wxss', what: 'min() / max()', doc: DOC.wxss, fix: 'Skyline 不支持(被当成 0)→ 基础规则写 token 值,原句包 @supports (display: block) 紧跟其后给 WebView' });
  }
}

function scanGradStops(rel, out) {
  const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const re = /gradient\(/g; let m;
  while ((m = re.exec(src))) {
    let d = 1, i = re.lastIndex;
    for (; i < src.length && d; i++) d += src[i] === '(' ? 1 : src[i] === ')' ? -1 : 0;
    // 只给 WebView 的写法不算:@supports 块(Skyline 整块丢弃,sky-c-1220-probe.md)、同一规则里先写了非 repeating 渐变的 repeating-*(Skyline 丢掉整条 repeating 声明、留前一条)
    const sup = src.lastIndexOf('@supports', m.index); let sd = 0; if (sup >= 0) for (let k = src.indexOf('{', sup); k >= 0 && k < m.index; k++) sd += src[k] === '{' ? 1 : src[k] === '}' ? -1 : 0;
    const head = src.slice(src.lastIndexOf('{', m.index), m.index);
    const wvOnly = sd > 0 || (/repeating-[a-z]+-$/.test(src.slice(m.index - 24, m.index)) && /background\s*:\s*(?:[^;]*\s)?linear-gradient\(/.test(head));
    if (!wvOnly && /\drpx\b/.test(src.slice(re.lastIndex, i)) && !SKY_GATE.test(selectorAt(src, m.index))) out.push({ file: rel, line: lineOf(src, m.index), kind: 'wxss', what: '渐变色标 rpx', doc: DOC.wxss, fix: 'Skyline 丢 rpx 色标(软渐变)→ 平铺格内 %;repeating-* 不认 → 先写 % 平铺格再写原句,或原句包 @supports' });
    re.lastIndex = i;
  }
}

/** z-index 只对兄弟节点生效、不建层叠上下文;position:fixed 只相对窗口 */
function scanZ(rel, out) {
  const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const re = /z-index\s*:\s*([^;}\s]+)/g; let m; let c = 0;
  while ((m = re.exec(src))) c++;
  if (c) out.push({ file: rel, line: 1, kind: 'wxss', what: 'z-index × ' + c, doc: DOC.wxss, fix: '不支持层叠上下文,只对兄弟节点生效;scroll-view 直接子节点上不生效 → 覆盖层改成兄弟 / root-portal', soft: true, count: c });
}

/** 三个工作包按文件划分(同一文件只归一个包;组件目录整个归一个包) */
const WP_C = /^pages\/play\/components\/(route-fly|chapter-dissolve|look-transition|cy-frames|cy-illus|finish-medals|fragment)\/|^pages\/playkit\/components\/(chapter-flip|play-companion|xmas-finale|medal-screen|carol-film|carol-arrive|carol-end|carol-trees|carol-pick|album-glass|play-stage|play-countin|ring-meter|scratch)\/|^components\/cy\/(celebrate|look-transition)\/|^pages\/play\/utils\/(count-roll|play-hud-overlays|reading-motion|look-fx|chapter-dissolve|play-fly|route-fly|route-card|route-card-map)\.js$|^pages\/play\/utils\/wxs\/chapter-dissolve\.wxs$|^pages\/play\/play-stage\.(wxss|wxml)$/;
const WP_A = /^pages\/play\/[\w-]+\.(wxml|wxss)$|^pages\/play\/index\.(js|json)$|^pages\/play\/(flow|look-tokens|theme-backpack)\.(wxss|wxml)$|^pages\/play\/utils\/wxs\/story-lines\.wxs$|^pages\/play\/utils\/(story-[\w-]+|flow-walk|tilt|play-look|chapter-trail|reading-big|paper-note)\.js$|^pages\/playkit\/components\/story-sheet\//;
function wp(file) { return WP_C.test(file) ? 'C' : WP_A.test(file) ? 'A' : 'B'; }

function main() {
  const comps = componentClosure();
  const files = { wxml: ['pages/play/index.wxml'], wxss: ['pages/play/index.wxss'], wxs: [], js: ['pages/play/index.js'] };
  // 页面 @import 的样式与 include / import 的模板
  const addImports = (rel, kind) => {
    const src = read(rel); const re = kind === 'wxss' ? /@import\s+['"]([^'"]+)['"]/g : /<(?:import|include)\s+src="([^"]+)"/g; let m;
    while ((m = re.exec(src))) { const t = m[1].startsWith('/') ? m[1].slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])); if (exists(t) && !files[kind].includes(t)) { files[kind].push(t); addImports(t, kind); } }
  };
  for (const c of comps) for (const k of ['wxml', 'wxss', 'js']) if (exists(c + '.' + k)) files[k].push(c + '.' + k);
  [...files.wxss].forEach((f) => addImports(f, 'wxss')); [...files.wxml].forEach((f) => addImports(f, 'wxml'));
  for (const f of files.wxml) { const re = /<wxs\b[^>]*src="([^"]+)"/g; let m; const s = read(f); while ((m = re.exec(s))) { const t = m[1].startsWith('/') ? m[1].slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])); if (exists(t) && !files.wxs.includes(t)) files.wxs.push(t); } }
  // 页面混进来的 utils(index.js 顶部 require 的 pages/play/utils/*)
  const ij = read('pages/play/index.js'); const rq = /require\('\.\/(utils\/[^']+?)(?:\.js)?'\)/g; let m;
  while ((m = rq.exec(ij))) { const t = 'pages/play/' + m[1] + '.js'; if (exists(t) && !files.js.includes(t)) files.js.push(t); }
  const out = [];
  files.wxml.forEach((f) => { scanFile(f, WXML_RULES, 'wxml', out); scanScrollViews(f, out); scanInlineText(f, out); });
  files.wxss.forEach((f) => { scanFile(f, WXSS_RULES, 'wxss', out); scanZ(f, out); scanGradStops(f, out); scanMinMax(f, out); });
  files.wxs.forEach((f) => scanFile(f, WXS_RULES, 'wxs', out));
  files.js.forEach((f) => scanFile(f, JS_RULES, 'js', out));
  // 内联 <wxs module> 里的同类调用
  files.wxml.forEach((f) => { const s = read(f); const re = /<wxs module="[^"]+">([\s\S]*?)<\/wxs>/g; let mm; while ((mm = re.exec(s))) { for (const r of WXS_RULES) { r.re.lastIndex = 0; let k; while ((k = r.re.exec(mm[1]))) out.push({ file: f, line: lineOf(s, mm.index + mm[0].indexOf(mm[1]) + k.index), kind: 'wxs', what: r.what + '(内联 wxs)', doc: DOC[r.doc], fix: r.fix }); } } });
  out.forEach((r) => { r.wp = wp(r.file); const ev = allowOf(r, read(r.file).split("\n")[r.line - 1] || ""); if (ev) r.ok = ev; });
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ components: comps, files, items: out }, null, 1)); return; }
  const by = {}; out.forEach((r) => { const k = r.wp + '|' + r.what; (by[k] = by[k] || []).push(r); });
  console.log('components:', comps.length, 'files:', Object.values(files).reduce((a, b) => a + b.length, 0), 'items:', out.length);
  Object.keys(by).sort().forEach((k) => { const ok = by[k].filter((r) => r.ok).length; console.log(k, by[k].length + (ok ? ' (ok ' + ok + ')' : '')); });
  const must = out.filter((r) => !r.soft && !r.info && !r.ok && !/^WXS/.test(r.what));
  console.log('must-change(非 WXS、非 soft/info、未核过):', must.length, 'ok(skyline-allow.json):', out.filter((r) => r.ok).length);
}

main();
