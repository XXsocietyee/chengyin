/* 只给测试和截图用：在浏览器里跑小程序组件的真代码（index.js / wxml / wxss），不是另写一份样子。
   只认这两个组件用到的写法：wx:if / elif / else、wx:for、{{}}、bindtap、bind:事件、canvas、image。 */
/* global window, document, DOMParser, IntersectionObserver, FILES, W */
(function () {
  const defs = {}, mods = {};
  const join = (from, to) => { const a = from.split('/').slice(0, -1); to.split('/').forEach((s) => { if (s === '..') a.pop(); else if (s !== '.') a.push(s); }); return a.join('/'); };
  function load(p) {
    if (mods[p]) return mods[p].exports;
    const m = mods[p] = { exports: {} };
    // eslint-disable-next-line no-new-func
    new Function('module', 'exports', 'require', 'Component', 'Behavior', FILES[p])(m, m.exports, (q) => load(join(p, q.endsWith('.js') ? q : q + '.js')), (d) => { (d.behaviors || []).forEach((x) => { d.properties = Object.assign({}, x.properties, d.properties); d.methods = Object.assign({}, x.methods, d.methods); }); defs[p.replace(/\/index\.js$/, '')] = d; }, (d) => d);
    return m.exports;
  }
  window.wx = {
    getWindowInfo: () => ({ pixelRatio: 2, windowWidth: innerWidth, windowHeight: innerHeight }),
    createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }),
    canvasToTempFilePath: (o) => { window.shotsMade = (window.shotsMade || 0) + 1; o.success({ tempFilePath: o.canvas.toDataURL() }); },
  };
  const rpx = (s) => String(s).replace(/(-?[\d.]+)rpx/g, (_, n) => (n * W) / 750 + 'px');
  const parse = (src) => new DOMParser().parseFromString('<r xmlns:wx="w" xmlns:bind="b">' + src.replace(/<!--[\s\S]*?-->/g, '').replace(/&/g, '&amp;').replace(/wx:else(?=[\s>])/g, 'wx:else=""') + '</r>', 'text/xml').documentElement;
  // eslint-disable-next-line no-new-func
  const ev = (e, s) => new Function('s', 'with(s){return (' + e + ')}')(s);
  const val = (t, s) => { const one = /^\{\{([\s\S]*)\}\}$/.exec(t); if (one && one[1].indexOf('}}') < 0) return ev(one[1], s); return t.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, s); return v == null ? '' : v; }); };
  const TAG = { view: 'div', text: 'span', image: 'img', canvas: 'canvas' };

  function tree(n, s, out) {
    let hit = false;
    [...n.childNodes].forEach((c) => {
      if (c.nodeType === 3) { const t = c.nodeValue.replace(/\s*\n\s*/g, ''); if (t) out.push({ t: String(val(t, s) == null ? '' : val(t, s)) }); return; }
      const g = (k) => c.getAttribute(k);
      if (g('wx:for') == null) {
        if (g('wx:if') != null) { hit = !!val(g('wx:if'), s); if (!hit) return; } else if (g('wx:elif') != null) { if (hit) return; hit = !!val(g('wx:elif'), s); if (!hit) return; } else if (g('wx:else') != null) { if (hit) return; }
        node(c, s, out);
      } else (val(g('wx:for'), s) || []).forEach((item, index) => { const q = Object.create(s); q[g('wx:for-item') || 'item'] = item; q[g('wx:for-index') || 'index'] = index; if (g('wx:if') == null || val(g('wx:if'), q)) node(c, q, out); });
    });
    return out;
  }
  function node(c, s, out) {
    if (c.nodeName === 'block') { tree(c, s, out); return; }
    const v = { n: c.nodeName, a: {}, on: {}, kids: tree(c, s, []) };
    [...c.attributes].forEach((a) => { const k = a.name; if (k.startsWith('wx:')) return; if (/^bind/.test(k)) v.on[k.replace(/^bind:?/, '')] = a.value; else v.a[k] = val(a.value, s); });
    out.push(v);
  }
  function patch(host, list, inst) {
    list.forEach((v, i) => {
      let el = host.childNodes[i];
      if (v.t != null) { if (!el || el.nodeType !== 3) { const t = document.createTextNode(v.t); el ? host.replaceChild(t, el) : host.appendChild(t); } else if (el.nodeValue !== v.t) el.nodeValue = v.t; return; }
      if (!el || el._n !== v.n + (v.a.class || '').split(' ')[0]) {
        const e = document.createElement(TAG[v.n] || 'div'); e._n = v.n + (v.a.class || '').split(' ')[0];
        if (el) { kill(el); host.replaceChild(e, el); } else host.appendChild(e);
        el = e;
        if (!TAG[v.n]) el._c = make(join(inst._path + '/index.json', inst._uses[v.n]).replace(/\/index$/, ''), el, v.a, (n, d) => v.on[n] && inst[v.on[n]]({ detail: d }));
        Object.keys(v.on).forEach((n) => { if (TAG[v.n]) el.addEventListener(n === 'tap' ? 'click' : n, () => inst[v.on[n]]({ currentTarget: { dataset: el.dataset }, detail: {} })); });
      }
      if (el._c) { el._c._props(v.a); return; }
      Object.keys(v.a).forEach((k) => {
        const x = v.a[k];
        if (k === 'style') { if (el._st !== x) { el._st = x; el.style.cssText = rpx(x); } } else if (k === 'class') { if (el.className !== x) el.className = x; } else if (k === 'aria-role') el.setAttribute('role', x === 'text' ? 'group' : x); else if (k === 'mode') el.style.objectFit = 'cover'; else if (el.getAttribute(k) !== String(x)) el.setAttribute(k, x);
      });
      patch(el, v.kids, inst);
    });
    while (host.childNodes.length > list.length) { kill(host.lastChild); host.removeChild(host.lastChild); }
  }
  const kill = (el) => { if (el._c) el._c._dead(); [...(el.childNodes || [])].forEach(kill); };
  const setPath = (o, p, v) => { const ks = p.replace(/\[(\d+)\]/g, '.$1').split('.'); let q = o; ks.slice(0, -1).forEach((k) => { q = q[k]; }); q[ks[ks.length - 1]] = v; };

  function make(path, host, props, emit) {
    load(path + '/index.js');
    const d = defs[path], me = Object.assign({}, d.methods), tpl = parse(FILES[path + '/index.wxml']);
    me._path = path; me._uses = JSON.parse(FILES[path + '/index.json']).usingComponents || {};
    me.data = JSON.parse(JSON.stringify(d.data || {})); me.properties = me.data;
    const names = Object.keys(d.properties);
    names.forEach((k) => { me.data[k] = props[k] === undefined ? d.properties[k].value : props[k]; });
    const watch = (keys) => Object.keys(d.observers || {}).forEach((o) => { if (o.split(',').some((k) => keys.indexOf(k.trim()) >= 0)) d.observers[o].call(me); });
    const draw = () => patch(host, tree(tpl, me.data, []), me);
    me.setData = (o, cb) => { Object.keys(o).forEach((k) => setPath(me.data, k, o[k])); draw(); if (cb) Promise.resolve().then(() => cb.call(me)); };
    me.triggerEvent = (n, x) => emit(n, x);
    me._props = (a) => { const ch = names.filter((k) => a[k] !== undefined && a[k] !== me.data[k]); if (!ch.length) return; ch.forEach((k) => { me.data[k] = a[k]; }); draw(); watch(ch); };
    me._dead = () => d.lifetimes.detached && d.lifetimes.detached.call(me);
    me.createSelectorQuery = () => {
      const jobs = [], q = { select: (s) => { const el = () => host.querySelector(s), rect = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }; return {
        fields: (f, cb) => { jobs.push([() => { const e = el(); return e && (f.node ? { node: e } : Object.assign(rect(e), { fontSize: getComputedStyle(e).fontSize })); }, cb]); return q; },
        boundingClientRect: (cb) => { jobs.push([() => { const e = el(); return e && rect(e); }, cb]); return q; } }; },
      exec: (cb) => setTimeout(() => { const r = jobs.map((j) => { const v = j[0](); if (j[1]) j[1](v); return v; }); if (cb) cb(r); }, 0) };
      return q;
    };
    me.createIntersectionObserver = (o) => { let io; const r = { relativeToViewport: () => r, observe: (s, fn) => { io = new IntersectionObserver((es) => es.forEach((e) => fn({ intersectionRatio: e.isIntersecting ? Math.max(e.intersectionRatio, 0.0001) : 0 })), { threshold: o.thresholds }); io.observe(host.querySelector(s)); }, disconnect: () => io && io.disconnect() }; return r; };
    if (d.lifetimes.created) d.lifetimes.created.call(me);
    draw();
    setTimeout(() => d.lifetimes.ready.call(me), 0);
    return me;
  }
  window.mount = (name, host, props) => {
    const events = [], c = make('pages/playrun/components/' + name, host, props, (n, d) => { if (!(n === 'act' && d.type === 'far')) events.push(n === 'act' ? 'act:' + d.type : n === 'feel' ? 'feel:' + d.name : n, d); });   // far 只是让屏上那条让开，另有 q-11/three.test.js 查
    return { events, set: (p) => c._props(p), kill: () => c._dead(), c };
  };
  window.load = load;
  window.rpx = rpx;
}());
