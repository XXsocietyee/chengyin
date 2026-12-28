'use strict';
// WXSS：查 Skyline 不认的写法、把选择器圈在自己组件里。node 和截图网页共用，不碰 fs。
// 依据：官方「Skyline WXSS 样式支持」
//   https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html
// 条目沿用仓库 scripts/skyline-inventory.js（2026-12-20 逐条读该页整理）；warn 的几条有 scripts/skyline-allow.json 里的实测，画得出来。
const comma = (v) => { let d = 0; for (const c of v) { if (c === '(') d += 1; else if (c === ')') d -= 1; else if (c === ',' && !d) return true; } return false; };
const NOPROP = /^(float|clear|vertical-align|mix-blend-mode|background-blend-mode|isolation|(-webkit-)?clip-path|clip|writing-mode|columns|column-count|column-width|(-webkit-)?text-stroke.*|(-webkit-)?background-clip|(-webkit-)?backface-visibility|(-webkit-)?transform-style|(-webkit-)?perspective|(-webkit-)?line-clamp|text-indent|object-fit|object-position|aspect-ratio|inset|resize|caret-color|hyphens|grid|grid-.*|(-webkit-)?box-reflect|shape-outside|zoom|content-visibility)$/;

// 一条声明的问题：[级别, 说明]
function checkDecl(prop, value) {
  const p = prop.trim().toLowerCase();
  const v = value.trim();
  const out = [];
  const err = (m) => out.push(['error', m]);
  const warn = (m) => out.push(['warn', m]);
  if (p.startsWith('--')) return out;
  if (NOPROP.test(p)) err(`${p}：Skyline 没有这个属性`);
  if (p === 'display' && !/^(none|flex|block|var\(.*)$/.test(v.replace(/\s*!important$/, ''))) {
    if (/^inline(-block)?$/.test(v)) warn(`display:${v}：Skyline 只在 text 里面才认`);
    else err(`display:${v}：Skyline 只有 none / flex / block`);
  }
  if (p === 'position' && /sticky/.test(v)) err('position:sticky：Skyline 不认，用 sticky-header');
  if (/^overflow-[xy]$/.test(p)) err(`${p}：Skyline 不能分开写`);
  if (p === 'overflow' && /auto|scroll/.test(v)) err(`overflow:${v}：Skyline 只能用 scroll-view 滚`);
  if (/^background(-image)?$/.test(p) && comma(v) && (v.match(/url\(|gradient\(/g) || []).length > 1) err('多张背景图：Skyline 只能一张');
  if (/^(-webkit-)?mask(-image)?$/.test(p) && comma(v)) err('多张遮罩：Skyline 只能一张');
  if (/repeating-(linear|radial|conic)-gradient\(/.test(v)) err('repeating 渐变：Skyline 不认');
  if (/drop-shadow\(/.test(v)) err('filter:drop-shadow：Skyline 不认');
  if (/(^|[\s,(+*/-])(\d*\.?\d+)em\b/.test(v)) err(`em 单位（${p}:${v}）：Skyline 不认，写 px / rpx`);
  if (/currentcolor/i.test(v)) err('currentColor：Skyline 不认');
  if (/(^|[^\w-])(min|max|clamp)\(/.test(v)) err(`${p} 用了 min / max / clamp：Skyline 当成 0`);
  if (p === 'font-size' && /%/.test(v)) err('font-size 百分比：Skyline 不认');
  if (/gradient\(/.test(v) && /\drpx/.test(v)) err('渐变色标写 rpx：Skyline 会丢掉，写 % 或 px');
  if (p === 'box-shadow' && comma(v)) warn('多层 box-shadow：官方表写不支持叠加，实测能画，真机再看');
  if (/^(-webkit-)?(backdrop-)?filter$/.test(p) && /\)\s*[a-z-]+\(/.test(v)) (p.includes('backdrop') ? err : warn)(`${p} 写了几种效果：官方表只认一种`);
  if ((p === 'animation-fill-mode' && /none|backwards/.test(v)) || (p === 'animation' && /\bbackwards\b/.test(v))) warn('animation-fill-mode none / backwards：Skyline 都当 forwards');
  return out;
}

function checkSelector(sel) {
  const out = [];
  if (/(^|[\s>+~,])\*/.test(sel)) out.push(['error', `${sel}：Skyline 不认通配选择器 *`]);
  if (sel.split(/[\s>+~,(]+/).some((x) => /^[a-z]/.test(x))) out.push(['error', `${sel}：组件的样式只能用类选择器，不能用标签`]);
  if (/#[\w-]/.test(sel)) out.push(['warn', `${sel}：组件的样式不该用 id 选择器`]);
  if (/\[/.test(sel)) out.push(['error', `${sel}：Skyline 不认属性选择器`]);
  (sel.match(/::?[a-z-]+/g) || []).forEach((p) => {
    if (/^::?(before|after)$/.test(p) || /^:(first-child|last-child|host|root)$/.test(p)) return;
    if (/^:(not|only-child|empty|nth-child)$/.test(p)) out.push(['warn', `${sel}：${p} 要微信 8.0.50 以上`]);
    else out.push(['error', `${sel}：Skyline 不认 ${p}`]);
  });
  return out;
}

const blank = (src) => src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
// 拆成 [{type:'rule'|'at', head, body, line}]；跳过引号和括号
function split(css, line0) {
  const out = [];
  let i = 0;
  let from = 0;
  let quote = '';
  let par = 0;
  const lineAt = (p) => line0 + css.slice(0, p).split('\n').length - 1;
  while (i < css.length) {
    const c = css[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') par += 1;
    else if (c === ')') par -= 1;
    else if (!par && c === ';') { const t = css.slice(from, i).trim(); if (t) out.push({ stmt: t, line: lineAt(from + css.slice(from, i).search(/\S/)) }); from = i + 1; } else if (c === '{') {
      let d = 1;
      let j = i + 1;
      for (; j < css.length && d; j += 1) d += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0;
      if (d) throw new Error(`第 ${lineAt(i)} 行的 { 没有配上 }`);
      out.push({ head: css.slice(from, i).trim(), body: css.slice(i + 1, j - 1), line: lineAt(from + Math.max(0, css.slice(from, i).search(/\S/))), bodyLine: lineAt(i + 1) });
      i = j - 1;
      from = j;
    } else if (c === '}') throw new Error(`第 ${lineAt(i)} 行多了一个 }`);
    i += 1;
  }
  const tail = css.slice(from).trim();
  if (tail) out.push({ stmt: tail, line: lineAt(from) });
  return out;
}
const decls = (body, line) => split(body, line).map((d) => {
  if (!d.stmt) throw new Error(`第 ${d.line} 行：规则里面又套了规则，WXSS 不认`);
  const k = d.stmt.indexOf(':');
  if (k < 0) throw new Error(`第 ${d.line} 行：${d.stmt.slice(0, 40)} 不是「属性:值」`);
  return { p: d.stmt.slice(0, k).trim(), v: d.stmt.slice(k + 1).trim(), line: d.line };
});

const TAGS = 'view|text|image|canvas|button|scroll-view|input|textarea|root-portal|slider';
const tagSel = (s) => s.replace(new RegExp(`(^|[\\s>+~,(])(${TAGS})(?![\\w-])`, 'g'), '$1wx-$2');
// 每一节选择器都加上 [s-<id>]，:host 换成 [h-<id>]
function scopeSelector(sel, id) {
  return tagSel(sel).split(/(\s*[>+~]\s*|\s+)/).map((part, k) => {
    if (k % 2 || !part) return part;
    if (part.startsWith(':host')) return part.replace(/^:host(\(([^)]*)\))?/, (m, a, b) => `[h-${id}]${b || ''}`);
    const at = part.search(/::?[a-z-]/);
    return at < 0 ? `${part}[s-${id}]` : `${part.slice(0, at)}[s-${id}]${part.slice(at)}`;
  }).join('');
}

// 返回 {css, issues:[{level, line, msg}]}
function compileWxss(src, id) {
  const issues = [];
  const add = (line, list) => list.forEach(([level, msg]) => issues.push({ level, line, msg }));
  const walk = (css, line, inFrames) => split(css, line).map((r) => {
    if (r.stmt) { if (/^@charset/.test(r.stmt)) return ''; throw new Error(`第 ${r.line} 行认不得：${r.stmt.slice(0, 60)}`); }
    if (r.head.startsWith('@')) {
      if (/^@(-webkit-)?keyframes/.test(r.head)) return `${r.head}{${walk(r.body, r.bodyLine, true)}}`;
      if (/^@supports/.test(r.head)) return ''; // Skyline 整块丢掉，截图也不画
      if (/^@media/.test(r.head)) { if (!/prefers-color-scheme/.test(r.head)) add(r.line, [['error', `${r.head}：Skyline 只认深浅色的媒体查询`]]); return `${r.head}{${walk(r.body, r.bodyLine)}}`; }
      if (/^@font-face/.test(r.head)) { if (/\.(woff2?|otf)\b/.test(r.body)) add(r.line, [['error', '@font-face：Skyline 只认 ttf']]); return `${r.head}{${r.body}}`; }
      add(r.line, [['error', `${r.head}：Skyline 不认`]]);
      return '';
    }
    const list = decls(r.body, r.bodyLine);
    list.forEach((d) => add(d.line, checkDecl(d.p, d.v)));
    if (!inFrames) add(r.line, checkSelector(r.head));
    const head = inFrames ? r.head : r.head.split(',').map((s) => scopeSelector(s.trim(), id)).join(',');
    return `${head}{${list.map((d) => `${d.p}:${d.v}`).join(';')}}`;
  }).join('\n');
  return { css: walk(blank(src), 1), issues };
}

module.exports = { compileWxss, checkDecl, tagSel, blank, split };
