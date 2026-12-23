// 飞越地图要用的路线计算(route-fly.js)和片子规则(fly-video.js)留在 pages/play,那边同步要用;分包不能同步引用它们。
// 页面取到这个文件时递进来(pages/play/utils/play-fly.js flyPack),递过才会放飞越,所以组件跑起来时一定有。
const RF = {}; const FV = {};
module.exports = { RF, FV, take(rf, fv) { Object.assign(RF, rf); Object.assign(FV, fv); } };
