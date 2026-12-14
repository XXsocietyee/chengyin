'use strict';
/* 圣诞颂歌 · 边走边拾(业主 2026-12-14 第五版原型 proto-carol-items)的纯逻辑:进度、哪一件该弹、分享锁、素材地址。
 *
 *   排程由服务端开局时算好存进这一局(/api/xmas-card/items 的 plan):钥匙固定走满 keyWalkM 米;另五件各带
 *   p(0–1 的进度点)和 mode(walk 走路时 / read 读段落时)。
 *   进度 = (路线进度 + 读到的进度) / 2;路线进度 = max(走过的米数 / 路线长, 走完的站 / 站数) —— 坐了一段车,
 *   点「我已到达」时站数把这一段补上(到站补发)。
 *   触发:walk = 走了一段路;read = 读到新的一段;arrive = 到站(补发进度已过、还没弹的,不论 walk / read);
 *         final = 最后一章开头(还没弹过的全部依次弹,钥匙也在内)。
 * 只用在圣诞颂歌;别的主题不挂这一套。 */

const toast = require('../../../utils/toast.js');
const SIZE = 6;
const FRAMES = 13;
const FRONT = 6;   // 13 帧里正面那一帧
const OSS_ITEMS = 'items/';   // 跟收尾页素材同一个基址(xmas-end OSS_BASE,harness 可经 globalData.xmasEndBase 换)
const OSS_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-end/';

function base(app) {
  let b = '';
  try { b = String(((app || getApp()) || {}).globalData.xmasEndBase || ''); } catch (e) { b = ''; }
  if (!b) return OSS_BASE;
  return b.charAt(b.length - 1) === '/' ? b : b + '/';
}
/** 13 帧转动图(横排一张 webp)与分享卡大图(png) */
function sprite(id, app) { return base(app) + OSS_ITEMS + id + '.webp'; }
function hero(id, app) { return base(app) + OSS_ITEMS + id + '.png'; }
/** 第 f 帧 → background-position 横向百分比 */
function framePos(f) { const n = Math.max(0, Math.min(FRAMES - 1, Math.round(Number(f) || 0))); return (n / (FRAMES - 1) * 100).toFixed(2) + '%'; }
/** 手指横向挪了 dx px:每 14px 换一帧(原型 pointermove),停在拖到的那一面 */
function dragFrame(f0, dx) { return Math.max(0, Math.min(FRAMES - 1, Math.round((Number(f0) || 0) + (Number(dx) || 0) / 14))); }

const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
/** ctx = { walked, routeM, stopsDone, stopsTotal, readP } → 0–1 */
function progress(ctx) {
  const c = ctx || {};
  const byWalk = Number(c.routeM) > 0 ? Number(c.walked || 0) / Number(c.routeM) : 0;
  const byStops = Number(c.stopsTotal) > 0 ? Number(c.stopsDone || 0) / Number(c.stopsTotal) : 0;
  return clamp01((clamp01(Math.max(byWalk, byStops)) + clamp01(Number(c.readP) || 0)) / 2);
}

/** 这一局还没拾到过的件(按排程顺序,钥匙按 keyWalkM 排在它该在的位置之前) */
function pending(plan, foundIds) {
  const got = {};
  (foundIds || []).forEach((id) => { got[id] = true; });
  const picks = ((plan && plan.picks) || []).filter((p) => p && p.id && !got[p.id]);
  return { picks, key: !got.key };
}

/** 该弹哪几件(按顺序);trigger: walk / read / arrive / final */
function due(plan, foundIds, ctx, trigger) {
  const left = pending(plan, foundIds), out = [];
  const p = progress(ctx), walked = Number((ctx || {}).walked) || 0;
  const keyAt = Number((plan && plan.keyWalkM) || 1500);
  if (trigger === 'final') {
    left.picks.forEach((x) => out.push(x.id));
    if (left.key) out.push('key');
    return out;
  }
  if (left.key && walked >= keyAt) out.push('key');
  left.picks.forEach((x) => {
    if (Number(x.p) > p) return;
    if (trigger === 'arrive' || x.mode === trigger) out.push(x.id);
  });
  return out;
}

/** 服务端 items 回包 → 背包里那几格(按目录顺序)与分享锁 */
function view(res) {
  const r = res || {}, items = r.items || [], byId = {};
  items.forEach((it) => { byId[it.id] = it; });
  const found = {};
  (r.found || []).forEach((f) => { found[f.id] = f; });
  const bag = (r.bag || []).filter((id) => byId[id]).map((id, k) => Object.assign({}, byId[id], {
    place: found[id] ? found[id].place : '', at: found[id] ? found[id].at : '', from: fromText(found[id]), delay: -(k * 1.3).toFixed(1),
  }));
  const shelf = items.map((it, k) => Object.assign({}, it, { got: !!found[it.id], from: fromText(found[it.id]), delay: -(k * 1.1).toFixed(1) }));
  const left = Math.max(0, items.length ? items.length - Object.keys(found).length : SIZE);
  return { bag, shelf, found: Object.keys(found), left, used: bag.length, cap: SIZE, door: r.door || '', end: r.keyEnd || null };   /* 带着钥匙:结局章的开门选择(door = 已选的 open / pass) */
}
function fromText(f) { return f ? [f.place, f.at].filter(Boolean).join(' · ') : ''; }

/** 照片方阵的列数:9 张以内 3 列,16 张以内 4 列(同 xmas-end.js grid) */
function photoRows(photos) {
  const list = (photos || []).filter(Boolean).slice(0, 16), cols = list.length > 9 ? 4 : 3, rows = [];
  for (let i = 0; i < list.length; i += cols) {
    const cells = list.slice(i, i + cols).map((src, j) => ({ k: i + j, src }));
    while (cells.length < cols) cells.push({ k: 'e' + i + cells.length, src: '' });
    rows.push({ k: i, cells });
  }
  return rows;
}

/** 全国读数一行(读不到就空,不写 0;同 xmas-wish pulseView) */
function pulseLine(d) {
  const trees = Number(d && d.trees) || 0, cities = ((d && d.cities) || []).filter((c) => Number(c.lit) > 0).length;
  return trees ? '全国 ' + cities + ' 座城市 · 已点亮 ' + trees.toLocaleString('en-US') + ' 棵树' : '';
}

/** 圣诞颂歌这几个接口共用:200 → data;业务拒绝 → { _err: 原话 };网络失败 → 提示一次 + { _err: '' }(调用方不再弹) */
function req(url, data, quiet) {
  return new Promise((resolve) => getApp().sendRequest({
    url, method: 'POST', data, hideLoading: true, silentError: true,
    success: (res) => resolve(res && res.code == 200 ? (res.data || {}) : { _err: (res && res.msg) || '' }),
    fail: () => { if (!quiet) toast('网络不好，稍后再试'); resolve({ _err: '' }); },
  }));
}

module.exports = { req, SIZE, FRAMES, FRONT, OSS_BASE, base, sprite, hero, framePos, dragFrame, progress, pending, due, view, photoRows, pulseLine };
