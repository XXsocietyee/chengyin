// 城市(CYBER,原名夜城)的街景背景(xfer-20261207,业主决定 2:three.js 的 3D 街道不进客户端,改成预渲染的图放 OSS)。
// 图是原型 web/src/world/city.js 的同一个模型、同一套五个时段的灯光与机位逐帧渲染出来的静帧(每个时段 3 帧),
// 源文件在仓库根 assets/xfer-20261207/city/,清单 docs/handoff/xfer-20261207-oss-manifest-looks.json,业主一次传上 OSS。
// 模型:"Littlest Tokyo" · Glen Fox · CC BY 4.0 —— 署名必须跟着图出现(CREDIT)。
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

/** 章序号 → 帧号:当前章在章节卡里的下标(找不到 = 第 0 章)。wave-2 默认「城市静帧按章轮换」。 */
function frameForChapter(cards, chapterId) {
  var list = Array.isArray(cards) ? cards : [];
  var id = chapterId == null ? '' : String(chapterId);
  for (var i = 0; i < list.length; i++) if (list[i] && list[i].id != null && String(list[i].id) === id) return i;
  return 0;
}

module.exports = { BASE: BASE, CREDIT: CREDIT, FRAMES: FRAMES, cityBgFor: cityBgFor, frameForChapter: frameForChapter };
