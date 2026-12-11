// 截图守卫(guard lane 2026-12-10,dev-only,不进包:scripts/ 在 packOptions.ignore 里,根 .gitignore 单独放行本文件)。
// _shot_states.js 每拍一张就调一次本模块,把业主反复抓到的几类毛病在交图之前自己标出来,写进 OUT/guard.json。
//
// ── 查什么 ─────────────────────────────────────────────────────────────────────────
//   1 row-mismatch     同一个父节点下、横向相邻的两个按钮,高度或竖直中线差 > 2px(#308 指认栏「再想想」和「指认」不一样高)
//   2 off-viewport     可见的按钮 / 文字盒子出屏;nav-overlap 压到状态栏或右上胶囊;home-band 压到底部 Home 指示条那一带;
//     marker-sunk      0×0 锚点(wxss 里 width:0;height:0)上立着的标记,下沉进锚点以下 > max(2px, 自身高 25%)(3D 路段图站钉埋半个圆)
//   3 text-clipped     overflow:hidden 的文字 scrollWidth > 宽度(或 line-clamp 下 scrollHeight > 高度);类名像标题的记 title-truncated
//   4 open-empty-list  弹窗 / 列表开着(show 为 true),页面递进去的数组非空,组件属性却是空的或一行没渲染(#298 选章弹窗 0 行)
//   5 array-prop-dotted-path  组件属性声明 type: Array,父页面按点路径传进来(acts="{{chapterPick.acts}}"),
//                      同一个父对象又用点路径 setData('chapterPick.show')—— #298 的成因;静态全仓扫,tests/unit/shot-guard.test.js 同一套
//   6 verdict-same     MODE=games 同一玩法 correct / wrong 两张终帧在反馈区的像素差 ≤ 阈值(判对判错看起来一样)
//   7 pop-no-motion    MOTION_SCALE>1 的逐帧模式里,弹窗第 0 帧就已是终态:第 0、1 帧的盒子 / transform / opacity 一样
//
// ── 怎么跑 ─────────────────────────────────────────────────────────────────────────
//   默认随 _shot_states.js 一起跑(所有 MODE),结束时打印一行 `GUARD <n> issues`,明细在 OUT/guard.json:
//     { at, mode, issues: [{ rule, kind, state, look, selector, ...数字 }], coverage: [...] }
//   GUARD=0 关掉 · GUARD_IGNORE=选择器子串或 /正则/,逗号分隔(过滤误报,写进 guard.json 的 ignored 计数)
//   GUARD_DIFF=0.01 规则 6 的阈值(反馈区里不同像素的占比,默认 1%) · GUARD_TOL=2 规则 1 的容差 px
//   node scripts/_shot_guard.js --static      不连 DevTools,只跑规则 5 的全仓静态扫描(同单测)
//   node scripts/_shot_guard.js --diff a.png b.png [l,t,w,h]   规则 6 的像素差(调阈值用)
//
// ── 怎么够到组件里面 ──────────────────────────────────────────────────────────────
//   选择器由本文件静态读 WXML 得出(页面 json 的 usingComponents 递归),不用手写清单。量的时候一律走 automator:
//   page.$$(选择器) → element.size() / offset() / style() / text();组件:宿主的 #id / 类(含 class="{{lookClass}}" 这种按页面 data 解析)
//   → 组件元素的 $$ 往里一层层走,组件 data 只按键读 element.data('show') / element.data('acts')(规则 4;不带键会整包克隆,见 readKeys)。宿主没有 class / id 的(玩法分发器里的 cy-playkit-*)
//   先 $$(标签名),再 $$ 到最近有类的祖先、在祖先元素里 $$ / $(标签名)。不走逻辑层 SelectorQuery(DevTools 里不回)。所有 mp.evaluate 只回 JSON 字符串。
//   祖先在屏上、组件里有要量的东西却够不到宿主 = GUARD FAIL(shots[].unreachedVisible 记着每一步试了什么)。
//   一张图一个盒子都没量到 = GUARD FAIL(harness 退出码 1),不算「0 issues」。每张图量了多少、走哪条路记在 guard.json 的 shots。
//   复现旧提交:GUARD_ROOT=<旧检出>/chengyinhub-xcx node scripts/_shot_guard.js --live <名字>(DevTools 打开那份检出,停在要查的那一屏)
'use strict';
const fs = require('fs');
const path = require('path');

const XCX = path.resolve(__dirname, '..');

/* ===================== 静态:WXML 解析 ===================== */

const BASE_TAGS = new Set(['view', 'text', 'image', 'button', 'scroll-view', 'swiper', 'swiper-item', 'block', 'slot', 'template', 'include', 'import', 'wxs',
  'input', 'textarea', 'icon', 'rich-text', 'progress', 'checkbox', 'checkbox-group', 'radio', 'radio-group', 'switch', 'slider', 'picker', 'picker-view',
  'picker-view-column', 'label', 'form', 'navigator', 'video', 'canvas', 'map', 'camera', 'live-player', 'live-pusher', 'web-view', 'ad', 'movable-area',
  'movable-view', 'cover-view', 'cover-image', 'root-portal', 'page-container', 'share-element', 'match-media', 'audio', 'editor', 'functional-page-navigator',
  'official-account', 'open-data', 'voip-room', 'channel-live', 'channel-video', 'xr-scene', 'page-meta', 'navigation-bar', 'keyboard-accessory', 'grid-view', 'list-view', 'sticky-header', 'sticky-section']);

