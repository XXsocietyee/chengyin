// 故事流地图的「相机飞入」(wave-2,原型 vmap.js / map3d.js 开场的平面版):地图打开先框住整条路线(free-map fit),
// 停一拍后平移到下一站并拉近一级。原型那一段是逐帧的螺旋下降 + 倾斜跟拍(MapLibre jumpTo 每帧);
// 腾讯 <map> 没有逐帧相机接口,逐帧 setData 原生地图会卡,且业主规则「地图平铺俯视」—— 所以只做「全景 → 平移 + 拉近」两拍,
// 用原生 MapContext.moveToLocation 自带的平移动画。不倾斜、不旋转。
// 不飞:降低动态、正在跟随队友(teamFollowKey 关了 fit)、没有带坐标的下一站。
var HOLD_MS = 700;   // 全景停多久再飞(够看清整条路线)
var ZOOM_STEPS = 1;  // 落到下一站时拉近几级

function flyInPlan(o) {
  var x = o || {};
  if (x.reducedMotion || x.following) return null;
  var n = x.next;
  var lat = n && Number(n.lat), lng = n && Number(n.lng);
  if (!lat || !lng || !isFinite(lat) || !isFinite(lng)) return null;
  return { lat: lat, lng: lng, delay: HOLD_MS, zoom: ZOOM_STEPS };
}

module.exports = { flyInPlan: flyInPlan, HOLD_MS: HOLD_MS, ZOOM_STEPS: ZOOM_STEPS };
