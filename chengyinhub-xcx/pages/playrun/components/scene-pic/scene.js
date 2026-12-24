/* 真材质的场景图：有哪几套、地址、怎么对上现在的镜头。只有数，不画。怎么用见 HOOK.md。
   原图 1400×3100，按 390×867 的屏渲：一个页面像素 S0 个图像素，灭点在 (CX, HZ)。地上的东西绕灭点放大还是同一块地，所以什么屏都只绕灭点缩放。 */
const { focal } = require('../run-ground/lens.js');
const { view } = require('../run-pet/space.js');
const { store } = require('../run-pet/store.js');
const { lookOf, palOf } = require('../../core/look.js');
const NET = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/finale-scene/v1/', BAG = '/pages/playrun/components/scene-pic/bag/';
const S0 = 3.1282, F0 = 619.43, CX = 700, HZ = 787.4, W0 = 1400, H0 = 3100, EDGE = 14, NAMES = ['far', 'mid', 'near'];
/* 每种配色：四张图名字里的指纹（远 中 近 故事底），故事底头顶那一条、地平线那一片的平均色。换图只换这里，由 artifacts-wire/tools/pack.py 出；没有的配色照旧画。
   末世的白是浅底深字，故事底那张还是暗的，先不用（少一个指纹就照旧画），等浅的那张来了补上。
   layers：[从第几行起, 高, 最多错开几个页面像素]；sun：影子往哪倒（x 往右，d 往远），多长（几个身高），多实，多软（影子图多高，越小越软）；low 低低的侧光，影子拖得长、边也清楚；far、gold 远骰子往人这边反的那一大片多亮、什么颜色；wet 倒影多实，smear 粗石砖上的倒影拉糊不当镜子 */
const SETS = {
  stardust: { pals: {
    default: ['c8d5212e 9ef76aa2 e27931a7 1b88094e', [21, 21, 23], [33, 34, 34]],
    red: ['e536f1c0 f47a292b 1c151515 df655100', [29, 20, 22], [41, 31, 32]],
    yellow: ['629008f1 a1c57499 8fdc5271 97478b6d', [28, 26, 19], [40, 37, 29]],
    blue: ['818220e8 fa1e473d 40e78675 b8e4c489', [21, 26, 24], [32, 37, 36]],
    white: ['97fe334d e94302c7 4bcbcbf8 e7c0df47', [225, 226, 228], [216, 216, 217]] }, layers: [[0, 897, 4], [761, 999, 8], [1500, 1600, 12]], sun: { x: .96, d: .28, long: 1.6, a: .82, low: 1 }, wet: 0, live: 'dust' },
  paper: { pals: {
    default: ['0eeef330 d107f679 6518b434 0c2cc073', [29, 25, 22], [47, 41, 33]],
    red: ['3a4b764c b999460e aedf2965 c8aea7f1', [200, 189, 170], [215, 203, 180]],
    yellow: ['c9027d60 4029de65 cf1ffc48 3f5a7474', [199, 180, 143], [214, 193, 152]],
    blue: ['3889e396 6a90b14e 4e7a74b9 fc852bdd', [194, 162, 119], [210, 175, 127]],
    white: ['f0acb125 09a971f6 770b3ce7 b471de9d', [199, 199, 197], [213, 213, 209]] }, layers: [[0, 1045, 3], [904, 1158, 7], [1908, 1192, 12]], sun: { x: .93, d: -.37, long: 2.5, a: .86, low: 1 }, wet: 0, live: 'dust' },
  survival: { pals: {
    default: ['f6fde27c b89eb92d e0a4f1c4 8729d745', [38, 42, 48], [52, 50, 51]],
    red: ['8c315b83 af7dbe75 fed97fb1 93984e45', [50, 46, 52], [64, 55, 55]],
    yellow: ['34d96964 538eb962 b2c596a9 1d437e95', [49, 55, 65], [68, 63, 61]],
    blue: ['4265fb36 0f4f121d 29fd435a a7ad8493', [46, 54, 65], [57, 62, 70]],
    white: ['72618673 d32ed2df 9c4bdc3a', [71, 73, 75], [82, 83, 84]] }, layers: [[0, 1032, 3], [800, 1358, 7], [1845, 1255, 12]], sun: { x: -.41, d: -.91, long: 1.5, a: .34, soft: 44, far: 1, gold: [205, 122, 44] }, wet: .84, live: 'rain' },
  cyber: { pals: {
    default: ['00bb79b8 9c838d2e 84bb0a39 66c7b40d', [11, 15, 21], [39, 44, 42]],
    red: ['db5c1ca8 858e2355 dbbfb644 d753700c', [13, 15, 26], [47, 43, 61]],
    yellow: ['cbd2816d 3a5cc1d7 94dbcf12 38caf16c', [30, 12, 14], [65, 41, 38]],
    blue: ['60e28d56 0f0c7d24 625181ef 21c31e53', [15, 17, 19], [41, 48, 55]],
    white: ['4dd4122a f56e8dbb 6c711c77 e5f17109', [8, 18, 22], [46, 47, 60]] }, layers: [[0, 1010, 4], [830, 1432, 8], [2090, 1010, 12]], sun: { x: .87, d: .5, long: .73, a: .42, soft: 64 }, wet: .95, smear: 1, live: 'lamp' }
};
/* 故事底上再压一层，正文才看得清（每 12 像素一格量，最亮、最花的那格也有 7:1）：颜色和盖几成。没写的不用压。纸本的蓝往亮里提。换图要重量，见 tests/playrun/story-scroll/contrast.py */
const SHADE = {
  stardust: { default: [4, 4, 4, .05], blue: [5, 9, 7, .06], white: [250, 251, 252, .23] },
  paper: { red: [249, 246, 237, .09], yellow: [243, 234, 215, .23], blue: [238, 226, 209, .32] },
  survival: { default: [5, 6, 6, .21], red: [10, 4, 4, .27], yellow: [15, 10, 4, .26], blue: [6, 9, 7, .26] },
  cyber: { default: [4, 4, 5, .12], red: [15, 13, 23, .23], yellow: [15, 8, 6, .21], blue: [10, 12, 14, .2], white: [9, 12, 17, .22] }
};
const shadeOf = (look, pal) => (hasStory(look, pal) && SHADE[lookOf(look)][palOf(pal)]) || null;
const setOf = (look, pal) => { const s = SETS[lookOf(look)]; return s && s.pals[palOf(pal)] ? s : null; };
const url = (look, pal, name) => `${NET}${lookOf(look)}-${palOf(pal)}-${name}-${SETS[lookOf(look)].pals[palOf(pal)][0].split(' ')[NAMES.concat('story').indexOf(name)]}.webp`;
const hasStory = (look, pal) => { const s = setOf(look, pal); return !!s && s.pals[palOf(pal)][0].split(' ').length > 3; };
const tiny = (look, pal, story) => `${BAG}${lookOf(look)}-${palOf(pal)}${story ? '-s' : ''}.webp`, wet = look => `${BAG}${lookOf(look)}-wet.webp`;
/** 图盖到屏上。mode：哪一种镜头（run-pet/space.js 的名字），地平线跟着它；也可以直接给地平线的 y。z 一个图像素几个页面像素，x、y 图的左上角，cx、hor 灭点 */
function fit(W, H, mode) {
  const hor = typeof mode === 'number' ? mode : view(mode || 'duel', W, H).hor, k = Math.max(focal(H) / F0, (W + EDGE * 2) * S0 / W0, (hor + 10) * S0 / HZ, (H - hor + EDGE) * S0 / (H0 - HZ)), z = k / S0;
  return { z, x: W / 2 - CX * z, y: hor - HZ * z, cx: W / 2, hor, W, H };
}
/** 每一层摆在哪 */
const boxes = (set, f) => set.layers.map(([y, h]) => ({ x: f.x, y: f.y + y * f.z, w: W0 * f.z, h: h * f.z }));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** 镜头压近 dz、往旁边挪 dx（地面单位）时，这一层错开多少：绕灭点放大 k，再横着挪 x */
function drift(set, i, f, eye) { const m = set.layers[i][2], e = eye || { dz: 0, dx: 0 }; return { k: 1 + m * clamp(e.dz / 1.2, 0, 1) / (f.H - f.hor), x: -m * clamp(e.dx / 4, -1, 1) }; }

