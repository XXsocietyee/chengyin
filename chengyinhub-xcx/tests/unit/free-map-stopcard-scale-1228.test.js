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

test('stopCard 从 lead(fit=true) 切到 arrival(fit=false) 时强制把 _scale 重置回 16', () => {
  const { def, includeCalls } = loadFreeMap();
  const yuyuan = { lat: 31.2272, lng: 121.4921, nodeId: 6 };
  const chenghuangmiao = { lat: 31.2256, lng: 121.4924, nodeId: 7 };
  const { inst, history } = mount(def, {
    stopCard: 'lead',
    stopLook: 'stardust',
    fit: true,
    scale: 16,
    center: yuyuan,
    target: yuyuan,
    nodes: [yuyuan],
    player: { lat: 31.2300, lng: 121.4900 },
  });

  // 先以 lead 形态框住两点
  inst._rebuild();
  assert.equal(includeCalls.length, 1, '近距离 lead 应调用 includePoints 框住两点');

  // 切换到城隍庙 arrival (fit=false, player=null)，scale prop 仍为 16
  inst.data.stopCard = 'arrival';
  inst.data.fit = false;
  inst.data.player = null;
  inst.data.center = chenghuangmiao;
  inst.data.target = chenghuangmiao;
  inst.data.nodes = [chenghuangmiao];
  history.length = 0;

  def.properties.fit.observer.call(inst, false, true);
  assert.ok(history.length >= 2, 'fit true->false 必须先改一次 _scale 再落回 16，才能强制原生地图重设比例');
  assert.notEqual(history[0]._scale, 16);
  assert.equal(inst.data._scale, 16);
  assert.equal(inst.data._center.lat, chenghuangmiao.lat);
  assert.equal(inst.data._center.lng, chenghuangmiao.lng);
});

test('stopCard 框住玩家时距离超过街区范围也不得缩到小于 14', () => {
  const { def, includeCalls } = loadFreeMap();
  const chenghuangmiao = { lat: 31.2256, lng: 121.4924, nodeId: 7 };
  // 玩家距离约 4km，仍在原 5.5km 阈值内，但直接 includePoints 会缩到半个上海 (<14)
  const { inst } = mount(def, {
    stopCard: 'lead',
    stopLook: 'stardust',
    fit: true,
    scale: 16,
    center: chenghuangmiao,
    target: chenghuangmiao,
    nodes: [chenghuangmiao],
    player: { lat: 31.2600, lng: 121.4700 },
  });

  inst._rebuild();
  assert.equal(includeCalls.length, 0, '远距离 stopCard 不应直接 includePoints 缩到半个上海');
  assert.ok(inst.data._scale >= 14, `stopCard _scale 不得小于 14，实际为 ${inst.data._scale}`);
  assert.equal(inst.data._center.lat, chenghuangmiao.lat);
});
