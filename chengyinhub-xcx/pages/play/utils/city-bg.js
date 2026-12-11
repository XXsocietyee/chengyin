// 城市(夜城 CYBER)的街景背景(xfer-20261207,业主决定 2:three.js 的 3D 街道不进客户端,改成预渲染的图放 OSS)。
// 图是原型 web/src/world/city.js 的同一个模型、同一套五个时段的灯光与机位逐帧渲染出来的静帧(每个时段 3 帧),
// 源文件在仓库根 assets/xfer-20261207/city/,清单 docs/handoff/xfer-20261207-oss-manifest-looks.json,业主一次传上 OSS。
// 模型:"Littlest Tokyo" · Glen Fox · CC BY 4.0 —— 署名必须跟着图出现(CREDIT)。
// 五个时段就是原型 world.js 的 TIME_OF:white 白天、blue 阴天、red 黎明、yellow 黄昏、default 夜晚。
// OSS 上已经有这五组打过光的图,按配色换 URL。不再在这张图上叠 brightness / sepia(会把已经入夜的画面再压黑一次)。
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

/** 城市街景循环片(业主 12-11:城市背景是死的):同一模型、同一套灯光,沿原型 city.js 的相机路径慢慢走的 13 秒循环,首尾交叉淡化无缝。
 *  每个配色一支 city-<配色>-loop.mp4,与静帧同目录;静帧当 poster 和失败回落。动态效果关 = ''(只用静帧)。 */
function cityVideoFor(look, reduced) {
  if (reduced || !look || look.legacy || look.style !== 'CYBER') return '';
  var pal = PALS[String(look.palette || 'DEFAULT').toUpperCase()] || 'default';
  return BASE + 'city-' + pal + '-loop.mp4';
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

module.exports = { BASE: BASE, CREDIT: CREDIT, FRAMES: FRAMES, cityBgFor: cityBgFor, cityVideoFor: cityVideoFor, frameForChapter: frameForChapter, setBase: setBase };
