'use strict';

// 2026-12-01 业主:首页编辑精选 = 玩家所在城市评分最高的主题(5 个);附近活动 = 所在城市 3 场;
// 没有城市(未定位/未选择)时按上海:主题 5 个、活动 5 场。只用城市,不用精确坐标(城市定位同意文案只覆盖城市)。
const FALLBACK_CITY = '上海';
const RECO_SIZE = 5;
const NEARBY_SIZE_KNOWN = 3;
const NEARBY_SIZE_FALLBACK = 5;
const RECO_POOL_SIZE = 30;

function cityForLists(city) {
  const name = String(city || '').trim().replace(/市$/, '');
  return name ? { key: name, known: true } : { key: FALLBACK_CITY, known: false };
}

function ratingOf(item) {
  const total = Number(item && item.ratingTotal);
  const avg = Number(item && item.averageRating);
  return total > 0 && Number.isFinite(avg) ? avg : 0;
}

/** 评分高的在前;同分时人工推荐的在前;再同则保持接口原顺序(新的在前)。 */
function rankCityThemes(list) {
  return (list || [])
    .map(function (item, index) { return { item, index }; })
    .sort(function (a, b) {
      return (ratingOf(b.item) - ratingOf(a.item))
        || ((Number(b.item.isRecommend) === 1) - (Number(a.item.isRecommend) === 1))
        || (a.index - b.index);
    })
    .slice(0, RECO_SIZE)
    .map(function (x) { return x.item; });
}

function recommendedParams(city) {
  return { pageNum: 1, pageSize: RECO_POOL_SIZE, city_keyword: cityForLists(city).key };
}

function nearbyParams(city) {
  const c = cityForLists(city);
  return { is_my: 0, sort_type: 2, pageNum: 1, pageSize: c.known ? NEARBY_SIZE_KNOWN : NEARBY_SIZE_FALLBACK, city_keyword: c.key };
}

module.exports = { FALLBACK_CITY, cityForLists, rankCityThemes, recommendedParams, nearbyParams };
