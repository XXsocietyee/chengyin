'use strict';
/**
 * r17-L21(c5 P1-6):城市定向(mode 1)的离线副本。
 *
 * 自由探索(mode 2)早有 fe-story-cache;城市定向断网(地下、老街)时重进页 / 回前台重读 /api/play/nodes 失败,
 * 整段故事变成「加载失败，请重试」。这里在 /nodes 成功后按「账号 + 场次/主题」存一份原样回包(服务端已下发给本人的东西,
 * 不多不少),断网时只读回放:正文、站点、地图照常显示,顶部离线条提示「联网后再提交」。
 * 写操作(到站、交答案、开局)照旧必须联网、由服务端判定,这里不排队、不补发、不在本地判对错。
 *
 * · 只存 mode != 2 的回包;超过 MAX_BYTES 不存(本地存储单键 1MB 上限,留余量);
 * · 同一份不重复写(和上次写入的文本一样就跳过),异步写,不卡首屏;
 * · 超过 TTL_MS 或账号不对就当没有。
 */
const { pausedRunStorageKey } = require('../../../utils/play-run-session.js');

const PREFIX = 'cy_route_nodes:';
const MAX_BYTES = 600 * 1024;
const TTL_MS = 24 * 60 * 60 * 1000;

function keyOf(scope) {
  const base = pausedRunStorageKey(scope);
  return base ? PREFIX + base : '';
}

const lastSaved = {};

/** @returns {boolean} 是否发起了写入 */
function save(scope, d, now) {
  const key = keyOf(scope);
  if (!key || !d || typeof d !== 'object' || Number(d.mode) === 2 || !Array.isArray(d.nodes) || !d.nodes.length) return false;
  let text = '';
  try { text = JSON.stringify(d); } catch (e) { return false; }
  if (text.length > MAX_BYTES) return false;
  if (lastSaved[key] === text) return false;
  lastSaved[key] = text;
  const value = { owner: String(scope.memberId), at: typeof now === 'number' ? now : Date.now(), data: text };
  try {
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
    if (!(t - Number(v.at) < TTL_MS)) return null;
    const d = JSON.parse(v.data);
    return d && Array.isArray(d.nodes) && Number(d.mode) !== 2 ? d : null;
  } catch (e) { return null; }
}

function resetForTest() { Object.keys(lastSaved).forEach((k) => { delete lastSaved[k]; }); }

module.exports = { save, read, keyOf, PREFIX, MAX_BYTES, TTL_MS, resetForTest };