function parseAttrs(s) {
  const out = {};
  const re = /([A-Za-z_:@][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  let m;
  while ((m = re.exec(s))) out[m[1]] = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : true);
  return out;
}
function lineAt(src, i) { let n = 1; for (let k = 0; k < i && k < src.length; k++) if (src.charCodeAt(k) === 10) n++; return n; }
function blank(src, re) { return src.replace(re, (x) => x.replace(/[^\n]/g, ' ')); }

/** WXML → 扁平节点表 [{ tag, attrs, parent, line, text }];include 展开,template 定义 / wxs 跳过,block 透明(wx:for 记到子节点) */
function parseWxml(src, file, depth) {
  src = blank(src, /<!--[\s\S]*?-->/g);
  src = blank(src, /<wxs\b(?:[^>"']|"[^"]*"|'[^']*')*?\/>/g);   // 自闭合 <wxs src module /> 先抹掉,否则下一条会从它一直吞到后面某个 </wxs>(把中间的 include 全吃了)
  src = blank(src, /<wxs\b[\s\S]*?<\/wxs>/g);
  src = blank(src, /<template\s+name\s*=[\s\S]*?<\/template>/g);
  const nodes = [];
  const stack = [{ idx: -1, tag: '#root', fors: [] }];
  const re = /<(\/?)([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let last = 0;
  let m;
  const top = () => stack[stack.length - 1];
  const realParent = () => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag !== 'block') return stack[i].idx; return -1; };
  const text = (s) => {
    if (!s || !s.trim()) return;
    for (let i = stack.length - 1; i >= 0; i--) { if (stack[i].tag === 'block') continue; if (stack[i].idx >= 0) nodes[stack[i].idx].text = (nodes[stack[i].idx].text || '') + s.trim(); return; }
  };
  while ((m = re.exec(src))) {
    text(src.slice(last, m.index));
    last = re.lastIndex;
    const close = m[1] === '/';
    const tag = m[2];
    if (close) {
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
      continue;
    }
    const attrs = parseAttrs(m[3]);
    const self = m[4] === '/';
    const fors = top().fors.slice();
    if (attrs['wx:for']) fors.push({ list: String(attrs['wx:for']), item: String(attrs['wx:for-item'] || 'item'), index: String(attrs['wx:for-index'] || 'index') });
    if (tag === 'include' && attrs.src && (depth || 0) < 4) {
      const target = path.resolve(path.dirname(file), String(attrs.src));
      try {
        const sub = parseWxml(fs.readFileSync(target, 'utf8'), target, (depth || 0) + 1);
        const base = nodes.length;
        const par = realParent();
        sub.forEach((n) => nodes.push(Object.assign({}, n, { parent: n.parent < 0 ? par : n.parent + base, fors: fors.concat(n.fors), file: n.file || target })));   // 绝对路径;调用方按自己的根取相对
      } catch (e) { /* 缺失的 include 由别的门禁管 */ }
      continue;
    }
    if (tag === 'block' || tag === 'import' || tag === 'template' || tag === 'slot') {
      if (tag === 'block' && !self) stack.push({ idx: -1, tag: 'block', fors });
      continue;
    }
    const idx = nodes.length;
    nodes.push({ tag, attrs, parent: realParent(), line: lineAt(src, m.index), fors });
    if (!self) stack.push({ idx, tag, fors });
  }
  text(src.slice(last));
  return nodes;
}

/** class 属性 → { stat: 静态类, dyn: 简单 {{path}} 类 };三元等复杂表达式的类丢掉(运行时可能不在) */
function classParts(v) {
  const s = typeof v === 'string' ? v : '';
  const dyn = [];
  const stat = s.replace(/\{\{([\s\S]*?)\}\}/g, (all, e) => { if (/^\s*[A-Za-z_$][\w$]*(\.[\w$]+)*\s*$/.test(e)) dyn.push(e.trim()); return ' '; })
    .split(/\s+/).filter((c) => /^-?[A-Za-z_][\w-]*$/.test(c));
  return { stat, dyn };
}
const PLAIN_PATH = /^\{\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*)\s*\}\}$/;
const DOTTED_PATH = /^\{\{\s*([A-Za-z_$][\w$]*)((?:\.[\w$]+|\[\d+\])+)\s*\}\}$/;
const kebabToCamel = (n) => n.replace(/-([a-zA-Z])/g, (_, c) => c.toUpperCase());
const BTN_CLASS = /(^|[-_])(btn|button|cta|go|ghost|act)(s)?($|[-_])/;
const TITLE_CLASS = /(^|[-_])(title|ttl|heading|hd|name|kicker|t)($|[-_])/;

function isButton(n) {
  if (n.tag === 'button') return true;
  if (n.attrs['aria-role'] === 'button') return true;
  const cls = classParts(n.attrs.class).stat;
  return cls.some((c) => BTN_CLASS.test(c)) && Object.keys(n.attrs).some((a) => /^(bind|catch):?tap$/.test(a));
}

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
let appJsonCache = null;
function usingComponents(root, ownerBase) {
  if (!appJsonCache || appJsonCache.root !== root) appJsonCache = { root, json: readJson(path.join(root, 'app.json')) || {} };
  const own = readJson(ownerBase + '.json') || {};
  const merged = Object.assign({}, appJsonCache.json.usingComponents || {}, own.usingComponents || {});
  const out = {};
  Object.keys(merged).forEach((tag) => {
    const v = String(merged[tag]);
    if (/^plugin:|^miniprogram_npm|^@/.test(v)) return;
    let base = v.startsWith('/') ? path.join(root, v.slice(1)) : path.resolve(path.dirname(ownerBase), v);
    if (fs.existsSync(path.join(base, 'index.js'))) base = path.join(base, 'index');
    if (fs.existsSync(base + '.js')) out[tag] = base;
  });
  return out;
}

/** 组件 js 的 properties → { name: typeName };解析不了的类型记 '?' */
function componentProps(base) {
  let src;
  try { src = fs.readFileSync(base + '.js', 'utf8'); } catch (e) { return {}; }
  src = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  const at = src.search(/\bproperties\s*:\s*\{/);
  if (at < 0) return {};
  let i = src.indexOf('{', at);
  let d = 0;
  let j = i;
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } }
  const body = src.slice(i + 1, j);
  const out = {};
  // 只看顶层键:逐个键往后读一个值(对象则配平括号)
  let k = 0;
  while (k < body.length) {
    const km = /^\s*,?\s*(?:['"]?)([A-Za-z_$][\w$]*)(?:['"]?)\s*:\s*/.exec(body.slice(k));
    if (!km) break;
    k += km[0].length;
    const name = km[1];
    if (body[k] === '{') {
      let dd = 0; let e = k;
      for (; e < body.length; e++) { if (body[e] === '{') dd++; else if (body[e] === '}') { dd--; if (!dd) break; } }
      const v = body.slice(k, e + 1);
      const t = /\btype\s*:\s*([A-Za-z]+)/.exec(v);
      out[name] = t ? t[1] : '?';
      k = e + 1;
    } else {
      const t = /^([A-Za-z]+)/.exec(body.slice(k));
      out[name] = t ? t[1] : '?';
      const nx = body.indexOf(',', k);
      k = nx < 0 ? body.length : nx + 1;
    }
  }
  return out;
}

/** 0×0 锚点类:wxss 里同一条规则同时写了 width:0 和 height:0(.mk 这种「平面上的点」) */
function anchorClasses(wxssFile) {
  let s;
  try { s = fs.readFileSync(wxssFile, 'utf8'); } catch (e) { return []; }
  s = s.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const out = new Set();
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(s))) {
    if (!/(^|;)\s*width\s*:\s*0(px)?\s*(;|$)/.test(m[2]) || !/(^|;)\s*height\s*:\s*0(px)?\s*(;|$)/.test(m[2])) continue;
    m[1].split(',').forEach((sel) => { const c = /^\s*\.([A-Za-z_][\w-]*)\s*$/.exec(sel); if (c) out.add(c[1]); });
  }
  return Array.from(out);
}

/** 静态规则 5 的 setData 点路径键:'root.x' / "root[0]" / `root.${i}` */
function dottedSetKeys(jsSrc, root) {
  const out = [];
  const esc = root.replace(/[$]/g, '\\$');
  const re = new RegExp('[\'"`](' + esc + '(?:\\.|\\[)[^\'"`\\n]*)[\'"`]\\s*\\]?\\s*:', 'g');
  let m;
  while ((m = re.exec(jsSrc))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}

/** 页面 / 组件 js 加上它相对 require 到的本地模块(页面方法拆在 play-help.js 这类混入文件里,点路径 setData 也在那里) */
function jsClosure(file, root, seen) {
  seen = seen || new Set();
  if (seen.has(file) || seen.size > 200) return '';
  seen.add(file);
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch (e) { return ''; }
  let all = src;
  const re = /require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    let t = path.resolve(path.dirname(file), m[1]);
    if (!/\.js$/.test(t)) t += '.js';
    if (!t.startsWith(root + path.sep) || /[\\/](utils|behaviors|api|config)[\\/]/.test(path.relative(root, t)) && !t.startsWith(path.dirname(file))) continue;   // 只跟页面 / 组件自己目录下的混入,不扫全局工具库
    all += '\n' + jsClosure(t, root, seen);
  }
  return all;
}

function walk(dir, ext, acc) {
  acc = acc || [];
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return acc; }
  list.forEach((e) => {
    if (e.name === 'node_modules' || e.name === 'miniprogram_npm' || e.name.startsWith('.')) return;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (dir === XCX && /^(scripts|tests|docs)$/.test(e.name)) return; walk(p, ext, acc); }
    else if (e.name.endsWith(ext)) acc.push(p);
  });
  return acc;
}

/**
 * 规则 5(静态,全仓):Array 型组件属性 × 点路径绑定 × 同一父对象的点路径 setData。
 * 返回 [{ rule:5, kind, file, line, tag, component, prop, type, expr, setKeys }]
 */
function staticArrayPropScan(root) {
  root = root || XCX;
  const findings = [];
  const propCache = {};
  walk(root, '.wxml').forEach((wxml) => {
    const ownerBase = wxml.slice(0, -5);
    if (!fs.existsSync(ownerBase + '.js')) return;   // include 片段:由包含它的文件展开时一起看
    const src = fs.readFileSync(wxml, 'utf8');
    const using = usingComponents(root, ownerBase);
    if (!Object.keys(using).length) return;
    const js = jsClosure(ownerBase + '.js', path.resolve(root));
    parseWxml(src, wxml).forEach((n) => {
      const base = using[n.tag];
      if (!base) return;
      const props = propCache[base] || (propCache[base] = componentProps(base));
      Object.keys(n.attrs).forEach((a) => {
        const prop = kebabToCamel(a);
        if (props[prop] !== 'Array') return;
        const dm = DOTTED_PATH.exec(String(n.attrs[a]));
        if (!dm) return;
        const keys = dottedSetKeys(js, dm[1]);
        // 玩法组件(pages/playkit):分发器按 {{kit.x}} 往下传,而游玩页在别的文件里按 'playKit.kit.position' / 'playKit.kit.uploaded' …
        // 点路径改 kit 的子字段 —— 本文件看不到那条 setData,一样会把 Array 型属性重置成 [](守卫 sweep-1211 barter goals / offers)。不看 setData,直接报
        const kitPath = path.relative(root, wxml).split(path.sep).join('/').startsWith('pages/playkit/') || path.relative(root, base).split(path.sep).join('/').startsWith('pages/playkit/');
        if (!keys.length && !kitPath) return;
        findings.push({ rule: 5, kind: keys.length ? 'array-prop-dotted-path' : 'array-prop-kit-path', file: path.relative(root, n.file || wxml), line: n.line, tag: n.tag,
          component: path.relative(root, base), prop, type: 'Array', expr: String(n.attrs[a]), setKeys: keys.slice(0, 6) });
      });
    });
  });
  return findings;
}

function staticKey(f) { return f.file + '|' + f.tag + '|' + f.prop + '|' + f.expr; }

/* ===================== 静态:给运行时用的页面模型 ===================== */

