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
//   与 _shot_states.js 的 probeGeom 一样走逻辑层 SelectorQuery(glass-easel 下 automator 按标签名选不到自定义组件):
//   规则 1–3 用「页面顶层节点类 >>> 组件里的类」跨组件选;规则 4 用 selectAllComponents 拿组件实例读 data,
//   再 .in(实例) 数渲染行。选哪些类由本文件静态读 WXML 得出(页面 json 的 usingComponents 递归),不用手写清单。
//   宿主节点没有可解析的 class / id 的组件,规则 4 够不到,记进 coverage(不假装查过)。
//   文字裁切读 fields({ scrollOffset }) 的 scrollWidth;基础库不给就记 unmeasured,不估。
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
        sub.forEach((n) => nodes.push(Object.assign({}, n, { parent: n.parent < 0 ? par : n.parent + base, fors: fors.concat(n.fors), file: n.file || path.relative(XCX, target) })));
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
    const js = fs.readFileSync(ownerBase + '.js', 'utf8');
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
        if (!keys.length) return;
        findings.push({ rule: 5, kind: 'array-prop-dotted-path', file: path.relative(root, n.file ? path.join(root, n.file) : wxml), line: n.line, tag: n.tag,
          component: path.relative(root, base), prop, type: 'Array', expr: String(n.attrs[a]), setKeys: keys.slice(0, 6) });
      });
    });
  });
  return findings;
}

/** 规则 5 的已知清单(scripts/baselines/shot-guard-array-props.json):master 上已有、待各 owner 改 type:null 的条目。
 *  键不带行号,改无关行不漂;单测要求清单与扫描结果完全一致(新增要红,修好要删)。 */
const BASELINE_FILE = path.join(__dirname, 'baselines/shot-guard-array-props.json');
function staticKey(f) { return f.file + '|' + f.tag + '|' + f.prop + '|' + f.expr; }
function staticBaseline() { const j = readJson(BASELINE_FILE); return (j && j.known) || []; }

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
    hosts.push({ tag: n.tag, comp: path.relative(root, cbase), cls: cp.stat, clsDyn: cp.dyn, id, idDyn, binds, line: n.line, fors: n.fors.length, top });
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
      const overlapV = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
      if (overlapV < Math.min(a.height, b.height) * 0.5) continue;   // 不在同一行
      const gap = b.left - (a.left + a.width);
      if (gap < -1 || gap > 48) continue;                             // 重叠(翻页卡叠放)或离得远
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
  if (chrome.statusBar > 0 && r.top < chrome.statusBar - 1 && r.top > -r.height) out.push({ kind: 'nav-overlap', area: 'status-bar', overlap: { y: r1(chrome.statusBar - Math.max(0, r.top)) }, statusBar: chrome.statusBar });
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

