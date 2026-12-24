// 按 pages/search2/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 发现搜索的纯数据层：六类公开对象(主题/活动/俱乐部/商家 + 主题模板/玩法模板)共用同一套「接口响应 → 结果卡」约定。
// 页面只负责请求与跳转；这里不依赖 wx/app，便于单测且避免四处手写字段兜底。
const { priceFrom } = require('../../../../utils/topic-price.js');
function rowsOf(data) {
  if (Array.isArray(data)) return data;
  if (!data) return [];
  if (Array.isArray(data.rows)) return data.rows;
  if (Array.isArray(data.list)) return data.list;
  return [];
}
function ymdOf(value) {
  const m = String(value || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}
// 价格/上下限只认数字或非空数字串:Number(null)=0、Number('')=0、Number(true)=1 都不是用户给的值。
function numericOrNull(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
// 主题模板列表接口没有 keyword(货架一次取全),按名称/副标题在客户端过;
// 玩法模板由服务端 keyword 过滤,这里不再重复筛。
function matchesTemplateKeyword(item, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return true;
  return [item && item.name, item && item.subtitle, item && item.description].some(function (text) {
    return String(text || '').toLowerCase().indexOf(kw) >= 0;
  });
}
function rowPrice(item) {
  return priceFrom(item);
}
function matchesFilters(type, item, filters) {
  if (type === 'topicTemplate') return matchesTemplateKeyword(item, filters && filters.keyword);
  if (!filters || (type !== 'topic' && type !== 'activity')) return true;
  const startBound = ymdOf(filters.startDate);
  const endBound = ymdOf(filters.endDate);
  const rowDay = ymdOf(item && (item.startDate || item.start_date));
  if ((startBound || endBound) && rowDay) {
    if (startBound && rowDay < startBound) return false;
    if (endBound && rowDay > endBound) return false;
  }
  // 结果页没收到 minPrice/maxPrice 时存的是 null:null/'' 视为不限,不能变成 0 元上限把有价行全滤掉。
  const minP = numericOrNull(filters.minPrice);
  const maxP = numericOrNull(filters.maxPrice);
  const useMin = minP != null && minP > 0;
  const useMax = maxP != null && maxP >= 0 && maxP < 1000;
  if (useMin || useMax) {
    const price = rowPrice(item);
    if (price != null) {
      if (useMin && price < minP) return false;
      if (useMax && price > maxP) return false;
    }
  }
  return true;
}
function filterRows(type, data, filters) {
  return rowsOf(data).filter(function (item) { return matchesFilters(type, item, filters); });
}
function mapPointKind(activity) {
  return activity && activity.topicId ? 'topic' : 'activity';
}
module.exports = { filterRows: filterRows, mapPointKind: mapPointKind };
