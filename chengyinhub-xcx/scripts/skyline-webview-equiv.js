#!/usr/bin/env node
'use strict';
/* skyline-webview-equiv.js —— Skyline 样式改动不许动 WebView(REDO-KITS-BRIEF 规则 1–3,2026-12-20)。
 * 对每个改过的 .wxss,和基线(默认 r16-z25)逐选择器比较声明:
 *   ① 删掉的 `prop: value` 必须在同一选择器里原样还在(同值换写法 / 挪位置都算在),否则须在允许清单里写明理由;
 *   ② 不带 Skyline 门(.k--sky / .st--sky / .play--sky / .is-sky)的选择器里新增 / 改写的声明同样会改 WebView,也须进允许清单;
 *      带门的选择器只在 Skyline 生效,随便加;
 *   ③ 编译检查:花括号配平;普通规则块里不能再开选择器(只有 @media / @supports / @keyframes 等能嵌套)。
 *   pages/playrun 整个是基线之后才有的,没有旧样子可比,①② 不比它(2026-12-23 用户定,只这一个目录);③ 照查。从别处搬进来的文件仍按原来的比。
 * 用法:node scripts/skyline-webview-equiv.js [--base <ref>] [files…](不给文件 = 与基线相比改过的全部 .wxss)
 * 允许清单:scripts/skyline-webview-equiv-allow.json = [{ file, selector, decl, to?, reason }](decl / to 写「prop: value」,与本工具输出一致;
 *   等价改写写 to = 新声明,两边一起放行;纯新增(无门选择器)写 decl = 新声明)
 * 零依赖,只用 git 读基线。 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const REPO = path.resolve(ROOT, '..');
const GATE = /\.(k--sky|st--sky|play--sky|is-sky)\b/;
const NEW_DIR = 'pages/playrun/';
const NESTING_AT = /^@(media|supports|keyframes|-webkit-keyframes|document|container|layer)\b/i;

// 引号里的分号(data:image/png;base64,…)不是声明的结尾,先换掉
function stripComments(src) { return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/url\("[^"]*"\)/g, (m) => m.replace(/;/g, ',')); }

/** 解析成 { blocks: Map<selectorKey, decl[]>, errors: string[] };selectorKey 带外层 @ 规则路径 */
function parse(src) {
  const s = stripComments(src);
  const blocks = new Map(); const errors = [];
  const stack = [];   // { kind: 'at' | 'rule', key }
  let buf = ''; let line = 1; let startLine = 1;
  const push = (key, decl) => { if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(decl); };
  const pathKey = () => stack.filter((x) => x.kind === 'at').map((x) => x.key).join(' > ');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\n') line++;
    if (c === '{') {
      // 顶层 @import / @charset 语句以分号收尾、不开块:别把它们粘进下一个选择器
      const head = buf.replace(/^\s*@(import|charset)\b[^;]*;/gm, '').trim().replace(/\s+/g, ' '); buf = '';
      const top = stack[stack.length - 1];
      if (top && top.kind === 'rule') errors.push(`line ${line}: 规则块「${top.key}」里又开了「${head}」(选择器插进了未闭合的块)`);
      if (NESTING_AT.test(head)) {
        stack.push({ kind: 'at', key: head });
      } else {
        const outer = pathKey();
        stack.push({ kind: 'rule', key: (outer ? outer + ' > ' : '') + head.split(',').map((x) => x.trim()).join(', ') });
      }
      startLine = line;
    } else if (c === '}') {
      const top = stack.pop();
      if (!top) { errors.push(`line ${line}: 多余的「}」`); buf = ''; continue; }
      if (top.kind === 'rule') addDecls(top.key, buf);
      buf = '';
    } else if (c === ';' && stack.length && stack[stack.length - 1].kind === 'rule') {
      addDecls(stack[stack.length - 1].key, buf + ';'); buf = '';
    } else buf += c;
  }
  if (stack.length) errors.push(`文件结束时还有 ${stack.length} 个块没闭合(最后一个「${stack[stack.length - 1].key}」,约第 ${startLine} 行起)`);
  function addDecls(key, text) {
    text.split(';').forEach((d) => {
      const t = d.trim(); if (!t) return;
      const k = t.indexOf(':'); if (k < 0) { errors.push(`「${key}」里有不是声明的内容:${t.slice(0, 60)}`); return; }
      const prop = t.slice(0, k).trim().toLowerCase(); const val = t.slice(k + 1).trim().replace(/\s+/g, ' ');
      push(key, prop + ': ' + val);
    });
  }
  return { blocks, errors };
}

