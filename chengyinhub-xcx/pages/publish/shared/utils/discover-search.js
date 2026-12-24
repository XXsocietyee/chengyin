// 按 pages/search2/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 发现搜索的纯数据层：六类公开对象(主题/活动/俱乐部/商家 + 主题模板/玩法模板)共用同一套「接口响应 → 结果卡」约定。
// 页面只负责请求与跳转；这里不依赖 wx/app，便于单测且避免四处手写字段兜底。
function firstImage(value) {
  return String(value || '').split(/[,;]/).map(function (item) { return item.trim(); }).filter(Boolean)[0] || '';
}
module.exports = { firstImage: firstImage };
