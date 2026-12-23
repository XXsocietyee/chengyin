// 在 node 里把真正的 index.js 装起来：放进单独的沙箱，给它假 Component、假 wx、假钟，记下它发出来的每一件事
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
function mount(dir, props, o) {
  const clock = o.clock, file = path.join(dir, 'index.js');
  let def = null;
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    Component: d => { def = d; }, require: Module.createRequire(file), Date: { now: clock.now },
    setTimeout: (f, ms) => clock.wait(ms || 0, f), clearTimeout: i => clock.caf(i),
    wx: { getWindowInfo: () => ({ windowWidth: o.W || 390, windowHeight: o.H || 844 }) },
  }, { filename: file });
  const inst = { data: { ...def.data }, events: [] };
  Object.keys(def.properties).forEach(k => { inst.data[k] = k in props ? props[k] : def.properties[k].value; });
  Object.assign(inst, def.methods);
  inst.triggerEvent = (n, d) => inst.events.push([n, d]);
  inst.createSelectorQuery = () => { let cb = null; const q = { select: () => q, fields: () => q, boundingClientRect: f => { cb = f; return q; }, exec: f => { if (cb) cb({ left: 24 }); if (f) f([{ width: 334, height: 111 }]); } }; return q; };
  const fire = keys => Object.keys(def.observers).forEach(k => { const ks = k.split(',').map(s => s.trim()); if (ks.some(x => keys.includes(x))) def.observers[k].apply(inst, ks.map(x => inst.data[x])); });
  inst.setData = d => { Object.assign(inst.data, d); fire(Object.keys(d)); };
  fire(Object.keys(def.properties)); def.lifetimes.attached.call(inst);
  return { inst, set: d => inst.setData(d), call: (m, ...a) => inst[m](...a), run: clock.run, detach: () => def.lifetimes.detached.call(inst), of: n => JSON.parse(JSON.stringify(inst.events.filter(e => e[0] === n).map(e => e[1]))) };
}
module.exports = { mount };
