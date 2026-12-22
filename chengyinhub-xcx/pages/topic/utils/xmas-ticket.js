/* 圣诞寻树 · 首页票夹的季节票(原型 homeExtras)。scripts/xmas/build-xmas-topics.js 生成,勿手改。 */
const T = {"ids":[9920001,9921601,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501],"name":"圣诞寻树","no":"No.000","lookName":"圣诞 · 限时","city":"10 城","routeLine":"10 座城 · 17 条散步路线","subtitle":"准备好了吗？在热闹的城市里，一起走进狄更斯的《圣诞颂歌》：吝啬的万斯、马利的鬼魂、三个圣诞幽灵。一路上的圣诞树要你自己找：商场、橱窗、咖啡店里的都算，假树也算。每找到一棵，故事往下讲一段。","stats":[[10,"座城"],[58,"棵树"],["免费","多数"],["圣诞","外观"]],"live":"12 月限定 · 适合全家一起逛","goLabel":"去选城市","cover":"https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/img/sh-bg-1.jpg","url":"/subpackageJourney/pages/xmas/index"}
const SET = new Set(T.ids.map(String))
module.exports = Object.assign({ isXmasTopic: (id) => SET.has(String(id)) }, T)
