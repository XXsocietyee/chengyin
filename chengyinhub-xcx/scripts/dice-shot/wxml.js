'use strict';
// WXML → 一段 JS（节点表，表达式已编成函数）。认不得的写法直接报错，带文件和行号。
const fs = require('node:fs');
const path = require('node:path');

const BUILTIN = new Set(['view', 'text', 'image', 'canvas', 'button', 'scroll-view', 'input', 'textarea', 'pan-gesture-handler', 'tap-gesture-handler', 'page-container', 'root-portal', 'slider']);
const LEAF = new Set(['image', 'canvas', 'input', 'textarea', 'slider']);
const q = JSON.stringify;

/* ---- 表达式 ---- */
const TOK = /\s+|(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|('(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*")|([A-Za-z_$][\w$]*)|(\.\.\.|\?\.|\?\?|===|!==|==|!=|<=|>=|&&|\|\||>>>|<<|>>|=>|\+\+|--|[-+*/%<>!~&|^?:.,()[\]{}=`])/gy;
const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '===': 6, '!==': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '>>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };

function compileExpr(src, bad, asObject) {
  const toks = [];
  TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    const at = TOK.lastIndex;
    const m = TOK.exec(src);
    if (!m) bad(`表达式 {{${src}}} 第 ${at + 1} 个字认不得`);
    if (m[1]) toks.push(['num', m[1]]);
    else if (m[2]) toks.push(['str', m[2]]);
    else if (m[3]) toks.push(['id', m[3]]);
    else if (m[4]) toks.push(['p', m[4]]);
  }
  let i = 0;
  const is = (v) => toks[i] && toks[i][0] === 'p' && toks[i][1] === v;
  const eat = (v) => is(v) && (i += 1, true);
  const need = (v) => eat(v) || bad(`表达式 {{${src}}} 这里要有 ${v}，看到的是 ${toks[i] ? toks[i][1] : '结尾'}`);
  function object(end) {
    const parts = [];
    while (i < toks.length && !is(end)) {
      if (eat('...')) parts.push(`...(${ternary()}||{})`);
      else {
        const t = toks[i];
        if (!t || t[0] === 'p') bad(`表达式 {{${src}}} 的对象写法认不得`);
        i += 1;
        const key = t[0] === 'str' ? t[1] : q(t[1]);
        parts.push(`${key}:${eat(':') ? ternary() : `G(s,${key})`}`);
      }
      if (!eat(',')) break;
    }
    return `({${parts.join(',')}})`;
  }
  function primary() {
    const t = toks[i];
    if (!t) bad(`表达式 {{${src}}} 没写完`);
    i += 1;
    if (t[0] === 'num' || t[0] === 'str') return t[1];
    if (t[0] === 'id') {
      if (['true', 'false', 'null', 'undefined', 'NaN'].includes(t[1])) return t[1];
      if (['new', 'function', 'this', 'in', 'instanceof', 'void', 'delete'].includes(t[1])) bad(`WXML 表达式里不能写 ${t[1]}：{{${src}}}`);
      return `G(s,${q(t[1])})`;
    }
    if (t[1] === '(') { const e = ternary(); need(')'); return `(${e})`; }
    if (t[1] === '[') {
      const a = [];
      while (!is(']')) { a.push(eat('...') ? `...(${ternary()}||[])` : ternary()); if (!eat(',')) break; }
      need(']');
      return `[${a.join(',')}]`;
    }
    if (t[1] === '{') { const o = object('}'); need('}'); return o; }
    return bad(`WXML 表达式里不能写 ${t[1]}：{{${src}}}`);
  }
  function args() {
    const a = [];
    while (!is(')')) { a.push(ternary()); if (!eat(',')) break; }
    need(')');
    return `[${a.join(',')}]`;
  }
  function postfix() {
    let e = primary();
    for (;;) {
      let key;
      if (eat('.')) { const t = toks[i]; if (!t || t[0] !== 'id') bad(`表达式 {{${src}}} 点后面要有名字`); i += 1; key = q(t[1]); } else if (eat('[')) { key = ternary(); need(']'); } else if (eat('(')) { e = `F(${e},null,${args()},${q(src)})`; continue; } else return e;
      if (eat('(')) { e = `F(M(${e},${key}),${e},${args()},${q(src)})`; } else e = `M(${e},${key})`;
    }
  }
  function unary() {
    for (const op of ['!', '-', '+', '~']) if (eat(op)) return `(${op} ${unary()})`;
    if (toks[i] && toks[i][0] === 'id' && toks[i][1] === 'typeof') { i += 1; return `(typeof ${unary()})`; }
    return postfix();
  }
  function binary(min) {
    let left = unary();
    while (toks[i] && toks[i][0] === 'p' && PREC[toks[i][1]] > min) {
      const op = toks[i][1];
      i += 1;
      left = `(${left}${op}${binary(PREC[op])})`;
    }
    return left;
  }
  function ternary() {
    const c = binary(0);
    if (!eat('?')) return c;
    const a = ternary();
    need(':');
    return `(${c}?${a}:${ternary()})`;
  }
  const out = asObject ? object(null) : ternary();
  if (i < toks.length) bad(`WXML 表达式里不能写 ${toks[i][1]}：{{${src}}}`);
  return out;
}

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0', ensp: '\u2002', emsp: '\u2003' };
const decode = (t) => t.replace(/&(\w+);/g, (m, k) => ENT[k] || m);
function closeOf(s, from) { // {{ 之后找 }}，跳过里面的字符串
  let quote = '';
  let depth = 0;
  for (let i = from; i < s.length; i += 1) {
    const c = s[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
    else if (c === '{') depth += 1;
    else if (c === '}') { if (depth) depth -= 1; else if (s[i + 1] === '}') return i; }
  }
  return -1;
}
// 返回 JS：纯文字是字面量，带 {{ }} 的是函数
function compileValue(raw, bad, asObject) {
  const parts = [];
  let i = 0;
  for (;;) {
    const a = raw.indexOf('{{', i);
    if (a < 0) { if (i < raw.length) parts.push(q(decode(raw.slice(i)))); break; }
    if (a > i) parts.push(q(decode(raw.slice(i, a))));
    const b = closeOf(raw, a + 2);
    if (b < 0) bad(`{{ 没有配上 }}：${raw}`);
    parts.push([compileExpr(raw.slice(a + 2, b), bad, asObject)]);
    i = b + 2;
  }
  if (!parts.some(Array.isArray)) return q(decode(raw));
  if (parts.length === 1) return `function(s){return ${parts[0][0]}}`;
  return `function(s){return ${parts.map((p) => (Array.isArray(p) ? `Y(${p[0]})` : p)).join('+')}}`;
}

/* ---- 标签 ---- */
function parse(src, file) {
  const root = { tag: '#root', attrs: {}, kids: [], line: 1 };
  const stack = [root];
  let i = 0;
  const lineAt = (p) => src.slice(0, p).split('\n').length;
  const bad = (msg, p) => { throw new Error(`${file}:${lineAt(p === undefined ? i : p)} ${msg}`); };
  const top = () => stack[stack.length - 1];
  while (i < src.length) {
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i); if (e < 0) bad('注释没有结束'); i = e + 3; continue; }
    if (src.startsWith('</', i)) {
      const m = /^<\/([\w-]+)\s*>/.exec(src.slice(i, i + 80));
      if (!m) bad('结束标签写错了');
      if (top().tag !== m[1]) bad(`</${m[1]}> 对不上，前面打开的是 <${top().tag}>（第 ${top().line} 行）`);
      stack.pop();
      i += m[0].length;
      continue;
    }
    const open = src[i] === '<' && /^<([a-zA-Z][\w-]*)/.exec(src.slice(i, i + 80));
    if (open) {
      const node = { tag: open[1], attrs: {}, kids: [], line: lineAt(i) };
      i += open[0].length;
      for (;;) {
        while (/\s/.test(src[i])) i += 1;
        if (i >= src.length) bad(`<${node.tag}> 没有写完`);
        if (src.startsWith('/>', i)) { i += 2; node.closed = true; break; }
        if (src[i] === '>') { i += 1; break; }
        const m = /^[^\s=>/]+/.exec(src.slice(i, i + 200));
        if (!m) bad(`<${node.tag}> 的属性写错了`);
        i += m[0].length;
        let v = null;
        const eq = /^\s*=\s*/.exec(src.slice(i, i + 40));
        if (eq) {
          i += eq[0].length;
          const quote = src[i];
          if (quote !== '"' && quote !== "'") bad(`${m[0]} 的值要加引号`);
          i += 1;
          const from = i;
          while (i < src.length && src[i] !== quote) {
            if (src.startsWith('{{', i)) { const e = closeOf(src, i + 2); if (e < 0) bad(`${m[0]} 的 {{ 没有配上 }}`); i = e + 2; } else i += 1;
          }
          v = src.slice(from, i);
          i += 1;
        }
        node.attrs[m[0]] = v;
      }
      top().kids.push(node);
      if (node.tag === 'wxs' && !node.closed) { const e = src.indexOf('</wxs>', i); if (e < 0) bad('<wxs> 没有结束'); node.code = src.slice(i, e); i = e + 6; } else if (!node.closed) stack.push(node);
      continue;
    }
    let end = src[i] === '<' ? i + 1 : i;
    while (end < src.length && src[end] !== '<') {
      if (!src.startsWith('{{', end)) { end += 1; continue; }
      const e = closeOf(src, end + 2);
      if (e < 0) bad('{{ 没有配上 }}', end);
      end = e + 2;
    }
    const text = src.slice(i, end);
    if (text.trim()) top().kids.push({ text, line: lineAt(i) });
    i = end;
  }
  if (stack.length > 1) bad(`<${top().tag}>（第 ${top().line} 行）没有结束标签`);
  return root.kids;
}

