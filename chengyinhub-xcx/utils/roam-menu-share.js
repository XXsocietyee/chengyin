'use strict'

/**
 * 漫游页右上角转发:不给 imageUrl 时微信截当前页当封面,漫游地图上就是玩家实时位置。
 * 固定用仓内不含任何位置的插画;足迹卡仍走分享面板(隐私裁剪后的导出图)。
 */
const ROAM_SHARE_COVER = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/share/cy-share-default-v1.png'   // 业主 12-23:分享默认图换成 5:4 的 OSS 图(主包放不下更大的本地图;route_city_cover.png 仍作占位图)

function roamMenuShare() {
  return { title: '来城瘾，一起点亮城市', path: '/pages/roam/index', imageUrl: ROAM_SHARE_COVER }
}

module.exports = { ROAM_SHARE_COVER, roamMenuShare }
