/* 很小的 WXML 解析和求值：够看出「屏幕上有哪些字、哪些能点、子组件收到什么」。 */
const VOID = /^(import|include|input|image|wxs)$/;
function parse(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, ''); const root = { tag: '#root', at: {}, kids: [] }, st = [root]; let i = 0;
  while (i < src.length) {
    if (src[i] !== '<') { let j = src.indexOf('<', i), d = src.indexOf('{{', i); if (j < 0) j = src.length; while (d >= 0 && d < j) { const e = src.indexOf('}}', d); if (e > j) j = src.indexOf('<', e); if (j < 0) j = src.length; d = e < 0 ? -1 : src.indexOf('{{', e); } const t = src.slice(i, j); if (t.trim()) st[st.length - 1].kids.push({ text: t.trim() }); i = j; continue; }
    if (src[i + 1] === '/') { const j = src.indexOf('>', i), n = src.slice(i + 2, j).trim(); while (st.length > 1 && st.pop().tag !== n); i = j + 1; continue; }
    let j = i + 1, q = null; for (; j < src.length; j++) { const c = src[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; }
    let body = src.slice(i + 1, j), self = body.endsWith('/'); if (self) body = body.slice(0, -1); const tag = body.match(/^[\w-]+/)[0], at = {}; body.slice(tag.length).replace(/([\w:.-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'))?/g, (_, k, __, a, b) => { at[k] = a != null ? a : b != null ? b : true; });
    const n = { tag, at, kids: [] }; st[st.length - 1].kids.push(n); i = j + 1; if (tag === 'wxs' && !self) { const e = src.indexOf('</wxs>', i); n.code = src.slice(i, e); i = e + 6; } else if (!self && !/^(import|include|input)$/.test(tag)) st.push(n);
  }
  return root;
}
/* 外面引的 wxs：页面开头那几个模块，展开时和数据放一起。read(相对路径) → 源码 */
function mods(src, read) { const o = {}; src.replace(/<wxs\s+module="(\w+)"\s+src="([^"]+)"/g, (_, k, f) => { const m = { exports: {} }; new Function('module', 'exports', read(f))(m, m.exports); o[k] = m.exports; }); return o; }
const memo = new Map();
function ex(code, d) { let f = memo.get(code); if (!f) { try { f = new Function('$d', 'with($d){return (' + code + ')}'); } catch (e) { try { f = new Function('$d', 'with($d){return ({' + code + '})}'); } catch (_) { throw new Error('WXML 表达式读不了：' + code); } } memo.set(code, f); }
  try { return f(new Proxy(d, { has: (t, k) => typeof k === 'string', get: (t, k) => k === Symbol.unscopables ? undefined : k in t ? t[k] : undefined })); } catch (e) { return undefined; } }
function val(s, d) { if (typeof s !== 'string') return s; const m = s.match(/^\s*\{\{([\s\S]*)\}\}\s*$/); if (m && m[1].indexOf('}}') < 0) return ex(m[1], d); return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, c) => { const v = ex(c, d); return v == null ? '' : v; }); }
/* 展开成一棵只剩「真的在屏上」的树 */
function expand(n, d, wxs = {}) {
  const out = []; let hit = null;
  for (const k of n.kids) {
    if (k.text != null) { const t = val(k.text, d); if (t !== '' && t != null) out.push({ text: String(t) }); continue; }
    if (k.tag === 'wxs') continue; const a = k.at; if ('wx:elif' in a) { if (hit) continue; hit = !!val(a['wx:elif'], d); if (!hit) continue; } else if ('wx:else' in a) { if (hit) continue; hit = true; } else if ('wx:if' in a && !('wx:for' in a)) { hit = !!val(a['wx:if'], d); if (!hit) continue; }
    const one = d2 => { if (a['wx:for'] && 'wx:if' in a && !val(a['wx:if'], d2)) return; if (k.tag === 'block') { out.push(...expand(k, d2)); return; } const at = {}; for (const q in a) if (!q.startsWith('wx:')) at[q] = val(a[q], d2); if (at.hidden === true || at.hidden === '') return; out.push({ tag: k.tag, at, src: k, kids: expand(k, d2) }); };
    if ('wx:for' in a) { const l = val(a['wx:for'], d), it = a['wx:for-item'] || 'item', ix = a['wx:for-index'] || 'index'; (typeof l === 'number' ? Array.from({ length: l }, (_, i) => i) : Array.isArray(l) ? l : Object.values(l || {})).forEach((v, i) => one({ ...d, [it]: v, [ix]: i })); } else one(d);
  }
  return out;
}
const walk = (l, f, up = []) => l.forEach(n => { f(n, up); if (n.kids) walk(n.kids, f, [...up, n]); });
const text = n => n.text != null ? n.text : (n.kids || []).map(text).join('');
module.exports = { mods, parse, expand, walk, text };
