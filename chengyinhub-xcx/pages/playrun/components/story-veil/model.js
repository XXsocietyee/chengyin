// Skyline 抠不出形（渐变遮罩、裁剪都不生效），两头的渐隐和倒下时没掉的那部分字，改成拿后面的底盖住。两头是一整张：有底图烘成一张透明的图，没有就一条渐变。
const { theme } = require('../run-ground/themes.js');
const FADE = 34;        // 渐隐多高，同 story/page-edges.js
const BARS = 11;        // 城市收几条
const clamp = (x) => Math.min(1, Math.max(0, x));

const PAD = 32;         // 底图四边各多出多少（index.wxss 的 .pw-bg）；纸本左右多 8、上下不多（.pw-sheet）
/** 从屏顶往下：不透明到哪、淡没在哪、从哪再出来、哪里又不透明 */
const stops = ({ top, bottom }, H) => [top, top + FADE, H - bottom - FADE, H - bottom];
/** 没有底图：一条渐变从上到下。淡没的那头用同一个颜色的 0，不写 transparent（老 Skyline 会发灰） */
function fade(hex, e, H) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(','), q = stops(e, H);
  return `background-image:linear-gradient(180deg,${[1, 0, 0, 1].map((o, i) => `rgba(${c},${o}) ${q[i]}px`).join(',')})`;
}
/** 有底图：画一张和底图一样大的，两头留着、中间擦掉。照底图自己的格子画，摆在同一个位置就严丝合缝 */
function cut(canvas, img, e, H, paper) {
  const W = canvas.width, h = canvas.height, x = canvas.getContext('2d'), pad = paper ? 0 : PAD;
  const g = x.createLinearGradient(0, 0, 0, h);
  stops(e, H).forEach((y, i) => g.addColorStop(clamp((y + pad) / (H + pad * 2)), `rgba(0,0,0,${i % 3 ? 0 : 1})`));
  x.drawImage(img, 0, 0, W, h);
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, W, h);
}

/** 末世：化到哪里了。网页的边是一条固定的波浪匀速往下走（stage.js WAVE、FALL.survival），所以整块往下挪就行。0 起，1 是波浪最低处到屏底再过 .6 */
const melt = (p) => { const q = clamp((p - 0.3) / 0.7); return q * 1.6; };
/** 波浪那一截的图：高是屏高的 .6，往上全是实的 */
function wave(color) {
  const a = [];
  for (let i = 0; i <= 40; i += 1) { const w = 0.5 + 0.3 * Math.sin(i / 40 * 9.4 + 0.6) + 0.2 * Math.sin(i / 40 * 20 + 2); a.push(`${i * 10} ${((1 - w) * 600).toFixed(0)}`); }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 600' preserveAspectRatio='none'><path d='M0 0L${a.join('L')}L400 0Z' fill='${color}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
/** 城市：第 i 条盖住几成，从下往上收 */
const slat = (p, i) => (p <= 0.02 ? 0 : clamp(p * 1.9 - (1 - i / BARS) * 0.9));
/** 盖上去的颜色：这套配色地面以下那一片的平均色 */
const toneOf = (look, pal) => `rgb(${theme(look, pal, 'duel').low.join(',')})`;

module.exports = { FADE, BARS, PAD, stops, fade, cut, melt, wave, slat, toneOf };
