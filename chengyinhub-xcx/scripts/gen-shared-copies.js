#!/usr/bin/env node
'use strict';
/* gen-shared-copies.js —— 由唯一规范源生成分包副本(AUDIT-1122 A5,2026-11-22)
 *
 * 小程序分包之间不能互相 require,共享件只能在每个分包放一份副本。以前副本靠手抄、靠测试钉
 * 「逐字相同」;本脚本把副本变成生成物:规范源 + scripts/shared-copies.json 的家族清单 ⇒ 副本。
 *
 *   node scripts/gen-shared-copies.js            同 --check
 *   node scripts/gen-shared-copies.js --check    副本与生成结果不一致则列出并退出 1
 *   node scripts/gen-shared-copies.js --write    按规范源重写全部副本
 *
 * 每个家族可选的改写(只做这两种,其余逐字复制):
 *   rebaseRelativeRequires  require('../…') 指向家族目录之外的文件时,按副本所在位置重算相对路径
 *   replace                 [[from, to], …] 字面量替换(如分包根路径 '/pages/play/' → '/pages/playkit/')
 *
 * 减包 size-h(2026-12-24):副本只留本分包用得到的部分。家族里写 trim: { 副本目录: { 文件: 规则 } },规则有:
 *   exports  ['a', …]        只留这几个导出,以及它们(传递)用到的顶层声明;其余顶层声明不进副本
 *   keys     { 变量: [键] }   先把顶层对象字面量 变量 = { … } 裁到这几个键(如插画只留几张图)
 *   items    { 变量: [值] }   先把顶层字符串数组 变量 = [ … ] 裁到这几个值
 *   names    { prefix, keep } wxss:带 .<prefix><名字> 的选择器,名字不在 keep 里的去掉
 *   dropClasses [类名]        wxss:带这些类的选择器去掉(本分包不会出现的类)
 *   dropVars [变量名]         wxss:去掉这些自定义属性的声明(本分包没人读)
 * 裁剪只会整条删除,不改写留下的语句 / 声明;拿不准的(有副作用的顶层语句、同名遮蔽)一律留下。
 * 用到哪些由 tests/unit/gen-shared-copies.test.js 按调用者反查,清单少写一项就红。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(__dirname, 'shared-copies.json');
const RE_REL_REQUIRE = /(\brequire\(\s*)(['"])(\.{1,2}\/[^'"]+)\2/g;

function render(src, family, file, dest) {
  let out = src;
  if (family.rebaseRelativeRequires && /\.(js|wxs)$/.test(file)) {
    const fromDir = path.posix.dirname(path.posix.join(family.source, file));
    const toDir = path.posix.dirname(path.posix.join(dest, file));
    out = out.replace(RE_REL_REQUIRE, (all, head, q, spec) => {
      const target = path.posix.normalize(path.posix.join(fromDir, spec));
      if (target === family.source || target.startsWith(family.source + '/')) return all; // 家族内部:原样
      let rel = path.posix.relative(toDir, target);
      if (!rel.startsWith('.')) rel = './' + rel;
      return head + q + rel + q;
    });
  }
  for (const [from, to] of family.replace || []) out = out.split(from).join(to);
  const rule = ((family.trim || {})[dest] || {})[file];
  if (!rule) return out;
  try { return /\.wxss$/.test(file) ? trimWxss(out, rule, family) : trimJs(out, rule, family); }
  catch (e) { throw new Error(`${path.posix.join(dest, file)}: ${e.message}`); }
}

/* ---- 裁剪:JS ---------------------------------------------------------------------------
 * 不带第三方解析器(CI 跑单测时没有 node_modules),只做「切成顶层语句 + 看标识符」这一层。 */
const RE_ID = /[A-Za-z_$][\w$]*/y;
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do']);

