'use strict';
/**
 * r17-L21(c5 P1-6):城市定向(mode 1)的离线副本。
 *
 * 自由探索(mode 2)早有 fe-story-cache;城市定向断网(地下、老街)时重进页 / 回前台重读 /api/play/nodes 失败,
 * 整段故事变成「加载失败，请重试」。这里在 /nodes 成功后按「账号 + 场次/主题」保存只读内容，剔除在线的个人答题凭据,断网时只读回放:正文、站点、地图照常显示;真断网时顶部是页面原有的「网络断了」条(只跟网络类型走),
 * 弱网读不到时另出「加载失败，请重试」副本条。写操作(到站、交答案、开局)照旧必须联网、由服务端判定,这里不排队、
 * 不补发、不在本地判对错;断网提交的门禁 / 失败放开 / 重发幂等只有 z25 那一份(_submitPlayKitAction + advanced-game)。
 *
 * · 只存 mode != 2 的回包;超过 MAX_BYTES 不存(本地存储单键 1MB 上限,留余量);
 * · 同一份不重复写(和上次写入的文本一样就跳过),异步写,不卡首屏;
 * · 超过 TTL_MS 或账号不对就当没有。
 * · 有上限(自检 8):索引键 INDEX_KEY 记每份副本的写入时间;每次写入顺手删掉过期的、超出 MAX_COPIES 份里最旧的,
 *   读到过期的当场删;每次启动第一次写入时再扫一遍存储里不在索引里的孤儿副本。副本不会无限累积。
 */
const { pausedRunStorageKey } = require('../../../utils/play-run-session.js');

const PREFIX = 'cy_route_nodes:';
const MAX_BYTES = 600 * 1024;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_COPIES = 3;
const INDEX_KEY = 'cy_route_nodes_idx';

function keyOf(scope) {
  const base = pausedRunStorageKey(scope);
  return base ? PREFIX + base : '';
}

const lastSaved = {};
let orphanSwept = false;

function drop(key) {
  delete lastSaved[key];
  try { if (typeof wx.removeStorage === 'function') wx.removeStorage({ key, fail: () => {} }); else wx.removeStorageSync(key); } catch (e) { /* 删不掉下次再扫 */ }
}

// 节点读明确拒绝后，不能在下一次断网时重新读到旧副本。
function forget(scope) {
  const key = keyOf(scope);
  if (!key) return;
  drop(key);
  try { wx.removeStorageSync(key); } catch (e) { /* 异步删除仍会执行 */ }
}

function readIndex() {
  try { const v = wx.getStorageSync(INDEX_KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
}

/** 记下 key 的写入时间并修剪:过期的、超出 MAX_COPIES 的最旧几份连同索引一起删。返回被删的 key。 */
function prune(key, at, now) {
  const idx = readIndex();
  if (key) idx[key] = at;
  const t = typeof now === 'number' ? now : Date.now();
  const removed = [];
  Object.keys(idx).forEach((k) => { if (k.indexOf(PREFIX) !== 0 || !(t - Number(idx[k]) < TTL_MS)) { removed.push(k); delete idx[k]; } });
  Object.keys(idx).sort((a, b) => Number(idx[b]) - Number(idx[a])).slice(MAX_COPIES).forEach((k) => { removed.push(k); delete idx[k]; });
  if (!orphanSwept && typeof wx.getStorageInfoSync === 'function') {
    orphanSwept = true;
    try { (wx.getStorageInfoSync().keys || []).forEach((k) => { if (k.indexOf(PREFIX) === 0 && !(k in idx) && removed.indexOf(k) < 0) removed.push(k); }); } catch (e) { /* 扫不到不影响写入 */ }
  }
  removed.forEach((k) => { if (k.indexOf(PREFIX) === 0) drop(k); });   // 索引里混进的别的名字只从索引里去掉,绝不删别人的存储键
  try { wx.setStorageSync(INDEX_KEY, idx); } catch (e) { /* 索引写失败:下次写入再修 */ }
  return removed;
}

// 同时用于写入和旧副本读回。JSON 遍历不会改动在线原对象。
function offlineField(key, value) {
  return key === 'diceAttempts' || key === 'diceReview' ? undefined : value;
}

/** @returns {boolean} 是否发起了写入 */
function save(scope, d, now) {
  const key = keyOf(scope);
  if (!key || !d || typeof d !== 'object' || Number(d.mode) === 2 || !Array.isArray(d.nodes) || !d.nodes.length) return false;
  let text = '';
  try { text = JSON.stringify(d, offlineField); } catch (e) { return false; }
  if (text.length > MAX_BYTES) return false;
  if (lastSaved[key] === text) return false;
  lastSaved[key] = text;
  const at = typeof now === 'number' ? now : Date.now();
  const value = { owner: String(scope.memberId), at, data: text };
  try {
    if (prune(key, at, at).indexOf(key) >= 0) return false;
    if (typeof wx.setStorage === 'function') wx.setStorage({ key, data: value, fail: () => { delete lastSaved[key]; } });
    else wx.setStorageSync(key, value);
    return true;
  } catch (e) { delete lastSaved[key]; return false; }
}

/** 离线读:同一账号、未过期才给;返回 /nodes 回包同形的 data,读不到返回 null。 */
function read(scope, now) {
  const key = keyOf(scope);
  if (!key) return null;
  try {
    const v = wx.getStorageSync(key);
    if (!v || typeof v !== 'object' || v.owner !== String(scope.memberId) || typeof v.data !== 'string') return null;
    const t = typeof now === 'number' ? now : Date.now();
    if (!(t >= Number(v.at) && t - Number(v.at) < TTL_MS)) { drop(key); prune('', 0, t); return null; }
    const d = JSON.parse(v.data, offlineField);
    if (!(d && Array.isArray(d.nodes) && Number(d.mode) !== 2)) return null;
    Object.defineProperty(d, 'savedAt', { value: Number(v.at), enumerable: false });   // 离线条上显示「缓存更新于」用,不进 setData
    return d;
  } catch (e) { return null; }
}

function resetForTest() { Object.keys(lastSaved).forEach((k) => { delete lastSaved[k]; }); orphanSwept = false; }

module.exports = { save, read, forget, keyOf, prune, PREFIX, INDEX_KEY, MAX_BYTES, MAX_COPIES, TTL_MS, resetForTest };