/** 先取着，不等。要进掷骰的那一套那一色 */
function early(look, pal) { look = String(look).toLowerCase(); if (setOf(look, pal)) NAMES.concat(hasStory(look, pal) ? 'story' : []).forEach(n => store.get(url(look, pal, n))); }
/** 三层在手机里的地址；有一张没来就是 null */
const layers = (look, pal) => Promise.all(NAMES.map(n => store.get(url(look, pal, n)))).then(a => (a.every(Boolean) ? a : null));
/** 故事底头顶那一条、地平线那一片是什么颜色，压过以后的；shade 压的那一层 */
const tones = (look, pal) => { const p = setOf(look, pal).pals[palOf(pal)], s = shadeOf(look, pal), on = c => (s ? c.map((v, i) => Math.round(v + (s[i] - v) * s[3])) : c); return { top: on(p[1]), mid: on(p[2]), shade: s ? `rgba(${s})` : '' }; };
/** 故事底铺进一块比屏多出 out 的地方要写的样式，和掷骰那一屏对得上 */
function cover(W, H, out) { const f = fit(W, H), n = v => Math.round(v * 100) / 100; return `background-size:${n(W0 * f.z)}px ${n(H0 * f.z)}px;background-position:${n(f.x + out)}px ${n(f.y + out)}px`; }
/** 故事底的小图，读成能写进样式的一串（不到 1 KB）；读不了给空 */
const dusk = (look, pal) => new Promise(r => { try { wx.getFileSystemManager().readFile({ filePath: tiny(look, pal, 1), encoding: 'base64', success: q => r('data:image/webp;base64,' + q.data), fail: () => r('') }); } catch (e) { r(''); } });
/** 故事页那张压暗的 */
const story = (look, pal) => (hasStory(look, pal) ? store.get(url(look, pal, 'story')) : Promise.resolve(null));
module.exports = { SETS, NAMES, NET, setOf, url, tiny, wet, fit, boxes, drift, early, layers, story, tones, shadeOf, cover, hasStory, dusk, S0, F0, CX, HZ };
