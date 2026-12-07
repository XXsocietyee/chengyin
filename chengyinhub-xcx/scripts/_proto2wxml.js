#!/usr/bin/env node
// 原型对齐 2(2026-12-07,dev-only,不进包):把 HTML 原型(web/mp.html)某个状态下渲染出来的 DOM 原样导成 WXML + WXSS,
// 作为各屏版式 / 样式的底稿(业主定的方法 A1:不再凭描述手写样式)。
//
// 用法:
//   node scripts/_proto2wxml.js --page <orcaPageId> --root '<css selector>' --out <dir> [--prefix pf] [--prep '<js>'] [--rpx]
//     --prep   先在原型里执行的一段 JS(把原型带到要导出的状态,例如 "startGame(GAMES[0])")
//     --rpx    px 一律换成 rpx(× 750 / 390);默认保留 px(组件里常要 px 跟 3D 相机算)
//   产物:<out>/<prefix>.wxml、<out>/<prefix>.wxss、<out>/<prefix>.json(节点树原始数据,便于对照)
//
// 规则:
//   · 每个元素取「作者样式表 + 行内样式里声明过的属性」(按 CSSOM 匹配规则展开成长属性),值取 getComputedStyle 的
//     解析值(var() 已代入);继承属性(字体 / 颜色 / 字距 / 行高)只在和父元素不同时写。
//   · div/section/button/span 等 → view;纯文本 → text;img → image;svg → image(data:image/svg+xml);
//     ::before / ::after 有 content 的 → 额外一个 view(类名 __b / __a)。
//   · 每个节点一个类名 <prefix>-<n>(保留原类名在 data-c 里)。交互 / 状态 / 定时器不导,手工移植。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const has = (k) => args.includes('--' + k);
const PAGE = opt('page'); const ROOT = opt('root'); const OUT = opt('out', '.'); const PREFIX = opt('prefix', 'pf'); const PREP = opt('prep', '');
if (!PAGE || !ROOT) { console.error('need --page and --root'); process.exit(2); }

// 在原型页里跑的采集函数(序列化成字符串交给 orca eval)
function walker(rootSel) {
  const INHERIT = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'white-space', 'font-variant-numeric', 'text-transform', 'word-break', 'visibility'];
  const SKIP = /^(cursor|user-select|-webkit-user-|pointer-events|will-change|outline|-webkit-tap|touch-action|caret|accent-color|appearance|-webkit-appearance|speak|content-visibility|contain$|scrollbar)/;
  const rules = [];
  const collect = (list) => { for (const r of list) { if (r.cssRules && !r.selectorText) { if (!r.media || matchMedia(r.media.mediaText).matches) collect(r.cssRules); } else if (r.selectorText) rules.push(r); } };
  for (const s of document.styleSheets) { try { collect(s.cssRules); } catch (e) { /* cross-origin */ } }
  const declared = (el, pseudo) => {
    const set = new Set();
    for (const r of rules) {
      let sel = r.selectorText;
      if (pseudo) { if (!sel.includes(pseudo)) continue; sel = sel.split(',').filter((x) => x.includes(pseudo)).map((x) => x.replace(new RegExp(pseudo.replace(/:/g, ':?') + '\\s*$'), '').trim()).join(','); if (!sel) continue; } else if (/::?(before|after)\b/.test(sel) && !sel.split(',').some((x) => !/::?(before|after)/.test(x))) continue;
      try { if (!el.matches(sel)) continue; } catch (e) { continue; }
      for (let i = 0; i < r.style.length; i++) set.add(r.style[i]);
    }
    if (!pseudo) for (let i = 0; i < el.style.length; i++) set.add(el.style[i]);
    return set;
  };
  const styleOf = (el, pseudo, parentCs) => {
    const cs = getComputedStyle(el, pseudo || null); const out = {};
    declared(el, pseudo).forEach((p) => { if (p.startsWith('--') || SKIP.test(p)) return; const v = cs.getPropertyValue(p); if (v !== '') out[p] = v; });
    INHERIT.forEach((p) => { const v = cs.getPropertyValue(p); if (!parentCs || parentCs.getPropertyValue(p) !== v) out[p] = v; });
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return { css: out, box: r && !pseudo ? [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10) : null };
  };
  const walk = (el, parentCs) => {
    if (el.nodeType === 3) { const t = el.textContent.replace(/\s+/g, ' '); return t.trim() ? { t: 'text', text: t } : null; }
    if (el.nodeType !== 1) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || el.hidden) return null;
    const tag = el.tagName.toLowerCase();
    const node = Object.assign({ tag, cls: el.getAttribute('class') || '' }, styleOf(el, '', parentCs));
    if (tag === 'img') { node.src = el.getAttribute('src'); return node; }
    if (tag === 'svg') { node.svg = el.outerHTML; return node; }
    if (tag === 'canvas') { node.canvas = true; return node; }
    node.kids = [];
    ['::before', '::after'].forEach((ps) => { const c = getComputedStyle(el, ps).content; if (c && c !== 'none' && c !== 'normal') { const p = styleOf(el, ps, cs); p.pseudo = ps; p.content = c; node.kids[ps === '::before' ? 'unshift' : 'push'](p); } });
    const after = node.kids.length && node.kids[node.kids.length - 1].pseudo === '::after' ? node.kids.pop() : null;
    el.childNodes.forEach((c) => { const k = walk(c, cs); if (k) node.kids.push(k); });
    if (after) node.kids.push(after);
    return node;
  };
  const root = document.querySelector(rootSel);
  if (!root) return JSON.stringify({ error: 'no root ' + rootSel });
  return JSON.stringify(walk(root, root.parentElement ? getComputedStyle(root.parentElement) : null));
}

