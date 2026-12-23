'use strict';
// node 里按路径真的加载组件（index.js + index.wxml + index.json）
const fs = require('fs'), path = require('path');
const W = require('./wx.js');
const XCX = path.resolve(__dirname, '../../..');
const files = {}, take = W.capture(global);
global.wx = global.wx || { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 47, pixelRatio: 3, screenHeight: 844, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, bottom: 83, right: 383, width: 87, height: 32 }), vibrateShort() {}, getStorageSync: () => '', setStorageSync() {}, nextTick: (f) => f(), createSelectorQuery: () => ({ select() { return this; }, in() { return this; }, boundingClientRect() { return this; }, exec() {} }) };
global.getApp = global.getApp || (() => ({ globalData: {} }));
function load(dir) {
  if (files[dir]) return files[dir];
  const f = path.join(XCX, dir), js = path.join(f, 'index.js'); delete require.cache[js]; require(js); const def = take(), json = JSON.parse(fs.readFileSync(path.join(f, 'index.json'), 'utf8')), using = {};
  Object.keys(json.usingComponents || {}).forEach((k) => { const u = json.usingComponents[k]; using[k] = path.relative(XCX, u[0] === '/' ? path.join(XCX, u) : path.join(f, u)).replace(/\/index$/, ''); });
  return (files[dir] = { def: W.flat(def), wxml: W.parse(fs.readFileSync(path.join(f, 'index.wxml'), 'utf8')), using });
}
/** 只要数据和方法，不要画面（现有玩法组件） */
function bare(dir) { const js = path.join(XCX, dir, 'index.js'); delete require.cache[js]; require(js); return W.flat(take()); }
module.exports = { load, bare, XCX };
