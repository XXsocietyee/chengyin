'use strict'
// 圣诞照片卡的本机存档(从 xmas-play.js 拆出:通关过场组件在 pages/playkit 异步分包,只用到这几行,playkit 放副本见 scripts/shared-copies.json)。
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

module.exports = { CARDS_KEY, MAX_CARDS, store, readCards, saveCard };
