// Tiny WXML/WXSS mirror: each component = shadow root with its WXSS (rpx→px at 390 wide); slots = <slot>.
window.MP = (() => {
  const ROOT = '/x/';  // served root = chengyinhub-xcx
  const cache = {};
  const get = async (p) => cache[p] !== undefined ? cache[p] : (cache[p] = await fetch(ROOT + p).then(r => r.ok ? r.text() : ''));
  const norm = (base, p) => { if (p.startsWith('/')) return p.slice(1); const parts = base.split('/'); parts.pop(); for (const s of p.split('/')) { if (s === '..') parts.pop(); else if (s !== '.') parts.push(s); } return parts.join('/'); };
  async function css(path, seen = new Set()) {
    if (seen.has(path)) return ''; seen.add(path);
    let t = await get(path); let out = '';
    const imps = [...t.matchAll(/@import\s+["']([^"']+)["'];?/g)];
    for (const m of imps) out += await css(norm(path, m[1]), seen);
    t = t.replace(/@import[^;]+;/g, '').replace(/(-?[\d.]+)rpx/g, (_, n) => (parseFloat(n) * 390 / 750).toFixed(3) + 'px');
    return out + t;
  }
  const BASE = 'view,cover-view,scroll-view,swiper,movable-area{display:block} text{display:inline;white-space:pre-wrap} image{display:inline-block;width:300px;height:225px} :host{display:inline} *{-webkit-tap-highlight-color:transparent} button{all:unset;display:block}';
  function fixSelfClose(src) { return src.replace(/<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)\/>/g, '<$1$2></$1>'); }
  function ev(expr, d) { try { const px = new Proxy(d, {has: (t, k) => typeof k === 'string' && !(k in window) , get: (t, k) => k === Symbol.unscopables ? undefined : t[k]}); return Function('d', 'with(d){return (' + expr + ')}')(px); } catch (e) { return undefined; } }
  function interp(s, d) { if (s == null) return s; const m = /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(s); if (m && s.indexOf('}}') === s.lastIndexOf('}}')) return ev(m[1], d); return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, d); return v == null ? '' : String(v); }); }
  const TAG = { view: 'view', text: 'text', 'scroll-view': 'scroll-view', image: 'image', block: null, button: 'button', input: 'input', icon: 'span', 'cover-view': 'view' };
  async function comp(path, props, slotKids, ctxDocStyles) {
    const json = JSON.parse((await get(path + '.json')) || '{}'); const uses = json.usingComponents || {};
    const wxml = await get(path + '.wxml'); const style = await css(path + '.wxss');
    const host = document.createElement('x-' + path.split('/').slice(-2).join('-').replace(/[^a-z0-9-]/gi, '').toLowerCase());
    host.dataset.path = path;
    const sr = host.attachShadow({mode: 'open'}); const st = document.createElement('style'); st.textContent = BASE + style; sr.append(st);
    const tpl = new DOMParser().parseFromString('<body>' + fixSelfClose(wxml.replace(/<wxs[\s\S]*?(<\/wxs>|\/>)/g, '').replace(/<!--[\s\S]*?-->/g, '')) + '</body>', 'text/html').body;
    const data = Object.assign({}, props);
    // wxs stubs
    for (const m of wxml.matchAll(/<wxs[^>]*module="(\w+)"/g)) data[m[1]] = new Proxy({}, {get: () => () => ''});
    await walk(tpl, sr, data, uses, path);
    if (slotKids) for (const k of slotKids) host.append(k);
    return host;
  }
  async function walk(src, dst, d, uses, path) {
    let prevIf = null;
    for (const n of [...src.childNodes]) {
      if (n.nodeType === 3) { const t = interp(n.textContent, d); if (String(t).trim()) dst.append(document.createTextNode(t)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'template' || tag === 'include' || tag === 'import') continue;
      // if chain
      const a = n.getAttribute.bind(n);
      if (n.hasAttribute('wx:if')) { prevIf = !!interp(a('wx:if'), d); if (!prevIf) continue; }
      else if (n.hasAttribute('wx:elif')) { if (prevIf) continue; prevIf = !!interp(a('wx:elif'), d); if (!prevIf) continue; }
      else if (n.hasAttribute('wx:else')) { if (prevIf) { prevIf = null; continue; } prevIf = null; }
      else prevIf = null;
      if (n.hasAttribute('wx:for')) {
        let list = interp(a('wx:for'), d); if (typeof list === 'number') list = Array.from({length: list}, (_, i) => i); list = list || [];
        const iv = a('wx:for-item') || 'item', ix = a('wx:for-index') || 'index';
        const clone = n.cloneNode(true); clone.removeAttribute('wx:for');
        const holder = document.createElement('div'); holder.append(clone);
        for (let i = 0; i < list.length; i++) { const dd = Object.create(d); dd[iv] = list[i]; dd[ix] = i; await walk(holder, dst, dd, uses, path); }
        continue;
      }
      if (tag === 'slot') { const s = document.createElement('slot'); if (n.getAttribute('name')) s.name = n.getAttribute('name'); dst.append(s); continue; }
      if (tag === 'block') { await walk(n, dst, d, uses, path); continue; }
      const attrs = {}; for (const at of n.attributes) { if (/^(wx:|bind|catch|change:|aria-|hover-|data-)/.test(at.name)) continue; attrs[at.name] = at.value === '' && !/^(class|style|src)$/.test(at.name) ? true : interp(at.value, d); }
      if (uses[tag] || (window.MP_COMP && window.MP_COMP[tag])) {
        const p = norm(path, uses[tag] || window.MP_COMP[tag]);
        const props = {}; for (const k in attrs) props[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = attrs[k];
        Object.assign(props, (window.MP_DATA && window.MP_DATA[p]) ? window.MP_DATA[p](props) : {});
        const kids = document.createElement('div'); await walk(n, kids, d, uses, path);
        const el = await comp(p, props, [...kids.childNodes]);
        if (attrs.class) el.className = attrs.class; if (attrs.style) el.setAttribute('style', attrs.style); if (attrs.slot) el.slot = attrs.slot;
        dst.append(el); continue;
      }
      const el = document.createElement(TAG[tag] || tag);
      for (const k in attrs) { if (k === 'class' || k === 'style' || k === 'id' || k === 'slot' || k === 'src') el.setAttribute(k, attrs[k] == null ? '' : (k === 'style' ? String(attrs[k]).replace(/(-?[\d.]+)rpx/g, (_, n) => (parseFloat(n) * 390 / 750).toFixed(3) + 'px') : attrs[k])); }
      await walk(n, el, d, uses, path); dst.append(el);
    }
  }
  return { comp, css, get, BASE };
})();