/* ---- 生成。ctx.wxs(file 或 代码) 返回模块号 ---- */
function compileWxml(file, using, ctx) {
  const templates = new Map();
  const wxs = {};
  const src = fs.readFileSync(file, 'utf8');
  let seq = 0;
  const gen = (nodes, f, tpls) => {
    const out = [];
    for (let k = 0; k < nodes.length; k += 1) {
      const n = nodes[k];
      const bad = (msg) => { throw new Error(`${f}:${n.line} ${msg}`); };
      seq += 1;
      const id = seq;
      if (n.text !== undefined) { out.push(`{n:"text",i:${id},x:${compileValue(n.text, bad)}}`); continue; }
      const a = { ...n.attrs };
      const take = (name) => { const v = a[name]; delete a[name]; return v; };
      if (n.tag === 'wxs') { const name = take('module'); if (!name) bad('<wxs> 要写 module'); wxs[name] = ctx.wxs(a.src ? path.resolve(path.dirname(f), a.src) : { file: f, code: n.code || '' }); continue; }
      if (n.tag === 'import') { const t = path.resolve(path.dirname(f), a.src || bad('<import> 要写 src')); collectTpl(t, tpls); continue; }
      if (n.tag === 'include') { const t = path.resolve(path.dirname(f), a.src || bad('<include> 要写 src')); out.push(...gen(parse(fs.readFileSync(t, 'utf8'), t).filter((x) => x.tag !== 'template' && x.tag !== 'wxs'), t, tpls)); continue; }
      if (n.tag === 'template' && a.name) continue;
      if (a['wx:elif'] !== undefined || a['wx:else'] !== undefined) bad('wx:elif / wx:else 前面没有 wx:if');
      if (a['wx:for-items'] !== undefined) a['wx:for'] = take('wx:for-items');
      const loop = take('wx:for');
      const loopBits = loop === undefined ? '' : `e:${compileValue(loop, bad)},item:${q(take('wx:for-item') || 'item')},index:${q(take('wx:for-index') || 'index')},key:${q(take('wx:key') ?? null)},line:${n.line}`;
      if (loop === undefined) { delete a['wx:key']; }
      const cond = take('wx:if');
      let body;
      if (cond === undefined) body = one(n, a, id, f, tpls, bad);
      else {
        const arms = [`[${compileValue(cond, bad)},${one(n, a, id, f, tpls, bad)}]`];
        while (loop === undefined && nodes[k + 1] && nodes[k + 1].attrs) {
          const m = nodes[k + 1];
          const b = { ...m.attrs };
          const isElse = b['wx:else'] !== undefined;
          if (b['wx:elif'] === undefined && !isElse) break;
          k += 1;
          seq += 1;
          const mb = (msg) => { throw new Error(`${f}:${m.line} ${msg}`); };
          if (b['wx:for'] !== undefined) mb('wx:for 不能和 wx:elif / wx:else 写在一起');
          const c = isElse ? 'null' : compileValue(b['wx:elif'], mb);
          delete b['wx:elif']; delete b['wx:else'];
          arms.push(`[${c},${one(m, b, seq, f, tpls, mb)}]`);
          if (isElse) break;
        }
        body = `{n:"if",b:[${arms.join(',')}]}`;
      }
      out.push(loop === undefined ? body : `{n:"for",i:${id},${loopBits},c:${body}}`);
    }
    return out;
  };
  const one = (n, a, id, f, tpls, bad) => {
    if (n.tag === 'block') { const extra = Object.keys(a); if (extra.length) bad(`<block> 上不能写 ${extra.join('、')}`); return `{n:"block",i:${id},c:[${gen(n.kids, f, tpls)}]}`; }
    if (n.tag === 'template') return `{n:"tpl",i:${id},is:${compileValue(a.is || bad('<template> 要写 is 或 name'), bad)},d:${a.data ? compileValue(a.data, bad, true) : 'null'},f:${q(f)}}`;
    if (n.tag === 'slot') return `{n:"slot",i:${id},name:${a.name ? compileValue(a.name, bad) : '""'}}`;
    const comp = using[n.tag];
    if (!comp && !BUILTIN.has(n.tag)) bad(`<${n.tag}> 没在 index.json 的 usingComponents 里登记，截图工具也没有这个内置组件`);
    if (LEAF.has(n.tag) && !comp && n.kids.length) bad(`<${n.tag}> 里面不能放东西`);
    if (n.tag === 'canvas' && !a.type) bad('<canvas> 要写 type="2d" 或 type="webgl"');
    const on = [];
    const change = [];
    const attrs = [];
    Object.entries(a).forEach(([k, v]) => {
      const m = /^(capture-bind|capture-catch|mut-bind|bind|catch):?(.+)$/.exec(k);
      if (m) { if (v) on.push(`[${q(m[1])},${q(m[2])},${compileValue(v, bad)}]`); else on.push(`[${q(m[1])},${q(m[2])},""]`); return; }
      if (k.startsWith('change:')) { change.push(`[${q(k.slice(7))},${compileValue(v, bad)}]`); return; }
      if (k.startsWith('worklet:')) { ctx.note(`${path.basename(path.dirname(f))} 用了 ${k}，手势动画在截图里不动`); return; }
      if (/^(wx|generic|model|let):/.test(k)) bad(`截图工具没实现 ${k}`);
      attrs.push(`[${q(k)},${v === null ? 'true' : compileValue(v, bad)}]`);
    });
    return `{n:"el",i:${id},t:${q(n.tag)}${comp ? `,comp:${q(comp)}` : ''},a:[${attrs}],on:[${on}],ch:[${change}],c:[${gen(n.kids, f, tpls)}]}`;
  };
  const collectTpl = (f, into) => {
    const kids = parse(fs.readFileSync(f, 'utf8'), f);
    const own = new Map();
    kids.filter((n) => n.tag === 'import').forEach((n) => collectTpl(path.resolve(path.dirname(f), n.attrs.src), own));
    kids.filter((n) => n.tag === 'template' && n.attrs.name).forEach((n) => { own.set(n.attrs.name, n); into.set(n.attrs.name, true); });
    kids.filter((n) => n.tag === 'wxs').forEach((n) => { wxs[n.attrs.module] = ctx.wxs(n.attrs.src ? path.resolve(path.dirname(f), n.attrs.src) : { file: f, code: n.code || '' }); });
    kids.filter((n) => n.tag === 'template' && n.attrs.name).forEach((n) => { if (!templates.has(n.attrs.name) || f === file) templates.set(n.attrs.name, `[${gen(n.kids, f, own)}]`); });
  };
  const kids = parse(src, file);
  const mine = new Map();
  collectTpl(file, mine);
  const nodes = gen(kids, file, mine);
  return `{nodes:[${nodes}],tpl:{${[...templates].map(([k, v]) => `${q(k)}:${v}`)}},wxs:${q(wxs)}}`;
}

module.exports = { compileWxml, compileExpr, parse };