/** 一个 wxml 文件 → 运行时要量的东西(只带选择器和少量标记,evaluate 参数要小) */
function fileModel(root, base) {
  let src;
  try { src = fs.readFileSync(base + '.wxml', 'utf8'); } catch (e) { return null; }
  const nodes = parseWxml(src, base + '.wxml');
  const using = usingComponents(root, base);
  const anchors = anchorClasses(base + '.wxss');
  const props = componentProps(base);
  const sel = (n) => { const c = classParts(n.attrs.class).stat; if (c.length) return '.' + c.join('.'); const id = n.attrs.id; return typeof id === 'string' && /^[A-Za-z_][\w-]*$/.test(id) ? '#' + id : ''; };
  const inScroll = (n) => { for (let p = n.parent; p >= 0; p = nodes[p].parent) if (/^(scroll-view|swiper|movable-area|picker-view)$/.test(nodes[p].tag)) return true; return false; };
  const btns = [];
  const texts = [];
  const marks = [];
  const groups = {};
  nodes.forEach((n, i) => {
    if (using[n.tag]) return;
    const s = sel(n);
    if (!s) return;
    const scroll = inScroll(n);
    if (isButton(n)) { const g = n.parent; (groups[g] = groups[g] || []).push(btns.length); btns.push({ s, g, scroll, line: n.line }); }
    else if (n.text && n.tag !== 'image') texts.push({ s, scroll, title: classParts(n.attrs.class).stat.some((c) => TITLE_CLASS.test(c)), line: n.line });
    const pc = n.parent >= 0 ? classParts(nodes[n.parent].attrs.class).stat : [];
    const anc = pc.find((c) => anchors.indexOf(c) >= 0);
    if (anc && !nodes.slice(0, i).some((x) => x.parent === n.parent && sel(x) && !using[x.tag])) marks.push({ a: '.' + pc.join('.'), c: s, line: n.line });
  });
  // 宿主:有静态或可解析 class / id 的自定义组件节点
  const hosts = [];
  nodes.forEach((n) => {
    const cbase = using[n.tag];
    if (!cbase) return;
    const cp = classParts(n.attrs.class);
    const id = typeof n.attrs.id === 'string' && /^[A-Za-z_][\w-]*$/.test(n.attrs.id) ? n.attrs.id : '';
    const idDyn = typeof n.attrs.id === 'string' && PLAIN_PATH.test(n.attrs.id) ? PLAIN_PATH.exec(n.attrs.id)[1] : '';
    const binds = {};
    Object.keys(n.attrs).forEach((a) => { if (/^(bind|catch|capture-|mut-bind|wx:|generic:|class$|id$|style$|slot$)/.test(a)) return; binds[kebabToCamel(a)] = n.attrs[a]; });
    let t = n;
    while (t.parent >= 0) t = nodes[t.parent];
    // 跨组件选择器的祖先:宿主所在的顶层节点;宿主自己就在顶层时用宿主自己的 id / 静态类(`#playKit >>> .x`)
    const tc = classParts(t.attrs.class).stat;
    const top = t === n ? (id ? '#' + id : (cp.stat.length ? '.' + cp.stat[0] : '')) : (tc.length ? '.' + tc[0] : (typeof t.attrs.id === 'string' && /^[A-Za-z_][\w-]*$/.test(t.attrs.id) ? '#' + t.attrs.id : ''));
    // 最近的有静态类的祖先(同一文件、非自定义组件):宿主没有 id / class 时,先 $$ 到它,再在它里面按标签找宿主
    let anc = '';
    for (let q = n.parent; q >= 0 && !anc; q = nodes[q].parent) { if (using[nodes[q].tag]) break; const c = classParts(nodes[q].attrs.class).stat; if (c.length) anc = '.' + c.join('.'); }
    hosts.push({ tag: n.tag, comp: path.relative(root, cbase), cls: cp.stat, clsDyn: cp.dyn, id, idDyn, binds, line: n.line, fors: n.fors.length, top, anc, cond: String(n.attrs['wx:if'] || n.attrs['wx:elif'] || '') });
  });
  // 规则 4:本组件里 wx:for 的节点(数渲染行)
  const rows = [];
  nodes.forEach((n) => { if (!n.attrs['wx:for'] || using[n.tag]) return; const s = sel(n); if (s) rows.push({ s, list: String(n.attrs['wx:for']) }); });
  const tops = [];
  nodes.forEach((n) => { if (n.parent < 0) { const c = classParts(n.attrs.class).stat; if (c.length && tops.indexOf('.' + c[0]) < 0) tops.push('.' + c[0]); } });
  return { file: path.relative(root, base), btns, groups: Object.values(groups).filter((g) => g.length > 1), texts, marks, hosts, rows, tops, props };
}

/** 页面路由 → { page: 模型, comps: { 组件相对路径: 模型 } }(usingComponents 递归) */
function pageModel(route, root) {
  root = root || XCX;
  const comps = {};
  const page = fileModel(root, path.join(root, route));
  if (!page) return null;
  // 组件里的节点经「页面顶层祖先 >>> 选择器」跨组件选:每个组件只挂在真正包着它宿主的那几个顶层节点下(全挂 = 每张图上万条查询)
  const tops = {};
  const addTop = (c, t) => { const l = tops[c] || (tops[c] = []); if (t && l.indexOf(t) < 0) l.push(t); return l; };
  page.hosts.forEach((h) => addTop(h.comp, h.top));
  const queue = Object.keys(tops);
  while (queue.length) {
    const c = queue.shift();
    if (!comps[c]) { const m = fileModel(root, path.join(root, c)); if (!m) continue; comps[c] = m; }
    comps[c].hosts.forEach((h) => {
      const before = (tops[h.comp] || []).length;
      addTop(h.comp, '');
      (tops[c] || []).forEach((t) => addTop(h.comp, t));
      if (!comps[h.comp] || tops[h.comp].length !== before) queue.push(h.comp);
    });
  }
  Object.keys(comps).forEach((c) => { comps[c].via = tops[c] || []; });   // via 为空 = 宿主没有可用的祖先选择器,规则 1–3 够不到(coverage 里列出)
  return { route, page, comps };
}
function usingComponentsList(root, base) { return Object.values(usingComponents(root, base)).map((b) => path.relative(root, b)); }

/* ===================== 纯规则(单测覆盖) ===================== */

const r1 = (n) => Math.round(n * 10) / 10;
const visible = (r) => r && r.width > 0.5 && r.height > 0.5 && (!r.style || (r.style.visibility !== 'hidden' && r.style.display !== 'none' && String(r.style.opacity) !== '0'));

/** 规则 1:同组按钮按行聚类,横向相邻的两两比高度 / 中线 */
function rowMismatches(rects, tol) {
  tol = tol === undefined ? 2 : tol;
  const vis = rects.filter(visible).slice().sort((a, b) => a.left - b.left);
  const out = [];
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const a = vis[i];
      const b = vis[j];
      // 同一行 = 横向并排(x 区间不相交、缝 ≤ 48px)且竖直中线差不到 1.5 个按钮高 —— #308 两颗按钮错开 30px 也算同一行(只要求竖直有重叠会漏掉它)
      const gap = b.left - (a.left + a.width);
      if (gap < -1 || gap > 48) continue;                             // 重叠(翻页卡叠放)或离得远
      if (Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) >= Math.max(a.height, b.height)) continue;   // 上下两行:竖直没重叠就不是同一行(#308 错开 24px、按钮高 49 仍重叠照报;lead 12-11 排序上下两行的 ▲▼ 被当成一行误报)
      const between = vis.some((c, k) => k !== i && k !== j && c.left >= a.left + a.width - 1 && c.left + c.width <= b.left + 1 && Math.abs((c.top + c.height / 2) - (a.top + a.height / 2)) < a.height);
      if (between) continue;
      const dh = Math.abs(a.height - b.height);
      const dc = Math.abs((a.top + a.height / 2) - (b.top + b.height / 2));
      if (dh > tol || dc > tol) out.push({ a: a.sel, b: b.sel, aBox: box(a), bBox: box(b), dHeight: r1(dh), dCentre: r1(dc), gap: r1(gap) });
      break;   // 只比紧挨着的右邻
    }
  }
  return out;
}
function box(r) { return { left: r1(r.left), top: r1(r.top), width: r1(r.width), height: r1(r.height) }; }

/** 规则 2:出屏 / 压状态栏或胶囊 / 压 Home 条 */
function chromeHits(r, chrome) {
  if (!visible(r)) return [];
  const out = [];
  const W = chrome.width;
  const H = chrome.height;
  const right = r.left + r.width;
  const bottom = r.top + r.height;
  if (right <= 0 || bottom <= 0 || r.left >= W || r.top >= H) return [];   // 整个在屏外 = 不可见(翻页卡、收起的抽屉)
  const out1 = { left: r1(Math.max(0, -r.left)), right: r1(Math.max(0, right - W)), top: r1(Math.max(0, -r.top)), bottom: r1(Math.max(0, bottom - H)) };
  if (out1.left > 1 || out1.right > 1 || out1.top > 1 || out1.bottom > 1) out.push({ kind: 'off-viewport', outside: out1 });
  const cap = chrome.capsule;
  if (cap && cap.width) {
    const pad = 4;
    const ix = Math.min(right, cap.left + cap.width + pad) - Math.max(r.left, cap.left - pad);
    const iy = Math.min(bottom, cap.top + cap.height + pad) - Math.max(r.top, cap.top - pad);
    if (ix > 1 && iy > 1) out.push({ kind: 'nav-overlap', area: 'capsule', overlap: { x: r1(ix), y: r1(iy) }, capsule: box(cap) });
  }
  // 顶栏那一行的控件(返回钮的 44px 点按区)按胶囊中线居中,点按区上沿天然比胶囊高出几 px;只要中线对齐胶囊、
  // 高度不超过 48px,压到状态栏下沿的那几 px 是透明点按区,不是画出来的东西(cy-back.wxss .cyb--at margin-top:-44rpx)
  const capMid = cap && cap.height ? cap.top + cap.height / 2 : null;
  const onNavRow = capMid !== null && Math.abs(r.top + r.height / 2 - capMid) <= 2 && r.height <= 48;
  if (chrome.statusBar > 0 && !onNavRow && r.top < chrome.statusBar - 1 && r.top > -r.height) out.push({ kind: 'nav-overlap', area: 'status-bar', overlap: { y: r1(chrome.statusBar - Math.max(0, r.top)) }, statusBar: chrome.statusBar });
  if (chrome.homeTop > 0 && chrome.homeTop < H && bottom > chrome.homeTop + 1) out.push({ kind: 'home-band', overlap: { y: r1(Math.min(bottom, H) - chrome.homeTop) }, homeBandTop: r1(chrome.homeTop) });
  return out;
}

