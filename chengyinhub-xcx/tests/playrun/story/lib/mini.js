'use strict';
/* 一个只够验收用的小程序运行时，跑在无头浏览器里：真排版、真画布、假时钟。
   不是微信：Skyline 的差别、真机字体、震动都验不到，那些一律写「未验」。
   每样东西都记账（LOG）：setData、写样式、起动画、画布落笔、发事件、调 wx 接口、打日志。 */
(function () {
  const F = {};                       // 相对小程序根的路径 → 文件内容
  const LOG = []; let now = 0, probe = false;
  const real = { st: window.setTimeout.bind(window), D: Date };
  const log = (k, o) => LOG.push(Object.assign({ k, t: Math.round(now) }, o));
  const errs = [];
  const fail = (e, at) => { errs.push(at + '：' + (e && e.message || e)); };

  /* ---------- 假时钟 ---------- */
  let seq = 1, T = new Map(), R = new Map();
  const clock = {
    setTimeout: (f, ms, ...a) => { const id = seq++; T.set(id, { at: now + Math.max(1, +ms || 0), f, a }); return id; },
    clearTimeout: (id) => { T.delete(id); },
    setInterval: (f, ms, ...a) => { const id = seq++; T.set(id, { at: now + Math.max(4, +ms || 0), f, a, ev: Math.max(4, +ms || 0) }); return id; },
    clearInterval: (id) => { T.delete(id); },
    raf: (f) => { const id = seq++; R.set(id, f); return id; },
    caf: (id) => { R.delete(id); },
  };
  const BASE = real.D.UTC(2026, 11, 23, 4, 0, 0);
  function FDate(...a) { if (!new.target) return new real.D(BASE + now).toString(); return a.length ? new real.D(...a) : new real.D(BASE + now); }
  FDate.now = () => BASE + now; FDate.UTC = real.D.UTC; FDate.parse = real.D.parse; FDate.prototype = real.D.prototype;
  const perf = { now: () => now };
  const roots = new Set();
  const anims = new Map();
  function syncAnims() {
    [document, ...roots].forEach((r) => r.getAnimations().forEach((a) => {
      if (!anims.has(a)) { anims.set(a, now); a.pause(); }
      const t = now - anims.get(a), end = a.effect ? a.effect.getComputedTiming().endTime : 0;
      try { if (t >= end) a.finish(); else a.currentTime = t; } catch (_) { a.currentTime = t; }
    }));
  }
  const micro = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  const frame = () => new Promise((r) => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; window.requestAnimationFrame(() => real.st(f, 0)); real.st(f, 60); });
  let ticks = 0;
  async function tick(ms) {
    const end = now + ms; let n = 0; syncAnims(); if (ms >= 100 || ++ticks % 5 === 0) await frame();
    while (now < end) {
      now = Math.min(end, now + 16); n++;
      for (const [id, t] of [...T].sort((a, b) => a[1].at - b[1].at)) {
        if (t.at > now || !T.has(id)) continue;
        if (t.ev) t.at += t.ev; else T.delete(id);
        try { t.f(...t.a); } catch (e) { fail(e, '定时器'); }
      }
      const rs = [...R]; R = new Map();
      rs.forEach(([, f]) => { try { f(now); } catch (e) { fail(e, '逐帧'); } });
      worklets.forEach((w) => w());
      if (n % 3 === 0) syncAnims();
      if (n % 24 === 0) await frame(); else if (n % 2 === 0 || now >= end) await micro();
    }
    syncAnims(); await micro();
  }
  /* 图片、字体是真的在加载，等它们到 */
  let loading = 0;
  async function settle() { for (let i = 0; i < 60 && (loading > 0 || i < 2); i++) { await new Promise((r) => real.st(r, 5)); await tick(16); } }

  /* ---------- 图片 ---------- */
  const temp = new Map();             // 临时图 → { url, rec }
  const base = (p, dir) => { const o = p[0] === '/' ? [] : dir.split('/'); p.split('/').forEach((x) => { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); }); return o.join('/'); };
  const urlOf = (s, dir) => { s = String(s || ''); if (!s) return ''; if (temp.has(s)) return temp.get(s).url; if (/^data:/.test(s)) return s; if (/^(https?:)?\/\//.test(s)) return '/__img?u=' + encodeURIComponent(s); return '/__file/' + base(s, dir || ''); };
  function hookImg(im) {
    let src = '';
    Object.defineProperty(im, 'src', { get: () => src, set: (v) => { src = v; loading++; im._rec = temp.has(v) ? temp.get(v).rec : null; im.setAttribute('src', urlOf(v)); } });
    const d = () => { loading--; }; im.addEventListener('load', d); im.addEventListener('error', d); return im;
  }

  /* ---------- 画布 ---------- */
  const PAINT = ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'drawImage', 'putImageData'];
  const apply = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  function hookCanvas(c, off) {
    if (c._hook) return c; c._hook = 1; c._rec = { texts: [], images: [], n: 0 };
    const get = c.getContext.bind(c), clear = () => { c._rec.texts = []; c._rec.images = []; };
    ['width', 'height'].forEach((k) => { const p = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k); Object.defineProperty(c, k, { get: () => p.get.call(c), set: (v) => { p.set.call(c, v); clear(); log('size', { w: c.width, h: c.height, off: !!off }); } }); });
    c.createImage = () => hookImg(new window.Image()); c.requestAnimationFrame = clock.raf; c.cancelAnimationFrame = clock.caf;
    c.createPath2D = (p) => (p ? new Path2D(p) : new Path2D());
    const tdu = c.toDataURL.bind(c); c.toDataURL = (...a) => { const u = tdu(...a), rec = snap(c); temp.set(u, { url: u, rec }); log('export', { off: !!off }); exports.push({ url: u, width: c.width, height: c.height, _rec: rec }); return u; };
    let g = null;
    c.getContext = (t) => {
      if (t && !/^2d/.test(t)) return null;
      if (g) return g; g = get('2d', { willReadFrequently: true });
      PAINT.forEach((n) => {
        const f = g[n].bind(g);
        g[n] = (...a) => {
          c._rec.n++; log('draw', { op: n, off: !!off, col: /^stroke/.test(n) ? String(g.strokeStyle) : /^fill/.test(n) ? String(g.fillStyle) : '' });
          const m = g.getTransform();
          if (n === 'clearRect') { const [x, y] = apply(m, a[0], a[1]), [x1, y1] = apply(m, a[0] + a[2], a[1] + a[3]); if (Math.min(x, x1) <= 1 && Math.min(y, y1) <= 1 && Math.max(x, x1) >= c.width - 1 && Math.max(y, y1) >= c.height - 1) clear(); }
          if (n === 'fillText') {
            const w = g.measureText(a[0]).width, fs = parseFloat((/([\d.]+)px/.exec(g.font) || [])[1]) || 10, al = g.textAlign, bl = g.textBaseline;
            const lx = a[1] + (al === 'center' ? 0 : al === 'right' || al === 'end' ? -w / 2 : w / 2), ly = a[2] + (bl === 'middle' ? 0 : bl === 'top' || bl === 'hanging' ? fs / 2 : bl === 'bottom' ? -fs / 2 : -fs * 0.35);
            const [x, y] = apply(m, lx, ly), k = Math.hypot(m.a, m.b);
            if (x >= 0 && y >= 0 && x <= c.width && y <= c.height && g.globalAlpha > 0.02) {
              const r = { text: String(a[0]), x, y, w: w * k, h: fs * k, color: String(g.fillStyle), alpha: g.globalAlpha, rot: Math.atan2(m.b, m.a) };
              if (probe) r.under = under(g, c, x, y, w * k, fs * k);
              c._rec.texts.push(r);
            }
          }
          if (n === 'drawImage') {
            const s = a[0], rec = s && s._rec, d = a.length > 5 ? a.slice(5) : a.slice(1), sw = s.naturalWidth || s.width, sh = s.naturalHeight || s.height, sr = a.length > 5 ? a.slice(1, 5) : [0, 0, sw, sh], dw = d[2] == null ? sw : d[2], dh = d[3] == null ? sh : d[3];
            const [x, y] = apply(m, d[0] + dw / 2, d[1] + dh / 2);
            if (s && s.src) c._rec.images.push({ src: s.src, x, y, w: dw * Math.hypot(m.a, m.b), h: dh * Math.hypot(m.c, m.d) });
            if (rec) { const kx = dw / sr[2], ky = dh / sr[3], z = Math.hypot(m.a, m.b);
              rec.texts.forEach((q) => { const [X, Y] = apply(m, d[0] + (q.x - sr[0]) * kx, d[1] + (q.y - sr[1]) * ky); c._rec.texts.push(Object.assign({}, q, { x: X, y: Y, w: q.w * kx * z, h: q.h * ky * z, rot: q.rot + Math.atan2(m.b, m.a), alpha: q.alpha * g.globalAlpha })); });
              rec.images.forEach((q) => { const [X, Y] = apply(m, d[0] + (q.x - sr[0]) * kx, d[1] + (q.y - sr[1]) * ky); c._rec.images.push(Object.assign({}, q, { x: X, y: Y, w: q.w * kx * z, h: q.h * ky * z })); }); }
          }
          return f(...a);
        };
      });
      return g;
    };
    return c;
  }
  const snap = (c) => ({ texts: c._rec.texts.slice(), images: c._rec.images.slice(), w: c.width, h: c.height });
  /* 落笔前那一小块的颜色：[r,g,b,a]，取中位 */
  function under(g, c, x, y, w, h) {
    const W = Math.max(2, Math.round(w * 0.9)), H = Math.max(2, Math.round(h * 0.8)), X = Math.round(x - W / 2), Y = Math.round(y - H / 2);
    let d; try { d = g.getImageData(X, Y, W, H).data; } catch (_) { return null; }
    const px = []; for (let i = 0; i < d.length; i += 4 * Math.max(1, Math.floor(d.length / 4 / 120))) px.push([d[i], d[i + 1], d[i + 2], d[i + 3] / 255]);
    px.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); return [px[Math.floor(px.length * 0.25)], px[px.length >> 1], px[Math.floor(px.length * 0.75)]];
  }

  /* ---------- 动画线程的替身 ---------- */
  const worklets = new Set();
  const shared = (v) => { let run = null, val = v; const o = { get value() { return val; }, set value(x) { if (run) { worklets.delete(run); run = null; } if (x && x.__to !== undefined) { const a = val, t0 = now, d = x.ms; run = () => { const p = d ? Math.min(1, (now - t0) / d) : 1; val = a + (x.__to - a) * p; if (p >= 1) { worklets.delete(run); run = null; x.cb && x.cb(true); } }; worklets.add(run); } else val = x; } }; return o; };
  const worklet = { shared, derived: (f) => ({ get value() { return f(); } }), timing: (to, o, cb) => ({ __to: to, ms: (o && o.duration) == null ? 300 : o.duration, cb }), spring: (to, o, cb) => ({ __to: to, ms: 500, cb }), decay: () => 0, delay: (ms, a) => a, sequence: (...a) => a[a.length - 1], repeat: (a) => a, cancelAnimation: (s) => { s.value = s.value; }, runOnUI: (f) => f, runOnJS: (f) => f, Easing: new Proxy({}, { get: () => () => (x) => x }), scrollViewContext: {} };

  /* ---------- wx ---------- */
  const exports = [];
  const ok = (o, r) => { clock.setTimeout(() => { o && o.success && o.success(r); o && o.complete && o.complete(r); }, 5); };
  const win = () => ({ windowWidth: innerWidth, windowHeight: innerHeight, screenWidth: innerWidth, screenHeight: innerHeight, pixelRatio: 2, statusBarHeight: 20, safeArea: { top: 20, left: 0, right: innerWidth, bottom: innerHeight, width: innerWidth, height: innerHeight - 20 }, platform: 'ios', SDKVersion: '3.8.0', system: 'iOS 18.0' });
  const impl = {
    getWindowInfo: win, getSystemInfoSync: win, getDeviceInfo: win, getAppBaseInfo: win, getSystemSetting: () => ({}),
    getMenuButtonBoundingClientRect: () => ({ left: innerWidth - 97, right: innerWidth - 10, top: 26, bottom: 58, width: 87, height: 32 }),
    nextTick: (f) => { clock.setTimeout(f, 1); }, canIUse: () => true, worklet,
    createOffscreenCanvas: (a, b) => { const o = typeof a === 'object' ? a : { width: a, height: b }, c = document.createElement('canvas'); hookCanvas(c, 1); c.width = o.width || 300; c.height = o.height || 150; return c; },
    canvasToTempFilePath: (o) => { const c = o.canvas; if (!c) { o.fail && o.fail({ errMsg: 'canvasToTempFilePath:fail no canvas' }); return; } const u = c.toDataURL(o.fileType === 'jpg' ? 'image/jpeg' : 'image/png'), p = 'wxfile://tmp_' + temp.size; temp.set(p, temp.get(u)); ok(o, { tempFilePath: p }); },
    getImageInfo: (o) => { const im = hookImg(new window.Image()); im.onload = () => ok(o, { path: o.src, width: im.naturalWidth, height: im.naturalHeight }); im.onerror = () => { o.fail && o.fail({ errMsg: 'getImageInfo:fail' }); o.complete && o.complete({}); }; im.src = o.src; },
    downloadFile: (o) => { impl.getImageInfo({ src: o.url, success: () => ok(o, { statusCode: 200, tempFilePath: o.url }), fail: o.fail }); },
    loadFontFace: (o) => { o && o.fail && clock.setTimeout(() => o.fail({ errMsg: 'loadFontFace:fail' }), 5); },
    createIntersectionObserver: (c, o) => observer(c, o), createSelectorQuery: () => query(null), getStorageSync: () => '',
    getPerformance: () => perf,
  };
  const wx = new Proxy(impl, { get: (o, k) => { if (k in o) { return o[k]; } if (typeof k !== 'string') return undefined; return (...a) => { log('wx', { name: k, arg: safe(a[0]) }); }; }, has: () => true });
  const safe = (v) => { try { return JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (_) { return String(v); } };

  /* ---------- 模块 ---------- */
  const mods = {}; let def = null;
  const resolve = (p, dir) => { const b = base(p, dir); return [b, b + '.js', b + '/index.js'].find((q) => q in F); };
  function requireFrom(dir) {
    const req = (p) => {
      const f = resolve(p, dir); if (!f) throw new Error('找不到 require(' + p + ')，从 ' + dir);
      if (mods[f]) return mods[f].exports; const m = mods[f] = { exports: {} };
      if (/\.json$/.test(f)) { m.exports = JSON.parse(F[f]); return m.exports; }
      const con = {}; ['log', 'info', 'warn', 'error', 'debug'].forEach((k) => { con[k] = (...a) => log('console', { lv: k, text: a.map((x) => (typeof x === 'string' ? x : x instanceof Error ? x.message : JSON.stringify(safe(x)))).join(' ') }); });
      const fn = new Function('require', 'module', 'exports', 'wx', 'Component', 'Behavior', 'Page', 'getApp', 'getCurrentPages', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance', 'console', 'window', 'document', F[f] + '\n//# sourceURL=mini/' + f);
      fn(requireFrom(f.replace(/\/[^/]*$/, '')), m, m.exports, wx, (d) => { def = d; }, (d) => d, () => {}, () => ({ globalData: {} }), () => [], clock.setTimeout, clock.clearTimeout, clock.setInterval, clock.clearInterval, clock.raf, clock.caf, FDate, perf, con, undefined, undefined);
      return m.exports;
    };
    req.async = (p) => Promise.resolve().then(() => req(p)); return req;
  }
  const wxsMod = {};
  function loadWxs(src, key, dir) {
    if (wxsMod[key]) return wxsMod[key]; const m = { exports: {} };
    new Function('require', 'module', 'exports', 'getDate', 'getRegExp', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'console', src)((p) => { const f = base(p, dir); return loadWxs(F[f], f, f.replace(/\/[^/]*$/, '')); }, m, m.exports, (...a) => new FDate(...a), (a, b) => new RegExp(a, b), clock.raf, clock.setTimeout, clock.clearTimeout, console);
    return (wxsMod[key] = m.exports);
  }

  /* ---------- 表达式 ---------- */
  const cache = {};
  const soft = (e) => e.replace(/'[^']*'|"[^"]*"|(\.\.\.)|([\w$)\]])\.(?=[A-Za-z_$])|([\w$)\]])\[/g, (m, sp, a, b) => (a ? a + '?.' : b ? b + '?.[' : m));
  function ev(e, sc) {
    if (!cache[e]) { try { cache[e] = new Function('$s', 'with($s){return (' + soft(e) + ')}'); } catch (x) { throw new Error('读不懂 {{' + e + '}}'); } }
    try { return cache[e](sc); } catch (x) { return undefined; }
  }
  const scope = (o) => new Proxy(o, { has: (_, k) => typeof k === 'string', get: (t, k) => (typeof k === 'string' ? t[k] : undefined) });
  function val(s, sc) {
    if (s == null) return true; const m = /^\s*\{\{([\s\S]*)\}\}\s*$/.exec(s); if (m && m[1].indexOf('}}') < 0) return ev(m[1], sc);
    return s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = ev(e, sc); return v == null ? '' : typeof v === 'object' ? String(v) : v; });
  }
  const rpx = (s) => String(s).replace(/(-?[\d.]+)rpx/g, (_, n) => (+n * innerWidth / 750).toFixed(3) + 'px');
  const styleOf = (v) => (v && typeof v === 'object' ? Object.keys(v).map((k) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ':' + v[k]).join(';') : v == null || v === false ? '' : String(v));
  const classOf = (v) => (Array.isArray(v) ? v.map(classOf).join(' ') : v && typeof v === 'object' ? Object.keys(v).filter((k) => v[k]).join(' ') : v == null || v === false ? '' : String(v));

  /* ---------- 渲染 ---------- */
  const TAG = { view: 'mp-view', text: 'mp-text', image: 'mp-image', 'scroll-view': 'mp-scroll', button: 'mp-button', canvas: 'canvas', 'cover-view': 'mp-view', 'root-portal': 'mp-view', swiper: 'mp-scroll', 'swiper-item': 'mp-view', label: 'mp-view', 'page-container': 'mp-view', 'movable-area': 'mp-view', 'movable-view': 'mp-view' };
  const UA = 'mp-view,mp-image,mp-scroll,mp-button{display:block;box-sizing:content-box}mp-image{width:320px;height:240px;overflow:hidden;position:relative}mp-image>img{position:absolute;left:0;top:0;width:100%;height:100%}mp-text{display:inline;white-space:pre-line}mp-button{position:relative;text-align:center;font-size:18px;line-height:2.55555556;padding:0 14px;border-radius:5px;box-sizing:border-box;overflow:hidden}mp-scroll{overflow:hidden}mp-scroll[scroll-y]{overflow-y:auto}mp-scroll[scroll-x]{overflow-x:auto;white-space:nowrap}canvas{display:block;width:300px;height:150px}[hidden]{display:none!important}:host{display:block}';
  const css = (p, seen) => { seen = seen || {}; if (seen[p] || !(p in F)) return ''; seen[p] = 1; const dir = p.replace(/\/[^/]*$/, ''); return F[p].replace(/@import\s+["']([^"']+)["']\s*;/g, (_, q) => css(base(q, dir), seen)); };
  const wx2css = (s) => rpx(s).replace(/(^|[\s,}>+~(])(view|image|button|scroll-view)(?=[\s.:#,{>+~)[])/g, (_, a, t) => a + TAG[t]).replace(/(^|[\s,}])page(?=[\s.:,{])/g, '$1:root');

  function build(kids, sc, I, out, slots) {
    let chain = null;
    kids.forEach((n) => {
      if (n.text != null) { const t = String(val(n.text, sc) ?? ''); out.push({ t: '#text', text: /\{\{/.test(n.text) ? t : t.replace(/^\s*\n\s*|\s*\n\s*$/g, '') }); return; }
      const A = n.attrs;
      if (n.tag === 'wxs' || n.tag === 'template' && A.name || n.tag === 'import') return;
      if ('wx:if' in A) { chain = !!val(A['wx:if'], sc); if (!chain) return; } else if ('wx:elif' in A) { if (chain) return; chain = !!val(A['wx:elif'], sc); if (!chain) return; } else if ('wx:else' in A) { if (chain) return; chain = true; } else chain = null;
      if ('wx:for' in A && !n._in) {
        let l = val(A['wx:for'], sc); if (typeof l === 'number') l = Array.from({ length: l }, (_, i) => i); const it = A['wx:for-item'] || 'item', ix = A['wx:for-index'] || 'index', key = A['wx:key'];
        const list = Array.isArray(l) ? l.map((v, i) => [i, v]) : l && typeof l === 'object' ? Object.entries(l) : typeof l === 'string' ? [...l].map((v, i) => [i, v]) : [];
        list.forEach(([i, v]) => { const s2 = scope(Object.assign(Object.create(sc.__raw || null), { __raw: null })); const raw = Object.assign({}, I.$m_scopeRaw(sc), { [it]: v, [ix]: i }), sc2 = I.$m_mk(raw); const m = Object.assign({}, n, { attrs: Object.assign({}, A) }); ['wx:for', 'wx:if', 'wx:elif', 'wx:else'].forEach((k) => delete m.attrs[k]); const b = out.length; build([m], sc2, I, out, slots); for (let q = b; q < out.length; q++) out[q].key = (key === '*this' ? v : key && v && v[key] != null ? v[key] : i) + '/' + (q - b); void s2; }); return;
      }
      if (n.tag === 'block') return build(n.kids, sc, I, out, slots);
      if (n.tag === 'include') { const p = base(A.src, I.dir); return build(WXML.parse(F[p] || ''), sc, I, out, slots); }
      if (n.tag === 'template') { const d = A.data ? ev('{' + A.data.trim().replace(/^\{\{|\}\}$/g, '') + '}', sc) : {}, tp = I.tpl[val(A.is, sc)]; if (tp) build(tp, I.$m_mk(Object.assign({}, I.wxs, d)), I, out, slots); return; }
      if (n.tag === 'slot') { out.push({ t: 'slot', at: A.name ? { name: String(val(A.name, sc)) } : {}, kids: [], ev: {} }); return; }
      const v = { t: n.tag, at: {}, ev: {}, ch: {}, props: {}, ds: {}, kids: [], key: null }, child = I.using[n.tag];
      Object.keys(A).forEach((k) => {
        const e = /^(?:(capture-bind|capture-catch|mut-bind|bind|catch):?)([\w:]+)$/.exec(k);
        if (/^wx:/.test(k)) return;
        if (e && k !== 'binding') { v.ev[e[2]] = { fn: val(A[k], sc), stop: /catch/.test(e[1]) }; return; }
        if (/^worklet:/.test(k)) return; const x = val(A[k], sc);
        if (/^change:/.test(k)) v.ch[k.slice(7)] = x; else if (/^data-/.test(k)) v.ds[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = x;
        else if (k === 'class') v.at.class = classOf(x); else if (k === 'style') v.at.style = styleOf(x); else if (k === 'id' || k === 'slot') v.at[k] = String(x); else if (/^aria-/.test(k)) v.at[k === 'aria-role' ? 'role' : k] = String(x); else v.props[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = x;
      });
      v.comp = child || null; build(n.kids, sc, I, v.kids, slots); out.push(v);
    });
    return out;
  }
  function make(v, I) {
    if (v.t === '#text') return document.createTextNode(v.text);
    let el;
    if (v.comp) { el = document.createElement('mp-c'); } else el = document.createElement(v.t === 'slot' ? 'slot' : TAG[v.t] || 'mp-view');
    if (v.t === 'canvas') hookCanvas(el);
    if (v.t === 'image') { const im = document.createElement('img'); el.append(im); el._img = im; im.addEventListener('load', () => { loading--; el._st = 'ok'; fire(el, 'load', { width: im.naturalWidth, height: im.naturalHeight }); }); im.addEventListener('error', () => { loading--; el._st = 'bad'; fire(el, 'error', { errMsg: 'fail' }); }); }
    el._I = I; el._v = { at: {}, ch: {}, props: {}, kids: [], ds: {} }; el._state = {}; return el;
  }
  function patch(el, v, I) {
    const o = el._v; el._ev = v.ev; el._ds = v.ds; el._tag = v.t; el._props = v.props;
    ['class', 'style', 'id', 'name', 'slot'].concat(Object.keys(Object.assign({}, o.at, v.at)).filter((k) => /^(aria-|role)/.test(k))).forEach((k) => { if (o.at[k] === v.at[k]) return; if (v.at[k] == null) el.removeAttribute(k); else el.setAttribute(k, k === 'style' ? rpx(v.at[k]) : v.at[k]); if ((k === 'class' || k === 'style') && el._live) log('style', { by: 'setData' }); });
    if (!v.comp) {
      const p = v.props, q = o.props; if (p.hidden) el.setAttribute('hidden', ''); else el.removeAttribute('hidden');
      ['scrollY', 'scrollX'].forEach((k) => el.toggleAttribute(k === 'scrollY' ? 'scroll-y' : 'scroll-x', p[k] !== undefined && p[k] !== false && p[k] !== 'false'));
      if (v.t === 'image') { if (p.src !== q.src) { el._rec = temp.has(p.src) ? temp.get(p.src).rec : null; el._st = ''; if (el._live) log('style', { by: 'src' }); if (p.src) { loading++; el._img.setAttribute('src', urlOf(p.src, I.dir)); } else el._img.removeAttribute('src'); } if (el._img) el._img.style.objectFit = p.mode === 'aspectFit' ? 'contain' : /aspectFill/.test(p.mode) ? 'cover' : p.mode === 'widthFix' ? 'contain' : 'fill'; if (p.mode === 'widthFix') { el._img.style.position = 'static'; el._img.style.height = 'auto'; el.style.height = 'auto'; } }
      if (p.disabled) el.setAttribute('disabled', ''); else el.removeAttribute('disabled');
    }
    const olds = [...(el._kids || [])], next = [];
    const pool = new Map(); olds.forEach((k, i) => { const kk = (k._vt || '') + '|' + (k._key == null ? 'i' + i : k._key); pool.set(kk, k); });
    v.kids.forEach((c, i) => { const t = c.comp ? 'C' + c.t : c.t, kk = t + '|' + (c.key == null ? 'i' + i : c.key); let k = pool.get(kk); if (k) pool.delete(kk); else { k = make(c, I); k._vt = t; k._key = c.key; k._new = 1; } next.push([k, c]); });
    pool.forEach((k) => { k.remove(); drop(k); });
    let at = v.t === 'image' ? el._img : null; const box = el._box || el;
    next.forEach(([k, c]) => { const ref = at ? at.nextSibling : box.firstChild; if (k !== ref) box.insertBefore(k, ref); at = k; if (c.t === '#text') { if (k.data !== c.text) { k.data = c.text; if (!k._new) log('text', {}); } } else patch(k, c, I); k._new = 0; });
    el._kids = next.map((x) => x[0]); el._v = v;
    if (v.comp) { if (!el._inst) mount(v.comp, v.props, el, I); else el._inst.$m_props(v.props); }
    Object.keys(v.ch).forEach((k) => { const a = v.props[k], b = o.props[k]; if (typeof v.ch[k] === 'function' && (!el._chd || JSON.stringify(a) !== JSON.stringify(b))) { const f = v.ch[k]; clock.setTimeout(() => { try { f(a, b, desc(I.host, I), desc(el, I)); } catch (e) { fail(e, 'wxs'); } }, 1); } }); el._chd = 1; el._live = 1;
  }
  function drop(k) { if (k._inst) k._inst.$m_gone(); if (k._kids) k._kids.forEach(drop); }

  /* wxs 里拿到的组件描述 */
  function desc(el, I) {
    if (!el) return null; if (el._desc) return el._desc; const find = (s) => (el === I.host ? I.root : el).querySelectorAll(cssSel(s));
    return (el._desc = { selectComponent: (s) => desc(find(s)[0], I), selectAllComponents: (s) => [...find(s)].map((e) => desc(e, I)), setStyle: (o) => { const s = typeof o === 'string' ? o : styleOf(o); const p = document.createElement('i'); p.style.cssText = rpx(s); if (typeof o === 'object') Object.keys(o).forEach((k) => { const n = k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()); el.style.setProperty(n, p.style.getPropertyValue(n)); }); else el.style.cssText += ';' + p.style.cssText; log('style', { by: 'wxs' }); }, addClass: (c) => { el.classList.add(c); log('style', { by: 'wxs' }); }, removeClass: (c) => { el.classList.remove(c); log('style', { by: 'wxs' }); }, hasClass: (c) => el.classList.contains(c), getDataset: () => el._ds || {}, getState: () => el._state || (el._state = {}), getBoundingClientRect: () => rect(el), callMethod: (n, a) => { try { I[n] && I[n](a); } catch (e) { fail(e, n); } }, requestAnimationFrame: clock.raf, triggerEvent: (n, d) => I.triggerEvent(n, d), getComputedStyle: (l) => { const c = getComputedStyle(el), r = {}; (l || []).forEach((k) => { r[k] = c[k]; }); return r; }, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout });
  }
  const cssSel = (s) => String(s).replace(/^\s*>>>\s*/, '').replace(/(^|[\s,>])(view|text|image|button|scroll-view)(?=$|[\s.:#,>[])/g, (_, a, t) => a + TAG[t]);
  const rect = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: r.left, y: r.top }; };
  function query(I) {
    let ctx = I; const jobs = []; let cur = null; const q = {
      in: (c) => { ctx = c; return q; }, select: (s) => { cur = [s, 0]; return n; }, selectAll: (s) => { cur = [s, 1]; return n; }, selectViewport: () => { cur = [null, 0]; return n; },
      exec: (cb) => { clock.setTimeout(() => { const r = jobs.map(([[s, all], f, g]) => { const l = s == null ? [document.getElementById('page')] : ctx ? [...ctx.root.querySelectorAll(cssSel(s))] : []; const v = all ? l.map(f) : l[0] ? f(l[0]) : null; g && g(v); return v; }); try { cb && cb.call(ctx, r); } catch (e) { fail(e, 'SelectorQuery'); } }, 2); return q; } };
    const n = { boundingClientRect: (g) => { jobs.push([cur, (e) => Object.assign({ id: e.id, dataset: e._ds || {} }, rect(e)), g]); return q; }, node: (g) => { jobs.push([cur, (e) => ({ node: e }), g]); return q; }, scrollOffset: (g) => { jobs.push([cur, (e) => ({ scrollTop: e.scrollTop, scrollLeft: e.scrollLeft, scrollHeight: e.scrollHeight }), g]); return q; }, context: () => q,
      fields: (o, g) => { jobs.push([cur, (e) => { const r = {}; const b = rect(e); if (o.id) r.id = e.id; if (o.dataset) r.dataset = e._ds || {}; if (o.rect) Object.assign(r, { left: b.left, top: b.top, right: b.right, bottom: b.bottom }); if (o.size) { r.width = e.offsetWidth || b.width; r.height = e.offsetHeight || b.height; } if (o.node) r.node = e; if (o.scrollOffset) { r.scrollTop = e.scrollTop; r.scrollLeft = e.scrollLeft; } (o.computedStyle || []).forEach((k) => { r[k] = getComputedStyle(e)[k]; }); return r; }, g]); return q; } };
    return q;
  }
  function observer(I, o) { let ro = {}; const l = []; const x = { relativeTo: (s, m) => { ro = { m }; return x; }, relativeToViewport: (m) => { ro = { m }; return x; }, observe: (s, cb) => { const m = ro.m || {}, io = new IntersectionObserver((es) => es.forEach((e) => { try { cb.call(I, { intersectionRatio: e.intersectionRatio, intersectionRect: e.intersectionRect, boundingClientRect: e.boundingClientRect, relativeRect: e.rootBounds, time: now, id: e.target.id, dataset: e.target._ds || {} }); } catch (er) { fail(er, 'IntersectionObserver'); } }), { rootMargin: ['top', 'right', 'bottom', 'left'].map((k) => (m[k] || 0) + 'px').join(' '), threshold: (o && o.thresholds) || [0] }); l.push(io); const e = I && I.root.querySelectorAll(cssSel(s)); clock.setTimeout(() => [...(e && e.length ? e : I ? I.root.querySelectorAll(cssSel(s)) : [])].forEach((q) => io.observe(q)), 1); }, disconnect: () => l.forEach((io) => io.disconnect()) }; return x; }

  /* ---------- 组件 ---------- */
  function merged(d) { const o = { properties: {}, data: {}, methods: {}, observers: [], life: [], pageLife: [] }; const add = (x) => { (x.behaviors || []).forEach((b) => b && typeof b === 'object' && add(b)); Object.assign(o.properties, x.properties || {}); Object.assign(o.data, x.data || {}); Object.assign(o.methods, x.methods || {}); Object.keys(x.observers || {}).forEach((k) => o.observers.push([k, x.observers[k]])); const l = Object.assign({}, ...['created', 'attached', 'ready', 'detached', 'moved'].map((k) => (x[k] ? { [k]: x[k] } : {})), x.lifetimes || {}); o.life.push(l); if (x.pageLifetimes) o.pageLife.push(x.pageLifetimes); }; add(d); return o; }
  const clone = (v) => { if (v === undefined) return v; if (typeof v === 'function' || v && v.nodeType) return v; try { return structuredClone(v); } catch (_) { return v; } };
  const DEF = { String: '', Number: 0, Boolean: false, Array: [], Object: null };
  const typeName = (p) => { const t = p && typeof p === 'object' && 'type' in p ? p.type : p; return t == null ? 'null' : t.name; };
  const coerce = (p, v) => { const t = typeName(p), has = p && typeof p === 'object' && 'value' in p; if (v === undefined) return has ? clone(p.value) : t === 'null' ? null : clone(DEF[t]); if (t === 'null') return v; if (t === 'String') return v == null ? '' : String(v); if (t === 'Number') return Number(v) || 0; if (t === 'Boolean') return v === '' ? true : !!v; if (t === 'Array') return Array.isArray(v) ? v : []; return v; };
  function setPath(o, path, v) { const k = path.replace(/\[(\w+)\]/g, '.$1').split('.'); let c = o; k.slice(0, -1).forEach((x, i) => { if (c[x] == null || typeof c[x] !== 'object') c[x] = /^\d+$/.test(k[i + 1]) ? [] : {}; c = c[x]; }); c[k[k.length - 1]] = v; return k[0]; }
  const load = (path) => { const d0 = def; def = null; delete mods[path + '.js']; requireFrom(path.replace(/\/[^/]*$/, ''))('./' + path.split('/').pop()); const d = def; def = d0; if (!d) throw new Error(path + ' 没有调用 Component()'); return d; };

  function mount(path, props, host, parent) {
    const spec = merged(load(path)), dir = path.replace(/\/[^/]*$/, ''), json = JSON.parse(F[path + '.json'] || '{}');
    const I = { is: path, dir, host, id: host.id, using: {}, tpl: {}, wxs: {}, renderer: 'webview', dataset: host._ds || {}, _dead: false }; host._inst = I; host._path = path;
    Object.keys(json.usingComponents || {}).forEach((k) => { const p = base(json.usingComponents[k], dir); I.using[k] = p + '.js' in F ? p : p + '/index'; });
    const root = I.root = host.attachShadow({ mode: 'open' }); roots.add(root); const st = document.createElement('style'); st.textContent = UA + wx2css(css(path + '.wxss')); root.append(st);
    const box = I.box = document.createElement('mp-root'); box.style.display = 'contents'; root.append(box); box._v = { at: {}, props: {}, kids: [], ch: {}, ds: {} };
    const ast = WXML.parse(F[path + '.wxml'] || ''); (function scan(k) { k.forEach((n) => { if (n.tag === 'wxs') { const m = n.attrs.module; if (n.attrs.src) { const f = base(n.attrs.src, dir); I.wxs[m] = loadWxs(F[f] || '', f, f.replace(/\/[^/]*$/, '')); } else I.wxs[m] = loadWxs(n.kids.map((x) => x.text).join(''), path + '#' + m, dir); } if (n.tag === 'import') { const f = base(n.attrs.src, dir); if (F[f]) scan(WXML.parse(F[f])); } if (n.tag === 'template' && n.attrs.name) I.tpl[n.attrs.name] = n.kids; if (n.kids) scan(n.kids); }); })(ast);
    const raws = new WeakMap(); I.$m_mk = (r) => { const s = scope(r); raws.set(s, r); return s; }; I.$m_scopeRaw = (s) => raws.get(s) || {};
    const data = I.data = clone(spec.data) || {}; I.properties = data; Object.keys(spec.properties).forEach((k) => { data[k] = coerce(spec.properties[k], props[k]); });
    Object.keys(spec.methods).forEach((k) => { I[k] = spec.methods[k]; });
    const life = (n, a) => spec.life.forEach((l) => { if (l[n]) try { l[n].apply(I, a || []); } catch (e) { fail(e, path + ' ' + n); } });
    let ready = false, dirty = false;
    const render = () => { if (I.$m_dead) return; try { patch(box, { t: 'mp-root', at: {}, props: {}, ev: {}, ch: {}, ds: {}, kids: build(ast, I.$m_mk(Object.assign({}, I.wxs, data)), I, []) }, I); } catch (e) { fail(e, path + ' 渲染'); } };
    const watch = (names) => { const get = (p) => p.replace(/\.?\*\*$/, '').replace(/\[(\w+)\]/g, '.$1').split('.').reduce((o, k) => (o == null || k === '' ? o : o[k]), data); spec.observers.forEach(([k, f]) => { const ks = k.split(',').map((x) => x.trim()); if (k === '**' || ks.some((p) => names.has(p.split(/[.[]/)[0]))) { const fn = typeof f === 'string' ? I[f] : f; try { fn.apply(I, ks.map(get)); } catch (e) { fail(e, path + ' observer ' + k); } } }); };
    I.setData = (o, cb) => { if (I.$m_dead) return; const ns = new Set(); Object.keys(o || {}).forEach((k) => ns.add(setPath(data, k, clone(o[k])))); log('set', { keys: Object.keys(o || {}), text: probeText ? JSON.stringify(safe(o)) : '', c: path }); if (ready || dirty) watch(ns); if (ready) render(); if (cb) clock.setTimeout(() => cb.call(I), 1); };
    I.$m_props = (p) => { const ns = new Set(), ch = []; Object.keys(p).forEach((k) => { if (!(k in spec.properties)) return; const v = coerce(spec.properties[k], p[k]), b = data[k]; if (v === b && (typeof v !== 'object' || v === null)) return; if (JSON.stringify(v) === JSON.stringify(b)) return; data[k] = clone(v); ns.add(k); ch.push([k, v, b]); }); if (!ns.size) return; ch.forEach(([k, v, b]) => { const ob = spec.properties[k] && spec.properties[k].observer; if (ob) try { (typeof ob === 'string' ? I[ob] : ob).call(I, v, b, [k]); } catch (e) { fail(e, path + ' ' + k); } }); watch(ns); render(); };
    I.triggerEvent = (n, d) => { if (!parent) log('event', { name: n, detail: safe(d) }); const h = host._ev && host._ev[n]; if (h && host._I) call(host._I, h.fn, { type: n, detail: d, target: { id: host.id, dataset: host._ds || {} }, currentTarget: { id: host.id, dataset: host._ds || {} } }); };
    I.createSelectorQuery = () => query(I); I.createIntersectionObserver = (o) => observer(I, o); I.createMediaQueryObserver = () => ({ observe() {}, disconnect() {} });
    I.selectComponent = (s) => { const e = root.querySelector(cssSel(s)); return e && e._inst || null; }; I.selectAllComponents = (s) => [...root.querySelectorAll(cssSel(s))].map((e) => e._inst).filter(Boolean); I.selectOwnerComponent = () => parent || null; I.groupSetData = (f) => f && f.call(I); I.getRelationNodes = () => []; I.setUpdatePerformanceListener = () => {}; I.hasBehavior = () => false; I.getPageId = () => 'page'; I.triggerPageLifetime = () => {};
    I.animate = (s, kf, ms, cb) => { [...root.querySelectorAll(cssSel(s))].forEach((e) => { const T3 = { translateX: (v) => px(v), translateY: (v) => px(v), translate: (v) => [].concat(v).map(px).join(','), translate3d: (v) => [].concat(v).map(px).join(','), rotate: deg, rotateX: deg, rotateY: deg, rotateZ: deg, scale: (v) => [].concat(v).join(','), scaleX: (v) => v, scaleY: (v) => v, skew: (v) => [].concat(v).map(deg).join(',') }; const fr = kf.map((k) => { const o = {}, t = []; Object.keys(k).forEach((n) => { if (n === 'ease') o.easing = k[n]; else if (n === 'offset' || n === 'opacity') o[n] = +k[n]; else if (T3[n]) t.push(n + '(' + T3[n](k[n]) + ')'); else o[n] = rpx(k[n]); }); if (t.length) o.transform = t.join(' '); return o; }); log('anim', { ms }); try { e.animate(fr, { duration: ms, fill: 'forwards' }); } catch (x) { fail(x, 'animate'); } }); if (cb) clock.setTimeout(() => cb.call(I), ms); };
    I.clearAnimation = (s, o, cb) => { [...root.querySelectorAll(cssSel(s))].forEach((e) => e.getAnimations().forEach((a) => a.cancel())); const f = typeof o === 'function' ? o : cb; if (f) clock.setTimeout(() => f.call(I), 1); };
    I.applyAnimatedStyle = (s, up, o, cb) => { const es = [...root.querySelectorAll(cssSel(s))]; let last = ''; const w = () => { if (I.$m_dead) return worklets.delete(w); const r = up() || {}, k = JSON.stringify(r); if (k === last) return; last = k; es.forEach((e) => Object.keys(r).forEach((n) => { e.style[n] = rpx(r[n]); })); log('style', { by: 'worklet' }); }; w(); worklets.add(w); cb && cb({ styleId: 1 }); }; I.clearAnimatedStyle = () => {};
    I.$m_gone = () => { if (I.$m_dead) return; life('detached'); I.$m_dead = true; roots.delete(root); (box._kids || []).forEach(drop); }; I.$m_page = (n) => spec.pageLife.forEach((l) => l[n] && l[n].call(I));
    I.$m_spec = spec; life('created'); dirty = true;
    Object.keys(spec.properties).forEach((k) => { const ob = spec.properties[k] && spec.properties[k].observer; if (ob && props[k] !== undefined) try { (typeof ob === 'string' ? I[ob] : ob).call(I, data[k], undefined, [k]); } catch (e) { fail(e, path + ' ' + k); } });
    watch(new Set(Object.keys(props))); life('attached'); ready = true; render(); life('ready'); return I;
  }
  const px = (v) => (typeof v === 'number' ? v + 'px' : rpx(v)), deg = (v) => (typeof v === 'number' ? v + 'deg' : v);
  let probeText = false;

  /* ---------- 手指 ---------- */
  function call(I, fn, e) { try { if (typeof fn === 'function') { const el = e._el; fn(Object.assign(e, { instance: desc(el, I) }), desc(I.host, I)); } else if (fn && I[fn]) I[fn](e); else if (fn && fn !== true) fail('没有这个方法 ' + fn, I.is); } catch (x) { fail(x, I.is + ' ' + (typeof fn === 'string' ? fn : 'wxs')); } }
  function fire(el, type, detail, touch) { let e = el; const tgt = { id: el.id, dataset: el._ds || {}, offsetLeft: el.offsetLeft, offsetTop: el.offsetTop }; const bub = /^(tap|touch|long)/.test(type); while (e) { const h = e._ev && e._ev[type]; if (h && e._I) { call(e._I, h.fn, Object.assign({ type, timeStamp: now, detail: detail || {}, target: tgt, currentTarget: { id: e.id, dataset: e._ds || {} }, _el: e }, touch || {})); if (h.stop) return; } if (!bub) return; e = e.parentNode instanceof ShadowRoot ? e.parentNode.host : e.assignedSlot || e.parentElement || (e.parentNode && e.parentNode.host); } }
  const hit = (x, y) => { let e = document.elementFromPoint(x, y); while (e && e.shadowRoot) { const n = e.shadowRoot.elementFromPoint(x, y); if (!n || n === e) break; e = n; } while (e && !e._ev && e.parentNode) e = e.parentNode.host || e.parentNode; return e; };
  const tc = (x, y) => { const t = { identifier: 0, clientX: x, clientY: y, pageX: x, pageY: y, x, y }; return t; };
  let held = null;
  const touch = { down(x, y) { held = hit(x, y); if (held) fire(held, 'touchstart', {}, { touches: [tc(x, y)], changedTouches: [tc(x, y)] }); return !!held; }, move(x, y) { if (held) fire(held, 'touchmove', {}, { touches: [tc(x, y)], changedTouches: [tc(x, y)] }); }, up(x, y, tap) { const h = held; held = null; if (!h) return; fire(h, 'touchend', {}, { touches: [], changedTouches: [tc(x, y)] }); if (tap !== false) fire(h, 'tap', { x, y }, { touches: [], changedTouches: [tc(x, y)] }); }, tap(x, y) { this.down(x, y); this.up(x, y); } };

  /* ---------- 舞台 ---------- */
  let comp = null, stage = null;
  function open(o) {
    close(); now = 0; T.clear(); R.clear(); worklets.clear(); anims.clear(); LOG.length = 0; errs.length = 0; exports.length = 0; probe = !!o.probe; probeText = !!o.probe || !!o.texts; loading = 0;
    Object.keys(mods).forEach((k) => delete mods[k]); Object.keys(wxsMod).forEach((k) => delete wxsMod[k]);
    const p = o.props; document.getElementById('app-css').textContent = 'html,body{margin:0;height:100%;overflow:hidden}' + UA.replace(':host{display:block}', '') + wx2css(css('app.wxss')) + wx2css(css('pages/play/look-tokens.wxss')) + '#page{position:relative;width:100vw;height:100vh;overflow-y:auto;overflow-x:hidden;background:var(--lk-bg);color:var(--lk-ink);font-family:-apple-system,"PingFang SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif;font-size:4.5333vw;line-height:1.95}#page::-webkit-scrollbar{display:none}';
    const pal = p.pal || 'default'; stage = document.createElement('div'); stage.id = 'page'; stage.className = 'play look--' + p.look + ' look-palette--' + pal + (o.cls ? ' ' + o.cls : '');
    const a = document.createElement('div'), b = document.createElement('div'), h = document.createElement('mp-c'); a.style.height = (o.before || 0) + 'px'; b.style.height = (o.after || 0) + 'px'; h.style.display = 'block'; if (o.full) h.style.height = innerHeight + 'px'; else if (o.pad) h.style.margin = '0 ' + o.pad + 'px';
    stage.append(a, h, b); document.body.append(stage); h._ev = {}; h._ds = {};
    try { comp = mount('pages/playrun/components/' + o.name + '/index', p, h, null); } catch (e) { fail(e, '挂载'); comp = null; } return !!comp;
  }
  function close() { if (comp) comp.$m_gone(); if (stage) stage.remove(); comp = null; stage = null; roots.clear(); }

  /* ---------- 看画面 ---------- */
  const flipped = (e) => { let n = e, hide = []; while (n && n.nodeType === 1) { if (getComputedStyle(n).backfaceVisibility === 'hidden') hide.push(n); n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentElement; } return hide.some((h) => { let M = new DOMMatrix(), q = h; while (q && q.nodeType === 1) { const t = getComputedStyle(q).transform; if (t && t !== 'none') M = new DOMMatrix(t).multiply(M); q = q.parentNode instanceof ShadowRoot ? q.parentNode.host : q.parentElement; } return M.m33 < 0; }); };
  const vis = (e) => { if (flipped(e)) return 0; let o = 1, n = e; while (n && n.nodeType === 1) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' && n === e) return 0; o *= +c.opacity; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentElement; } return o; };
  const walk = (f, r) => { const go = (n) => { if (n.nodeType === 1) { if (f(n) === false) return; if (n.shadowRoot) [...n.shadowRoot.childNodes].forEach(go); } else if (n.nodeType === 3) f(n); if (!n.shadowRoot && n.childNodes) [...n.childNodes].forEach(go); }; go(r || (comp && comp.host)); };
  const parentOf = (n) => n.parentElement || (n.parentNode && n.parentNode.host);
  /* 画面上每一处文字：普通文字按行，画布上的按落笔 */
  function texts() {
    const out = [];
    walk((n) => {
      if (n.nodeType === 1 && /^(STYLE|SCRIPT)$/.test(n.tagName)) return false;
      if (n.nodeType === 3) { const t = n.data; if (!t.trim()) return; const p = parentOf(n), o = vis(p); const g = document.createRange(), cs = getComputedStyle(p); g.selectNodeContents(n); const rs = [...g.getClientRects()].filter((r) => r.width > 0.5); if (!rs.length) return; const b = g.getBoundingClientRect(); out.push({ text: t.trim(), dom: 1, o, color: cs.color, fs: parseFloat(cs.fontSize), l: b.left, t: b.top, r: b.right, b: b.bottom, x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, lines: rs.length, tops: rs.map((r) => r.top), hide: cs.color === 'rgba(0, 0, 0, 0)', clip: clipped(p, b) }); return; }
      const rec = n.tagName === 'CANVAS' ? n._rec && { texts: n._rec.texts, w: n.width, h: n.height } : n._tag === 'image' ? n._rec : null;
      if (rec && rec.texts.length) { const o = vis(n), m = matrixOf(n), W = n.offsetWidth || 1, H = n.offsetHeight || 1; rec.texts.forEach((q) => { const [x, y] = m(q.x / rec.w * W, q.y / rec.h * H), k = W / rec.w * m.k; out.push({ text: q.text, dom: 0, o: o * q.alpha, color: q.color, fs: q.h * k, l: x - q.w * k / 2, r: x + q.w * k / 2, t: y - q.h * k / 2, b: y + q.h * k / 2, x, y, under: q.under, rot: q.rot }); }); }
    }); return out;
  }
  /* 逐个字的位置和颜色。画布上一次落笔好几个字的，按宽度摊开；叠着画了好几层的算一个，n 记层数 */
  const spread = (q, W) => { const cs = [...q.text], a = q.rot || 0, u = cs.map((c) => (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55)), sum = u.reduce((x, y) => x + y, 0) || 1; let at = -q.w / 2; return cs.map((c, i) => { const w = q.w * u[i] / sum, m = at + w / 2; at += w; return { c, x: q.x + Math.cos(a) * m, y: q.y + Math.sin(a) * m, color: q.color, one: cs.length === 1 }; }); };
  const dedupe = (l, near) => { const o = []; l.forEach((q) => { if (!q.c.trim()) return; const s = o.find((p) => p.c === q.c && Math.hypot(p.x - q.x, p.y - q.y) < near); if (s) { s.n++; s.color = q.color; } else o.push(Object.assign({ n: 1 }, q)); }); return o; };
  function chars() { const o = []; const btn = []; walk((n) => { if (n.nodeType === 1 && n._ev && n._ev.tap && n !== comp.host && n.getBoundingClientRect().height < 100) btn.push(n); });
    walk((n) => { if (n.nodeType === 1 && (n.tagName === 'STYLE' || btn.includes(n) && textIn(n))) return false; if (n.nodeType === 3) { const p = parentOf(n); if (vis(p) < 0.05) return; const col = getComputedStyle(p).color; let i = 0; for (const c of n.data) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + c.length); i += c.length; const r = g.getBoundingClientRect(); if (c.trim() && r.width) o.push({ c, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, color: col, dom: 1 }); } return; } });
    texts().filter((t) => !t.dom && t.o > 0.05).forEach((t) => spread({ text: t.text, x: t.x, y: t.y, w: t.r - t.l, rot: t.rot, color: t.color }).forEach((q) => o.push(q))); return dedupe(o, 4); }
  const charsOf = (c) => { const l = []; c._rec.texts.forEach((t) => spread(t).forEach((q) => l.push(q))); return dedupe(l, c.width / 90); };
  function clipped(p, b) { let n = p; while (n && n.nodeType === 1) { const c = getComputedStyle(n); if (n !== stage && /hidden|auto|scroll|clip/.test(c.overflowX + c.overflowY)) { const r = n.getBoundingClientRect(); if (b.bottom > r.bottom + 1.5 && r.height > 0 || b.right > r.right + 1.5) return true; } if (c.webkitLineClamp !== 'none' && n.scrollHeight > n.clientHeight + 1) return true; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentElement; } return false; }
  function matrixOf(el) { const r = el.getBoundingClientRect(); let M = new DOMMatrix(), n = el; while (n && n.nodeType === 1) { const t = getComputedStyle(n).transform; if (t && t !== 'none') M = new DOMMatrix(t).multiply(M); n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentElement; } const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, w = el.offsetWidth, h = el.offsetHeight; const f = (x, y) => { const X = x - w / 2, Y = y - h / 2; return [cx + M.a * X + M.c * Y, cy + M.b * X + M.d * Y]; }; f.k = Math.hypot(M.a, M.b) || 1; return f; }
  function taps() { const out = []; walk((n) => { if (n.nodeType !== 1 || !n._ev || !n._ev.tap || n === comp.host) return; const r = rect(n), o = vis(n); if (r.width < 1 || o < 0.1 || getComputedStyle(n).pointerEvents === 'none') return; let inner = 0; walk((q) => { if (q !== n && q._ev && q._ev.tap && vis(q) > 0.1) inner++; }, n); out.push(Object.assign(r, { o, inner, text: textIn(n), role: n.getAttribute('role') || '', label: n.getAttribute('aria-label') || '', dis: n.hasAttribute('disabled') || n.getAttribute('aria-disabled') === 'true', big: r.width * r.height > innerWidth * innerHeight * 0.55, bg: getComputedStyle(n).backgroundColor, color: getComputedStyle(n).color })); }); return out; }
  const textIn = (n) => { let s = ''; walk((q) => { if (q.nodeType === 1 && q.tagName === 'STYLE') return false; if (q.nodeType === 3) s += q.data; }, n); return s.trim(); };
  function images() { const out = []; walk((n) => { if (n._tag === 'image') out.push(Object.assign(rect(n), { src: n._props.src || '', o: vis(n), st: n._st || '' })); else if (n.tagName === 'CANVAS' && n._rec) n._rec.images.forEach((q) => { const W = n.offsetWidth, [x, y] = matrixOf(n)(q.x / n.width * W, q.y / n.height * n.offsetHeight), k = W / n.width; out.push({ src: q.src, cv: 1, o: vis(n), left: x - q.w * k / 2, top: y - q.h * k / 2, width: q.w * k, height: q.h * k, st: 'ok' }); }); else if (n.nodeType === 1) { const m = /url\(["']?([^"')]+)/.exec(getComputedStyle(n).backgroundImage); if (m) out.push(Object.assign(rect(n), { src: m[1], o: vis(n), st: 'css' })); } }); return out; }
  function labels() { const out = []; walk((n) => { if (n.nodeType === 1 && n.getAttribute('aria-label') && vis(n) > 0.01) out.push(n.getAttribute('aria-label')); }); return out; }
  function scrollers() { const out = []; walk((n) => { if (n.nodeType !== 1) return; const c = getComputedStyle(n); if (/auto|scroll/.test(c.overflowY) && n.scrollHeight > n.clientHeight + 1 || /auto|scroll/.test(c.overflowX) && n.scrollWidth > n.clientWidth + 1) out.push((n.className || n.tagName) + ' ' + n.scrollHeight + '>' + n.clientHeight); }); return out; }
  function canvases() { const out = []; walk((n) => { if (n.tagName === 'CANVAS') out.push(Object.assign(rect(n), { pw: n.width, ph: n.height, o: vis(n) })); }); return out; }
  const hostRect = () => rect(comp.host);
  /* 盖没盖住：图所在的地方，截图由外面做；这里给遮罩和盖层的样式签名 */
  function look() { const out = []; walk((n) => { if (n.nodeType !== 1 || n.tagName === 'STYLE') return; const c = getComputedStyle(n); out.push([n.className, c.opacity, c.transform, c.maskImage, c.maskPosition, c.maskSize, c.clipPath, c.height, c.width, c.backgroundPosition].join('~')); if (n.tagName === 'CANVAS') out.push(n._rec.n); }); return out.join('|'); }

  /* 把滚动位置交给组件。先用 demo.js 的 drive；没有就试常见的几条路。返回用了哪一条 */
  function drive() {
    const r = rect(comp.host), a = { y: r.top, top: r.top, height: r.height, viewH: innerHeight, scrollTop: stage.scrollTop, scrollHeight: stage.scrollHeight, clientHeight: stage.clientHeight, atBottom: stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 3 };
    let d = null; try { d = requireFrom(comp.dir)('./demo.js'); } catch (_) { d = null; }
    if (d && typeof d.drive === 'function') { try { d.drive(comp, a); } catch (e) { fail(e, 'demo.drive'); } return 'demo.drive'; }
    if (typeof comp.link === 'function' && !comp.$m_link) { comp.$m_link = 1; const all = () => { const q = query({ root: document }); const f = q.select; q.select = () => f('#page'); return q; }; try { comp.link({ host: { createSelectorQuery: all, animate: () => log('timeline', {}), clearAnimation: () => {} }, scroll: '#page' }); } catch (e) { fail(e, 'link'); } }
    if (typeof comp.link === 'function') return 'link()';
    if (typeof comp.moved === 'function') { if (comp.$m_y !== stage.scrollTop) { comp.$m_y = stage.scrollTop; comp.moved(); } return 'moved()'; }
    const m = ['onScroll', 'onPageScroll', 'scroll', 'setScroll', 'onChapterScroll'].find((k) => typeof comp[k] === 'function'); if (m) { try { comp[m](Object.assign({ detail: a, type: 'scroll' }, a)); } catch (e) { fail(e, m); } return m + '()'; }
    const p = Object.keys(comp.$m_spec.properties).find((k) => /^(scroll|scrollTop|scrollY)$/.test(k)); if (p) { comp.$m_props({ [p]: a.scrollTop }); return p + ' 属性'; }
    return '';
  }
  window.MINI = { chars, charsOf, F, LOG, errs, tick, settle, open, close, touch, texts, taps, images, labels, scrollers, canvases, hostRect, look, drive, exports, temp, snap, requireFrom, hookCanvas, getComp: () => comp, getStage: () => stage, set: (p) => comp.$m_props(p), scrollTo: (y) => { stage.scrollTop = y; }, clearLog: () => { LOG.length = 0; }, now: () => now, count: (ks) => LOG.filter((e) => ks.includes(e.k)).length, events: () => LOG.filter((e) => e.k === 'event').map((e) => ({ t: e.t, name: e.name, detail: e.detail })), probe: (v) => { probe = v; } };
})();
/* 几个常用的组合动作 */
(function () {
  const M = window.MINI;
  M.go = async (name, props, o) => { const ok = M.open(Object.assign({ name, props }, o)); if (ok) { await M.settle(); await M.tick((o && o.wait) || 60); await M.settle(); } return ok; };
  M.tapAt = (t) => { M.touch.tap(t.left + t.width / 2, t.top + t.height / 2); };
  M.main = () => M.taps().filter((t) => !t.big && t.inner === 0 && t.o > 0.3 && t.top < innerHeight && t.bottom > 0);
  M.acts = (type) => M.events().filter((e) => e.name === 'act' && e.detail && (!type || e.detail.type === type));
  M.inView = () => M.texts().filter((t) => t.o > 0.3 && !t.hide && t.b > 1 && t.t < innerHeight - 1);
  /* 每 100 毫秒里动了几下 */
  M.moves = (from, to) => { const b = {}; M.LOG.forEach((e) => { if (['style', 'anim', 'draw'].includes(e.k) && e.t >= from && e.t < to) { const k = Math.floor(e.t / 100); b[k] = (b[k] || 0) + 1; } }); return Object.keys(b).map((k) => +k * 100).sort((x, y) => x - y); };
  M.err = () => [...new Set(M.errs)].slice(0, 5);
})();
