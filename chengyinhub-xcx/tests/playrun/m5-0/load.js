'use strict';
// node 里按路径真的加载组件（index.js + index.wxml + index.json）
const fs = require('fs'), path = require('path');
const W = require('./wx.js');
const XCX = path.resolve(__dirname, '../../..');
const files = {}, take = W.capture(global);
global.wx = global.wx || { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 47, pixelRatio: 3, screenHeight: 844, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, bottom: 83, right: 383, width: 87, height: 32 }), vibrateShort() {}, getStorageSync: () => '', setStorageSync() {}, nextTick: (f) => f(), createSelectorQuery: () => ({ select() { return this; }, in() { return this; }, boundingClientRect() { return this; }, exec() {} }) };
global.getApp = global.getApp || (() => ({ globalData: {} }));
/** root：从别的目录里取（宠物组件还没并进来时，用它自己分支上的那一份） */
function load(dir, root) {
  if (files[dir]) return files[dir];
  const f = path.join(root || XCX, dir), js = path.join(f, 'index.js'); delete require.cache[js]; require(js); const def = take(), json = JSON.parse(fs.readFileSync(path.join(f, 'index.json'), 'utf8')), using = {};
  Object.keys(json.usingComponents || {}).forEach((k) => { const u = json.usingComponents[k]; using[k] = path.relative(XCX, u[0] === '/' ? path.join(XCX, u) : path.join(f, u)).replace(/\/index$/, ''); });
  const wxml = W.parse(fs.readFileSync(path.join(f, 'index.wxml'), 'utf8')), wxs = {};
  wxml.forEach((n) => { if (n.tag === 'wxs' && n.at.src) wxs[n.at.module] = W.wxs(fs.readFileSync(path.join(f, n.at.src), 'utf8')); });
  return (files[dir] = { def: W.flat(def), wxml, using, wxs });
}
/** 只要数据和方法，不要画面（现有玩法组件） */
function bare(dir) { const js = path.join(XCX, dir, 'index.js'); delete require.cache[js]; require(js); return W.flat(take()); }
module.exports = { load, bare, XCX };
