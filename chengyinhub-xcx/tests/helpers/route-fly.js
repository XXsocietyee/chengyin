'use strict'
// 布局那半在 pages/play，镜头和时间线那半跟组件在 playkit；用例两半一起用
module.exports = Object.assign({}, require('../../pages/playkit/components/route-fly/timeline.js'), require('../../pages/play/utils/route-fly.js'))
