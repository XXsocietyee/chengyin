// 在 node 里把真正的 index.js 装起来：假 Component、假 wx，记下它发出来的每一件事
const fs = require('fs'), path = require('path'), Module = require('module');
function mount(dir, props, o) {
  const clock = o.clock, file = path.join(dir, 'index.js'), real = { C: global.Component, wx: global.wx, t: global.setTimeout, c: global.clearTimeout, d: Date.now };
  let def = null;
  global.Component = d => { def = d; };
  delete require.cache[file]; require(file); global.Component = real.C;
  const inst = { data: { ...def.data }, events: [], sets: [] };
  Object.keys(def.properties).forEach(k => { inst.data[k] = k in props ? props[k] : def.properties[k].value; });
  Object.assign(inst, def.methods);
  const fake = fn => (...a) => {
    global.setTimeout = (f, ms) => clock.wait(ms || 0, f); global.clearTimeout = i => clock.caf(i); Date.now = () => clock.now(); global.wx = { getWindowInfo: () => ({ windowWidth: o.W || 390, windowHeight: o.H || 844 }) };
    try { return fn(...a); } finally { global.setTimeout = real.t; global.clearTimeout = real.c; Date.now = real.d; global.wx = real.wx; }
  };
  inst.triggerEvent = (n, d) => inst.events.push([n, d]);
  inst.createSelectorQuery = () => { let cb = null; const q = { select: () => q, fields: () => q, boundingClientRect: f => { cb = f; return q; }, exec: f => { if (cb) cb({ left: 24 }); if (f) f([{ width: 334, height: 111 }]); } }; return q; };
  const fire = keys => Object.keys(def.observers).forEach(k => { const ks = k.split(',').map(s => s.trim()); if (ks.some(x => keys.includes(x))) def.observers[k].apply(inst, ks.map(x => inst.data[x])); });
  inst.setData = d => { inst.sets.push(d); Object.assign(inst.data, d); fire(Object.keys(d)); };
  fake(() => { fire(Object.keys(def.properties)); def.lifetimes.attached.call(inst); })();
  return { inst, set: fake(d => inst.setData(d)), call: fake((m, ...a) => inst[m](...a)), run: fake(ms => clock.run(ms)), detach: fake(() => def.lifetimes.detached.call(inst)), of: n => inst.events.filter(e => e[0] === n).map(e => e[1]) };
}
module.exports = { mount };
