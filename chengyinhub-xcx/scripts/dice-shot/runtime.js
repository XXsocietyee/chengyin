// 小组件运行时：把 PACK 里的组件画进 #phone。只做截图用得到的那部分，没做的报错写清名字。
// 在网页里跑，依赖 PACK（compile.js）、makeVTime（vtime.js）、WXSS（wxss.js）、makeWx（runtime-wx.js）。
window.openComponent = async function openComponent(o) {
  'use strict';
  const { box, W, H, vt } = o;
  const log = { warn: new Set(), errors: [], events: [], calls: [] };
  const R = { W, H, vt, box, log, insts: new Set(), eyes: new Set(), bus: new Map() };
  const warn = (m) => log.warn.add(m);
  const nope = (m) => { const e = new Error(m); log.errors.push(e.message); return e; };
  R.warn = warn; R.nope = nope;
  const tall = H >= 800;
  R.safe = { top: tall ? 47 : 20, bottom: tall ? 34 : 0 };

  /* ---- 单位、地址 ---- */
  const units = (css) => css
    .replace(/(-?\d*\.?\d+)rpx\b/g, (m, n) => `${Math.round(n * W / 750 * 1000) / 1000}px`)
    .replace(/(?:env|constant)\(\s*safe-area-inset-(\w+)\s*(?:,[^)]*)?\)/g, (m, k) => `${R.safe[k] || 0}px`);
  const fsUrl = (p) => (location.protocol === 'file:' ? `file://${encodeURI(p)}` : `/fs${encodeURI(p)}`);
  R.url = (src, dir) => {
    let s = String(src);
    const map = (o.scene && o.scene.assets) || {};
    const key = Object.keys(map).find((k) => s.startsWith(k));
    if (key !== undefined) { s = map[key] + s.slice(key.length); if (/^\.\.?\//.test(s)) return fsUrl(join(PACK.demoDir, s)); }
    if (/^(data:|https?:|blob:|wxfile:)/.test(s)) return s;
    return fsUrl(s.startsWith('/') ? PACK.xcx + s : join(dir, s));
  };
  function join(dir, p) { const a = dir.split('/'); p.split('/').forEach((x) => { if (x === '..') a.pop(); else if (x && x !== '.') a.push(x); }); return a.join('/'); }
  const srcProp = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  R.image = (dir) => {
    const im = new Image();
    let done = null;
    let raw = '';
    const end = () => { if (done) done(); done = null; };
    im.addEventListener('load', end); im.addEventListener('error', end);
    Object.defineProperty(im, 'src', { get: () => raw, set(v) { end(); raw = v; if (!v) { im.removeAttribute('src'); return; } done = vt.hold(); srcProp.set.call(im, R.url(v, dir)); } });
    return im;
  };

  /* ---- 样式 ---- */
  const sheet = document.createElement('style');
  sheet.textContent = `:where(wx-view,wx-scroll-view,wx-host,wx-canvas,wx-button,wx-input,wx-textarea){display:block}
wx-root-portal{display:contents}
:where(wx-text){display:inline;white-space:pre-line}
:where(wx-image){display:inline-block;width:320px;height:240px;overflow:hidden;position:relative}
wx-image>img{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
:where(wx-canvas){width:300px;height:150px;position:relative}
wx-canvas>canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
:where(wx-scroll-view){overflow:hidden}
wx-scroll-view::-webkit-scrollbar{display:none}
:where(wx-button){box-sizing:border-box;position:relative;margin:0 auto;padding:8px 24px;font-size:17px;font-weight:700;line-height:1.41176471;border-radius:4px;text-align:center;overflow:hidden;color:#06ae56;background-color:#f2f2f2}
:where(wx-slider){display:block;margin:10px 18px;height:28px}
wx-slider>input{display:block;width:100%;height:100%;margin:0;accent-color:#07c160}
:where(wx-input){height:1.4rem;overflow:hidden}
wx-input>input,wx-textarea>textarea{all:unset;display:block;width:100%;height:100%;font:inherit;color:inherit;text-align:inherit;caret-color:transparent}
[hidden]{display:none!important}
${Object.entries(PACK.comps).map(([, c]) => units(c.css).replace(/asset:([^"')]+)/g, (m, p) => fsUrl(p))).join('\n')}`;
  box.appendChild(sheet);
  const checked = new Set();
  function checkInline(css, who) {
    if (checked.has(css)) return;
    checked.add(css);
    css.split(/;(?![^(]*\))/).forEach((d) => {
      const k = d.indexOf(':');
      if (k < 0) { if (d.trim()) warn(`${who} 的 style 里有一截不是「属性:值」：${d.trim().slice(0, 60)}`); return; }
      WXSS.checkDecl(d.slice(0, k), d.slice(k + 1)).forEach(([lv, m]) => (lv === 'error' ? nope(`${who} 的 style：${m}`) : warn(`${who} 的 style：${m}`)));
    });
  }

  /* ---- 模块 ---- */
  const cache = {};
  let making = null;
  const VMath = Object.create(Math);
  let seed = 20261223;
  VMath.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const appData = { globalData: {} };
  const app = new Proxy(appData, { get: (t, k) => { if (k in t || typeof k === 'symbol') return t[k]; throw nope(`getApp().${k} 没有假的，在 demo.js 的场景里写 app: { ${k}: … }`); } });
  const Behavior = (d) => ({ __behavior: true, d });
  const wx = makeWx(R, (sel) => query(sel));
  function load(i) {
    if (cache[i]) return cache[i].exports;
    const m = cache[i] = { exports: {} };
    const [fn, deps] = PACK.mods[i];
    const req = (k) => { if (!(k in deps)) throw nope(`${PACK.files[i]} 引用了 ${k}，打包时没看到（require 里要写死字符串）`); return load(deps[k]); };
    req.async = (k) => Promise.resolve().then(() => req(k));
    fn.call(undefined, m, m.exports, req, wx, (d) => { if (!making) throw nope(`${PACK.files[i]} 不该在这时调 Component`); making.d = d; }, Behavior,
      () => app, () => [{ route: 'pages/play/index', options: {} }], vt.setTimeout, vt.clear, vt.setInterval, vt.clear, vt.Date, VMath,
      (...a) => new vt.Date(...a), (p, f) => new RegExp(p, f));
    return m.exports;
  }

  const demo = load(PACK.demo);
  o.scene = SCENES(demo)[o.name];
  Object.assign(appData, o.scene.app);
  if (o.scene.wx) Object.assign(R.fake, o.scene.wx);

  /* ---- 组件定义 ---- */
  const LIFE = ['created', 'attached', 'ready', 'moved', 'detached', 'error'];
  const KNOWN = new Set(['properties', 'data', 'observers', 'methods', 'behaviors', 'lifetimes', 'pageLifetimes', 'options', 'externalClasses', ...LIFE]);
  const defs = {};
  function defOf(id) {
    if (defs[id]) return defs[id];
    const pack = PACK.comps[id];
    const was = making;
    making = {};
    load(pack.js);
    const raw = making.d;
    making = was;
    if (!raw) throw nope(`${pack.name}.js 里没有 Component({…})`);
    const def = { id, pack, name: pack.name, props: {}, data: {}, methods: {}, obs: [], life: {}, page: {}, classes: [], options: {}, has: new Set() };
    LIFE.forEach((k) => { def.life[k] = []; });
    const take = (d) => {
      Object.keys(d).forEach((k) => { if (!KNOWN.has(k)) throw nope(`${pack.name}：截图工具没实现 Component 的 ${k}`); });
      (d.behaviors || []).forEach((b) => { if (!b || !b.__behavior) throw nope(`${pack.name}：截图工具没实现内置 behavior ${b}`); if (!def.has.has(b)) { def.has.add(b); take(b.d); } });
      Object.entries(d.properties || {}).forEach(([k, p]) => { def.props[k] = p && typeof p === 'object' ? p : { type: p }; });
      Object.entries(d.data || {}).forEach(([k, v]) => { def.data[k] = v; });
      Object.assign(def.methods, d.methods);
      Object.entries(d.observers || {}).forEach(([k, fn]) => def.obs.push({ paths: k.split(',').map((s) => s.trim()), fn }));
      LIFE.forEach((k) => { const fn = (d.lifetimes && d.lifetimes[k]) || d[k]; if (fn) def.life[k].push(fn); });
      Object.keys(d.lifetimes || {}).forEach((k) => { if (!LIFE.includes(k)) throw nope(`${pack.name}：没有 lifetimes.${k}`); });
      Object.entries(d.pageLifetimes || {}).forEach(([k, fn]) => { (def.page[k] = def.page[k] || []).push(fn); });
      def.classes.push(...(d.externalClasses || []));
      Object.assign(def.options, d.options);
    };
    take(raw);
    def.wxs = Object.fromEntries(Object.entries(pack.view.wxs).map(([k, f]) => [k, load(PACK.files.indexOf(f))]));
    defs[id] = def;
    return def;
  }

  /* ---- 数据 ---- */
  const copy = (v) => {
    if (Array.isArray(v)) return v.map(copy);
    if (v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]));
    return v;
  };
  const blankOf = (type) => (type === String ? '' : type === Number ? 0 : type === Boolean ? false : type === Array ? [] : null);
  function fitType(def, k, v) {
    const p = def.props[k];
    const types = [p.type, ...(p.optionalTypes || [])];
    if (p.type === null || p.type === undefined) return v === undefined ? null : v;
    const fits = (t) => (t === null || (t === String && typeof v === 'string') || (t === Number && typeof v === 'number') || (t === Boolean && typeof v === 'boolean') || (t === Array && Array.isArray(v)) || (t === Object && typeof v === 'object' && !Array.isArray(v)));
    if (types.some(fits)) return v;
    const first = p.value !== undefined ? copy(p.value) : blankOf(p.type);
    if (v === undefined) return first;
    if (v !== null || (p.type !== Object && p.type !== Boolean)) warn(`${def.name} 的属性 ${k} 收到 ${v === null ? 'null' : Array.isArray(v) ? '数组' : typeof v}，类型不对`);
    if (p.type === String) return v === null ? first : String(v);
    if (p.type === Number) return Number.isFinite(Number(v)) && v !== null ? Number(v) : first;
    if (p.type === Boolean) return !!v;
    return p.type === Array ? [] : null;
  }
  const pathOf = (k) => k.replace(/\[(\d+)\]/g, '.$1').split('.');
  function put(data, k, v) {
    const p = pathOf(k);
    let at = data;
    for (let i = 0; i < p.length - 1; i += 1) { if (at[p[i]] === null || typeof at[p[i]] !== 'object') at[p[i]] = /^\d+$/.test(p[i + 1]) ? [] : {}; at = at[p[i]]; }
    at[p[p.length - 1]] = v;
  }
  const peek = (data, k) => pathOf(k).reduce((a, x) => (a === null || a === undefined ? undefined : a[x]), data);
  const touches = (want, set) => {
    if (want === '**') return true;
    const deep = want.endsWith('.**');
    const a = pathOf(deep ? want.slice(0, -3) : want).join('.');
    const b = pathOf(set).join('.');
    return a === b || a.startsWith(`${b}.`) || (deep && b.startsWith(`${a}.`));
  };
  let depth = 0;
  function update(inst, patch, fromProps) {
    if (inst.dead) return;
    const { def } = inst;
    const keys = Object.keys(patch);
    const olds = {};
    keys.forEach((k) => {
      const head = pathOf(k)[0];
      if (def.props[head]) olds[head] = inst.data[head];
      put(inst.data, k, k in def.props ? fitType(def, k, copy(patch[k])) : copy(patch[k]));
    });
    depth += 1;
    if (depth > 60) { depth = 0; throw nope(`${def.name} 的 observers 和 setData 转圈了`); }
    inst.hold += 1;
    try {
      if (inst.up) {
        def.obs.forEach((x) => { if (x.paths.some((p) => keys.some((k) => touches(p, k)))) x.fn.apply(inst.self, x.paths.map((p) => (p === '**' ? inst.data : peek(inst.data, p.replace(/\.\*\*$/, ''))))); });
        if (fromProps) Object.keys(olds).forEach((k) => { let f = def.props[k].observer; if (typeof f === 'string') f = def.methods[f]; if (f) f.call(inst.self, inst.data[k], olds[k], [k]); });
      }
    } finally { inst.hold -= 1; depth -= 1; }
    if (!inst.hold && inst.drawn) render(inst);
  }

  /* ---- 组件实例 ---- */
  const waiting = [];
  const settled = []; // 排好版以后再做的：scroll-top 之类
  function make(id, el, given, slots, owner) {
    const def = defOf(id);
    const inst = { def, el, slots, owner, hold: 0, data: copy(def.data), props: given };
    Object.keys(def.props).forEach((k) => { const p = def.props[k]; inst.data[k] = p.value !== undefined ? copy(p.value) : blankOf(p.type); });
    const self = {
      get data() { return inst.data; },
      get properties() { return inst.data; },
      is: def.name, renderer: 'webview',
      get id() { return el.id; },
      get dataset() { return el.ds || {}; },
      setData(patch, cb) { if (!patch || typeof patch !== 'object') throw nope(`${def.name} 的 setData 要给对象`); update(inst, patch); if (cb) Promise.resolve().then(() => guard(() => cb.call(self))); },
      groupSetData(fn) { inst.hold += 1; try { fn.call(self); } finally { inst.hold -= 1; } if (!inst.hold && inst.drawn) render(inst); },
      triggerEvent(name, detail, opt) { fire(el, name, detail === undefined ? {} : detail, { ...opt, host: true }); },
      createSelectorQuery: () => query(inst),
      createIntersectionObserver: (opt) => wx.createIntersectionObserver(self, opt),
      selectComponent: (s) => { const c = find(inst, s).find((e) => e.inst); return c ? c.inst.self : null; },
      selectAllComponents: (s) => find(inst, s).filter((e) => e.inst).map((e) => e.inst.self),
      selectOwnerComponent: () => (owner ? owner.self : null),
      hasBehavior: (b) => def.has.has(b),
      getPageId: () => 'pageId:1',
    };
    ['animate', 'clearAnimation', 'applyAnimatedStyle', 'clearAnimatedStyle', 'createMediaQueryObserver', 'getRelationNodes', 'setUpdatePerformanceListener', 'getOpenerEventChannel', 'getTabBar'].forEach((k) => { self[k] = () => { throw nope(`${def.name} 用了 this.${k}，截图工具没实现`); }; });
    Object.assign(self, def.methods);
    inst.self = self;
    self.__inst = inst;
    el.inst = inst;
    R.insts.add(inst);
    inst.up = true;
    life(inst, 'created');
    const first = {};
    Object.keys(given).forEach((k) => { if (k in def.props) first[k] = given[k]; });
    if (Object.keys(first).length) update(inst, first, true);
    inst.drawn = true;
    render(inst);
    waiting.push(inst);
    return inst;
  }
  function guard(fn) { try { return fn(); } catch (e) { log.errors.push(e.message); console.error(e.stack || String(e)); return undefined; } }
  const life = (inst, k) => inst.def.life[k].forEach((fn) => guard(() => fn.call(inst.self)));
  const page = (inst, k, ...a) => (inst.def.page[k] || []).forEach((fn) => guard(() => fn.apply(inst.self, a)));
  function flush() { // 进了页面以后：attached（父在前）→ 页面 show → ready（子在前）
    while (waiting.length) {
      const list = waiting.splice(0);
      list.forEach((i) => { if (!i.dead) { i.live = true; life(i, 'attached'); } });
      if (!R.shown) list.forEach((i) => !i.dead && page(i, 'show'));
      list.reverse().forEach((i) => !i.dead && life(i, 'ready'));
    }
    settled.splice(0).forEach((fn) => fn());
  }
  function kill(v) {
    if (v.kids) v.kids.forEach(kill);
    const { el } = v;
    if (el && el.inst) { const i = el.inst; (i.tree || []).forEach(kill); if (!i.dead) { i.dead = i.live !== undefined; life(i, 'detached'); i.dead = true; R.insts.delete(i); } }
    if (el && el.canvas) R.dropCanvas(el.canvas);
    if (el && el.portalAnchor) { unmountPortal(el); el.remove(); }
  }

  /* ---- 画 ---- */
  const val = (x, s) => (typeof x === 'function' ? x(s) : x);
  function expand(nodes, s, pre, out, inst) {
    nodes.forEach((n) => {
      if (n.n === 'text') { const x = val(n.x, s); out.push({ k: pre + n.i, t: '#text', x: x === null || x === undefined ? '' : String(x) }); } else if (n.n === 'block') expand(n.c, s, pre, out, inst);
      else if (n.n === 'if') { const arm = n.b.find(([c]) => c === null || val(c, s)); if (arm) expand([arm[1]], s, pre, out, inst); } else if (n.n === 'for') {
        let list = val(n.e, s);
        if (typeof list === 'number') list = Array.from({ length: list }, (_, i) => i);
        if (typeof list === 'string') list = Array.from(list);
        const obj = list && typeof list === 'object' && !Array.isArray(list);
        const names = obj ? Object.keys(list) : null;
        const used = new Set();
        (obj ? names.map((k) => list[k]) : list || []).forEach((item, i) => {
          let key = n.key === null ? `#${i}` : n.key === '*this' ? String(item) : item && typeof item === 'object' ? item[n.key] : undefined;
          if (key === undefined) { warn(`${inst.def.name}.wxml:${n.line} wx:key="${n.key}" 在每一项里取不到，真机上会撞`); key = `#${i}`; }
          if (used.has(key)) { warn(`${inst.def.name}.wxml:${n.line} wx:key 重复：${key}`); key = `${key}#${i}`; }
          used.add(key);
          expand([n.c], { v: { [n.item]: item, [n.index]: obj ? names[i] : i }, up: s }, `${pre}${n.i}:${key}/`, out, inst);
        });
      } else if (n.n === 'tpl') {
        const name = val(n.is, s);
        const body = inst.def.pack.view.tpl[name];
        if (!body) throw nope(`${inst.def.name}：没有叫 ${name} 的 <template>`);
        expand(body, { v: (n.d && val(n.d, s)) || {}, up: { v: inst.def.wxs } }, `${pre}${n.i}~`, out, inst);
      } else if (n.n === 'slot') {
        const name = val(n.name, s) || '';
        const multi = inst.def.options.multipleSlots;
        (inst.slots || []).forEach((v) => { if (!multi || ((v.a && v.a.slot) || '') === name) out.push(v); });
      } else {
        const a = {};
        n.a.forEach(([k, x]) => { a[k] = val(x, s); });
        const kids = [];
        expand(n.c, s, pre, kids, inst);
        out.push({ k: `${pre}${n.i}`, t: n.t, comp: n.comp, a, on: n.on.map(([m, e, x]) => [m, e, val(x, s)]), ch: n.ch.map(([k, x]) => [k, val(x, s)]), kids, owner: inst });
      }
    });
    return out;
  }
  function render(inst) {
    if (inst.drawing) { inst.again = true; return; }
    inst.drawing = true;
    try {
      let n = 0;
      do {
        inst.again = false;
        n += 1;
        if (n > 50) throw nope(`${inst.def.name} 一直在重画，停不下来`);
        const tree = expand(inst.def.pack.view.nodes, { v: inst.def.wxs, up: { v: inst.data } }, '', [], inst);
        patchKids(inst.el, inst.tree || [], tree);
        inst.tree = tree;
      } while (inst.again && !inst.dead);
    } finally { inst.drawing = false; }
    if (R.started) flush();
  }
  // 原位留锚点，根上复用同一棵子树。组件查询和事件冒泡仍沿声明位置走。
  const parentOf = el => (el.portalAnchor || el).parentElement;
  function unmountPortal(el) {
    el.owner.portals.delete(el);
    el.portalAnchor.remove();
    el.portalAnchor = null;
  }
  function placePortal(el, enabled) {
    if (enabled && !el.portalAnchor) {
      el.portalAnchor = document.createComment('root-portal');
      (el.owner.portals ||= new Set()).add(el);
      box.appendChild(el);
    } else if (!enabled && el.portalAnchor) unmountPortal(el);
    return el.portalAnchor || el;
  }
  function patchKids(el, olds, news) {
    if (olds === news) return;
    const map = new Map(olds.map((v) => [v.k, v]));
    const same = news.map((v) => { const old = map.get(v.k); if (old && old.t === v.t && (old === v || old.owner === v.owner)) { map.delete(v.k); return old; } return null; });
    map.forEach((v) => { kill(v); v.el.remove(); });
    let prev = null;
    news.forEach((v, i) => {
      const old = same[i];
      if (old) { if (old !== v) patch(old, v); } else born(v);
      const node = !v.comp && v.t === 'root-portal' ? placePortal(v.el, v.a.enable ?? true) : v.el;
      const ref = prev ? prev.nextSibling : el.firstChild;
      if (node !== ref) el.insertBefore(node, ref);
      prev = node;
    });
  }
  const LEAFS = {
    image(el) {
      const im = R.image(el.owner.def.pack.dir);
      im.alt = '';
      im.addEventListener('load', () => { el.fitImage(); fire(el, 'load', { width: im.naturalWidth, height: im.naturalHeight }); });
      im.addEventListener('error', () => { if (im.src) fire(el, 'error', { errMsg: `图没取到 ${im.src.slice(0, 80)}` }); });
      el.img = im;
      el.fitImage = () => {
        const m = el.at.mode || 'scaleToFill';
        const fit = { scaleToFill: 'fill', aspectFit: 'contain', aspectFill: 'cover', widthFix: 'fill', heightFix: 'fill' }[m];
        if (!fit && !/^(top|bottom|center|left|right)( (left|right))?$/.test(m)) throw nope(`image 没有 mode="${m}"`);
        im.style.objectFit = fit || 'none';
        im.style.objectPosition = fit ? 'center' : m;
        if (m === 'widthFix' && im.naturalWidth) el.style.height = `${el.clientWidth * im.naturalHeight / im.naturalWidth}px`;
        if (m === 'heightFix' && im.naturalHeight) el.style.width = `${el.clientHeight * im.naturalWidth / im.naturalHeight}px`;
      };
      el.appendChild(im);
    },
    canvas(el) { el.canvas = R.canvas(el.at.type, el.owner.def); el.appendChild(el.canvas); },
    slider(el) {
      const f = el.range = document.createElement('input');
      f.type = 'range';
      for (const [event, name] of [['input', 'changing'], ['change', 'change']]) {
        f.addEventListener(event, () => {
          if (!f.disabled) fire(el, name, { value: f.valueAsNumber });
        });
      }
      el.appendChild(f);
    },
    input(el) { field(el, 'input'); },
    textarea(el) { field(el, 'textarea'); },
  };
  function field(el, tag) {
    const f = document.createElement(tag);
    el.field = f;
    const ev = (name, on) => f.addEventListener(name, () => fire(el, on, { value: f.value, cursor: f.selectionStart || 0 }));
    ev('input', 'input'); ev('focus', 'focus'); ev('blur', 'blur');
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && tag === 'input') fire(el, 'confirm', { value: f.value }); });
    el.appendChild(f);
  }
  function born(v) {
    if (v.t === '#text') { v.el = document.createTextNode(v.x); return; }
    const el = v.el = document.createElement(v.comp ? 'wx-host' : `wx-${v.t}`);
    el.owner = v.owner;
    el.tag = v.t;
    el.at = v.a;
    if (v.comp) {
      if (defOf(v.comp).options.virtualHost) el.style.display = 'contents';
      dress(v, {}, defOf(v.comp));
      make(v.comp, el, camel(v.a), v.kids, v.owner);
      v.slotted = v.kids;
      v.kids = null;
    } else {
      if (LEAFS[v.t]) LEAFS[v.t](el);
      dress(v, {});
      if (!LEAFS[v.t]) patchKids(el, [], v.kids);
    }
    if (v.ch.length) changed(v, []);
  }
  const camel = (a) => Object.fromEntries(Object.entries(a).map(([k, x]) => [k.replace(/-(\w)/g, (m, c) => c.toUpperCase()), x]));
  function patch(old, v) {
    const el = v.el = old.el;
    if (v.t === '#text') { if (old.x !== v.x) el.nodeValue = v.x; return; }
    el.at = v.a;
    if (v.comp) {
      const { inst } = el;
      dress(v, old.a, inst.def);
      const a = camel(v.a);
      const diff = {};
      Object.keys(a).forEach((k) => { if (k in inst.def.props && (a[k] !== inst.props[k] || (a[k] && typeof a[k] === 'object'))) diff[k] = a[k]; });
      inst.props = a;
      const hadSlots = (v.kids.length || old.slotted.length);
      inst.slots = v.kids;
      v.slotted = v.kids;
      v.kids = null;
      if (Object.keys(diff).length) update(inst, diff, true); else if (hadSlots) render(inst);
    } else { dress(v, old.a); if (!LEAFS[v.t]) patchKids(el, old.kids, v.kids); }
    if (v.ch.length) changed(v, old.ch);
  }
  const FIELD = { value: 'value', placeholder: 'placeholder', disabled: 'disabled', maxlength: 'maxLength' };
  const SILENT = /^(hover-.*|disable-scroll|scroll-[xy]|enhanced|bounces|show-scrollbar|type|lazy-load|slot|cursor.*|adjust-position|confirm-.*|placeholder-.*|enable-.*|fast-deceleration|paging-enabled|scroll-anchoring|scroll-with-animation|upper-threshold|lower-threshold|auto-height|show-confirm-bar|password|focus|hold-keyboard|open-type|form-type|size|plain|loading|decode|user-select|selectable|space|webp|fade-in|show-menu-by-longpress|list-item|tag|simultaneous-handlers|native-view|should-.*|mode|src|disabled)$/;
  function dress(v, was, def) {
    const { el, a } = v;
    el.on = v.on;
    el.ds = {};
    if (!el.scoped) { el.setAttribute(`s-${v.owner.def.id}`, ''); if (def) el.setAttribute(`h-${def.id}`, ''); el.scoped = true; }
    Object.keys(a).forEach((k) => { if (k.startsWith('data-')) el.ds[k.slice(5).toLowerCase().replace(/-(\w)/g, (m, c) => c.toUpperCase())] = a[k]; });
    new Set([...Object.keys(was), ...Object.keys(a)]).forEach((k) => {
      const x = a[k];
      if (x === was[k]) return;
      if (k === 'class') el.wxClass(x);
      else if (k === 'style') { const css = x === null || x === undefined ? '' : String(x); checkInline(css, v.owner.def.name); el.base = units(css); el.wear(); } else if (k === 'id') el.id = x === undefined ? '' : x;
      else if (!v.comp && v.t === 'root-portal' && k === 'enable') return; // patchKids 负责移位
      else if (el.range && ['min', 'max', 'step', 'value', 'disabled'].includes(k)) return; // 界限先于值，避免被旧范围截断
      else if (el.range && k.startsWith('aria-')) { if (x == null) el.range.removeAttribute(k); else el.range.setAttribute(k, x); }
      else if (k === 'hidden') el.toggleAttribute('hidden', !!x);
      else if (/^(aria-)?role$/.test(k)) el.setAttribute('role', x);
      else if (k.startsWith('aria-')) { if (x === undefined) el.removeAttribute(k); else el.setAttribute(k, x); } else if (def && camel({ [k]: 1 }) && Object.keys(camel({ [k]: 1 }))[0] in def.props) { /* 属性，另外传 */ } else if (def && def.classes.includes(k)) { el.ext = { ...el.ext, [k]: x }; } else if (/^(data-|mark:)/.test(k)) { /* 事件里取 */ } else if (v.t === 'image' && k === 'src') { el.img.src = x || ''; if (x) el.fitImage(); } else if (v.t === 'image' && k === 'mode') el.fitImage();
      else if (el.field && FIELD[k]) { if (k !== 'value' || el.field.value !== String(x ?? '')) el.field[FIELD[k]] = k === 'maxlength' && x < 0 ? 524288 : x ?? ''; } else if (v.t === 'scroll-view' && /^scroll-(top|left)$/.test(k)) settled.push(() => { el[k === 'scroll-top' ? 'scrollTop' : 'scrollLeft'] = parseFloat(x) || 0; });
      else if (v.t === 'scroll-view' && k === 'scroll-into-view') settled.push(() => { const to = x && el.querySelector(`#${CSS.escape(x)}`); if (to) el.scrollTop += to.getBoundingClientRect().top - el.getBoundingClientRect().top; });
      else if (def) { if (k !== 'slot') warn(`${v.owner.def.name} 给 <${v.t}> 传了 ${k}，它没有这个属性`); } else if (!SILENT.test(k) && !v.ch.some(([c]) => c === k)) throw nope(`${v.owner.def.name}：截图工具没实现 <${v.t}> 的 ${k}`);
    });
    if (el.range) {
      const f = el.range;
      f.disabled = !!a.disabled;
      if (!f.min || ['min', 'max', 'step', 'value'].some(k => a[k] !== was[k])) {
        f.min = a.min ?? 0;
        f.max = a.max ?? 100;
        f.step = a.step ?? 1;
        f.value = a.value ?? 0;
      }
    }
    if (v.t === 'scroll-view') { el.style.overflowX = a['scroll-x'] ? 'auto' : 'hidden'; el.style.overflowY = a['scroll-y'] ? 'auto' : 'hidden'; if (!el.heard) { el.heard = true; el.addEventListener('scroll', () => fire(el, 'scroll', { scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, scrollHeight: el.scrollHeight, scrollWidth: el.scrollWidth })); } }
  }
  HTMLElement.prototype.wxClass = function wxClass(x) {
    this.names = x === null || x === undefined ? '' : String(x);
    const out = [];
    let host = this.owner;
    this.names.split(/\s+/).filter(Boolean).forEach((c) => {
      out.push(c);
      if (host && host.def.classes.includes(c) && host.el.at && host.el.at[c]) { out.push(host.el.at[c]); if (host.owner) this.setAttribute(`s-${host.owner.def.id}`, ''); }
    });
    host = null;
    this.className = [...out, ...(this.extra || [])].join(' ');
  };
  HTMLElement.prototype.wear = function wear() {
    const keep = this.tag === 'scroll-view' ? [this.style.overflowX, this.style.overflowY] : null;
    const css = (this.base || '') + (this.wxsCss ? `;${this.wxsCss}` : '');
    if (this.getAttribute('style') !== css) this.setAttribute('style', css);
    if (keep) { [this.style.overflowX, this.style.overflowY] = keep; }
    if (this.fitImage) this.fitImage();
    if (this.inst && this.inst.def.options.virtualHost) this.style.display = 'contents';
  };

  /* ---- wxs 里拿到的节点 ---- */
  function handle(el) {
    if (!el) return null;
    if (el.handle) return el.handle;
    const inst = () => el.inst || el.owner;
    const cls = (fn) => (c) => { const s = new Set(el.extra || []); fn(s, c); el.extra = [...s]; el.wxClass(el.names); return el.handle; };
    const own = {
      selectComponent: (s) => handle(find(inst(), s, el)[0]),
      selectAllComponents: (s) => find(inst(), s, el).map(handle),
      setStyle(st) {
        const css = typeof st === 'string' ? st : Object.entries(st).map(([k, x]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${x}`).join(';');
        checkInline(css, inst().def.name);
        el.wxsCss = units(css); el.wear(); return own;
      },
      addClass: cls((s, c) => s.add(c)), removeClass: cls((s, c) => s.delete(c)),
      hasClass: (c) => el.classList.contains(c),
      getDataset: () => el.ds || {},
      callMethod: (name, arg) => { const f = inst().self[name]; if (!f) throw nope(`wxs 调的 ${name} 在 ${inst().def.name} 里没有`); Promise.resolve().then(() => guard(() => f.call(inst().self, arg))); },
      requestAnimationFrame: (fn) => vt.raf(fn),
      setTimeout: vt.setTimeout, clearTimeout: vt.clear,
      getState: () => (el.state = el.state || {}),
      triggerEvent: (n, d, opt) => fire(el, n, d, { ...opt, host: true }),
      getBoundingClientRect: () => rect(el),
      getComputedStyle: (list) => { const c = getComputedStyle(el); return Object.fromEntries(list.map((k) => [k, c[k]])); },
    };
    el.handle = own;
    return own;
  }
  function changed(v, was) {
    v.ch.forEach(([k, fn], i) => {
      const now = v.a[k];
      const old = was.length ? v.el.lastCh[i] : undefined;
      (v.el.lastCh = v.el.lastCh || [])[i] = now;
      if (was.length && old === now) return;
      if (typeof fn !== 'function') throw nope(`${v.owner.def.name} 的 change:${k} 不是 wxs 函数`);
      Promise.resolve().then(() => guard(() => fn(now, old, handle(v.owner.el), handle(v.el))));
    });
  }

  /* ---- 找节点 ---- */
  function find(inst, sel, under) {
    if (/>>>/.test(sel)) throw nope(`选择器 ${sel} 跨组件，截图工具没实现`);
    const s = sel.split(',').map((x) => x.trim());
    const css = s.map((x) => WXSS.tagSel(x)).join(',');
    const root = under && !under.inst ? under : inst.el;
    const hits = [...root.querySelectorAll(css)];
    if (inst.portals) for (const portal of inst.portals) {
      let parent = parentOf(portal);
      while (parent && parent !== root) parent = parentOf(parent);
      if (!parent) continue;
      if (portal.matches(css)) hits.push(portal);
      hits.push(...portal.querySelectorAll(css));
    }
    return hits.filter((e) => e.owner === inst);
  }
  const rect = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  R.find = find; R.rect = rect;
  function query(inst) {
    const jobs = [];
    let scope = inst && inst.def ? inst : null;
    const q = {
      in(c) { if (!c || !c.__inst) throw nope('createSelectorQuery().in() 要给组件的 this'); scope = c.__inst; return q; },
      select: (s) => node(() => (scope || R.root ? find(scope || R.root, s)[0] : null)),
      selectAll: (s) => node(() => find(scope || R.root, s)),
      selectViewport: () => node(() => box),
      exec(cb) {
        const run = jobs.slice();
        Promise.resolve().then(() => guard(() => {
          const res = run.map(({ get, f }) => { const e = get(); return Array.isArray(e) ? e.map(f) : e ? f(e) : null; });
          res.forEach((r, i) => run[i].cb && run[i].cb.call(scope && scope.self, r));
          if (cb) cb.call(scope && scope.self, res);
        }));
        return q;
      },
    };
    const node = (get) => {
      const add = (f, cb) => { jobs.push({ get, f, cb }); return q; };
      return {
        fields: (w, cb) => {
          Object.keys(w).forEach((k) => { if (!['id', 'dataset', 'mark', 'rect', 'size', 'scrollOffset', 'node', 'computedStyle', 'properties'].includes(k)) throw nope(`fields 的 ${k} 截图工具没实现`); });
          return add((e) => {
            const r = {}; const b = rect(e);
            if (w.id) r.id = e.id;
            if (w.dataset) r.dataset = e.ds || {};
            if (w.rect) Object.assign(r, { left: b.left, top: b.top, right: b.right, bottom: b.bottom });
            if (w.size) Object.assign(r, { width: b.width, height: b.height });
            if (w.scrollOffset) Object.assign(r, { scrollLeft: e.scrollLeft, scrollTop: e.scrollTop });
            if (w.node) r.node = e.canvas || (e.tag === 'scroll-view' ? e : null);
            if (w.properties) w.properties.forEach((k) => { r[k] = e.at[k]; });
            if (w.computedStyle) { const c = getComputedStyle(e); w.computedStyle.forEach((k) => { r[k] = c[k]; }); }
            return r;
          }, cb);
        },
        boundingClientRect: (cb) => add((e) => ({ id: e.id || '', dataset: e.ds || {}, ...rect(e) }), cb),
        node: (cb) => add((e) => ({ node: e.canvas || null }), cb),
        scrollOffset: (cb) => add((e) => ({ id: e.id || '', dataset: e.ds || {}, scrollLeft: e.scrollLeft, scrollTop: e.scrollTop }), cb),
        context: () => { throw nope('SelectorQuery.context 是旧画布的，用 fields({ node: true })'); },
      };
    };
    return q;
  }
  R.query = query;

  /* ---- 事件 ---- */
  const plain = (e) => ({ id: e.id || '', dataset: e.ds || {}, offsetLeft: e.offsetLeft, offsetTop: e.offsetTop });
  function fire(el, name, detail, opt = {}) {
    const bubbles = opt.bubbles || opt.touch;
    const composed = opt.composed || opt.touch;
    if (opt.host && el === R.root.el) log.events.push({ t: Math.round(vt.now()), name, detail: copy(detail) });
    const line = [];
    for (let e = el; e && e !== box; e = parentOf(e)) if (e.on && (composed || e.owner === el.owner)) line.push(e);
    let stop = false;
    let mut = false;
    const call = (e, kind, fn) => {
      if (kind === 'mut-bind') { if (mut) return; mut = true; }
      let tg = el;
      while (tg && tg.owner !== e.owner) tg = parentOf(tg);
      const ev = { type: name, timeStamp: Math.round(vt.now()), target: plain(tg || e), currentTarget: plain(e), mark: {}, detail: detail === undefined ? {} : detail, ...(opt.touches || {}) };
      line.forEach((x) => Object.keys(x.at || {}).forEach((k) => { if (k.startsWith('mark:') && !(k.slice(5) in ev.mark)) ev.mark[k.slice(5)] = x.at[k]; }));
      guard(() => {
        if (typeof fn === 'function') { ev.instance = handle(e); if (fn(ev, handle(e.owner.el)) === false) stop = true; return; }
        if (!fn) return;
        const f = e.owner.self[fn];
        if (typeof f !== 'function') throw new Error(`${e.owner.def.name} 没有 ${fn} 这个方法（${name}）`);
        f.call(e.owner.self, ev);
      });
      if (/catch/.test(kind)) stop = true;
    };
    const pick = (e, cap) => e.on.filter(([m, n]) => n === name && m.startsWith('capture') === cap);
    if (opt.touch || opt.capturePhase) for (const e of line.slice().reverse()) { pick(e, true).forEach(([m, , fn]) => call(e, m, fn)); if (stop) return; }
    for (const e of bubbles ? line : line.filter((x) => x === el)) { pick(e, false).forEach(([m, , fn]) => call(e, m, fn)); if (stop) return; }
  }
  R.fire = fire;

  /* ---- 手指 ---- */
  const hand = { el: null };
  const point = (x, y) => ({ identifier: 0, pageX: x, pageY: y, clientX: x, clientY: y });
  const at = (x, y) => { let e = document.elementFromPoint(x, y); while (e && !e.owner) e = e.parentElement; return e && box.contains(e) ? e : null; };
  const unhover = (h) => { h.extra = (h.extra || []).filter((c) => c !== h.at['hover-class']); h.wxClass(h.names); };
  // 脚本的手指不产生浏览器默认动作。只在真正命中滑块时走原生范围与步长。
  function slide(el, x) {
    const f = el.range;
    if (!f || f.disabled || !document.contains(el)) return;
    const { left, width } = f.getBoundingClientRect();
    if (!width) return;
    const last = f.value;
    f.value = Number(f.min) + (x - left) / width * (f.max - f.min);
    if (last !== f.value) f.dispatchEvent(new Event('input'));
  }
  const finger = {
    down(x, y) {
      const el = at(x, y);
      Object.assign(hand, { el, x, y, x0: x, y0: y, t: vt.now(), far: false, hot: null });
      if (!el) return;
      fire(el, 'touchstart', {}, { touch: true, touches: { touches: [point(x, y)], changedTouches: [point(x, y)] } });
      hand.startValue = el.range && !el.range.disabled ? el.range.value : null;
      if (hand.startValue !== null) slide(el, x);
      let h = el;
      while (h && !(h.at && h.at['hover-class'] && h.at['hover-class'] !== 'none')) h = parentOf(h) === box ? null : parentOf(h);
      if (h) { hand.hot = h; vt.clear(h.cool); unhover(h); const my = hand.press = {}; vt.setTimeout(() => { if (hand.press === my && hand.hot) { h.extra = [...(h.extra || []), h.at['hover-class']]; h.wxClass(h.names); } }, Number(h.at['hover-start-time'] ?? (h.tag === 'button' ? 20 : 50))); }
      hand.long = vt.setTimeout(() => { if (hand.el === el && !hand.far) { hand.lp = true; const p = { touches: [point(hand.x, hand.y)], changedTouches: [point(hand.x, hand.y)] }; fire(el, 'longpress', { x, y }, { touch: true, touches: p }); fire(el, 'longtap', { x, y }, { touch: true, touches: p }); } }, 350);
      hand.lp = false;
    },
    move(x, y) {
      if (!hand.el) return;
      Object.assign(hand, { x, y, far: hand.far || Math.hypot(x - hand.x0, y - hand.y0) > 10 });
      if (hand.startValue !== null) slide(hand.el, x);
      fire(hand.el, 'touchmove', {}, { touch: true, touches: { touches: [point(x, y)], changedTouches: [point(x, y)] } });
    },
    up(cancel) {
      const { el, x, y, hot } = hand;
      hand.el = null;
      vt.clear(hand.long);
      if (!el) return;
      hand.press = null;
      if (hot) hot.cool = vt.setTimeout(() => unhover(hot), Number(hot.at['hover-stay-time'] ?? (hot.tag === 'button' ? 70 : 400)));
      const p = { touches: [], changedTouches: [point(x, y)] };
      fire(el, cancel ? 'touchcancel' : 'touchend', {}, { touch: true, touches: p });
      if (hand.startValue !== null && document.contains(el)) {
        if (cancel) el.range.value = hand.startValue;
        else if (!el.range.disabled && el.range.value !== hand.startValue) el.range.dispatchEvent(new Event('change'));
      }
      if (!cancel && !hand.far && !hand.lp && document.contains(el) && !(el.tag === 'button' && el.at.disabled) && !el.range?.disabled) { if (el.field && !el.field.disabled) el.field.focus(); fire(el, 'tap', { x, y }, { touch: true, touches: p }); }
    },
  };
  const seek = (sel) => {
    const list = [...box.querySelectorAll(WXSS.tagSel(sel))].filter((e) => e.owner);
    const el = list.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    if (!el) throw new Error(`画面上没有 ${sel}${list.length ? '（有，但是没大小）' : ''}`);
    return el;
  };
  const spot = (p) => {
    if (Array.isArray(p)) return p;
    const el = seek(p);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > W || y > H) throw new Error(`${p} 在屏幕外（${Math.round(x)}, ${Math.round(y)}）`);
    const hit = at(x, y);
    if (!hit || !(el.contains(hit) || hit.contains(el))) throw new Error(`点不到 ${p}，被 ${hit ? `<${hit.tag || 'view'} class="${hit.className}">` : '别的东西'} 挡住了`);
    return [x, y];
  };

  /* ---- 开场 ---- */
  const host = document.createElement('wx-host');
  const def = defOf(PACK.root);
  const props = {};
  const auto = { show: true, look: o.look, pal: o.pal, reduced: o.reduced, pet: o.pet };
  Object.assign(props, typeof o.scene.props === 'function' ? o.scene.props({ W, H, look: o.look, pal: o.pal, pet: o.pet, reduced: o.reduced }) : o.scene.props);
  Object.keys(props).forEach((k) => { if (!(k in def.props)) warn(`场景给了 ${k}，组件没有这个属性`); });
  Object.entries(auto).forEach(([k, v]) => { if (k in def.props && (['look', 'pal'].includes(k) || o.force.includes(k) || props[k] === undefined)) props[k] = v; });
  const outer = { def: { id: 'page', name: '截图页', classes: [], options: {} }, self: {}, el: box };
  Object.assign(host, { owner: outer, on: [], at: {}, tag: 'host' });
  host.setAttribute(`h-${def.id}`, '');
  host.setAttribute('style', units(o.scene.host === undefined ? 'width:100%;height:100%' : o.scene.host));
  box.appendChild(host);
  // 这几个事件不冒泡，只给真正在动的那个节点
  const motion = ['transitionend', 'animationstart', 'animationiteration', 'animationend'];
  const onMotion = e => { if (e.target.on) fire(e.target, e.type, {}); };
  motion.forEach(n => box.addEventListener(n, onMotion));
  R.root = { el: host };
  if (def.options.virtualHost) host.style.display = 'contents';
  R.root = make(PACK.root, host, props, [], null);
  R.started = true;
  flush();
  R.shown = true;
  vt.onFrame(() => R.look());
  await vt.settle();

  /* ---- 给截图脚本用的 ---- */
  const walk = async (ms, fn) => { const n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i += 1) { fn(i / n); await vt.adv(ms / n); } };
  let heard = 0;
  return {
    log,
    async step(s) {
      const kind = Object.keys(s).find((k) => k !== 'ms' && k !== 'type');
      const v = s[kind];
      if (kind === 'wait') await vt.adv(v);
      else if (kind === 'tap') { const [x, y] = spot(v); finger.down(x, y); await vt.macro(); finger.up(); await vt.settle(); } else if (kind === 'press') { const [x, y] = spot(v); finger.down(x, y); await vt.adv(s.ms || 500); finger.up(); await vt.settle(); } else if (kind === 'down') { const [x, y] = spot(v); finger.down(x, y); await vt.settle(); } else if (kind === 'up') { finger.up(); await vt.settle(); } else if (kind === 'drag') {
        const [x, y, x2, y2] = v.length === 2 ? [...spot(v[0]), ...(Array.isArray(v[1]) ? v[1] : (() => { const r = seek(v[1]).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })())] : v;
        if (!at(x, y)) throw new Error(`拖的起点 (${x}, ${y}) 上没有东西`);
        finger.down(x, y);
        await walk(s.ms || 300, (k) => finger.move(x + (x2 - x) * k, y + (y2 - y) * k));
        finger.up(); await vt.settle();
      } else if (kind === 'type') { throw new Error('打字写成 { input: 选择器, text: 字 }'); } else if (kind === 'input') { const el = seek(v); if (!el.field) throw new Error(`${v} 不是输入框`); el.field.focus(); el.field.value = s.text; fire(el, 'input', { value: s.text, cursor: s.text.length }); await vt.settle(); } else if (kind === 'server') {
        const last = log.events.filter((e) => e.name === 'act').pop();
        const now = R.root.data.run;
        if (!('run' in def.props)) throw new Error('组件没有 run 属性，server 没处放');
        update(R.root, { run: typeof v === 'function' ? v(copy(now), last && last.detail) : { ...copy(now), ...copy(v) } }, true); await vt.settle();
      } else if (kind === 'props') { Object.keys(v).forEach((k) => { if (!(k in def.props)) throw new Error(`组件没有属性 ${k}`); }); update(R.root, v, true); await vt.settle(); } else if (kind === 'call') { const [name, ...a] = v; const f = R.root.self[name]; if (typeof f !== 'function') throw new Error(`组件没有方法 ${name}`); guard(() => f.apply(R.root.self, a)); await vt.settle(); } else if (kind === 'emit') { R.emit(v[0], v[1]); await vt.settle(); } else if (kind === 'page') { R.insts.forEach((i) => page(i, v)); await vt.settle(); } else if (kind === 'expect') {
        const e = log.events.slice(heard).find((x) => x.name === v && (s.type === undefined || x.detail.type === s.type));
        if (!e) throw new Error(`没等到事件 ${v}${s.type ? ` ${s.type}` : ''}，这一段收到的是 ${log.events.slice(heard).map((x) => x.name + (x.detail && x.detail.type ? `:${x.detail.type}` : '')).join('、') || '（没有）'}`);
        heard = log.events.indexOf(e) + 1;
      } else throw new Error(`不认识的动作 ${JSON.stringify(s)}`);
    },
    steps: o.scene.steps || [],
    async ready() { await Promise.all([...box.querySelectorAll('img')].filter((i) => i.getAttribute('src')).map((i) => i.decode().catch(() => {}))); await vt.paint(); R.checkCanvas(); },
    free() {
      motion.forEach(n => box.removeEventListener(n, onMotion));
      R.insts.forEach((i) => { if (!i.dead) { life(i, 'detached'); i.dead = true; } }); (R.root.tree || []).forEach(kill); vt.reset(); box.innerHTML = ''; },
  };
};