/** 规则 3 */
function textClip(r) {
  if (!visible(r) || !r.style) return null;
  const st = r.style;
  const hidden = /hidden|clip/.test(String(st.overflow || '') + ' ' + String(st['overflow-x'] || '') + ' ' + String(st['overflow-y'] || ''));
  if (!hidden) return null;
  const clamp = parseInt(st['-webkit-line-clamp'], 10);
  if (typeof r.scrollWidth !== 'number' || !(r.scrollWidth > 0)) return { unmeasured: true };
  const w = r.width;
  if (r.scrollWidth > w + 1.5) return { scrollWidth: r1(r.scrollWidth), clientWidth: r1(w), ellipsis: st['text-overflow'] === 'ellipsis', axis: 'x' };
  if (clamp > 0 && typeof r.scrollHeight === 'number' && r.scrollHeight > r.height + 1.5) return { scrollHeight: r1(r.scrollHeight), clientHeight: r1(r.height), lineClamp: clamp, axis: 'y' };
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

/* ===================== 运行时(automator) ===================== */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STYLE_KEYS = ['overflow', 'overflow-x', 'overflow-y', 'text-overflow', 'white-space', '-webkit-line-clamp', 'display', 'visibility', 'opacity', 'transform'];

/** 逻辑层采集:一次 SelectorQuery 量完本页 + 全部组件里的按钮 / 文字 / 锚点;再走组件实例查规则 4。结果放 getApp().__guard */
function collectInPage(model, keys) {
  const app = getApp();
  app.__guard = null;
  const p = getCurrentPages().slice(-1)[0];
  const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  let cap = null;
  try { cap = wx.getMenuButtonBoundingClientRect(); } catch (e) { cap = null; }
  const safe = w.safeArea || null;
  const chrome = { width: w.windowWidth, height: w.windowHeight, statusBar: w.statusBarHeight || 0, capsule: cap && { left: cap.left, top: cap.top, width: cap.width, height: cap.height },
    homeTop: safe && safe.bottom && safe.bottom < (w.screenHeight || w.windowHeight) ? safe.bottom - ((w.screenHeight || w.windowHeight) - w.windowHeight) : 0 };
  const jobs = [];
  const add = (kind, file, item, sel, extra) => jobs.push(Object.assign({ kind, file, sel, item }, extra || {}));
  const scoped = (file, s) => (file === model.page.file ? [s] : (model.comps[file].via || []).map((t) => t + ' >>> ' + s));
  const files = [model.page].concat(Object.keys(model.comps).map((k) => model.comps[k]));
  files.forEach((m) => {
    m.btns.forEach((b, i) => scoped(m.file, b.s).forEach((s) => add('btn', m.file, i, s)));
    m.texts.forEach((t, i) => scoped(m.file, t.s).forEach((s) => add('text', m.file, i, s)));
    m.marks.forEach((k, i) => { scoped(m.file, k.a).forEach((s) => add('anchor', m.file, i, s)); scoped(m.file, k.a + ' > ' + k.c).forEach((s) => add('mark', m.file, i, s)); });
  });
  const q = wx.createSelectorQuery();
  jobs.forEach((j) => q.selectAll(j.sel).fields({ rect: true, size: true, scrollOffset: j.kind === 'text', computedStyle: keys }));
  q.exec((res) => {
    const found = [];
    const seen = {};
    (res || []).forEach((list, i) => (list || []).forEach((r, n) => {
      if (!r) return;
      const j = jobs[i];
      const k = j.kind + '|' + j.file + '|' + j.item + '|' + r.left + '|' + r.top + '|' + r.width + '|' + r.height;
      if (seen[k]) return; seen[k] = 1;
      const style = {};
      keys.forEach((x) => { if (r[x] !== undefined) style[x] = r[x]; });
      found.push({ kind: j.kind, file: j.file, item: j.item, sel: j.sel, n, left: r.left, top: r.top, width: r.width, height: r.height, scrollWidth: r.scrollWidth, scrollHeight: r.scrollHeight, style });
    }));
    // 规则 4:从页面起按宿主找组件实例,读两边的数组
    const opens = [];
    const unreached = {};
    const get = (data, expr) => { const m = /^\{\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*)\s*\}\}$/.exec(String(expr)); if (!m) return undefined; return m[1].replace(/\[(\d+)\]/g, '.$1').split('.').reduce((o, k) => (o == null ? undefined : o[k]), data); };
    const len = (v) => (Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : -1));
    const pending = [];
    const visit = (owner, m, depth) => {
      if (!m || depth > 6) return;
      m.hosts.forEach((h) => {
        const cm = model.comps[h.comp];
        let sel = h.id ? '#' + h.id : '';
        if (!sel && h.idDyn) { const v = get(owner.data, '{{' + h.idDyn + '}}'); if (typeof v === 'string' && v) sel = '#' + v; }
        if (!sel) { const c = h.cls.concat(h.clsDyn.map((d) => get(owner.data, '{{' + d + '}}')).filter((v) => typeof v === 'string' && v).map((v) => v.split(/\s+/)[0])); if (c.length) sel = '.' + c.join('.'); }
        if (!sel) { unreached[h.comp] = (unreached[h.comp] || 0) + 1; return; }
        let inst = [];
        try { inst = owner.selectAllComponents(sel) || []; } catch (e) { inst = []; }
        // 同一选择器选到多个实例(class="{{lookClass}}" 的几个弹窗):按宿主上能解析的标量属性挑对应的那个
        const score = (c) => Object.keys(h.binds).reduce((s, k) => { const v = typeof h.binds[k] === 'string' && /\{\{/.test(h.binds[k]) ? get(owner.data, h.binds[k]) : h.binds[k]; if (v === undefined || (v && typeof v === 'object')) return s; return s + (String(c.data[k]) === String(v === true ? true : v) ? 1 : 0); }, 0);
        if (inst.length > 1 && !h.fors) { const best = Math.max.apply(null, inst.map(score)); inst = inst.filter((c) => score(c) === best).slice(0, 1); }
        inst.forEach((c) => {
          const flag = ['show', 'visible', 'open'].find((k) => h.binds[k] !== undefined);
          const open = flag ? !!c.data[flag] : false;
          if (open && cm) {
            Object.keys(h.binds).forEach((k) => {
              const src = get(owner.data, h.binds[k]);
              const sl = len(src);
              if (!(sl > 0) || h.fors) return;
              const pl = len(c.data[k]);
              const rowSels = cm.rows.filter((r) => { const ids = String(r.list).match(/[A-Za-z_$][\w$]*/g) || []; return ids.indexOf(k) >= 0 || ids.indexOf('_' + k) >= 0; }).map((r) => r.s);
              opens.push({ comp: h.comp, host: sel, prop: k, src: String(h.binds[k]), srcLen: sl, propLen: pl, rowSels, ctx: c });
            });
          }
          if (cm && cm.hosts.length) visit(c, cm, depth + 1);
        });
      });
    };
    try { visit(p, model.page, 0); } catch (e) { unreached.__error = String(e && e.message || e); }
    // 每个开着的组件实例数一次渲染行
    const qs = opens.map((o) => new Promise((done) => {
      if (!o.rowSels.length) { o.rows = null; done(); return; }
      const qq = wx.createSelectorQuery().in(o.ctx);
      o.rowSels.forEach((s) => qq.selectAll(s).boundingClientRect());
      qq.exec((rr) => { o.rows = (rr || []).reduce((s, l) => s + ((l || []).filter((x) => x && x.width > 0 && x.height > 0).length), 0); done(); });
    }));
    pending.push.apply(pending, qs);
    Promise.all(pending).then(() => {
      app.__guard = { chrome, found, opens: opens.map((o) => ({ comp: o.comp, host: o.host, prop: o.prop, src: o.src, srcLen: o.srcLen, propLen: o.propLen, rows: o.rows })), unreached, look: String(p.data.lookClass || ''), route: p.route };
    });
  });
}

