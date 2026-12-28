'use strict'
// 游玩页一部分动作在 playkit 分包里，点了才下载。这里当作已经下好：同步取到真的那一份。
// 只给测「动作本身做什么」的用例用；没下完、下载失败的情况在 play-click-acts.test.js。
const Module = require('node:module'), path = require('node:path')
const LAZY = path.join(__dirname, '../../pages/play/utils/play-lazy.js')
const compile = Module.prototype._compile
Module.prototype._compile = function (src, file) {
  const mine = /pages\/play\/utils\/[^/]+\.js$/.test(file) && /clickMixin\(\(\) => require\.async/.test(src) && file !== LAZY
  return compile.call(this, mine ? 'if (!require.async) require.async = (p) => Object.assign(Promise.resolve().then(() => require(p)), { now: () => require(p) });' + src : src, file)
}
const now = (p) => { p.catch(() => {}); return p.now() }
require(LAZY).clickMixin = (load, names) => {
  let mod = null, args = []
  const api = {}
  names.forEach((n) => { api[n] = function (...a) { mod = mod || now(load()).methods(...args); return mod[n].apply(this, a) } })
  return { methods(...a) { args = a; mod = null; return api }, warm() {} }
}
