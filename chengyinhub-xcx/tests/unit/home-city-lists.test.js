'use strict';

// 2026-12-01 业主:编辑精选 = 所在城市评分最高的 5 个主题;附近活动 = 所在城市 3 场;没有城市按上海(主题 5、活动 5)。
const test = require('node:test');
const assert = require('node:assert/strict');
const lists = require('../../utils/index/home-city-lists.js');

test('城市名去掉「市」后作为筛选词;没有城市用上海', () => {
  assert.deepEqual(lists.cityForLists('杭州市'), { key: '杭州', known: true });
  assert.deepEqual(lists.cityForLists('  '), { key: '上海', known: false });
  assert.deepEqual(lists.cityForLists(undefined), { key: '上海', known: false });
});

test('附近(主题):有城市 6 个,没有城市上海 8 个;不带坐标', () => {
  const known = lists.nearbyParams('西安市');
  assert.equal(known.pageSize, 6); // 2026-12-09 业主:附近 = 所在城市的主题
  assert.equal(known.city_keyword, '西安');
  const fallback = lists.nearbyParams('');
  assert.equal(fallback.pageSize, 8);
  assert.equal(fallback.city_keyword, '上海');
  assert.equal('latitude' in known || 'longitude' in fallback, false);
});

test('编辑精选:按城市取,不限人工推荐位', () => {
  const p = lists.recommendedParams('厦门市');
  assert.equal(p.city_keyword, '厦门');
  assert.equal('is_recommend' in p, false);
});

test('排序:有评分的高分在前,同分人工推荐在前,再按原顺序;最多 5 个', () => {
  const rows = [
    { id: 1, averageRating: 5, ratingTotal: 0, isRecommend: 0 },
    { id: 2, averageRating: 4.2, ratingTotal: 10, isRecommend: 0 },
    { id: 3, averageRating: 0, ratingTotal: 0, isRecommend: 1 },
    { id: 4, averageRating: 4.8, ratingTotal: 3, isRecommend: 0 },
    { id: 5, isRecommend: 0 },
    { id: 6, isRecommend: 1 },
    { id: 7, isRecommend: 0 },
  ];
  assert.deepEqual(lists.rankCityThemes(rows).map(r => r.id), [4, 2, 3, 6, 1]);
  assert.deepEqual(lists.rankCityThemes(null), []);
});
