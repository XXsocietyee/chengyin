'use strict'
/* 迷雾 Mist v2 · 本机存档(窄雾带的路线、圈、街、口袋、谜)。
 * 和足迹一样按玩家分桶存在手机上;退出账号时随账号私有键一起清(roam-player-memory 的 clearStorageForLogout
 * 只保留设备级白名单)。服务端存路线不在这一期。 */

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
/** 走路途中的定期存档走异步接口:写盘不占主线程(序列化仍在 JS 线程,v2 整数米存档约 100–350 KB)。 */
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

/** 开关:与本页其它灰度开关同一读法(features.xxx === true),默认关。 */
function mistOn(app) {
  return !!(app && app.globalData && app.globalData.features && app.globalData.features.roamMistV2 === true)
}

module.exports = { PREFIX, keyOf, read, write, writeAsync, clear, mistOn }