function collectPops(sels, keys) {
  const app = getApp();
  app.__guardPop = null;
  const p = getCurrentPages().slice(-1)[0];
  const look = String(p.data.lookClass || '').split(/\s+/).filter(Boolean)[0];
  const list = [];
  sels.forEach((s) => { if (s.indexOf('{look}') >= 0 && !look) return; list.push(s.replace('{look}', '.' + look)); });
  const q = wx.createSelectorQuery();
  list.forEach((s) => q.selectAll(s).fields({ rect: true, size: true, computedStyle: keys }));
  q.exec((res) => {
    const out = [];
    (res || []).forEach((l, i) => (l || []).forEach((r, n) => { if (r) out.push({ sel: list[i], i: n, left: r.left, top: r.top, width: r.width, height: r.height, transform: r.transform, opacity: r.opacity, style: { opacity: r.opacity, visibility: r.visibility, display: r.display } }); }));
    app.__guardPop = out;
  });
}

async function poll(mp, key, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < (ms || 4000)) {
    const v = await mp.evaluate((k) => getApp()[k] || null, key);
    if (v) return v;
    await sleep(120);
  }
  return null;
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

/** 一次运行的守卫。harness 用法:const g = createGuard(env, OUT, mode);每拍一张 await g.afterShot(mp, ctx);结束 g.finish() */
function createGuard(env, OUT, mode) {
  const on = String(env.GUARD || '1') !== '0';
  const tol = Number(env.GUARD_TOL || 2);
  const diffMin = Number(env.GUARD_DIFF || 0.01);
  const ign = ignoreList(env.GUARD_IGNORE);
  const issues = [];
  const coverage = [];
  const models = {};
  const statics = on ? staticArrayPropScan(XCX) : [];
  const known = new Set(staticBaseline());
  const staticKnown = statics.filter((f) => known.has(staticKey(f)));
  const games = {};
  const framePops = {};
  let lastChrome = null;
  let nIgnored = 0;
  const push = (iss) => { if (ignored(iss, ign)) { nIgnored++; return; } issues.push(iss); };
  statics.filter((f) => !known.has(staticKey(f))).forEach((f) => push(Object.assign({ state: 'static', look: '', selector: f.tag + '[' + f.prop + ']' }, f)));

  async function afterShot(mp, ctx) {
    if (!on) return;
    try {
      const page = await mp.currentPage();
      const route = page && page.path;
      if (!route) return;
      if (!models[route]) models[route] = pageModel(route, XCX);
      const model = models[route];
      if (!model) { coverage.push({ state: ctx.name, note: 'no wxml for ' + route }); return; }
      await mp.evaluate(collectInPage, model, STYLE_KEYS);
      const g = await poll(mp, '__guard', 6000);
      if (!g) { coverage.push({ state: ctx.name, note: 'selector query did not answer' }); return; }
      lastChrome = g.chrome;
      const base = { state: ctx.name, look: ctx.look || g.look, route };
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
      Object.keys(groups).forEach((k) => rowMismatches(groups[k], tol).forEach((r) => push(Object.assign({ rule: 1, kind: 'row-mismatch', selector: r.a + ' | ' + r.b, file: k.split('#')[0] }, base, r))));
      // 2
      g.found.filter((x) => x.kind === 'btn' || x.kind === 'text').forEach((x) => {
        const m = byFile(x.file);
        const item = x.kind === 'btn' ? m.btns[x.item] : m.texts[x.item];
        if (item.scroll) return;
        chromeHits(x, g.chrome).forEach((h) => push(Object.assign({ rule: 2, selector: item.s, file: x.file, line: item.line, box: box(x) }, base, h)));
      });
      const anchors = {};
      g.found.filter((x) => x.kind === 'anchor').forEach((x) => { const k = x.file + '#' + x.item; (anchors[k] = anchors[k] || []).push(x); });
      const marksBy = {};
      g.found.filter((x) => x.kind === 'mark').forEach((x) => { const k = x.file + '#' + x.item; (marksBy[k] = marksBy[k] || []).push(x); });
      Object.keys(marksBy).forEach((k) => {
        const as = (anchors[k] || []).slice().sort((a, b) => a.n - b.n);
        const cs = marksBy[k].slice().sort((a, b) => a.n - b.n);
        const mk = byFile(k.split('#')[0]).marks[Number(k.split('#')[1])];
        cs.forEach((c, i) => {
          const a = as.length === cs.length ? as[i] : as.slice().sort((p, q) => Math.abs(p.left - (c.left + c.width / 2)) + Math.abs(p.top - (c.top + c.height)) - Math.abs(q.left - (c.left + c.width / 2)) - Math.abs(q.top - (c.top + c.height)))[0];
          const s = markerSunk(a, c);
          if (s) push(Object.assign({ rule: 2, kind: 'marker-sunk', selector: mk.a + ' > ' + mk.c, file: k.split('#')[0], line: mk.line, index: i }, base, s));
        });
      });
      // 3
      let unmeasured = 0;
      g.found.filter((x) => x.kind === 'text').forEach((x) => {
        const m = byFile(x.file);
        const t = m.texts[x.item];
        const c = textClip(x);
        if (!c) return;
        if (c.unmeasured) { unmeasured++; return; }
        push(Object.assign({ rule: 3, kind: t.title ? 'title-truncated' : 'text-clipped', selector: t.s, file: x.file, line: t.line, box: box(x) }, base, c));
      });
      if (unmeasured) coverage.push({ state: ctx.name, rule: 3, unmeasured, note: 'scrollOffset gave no scrollWidth for these clipping text boxes' });
      // 4
      g.opens.forEach((o) => {
        const e = emptyOpen({ open: true, srcLen: o.srcLen, propLen: o.propLen, rows: o.rows });
        if (!e) return;
        const st = statics.find((f) => f.component === o.comp && f.prop === o.prop);
        push(Object.assign({ rule: 4, kind: 'open-empty-list', selector: o.host + '[' + o.prop + ']', component: o.comp, source: o.src, staticRule5: !!st }, base, e));
      });
      const un = Object.keys(g.unreached);
      if (un.length) coverage.push({ state: ctx.name, rule: 4, unreachedHosts: g.unreached, note: 'component hosts without a resolvable class / id' });
      // 6:记下 games 的终帧,correct / wrong 都有了就比
      if (mode === 'games' && ctx.key && (ctx.phase === 'correct' || ctx.phase === 'wrong') && ctx.png) {
        const k = (ctx.look || '') + '|' + ctx.key;
        const rec = games[k] = games[k] || {};
        rec[ctx.phase] = { png: ctx.png, geom: ctx.geom, name: ctx.name };
        if (rec.correct && rec.wrong) {
          const region = feedbackRegion(rec.correct.geom, rec.wrong.geom, g.chrome);
          let scale = 1;
          try { scale = require('./lib/png.js').readPng(rec.correct.png).width / g.chrome.width; } catch (e) { scale = 1; }
          const d = pngDiff(rec.correct.png, rec.wrong.png, region, { scale });
          if (!(d.ratio > diffMin)) push({ rule: 6, kind: 'verdict-same', state: ctx.key, look: ctx.look || g.look, selector: region.from === 'geom' ? FEEDBACK_KEYS.join('|') : 'screen', correct: rec.correct.name, wrong: rec.wrong.name, ratio: Math.round(d.ratio * 10000) / 10000, threshold: diffMin, region: d.region });
        }
      }
    } catch (e) {
      coverage.push({ state: ctx && ctx.name, error: String((e && e.message) || e) });
    }
  }

  /** 规则 7:frames 模式第 i 帧拍完后调(只采第 0、1 帧) */
  async function afterFrame(mp, ctx, i) {
    if (!on || i > 1 || !(ctx.scale > 1)) return;
    try {
      await mp.evaluate(collectPops, popSelectors(), ['transform', 'opacity', 'visibility', 'display']);
      const s = await poll(mp, '__guardPop', 3000);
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
    const out = { at: new Date().toISOString(), mode, count: issues.length, ignored: nIgnored, chrome: lastChrome, issues, coverage,
      staticKnown: staticKnown.map((f) => f.file + ':' + f.line + ' ' + f.tag + '[' + f.prop + '] ' + f.expr) };
    try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'guard.json'), JSON.stringify(out, null, 1)); } catch (e) { console.error('guard.json not written:', e.message); }
    const by = {};
    issues.forEach((x) => { by[x.kind] = (by[x.kind] || 0) + 1; });
    console.log('GUARD ' + issues.length + ' issues' + (issues.length ? ' (' + Object.keys(by).map((k) => k + ' ' + by[k]).join(', ') + ')' : '') + ' → ' + path.join(OUT, 'guard.json'));
    return out;
  }

  return { afterShot, afterFrame, finish, issues, coverage };
}

