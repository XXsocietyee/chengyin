/* 小号的小程序壳：真的读 index.wxml、index.wxss，真的跑 index.js。
 * node 里只跑逻辑；浏览器里（window.MINI）还把模板画出来。只支持本组件用到的写法，遇到不认识的就报错。 */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.MINI = make();
}(typeof self === 'undefined' ? this : self, () => {
  /* ---------- 模板 ---------- */
  function parse(src) {
    const s = src.replace(/<!--[\s\S]*?-->/g, '');
    const top = { tag: '#', attrs: {}, kids: [] };
    const stack = [top];
    const re = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
    let m;
    let pos = 0;
    while ((m = re.exec(s))) {
      if (m.index !== pos) throw new Error('模板读不懂：' + s.slice(pos, pos + 60));
      pos = re.lastIndex;
      const cur = stack[stack.length - 1];
      if (m[1]) { if (stack.pop().tag !== m[1]) throw new Error('标签没对上 ' + m[1]); } else if (m[2]) {
        const n = { tag: m[2], attrs: {}, kids: [] };
        for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) n.attrs[a[1]] = a[2] === undefined ? true : a[2];
        cur.kids.push(n);
        if (!m[4]) stack.push(n);
      } else if (m[5].trim()) cur.kids.push({ text: m[5].trim() });
    }
    if (stack.length !== 1 || pos !== s.length) throw new Error('模板没收尾');
    return top.kids;
  }
  const js = (e, scope) => new Function('s', `with(s){return (${e})}`)(scope);
  function val(t, scope) {
    if (t === true) return true;
    const one = /^\{\{([\s\S]*)\}\}$/.exec(t);
    if (one && !one[1].includes('}}')) return js(one[1], scope);
    return t.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = js(e, scope); return v === undefined || v === null ? '' : String(v); });
  }
  function expand(nodes, scope, out) {
    let chain = false;
    nodes.forEach((n) => {
      if (n.text !== undefined) { out.push({ text: String(val(n.text, scope)) }); return; }
      const a = n.attrs;
      if ('wx:for' in a) {
        (val(a['wx:for'], scope) || []).forEach((item, index) => expand([{ ...n, attrs: Object.fromEntries(Object.entries(a).filter(([k]) => !/^wx:(for|key)/.test(k))) }], { ...scope, item, index }, out));
        return;
      }
      if ('wx:if' in a) { chain = !!val(a['wx:if'], scope); if (!chain) return; } else if ('wx:elif' in a) { if (chain) return; chain = !!val(a['wx:elif'], scope); if (!chain) return; } else if ('wx:else' in a) { if (chain) return; chain = true; }
      if (n.tag === 'block') { expand(n.kids, scope, out); return; }
      const el = { tag: n.tag, attrs: {}, on: {}, kids: [] };
      Object.entries(a).forEach(([k, v]) => {
        if (/^wx:/.test(k)) return;
        const ev = /^(bind|catch):?(\w+)$/.exec(k);
        if (ev) el.on[ev[2]] = [v, ev[1] === 'catch']; else el.attrs[k] = val(v, scope);
      });
      expand(n.kids, scope, el.kids);
      out.push(el);
    });
    return out;
  }

  /* ---------- 逻辑 ---------- */
  const same = (a, b) => a === b;
  function create(def, env) {
    const behaviors = (def.behaviors || []).map((b) => b);
    const props = Object.assign({}, ...behaviors.map((b) => b.properties), def.properties);
    const data = {};
    Object.entries(props).forEach(([k, p]) => { data[k] = p && 'value' in p ? p.value : null; });
    Object.assign(data, JSON.parse(JSON.stringify(def.data || {})));
    const c = { data, properties: data, events: [], sets: [] };
    Object.assign(c, ...behaviors.map((b) => b.methods), def.methods);
    const watch = Object.entries(def.observers || {}).map(([k, fn]) => [k.split(',').map((x) => x.trim()), fn]);
    const fire = (keys) => watch.forEach(([names, fn]) => { if (names.some((n) => keys.includes(n))) fn.apply(c, names.map((n) => data[n])); });
    c.setData = (patch) => {
      c.sets.push(patch);
      Object.entries(patch).forEach(([k, v]) => {
        const path = k.split('.');
        let o = data;
        path.slice(0, -1).forEach((x) => { o = o[x]; });
        o[path[path.length - 1]] = v;
      });
      if (env.paint) env.paint(c);
      fire(Object.keys(patch).map((k) => k.split('.')[0]));
    };
    c.triggerEvent = (name, detail) => { c.events.push([name, detail]); if (env.event) env.event(name, detail); };
    c.createIntersectionObserver = (o) => env.io(c, o || {});
    c.createSelectorQuery = () => env.query(c);
    c.give = (patch) => { const same1 = Object.entries(patch).every(([k, v]) => same(data[k], v) && typeof v !== 'object'); Object.assign(data, patch); if (!same1) fire(Object.keys(patch)); if (env.paint) env.paint(c); };
    const life = (n) => def.lifetimes && def.lifetimes[n] && def.lifetimes[n].call(c);
    const pageLife = (n) => def.pageLifetimes && def.pageLifetimes[n] && def.pageLifetimes[n].call(c);
    return { c, life, pageLife };
  }
  function load(run) { let def = null; run((d) => { def = d; }, (b) => b); return def; }

  /* ---------- 画出来 ---------- */
  const px = (t, w) => String(t).replace(/(-?[\d.]+)rpx/g, (_, n) => `${+n * w / 750}px`);
  function patch(host, list, fire) {
    list.forEach((n, i) => {
      let el = host.childNodes[i];
      if (n.text !== undefined) { if (!el || el.nodeType !== 3) { const t = document.createTextNode(n.text); if (el) el.replaceWith(t); else host.append(t); } else if (el.data !== n.text) el.data = n.text; return; }
      const tag = n.tag === 'text' ? 'wx-text' : 'wx-' + n.tag;
      if (!el || el.nodeType !== 1 || el.localName !== tag) { const e = document.createElement(tag); if (el) el.replaceWith(e); else host.append(e); el = e; }
      Array.from(el.attributes).forEach((a) => { if (!(a.name in n.attrs)) el.removeAttribute(a.name); });
      Object.entries(n.attrs).forEach(([k, v]) => { const t = k === 'style' ? px(v, innerWidth) : String(v); if (el.getAttribute(k) !== t) el.setAttribute(k, t); });
      el._on = n.on;
      if (!el._wired) { el._wired = 1; [['click', 'tap'], ['pointerdown', 'touchstart']].forEach(([dom, wx]) => el.addEventListener(dom, (e) => { const h = el._on[wx]; if (!h) return; if (h[1]) e.stopPropagation(); fire(h[0], e); })); }
      patch(el, n.kids, fire);
    });
    while (host.childNodes.length > list.length) host.lastChild.remove();
  }
  function mount(host, def, wxml, given, onEvent) {
    const tree = parse(wxml);
    const env = {
      event: onEvent,
      paint: (c) => patch(host, expand(tree, c.data, []), (name, e) => c[name](e)),
      io(c, o) {
        let margin = '0px';
        let io = null;
        const self = {
          relativeToViewport(m) { if (m) margin = `${m.top || 0}px ${m.right || 0}px ${m.bottom || 0}px ${m.left || 0}px`; return self; },
          observe(sel, cb) { io = new IntersectionObserver((l) => l.forEach((e) => cb({ intersectionRatio: e.intersectionRatio })), { threshold: o.thresholds || [0], rootMargin: margin }); io.observe(host.querySelector(sel)); },
          disconnect() { if (io) io.disconnect(); },
        };
        return self;
      },
      query() {
        const q = { select: (s) => { q.s = s; return q; }, boundingClientRect: (cb) => { q.cb = cb; return q; }, exec: () => setTimeout(() => { const e = host.querySelector(q.s); q.cb(e ? e.getBoundingClientRect() : null); }, 0) };
        return q;
      },
    };
    const made = create(def, env);
    Object.assign(made.c.data, given);
    made.life('attached');
    env.paint(made.c);
    made.life('ready');
    return made;
  }
  return { parse, expand, create, load, px, mount };
}));
