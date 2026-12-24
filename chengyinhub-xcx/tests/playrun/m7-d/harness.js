/* 把真的 index.wxml / wxss / wxs / js 放进浏览器跑：小解释器 + wx 替身。只给测试和截图用。
 * page(opts) → 一整页 html。opts.ink = 真笔迹源码（dice/m7-b），不给就用组件里的替身。 */
const fs = require('fs');
const path = require('path');
const DIR = path.resolve(__dirname, '../../../pages/playrun/components/run-card');

function runtime() {
  const cache = {};
  const load = (p) => { if (cache[p]) return cache[p].exports; const m = cache[p] = { exports: {} }; new Function('module', 'exports', 'require', 'wx', 'Component', 'Behavior', SRC[p])(m, m.exports, (r) => load(norm(p, r)), window.wx, window.Component, (b) => b); return m.exports; };
  const norm = (from, r) => { if (/playrun|skins\/|core\//.test(r)) return r.replace(/^[./]+/, '@'); if (from[0] === '@') return '@skins/' + r.slice(2); const a = from.split('/').slice(0, -1); r.split('/').forEach((s) => { if (s === '..') a.pop(); else if (s !== '.') a.push(s); }); return a.join('/'); };
  window.LOAD = load;
  window.LOG = { events: [], sets: 0, saves: 0 };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.createImage = () => { const i = new Image(); return i; }; return c; };
  const W = innerWidth, H = innerHeight, S = window.SAFE;
  window.wx = {
    getWindowInfo: () => ({ windowWidth: W, windowHeight: H, screenHeight: H, statusBarHeight: S.bar, pixelRatio: 3, safeArea: { bottom: H - S.bottom } }),
    getMenuButtonBoundingClientRect: () => ({ bottom: S.top - 4 }),
    createOffscreenCanvas: (o) => (window.NOCANVAS ? null : mk(o.width, o.height)),
    getImageInfo: (o) => { const i = new Image(); i.onload = () => o.success({ path: i.src }); i.onerror = () => o.fail(); i.src = window.ASSET(o.src); },
    canvasToTempFilePath: (o) => { window.LOG.saves += 1; setTimeout(() => { try { if (window.SAVEFAIL > 0) { window.SAVEFAIL -= 1; throw 0; } o.success({ tempFilePath: o.canvas.toDataURL('image/png') }); } catch (e) { o.fail(e); } }, window.SLOW || 0); },
  };
  const ev = (s, d) => new Function('d', 'with(d){return (' + s + ')}')(new Proxy(d, { has: (t, k) => typeof k === 'string' && k !== 'd' && !(k in window && !(k in t)), get: (t, k) => t[k] }));
  const val = (s, d) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(s); if (m && m[1].indexOf('{{') < 0) return ev(m[1], d); return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, d); return v == null ? '' : v; }); };
  function parse(src) {
    const root = { tag: 'root', a: {}, kids: [] }, st = [root]; const re = /<!--[\s\S]*?-->|<(\/)?([\w-]+)((?:[^>"]|"[^"]*")*?)(\/)?>|([^<]+)/g; let m;
    while ((m = re.exec(src))) { const top = st[st.length - 1]; if (m[5]) { if (m[5].trim()) top.kids.push({ text: m[5].trim() }); } else if (m[2]) { if (m[1]) { if (st.length < 2 || top.tag !== m[2]) throw new Error('wxml ' + m[2]); st.pop(); } else { const n = { tag: m[2], a: {}, kids: [] }; m[3].replace(/([\w:-]+)(?:="([^"]*)")?/g, (_, k, v) => { n.a[k] = v === undefined ? 'true' : v; }); top.kids.push(n); if (!m[4]) st.push(n); } } }
    if (st.length !== 1) throw new Error('wxml unclosed'); return root;
  }
  /* 节点按位置复用，过渡才看得见 */
  window.MOUNT = (host, comp, props, wxs, defs) => {
    let def; window.Component = (d) => { def = d; }; delete cache[comp + 'index.js']; load(comp + 'index.js');
    const tree = parse(SRC[comp + 'index.wxml']), c = { data: JSON.parse(JSON.stringify(def.data)), state: {}, _old: {} };
    Object.keys(def.properties).forEach((k) => { c.data[k] = k in props ? props[k] : def.properties[k].value; });
    (def.behaviors || []).concat(def).forEach((x) => Object.assign(c, x.methods));
    c.triggerEvent = (n, d) => { window.LOG.events.push([n, d]); };
    const inst = (el) => ({ setStyle: (s) => { Object.assign(el.style, s); }, getBoundingClientRect: () => el.getBoundingClientRect() });
    const owner = { getState: () => c.state, selectComponent: (s) => { const e = host.querySelector(s); return e && inst(e); }, callMethod: (n, d) => setTimeout(() => c[n](d), 0), requestAnimationFrame: (f) => requestAnimationFrame(f) };
    const draw = (list, d, el) => { let last = false; const out = [];
      const one = (n, d) => { if (n.text) { out.push([null, val(n.text, d)]); return; } if (n.tag === 'wxs') return; if (n.tag === 'block' || n.tag === 'pan-gesture-handler') { n.kids.forEach(step(d)); return; } out.push([n, d]); };
      const step = (d) => { let last2 = false; return (n) => { if (n.a) { if ('wx:if' in n.a) { last2 = !!val(n.a['wx:if'], d); if (!last2) return; } else if ('wx:elif' in n.a) { if (last2) return; last2 = !!val(n.a['wx:elif'], d); if (!last2) return; } else if ('wx:else' in n.a) { if (last2) return; } if (n.a['wx:for']) { (val(n.a['wx:for'], d) || []).forEach((item, index) => one(n, Object.assign({}, d, { item, index }))); return; } } one(n, d); }; };
      list.forEach(step(d));
      out.forEach(([n, d], i) => { let e = el.childNodes[i]; if (!n) { if (!e || e.nodeType !== 3) { const t = document.createTextNode(d); e ? el.replaceChild(t, e) : el.append(t); } else if (e.data !== String(d)) e.data = d; return; }
        const cls = val(n.a.class || '', d), key = n.tag + '|' + cls.split(' ')[0]; if (!e || e._k !== key) { const x = document.createElement(n.tag === 'image' ? 'img' : 'div'); x._k = key; e ? el.replaceChild(x, e) : el.append(x); e = x; Object.keys(n.a).forEach((k) => { const m = /^(?:bind|catch):?(\w+)$/.exec(k); if (m) x.addEventListener(m[1] === 'tap' ? 'click' : m[1] === 'error' ? 'error' : m[1], (q) => { const f = val(n.a[k], x._d); const o = { touches: q.touches, currentTarget: { dataset: x._ds } }; if (typeof f === 'function') f(o, owner); else if (f && c[f]) c[f](o); }); }); }
        e._d = d; e._ds = {}; if (e.className !== cls) e.className = cls; const css = val(n.a.style || '', d); if (e._css !== css) { e._css = css; e.style.cssText = css; }
        Object.keys(n.a).forEach((k) => { if (k.indexOf('data-') === 0) e._ds[k.slice(5)] = val(n.a[k], d); if (k.indexOf('aria-') === 0) { const v = val(n.a[k], d); if (k === 'aria-role') e.setAttribute('role', v); else e.setAttribute(k, v); } });
        if (n.tag === 'image') { const s = window.ASSET(val(n.a.src || '', d)); if (e.getAttribute('src') !== s) e.src = s; const m = val(n.a.mode || '', d); e.style.objectFit = m === 'aspectFill' ? 'cover' : m === 'aspectFit' ? 'contain' : 'fill'; }
        draw(n.kids, d, e); Object.keys(n.a).forEach((k) => { if (k.indexOf('change:') === 0) { const v = val(n.a[k.slice(7)], d); if (e['_c' + k] !== v) { const o = e['_c' + k]; e['_c' + k] = v; val(n.a[k], d)(v, o, owner, inst(e)); } } }); });
      while (el.childNodes.length > out.length) el.lastChild.remove(); };
    const paint = () => draw(tree.kids, Object.assign({}, c.data, wxs || {}), host);
    c.setData = (o, cb) => { window.LOG.sets += 1; Object.assign(c.data, o); paint(); cb && cb(); };
    c.set = (o) => { Object.assign(c.data, o); paint(); Object.keys(def.observers).forEach((k) => def.observers[k].call(c)); };
    paint(); def.lifetimes.attached.call(c); c.kill = () => def.lifetimes.detached.call(c); return c;
  };
}

function page(o) {
  const src = {};
  fs.readdirSync(DIR).concat(['trio/index.js', 'trio/index.wxml']).filter((f) => /\.(js|wxml|wxs)$/.test(f)).forEach((f) => { src[f] = fs.readFileSync(path.join(DIR, f), 'utf8'); });
  ['skins/assets-manifest.js', 'skins/index.js', 'skins/table.js', 'core/look.js', 'core/pet.js'].forEach((f) => { src['@' + f] = fs.readFileSync(path.join(DIR, '../..', f), 'utf8'); });
  src['ink.js'] = fs.readFileSync(path.join(DIR, '../story-echo/ink.js'), 'utf8');
  const css = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8') + fs.readFileSync(path.join(DIR, 'trio/index.wxss'), 'utf8');
  const safe = JSON.stringify(src).replace(/</g, '\\u003c');
  return '<!DOCTYPE html><meta charset="utf-8"><style>@font-face{font-family:Rub;src:url(/fonts/mashan.woff2)}html,body{margin:0;height:100%;overflow:hidden}#host{position:relative;width:100vw;height:100vh;font-family:-apple-system,"PingFang SC","Helvetica Neue","Noto Sans SC",sans-serif}' + css + '</style><div id="host"></div><script>window.SAFE=' + JSON.stringify(o.safe) + ';window.ASSET=function(s){var p=/pets5-1\\/(\\w+)\\/(\\w+)@small/.exec(s);return p?"/pets/"+p[1]+"-"+p[2]+".webp":s==="sample/route.png"&&window.ROUTE?window.ROUTE:/^sample\\//.test(s)?"/"+s:s};var getDate=function(){return new Date()};var SRC=' + safe + ';(' + runtime.toString() + ')();</script>';
}

module.exports = { page, DIR };
