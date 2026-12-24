// 按 pages/publishkit/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 优惠券创建表单:校验 + 提交 + 日期工具的单一真源。
// subpackageMember/couponInfo/couponInfo.js(独立页)和 pages/publishkit/components/reward-selector
// (发布流程内嵌半屏 sheet)都调这一份,不各自写一遍校验/提交逻辑。
// 券类型单一真源:picker index 从 1 起(0=请选择),上送时 -1 换成后端 couponType
// 0 礼品券 / 1 9折券 / 2 8折券 / 3 体验卡。独立新建页、发布流 sheet、商家券列表共用。
const COUPON_TYPE_LABELS = ['请选择', '礼品券', '9折券', '8折券', '体验卡'];
module.exports = { COUPON_TYPE_LABELS };
