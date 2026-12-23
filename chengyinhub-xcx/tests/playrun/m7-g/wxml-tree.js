'use strict';
// 把一段真模板按数据摊开成树，只用来比「改之前、改之后画出来的一样不一样」。
const fs = require('node:fs');
const path = require('node:path');

function parse(src) {
  const s = src.replace(/<!--[\s\S]*?-->/g, '');
  const top = { kids: [] };
  const stack = [top];
  const re = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|((?:\{\{[\s\S]*?\}\}|[^<{]|\{(?!\{))+)/g;
  let m;
  let pos = 0;
  while ((m = re.exec(s))) {
    if (m.index !== pos) throw new Error(`模板读不懂：${s.slice(pos, pos + 80)}`);
    pos = re.lastIndex;
    const cur = stack[stack.length - 1];
    if (m[1]) {
      if (stack.pop().tag !== m[1]) throw new Error(`标签没对上 ${m[1]}`);
    } else if (m[2]) {
      const n = { tag: m[2], attrs: {}, kids: [] };
      for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) n.attrs[a[1]] = a[2] === undefined ? '{{true}}' : a[2];
      cur.kids.push(n);
      if (!m[4]) stack.push(n);
    } else if (m[5].trim()) cur.kids.push({ text: m[5].trim() });
  }
  if (stack.length !== 1 || pos !== s.length) throw new Error('模板没收尾');
  return top.kids;
}

// 模板里读不到的名字当 undefined，对象读空也不报错，和小程序视图层一样
const soft = (e) => e.replace(/([\w\])])\.(?=[A-Za-z_])/g, '$1?.').replace(/([\w\])])\[/g, '$1?.[');
const run = (e, scope) => new Function('s', `with(s){return (${soft(e)})}`)(new Proxy(scope, { has: (t, k) => typeof k === 'string', get: (t, k) => (k === Symbol.unscopables ? undefined : t[k]) }));
function val(t, scope) {
  const one = /^\{\{([\s\S]*)\}\}$/.exec(t);
  if (one && !one[1].includes('}}')) return run(one[1], scope);
  return t.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = run(e, scope); return v === undefined || v === null ? '' : String(v); });
}

function expand(nodes, scope, dir) {
  const out = [];
  let open = false;
  nodes.forEach((n) => {
    if (n.text !== undefined) { out.push(String(val(n.text, scope))); return; }
    const a = n.attrs;
    if (a['wx:for'] !== undefined) {
      const list = val(a['wx:for'], scope) || [];
      const rest = Object.fromEntries(Object.entries(a).filter(([k]) => !/^wx:(for|key)/.test(k)));
      const [it, ix] = [a['wx:for-item'] || 'item', a['wx:for-index'] || 'index'];
      Object.values(list).forEach((item, index) => out.push(...expand([{ ...n, attrs: rest }], { ...scope, [it]: item, [ix]: index }, dir)));
      return;
    }
    if (a['wx:if'] !== undefined) { open = !!val(a['wx:if'], scope); if (!open) return; }
    else if (a['wx:elif'] !== undefined) { if (open) return; open = !!val(a['wx:elif'], scope); if (!open) return; }
    else if (a['wx:else'] !== undefined) { if (open) return; open = true; }
    if (n.tag === 'wxs' || n.tag === 'import' || n.tag === 'template') return;
    if (n.tag === 'include') { out.push(...tree(path.join(dir, a.src), scope)); return; }
    const kids = expand(n.kids, scope, dir);
    if (n.tag === 'block') { out.push(...kids); return; }
    const attrs = {};
    Object.keys(a).filter((k) => !/^wx:/.test(k)).forEach((k) => { const v = val(a[k], scope); attrs[k] = v === undefined ? null : v; });
    out.push([n.tag, attrs, ...kids]);
  });
  return out;
}
const tree = (file, scope) => expand(parse(fs.readFileSync(file, 'utf8')), scope, path.dirname(file));

const flat = (t) => (typeof t === 'string' ? t : t.slice(2).map(flat).join(' ')).trim();
// 按类名找
function find(list, cls, out = []) {
  list.forEach((t) => {
    if (typeof t === 'string') return;
    if (String(t[1].class || '').split(/\s+/).includes(cls)) out.push(t);
    find(t.slice(2), cls, out);
  });
  return out;
}
module.exports = { tree, find, flat };
