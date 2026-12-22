'use strict';
/* Array 型属性经父页面点路径传入(#298 选章弹窗 0 行、#314 人物表 / 线索 / 证据卡)—— scripts/_shot_guard.js 规则 5 扫出的 15 处全部改成
 * type: null + observer 归一(utils/to-list.js)。每个组件:同一份行数据以数组 [..] 和类数组 {0:..} 两种形状进来,渲染用的字段出同样的行。
 * 用一个最小 observer 引擎跑组件自己的 observers(单键与 'a, b' 组合键都触发),不 mock 组件逻辑。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const { toList } = require('../../utils/to-list.js');

function load(rel) {
  let def = null;
  const saved = { Component: global.Component, getApp: global.getApp, getCurrentPages: global.getCurrentPages, wx: global.wx, Behavior: global.Behavior };
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  global.getApp = () => ({ globalData: {} });
  global.getCurrentPages = () => [];
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812 }), getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812 }), createSelectorQuery: () => ({ in() { return this; }, select() { return this; }, selectAll() { return this; }, boundingClientRect() { return this; }, fields() { return this; }, exec() {} }), nextTick: (f) => f(), getStorageSync: () => '', setStorageSync() {} };
  const file = path.join(ROOT, rel + '.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { Object.assign(global, saved); }
  return def;
}

/** 组件实例:data = 属性默认值 + data;setData 写字段后触发引用该字段的 observers(含属性上的 observer),同步执行 */
function instance(def) {
  const inst = Object.assign({ data: {}, _timers: [] }, def.methods || {});
  const props = def.properties || {};
  Object.keys(props).forEach((k) => { const p = props[k]; inst.data[k] = p && typeof p === 'object' && 'value' in p ? p.value : undefined; });
  (def.behaviors || []).forEach((b) => { if (b && b.data) Object.assign(inst.data, JSON.parse(JSON.stringify(b.data))); if (b && b.methods) Object.keys(b.methods).forEach((m) => { if (!inst[m]) inst[m] = b.methods[m]; }); });
  Object.assign(inst.data, JSON.parse(JSON.stringify(def.data || {})));
  const obs = def.observers || {};
  let depth = 0;
  inst.setData = function (patch, cb) {
    const keys = Object.keys(patch);
    keys.forEach((k) => { this.data[k] = patch[k]; });
    if (++depth < 20) {
      keys.forEach((k) => { const p = props[k]; if (p && typeof p.observer === 'function') p.observer.call(this, this.data[k]); });
      Object.keys(obs).forEach((spec) => {
        const fields = spec.split(',').map((x) => x.trim());
        if (fields.some((f) => keys.indexOf(f) >= 0)) obs[spec].apply(this, fields.map((f) => this.data[f]));
      });
    }
    depth--;
    if (typeof cb === 'function') cb();
  };
  inst.triggerEvent = () => {};
  inst.createSelectorQuery = () => global.wx.createSelectorQuery();
  return inst;
}

const like = (arr) => Object.assign({}, arr);

/* back:WXML 直接 wx:for 这个属性的,observer 把 {0:..} 写回成数组;其它只在读的地方过 toList(不写回:setData 死字段门禁 U4)。
 * out:这个组件真正拿去渲染的字段(或渲染要用的读数) */