/** 切成 token:{ t: 'id'|'str'|'tpl'|'re'|'num'|'p'|'c'(注释), v, s, e, nl(前面隔了换行) } */
function tokens(src) {
  const out = [];
  let i = 0; let nl = false; let last = null;
  const push = (t, e) => {
    const k = { t, v: src.slice(i, e), s: i, e, nl };
    out.push(k); i = e;
    if (t !== 'c') { last = k; nl = false; } else if (k.v.includes('\n')) nl = true;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { nl = true; i += 1; continue; }
    if (/\s/.test(c)) { i += 1; continue; }
    if (c === '/' && src[i + 1] === '/') { let e = src.indexOf('\n', i); if (e < 0) e = src.length; push('c', e); continue; }
    if (c === '/' && src[i + 1] === '*') { push('c', src.indexOf('*/', i + 2) + 2); continue; }
    if (c === '"' || c === "'") { push('str', stringEnd(src, i)); continue; }
    if (c === '`') { push('tpl', templateEnd(src, i)); continue; }
    RE_ID.lastIndex = i;
    const id = RE_ID.exec(src);
    if (id) { push('id', i + id[0].length); continue; }
    if (/[0-9]/.test(c)) { let e = i + 1; while (/[\w.]/.test(src[e] || '')) e += 1; push('num', e); continue; }
    if (c === '/' && (!last || (last.t === 'p' && !/[)\]}]/.test(last.v)) || (last.t === 'id' && REGEX_AFTER_WORD.has(last.v)))) {
      let e = i + 1; let set = false;
      while (set || src[e] !== '/') {
        if (src[e] === '\n' || e >= src.length) throw new Error('认不出的正则');
        if (src[e] === '\\') e += 1; else if (src[e] === '[') set = true; else if (src[e] === ']') set = false;
        e += 1;
      }
      e += 1; while (/[a-z]/.test(src[e] || '')) e += 1;
      push('re', e); continue;
    }
    if (c === '=' && src[i + 1] === '>') { push('p', i + 2); continue; }
    if (src.startsWith('...', i)) { push('p', i + 3); continue; }
    push('p', i + 1);
  }
  return out;
}

function stringEnd(src, from) {
  let e = from + 1;
  while (src[e] !== src[from]) { if (e >= src.length || src[e] === '\n') throw new Error('认不出的字符串'); e += src[e] === '\\' ? 2 : 1; }
  return e + 1;
}

function templateEnd(src, from) {
  let i = from + 1;
  while (src[i] !== '`') {
    if (i >= src.length) throw new Error('认不出的模板串');
    if (src[i] === '\\') { i += 2; continue; }
    if (src[i] === '$' && src[i + 1] === '{') {
      let depth = 1; i += 2;
      while (depth) {
        if (i >= src.length) throw new Error('认不出的模板串');
        const c = src[i];
        if (c === '`') { i = templateEnd(src, i); continue; }
        if (c === '"' || c === "'") { i = stringEnd(src, i); continue; }
        if (c === '{') depth += 1; else if (c === '}') depth -= 1;
        i += 1;
      }
      continue;
    }
    i += 1;
  }
  return i + 1;
}

