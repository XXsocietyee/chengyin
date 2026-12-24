'use strict';
// 够用的假小程序：真的加载组件的 index.js / wxml / wxss，在 node 里点着走，在浏览器里画出来。只给自测和截图用。
const clone = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
const eq = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const typeOf = (d) => (d && typeof d === 'object' && 'type' in d ? d.type : d);
const zero = (d) => (d && typeof d === 'object' && 'value' in d ? clone(d.value) : { [String]: '', [Number]: 0, [Boolean]: false }[typeOf(d)] !== undefined ? { [String]: '', [Number]: 0, [Boolean]: false }[typeOf(d)] : null);

/* ---------- 定义 ---------- */
function flat(def) {
  const o = { properties: {}, data: {}, methods: {}, observers: [], life: { created: [], attached: [], ready: [], detached: [] }, page: [] };
  const eat = (d) => {
    (d.behaviors || []).forEach((b) => b && typeof b === 'object' && eat(b));
    Object.assign(o.properties, d.properties); Object.assign(o.data, clone(d.data)); Object.assign(o.methods, d.methods);
    Object.keys(d.observers || {}).forEach((k) => o.observers.push([k.split(',').map((s) => s.trim()), d.observers[k]]));
    Object.keys(o.life).forEach((k) => { const f = (d.lifetimes || {})[k] || d[k]; if (f) o.life[k].push(f); });
    if (d.pageLifetimes) o.page.push(d.pageLifetimes);
  };
  eat(def); return o;
}

