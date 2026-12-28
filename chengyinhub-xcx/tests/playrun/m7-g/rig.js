'use strict';
// 假页面、假组件：跑真的 proto-sheets、play-help-panel.js、play-hud-overlays.js 和它们的真模板。
const path = require('node:path');
const { tree } = require('./wxml-tree.js');
const XCX = path.join(__dirname, '../../..');
const at = (p) => path.join(XCX, p);
const clone = (v) => JSON.parse(JSON.stringify(v));
const store = {};
const modals = [];
global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = clone(v); }, showToast: () => {}, hideToast: () => {}, vibrateShort: () => {}, createSelectorQuery: () => ({}), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}) };
global.getApp = () => ({ globalData: {}, getUserID: () => 'u1', getImgUrl: (u) => u });
global.getCurrentPages = () => [];
global.Behavior = global.Behavior || ((b) => b);

const modal = require(at('utils/modal.js'));
modal.show = (o) => { modals.push({ title: o.title, content: o.content, confirmText: o.confirmText }); o.success({ confirm: true }); };
const help = require(at('tests/helpers/play-acts.js')).ready('play-help-panel');
const overlays = require(at('tests/helpers/play-acts.js')).ready('play-hud-overlays');

function put(data, patch) {
  Object.entries(patch).forEach(([k, v]) => {
    const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.');
    let o = data;
    keys.slice(0, -1).forEach((x) => { o = o[x]; });
    o[keys[keys.length - 1]] = v;
  });
}

// answer(url, method, params) → 回应体
function page(data, answer) {
  const p = { calls: [], sets: [], acts: [], data: { ...clone(help.data), ...clone(overlays.data), nodes: [], topicId: 1, topicName: '', lookClass: 'look--stardust', reducedMotion: true, isPreview: false, isMock: false, sky: false, chrome: { contentTop: 90 }, ...clone(data) } };
  const send = (url, method, params) => { p.calls.push([url, method, clone(params || {})]); return Promise.resolve(answer ? answer(url, method, params) : { code: 500 }); };
  Object.assign(p, help.methods(send), overlays.methods(send, () => 'key'));
  p._routeState = { sessionId: '9000001', attributes: [{ key: 'counter.hp' }] };
  p._isPlayAccountCurrent = () => true;
  p.setData = (patch, cb) => { p.sets.push(clone(patch)); put(p.data, patch); if (cb) cb.call(p); };
  return p;
}

function component(file) {
  let def;
  const was = global.Component;
  global.Component = (d) => { def = d; };
  delete require.cache[require.resolve(at(file))];
  require(at(file));
  global.Component = was;
  return def;
}
function mount(file, props, owner) {
  const def = component(file);
  const c = { data: clone(def.data || {}), events: [], sets: [], ...def.methods, selectOwnerComponent: () => owner };
  Object.entries(def.properties || {}).forEach(([k, d]) => { c.data[k] = d.value; });
  c.triggerEvent = (n, d) => c.events.push([n, d]);
  c.setData = (patch, cb) => {
    c.sets.push(clone(patch));
    put(c.data, patch);
    const top = Object.keys(patch).map((k) => k.split(/[.[]/)[0]);
    Object.entries(def.observers || {}).forEach(([k, fn]) => {
      const names = k.split(',').map((x) => x.trim());
      if (names.some((n) => top.includes(n))) fn.apply(c, names.map((n) => c.data[n]));
    });
    if (cb) cb.call(c);
  };
  c.setData(props);
  c.tree = () => tree(at(file.replace(/\.js$/, '.wxml')), { ...c.data, press: {} });
  return c;
}
const SHEETS = 'pages/playkit/components/proto-sheets/index.js';
const sheet = (owner, kind, look) => mount(SHEETS, { look: look || 'look--stardust', reducedMotion: true, kind }, owner);
const reward = (owner, r) => mount(SHEETS, { look: 'look--stardust', reducedMotion: true, reward: r }, owner);
const pageTree = (p, file) => tree(at(`pages/play/${file}`), p.data);
const tick = () => new Promise((r) => { setImmediate(r); });

module.exports = { XCX, at, clone, page, mount, sheet, reward, pageTree, tick, store, modals, help, overlays };