const OPEN = '([{'; const CLOSE = ')]}';
/** 切成顶层语句:{ s, e(含尾分号), lead(连同前面注释的起点), toks } */
function statements(src) {
  const toks = tokens(src);
  const out = [];
  let cur = null; let lead = -1; let depth = 0;
  const flush = () => { if (cur) { cur.e = cur.toks[cur.toks.length - 1].e; out.push(cur); cur = null; lead = -1; } };
  toks.forEach((k) => {
    if (k.t === 'c') {
      if (!cur) { if (lead < 0 && (k.nl || !out.length)) lead = k.s; }
      else if (!depth && k.nl && ends(cur)) { flush(); lead = k.s; }
      return;
    }
    if (cur && !depth && k.nl && ends(cur) && !continues(k)) flush();
    if (!cur) cur = { s: k.s, lead: lead < 0 ? k.s : lead, toks: [] };
    cur.toks.push(k);
    if (k.t === 'p' && OPEN.includes(k.v)) depth += 1;
    if (k.t === 'p' && CLOSE.includes(k.v)) depth -= 1;
    if (depth) return;
    if (k.v === ';' && k.t === 'p') flush();
    else if (k.v === '}' && k.t === 'p' && /^(function|async|class)$/.test(cur.toks[0].v)) flush();
  });
  flush();
  return out;
}
/** 这条语句到此能不能算完(行尾没分号的写法):最后一个 token 不是还等着右边的运算符 */
function ends(st) { const k = st.toks[st.toks.length - 1]; return k.t !== 'p' ? !/^(return|typeof|new|in|of|const|let|var|else)$/.test(k.v) : CLOSE.includes(k.v); }
function continues(k) { return (k.t === 'p' && !/[{!~]/.test(k.v)) || k.t === 'tpl' || /^(in|of|instanceof|else|catch|finally|while)$/.test(k.v); }

/** 语句里引用到的标识符(宁多勿少):去掉 .属性 与 { 键: … },模板串里的词全算 */
function refs(toks) {
  const out = new Set();
  toks.forEach((k, i) => {
    if (k.t === 'tpl') { for (const m of k.v.match(/[A-Za-z_$][\w$]*/g) || []) out.add(m); return; }
    if (k.t !== 'id') return;
    const p = toks[i - 1]; const n = toks[i + 1];
    if (p && p.v === '.' && p.t === 'p') return;
    if (n && n.v === ':' && p && p.t === 'p' && (p.v === '{' || p.v === ',')) return;
    out.add(k.v);
  });
  return out;
}

/** 顶层声明声明了哪些名字;不是声明返回 null */
function declared(st) {
  const t = st.toks; let i = 0;
  if (t[0].v === 'async') i = 1;
  if (t[i].v === 'function' || t[i].v === 'class') return [t[t[i + 1].v === '*' ? i + 2 : i + 1].v];
  if (!/^(var|let|const)$/.test(t[0].v)) return null;
  const names = []; let depth = 0; let head = true;
  for (i = 1; i < t.length; i += 1) {
    const k = t[i];
    if (head && k.t === 'id' && !(t[i + 1] && t[i + 1].v === ':' && depth)) names.push(k.v); // 解构里的默认值也会算进来:只会多留
    if (k.t !== 'p') continue;
    if (OPEN.includes(k.v)) depth += 1;
    if (CLOSE.includes(k.v)) depth -= 1;
    if (!depth && k.v === '=') head = false;
    if (!depth && k.v === ',') head = true;
  }
  return names;
}

/** { … } / [ … ] 里第一层的各项:[{ s, e, toks }];from 是开括号在 toks 里的下标 */
function entries(toks, from) {
  const out = []; let depth = 0; let cur = null;
  for (let i = from; i < toks.length; i += 1) {
    const k = toks[i];
    if (k.t === 'p' && CLOSE.includes(k.v)) { depth -= 1; if (!depth) { if (cur) out.push(cur); return { list: out, end: k }; } }
    if (depth === 1 && k.t === 'p' && k.v === ',') { if (cur) out.push(cur); cur = null; continue; }
    if (depth) { cur = cur || { s: k.s, toks: [] }; cur.e = k.e; cur.toks.push(k); }
    if (k.t === 'p' && OPEN.includes(k.v)) depth += 1;
  }
  throw new Error('括号没有配上');
}
const keyOfEntry = (en) => (en.toks[0].t === 'str' ? en.toks[0].v.slice(1, -1) : en.toks[0].v);

/** 顶层 变量 = { … } / [ … ] 只留点名的几项 */
function pickLiteral(src, name, keep, open) {
  for (const st of statements(src)) {
    if (!/^(var|let|const)$/.test(st.toks[0].v)) continue;
    const i = st.toks.findIndex((k, n) => k.v === name && k.t === 'id' && st.toks[n + 1] && st.toks[n + 1].v === '=' && st.toks[n + 2].v === open);
    if (i < 0) continue;
    const { list, end } = entries(st.toks, i + 2);
    const kept = list.filter((en) => keep.includes(keyOfEntry(en)));
    if (!kept.length) return src.slice(0, st.toks[i + 2].e) + src.slice(end.s);
    const body = kept.map((en) => src.slice(en.s, en.e)).join(open === '{' ? ',\n  ' : ', ');
    return src.slice(0, st.toks[i + 2].e) + (open === '{' ? '\n  ' + body + ',\n' : body) + src.slice(end.s);
  }
  throw new Error(`规范源里没有顶层的 ${name} = ${open}`);
}

const banner = (family) => `按 ${family.source} 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write`;

function trimJs(input, rule, family) {
  let src = input;
  for (const [name, keep] of Object.entries(rule.keys || {})) src = pickLiteral(src, name, keep, '{');
  for (const [name, keep] of Object.entries(rule.items || {})) src = pickLiteral(src, name, keep, '[');
  if (!rule.exports) return `// ${banner(family)}\n${src}`;
  const sts = statements(src);
  const found = new Set();
  const want = new Set(rule.exports);
  const roots = [];
  for (const st of sts) {
    const v = st.toks.map((k) => k.v);
    const whole = v[0] === 'module' && v[1] === '.' && v[2] === 'exports' && v[3] === '=' && v[4] === '{';
    const one = v[0] === 'module' && v[1] === '.' && v[2] === 'exports' && v[3] === '.' && v[5] === '=';
    if (whole) {
      const { list, end } = entries(st.toks, 4);
      if (end !== st.toks.filter((k) => k.v !== ';').pop()) throw new Error('module.exports = { … } 后面还有别的');
      const kept = list.filter((en) => want.has(keyOfEntry(en)));
      kept.forEach((en) => found.add(keyOfEntry(en)));
      // 简写 { a } 的 a 是引用,{ a: b } 的 a 不是
      st.refs = new Set(kept.flatMap((en) => [...refs([{ t: 'p', v: '{' }, ...en.toks])]));
      st.text = `module.exports = { ${kept.map((en) => src.slice(en.s, en.e)).join(', ')} };`;
      roots.push(st);
    } else if (one) {
      if (!want.has(v[4])) continue;
      found.add(v[4]); st.refs = refs(st.toks); roots.push(st);
    } else {
      st.names = declared(st); st.refs = refs(st.toks);
      if (!st.names) roots.push(st); // 不是声明:可能有副作用,留
    }
  }
  const missing = rule.exports.filter((x) => !found.has(x));
  if (missing.length) throw new Error(`规范源没有导出 ${missing.join('、')}`);
  const live = new Set(roots);
  const queue = [...roots];
  while (queue.length) {
    const st = queue.pop();
    for (const d of sts) if (d.names && !live.has(d) && d.names.some((n) => st.refs.has(n))) { live.add(d); queue.push(d); }
  }
  let out = `// ${banner(family)}\n`;
  const lineEnd = (e) => { const n = src.indexOf('\n', e); return n < 0 ? src.length : n; };
  sts.forEach((st, i) => {
    if (!live.has(st)) { if (!i && st.lead < st.s) out += src.slice(st.lead, st.s).trimEnd() + '\n'; return; }
    const next = sts[i + 1];
    const tail = src.slice(st.e, Math.min(lineEnd(st.e), next ? next.lead : src.length)); // 同一行的尾注释
    out += src.slice(st.lead, st.s) + (st.text || src.slice(st.s, st.e)) + tail.trimEnd() + '\n';
  });
  return out;
}

/* ---- 裁剪:WXSS -------------------------------------------------------------------------- */
function trimWxss(src, rule, family) {
  const named = rule.names && new RegExp(`\\.${rule.names.prefix}([\\w-]+)`, 'g');
  const classes = new Set(rule.dropClasses || []);
  const vars = new Set(rule.dropVars || []);
  const dead = (sel) => (named && [...sel.matchAll(named)].some((m) => !rule.names.keep.includes(m[1])))
    || [...sel.matchAll(/\.([A-Za-z_][\w-]*)/g)].some((m) => classes.has(m[1]));
  let out = ''; let i = 0; let gap = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i += 1; continue; }
    if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; }
    const open = wxssEnd(src, i, '{');
    if (src[i] === '@' || open >= src.length) throw new Error('这份 wxss 里有 @ 规则,裁剪还不认识');
    const close = wxssEnd(src, open + 1, '}');
    const sels = wxssSplit(src.slice(i, open), ',').map((x) => x.trim());
    const decls = wxssSplit(src.slice(open + 1, close), ';');
    const keepSel = sels.filter((x) => !dead(x.replace(/\/\*[\s\S]*?\*\//g, '')));
    const keepDecl = decls.filter((d) => { const m = /^\s*(?:\/\*[\s\S]*?\*\/\s*)*(--[\w-]+)\s*:/.exec(d); return !(m && vars.has(m[1])); });
    const tail = /^(?:[ \t]*\/\*[\s\S]*?\*\/)*/.exec(src.slice(close + 1))[0]; // 同一行跟着的注释归这条规则(ds-ok 说明等)
    const empty = !keepDecl.some((d) => d.replace(/\/\*[\s\S]*?\*\//g, '').trim());
    if (keepSel.length && !empty) {
      const same = keepSel.length === sels.length && keepDecl.length === decls.length;
      out += src.slice(gap, i) + (same ? src.slice(i, close + 1) : `${keepSel.join(', ')} {${keepDecl.join(';')}${/;\s*$/.test(keepDecl.join(';')) ? '' : ' '}}`) + tail;
    } else if (/\n/.test(src.slice(gap, i)) && !out.endsWith('\n')) out += '\n';
    i = close + 1 + tail.length; gap = i;
  }
  return `/* ${banner(family)} */\n${(out + src.slice(gap)).replace(/\n{3,}/g, '\n\n')}`;
}
/** 从 i 起找字面上的 ch(跳过注释、引号、括号) */
function wxssEnd(src, from, ch) {
  let i = from; let depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; }
    if (c === '"' || c === "'") { i = src.indexOf(c, i + 1) + 1; continue; }
    if (!depth && c === ch) return i;
    if (c === '(') depth += 1; else if (c === ')') depth -= 1;
    i += 1;
  }
  return src.length;
}
function wxssSplit(text, ch) {
  const out = []; let i = 0;
  while (i <= text.length) { const e = wxssEnd(text, i, ch); out.push(text.slice(i, e)); i = e + 1; }
  return out;
}

/** plan(root, manifest) ⇒ [{ dest, expected, actual }] 每个副本文件的期望内容与现状(null = 不存在) */
function plan(root = ROOT, manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))) {
  const out = [];
  for (const family of manifest.families) {
    for (const file of family.files) {
      const src = fs.readFileSync(path.join(root, family.source, file), 'utf8');
      for (const dest of family.copies) {
        const rel = path.posix.join(dest, file);
        const abs = path.join(root, rel);
        out.push({
          family: family.name, dest: rel, source: path.posix.join(family.source, file),
          expected: render(src, family, file, dest),
          actual: fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null,
        });
      }
    }
  }
  return out;
}

