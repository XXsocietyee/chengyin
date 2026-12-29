'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadFreeMap() {
  const file = path.join(__dirname, '../../components/cy/free-map/index.js');
  const code = fs.readFileSync(file, 'utf8');
  let def = null;
  const includeCalls = [];
  const ctx = {
    includePoints(arg) { includeCalls.push(arg); },
  };
  const fakeWx = {
    createMapContext() { return ctx; },
    nextTick(fn) { fn(); },
  };
  const sandbox = {
    Component(o) { def = o; },
    require(id) {
      if (id.includes('play-visual-tokens')) return { ROUTE_COLORS: ['#ff0'], ROUTE_BORDER_COLOR: '#fff' };
      if (id.includes('play-state-contract')) return { getPlayMapState: () => ({ key: 'target', markerKey: 'target' }) };
      if (id.includes('font-scale')) return { readFontScale: () => 1, mapFontSize: (s) => s };
      if (id.includes('play-marker-draw')) return { drawPlayStateMarker() {}, drawNumberedMarker() {} };
      if (id.includes('map-style')) return { toneLines: (l) => l, toneCircle: () => ({}), ROAM_3D: { skew: 0 }, paletteAccent: () => '' };
      throw new Error('unexpected require: ' + id);
    },
    wx: fakeWx,
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Number,
    String,
    Object,
    Array,
    JSON,
    Promise,
  };
  vm.runInNewContext(code, sandbox, { filename: file });
  return { def, includeCalls };
}

function mount(def, props) {
  const data = Object.assign({}, def.data);
  Object.keys(def.properties).forEach((k) => {
    data[k] = props[k] !== undefined ? props[k] : def.properties[k].value;
  });
  const history = [];
  const inst = {
    data,
    _icons: { target: 't.png', player: 'p.png', arrow: 'a.png' },
    _numIcons: {},
    setData(patch, cb) {
      history.push(Object.assign({}, patch));
      Object.assign(this.data, patch);
      if (cb) cb();
    },
    triggerEvent() {},
  };
  Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k].bind(inst); });
  return { inst, history };
}

test('站卡相机和地图守卫退出共享组件，大图仍按玩家与站点取景', () => {
  const { def, includeCalls } = loadFreeMap()
  for (const k of ['stopCard', 'stopLook', 'pet']) assert.equal(def.properties[k], undefined)
  for (const k of ['_holdScale', '_stopLock', '_stopRestyle']) assert.equal(def.methods[k], undefined)
  const target = { lat: 1, lng: 2, nodeId: 1 }
  const { inst } = mount(def, { fit: true, target, nodes: [target], player: { lat: 1.02, lng: 2 } })
  inst._rebuild()
  assert.equal(includeCalls.length, 1)
  assert.equal(includeCalls[0].points.length, 2)
  assert.equal(inst.data._scale, 16)
})

test('不框选时，换目标不会擅自改相机比例', () => {
  const { def, includeCalls } = loadFreeMap()
  const { inst, history } = mount(def, { fit: false })
  for (const lat of [1, 2]) {
    inst.data.target = { lat, lng: 2, nodeId: lat }
    inst.data.nodes = [inst.data.target]
    inst._rebuild()
  }
  assert.equal(includeCalls.length, 0)
  assert.ok(history.every(patch => !('_scale' in patch)))
})