/** 规则 2 marker-sunk:锚点(0×0)上的标记往锚点以下沉了多少 */
function markerSunk(anchor, child) {
  if (!anchor || !visible(child)) return null;
  if (child.height > 96 || child.width > 200) return null;   // 锚点下挂的是整块平面(.m3__cam > .m3__plane),不是立着的标记
  const sunk = (child.top + child.height) - anchor.top;
  const lim = Math.max(2, child.height * 0.25);
  return sunk > lim ? { sunk: r1(sunk), limit: r1(lim), anchor: { left: r1(anchor.left), top: r1(anchor.top) }, box: box(child) } : null;
}

/** 规则 3 的兜底估宽:automator 拿不到 scrollWidth 时按字形估(CJK / 全角 1em,大写与数字 .62em,小写 .52em,空格 .3em)+ 字距 */
function textWidth(text, fontSize, letterSpacing) {
  const fs0 = parseFloat(fontSize) || 14;
  const ls = parseFloat(letterSpacing) || 0;
  let w = 0;
  for (const ch of String(text || '')) {
    const c = ch.codePointAt(0);
    w += (c > 0x2e80 ? 1 : /[A-Z0-9]/.test(ch) ? 0.62 : ch === ' ' ? 0.3 : 0.52) * fs0 + ls;
  }
  return w;
}

/** 规则 3 */
function textClip(r) {
  if (!visible(r) || !r.style) return null;
  const st = r.style;
  const hidden = /hidden|clip/.test(String(st.overflow || '') + ' ' + String(st['overflow-x'] || '') + ' ' + String(st['overflow-y'] || ''));
  if (!hidden) return null;
  const clamp = parseInt(st['-webkit-line-clamp'], 10);
  const w = r.width;
  if (typeof r.scrollWidth === 'number' && r.scrollWidth > 0) {
    if (r.scrollWidth > w + 1.5) return { scrollWidth: r1(r.scrollWidth), clientWidth: r1(w), ellipsis: st['text-overflow'] === 'ellipsis', axis: 'x', method: 'scrollWidth' };
    if (clamp > 0 && typeof r.scrollHeight === 'number' && r.scrollHeight > r.height + 1.5) return { scrollHeight: r1(r.scrollHeight), clientHeight: r1(r.height), lineClamp: clamp, axis: 'y', method: 'scrollWidth' };
    return null;
  }
  if (typeof r.text !== 'string' || !r.text.trim()) return { unmeasured: true };
  const est = textWidth(r.text.trim(), st['font-size'], st['letter-spacing']);
  const oneLine = /nowrap|pre/.test(String(st['white-space'] || '')) || st['text-overflow'] === 'ellipsis';
  if (oneLine && !(clamp > 1) && est > w * 1.06 + 2) return { estWidth: r1(est), clientWidth: r1(w), ellipsis: st['text-overflow'] === 'ellipsis', axis: 'x', method: 'estimate', text: r.text.trim().slice(0, 40) };
  if (clamp > 0 && Math.ceil(est / Math.max(1, w) - 0.06) > clamp) return { estLines: Math.ceil(est / Math.max(1, w)), lineClamp: clamp, axis: 'y', method: 'estimate', text: r.text.trim().slice(0, 40) };
  return null;
}

/** 规则 4:开着的弹窗 / 列表,页面数组非空 → 组件属性为空或 0 行 */
function emptyOpen(e) {
  if (!e.open || !(e.srcLen > 0)) return null;
  if (e.propLen === 0) return { why: 'property is empty while the page array is not', srcLen: e.srcLen, propLen: 0, rows: e.rows };
  if (e.rows === 0) return { why: 'no rows rendered while the array is not empty', srcLen: e.srcLen, propLen: e.propLen, rows: 0 };
  return null;
}

/** 规则 6:两张 PNG 在区域里不同像素的占比 */
function pngDiff(fa, fb, region, opts) {
  const { readPng } = require('./lib/png.js');
  const a = readPng(fa);
  const b = readPng(fb);
  if (a.width !== b.width || a.height !== b.height) return { ratio: 1, note: 'size differs ' + a.width + 'x' + a.height + ' vs ' + b.width + 'x' + b.height };
  const k = (opts && opts.scale) || 1;
  const x0 = Math.max(0, Math.floor((region ? region.left : 0) * k));
  const y0 = Math.max(0, Math.floor((region ? region.top : 0) * k));
  const x1 = Math.min(a.width, Math.ceil(region ? (region.left + region.width) * k : a.width));
  const y1 = Math.min(a.height, Math.ceil(region ? (region.top + region.height) * k : a.height));
  const th = (opts && opts.channel) || 24;
  let diff = 0;
  let total = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const pa = a.px(x, y);
      const pb = b.px(x, y);
      total++;
      if (Math.abs(pa[0] - pb[0]) > th || Math.abs(pa[1] - pb[1]) > th || Math.abs(pa[2] - pb[2]) > th) diff++;
    }
  }
  return { ratio: total ? diff / total : 0, pixels: total, region: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/** 规则 7:第 0、1 帧的弹窗采样一样 = 第 0 帧就是终态 */
function sameSample(a, b) {
  if (!a || !b) return false;
  const near = (x, y) => Math.abs(x - y) <= 0.5;
  return near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height) && String(a.transform) === String(b.transform) && String(a.opacity) === String(b.opacity);
}
function popNoMotion(f0, f1, scale) {
  if (!(scale > 1)) return [];
  const out = [];
  (f0 || []).forEach((a) => {
    if (!visible(a)) return;
    const b = (f1 || []).find((x) => x.sel === a.sel && x.i === a.i);
    if (b && sameSample(a, b)) out.push({ sel: a.sel, frame0: sampleBox(a), frame1: sampleBox(b) });
  });
  return out;
}
function sampleBox(s) { return Object.assign(box(s), { transform: s.transform, opacity: s.opacity }); }

function ignoreList(env) {
  return String(env || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const m = /^\/(.*)\/([a-z]*)$/.exec(s); return m ? new RegExp(m[1], m[2]) : s; });
}
function ignored(issue, list) {
  const hay = [issue.selector, issue.a, issue.b, issue.kind].filter(Boolean).join(' ');
  return list.some((x) => (x instanceof RegExp ? x.test(hay) : hay.indexOf(x) >= 0));
}


/* ===================== 运行时(automator) =====================
 * DevTools 实测(#310 第一版):逻辑层一次塞 3000 条 SelectorQuery 不回;evaluate 返回值里只要有一个结构化克隆不了的东西,
 * automator 的 Connection.onMessage 直接抛「An object could not be cloned」把整轮拍摄带崩。所以:
 *   · 元素一律走 automator:scope.$$(选择器) → element.size() / offset() / style() / text();组件内部走组件元素自己的 $$,组件 data 只按键 element.data(key) 读
 *   · 每个 mp.evaluate 都在小程序里先 JSON.stringify,只回字符串(evalJSON)
 *   · 宿主没有 class / id 的组件(玩法分发器里的 <cy-playkit-accusation> 等):$$(标签名),再在最近有类的祖先元素里 $$ / $(标签名)(reachHost)
 *     小批量查询(每批 ≤ 80 条、各自超时),仍只回字符串
 *   · 一张图一个元素都没量到 = 守卫失败(GUARD FAIL,harness 退出码 1),不当成「0 issues」通过 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOX_KEYS = ['display', 'visibility', 'opacity'];
const TEXT_KEYS = BOX_KEYS.concat(['overflow', 'overflow-x', 'overflow-y', 'text-overflow', 'white-space', '-webkit-line-clamp', 'font-size', 'letter-spacing']);
const MAX_PER_SEL = Number(process.env.GUARD_MAX_PER_SEL || 40);   // 同一选择器最多量几个(列表行 / 格子不用量满 40 个也能看出对不齐)
const DATA_GAP_MS = Number(process.env.GUARD_DATA_GAP_MS || 150);   // 两次 element.data(key) 之间的间隔(lead 实测 ~150ms 稳)

/** 有并发上限地跑一批异步任务;单个任务出错记 { error } 不中断 */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const k = next++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: String((e && e.message) || e) }; } } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
  return out;
}
/* 超时赢了以后,原来那个 automator 调用晚到的 reject(DevTools「An object could not be cloned」之类)不能变成未处理的 rejection
 * —— lead 12-10 实跑:GUARD 行打完,整轮跟着「FAIL Error: Uncaught Error: An object could not be cloned」退出。这里先接住再比赛,计时器也清掉。 */