/* ---- 按调用者反查:副本所在分包里,谁从这份副本拿了什么 ---- */
const packageOf = (rel) => (rel.startsWith('pages/') ? rel.split('/').slice(0, 2).join('/') : rel.split('/')[0]);
function jsFiles(root, dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFiles(root, rel)); else if (/\.(js|wxs)$/.test(e.name)) out.push(rel);
  }
  return out;
}
/** usedExports(root, 副本) ⇒ Set<导出名>;调用者把整个模块传走、看不出用了哪几项时含 '*' */
function usedExports(root, dest, cache = new Map()) {
  const pkg = packageOf(dest);
  if (!cache.has(pkg)) {
    cache.set(pkg, jsFiles(root, pkg).map((f) => ({ f, src: fs.readFileSync(path.join(root, f), 'utf8') }))
      .filter((x) => x.src.includes('require')).map((x) => Object.assign(x, { toks: null })));
  }
  const files = cache.get(pkg);
  const toksOf = (x) => { if (!x.toks) x.toks = tokens(x.src).filter((k) => k.t !== 'c'); return x.toks; };
  const used = new Set();
  const stem = path.posix.basename(dest, '.js');
  for (const x of files) {
    if (x.f === dest || !x.src.includes(stem)) continue;
    const t = toksOf(x);
    t.forEach((k, i) => {
      if (k.v !== 'require' || k.t !== 'id' || !t[i + 2] || t[i + 1].v !== '(' || t[i + 2].t !== 'str') return;
      const spec = t[i + 2].v.slice(1, -1);
      const to = spec.startsWith('/') ? spec.slice(1) : path.posix.join(path.posix.dirname(x.f), spec);
      if (to !== dest && to + '.js' !== dest) return;
      if (t[i + 4] && t[i + 4].v === '.') { used.add(t[i + 5].v); return; }
      const eq = t[i - 1]; const left = t[i - 2];
      if (eq && eq.v === '=' && left.v === '}') {
        let from = i - 2; while (t[from].v !== '{') from -= 1;
        entries(t, from).list.forEach((en) => used.add(keyOfEntry(en)));
      } else if (eq && eq.v === '=' && left.t === 'id' && /^(const|let|var|,)$/.test(t[i - 3].v)) {
        t.forEach((n, j) => {
          if (n.v !== left.v || n.t !== 'id' || j === i - 2 || (t[j - 1] && t[j - 1].v === '.')) return;
          if (t[j + 1].v === ':' && /^[{,]$/.test(t[j - 1].v)) return;
          used.add(t[j + 1].v === '.' ? t[j + 2].v : '*');
        });
      } else if (eq && eq.v === ':' && left.t === 'id') {
        // 收进一个大对象再用(如 host-layers 的 deps().inviteRequest):全分包找 名字.成员;从大对象里解构出来那一下不算用
        files.filter((y) => y.src.includes(left.v)).forEach((y) => toksOf(y).forEach((n, j, all) => {
          if (n.v !== left.v || n.t !== 'id' || (y === x && j === i - 2)) return;
          if (all[j + 1].v === '.') { used.add(all[j + 2].v); return; }
          let to = j; while (all[to].t === 'id' || all[to].v === ',') to += 1;
          if (!(/^[{,]$/.test(all[j - 1].v) && all[to].v === '}' && all[to + 1].v === '=')) used.add('*');
        }));
      } else used.add('*');
    });
  }
  return used;
}

/** 清单少写的导出:[{ dest, missing }] —— 空数组才算对得上 */
function underTrimmed(root = ROOT, manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))) {
  const out = []; const cache = new Map();
  for (const family of manifest.families) {
    for (const [dir, rules] of Object.entries(family.trim || {})) {
      if (!family.copies.includes(dir)) throw new Error(`${family.name}: trim 里的 ${dir} 不在 copies 里`);
      for (const [file, rule] of Object.entries(rules)) {
        if (!family.files.includes(file)) throw new Error(`${family.name}: trim 里的 ${file} 不在 files 里`);
        if (!rule.exports) continue;
        const dest = path.posix.join(dir, file);
        const missing = [...usedExports(root, dest, cache)].filter((x) => !rule.exports.includes(x));
        if (missing.length) out.push({ dest, missing });
      }
    }
  }
  return out;
}

