'use strict';
// c1-P1-2:玩家的「这座城的全部路线」目录 —— 只读,复用公开主题列表 /api/topic/list(city_keyword)。
// 卡上写付款前最想知道的四件事:全程多久、走多远、几站、多少钱(+ 有评分才写评分、有难度才写难度)。
// iOS 同口径:chein-app Core/Discovery/CityRouteCatalog.swift(两端一起改)。
const { DIFFICULTY_TEXT } = require('./topic-detail-facts.js');

const PAGE_SIZE = 50;

function cityKey(city) { return String(city || '').trim().replace(/市$/, ''); }

function query(city, pageNum) {
  return { pageNum: pageNum || 1, pageSize: PAGE_SIZE, city_keyword: cityKey(city) || '上海' };
}

function pos(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }

function minutesText(seconds) {
  const m = Math.round(pos(seconds) / 60);
  if (!m) return '';
  if (m < 60) return '全程约 ' + m + ' 分钟';
  const h = Math.floor(m / 60), r = m % 60;
  return '全程约 ' + h + ' 小时' + (r ? ' ' + r + ' 分' : '');
}

function priceText(row) {
  const self = pos(row && row.selfPlayPrice);
  const min = pos(row && row.minAmout);
  const p = self && min ? Math.min(self, min) : (self || min);
  if (!p) return '';
  return '¥' + (Math.round(p * 100) / 100) + ' 起';
}

/** 一行公开列表 → 目录卡;城市定向以外(自由探索 / 活动)没有路线数字,只写价格与评分 */
function card(row) {
  const r = row || {};
  const route = Number(r.productType) !== 2;
  const facts = [];
  if (route) {
    const t = minutesText(r.totalTime); if (t) facts.push(t);
    const km = pos(r.totalMileage); if (km) facts.push('步行 ' + (Math.round(km * 10) / 10) + ' 公里');
    const n = Math.floor(pos(r.locationCount)); if (n) facts.push(n + ' 站');
  }
  const level = DIFFICULTY_TEXT[String(r.difficulty || '').toLowerCase()];
  if (level) facts.push(level);
  const rating = pos(r.averageRating) && pos(r.ratingTotal) ? (Math.round(pos(r.averageRating) * 10) / 10).toFixed(1) : '';
  return { id: r.id, name: r.name || '', cover: r.imgUrl || r.cover || '', facts: facts.join(' · '),
    price: priceText(r), rating };
}

/** 评分高的在前,同分保持接口顺序;与首页编辑精选同一排序,但不截断 */
function cards(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && r.id != null)
    .map((r, i) => ({ c: card(r), score: pos(r.averageRating) && pos(r.ratingTotal) ? pos(r.averageRating) : 0, i }))
    .sort((a, b) => (b.score - a.score) || (a.i - b.i))
    .map((x) => x.c);
}

module.exports = { PAGE_SIZE, cityKey, query, minutesText, priceText, card, cards };