function orcaEval(expr) {
  const out = execFileSync('orca', ['eval', '--page', PAGE, '--expression', expr, '--json'], { maxBuffer: 1 << 28 }).toString();
  const j = JSON.parse(out);
  if (!j.ok) throw new Error(JSON.stringify(j.error));
  return j.result.result;
}

const RPX = has('rpx');
const px2 = (v) => (RPX ? v.replace(/(-?\d*\.?\d+)px/g, (m, n) => (Math.round(parseFloat(n) * 750 / 390 * 100) / 100) + 'rpx') : v);
const DEFAULTS = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'box-shadow': 'none', filter: 'none', transform: 'none', opacity: '1', 'border-radius': '0px', transition: 'all 0s ease 0s', 'transition-property': 'all', 'transition-duration': '0s', 'transition-delay': '0s', 'transition-timing-function': 'ease', animation: 'none', 'animation-name': 'none' };

function main() {
  if (PREP) orcaEval(PREP);
  const tree = JSON.parse(orcaEval('(' + walker.toString() + ')(' + JSON.stringify(ROOT) + ')'));
  if (tree.error) throw new Error(tree.error);
  let n = 0; const css = [];
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/{{/g, '{ {');
  const rule = (cls, o) => {
    const lines = Object.keys(o).filter((k) => DEFAULTS[k] !== o[k] && !/^animation/.test(k)).map((k) => '  ' + k + ': ' + px2(o[k]) + ';');
    if (lines.length) css.push('.' + cls + ' {\n' + lines.join('\n') + '\n}');
  };
  const emit = (node, depth) => {
    const pad = '  '.repeat(depth);
    if (node.t === 'text') return pad + '<text>' + esc(node.text) + '</text>';
    const cls = PREFIX + '-' + (n++);
    rule(cls, node.css || {});
    const dc = node.cls ? ' data-c="' + node.cls + '"' : '';
    if (node.pseudo) return pad + '<view class="' + cls + '" data-pseudo="' + node.pseudo + '">' + (node.content.replace(/^"|"$/g, '') || '') + '</view>';
    if (node.tag === 'img') return pad + '<image class="' + cls + '"' + dc + ' src="' + node.src + '" mode="aspectFill" />';
    if (node.tag === 'svg') return pad + '<image class="' + cls + '"' + dc + ' src="data:image/svg+xml;base64,' + Buffer.from(node.svg).toString('base64') + '" />';
    if (node.tag === 'canvas') return pad + '<canvas type="2d" class="' + cls + '"' + dc + ' />';
    const kids = (node.kids || []).map((k) => emit(k, depth + 1));
    const onlyText = kids.length === 1 && node.kids[0].t === 'text';
    if (onlyText) return pad + '<view class="' + cls + '"' + dc + '><text>' + esc(node.kids[0].text) + '</text></view>';
    return pad + '<view class="' + cls + '"' + dc + '>' + (kids.length ? '\n' + kids.join('\n') + '\n' + pad : '') + '</view>';
  };
  const wxml = emit(tree, 0);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, PREFIX + '.wxml'), '<!-- generated by scripts/_proto2wxml.js from ' + ROOT + ' -->\n' + wxml + '\n');
  fs.writeFileSync(path.join(OUT, PREFIX + '.wxss'), '/* generated by scripts/_proto2wxml.js from ' + ROOT + ' */\n' + css.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, PREFIX + '.json'), JSON.stringify(tree, null, 1));
  console.log('wrote', n, 'nodes →', OUT);
}

main();
