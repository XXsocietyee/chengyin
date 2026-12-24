// 按 pages/activity/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 2026-11-03 业主:玩家看到的退款说明一律是平台三档,与后端 RefundPolicy 同口径。
// 票上存的 refund_rule 是发布者当初写的自由文本(如「开场前24小时可退」),会与三档相抵,
// 玩家视图不再显示它;存量数据不动。免费票没有「退多少」可言,不写。
// OR-022:三档文案只此一份 —— 主题详情、场次选择、报名结算页、取消确认都从这里取。
// OR-005 / OR-022:通行证不走三档,规则是整单退款且不自动续费。通行证页与退款页兜底都从这里取,
// 服务端 PlatformPassService.terms 下发对应条目时以服务端文本为准。
const PASS_REFUND_TEXT = '退款为整单';
const PASS_RENEWAL_TEXT = '不自动续费';
module.exports = { PASS_REFUND_TEXT, PASS_RENEWAL_TEXT };
