'use strict';
/* WXML → 语法树。node 和浏览器里用同一份（浏览器里由 stage.js 整段塞进去）。 */
(function (root) {
  const VOID = { import: 1, include: 1 };
  function attrs(s) {
    const out = [], re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
    let m;
    while ((m = re.exec(s))) out.push([m[1], m[2] != null ? m[2] : m[3] != null ? m[3] : null]);
    return out;
  }
  const unesc = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  function parse(src) {
    src = src.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ''));
    const top = { tag: '#root', attrs: {}, kids: [] }, stack = [top];
    let i = 0, line = 1;
    const count = (s) => { line += (s.match(/\n/g) || []).length; };
    while (i < src.length) {
      const cur = stack[stack.length - 1];
      if (cur.tag === 'wxs') {
        const e = src.indexOf('</wxs>', i), body = src.slice(i, e < 0 ? src.length : e);
        cur.kids.push({ text: body, line }); count(body); i = e < 0 ? src.length : e + 6; stack.pop(); continue;
      }
      if (src[i] === '<') {
        const m = /^<(\/?)([\w-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/.exec(src.slice(i));
        if (!m) throw new Error('WXML 第 ' + line + ' 行有读不懂的标签');
        if (m[1]) {
          if (cur.tag !== m[2]) throw new Error('WXML 第 ' + line + ' 行：</' + m[2] + '> 对不上 <' + cur.tag + '>');
          stack.pop();
        } else {
          const self = /\/\s*$/.test(m[3]), n = { tag: m[2], attrs: {}, kids: [], line };
          attrs(m[3].replace(/\/\s*$/, '')).forEach(([k, v]) => { n.attrs[k] = v; });
          cur.kids.push(n);
          if (!self && !VOID[n.tag]) stack.push(n);
        }
        count(m[0]); i += m[0].length;
      } else {
        let e = i, d = 0;
        while (e < src.length && (d || src[e] !== '<')) { if (src.startsWith('{{', e)) d = 1; else if (src.startsWith('}}', e)) d = 0; e++; }
        const t = src.slice(i, e);
        if (t.trim()) cur.kids.push({ text: unesc(t), line });
        count(t); i = e;
      }
    }
    if (stack.length > 1) throw new Error('WXML：<' + stack[stack.length - 1].tag + '> 没有关上');
    return top.kids;
  }
  const api = { parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WXML = api;
})(typeof window === 'undefined' ? globalThis : window);