function withTimeout(p, ms, what) {
  let t = null;
  const guarded = Promise.resolve(p).then((v) => ({ v }), (e) => ({ e }));
  return Promise.race([guarded, new Promise((res) => { t = setTimeout(() => res({ e: new Error((what || 'call') + ' timed out after ' + ms + 'ms') }), ms); })])
    .then((r) => { clearTimeout(t); if (r.e) throw new Error((what ? what + ': ' : '') + String((r.e && r.e.message) || r.e)); return r.v; });
}
/**
 * 组件 data 只按键读,一个键一次调用,各自 fail-soft。
 * ★ 绝不调不带参数的 element.data():它把组件整包 data 克隆回来,某些组件 data 里有不可克隆的值,DevTools 回错误包,
 *   automator 的 Connection.onMessage 直接抛成未捕获异常(不经过任何 promise,withTimeout 接不住),整轮退出
 *   (lead 12-10 在 DevTools 里定位:只把这一处换成 Promise.resolve({}),同一轮 900 个盒子、干净退出)。
 */
/* ★ 也不能并发:lead 12-10 在 DevTools 里逐个试过 —— title / body / acts / reducedMotion 单读都没事,同一元素上 4 路并发
 *   (或晚于超时才回来的)element.data() 回包照样把整轮带崩;改成一次一个、间隔约 150ms 就干净退出。
 *   所以 data 读取全局串行(跨元素也不并发),每次都接住;超时那次的原调用由 withTimeout 接着,不会变成未处理。盒子测量照旧并发。 */
let dataChain = Promise.resolve();
function serialData(el, k, gap) {
  const run = dataChain.then(async () => {
    const v = await withTimeout(el.data(k), 3000, 'data(' + k + ')').catch((e) => ({ __err: String((e && e.message) || e) }));
    if (gap > 0) await sleep(gap);
    return v;
  });
  dataChain = run.then(() => undefined, () => undefined);
  return run;
}
async function readKeys(el, keys, gap) {
  const out = {};
  const uniq = Array.from(new Set(keys.filter((k) => typeof k === 'string' && /^[A-Za-z_$][\w$]*$/.test(k))));
  for (const k of uniq) {
    const v = await serialData(el, k, gap === undefined ? DATA_GAP_MS : gap);
    if (!(v && typeof v === 'object' && !Array.isArray(v) && typeof v.__err === 'string')) out[k] = v;
  }
  return out;
}
const rootOf = (expr) => { const m = PLAIN_PATH.exec(String(expr || '')); return m ? m[1].split(/[.[]/)[0] : (/^[A-Za-z_$][\w$]*/.exec(String(expr || '')) || [''])[0]; };
const OPEN_KEYS = ['show', 'visible', 'open'];

/** 页面 data:在小程序里 JSON.stringify 后带回(page.data() 整包克隆,遇到不可克隆值会让 DevTools 报 could not be cloned) */
function pageDataInPage() { const p = getCurrentPages().slice(-1)[0]; try { return JSON.stringify(p ? p.data : {}); } catch (e) { return JSON.stringify({}); } }

/** evaluate 的函数必须返回 JSON 字符串;这里解析回来(不是字符串 = 写错了,直接报) */
async function evalJSON(mp, fn, ...args) {
  const s = await withTimeout(mp.evaluate(fn, ...args), 8000, 'evaluate');
  if (typeof s !== 'string') throw new Error('guard evaluate returned ' + typeof s + ' (must be a JSON string)');
  return JSON.parse(s);
}

/** 屏幕与系统栏(逻辑层,回 JSON 字符串) */
function chromeInPage() {
  const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  let cap = null;
  try { cap = wx.getMenuButtonBoundingClientRect(); } catch (e) { cap = null; }
  const sh = w.screenHeight || w.windowHeight;
  const safe = w.safeArea || null;
  return JSON.stringify({ width: w.windowWidth, height: w.windowHeight, statusBar: w.statusBarHeight || 0,
    capsule: cap ? { left: cap.left, top: cap.top, width: cap.width, height: cap.height } : null,
    homeTop: safe && safe.bottom && safe.bottom < sh ? safe.bottom - (sh - w.windowHeight) : 0 });
}

function takeQueryInPage(key) { const q = getApp().__guardQ || {}; const v = q[key] || ''; if (v) delete q[key]; return JSON.stringify(v); }

/** 规则 7 用:弹窗盒子 + transform / opacity(逻辑层 SelectorQuery,与 probeGeom 同法,回 JSON 字符串) */
function popsInPage(key, sels) {
  const app = getApp();
  app.__guardQ = app.__guardQ || {};
  app.__guardQ[key] = '';
  const p = getCurrentPages().slice(-1)[0];
  const look = String(p.data.lookClass || '').split(/\s+/).filter(Boolean)[0];
  const list = [];
  sels.forEach((s) => { if (s.indexOf('{look}') >= 0 && !look) return; list.push(s.replace('{look}', '.' + look)); });
  const q = wx.createSelectorQuery();
  list.forEach((s) => q.selectAll(s).fields({ rect: true, size: true, computedStyle: ['transform', 'opacity', 'visibility', 'display'] }));
  q.exec((res) => {
    const out = [];
    (res || []).forEach((l, i) => (l || []).forEach((r, n) => { if (r) out.push({ sel: list[i], i: n, left: +r.left || 0, top: +r.top || 0, width: +r.width || 0, height: +r.height || 0, transform: String(r.transform || ''), opacity: String(r.opacity || ''), style: { opacity: String(r.opacity || ''), visibility: String(r.visibility || ''), display: String(r.display || '') } }); }));
    app.__guardQ[key] = JSON.stringify(out);
  });
  return JSON.stringify({ started: list.length });
}

async function takeQuery(mp, key, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 3000)) {
    const v = await evalJSON(mp, takeQueryInPage, key);
    if (v) return JSON.parse(v);
    await sleep(100);
  }
  return null;
}

/** 数据路径 {{a.b[0].c}} → 值;不是纯路径返回 undefined */
function getPath(data, expr) {
  const m = PLAIN_PATH.exec(String(expr));
  if (!m) return undefined;
  return m[1].replace(/\[(\d+)\]/g, '.$1').split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);
}
const lenOf = (v) => (Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).filter((k) => /^\d+$/.test(k)).length : -1));

/** 一个元素 → 盒子 + 样式(+ 文字);offset 是文档坐标,减页面 scrollTop 成视口坐标 */
async function measure(el, kind, scrollTop) {
  const keys = kind === 'text' ? TEXT_KEYS : BOX_KEYS;
  const [size, off, ...vals] = await Promise.all([el.size(), el.offset()].concat(keys.map((k) => el.style(k))));
  const style = {};
  keys.forEach((k, i) => { style[k] = vals[i]; });
  const r = { left: Number(off.left), top: Number(off.top) - (Number(scrollTop) || 0), width: Number(size.width), height: Number(size.height), style };
  if (kind === 'text' && visible(r) && /hidden|clip/.test([style.overflow, style['overflow-x'], style['overflow-y']].join(' '))) {
    const [sw, txt] = await Promise.all([
      typeof el.property === 'function' ? Promise.resolve().then(() => el.property('scrollWidth')).catch(() => undefined) : undefined,
      typeof el.text === 'function' ? Promise.resolve().then(() => el.text()).catch(() => '') : '',
    ]);
    if (typeof sw === 'number') r.scrollWidth = sw;
    r.text = String(txt || '');
  }
  return r;
}

