// 城市(夜城 CYBER)的街景背景(xfer-20261207,业主决定 2:three.js 的 3D 街道不进客户端,改成预渲染的图放 OSS)。
// 图是原型 web/src/world/city.js 的同一个模型、同一套五个时段的灯光与机位逐帧渲染出来的静帧(每个时段 3 帧),
// 源文件在仓库根 assets/xfer-20261207/city/,清单 docs/handoff/xfer-20261207-oss-manifest-looks.json,业主一次传上 OSS。
// 模型:"Littlest Tokyo" · Glen Fox · CC BY 4.0 —— 署名必须跟着图出现(CREDIT);路线自己的图顶上时不挂署名(ownBgFor)。
// 五个时段就是原型 world.js 的 TIME_OF:white 白天、blue 阴天、red 黎明、yellow 黄昏、default 夜晚。
// OSS 上已经有这五组打过光的图,按配色换 URL。不再在这张图上叠 brightness / sepia(会把已经入夜的画面再压黑一次)。
var stationImage = require('./station-image.js');
var BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/city/';
var CREDIT = 'Littlest Tokyo · Glen Fox · CC BY 4.0';
var FRAMES = 3;
var PALS = { DEFAULT: 'default', BLUE: 'blue', RED: 'red', YELLOW: 'yellow', WHITE: 'white' };

/** look = theme-look.normalizeLook 的产物(+legacy);frame = 第几帧(按章节轮换)。不是城市 / 老主题 = ''。 */
function cityBgFor(look, frame) {
  if (!look || look.legacy || look.style !== 'CYBER') return '';
  var pal = PALS[String(look.palette || 'DEFAULT').toUpperCase()] || 'default';
  var f = ((Number(frame) || 0) % FRAMES + FRAMES) % FRAMES;
  return BASE + 'city-' + pal + '-' + f + '.jpg';
}

/** 城市循环片(12-11) */
function cityVideoFor(look) {
  if (!look || look.legacy || look.style !== 'CYBER') return '';
  var pal = PALS[String(look.palette || 'DEFAULT').toUpperCase()] || 'default';
  return BASE + 'city-' + pal + '-loop.mp4';
}

/** routes16 内容车道 E2 §3 方案 A:夜城路线有自己的图就用自己的(本章章节图 → 路线封面),东京模型只做兜底。
 *  ctx = index.js _noteStationImageContext 记的 { chapters: { 章id: [图] }, topicCover };没有可显示的图 = ''。 */
function ownBgFor(ctx, chapterId) {
  var c = ctx || {}, list = (c.chapters || {})[chapterId == null ? '' : String(chapterId)] || [];
  return stationImage.firstImage(list) || stationImage.firstImage(c.topicCover);
}

/** 预览 / 对照截图:把静帧目录指到本地(scripts/_mp2.js 的 fixture 服务);正式环境不调 */
function setBase(b) { if (b) BASE = b; }

/** 章 id → 章节卡下标(找不到 = 0) */
function frameForChapter(cards, chapterId) {
  var list = Array.isArray(cards) ? cards : [];
  var id = chapterId == null ? '' : String(chapterId);
  for (var i = 0; i < list.length; i++) if (list[i] && list[i].id != null && String(list[i].id) === id) return i;
  return 0;
}

module.exports = { BASE: BASE, CREDIT: CREDIT, FRAMES: FRAMES, cityBgFor: cityBgFor, cityVideoFor: cityVideoFor, ownBgFor: ownBgFor, frameForChapter: frameForChapter, setBase: setBase };
