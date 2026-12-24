// Skyline 抠不出形（渐变遮罩、裁剪都不生效），两头的渐隐和倒下时没掉的那部分字，改成拿后面的底盖住。这里只算位置。
const { theme } = require('../run-ground/themes.js');
const FADE = 34;        // 渐隐多高，同 story/page-edges.js
const N = 8;            // 渐隐分几条
const BARS = 11;        // 城市收几条
const clamp = (x) => Math.min(1, Math.max(0, x));

/** 两头各一整条加几条越来越淡的；y 离屏顶多少。STEPS 渐隐分几条，铺会滚的纸时少分几条，每条都要逐帧挪 */
function bands({ top, bottom }, H, STEPS = N) {
  const out = [{ y: 0, h: top, o: 1 }], s = FADE / STEPS;
  for (let i = 0; i < STEPS; i += 1) out.push({ y: top + i * s, h: s, o: 1 - (i + 0.5) / STEPS });
  for (let i = 0; i < STEPS; i += 1) out.push({ y: H - bottom - FADE + i * s, h: s, o: (i + 0.5) / STEPS });
  out.push({ y: H - bottom, h: bottom, o: 1 });
  return out.map((b) => ({ y: +b.y.toFixed(2), h: +b.h.toFixed(2), o: +b.o.toFixed(4) }));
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

module.exports = { FADE, STEPS: N, PAPER: 4, BARS, bands, melt, wave, slat, toneOf };