/** 宿主节点的选择器:#id / 解析得到的 #id / 静态类 / 解析得到的类;都没有 = 标签名(glass-easel 下多半选不到,另记) */
function hostSelector(h, ownerData) {
  if (h.id) return { sel: '#' + h.id, how: 'id' };
  if (h.idDyn) { const v = getPath(ownerData, '{{' + h.idDyn + '}}'); if (typeof v === 'string' && /^[A-Za-z_][\w-]*$/.test(v)) return { sel: '#' + v, how: 'id' }; }
  const dyn = h.clsDyn.map((d) => getPath(ownerData, '{{' + d + '}}')).filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim().split(/\s+/)[0]).filter((c) => /^-?[A-Za-z_][\w-]*$/.test(c));
  const cls = h.cls.concat(dyn);
  if (cls.length) return { sel: '.' + cls.join('.'), how: 'class' };
  // lead 12-11 DevTools 实测:automator 里自定义组件的「标签」是组件路径(pages/playkit/components/playkit/index),不是 cy-playkit;
  //   路径里的 / 要转义成 \/ 才能当选择器用。用标签名永远选不到 → 没 id / class 的宿主(故事流里的 cy-playkit)一个都量不到。
  return { sel: compSel(h.comp), how: 'tag' };
}
const compSel = (comp) => String(comp || '').replace(/\\/g, '/').replace(/\.(js|json|wxml)$/, '').replace(/\//g, '\\/');

/**
 * 算一条 WXML 绑定表达式({{!(playKit.show && !playKit.pop)}}、{{kit.type === 'accusation'}})在给定数据上是真是假。
 * 只认本仓 WXML 里的简单表达式(标识符、. [ ] ( )、! && || === !== == != < > ? :、数字和引号字符串);
 * 算不出(用到数据里没有的标识符、函数调用、wxs)返回 undefined = 判不了。数据是 JSON,表达式来自本仓源码,只在开发机上跑。
 */
const EXPR_OK = /^[\w$.\s!&|=<>?:()[\]'"+\-*%,]*$/;
function evalExpr(raw, data) {
  const m = /^\{\{([\s\S]*)\}\}$/.exec(String(raw || '').trim());
  if (!m) return undefined;
  const expr = m[1].trim();
  if (!expr || !EXPR_OK.test(expr) || /[a-zA-Z_$][\w$]*\s*\(/.test(expr) || /=>|\b(function|new|this|constructor|__proto__|prototype|eval|require|process|global)\b/.test(expr)) return undefined;
  const ids = exprRoots(expr);
  const d = data || {};
  if (ids.some((k) => !(k in d))) return undefined;
  try { return !!Function.apply(null, ids.concat(['"use strict"; return (' + expr + ');'])).apply(null, ids.map((k) => d[k])); } catch (e) { return undefined; }
}
/** 表达式里的根标识符(不含 . 后面的属性名、字符串里的字、关键字) */
function exprRoots(expr) {
  const noStr = String(expr).replace(/'[^']*'|"[^"]*"/g, ' ');
  const out = [];
  const re = /(^|[^\w$.])([A-Za-z_$][\w$]*)/g;
  let m;
  while ((m = re.exec(noStr))) { const k = m[2]; if (!/^(true|false|null|undefined|typeof|in|NaN|Infinity)$/.test(k) && out.indexOf(k) < 0) out.push(k); }
  return out;
}

/**
 * 这个宿主此刻是否开着:show / visible / open 绑定在所属数据里为真;没有开关绑定时看简单的 wx:if 路径。
 * 判不了(三元、比较式、wx:else)一律当「不确定」= false —— 只记 unreached,不判覆盖失败,免得全屏没渲染的宿主都算进来。
 */
function hostOpen(h, data) {
  const truthy = (raw) => { if (raw === true || raw === 'true') return true; return evalExpr(raw, data) === true; };
  const flag = OPEN_KEYS.find((k) => h.binds[k] !== undefined);
  if (flag && !truthy(h.binds[flag])) return false;
  if (h.cond) return truthy(h.cond);   // 还挂着 wx:if 的:条件也得为真(<proto-sheet wx:if="{{cast.card.show}}" show> 这种)
  return !!flag;
}

/**
 * 找宿主的组件元素,一律走 automator(lead 12-10 DevTools 实测:逻辑层 `>>>` SelectorQuery 兜底一批都不回,已删):
 *   1 #id / 类(含按 data 解析的类)→ scope.$$
 *   2 没有 id / class:scope.$$(标签名) → 最近有类的祖先 scope.$$(祖先) 再 祖先元素.$$(标签名) / .$(标签名)
 * 每一步试了什么、选到几个记在 tries,够不到时写进 guard.json(shots[].unreachedVisible)。
 */
async function reachHost(scope, h, hs) {
  const tries = [];
  const q = async (el, sel, one) => {
    let r = [];
    try { r = one ? [await withTimeout(el.$(sel), 4000, '$ ' + sel)].filter(Boolean) : ((await withTimeout(el.$$(sel), 5000, '$$ ' + sel)) || []); } catch (e) { tries.push({ sel, error: String((e && e.message) || e).slice(0, 120) }); return []; }
    tries.push({ sel: (one ? '$ ' : '$$ ') + sel, n: r.length });
    return r;
  };
  let insts = await q(scope, hs.sel);
  let ancVisible = false;
  if (!insts.length && hs.how === 'tag' && h.anc) {
    const ancs = (await q(scope, h.anc)).slice(0, 8);
    for (const a of ancs) {
      let z = null;
      try { z = await withTimeout(a.size(), 3000, 'size ' + h.anc); } catch (e) { z = null; }
      if (z && z.width > 0 && z.height > 0) ancVisible = true;
      let got = await q(a, compSel(h.comp));
      if (!got.length) got = await q(a, compSel(h.comp), true);
      insts = insts.concat(got);
    }
  }
  return { insts, tries, ancVisible };
}

/**
 * 一张图的采集(automator):页面 → 宿主 → 组件 → 宿主 … 逐层 $$,量按钮 / 文字 / 锚点标记,读组件 data 查规则 4。
 * 返回 { found:[{kind,file,item,sel,via,...rect}], opens:[...], unreached:{comp:n}, reached:[file], errors:[...] }
 */
async function collect(mp, model, opts) {
  opts = opts || {};
  const conc = opts.concurrency || 12;
  const page = await mp.currentPage();
  let pageData = {};
  try { pageData = await evalJSON(mp, pageDataInPage); } catch (e) { pageData = {}; }
  let scrollTop = 0;
  try { scrollTop = Number(await withTimeout(page.scrollTop(), 3000, 'page.scrollTop')) || 0; } catch (e) { scrollTop = 0; }
  const out = { found: [], opens: [], unreached: {}, unreachedVisible: [], reached: [model.page.file], errors: [], scrollTop, look: String((pageData && pageData.lookClass) || '') };
  const reached = new Set(out.reached);

  async function scan(scope, m, data, depth) {
    // 本作用域里要量的选择器
    const jobs = [];
    m.btns.forEach((b, i) => jobs.push({ kind: 'btn', item: i, sel: b.s }));
    m.texts.forEach((t, i) => jobs.push({ kind: 'text', item: i, sel: t.s }));
    m.marks.forEach((k, i) => { jobs.push({ kind: 'anchor', item: i, sel: k.a }); jobs.push({ kind: 'mark', item: i, sel: k.a + ' > ' + k.c }); });
    const lists = await pool(jobs, conc, (j) => withTimeout(scope.$$(j.sel), 5000, '$$ ' + j.sel));
    const els = [];
    lists.forEach((l, k) => { if (Array.isArray(l)) l.slice(0, MAX_PER_SEL).forEach((el, n) => els.push({ j: jobs[k], el, n })); else if (l && l.error) out.errors.push(jobs[k].sel + ': ' + l.error); });
    const rects = await pool(els, conc, (x) => withTimeout(measure(x.el, x.j.kind === 'text' ? 'text' : 'box', scrollTop), 6000, 'measure ' + x.j.sel));
    rects.forEach((r, k) => { if (r && !r.error) out.found.push(Object.assign({ kind: els[k].j.kind, file: m.file, item: els[k].j.item, sel: els[k].j.sel, n: els[k].n, via: 'automator' }, r)); });
    if (depth > 6) return;
    // 组件:宿主 → 组件元素 → data() / 行数 → 递归
    for (const h of m.hosts) {
      const cm = model.comps[h.comp];
      // 速度(lead 12-11 实测每张 ~7 分钟):组件里没有要量的按钮 / 文字 / 标记 / 列表行、也不再挂别的宿主(cy-icon 一页上百个)= 不进去
      if (!cm || !(cm.btns.length || cm.texts.length || cm.marks.length || cm.rows.length || cm.hosts.length)) continue;
      // 开关明确为假的宿主(没打开的弹窗 / 抽屉)不进去:规则 4 只看开着的,没渲染的也量不到
      { const fk = OPEN_KEYS.find((k) => h.binds[k] !== undefined); const raw = fk ? h.binds[fk] : undefined;
        if (fk && (raw === false || raw === 'false' || evalExpr(raw, data) === false)) continue; }   // 只跳确定为假的;算不出来的照样进去
      const hs = hostSelector(h, data);
      const { insts, tries, ancVisible } = await reachHost(scope, h, hs);
      if (!insts.length) {
        if (hs.how === 'tag') {
          out.unreached[h.comp] = (out.unreached[h.comp] || 0) + 1;
          // 祖先在屏上、组件里又有要量的东西,却够不到宿主 = 覆盖失败(不是「0 issues」)
          if (ancVisible && hostOpen(h, data) && cm && (cm.btns.length || cm.texts.length || cm.marks.length || cm.rows.length)) out.unreachedVisible.push({ host: h.tag, comp: h.comp, file: m.file, line: h.line, tries });
        }
        continue;
      }
      // 只读要用的键:开关键、绑定的属性(规则 4 / 挑实例)、往下一层宿主解析 id / class / 数据源要用的根键
      //   绑定值在宿主一侧是对象的(origin / card / layout …)不读:挑实例用不上,规则 4 也只看数组
      const scalarOrList = (v) => v === null || ['string', 'number', 'boolean'].indexOf(typeof v) >= 0 || lenOf(v) >= 0 && (Array.isArray(v) || Object.keys(v).every((x) => /^\d+$/.test(x)));
      const keys = OPEN_KEYS.filter((k) => h.binds[k] !== undefined);
      Object.keys(h.binds).forEach((k) => { const raw = h.binds[k]; const v = typeof raw === 'string' && /\{\{/.test(raw) ? getPath(data, raw) : raw; if (v !== undefined && scalarOrList(v)) keys.push(k); });
      if (cm) cm.hosts.forEach((ch) => {
        if (ch.idDyn) keys.push(rootOf(ch.idDyn));
        ch.clsDyn.forEach((d) => keys.push(rootOf(d)));
        if (OPEN_KEYS.some((k) => ch.binds[k] !== undefined)) Object.keys(ch.binds).forEach((k) => { const r = rootOf(ch.binds[k]); if (r) keys.push(r); });   // 下一层开着的弹窗:规则 4 的数据源
        OPEN_KEYS.forEach((k) => { if (typeof ch.binds[k] === 'string') exprRoots(ch.binds[k].replace(/^\{\{|\}\}$/g, '')).forEach((r) => keys.push(r)); });   // 判断下一层宿主开没开(hostOpen)要的根键
        if (ch.cond) exprRoots(ch.cond.replace(/^\{\{|\}\}$/g, '')).forEach((r) => keys.push(r));
      });
      const datas = await pool(insts.slice(0, 12), 1, (el) => readKeys(el, keys));   // 跨实例也串行(见 serialData)
      let pick = insts.slice(0, 12).map((el, i) => ({ el, d: datas[i] && !datas[i].error ? datas[i] : {} }));
      // 同一选择器选到多个实例(class="{{lookClass}}" 的几个弹窗):按宿主上能解析的标量属性挑对应的那个
      if (pick.length > 1 && !h.fors) {
        const score = (d) => Object.keys(h.binds).reduce((sc, k) => { const raw = h.binds[k]; const v = typeof raw === 'string' && /\{\{/.test(raw) ? getPath(data, raw) : raw; if (v === undefined || (v && typeof v === 'object')) return sc; return sc + (String(d[k]) === String(v) ? 1 : 0); }, 0);
        const best = Math.max.apply(null, pick.map((x) => score(x.d)));
        pick = pick.filter((x) => score(x.d) === best).slice(0, 1);
      }
      for (const { el, d } of pick) {
        reached.add(h.comp);
        const flag = ['show', 'visible', 'open'].find((k) => h.binds[k] !== undefined);
        if (flag && d[flag] === true && cm && !h.fors) {
          for (const k of Object.keys(h.binds)) {
            const sl = lenOf(getPath(data, h.binds[k]));
            if (!(sl > 0)) continue;
            const rowSels = cm.rows.filter((r) => { const ids = String(r.list).match(/[A-Za-z_$][\w$]*/g) || []; return ids.indexOf(k) >= 0 || ids.indexOf('_' + k) >= 0; }).map((r) => r.s);
            let rows = null;
            if (rowSels.length) {
              const found = await pool(rowSels, 4, (s) => withTimeout(el.$$(s), 4000, hs.sel + ' $$ ' + s));
              const rowEls = [].concat.apply([], found.filter(Array.isArray));
              const sizes = await pool(rowEls.slice(0, 60), conc, (re) => withTimeout(re.size(), 4000, 'row.size'));
              rows = sizes.filter((z) => z && z.width > 0 && z.height > 0).length;
            }
            out.opens.push({ comp: h.comp, host: hs.sel, prop: k, src: String(h.binds[k]), srcLen: sl, propLen: lenOf(d[k]), rows });
          }
        }
        if (cm) await scan(el, cm, d, depth + 1);
      }
    }
  }

  await scan(page, model.page, pageData || {}, 0);
  out.reached = Array.from(reached);

  return out;
}

/** 弹窗选择器:_shot_states.js 的 GEOM_TARGETS(kind pop)+ proto-pop 本体 */
function popSelectors() {
  let t = [];
  try { t = require('./_shot_states.js').GEOM_TARGETS || []; } catch (e) { t = []; }
  const out = ['.play >>> .pp'];
  t.filter((x) => x.kind === 'pop').forEach((x) => x.sel.forEach((s) => { if (out.indexOf(s) < 0) out.push(s); }));
  return out;
}

/** 规则 6 的反馈区:verdict / 指认确认 / 判错行的盒子(probeGeom 的 geom 里取);没有就整屏去掉顶栏 */
const FEEDBACK_KEYS = ['verdict', 'accusation-confirm', 'kit-start'];
function feedbackRegion(geomA, geomB, chrome) {
  const rects = [].concat(geomA || [], geomB || []).filter((g) => g && FEEDBACK_KEYS.indexOf(g.key) >= 0 && g.width > 0);
  if (rects.length) {
    const l = Math.min.apply(null, rects.map((r) => r.left));
    const t = Math.min.apply(null, rects.map((r) => r.top));
    const R = Math.max.apply(null, rects.map((r) => r.left + r.width));
    const B = Math.max.apply(null, rects.map((r) => r.top + r.height));
    return { left: l, top: t, width: R - l, height: B - t, from: 'geom' };
  }
  const top = chrome && chrome.capsule ? chrome.capsule.top + chrome.capsule.height + 4 : 0;
  return chrome ? { left: 0, top, width: chrome.width, height: chrome.height - top, from: 'screen' } : null;
}

/** 采集结果 → issues(纯函数,单测直接喂) */
function evaluateShot(model, g, chrome, base, tol) {
  const issues = [];
  const byFile = (f) => (f === model.page.file ? model.page : model.comps[f]);
  // 1
  const groups = {};
  g.found.filter((x) => x.kind === 'btn').forEach((x) => {
    const m = byFile(x.file);
    const gi = m.groups.findIndex((grp) => grp.indexOf(x.item) >= 0);
    if (gi < 0) return;
    const k = x.file + '#' + gi;
    (groups[k] = groups[k] || []).push(Object.assign({}, x, { sel: m.btns[x.item].s }));
  });
  Object.keys(groups).forEach((k) => {
    const seen = {};
    const uniq = groups[k].filter((r) => { const key = r.left + '|' + r.top + '|' + r.width + '|' + r.height; if (seen[key]) return false; seen[key] = 1; return true; });
    rowMismatches(uniq, tol).forEach((r) => issues.push(Object.assign({ rule: 1, kind: 'row-mismatch', selector: r.a + ' | ' + r.b, file: k.split('#')[0] }, base, r)));
  });
  // 2
  g.found.filter((x) => x.kind === 'btn' || x.kind === 'text').forEach((x) => {
    const m = byFile(x.file);
    const item = x.kind === 'btn' ? m.btns[x.item] : m.texts[x.item];
    if (!item || item.scroll) return;
    chromeHits(x, chrome).forEach((h) => issues.push(Object.assign({ rule: 2, selector: item.s, file: x.file, line: item.line, box: box(x) }, base, h)));
  });
  const anchors = {};
  const marks = {};
  g.found.filter((x) => x.kind === 'anchor').forEach((x) => { const k = x.file + '#' + x.item; (anchors[k] = anchors[k] || []).push(x); });
  g.found.filter((x) => x.kind === 'mark').forEach((x) => { const k = x.file + '#' + x.item; (marks[k] = marks[k] || []).push(x); });
  Object.keys(marks).forEach((k) => {
    const as = (anchors[k] || []).slice().sort((a, b) => a.n - b.n);
    const cs = marks[k].slice().sort((a, b) => a.n - b.n);
    const mk = byFile(k.split('#')[0]).marks[Number(k.split('#')[1])];
    const dist = (p, c) => Math.abs(p.left - (c.left + c.width / 2)) + Math.abs(p.top - (c.top + c.height));
    cs.forEach((c, i) => {
      const a = as.length === cs.length ? as[i] : as.slice().sort((p, q) => dist(p, c) - dist(q, c))[0];
      const s = markerSunk(a, c);
      if (s) issues.push(Object.assign({ rule: 2, kind: 'marker-sunk', selector: mk.a + ' > ' + mk.c, file: k.split('#')[0], line: mk.line, index: i }, base, s));
    });
  });
  // 3
  let unmeasured = 0;
  g.found.filter((x) => x.kind === 'text').forEach((x) => {
    const t = byFile(x.file).texts[x.item];
    const c = textClip(x);
    if (!c) return;
    if (c.unmeasured) { unmeasured++; return; }
    issues.push(Object.assign({ rule: 3, kind: t.title ? 'title-truncated' : 'text-clipped', selector: t.s, file: x.file, line: t.line, box: box(x) }, base, c));
  });
  // 4
  (g.opens || []).forEach((o) => {
    const e = emptyOpen({ open: true, srcLen: o.srcLen, propLen: o.propLen, rows: o.rows });
    if (e) issues.push(Object.assign({ rule: 4, kind: 'open-empty-list', selector: o.host + '[' + o.prop + ']', component: o.comp, source: o.src }, base, e));
  });
  // 同一元素被两条路径量到(页面层 + 组件层)会出两条一样的问题:按规则 + 选择器 + 盒子去重
  const seen = new Set();
  const uniqIssues = issues.filter((x) => { const k = JSON.stringify([x.rule, x.kind, x.selector, x.aBox || x.box || '', x.bBox || '']); if (seen.has(k)) return false; seen.add(k); return true; });
  return { issues: uniqIssues, unmeasured };
}

/** 一次运行的守卫。harness 用法:const g = createGuard(env, OUT, mode);每拍一张 await g.afterShot(mp, ctx);结束 g.finish() */
function createGuard(env, OUT, mode) {
  const on = String(env.GUARD || '1') !== '0';
  const tol = Number(env.GUARD_TOL || 2);
  const diffMin = Number(env.GUARD_DIFF || 0.01);
  const ign = ignoreList(env.GUARD_IGNORE);
  const root = env.GUARD_ROOT ? path.resolve(env.GUARD_ROOT) : XCX;   // 守卫读哪一份源码建模型(对旧提交复现时指向那份检出)
  const issues = [];
  const coverage = [];
  const shots = [];
  const models = {};
  const statics = on ? staticArrayPropScan(root) : [];
  const games = {};
  const framePops = {};
  let lastChrome = null;
  let nIgnored = 0;
  const push = (iss) => { if (ignored(iss, ign)) { nIgnored++; return; } issues.push(iss); };
  statics.forEach((f) => push(Object.assign({ state: 'static', look: '', selector: f.tag + '[' + f.prop + ']' }, f)));

  async function afterShot(mp, ctx) {
    if (!on) return;
    const shot = { name: ctx.name, measured: 0, issues: 0 };
    shots.push(shot);
    try {
      const page = await mp.currentPage();
      const route = page && page.path;
      shot.route = route || '';
      if (!route) { shot.error = 'no current page'; return; }
      if (!models[route]) models[route] = pageModel(route, root);
      const model = models[route];
      if (!model) { shot.error = 'no wxml for ' + route; return; }
      const chrome = lastChrome = await evalJSON(mp, chromeInPage);
      const g = await collect(mp, model);
      shot.measured = g.found.length;
      shot.reached = g.reached.length;
      if (g.errors.length) shot.errors = g.errors.slice(0, 20);
      if (Object.keys(g.unreached).length) shot.unreachedHosts = g.unreached;
      if (g.unreachedVisible.length) shot.unreachedVisible = g.unreachedVisible.slice(0, 20);
      const base = { state: ctx.name, look: ctx.look || g.look, route };
      const r = evaluateShot(model, g, chrome, base, tol);
      r.issues.forEach(push);
      shot.issues = r.issues.length;
      if (r.unmeasured) shot.textUnmeasured = r.unmeasured;
      // 6:games 的 correct / wrong 都拍完就比反馈区
      if (mode === 'games' && ctx.key && (ctx.phase === 'correct' || ctx.phase === 'wrong') && ctx.png) {
        const k = (ctx.look || '') + '|' + ctx.key;
        const rec = games[k] = games[k] || {};
        rec[ctx.phase] = { png: ctx.png, geom: ctx.geom, name: ctx.name };
        if (rec.correct && rec.wrong) {
          const region = feedbackRegion(rec.correct.geom, rec.wrong.geom, chrome);
          let scale = 1;
          try { scale = require('./lib/png.js').readPng(rec.correct.png).width / chrome.width; } catch (e) { scale = 1; }
          const d = pngDiff(rec.correct.png, rec.wrong.png, region, { scale });
          if (!(d.ratio > diffMin)) push({ rule: 6, kind: 'verdict-same', state: ctx.key, look: ctx.look || g.look, selector: region.from === 'geom' ? FEEDBACK_KEYS.join('|') : 'screen', correct: rec.correct.name, wrong: rec.wrong.name, ratio: Math.round(d.ratio * 10000) / 10000, threshold: diffMin, region: d.region });
        }
      }
    } catch (e) {
      shot.error = String((e && e.message) || e);
    }
  }

  /** 规则 7:frames 模式第 i 帧拍完后调(只采第 0、1 帧) */
  async function afterFrame(mp, ctx, i) {
    if (!on || i > 1 || !(ctx.scale > 1)) return;
    try {
      const key = 'pop' + i;
      await evalJSON(mp, popsInPage, key, popSelectors());
      const s = await takeQuery(mp, key, 3000);
      const rec = framePops[ctx.name] = framePops[ctx.name] || {};
      rec[i] = s || [];
      if (i === 1) {
        popNoMotion(rec[0], rec[1], ctx.scale).forEach((x) => push({ rule: 7, kind: 'pop-no-motion', state: ctx.name, look: ctx.look || '', selector: x.sel, scale: ctx.scale, frame0: x.frame0, frame1: x.frame1 }));
        if (!(rec[0] || []).some(visible)) coverage.push({ state: ctx.name, rule: 7, note: 'no pop visible on frame 0 (opens later or not a pop state)' });
      }
    } catch (e) { coverage.push({ state: ctx.name, rule: 7, error: String((e && e.message) || e) }); }
  }

  function finish() {
    if (!on) return null;
    const blind = shots.filter((s) => !(s.measured > 0) || (s.unreachedVisible && s.unreachedVisible.length));
    const failed = shots.length > 0 && blind.length > 0;
    const out = { at: new Date().toISOString(), mode, root: path.relative(process.cwd(), root) || '.', ok: !failed, count: issues.length, ignored: nIgnored, chrome: lastChrome,
      shots, blind: blind.map((s) => ({ name: s.name, route: s.route, error: s.error, errors: s.errors, unreachedVisible: s.unreachedVisible })), issues, coverage };
    try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'guard.json'), JSON.stringify(out, null, 1)); } catch (e) { console.error('guard.json not written:', e.message); }
    const by = {};
    issues.forEach((x) => { by[x.kind] = (by[x.kind] || 0) + 1; });
    const measured = shots.reduce((a, s) => a + s.measured, 0);
    if (failed) {
      const b0 = blind[0];
      const u0 = b0.unreachedVisible && b0.unreachedVisible[0];
      const why = u0 ? 'on-screen component not reachable: <' + u0.host + '> in ' + u0.file + ':' + u0.line + ' tried ' + u0.tries.map((t) => t.sel + '=' + (t.error ? 'ERR' : t.n)).join(', ')
        : (b0.error || (b0.errors || [])[0] || 'no elements matched');
      console.log('GUARD FAIL: ' + blind.length + ' of ' + shots.length + ' shots measured nothing or missed an on-screen component (' + why + ') → ' + path.join(OUT, 'guard.json'));
    }
    console.log('GUARD ' + issues.length + ' issues' + (issues.length ? ' (' + Object.keys(by).map((k) => k + ' ' + by[k]).join(', ') + ')' : '') + ' · ' + measured + ' boxes measured over ' + shots.length + ' shots → ' + path.join(OUT, 'guard.json'));
    return out;
  }

  return { afterShot, afterFrame, finish, issues, coverage, shots };
}

module.exports = {
  parseWxml, classParts, isButton, componentProps, anchorClasses, dottedSetKeys, staticArrayPropScan, staticKey, fileModel, pageModel,
  rowMismatches, chromeHits, markerSunk, textClip, textWidth, emptyOpen, pngDiff, popNoMotion, feedbackRegion, ignoreList, ignored,
  evalJSON, withTimeout, readKeys, hostOpen, evalExpr, exprRoots, collect, evaluateShot, hostSelector, createGuard, chromeInPage, takeQueryInPage, popsInPage,
};

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--static') {
    const root = process.env.GUARD_ROOT ? path.resolve(process.env.GUARD_ROOT) : XCX;
    const f = staticArrayPropScan(root);
    f.forEach((x) => console.log(x.file + ':' + x.line, x.tag + '[' + x.prop + '] = ' + x.expr, '← setData', x.setKeys.join(', ')));
    console.log('GUARD ' + f.length + ' issues (static rule 5)');
    process.exit(f.length ? 1 : 0);
  } else if (argv[0] === '--live') {
    // 不拍图,只量 DevTools 里当前这一屏(复现旧提交:在那份检出上手动 / 用它自己的 harness 走到状态,再跑这条,GUARD_ROOT 指向那份检出)
    (async () => {
      const automator = require('miniprogram-automator');
      try { require('miniprogram-automator/out/MiniProgram').default.prototype.checkVersion = async () => {}; } catch (e) { /* 老版本没有 */ }
      const mp = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:' + Number(process.env.WX_AUTO_PORT || 9451) });
      const OUT = path.resolve(process.env.OUT || path.join(XCX, '..', '.lane-logs/guard-live'));
      const g = createGuard(process.env, OUT, 'live');
      await g.afterShot(mp, { name: argv[1] || 'live', look: '' });
      const out = g.finish();
      out.issues.filter((x) => x.state !== 'static').forEach((x) => console.log(JSON.stringify(x)));
      await mp.disconnect();
      process.exit(out.ok ? 0 : 1);
    })().catch((e) => { console.error('FAIL', (e && e.stack) || e); process.exit(1); });
  } else if (argv[0] === '--diff') {
    const reg = argv[3] ? argv[3].split(',').map(Number) : null;
    const d = pngDiff(argv[1], argv[2], reg && { left: reg[0], top: reg[1], width: reg[2], height: reg[3] });
    console.log(JSON.stringify(d));
  } else {
    console.log('run through scripts/_shot_states.js (see the header of this file), or --static / --live [name] / --diff a.png b.png [l,t,w,h]');
  }
}
