'use strict'

const PREFIX = 'roam_mist_v2'

function ownerOf(playerId) {
  const v = String(playerId == null ? '' : playerId).trim()
  return v && v !== '0' ? v : ''
}
function keyOf(playerId) { const o = ownerOf(playerId); return o ? PREFIX + ':' + o : '' }

function read(storage, playerId) {
  const key = keyOf(playerId)
  if (!key || !storage || typeof storage.getStorageSync !== 'function') return null
  try { const v = storage.getStorageSync(key); return v && typeof v === 'object' ? v : null } catch (e) { return null }
}
function write(storage, playerId, state) {
  const key = keyOf(playerId)
  if (!key || !storage || typeof storage.setStorageSync !== 'function') return false
  try { storage.setStorageSync(key, state); return true } catch (e) { return false }
}
function writeAsync(storage, playerId, state) {
  const key = keyOf(playerId)
  if (!key || !storage || typeof storage.setStorage !== 'function') return write(storage, playerId, state)
  try { storage.setStorage({ key, data: state, fail: () => {} }); return true } catch (e) { return false }
}
function clear(storage, playerId) {
  const key = keyOf(playerId)
  if (!key || !storage || typeof storage.removeStorageSync !== 'function') return true
  try { storage.removeStorageSync(key); return true } catch (e) { return false }
}

function mistOn(app) {
  // 业主 2026-12-09 开启:默认开,只有服务端 /api/config/features 显式下发 roamMistV2:false 才关(远程关停用)
  return !!(app && app.globalData && app.globalData.features && app.globalData.features.roamMistV2 !== false)
}

module.exports = { PREFIX, keyOf, read, write, writeAsync, clear, mistOn }
