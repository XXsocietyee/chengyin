'use strict'
/* 小程序组件的最小运行台：node 和浏览器都能用。
   装模块（把时钟、wx、画布换成给进来的）、装组件、画 WXML、按 WXML 里真实的绑定派发手势。只认公开接口，不认组件内部的名字。 */
;(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.MINI = make() })(typeof self !== 'undefined' ? self : this, () => {
  const norm = p => { const o = []; p.split('/').forEach(s => { if (s === '..') o.pop(); else if (s && s !== '.') o.push(s) }); return o.join('/') }
  const dir = p => p.split('/').slice(0, -1).join('/')

  /* ---- 模块 ---- env.globals 里的名字盖住真的全局 */
  function loader(files, env) {
    const cache = {}, names = Object.keys(env.globals), vals = names.map(n => env.globals[n])
    const find = p => [p, p + '.js', p + '.json', p + '/index.js'].find(q => q in files)
    function load(p, regs) {
      const f = find(p); if (!f) { const e = new Error('找不到模块 ' + p); e.code = 'MODULE_NOT_FOUND'; throw e }
      if (cache[f]) return cache[f].exports
      const m = cache[f] = { exports: {} }
      if (f.endsWith('.json')) { m.exports = JSON.parse(files[f]); return m.exports }
      const fn = new Function('module', 'exports', 'require', '__filename', '__dirname', ...names, files[f] + '\n//# sourceURL=' + f)
      env.current = f
      fn(m, m.exports, q => { if (q[0] !== '.' && q[0] !== '/') { if (env.outside) return env.outside(q); throw new Error('引了外部依赖 ' + q) } return load(norm(q[0] === '/' ? q : dir(f) + '/' + q)) }, f, dir(f), ...vals)
      if (env.onModule) env.onModule(f, m)
      return m.exports
    }
    return { load, find, cache }
  }

  /* ---- WXML ---- */
  function parse(src) {
    src = src.replace(/<!--[\s\S]*?-->/g, ''); const rootN = { tag: '#root', attrs: {}, kids: [] }, st = [rootN]; let i = 0
    while (i < src.length) {
      const top = st[st.length - 1]
      if (src[i] !== '<') { let j = src.indexOf('<', i); while (j >= 0 && src.lastIndexOf('{{', j) > src.lastIndexOf('}}', j)) j = src.indexOf('<', j + 1); if (j < 0) j = src.length; const t = src.slice(i, j); if (t.trim()) top.kids.push({ text: t.trim() }); i = j; continue }
      if (src[i + 1] === '/') { const j = src.indexOf('>', i), n = src.slice(i + 2, j).trim(); while (st.length > 1 && st.pop().tag !== n); i = j + 1; continue }
      const m = /^<([\w-]+)/.exec(src.slice(i)); if (!m) { i++; continue } i += m[0].length; const n = { tag: m[1], attrs: {}, kids: [] }
      for (;;) { while (/\s/.test(src[i])) i++; if (src[i] === '>' || src.startsWith('/>', i) || i >= src.length) break; const a = /^([^\s=>/]+)(\s*=\s*)?/.exec(src.slice(i)); if (!a) { i++; continue } i += a[0].length; let v = true; if (a[2]) { const q = src[i], j = src.indexOf(q, i + 1); v = src.slice(i + 1, j); i = j + 1 } n.attrs[a[1]] = v }
      top.kids.push(n); if (src.startsWith('/>', i)) i += 2; else { i++; if (!['import', 'include', 'input', 'image'].includes(n.tag) || src.includes('</' + n.tag, i) && n.tag !== 'image') st.push(n); else if (n.tag === 'image' && /^\s*<\/image>/.test(src.slice(i))) st.push(n) }
    }
    return rootN
  }
  const fns = {}
  const ev = (e, d) => { const f = fns[e] || (fns[e] = new Function('d', 'with(d){return (' + (/^\s*[\w$]+\s*:|^\s*\.\.\./.test(e) ? '{' + e + '}' : e) + ')}')); try { return f(new Proxy(d, { has: (t, k) => typeof k === 'string' && !['Math', 'undefined'].includes(k), get: (t, k) => k === Symbol.unscopables ? undefined : t[k] })) } catch (x) { return undefined } }
  const val = (s, d) => { if (typeof s !== 'string') return s; const one = /^\s*\{\{([\s\S]*?)\}\}\s*$/.exec(s); if (one && !one[1].includes('}}')) return ev(one[1], d); return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, d); return v == null ? '' : String(v) }) }
  /* 返回展开以后的树：{tag, attrs, kids, bind:{事件:处理函数名}, text} */
  function render(tree, data, wxs) {
    const go = (kids, d) => { const out = []; let met = null
      for (const n of kids) {
        if (n.text != null) { out.push({ text: String(val(n.text, d) ?? '') }); continue }
        const A = n.attrs
        if ('wx:if' in A) { met = !!val(A['wx:if'], d); if (!met) continue } else if ('wx:elif' in A) { if (met) continue; met = !!val(A['wx:elif'], d); if (!met) continue } else if ('wx:else' in A) { if (met) continue; met = true }
        if (n.tag === 'wxs') continue
        if ('wx:for' in A) { const l = val(A['wx:for'], d), it = A['wx:for-item'] || 'item', ix = A['wx:for-index'] || 'index', a = typeof l === 'number' ? Array.from({ length: l }, (_, i) => i) : Array.isArray(l) ? l.map((v, i) => [v, i]) : Object.entries(l || {}).map(([k, v]) => [v, k]); a.forEach(q => { const [v, i] = Array.isArray(q) ? q : [q, q]; out.push(...one(n, { ...d, [it]: v, [ix]: i })) }); continue }
        out.push(...one(n, d))
      } return out }
    const one = (n, d) => { if (n.tag === 'block') return go(n.kids, d); const o = { tag: n.tag, attrs: {}, bind: {}, kids: go(n.kids, d) }; for (const k in n.attrs) { if (k.startsWith('wx:')) continue; const m = /^(?:capture-)?(?:mut-)?(bind|catch):?(.+)$/.exec(k), v = val(n.attrs[k], d); if (m) { if (v) o.bind[m[2]] = v } else o.attrs[k] = v } return [o] }
    return { tag: '#root', attrs: {}, bind: {}, kids: go(tree.kids, { ...wxs, ...data }) }
  }
  const walk = (n, f, up = []) => { if (n.kids) n.kids.forEach(k => { f(k, up); walk(k, f, up.concat(k)) }) }
  const text = n => n.text != null ? n.text : (n.kids || []).map(text).join('')
  const label = n => String(n.attrs['aria-label'] || '') + '|' + text(n)

  /* ---- 组件 ---- */
  function mount(host, base, props, opt = {}) {
    const { files, env } = host; let def = null
    env.globals.Component; host.onComponent = d => { def = d }
    host.loader.load(base + '/index.js'); def = def || host.defs[base]; host.defs[base] = def; host.onComponent = null
    if (!def) throw new Error(base + ' 没有调用 Component()')
    const merge = (d, l = []) => { (d.behaviors || []).forEach(b => b && typeof b === 'object' && merge(b, l)); l.push(d); return l }, parts = merge(def)
    const tree = parse(files[base + '/index.wxml'] || ''), c = { data: {}, properties: null, events: [], dead: false, id: opt.id || '' }
    const P = {}, obs = []; parts.forEach(d => { Object.assign(P, d.properties); Object.assign(c.data, JSON.parse(JSON.stringify(d.data || {}))); Object.assign(c, d.methods); Object.entries(d.observers || {}).forEach(([k, f]) => obs.push([k.split(',').map(s => s.trim().split(/[.[]/)[0]), k, f])) })
    const zero = t => t === String ? '' : t === Number ? 0 : t === Boolean ? false : t === Array ? [] : null
    for (const k in P) { const p = P[k]; c.data[k] = p && typeof p === 'object' && 'value' in p ? p.value : zero(p && p.type !== undefined ? p.type : p) }
    c.properties = c.data; let sets = 0
    const fire = keys => { for (const [ks, raw, f] of obs) if (raw === '**' || ks.some(k => keys.includes(k))) f.apply(c, raw.split(',').map(s => raw === '**' ? c.data : get(c.data, s.trim()))) }
    const get = (o, p) => p.split(/[.[\]]+/).filter(Boolean).reduce((a, k) => a == null ? a : a[k], o)
    const put = (o, p, v) => { const a = p.split(/[.[\]]+/).filter(Boolean); let q = o; a.slice(0, -1).forEach((k, i) => { if (q[k] == null || typeof q[k] !== 'object') q[k] = /^\d+$/.test(a[i + 1]) ? [] : {}; q = q[k] }); q[a[a.length - 1]] = v }
    const copy = v => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype || Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : v
    c.setData = (o, cb) => { if (c.dead) { c.late = (c.late || 0) + 1; return } sets++; const ks = Object.keys(o); ks.forEach(k => put(c.data, k, copy(o[k]))); fire(ks.map(k => k.split(/[.[]/)[0])); if (opt.onData) opt.onData(); if (cb) env.soon(() => cb.call(c)) }
    c.triggerEvent = (name, detail) => { const e = { name, detail: detail === undefined ? {} : detail, t: env.now() }; c.events.push(e); if (opt.onEvent) opt.onEvent(e) }
    c.selectComponent = s => opt.child ? opt.child(s, c) : null; c.selectAllComponents = () => []
    c.createSelectorQuery = () => env.query(c); c.groupSetData = f => f && f(); c.getPageId = () => 'p'; c.is = base; c.getTabBar = () => null; c.createIntersectionObserver = () => { const o = { observe() {}, disconnect() {}, relativeTo: () => o, relativeToViewport: () => o }; return o }
    c.animate = (s, k, ms, cb) => { sets++; if (cb) env.globals.setTimeout(cb, ms) }; c.clearAnimation = (s, a, b) => { const f = typeof a === 'function' ? a : b; if (f) f() }; c.applyAnimatedStyle = (s, f, o, cb) => { cb && cb({ styleId: 1 }) }
    const life = n => parts.forEach(d => { const f = d.lifetimes && d.lifetimes[n] || d[n]; if (typeof f === 'function') f.call(c) }), page = n => parts.forEach(d => { const f = d.pageLifetimes && d.pageLifetimes[n]; if (f) f.call(c) })
    const setProps = o => { const ks = Object.keys(o).filter(k => k in P || (c.extra = (c.extra || []).concat(k), false)), old = {}; ks.forEach(k => { old[k] = c.data[k]; c.data[k] = copy(o[k]) }); sets++; ks.forEach(k => { const f = P[k] && P[k].observer; if (f) (typeof f === 'string' ? c[f] : f).call(c, c.data[k], old[k]) }); fire(ks); if (opt.onData) opt.onData() }
    const h = { c, tree, props: P, get sets() { return sets }, render: () => render(tree, c.data), set: setProps, page,
      call(name, e) { const f = c[name]; if (typeof f !== 'function') throw new Error('绑定的方法不存在 ' + name); return f.call(c, e) },
      detach() { if (c.dead) return; life('detached'); c.dead = true },
      nodes(f) { const o = []; walk(h.render(), (n, up) => { if (n.tag && f(n, up)) o.push(Object.assign(n, { up })) }); return o },
      taps() { return h.nodes(n => (n.bind.tap || n.bind.touchend && !n.bind.touchmove) && !dead(n)) } }
    const dead = n => n.attrs.disabled === true || n.attrs['aria-disabled'] === true || n.attrs['aria-disabled'] === 'true' || /(^|\s)(is-)?(off|disabled)(\s|$)/.test(n.attrs.class || '')
    const ds = n => { const o = {}; for (const k in n.attrs) if (k.startsWith('data-')) o[k.slice(5).replace(/-(\w)/g, (_, a) => a.toUpperCase())] = n.attrs[k]; return o }
    h.tap = (n, x = 195, y = 600) => { const e = t => ({ type: t, timeStamp: env.now(), currentTarget: { dataset: ds(n), id: n.attrs.id || '' }, target: { dataset: ds(n), id: n.attrs.id || '' }, detail: { x, y }, touches: [], changedTouches: [{ clientX: x, clientY: y, pageX: x, pageY: y, x, y, identifier: 0 }] }); ['touchstart', 'touchend', 'tap'].forEach(t => { if (n.bind[t]) h.call(n.bind[t], Object.assign(e(t), t === 'touchstart' ? { touches: e(t).changedTouches } : {})) }) }
    h.touch = (n, t, x, y) => { const f = n.bind[t], p = { clientX: x, clientY: y, pageX: x, pageY: y, x, y, identifier: 0 }; if (f) h.call(f, { type: t, timeStamp: env.now(), currentTarget: { dataset: ds(n), id: n.attrs.id || '', offsetLeft: 0, offsetTop: 0 }, target: { dataset: ds(n), id: n.attrs.id || '' }, detail: {}, touches: t === 'touchend' ? [] : [p], changedTouches: [p] }) }
    life('created'); setProps({ ...props }); life('attached'); life('ready'); return h
  }
  return { norm, dir, loader, parse, render, walk, text, label, mount, val }
})
