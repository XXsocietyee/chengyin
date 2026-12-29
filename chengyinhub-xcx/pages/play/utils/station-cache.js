'use strict'
// 只保存已公开站点的裁图。索引按账号、主题、清单和站点隔离，文件名不带坐标。
// 专用目录最多 12 张，每张至多 320 KiB。写入前清理失去索引的旧文件。
const INDEX = 'cy_station_crops_v1', COUNT = 12, SIZE = 320 * 1024
function owner(page) {
  if (!wx.env?.USER_DATA_PATH || !wx.getFileSystemManager || page.data.carol || page.data.isPreview || page.data.isMock) return
  const id = page._runSessionScope?.().memberId
  return id ? JSON.stringify([String(id), String(page.data.topicId)]) : ''
}
function read() {
  const data = wx.getStorageSync(INDEX)
  return Array.isArray(data?.hints) && Array.isArray(data?.rows) ? data : { hints: [], rows: [] }
}
const dir = () => wx.env.USER_DATA_PATH + '/cy-station-v1'
function path(name) {
  if (!/^\d+-\d+\.png$/.test(name)) throw Error('station filename')
  return dir() + '/' + name
}
function drop(fs, row) {
  try { fs.unlinkSync(path(row.name)) } catch (_) { /* 文件已被系统清理 */ }
}
function discard(page, src) {
  try {
    const id = owner(page)
    if (!id) return
    const data = read()
    data.rows = data.rows.filter(row => {
      if (row.id !== id || path(row.name) !== src) return true
      drop(wx.getFileSystemManager(), row)
      return false
    })
    wx.setStorageSync(INDEX, data)
  } catch (_) { /* 不阻止恢复站卡 */ }
}
function confirm(page, L, revision, offline = false) {
  try {
    const id = owner(page)
    if (!id) return
    const data = read()
    const sign = L && JSON.stringify([L.W, L.H, L.x0, L.y0, L.z, L.img.dark, L.img.light, revision])
    const old = data.hints.find(h => h.id === id)
    if (old?.sign === sign && sign) return true
    const previous = !!old || data.rows.some(r => r.id === id)
    data.hints = data.hints.filter(h => h.id !== id)
    if (sign) data.hints.unshift({ id, sign })
    data.hints = data.hints.slice(0, 24)
    // 断网只撤预留。已核过站点的实图可以离线看，清单明确变更则删除。
    if (!offline) data.rows = data.rows.filter(row => {
      if (row.id !== id || row.sign === sign) return true
      drop(wx.getFileSystemManager(), row)
      return false
    })
    wx.setStorageSync(INDEX, data)
    return previous
  } catch (_) { /* 无存储权限仍可现裁 */ }
}
function lookup(page, key) {
  try {
    const id = owner(page)
    if (!id) return
    const data = read(), hint = data.hints.find(h => h.id === id)
    const row = data.rows.find(r => r.id === id && r.key === key && (!hint || r.sign === hint.sign))
    if (row) {
      const src = path(row.name)
      try {
        if (wx.getFileSystemManager().statSync(src).size === row.size) return { src }
      } catch (_) { /* 已清掉，按未命中处理 */ }
    }
    if (hint) return { src: '' }
  } catch (_) { /* 索引损坏 */ }
}
function save(page, key, src) {
  try {
    const id = owner(page)
    if (!id) return
    const data = read(), hint = data.hints.find(h => h.id === id)
    if (!hint) return
    const fs = wx.getFileSystemManager(), size = fs.statSync(src).size
    if (!(size > 0 && size <= SIZE)) return
    try { fs.mkdirSync(dir(), true) } catch (_) { /* 已存在 */ }
    data.rows = data.rows.filter(r => r.id !== id || r.key !== key).slice(1 - COUNT)
    const keep = new Set(data.rows.map(r => r.name))
    const names = fs.readdirSync(dir())
    for (const file of names) {
      if (!keep.has(file) && /^\d+-\d+\.png$/.test(file)) fs.unlinkSync(path(file))
    }
    const row = { id, key, sign: hint.sign, name: Date.now() + '-' + Math.floor(Math.random() * 1e6) + '.png', size }
    if (names.includes(row.name)) return
    fs.copyFileSync(src, path(row.name))
    data.rows.push(row)
    wx.setStorageSync(INDEX, data)
  } catch (_) { /* 满盘时保留本次临时图 */ }
}
module.exports = { confirm, lookup, save, discard }