/** 某份副本该长什么样:必须登记在案,且规范源就是 source;srcText 给了就按这份规范源全文算(gen-look-palettes 写之前先算) */
function expectedCopy(dest, source, srcText) {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const file = path.posix.basename(source); const dir = path.posix.dirname(dest);
  const family = manifest.families.find((f) => f.source === path.posix.dirname(source) && f.files.includes(file) && f.copies.includes(dir));
  if (!family || path.posix.basename(dest) !== file) throw new Error(`${dest} 没有登记成 ${source} 的副本`);
  return render(srcText == null ? fs.readFileSync(path.join(ROOT, source), 'utf8') : srcText, family, file, dir);
}

function stale(items) { return items.filter((x) => x.actual !== x.expected); }

function write(root, items) {
  for (const x of stale(items)) {
    fs.mkdirSync(path.dirname(path.join(root, x.dest)), { recursive: true });
    fs.writeFileSync(path.join(root, x.dest), x.expected);
  }
}

module.exports = { plan, expectedCopy, stale, write, render, trimJs, trimWxss, statements, declared, refs, usedExports, underTrimmed };

if (require.main === module) {
  const items = plan();
  const bad = stale(items);
  if (process.argv.includes('--write')) {
    write(ROOT, items);
    console.log(`gen-shared-copies: ${bad.length} 个副本已重写,共 ${items.length} 个`);
    process.exit(0);
  }
  for (const x of bad) console.error(`stale copy: ${x.dest} (family ${x.family})`);
  const short = underTrimmed();
  for (const x of short) console.error(`trimmed too much: ${x.dest} 有人在用 ${x.missing.join('、')}`);
  console.log(`gen-shared-copies: ${items.length} 个副本,${bad.length} 个与规范源不一致,${short.length} 个裁掉了还在用的导出`);
  process.exit(bad.length || short.length ? 1 : 0);
}
