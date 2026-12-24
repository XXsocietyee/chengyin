// 在 node 里把真正的 index.js 装起来：假的 Component / Behavior / wx，时间是假的，走多快由测试说了算。四个组件共用。
// 数得出：还剩几个定时器、几格画面、几个传感器监听、画布有没有还回去。
const path = require('path');
const G = require('node:vm').runInThisContext('this');

/** 接管 Date.now、setTimeout。用完 restore() */
function virtual() {
  const real = { now: Date.now, set: G.setTimeout, clear: G.clearTimeout, soon: G.setImmediate }, q = new Map();
  let now = 1e6, id = 1;
  Date.now = () => now;
  G.setTimeout = (fn, ms) => { q.set(id, { at: now + Math.max(0, ms || 0), fn }); return id++; };
  G.clearTimeout = i => { q.delete(i); };
  const run = ms => {
    const end = now + ms;
    for (;;) {
      let k = 0, m = null;
      q.forEach((v, i) => { if (v.at <= end && (!m || v.at < m.at)) { m = v; k = i; } });
      if (!m) break;
      q.delete(k); now = Math.max(now, m.at); m.fn();
    }
    now = end;
  };
  return {
    run, now: () => now, size: () => q.size,
    /** 一边走一边让 Promise 有机会接着跑 */
    async go(ms) { for (let i = 0; i < ms; i += 16) { run(16); await new Promise(r => real.soon(r)); } },
    restore() { Date.now = real.now; G.setTimeout = real.set; G.clearTimeout = real.clear; },
  };
}
const pen = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });

/** o：{W, H, noCanvas, noSensor:'gone'|'refuse', wx, wire(组件) 装之前再接几样} */
function world(o = {}) {
  const T = virtual(), W = o.W || 390, H = o.H || 844, w = { T, frames: new Map(), acc: new Set(), mot: new Set(), accOn: 0, motOn: 0, canvases: [], order: [] };
  let n = 0;
  const wx = {
    getWindowInfo: () => ({ windowWidth: W, windowHeight: H, screenHeight: H, pixelRatio: 3 }),
    getMenuButtonBoundingClientRect: () => ({ left: W - 94, top: 51, width: 87, height: 32 }),
    createOffscreenCanvas: () => ({ getContext: pen }),
    startAccelerometer(q) { w.order.push('acc.start'); if (o.noSensor === 'refuse') { if (q && q.fail) q.fail({ errMsg: 'deny' }); return; } w.accOn++; },
    stopAccelerometer() { w.accOn = 0; }, onAccelerometerChange(f) { w.acc.add(f); w.order.push('acc.on'); }, offAccelerometerChange(f) { w.acc.delete(f); },
    startDeviceMotionListening(q) { w.order.push('mot.start'); if (o.noSensor === 'refuse') { if (q && q.fail) q.fail({ errMsg: 'deny' }); return; } w.motOn++; },
    stopDeviceMotionListening() { w.motOn = 0; }, onDeviceMotionChange(f) { w.mot.add(f); w.order.push('mot.on'); }, offDeviceMotionChange(f) { w.mot.delete(f); },
  };
  if (o.noSensor === 'gone') Object.keys(wx).filter(k => /Acceler|Motion/.test(k)).forEach(k => delete wx[k]);
  Object.assign(wx, o.wx);
  const was = { wx: G.wx, Component: G.Component, Behavior: G.Behavior };
  G.wx = wx; G.Behavior = d => d;
  const canvas = () => { const c = { width: 0, height: 0, getContext: pen, requestAnimationFrame(f) { const i = ++n; w.frames.set(i, setTimeout(() => { w.frames.delete(i); f(Date.now()); }, 16)); return i; }, cancelAnimationFrame(i) { clearTimeout(w.frames.get(i)); w.frames.delete(i); } }; w.canvases.push(c); return c; };

  w.mount = (dir, props) => {
    const file = path.join(dir, 'index.js'); let def = null;
    G.Component = d => { def = d; };
    delete require.cache[require.resolve(file)]; delete require.cache[require.resolve('../../../../core/base-behavior.js')];
    require(file);
    const B = def.behaviors || [], P = Object.assign({}, ...B.map(b => b.properties), def.properties), M = Object.assign({}, ...B.map(b => b.methods), def.methods);
    const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data || {})), events: [], sets: 0 }, M); let live = false; const nodes = {};
    Object.keys(P).forEach(k => { c.data[k] = k in props ? props[k] : P[k].value; });
    if (o.wire) o.wire(c);
    const fire = keys => Object.keys(def.observers || {}).forEach(k => { const ks = k.split(',').map(s => s.trim()); if (ks.some(x => keys.includes(x))) def.observers[k].apply(c, ks.map(x => c.data[x])); });
    c.setData = (d, cb) => {
      if (!live && c.gone) c.late = (c.late || 0) + 1;
      c.sets++; Object.keys(d).forEach(k => { const p = k.split('.'); if (p[1]) c.data[p[0]][p[1]] = d[k]; else c.data[k] = d[k]; });
      fire(Object.keys(d)); if (cb) cb();
    };
    c.triggerEvent = (name, d) => { c.events.push([name, d]); if (c.on) c.on(name, d); };
    c.createSelectorQuery = () => {
      const out = []; let sel = '';
      const size = () => (sel === '.ro__paper' ? { width: Math.min(334, W - 48), height: o.paperH || 111 } : sel === '.rp__cv' ? { width: W, height: c.data.tall } : { left: 0, top: 0, width: W, height: H });
      const q = { select(s) { sel = s; return q; }, boundingClientRect(f) { const r = size(); out.push(r); if (f) f(r); return q; }, fields(f) { if (f.node) { if (!o.noCanvas && !nodes[sel]) nodes[sel] = canvas(); out.push(o.noCanvas ? null : Object.assign(size(), { node: nodes[sel] })); } else out.push(size()); return q; }, exec(f) { if (f) f(out); return q; } };
      return q;
    };
    if (def.lifetimes.created) def.lifetimes.created.call(c); fire(Object.keys(P)); live = true; def.lifetimes.attached.call(c);
    return {
      c, get data() { return c.data; }, set: d => c.setData(d), call: (m, ...a) => c[m](...a),
      of: name => JSON.parse(JSON.stringify(c.events.filter(e => e[0] === name).map(e => e[1] === undefined ? null : e[1]))),
      hide: () => def.pageLifetimes.hide.call(c), show: () => def.pageLifetimes.show.call(c),
      detach: () => { def.lifetimes.detached.call(c); live = false; c.gone = true; },
    };
  };
  /** 什么都没剩：定时器、画面帧、传感器；画布都缩成 1×1 还回去了 */
  w.left = () => ({ timers: T.size(), frames: w.frames.size, sensors: w.acc.size + w.mot.size + w.accOn + w.motOn, canvases: w.canvases.filter(c => c.width > 1).length });
  w.end = () => { T.restore(); Object.assign(G, was); };
  return w;
}
module.exports = { world, NONE: { timers: 0, frames: 0, sensors: 0, canvases: 0 } };