/* ---------- 实例 ---------- */
class Inst {
  constructor(def, env, host) {
    this._d = def; this._env = env; this._host = host || null; this.data = clone(def.data) || {}; this._dirty = 0; this._live = false; this._kids = new Map();
    Object.keys(def.properties).forEach((k) => { this.data[k] = zero(def.properties[k]); });
    this.properties = this.data; Object.keys(def.methods).forEach((k) => { this[k] = def.methods[k].bind(this); });
    if (env.before) env.before(this, host);
    def.life.created.forEach((f) => f.call(this));
  }
  attach(props) { this._live = true; this._put(props || {}, true); this._d.life.attached.forEach((f) => f.call(this)); this._d.life.ready.forEach((f) => f.call(this)); }
  _put(patch, quiet) {
    const hit = [];
    Object.keys(patch).forEach((p) => {
      const ks = p.replace(/\[(\w+)\]/g, '.$1').split('.'); let o = this.data;
      ks.slice(0, -1).forEach((k) => { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); o[ks[ks.length - 1]] = clone(patch[p]); hit.push(ks);
    });
    this._d.observers.forEach(([names, fn]) => {
      const on = names.some((n) => { const w = n.replace(/\.\*\*$/, '').split('.'), deep = /\*\*$/.test(n); return n === '**' || hit.some((h) => w.every((k, i) => h[i] === k || h[i] === undefined) && (deep || h.length <= w.length || true)); });
      if (on) fn.apply(this, names.map((n) => n.replace(/\.\*\*$/, '').split('.').reduce((o, k) => (o == null ? o : o[k]), this.data)));
    });
    if (!quiet) this._env.dirty(this);
  }
  setData(patch, cb) { this._env.sets = (this._env.sets || 0) + 1; this._put(patch); if (cb) this._env.later(cb); }
  setProps(p) { const n = {}; Object.keys(p).forEach((k) => { if (!eq(this.data[k], p[k])) n[k] = p[k]; else if (this._d.properties[k]) this.data[k] = clone(p[k]); }); if (Object.keys(n).length) this._put(n); }
  triggerEvent(name, detail) { const f = this._host && this._host.on[name]; if (f) f({ type: name, detail, currentTarget: { dataset: this._host.data || {} } }); (this._env.log || []).push([name, clone(detail)]); }
  selectComponent(sel) { const c = sel.replace(/^[.#]/, ''); this._env.flush(); for (const k of this._kids.values()) if ((' ' + k._host.cls + ' ').includes(' ' + c + ' ') || k._host.id === c) return k; return null; }
  selectOwnerComponent() { return this._up || null; }
  selectAllComponents(s) { const a = this.selectComponent(s); return a ? [a] : []; }
  createSelectorQuery() { return this._env.query(this); }
  detach() { this._kids.forEach((k) => k.detach()); this._kids.clear(); this._live = false; this._d.life.detached.forEach((f) => f.call(this)); }
}

/* ---------- wxml ---------- */
/** 外面引的 wxs：read(相对路径) → 源码 */
function mods(src, read) { const o = {}; src.replace(/<wxs\s+module="(\w+)"\s+src="([^"]+)"/g, (_, k, f) => { const m = { exports: {} }; new Function('module', 'exports', read(f))(m, m.exports); o[k] = m.exports; }); return o; }
function parse(src, read) {
  const root = { kids: [] }, st = [root], re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:.-]+(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*')?)*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(src))) {
    const top = st[st.length - 1];
    if (m[1]) { if (top.tag !== m[1]) throw new Error('wxml 没配对：' + m[1] + ' / ' + top.tag); st.pop(); } else if (m[2]) {
      const n = { tag: m[2], at: {}, kids: [] }; (m[3].match(/[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?/g) || []).forEach((a) => { const i = a.indexOf('='); n.at[i < 0 ? a.trim() : a.slice(0, i).trim()] = i < 0 ? true : a.slice(i + 1).trim().slice(1, -1); });
      top.kids.push(n); if (!m[4]) st.push(n);
    } else if (m[5] && m[5].trim()) top.kids.push({ text: m[5].trim() });
  }
  if (st.length > 1) throw new Error('wxml 没关：' + st[st.length - 1].tag); return read ? Object.assign(root.kids, { mods: mods(src, read) }) : root.kids;
}
const fns = {};
const calc = (x, s) => (fns[x] = fns[x] || new Function('s', 'with(s){return (' + x + ')}'))(new Proxy(s, { has: () => true, get: (o, k) => (k === Symbol.unscopables ? undefined : o[k]) }));
function val(v, s) {
  if (v === true) return true; const one = /^\{\{([\s\S]+)\}\}$/.exec(v); if (one && one[1].indexOf('}}') < 0) return calc(one[1], s);
  return v.replace(/\{\{([\s\S]+?)\}\}/g, (_, x) => { const r = calc(x, s); return r == null ? '' : String(r); });
}
function expand(ast, s, key) {
  const out = []; let hit = false;
  ast.forEach((n, i) => {
    const k = key + '/' + i; if (n.text != null) { out.push({ key: k, text: String(val(n.text, s)) }); return; }
    const a = n.at; if ('wx:if' in a) { hit = !!val(a['wx:if'], s); if (!hit) return; } else if ('wx:elif' in a) { if (hit) return; hit = !!val(a['wx:elif'], s); if (!hit) return; } else if ('wx:else' in a) { if (hit) return; hit = true; }
    const one = (sc, kk) => { const at = {}; Object.keys(a).forEach((x) => { if (!/^wx:/.test(x)) at[x] = /^(bind|catch|change:)/.test(x) ? a[x] : val(a[x], sc); }); out.push({ key: kk, tag: n.tag, at, kids: expand(n.kids, sc, kk) }); };
    if ('wx:for' in a) { const l0 = val(a['wx:for'], s) || [], L = typeof l0 === 'number' ? Array.from({ length: l0 }, (_, x) => x) : l0; L.forEach((item, index) => one(Object.assign(Object.create(s), { [a['wx:for-item'] || 'item']: item, [a['wx:for-index'] || 'index']: index }), k + '#' + index)); } else one(s, k);
  });
  return out;
}

/* ---------- 一页 ---------- */
// files: { 路径: {def, wxml, json} }；load(名字, 从哪) → 组件；browser 时给 root 元素
function world(o) {
  const env = { log: [], before: o.before, q: [], insts: [] }; let deps = [], busy = false, dirty = new Set();
  env.later = (f) => { deps.push(f); env.settle(); };
  env.dirty = (i) => { dirty.add(i); env.settle(); };
  env.flush = () => { let n = 0; while (dirty.size) { if ((n += 1) > 200) throw new Error('一直在重画'); const L = [...dirty]; dirty = new Set(); L.forEach((i) => paint(i)); } };
  env.settle = () => { if (busy) return; busy = true; try { let n = 0; do { env.flush(); const d = deps; deps = []; d.forEach((f) => f()); if ((n += 1) > 500) throw new Error('setData 停不下来'); } while (dirty.size || deps.length); } finally { busy = false; } };
  env.query = (inst) => { const Q = []; let sel = '', all = false; const api = { select(x) { sel = x; all = false; return api; }, selectAll(x) { sel = x; all = true; return api; }, selectViewport() { sel = ''; return api; }, scrollOffset() { return api; }, boundingClientRect(cb) { Q.push([sel, 'rect', cb, all]); return api; }, fields(f, cb) { Q.push([sel, 'fields', cb]); return api; }, node(cb) { Q.push([sel, 'fields', cb]); return api; }, exec(cb) { env.later(() => { const r = Q.map(([x, t, f, many]) => { const one = o.measure && !(many && o.all) ? o.measure(inst, x, t) : null, v = many ? (o.all ? o.all(inst, x) : one ? [one] : []) : one; if (f) f(v); return v; }); if (cb) cb(r); }); } }; return api; };
  const byKey = (i) => (i._els = i._els || new Map());
  function paint(i) {
    if (!i._live || !i._ast) return; const tree = (i._tree = expand(i._ast, i._ast.mods ? { ...i._ast.mods, ...i.data } : i.data, '')), seen = new Set(); walk(i, tree, i._root, seen);
    byKey(i).forEach((e, k) => { if (!seen.has(k)) { const c = i._kids.get(k); if (c) { i._kids.delete(k); c.detach(); } if (e && e.remove) e.remove(); i._els.delete(k); } });
  }
  // 渲染层的脚本：<wxs> 里的函数收事件、盯属性，自己改样式
  const wxsOf = (i, s) => { const m = /^\{\{(\w+)\.(\w+)\}\}$/.exec(s), o = m && i._wxs && i._wxs[m[1]]; return o ? o[m[2]] : null; };
  const owner = (i) => (i._own = i._own || { st: {}, getState() { return this.st; }, callMethod: (n, a) => i[n](a), selectComponent(sel) { for (const e of byKey(i).values()) if (e && e.classList && e.classList.contains(sel.slice(1))) return { setStyle: (o) => { Object.assign(e.style, o); } }; return i._root ? null : { setStyle: (o) => { i._styled = [sel, o]; } }; } });
  function walk(i, list, parent, seen, from) {
    let prev = from || null;
    list.forEach((n) => {
      if (n.tag === 'wxs') return;
      seen.add(n.key); const els = byKey(i); let e = els.get(n.key), on = {}, data = {};
      if (n.text != null) { if (parent) { if (!e) { e = document.createTextNode(''); } if (e.data !== n.text) e.data = n.text; place(parent, e, prev); prev = e; } els.set(n.key, e || true); return; }
      Object.keys(n.at).forEach((k) => { const m = /^(bind|catch):?(.+)$/.exec(k); if (m) on[m[2]] = { fn: n.at[k], stop: m[1] === 'catch' }; if (/^data-/.test(k)) data[k.slice(5)] = n.at[k]; }); n.on = on; n.data = data;
      Object.keys(n.at).forEach((k) => { if (!/^change:/.test(k)) return; const key = n.key + k, was = (i._was = i._was || {})[key], now = n.at[k.slice(7)]; if (was === now) return; i._was[key] = now; const f = wxsOf(i, n.at[k]); if (f) f(now, was, owner(i)); });
      if (n.tag === 'block') { els.set(n.key, true); prev = walk(i, n.kids, parent, seen, prev); return; }
      const using = (i._using || {})[n.tag];
      if (parent) { if (!e) { e = document.createElement(n.tag === 'canvas' ? 'canvas' : n.tag === 'image' ? 'img' : using ? 'mp-host' : n.tag === 'scroll-view' ? 'mp-scroll' : 'mp-view'); bind(i, e); if (i._dir) e.setAttribute('data-s', i._dir); } e._n = n; const cls = String(n.at.class || ''), st = String(n.at.style || ''); if (e.className !== cls) e.className = cls; if (e._st !== st) { e._st = st; e.style.cssText = st; } if (n.tag === 'image' && e.getAttribute('src') !== n.at.src) e.setAttribute('src', n.at.src); ['aria-label', 'aria-role', 'aria-live'].forEach((k) => { if (n.at[k] != null) e.setAttribute(k === 'aria-role' ? 'role' : k, n.at[k]); }); place(parent, e, prev); prev = e; }
      els.set(n.key, e || true);
      if (using) {
        let c = i._kids.get(n.key); const def = o.load(using), props = {}; Object.keys(n.at).forEach((k) => { const p = k.replace(/-(\w)/g, (_, x) => x.toUpperCase()); if (p in def.def.properties) props[p] = n.at[k]; });
        const host = { cls: String(n.at.class || ''), id: n.at.id || '', data, on: {} }; Object.keys(on).forEach((k) => { host.on[k] = i[on[k].fn]; });
        if (!c) { c = make(def, host, e || null); c._up = i; i._kids.set(n.key, c); c.attach(props); dirty.add(c); } else { Object.assign(c._host, host); c.setProps(props); }
        return;
      }
      walk(i, n.kids, parent ? e : null, seen);
    });
    return prev;
  }
  const place = (p, e, prev) => { const at = prev ? prev.nextSibling : p.firstChild; if (at !== e) p.insertBefore(e, at); };
  function bind(i, e) { ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach((t) => e.addEventListener(t, (ev) => fire(i, e._n, t, ev), { passive: true })); e.addEventListener('click', (ev) => fire(i, e._n, 'tap', ev)); if (e.tagName === 'IMG') ['load', 'error'].forEach((t) => e.addEventListener(t, (ev) => fire(i, e._n, t, ev))); }
  function fire(i, n, t, ev) { const h = n && n.on && n.on[t]; if (!h) return false; const w = wxsOf(i, h.fn); (w ? (e) => w(e, owner(i)) : i[h.fn])({ type: t, timeStamp: ev ? ev.timeStamp : undefined, detail: {}, touches: ev && ev.touches ? Array.from(ev.touches) : [{}], changedTouches: ev && ev.changedTouches ? Array.from(ev.changedTouches) : [{}], currentTarget: { dataset: n.data } }); if (h.stop && ev && ev.stopPropagation) ev.stopPropagation(); return true; }
  function make(file, host, root) { const i = new Inst(file.def, env, host); i._ast = file.wxml; i._using = file.using; i._wxs = file.wxs; i._dir = file.dir; i._root = root; env.insts.push(i); return i; }
  /** 打开一个组件；on 是事件表 */
  env.mount = (path, props, on, root) => { const i = make(o.load(path), { cls: '', id: '', data: {}, on: on || {} }, root || null); i.attach(props); env.dirty(i); return i; };
  /** 找节点：按 class 或文字；点它，连同往上冒泡 */
  env.find = (i, test) => { const r = []; const go = (L, up) => L.forEach((n) => { if (n.tag) { if (test(n)) r.push({ n, up, i }); go(n.kids, [n].concat(up)); } }); go(i._tree || [], []); return r; };
  env.text = (n) => (n.text != null ? n.text : n.kids.map(env.text).join(''));
  env.tap = (i, test) => { const h = env.find(i, typeof test === 'string' ? (n) => (' ' + (n.at.class || '') + ' ').includes(' ' + test + ' ') : test)[0]; if (!h) return false; const path = [h.n].concat(h.up); path.slice().forEach((n) => fire(i, n, 'touchstart')); for (const n of path) if (fire(i, n, 'tap')) return true; return false; };
  return env;
}
/** <wxs> 的源码 → 导出的那几个函数 */
const wxs = (src) => { const m = { exports: {} }; new Function('module', 'getDate', 'getRegExp', src)(m, (x) => (x == null ? new Date() : new Date(x)), (a, b) => new RegExp(a, b)); return m.exports; };
/** 一份 wxml 引了哪些外面的 wxs：{ 模块名: 导出的函数 }，收事件、盯属性用 */
const scripts = (ast, read) => Object.fromEntries(ast.filter((n) => n.tag === 'wxs' && n.at.src).map((n) => [n.at.module, wxs(read(n.at.src))]));
/** 收住 Component()/Behavior() 的定义 */
function capture(g) { let last = null; g.Behavior = (d) => d; g.Component = (d) => { last = d; }; return () => { const d = last; last = null; return d; }; }

module.exports = { world, wxs, scripts, flat, parse, capture, Inst };
