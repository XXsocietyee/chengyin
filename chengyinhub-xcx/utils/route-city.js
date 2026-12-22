'use strict';
// 路线卡片上的城市:不在用户自己城市(或还不知道用户在哪)的路线写出城市名。wxml 侧比对在 utils/wxs/place.wxs,同规则。
const { cityName } = require('./xmas-gate.js');

const bare = (name) => String(name || '').trim().replace(/(市|特别行政区)$/, '');

/** 这一行属于哪座城市(不带「市」)。活动行没有 cityName,只能从地址里认;认不出返回空,不猜。 */
function cityOf(row) {
  if (!row) return '';
  const named = bare(row.cityName) || cityName(String(row.cityCode || '').replace(/^(\d{4})\d\d$/, '$100'));
  if (named) return named;
  // 「上海城市规划馆」「北京超市」不是城市名:三个字以上又以 城/超/夜/菜 收尾的不认
  const m = /^(?:[^省市区县·]{2,3}省|[^省市县·]{2,6}自治区)?(?!..+[城超夜菜]市)([^省市区县·]{2,6})市/.exec(String(row.addressName || row.address || '').trim());
  return m ? m[1] : '';
}

/** 要写出来的城市名;就是用户自己的城市时返回空。 */
function otherCity(city, own) { return city && bare(own) !== city ? city : ''; }

/** 城市 + 地点;地点自己已经以城市开头就不重复。 */
function withCity(city, own, place) {
  const other = otherCity(city, own);
  const text = String(place || '').trim();
  if (!other || text.indexOf(other) === 0) return text;
  return text ? other + ' · ' + text : other;
}

module.exports = { cityOf, otherCity, withCity };
