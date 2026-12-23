'use strict'

// V3-36:漫游护照档案卡与官方活动大卡的实景照片。照片在 OSS,原图存在 docs/delivery/pkg-1223-cdn-upload,
// 主包页面经 componentPlaceholder 异步引用本组件;来源与许可见 ../../assets/photos/SOURCES.md。
const ART = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/page-art/';
const icons = { history: ART + 'history-22f3edb3dc.png', stamp: ART + 'stamp-1fcd96cb0e.png', goals: ART + 'goals-767eb01701.png' };
Component({
  options: { virtualHost: true },
  properties: { name: { type: String, value: '' } },
  data: { icons },
})
