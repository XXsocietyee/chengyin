'use strict';
/**
 * 定向模式(mode 1)离线缓存(r17-L16 契约 §8)。
 * /api/play/nodes 成功后按「账号 + 场次/主题」存一份回包(记录上盖着局号与账号);断网打不开时只读打开同一份,
 * 页面照旧显示离线条。写操作(到达 / 打卡 / 答题)仍走网络,这里不排队、不补发。读不到 / 存不上都当没有。
 * 自由探索(mode 2)走 fe-story-cache.js,不在这里存。
 */
const { pausedRunStorageKey } = require('./play-run-session.js');

const PREFIX = 'cy_orient_nodes:';
const MAX_CHARS = 512 * 1024;   // 单键上限 1MB,留一半余量;超了不存
const IDX = 'cy_orient_idx', KEEP = 3; // 最多留最近 3 局,旧的删掉(本机存储总共 10MB)

function keyOf(scope) {
  const base = pausedRunStorageKey(scope);
  return base ? PREFIX + base : '';
}

function save(scope, d) {
  const key = keyOf(scope), runId = String((scope && scope.routeSessionId) || '');
  if (!key || !runId || !d || Number(d.mode) === 2 || !Array.isArray(d.nodes)) return false;
  const value = { owner: String(scope.memberId), runId, d };
  try {
    if (JSON.stringify(value).length > MAX_CHARS) return false;
    wx.setStorageSync(key, value);
    let idx = wx.getStorageSync(IDX);
    idx = (Array.isArray(idx) ? idx : []).filter(k => k !== key).concat(key);
    while (idx.length > KEEP) wx.removeStorageSync(idx.shift());
    wx.setStorageSync(IDX, idx);
    return true;
  } catch (e) { return false; }
}

/** 离线读:只认同一账号的记录,返回当时的 /nodes 回包 */
function read(scope) {
  const key = keyOf(scope);
  if (!key) return null;
  try {
    const v = wx.getStorageSync(key);
    return v && v.owner === String(scope.memberId) && v.d && Array.isArray(v.d.nodes) ? v.d : null;
  } catch (e) { return null; }
}

module.exports = { save, read, keyOf };
