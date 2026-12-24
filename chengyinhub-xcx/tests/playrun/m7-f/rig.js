'use strict';
// 假页面、假组件：跑真的 theme-backpack.js、evidence-cards.js、proto-bag、list-sheet。
const path = require('node:path');
const { tree } = require('./wxml-tree.js');
const XCX = path.join(__dirname, '../../..');
const toasts = [];
const calls = [];
global.wx = { getStorageSync: () => '', setStorageSync: () => {}, showToast: (o) => toasts.push(o.title), hideToast: () => {}, vibrateShort: () => {}, createSelectorQuery: () => ({}) };
global.getApp = () => ({ globalData: {} });
global.Behavior = global.Behavior || ((b) => b);
const at = (p) => path.join(XCX, p);

function component(file) {
  let def;
  const before = global.Component;
  global.Component = (d) => { def = d; };
  delete require.cache[require.resolve(at(file))];
  require(at(file));
  global.Component = before;
  return def;
}
function mount(file, props) {
  const def = component(file);
  const c = { data: JSON.parse(JSON.stringify(def.data)), events: [], ...def.methods };
  Object.entries(def.properties).forEach(([k, p]) => { c.data[k] = p.value; });
  c.data.reducedMotion = c.data.reducedMotion || false;
  c.triggerEvent = (n, d) => c.events.push([n, d]);
  c.setData = (patch, cb) => {
    Object.entries(patch).forEach(([k, v]) => {
      const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.');
      let o = c.data;
      keys.slice(0, -1).forEach((x) => { o = o[x]; });
      o[keys[keys.length - 1]] = v;
    });
    const top = Object.keys(patch).map((k) => k.split(/[.[]/)[0]);
    Object.entries(def.observers || {}).forEach(([k, fn]) => {
      const names = k.split(',').map((x) => x.trim());
      if (names.some((n) => top.includes(n))) fn.apply(c, names.map((n) => c.data[n]));
    });
    if (cb) cb();
  };
  c.setData(props);
  c.tree = () => tree(at(file.replace(/\.js$/, '.wxml')), c.data);
  return c;
}

const kit = require(at('tests/helpers/play-acts.js')).ready('theme-backpack');
const evidence = require(at('pages/play/utils/evidence-cards.js'));
const answers = [];
const req = (url, method, data) => { calls.push([url, method, data]); return Promise.resolve(answers.shift() || { code: 500, msg: '没有' }); };
const clone = (v) => JSON.parse(JSON.stringify(v));

function page(more) {
  const p = { data: { ...clone(kit.data), ...clone(evidence.data), nodes: [], topicId: 1, reducedMotion: false, lookClass: 'look--stardust', lookOn: true, chapter: { id: 701 }, kitReady: true, chrome: { sheetTop: 80 }, ...more }, sets: [], acts: [] };
  Object.assign(p, kit.methods(req), evidence.methods());
  p.setData = function (patch, cb) { p.sets.push(clone(patch)); mountLess(p.data, patch); if (cb) cb.call(p); };
  p._sessionParams = () => ({});
  p.refreshRouteState = () => Promise.resolve(true);
  p.selectComponent = () => null;
  p._startThemePoll = () => {};
  return p;
}
function mountLess(data, patch) {
  Object.entries(patch).forEach(([k, v]) => {
    const keys = k.replace(/\[(\d+)\]/g, '.$1').split('.');
    let o = data;
    keys.slice(0, -1).forEach((x) => { o = o[x]; });
    o[keys[keys.length - 1]] = v;
  });
}
const bagTree = (p) => tree(at('pages/play/theme-backpack.wxml'), p.data);
const bagOf = (p) => mount('pages/playkit/components/proto-bag/index.js', { bag: p.data.themeBag, tabs: p.data.themeBagTabs, tab: p.data.themeBackpackTab, nodes: p.data.nodes, lookClass: p.data.lookClass, show: true });
const sheetOf = (rows, empty) => { const c = mount('pages/playkit/components/list-sheet/index.js', { rows, empty: empty || '', look: 'look--stardust' }); return c; };

module.exports = { XCX, at, kit, evidence, page, mount, bagTree, bagOf, sheetOf, toasts, calls, answers, clone };
