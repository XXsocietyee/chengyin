'use strict'
/* 搬到线上的图:打开页面先取到本机再显示,没取完时底下的占位垫着。
 * fill(this, { free: 线上地址 }) → 取好一张写一张 data.far.free;now(地址) → 取过就给本机路径,没取过先给线上地址并开始取。
 * 取不到就给线上地址,让 <image> 自己再试;还是不行,露出来的是占位,不是空洞。 */
const local = {}
const waiting = {}

function get(url, done) {
  if (local[url]) { done(local[url]); return }
  if (waiting[url]) { waiting[url].push(done); return }
  waiting[url] = [done]
  const end = (path) => {
    const list = waiting[url]
    if (!list) return
    delete waiting[url]
    if (path) local[url] = path
    list.forEach((fn) => fn(path || url))
  }
  if (typeof wx === 'undefined' || !wx.getImageInfo) { end(''); return }
  wx.getImageInfo({ src: url, success: (r) => end(r && r.path), fail: () => end('') })
}

function fill(page, urls) {
  Object.keys(urls).forEach((key) => get(urls[key], (src) => {
    if (!page._unloaded && !page._detached && !page._disposed) page.setData({ ['far.' + key]: src })
  }))
}

function now(url) {
  if (!local[url]) get(url, () => {})
  return local[url] || url
}

module.exports = { fill, now }