function baseText(ref, rel) {
  try { return execFileSync('git', ['-C', REPO, 'show', ref + ':chengyinhub-xcx/' + rel], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch (e) { return null; }   // 新文件
}

// r17-L21:整目录搬家(git mv,内容不变)按原路径的基线比,不当成新文件 / 删文件
const RENAMED = new Map();
function changedFiles(ref) {
  const out = execFileSync('git', ['-C', REPO, 'diff', '-M', '--name-status', ref, '--', 'chengyinhub-xcx'], { encoding: 'utf8' });
  const strip = (f) => f.replace(/^chengyinhub-xcx\//, '');
  const files = [];
  out.split('\n').filter(Boolean).forEach((row) => {
    const [st, a, b] = row.split('\t');
    if (/^R/.test(st)) { if (b.endsWith('.wxss')) { RENAMED.set(strip(b), strip(a)); files.push(strip(b)); } return; }
    if (a && a.endsWith('.wxss')) files.push(strip(a));
  });
  return files;
}

/** 基线上已有的允许清单条目(前几批已落地):本分支只是又动了同一选择器时,不算「写偏了」。 */
function baseAllowKeys(ref) {
  const keys = new Set();
  let names = [];
  try { names = execFileSync('git', ['-C', REPO, 'ls-tree', '--name-only', ref, 'chengyinhub-xcx/scripts/'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n'); }
  catch (e) { return keys; }
  names.map((n) => n.replace(/^chengyinhub-xcx\/scripts\//, '')).filter((f) => /^skyline-webview-equiv-allow(\.[\w-]+)?\.json$/.test(f)).forEach((f) => {
    try { JSON.parse(baseText(ref, 'scripts/' + f)).forEach((a) => keys.add(a.file + '|' + a.selector + '|' + a.decl)); } catch (e) { /* 基线上读不出就按没有 */ }
  });
  return keys;
}

function loadAllow() {
  // 各车道各一份,免得合并冲突:skyline-webview-equiv-allow.json + skyline-webview-equiv-allow.<lane>.json
  const files = fs.readdirSync(__dirname).filter((f) => /^skyline-webview-equiv-allow(\.[\w-]+)?\.json$/.test(f));
  const list = [].concat(...files.map((f) => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'))));
  list.forEach((a, i) => { if (!a.file || !a.selector || !a.decl || !String(a.reason || '').trim()) throw new Error('允许清单第 ' + i + ' 条缺 file / selector / decl / reason'); });
  return list;
}

/** 返回 { removed:[{selector,decl}], added:[{selector,decl}], errors } —— added 只列不带 Skyline 门的选择器 */
function compare(baseSrc, newSrc) {
  const a = baseSrc == null ? { blocks: new Map(), errors: [] } : parse(baseSrc);
  const b = parse(newSrc);
  const removed = []; const added = [];
  const count = (arr) => arr.reduce((m, d) => m.set(d, (m.get(d) || 0) + 1), new Map());
  const keys = new Set([...a.blocks.keys(), ...b.blocks.keys()]);
  for (const key of keys) {
    const ca = count(a.blocks.get(key) || []); const cb = count(b.blocks.get(key) || []);
    for (const [d, n] of ca) { const m = cb.get(d) || 0; for (let i = m; i < n; i++) removed.push({ selector: key, decl: d }); }
    if (GATE.test(key)) continue;
    for (const [d, n] of cb) { const m = ca.get(d) || 0; for (let i = m; i < n; i++) added.push({ selector: key, decl: d }); }
  }
  return { removed, added, errors: b.errors };
}

function main() {
  const args = process.argv.slice(2);
  let ref = 'r16-z25';
  const bi = args.indexOf('--base'); if (bi >= 0) { ref = args[bi + 1]; args.splice(bi, 2); }
  // 基线取与该分支的分叉点:r16-z25 往前走了(别的车道合进来)也只比本分支自己的改动
  try { ref = execFileSync('git', ['-C', REPO, 'merge-base', 'HEAD', ref], { encoding: 'utf8' }).trim() || ref; } catch (e) { /* 没有共同祖先就按原 ref */ }
  const files = args.length ? args : changedFiles(ref);
  const allow = loadAllow();
  // decl = 被删 / 被改的原声明;to = 同值替换后的新声明(等价改写时两边一起登记,只登一边仍报)
  const allowed = (file, x) => allow.some((a) => a.file === file && a.selector === x.selector && a.decl === x.decl);
  const allowedTo = (file, x) => allow.some((a) => a.file === file && a.selector === x.selector && a.to === x.decl);
  let bad = 0; let ok = 0; const used = new Set(); const touched = new Set();
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) { console.log(`✗ ${rel}: 文件被删了(不许)`); bad++; continue; }
    const from = RENAMED.get(rel) || rel;
    const r = compare(baseText(ref, from), fs.readFileSync(abs, 'utf8'));
    if (rel.startsWith(NEW_DIR) && from.startsWith(NEW_DIR)) { r.removed = []; r.added = []; }
    r.removed.concat(r.added).forEach((x) => touched.add(rel + '|' + x.selector));
    const issues = [];
    r.errors.forEach((e) => issues.push('编译:' + e));
    r.removed.forEach((x) => { if (allowed(rel, x)) { used.add(rel + '|' + x.selector + '|' + x.decl); ok++; } else issues.push(`删了「${x.selector} { ${x.decl} }」`); });
    r.added.forEach((x) => { if (allowedTo(rel, x) || allowed(rel, x)) { used.add(rel + '|' + x.selector + '|' + x.decl); ok++; } else issues.push(`无 Skyline 门的选择器新增 / 改写「${x.selector} { ${x.decl} }」(会改 WebView)`); });
    if (issues.length) { bad += issues.length; console.log(`✗ ${rel}`); issues.forEach((t) => console.log('    ' + t)); }
    else console.log(`✓ ${rel}`);
  }
  // 「没用上」= 条目写偏了:它的选择器这次确有改动,却一条都没对上。前几批已落地的条目(选择器这次没动)不管
  const landed = baseAllowKeys(ref);
  const stale = allow.filter((a) => files.includes(a.file) && !used.has(a.file + '|' + a.selector + '|' + a.decl) && touched.has(a.file + '|' + a.selector)
    && !landed.has(a.file + '|' + a.selector + '|' + a.decl));
  stale.forEach((a) => console.log(`! 允许清单里这条没用上(删掉或改准):${a.file} 「${a.selector} { ${a.decl} }」`));
  console.log(`SKYLINE-WEBVIEW-EQUIV ${bad || stale.length ? 'FAIL' : 'PASS'}: ${files.length} 个文件,${ok} 处按清单放行,${bad} 处问题,${stale.length} 条清单未用`);
  process.exit(bad || stale.length ? 1 : 0);
}

if (require.main === module) main();
module.exports = { parse, compare, GATE };
