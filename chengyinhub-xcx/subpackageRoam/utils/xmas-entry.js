/* 圣诞寻树入口卡(官方线路列表):17 个主题收成一张卡,任一上架才出现。scripts/xmas/build-xmas-topics.js 生成,勿手改。
   页面本体在 subpackageJourney/pages/xmas(分包之间不能互相 require,这里只放 id 号段与一行字)。 */
const E = {"min":9920001,"max":9921601,"ids":[9920001,9921601,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501],"line":"10 座城 · 58 棵圣诞树","cover":"https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/img/rk-107.jpg","url":"/subpackageJourney/pages/xmas/index"}
const SET = new Set(E.ids.map(String))
module.exports = { isXmasTopic: (id) => SET.has(String(id)), line: E.line, cover: E.cover, url: E.url, ids: E.ids }