module.exports = {
  parseWxml, classParts, isButton, componentProps, anchorClasses, dottedSetKeys, staticArrayPropScan, staticKey, staticBaseline, BASELINE_FILE, fileModel, pageModel,
  rowMismatches, chromeHits, markerSunk, textClip, emptyOpen, pngDiff, popNoMotion, feedbackRegion, ignoreList, ignored, createGuard,
};

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--static') {
    const all = staticArrayPropScan(XCX);
    if (argv.includes('--write-baseline')) {
      fs.writeFileSync(BASELINE_FILE, JSON.stringify({ note: 'rule 5 of scripts/_shot_guard.js: Array-typed component properties bound through a dotted path whose parent is also set by a dotted setData key (#298). Known on master 2026-12-10; fix by declaring the property type: null (see components/proto-pop/index.js acts) and delete the line here.', known: all.map(staticKey).sort() }, null, 1) + '\n');
    }
    const known = new Set(staticBaseline());
    const f = all.filter((x) => !known.has(staticKey(x)));
    all.forEach((x) => console.log(known.has(staticKey(x)) ? 'known' : 'NEW  ', x.file + ':' + x.line, x.tag + '[' + x.prop + '] = ' + x.expr, '← setData', x.setKeys.join(', ')));
    console.log('GUARD ' + f.length + ' issues (static rule 5; ' + (all.length - f.length) + ' known in ' + path.relative(XCX, BASELINE_FILE) + ')');
    process.exit(f.length ? 1 : 0);
  } else if (argv[0] === '--diff') {
    const reg = argv[3] ? argv[3].split(',').map(Number) : null;
    const d = pngDiff(argv[1], argv[2], reg && { left: reg[0], top: reg[1], width: reg[2], height: reg[3] });
    console.log(JSON.stringify(d));
  } else {
    console.log('run through scripts/_shot_states.js (see the header of this file), or --static / --diff a.png b.png [l,t,w,h]');
  }
}
