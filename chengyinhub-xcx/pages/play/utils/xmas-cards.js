'use strict'
// 圣诞照片卡的本机存档(从 xmas-play.js 拆出:通关过场组件在 pages/playkit 异步分包,用到这几行和 xmas-end.js(它只在 playkit),playkit 放副本见 scripts/shared-copies.json)。
const CARDS_KEY = 'cy_xmas_cards_v1';
const MAX_CARDS = 40;

function store(s) { return s || (typeof wx !== 'undefined' ? wx : null); }
function readCards(s) {
  try { const a = store(s).getStorageSync(CARDS_KEY); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
/** 同一局(runKey)只存一张;最新的在最前;最多 40 张。 */
function saveCard(rec, s) {
  if (!rec || !rec.no) return readCards(s);
  const list = [rec].concat(readCards(s).filter((c) => c && c.no !== rec.no && (!rec.runKey || c.runKey !== rec.runKey))).slice(0, MAX_CARDS);
  try { store(s).setStorageSync(CARDS_KEY, list); } catch (e) { /* 存不上就只在这一次看得到 */ }
  return list;
}

/** 玩家本人拍的照片(节点 picUrl,一节点可能是逗号分隔的多张),按站序 */
function ownPhotos(nodes) {
  const out = [];
  (nodes || []).forEach((n) => { if (n && n.picUrl) String(n.picUrl).split(',').map((s) => s.trim()).filter(Boolean).forEach((u) => out.push(u)); });
  return out;
}

module.exports = { CARDS_KEY, MAX_CARDS, store, readCards, saveCard, ownPhotos };
