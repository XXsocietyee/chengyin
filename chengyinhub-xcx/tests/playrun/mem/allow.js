'use strict'
// 离开以后允许留着的，一样一行写清为什么。别的一样都不许剩。
module.exports = [
  [/^监听 WindowResize /, '窗口尺寸的缓存（utils/nav-safe-area.js），整个小程序只挂一次，回调里不抓页面'],
]
module.exports.rest = (left) => left.filter((x) => !module.exports.some(([re]) => re.test(x)))