const CASES = [
  { rel: 'components/cy/completion-share-card/index', prop: 'kudosAvatars', back: true, rows: ['a.jpg', 'b.jpg', 'c.jpg'], out: (d) => d.kudosAvatars },
  { rel: 'pages/merchant/components/cy/tag-sheet/index', prop: 'items', rows: [{ key: 'a', label: '咖啡' }, { key: 'b', label: '书店' }], out: (d) => JSON.stringify(d._rows) },
  { rel: 'pages/merchant/components/cy/tag-sheet/index', prop: 'value', before: { items: [{ key: 'a', label: '咖啡' }, { key: 'b', label: '书店' }] }, rows: ['a', 'b'], out: (d) => d._sel },
  // 真机 Q107c:WXML 改画带位次 _k 的 modRows(wx:key="_k"),不再直接 wx:for 属性
  { rel: 'pages/playkit/components/playkit-journey-check/index', prop: 'mods', rows: [{ label: '夜里', value: -1 }, { label: '带伞', value: 2 }], out: (d) => d.modRows },
  { rel: 'pages/playkit/components/playkit-journey-check/index', prop: 'allowedActions', before: { r5: true }, rows: ['ROLL_CHECK', 'SUBMIT_CHECK'], out: (d) => [d.rollVisible, d.settleVisible], also: (inst) => [inst._canRoll()] },
  { rel: 'pages/playkit/components/chapter-flip/index', prop: 'faces', rows: [{ label: '第一章', cover: 'c1.jpg' }, { label: '第二章' }, { label: '通关 · 三' }],
    out: () => null, also: (inst) => { const seen = []; inst._covers = []; inst._off = () => ({ createImage: () => { const im = {}; seen.push(im); return im; } }); inst._loadFaces(); return seen.map((im) => im.src); } },
  { rel: 'pages/playkit/components/medal-screen/index', prop: 'items', back: true, rows: [{ name: '金' }, { name: '银' }], out: (d) => d.items },
  { rel: 'pages/playkit/components/medal-screen/index', prop: 'stats', back: true, rows: [{ k: '用时', v: 12 }, { k: '线索', v: 4 }], out: (d) => d.stats },
  // 真机 Q107c:WXML 改画去空、带位次 k 的 imgRows(wx:key="k"),不再直接 wx:for 属性
  { rel: 'pages/play/components/play-verdict/index', prop: 'images', rows: ['x.jpg', 'y.jpg'], out: (d) => d.imgRows },
  { rel: 'pages/playkit/components/playkit-album/index', prop: 'images', rows: ['1.jpg', '2.jpg', '3.jpg'], out: (d) => d.count },
  { rel: 'pages/publish/components/location-todos/index', prop: 'chapters', before: { view: { rows: [{ slotKey: 's1', nodeId: '1', title: '老邮局' }] } },
    rows: [{ nodes: [{ id: '1', name: '老邮局', address: '四川北路 1 号' }] }, { nodes: [] }], out: (d) => d.slots },
  { rel: 'components/cy/dropdown/index', prop: 'range', rows: [{ name: '第一章' }, { name: '第二章' }], out: (d) => d.labels },
  { rel: 'components/cy/option-sheet/index', prop: 'items', rows: ['拍照', '从相册选'], out: (d) => JSON.stringify(d.rows) },
  { rel: 'subpackageMember/components/cy/pass-unlock/index', prop: 'steps', back: true, rows: [{ k: 'pay' }, { k: 'seat' }], out: (d) => d.steps },
  { rel: 'pages/topic/components/cy/session-picker/index', prop: 'activities', before: { show: true },
    rows: [{ id: 1, name: '上午场', startDate: '2026-12-20 10:00:00', endDate: '2026-12-20 12:00:00' }, { id: 2, name: '下午场', startDate: '2026-12-21 14:00:00', endDate: '2026-12-21 16:00:00' }],
    out: (d) => JSON.stringify(d.days) },
];

for (const c of CASES) {
  test(c.rel.replace(/\/index$/, '') + ' · ' + c.prop + ':type:null,[..] 与 {0:..} 出同样的行', () => {
    const def = load(c.rel);
    assert.equal(def.properties[c.prop].type, null, c.prop + ' 仍按 Array 声明');
    const run = (incoming) => {
      const inst = instance(def);
      if (c.before) inst.setData(c.before);
      inst.setData({ [c.prop]: incoming });
      return { d: inst.data, extra: c.also ? c.also(inst) : null };
    };
    const fromArray = run(c.rows.slice());
    const fromLike = run(like(c.rows));
    assert.deepEqual(c.out(fromLike.d), c.out(fromArray.d), '渲染字段:{0:..} 与 [..] 出的一样');
    assert.deepEqual(fromLike.extra, fromArray.extra, '组件读这份数据的方法:{0:..} 与 [..] 一样');
    const shown = [].concat(c.out(fromArray.d), fromArray.extra || []);
    assert.ok(shown.some((x) => x !== null && x !== undefined && x !== false && x !== '[]' && x !== '{}' && !(Array.isArray(x) && !x.length) && !(x && typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length)), '渲染字段出了行:' + JSON.stringify(shown).slice(0, 200));
    if (c.back) {
      assert.ok(Array.isArray(fromLike.d[c.prop]), 'WXML 直接 wx:for 这个属性:{0:..} 写回成数组');
      assert.equal(fromLike.d[c.prop].length, c.rows.length);
      assert.deepEqual(run(null).d[c.prop], [], 'null 归一成 []');
    }
  });
}

test('utils/to-list.js:数组原样、{0:..} 按数字键排序、其它空数组;playkit 的 kit-list 副本行为一致', () => {
  const a = [1, 2];
  assert.equal(toList(a), a);
  assert.deepEqual(toList({ 1: 'b', 0: 'a', x: 'skip' }), ['a', 'b']);
  assert.deepEqual(toList(null), []);
  assert.deepEqual(toList('s'), []);
  const kit = require('../../pages/playkit/utils/kit-list.js').toList;   // playkit 分包里的副本(分包不 require 主包工具)
  for (const v of [[1], { 1: 'b', 0: 'a' }, null, 's', {}]) assert.deepEqual(kit(v), toList(v));
});
