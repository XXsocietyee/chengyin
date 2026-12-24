// Skyline 抠不出形（渐变遮罩、裁剪都不生效），两头的渐隐和倒下时没掉的那部分字，改成拿后面的底盖住。这里只算位置。
const { theme } = require('../run-ground/themes.js');
const FADE = 34;        // 渐隐多高，同 story/page-edges.js
const STEPS = 8;        // 渐隐分几条
const BARS = 11;        // 城市收几条
const clamp = (x) => Math.min(1, Math.max(0, x));

/** 两头各一整条加几条越来越淡的；y 离屏顶多少 */
function bands({ top, bottom }, H) {
  const out = [{ y: 0, h: top, o: 1 }], s = FADE / STEPS;
  for (let i = 0; i < STEPS; i += 1) out.push({ y: top + i * s, h: s, o: 1 - (i + 0.5) / STEPS });
  for (let i = 0; i < STEPS; i += 1) out.push({ y: H - bottom - FADE + i * s, h: s, o: (i + 0.5) / STEPS });
  out.push({ y: H - bottom, h: bottom, o: 1 });
  return out.map((b) => ({ y: +b.y.toFixed(2), h: +b.h.toFixed(2), o: +b.o.toFixed(4) }));
}

/**
 * 那几条里各放什么。底图铺多大就照多大放，不拉伸：.pw-bg 四边多出 32，纸只有左右多出 8（index.wxss .pw-sheet）。
 * fit 给了就是场景图：哪套外观都铺在 .pw-bg 里，钉在屏上，纸也不跟着滚。
 * air 是会动的那一层：静的底换成它那张没有云的；星尘后面只有一个颜色，两头各一条渐变就够，星星在字上面另画。
 */
function paint(rows, { look: skin, H, img, fit, tone, air }) {
  const look = fit ? '' : skin;
  const k = air && air.k, half = rows.length / 2;
  if (k === 'star') {
    const c = air.tone.slice(4, -1), [a, z] = [rows[0], rows[rows.length - 1]], up = a.h + FADE, dn = z.h + FADE;
    return [{ y: 0, h: up, o: 1, bg: `background-image:linear-gradient(180deg,rgba(${c},1) ${a.h}px,rgba(${c},0) ${up}px)` }, { y: +(H - dn).toFixed(2), h: dn, o: 1, bg: `background-image:linear-gradient(0deg,rgba(${c},1) ${z.h}px,rgba(${c},0) ${dn}px)` }];
  }
  const url = k === 'sky' ? air.bg : img, pad = k === 'sky' ? [0, 0] : look === 'paper' ? [8, 0] : [32, 32], low = k === 'sky' && air.col;
  // 纸跟着正文走，一条太高时翻面那一下会停住：整条的切成两截
  const list = look === 'paper' ? rows.flatMap((b) => (b.o === 1 ? [0, 1].map((i) => ({ y: +(b.y + b.h / 2 * i).toFixed(2), h: +(b.h / 2).toFixed(2), o: 1 })) : [b])) : rows;
  return list.map((b, i) => {
    if (low && i >= half && b.o < 1) return Object.assign({ bg: `background-color:${low[Math.min(low.length - 1, Math.round((b.y + b.h / 2) / 4))]}` }, b);
    return Object.assign({ bg: `background-color:${tone}`, img: url, im: url ? `left:${-pad[0]}px;width:calc(100vw + ${pad[0] * 2}px);top:0;height:${H + pad[1] * 2}px;transform:translateY(${(-pad[1] - b.y).toFixed(2)}px);` : '' }, b);
  });
}
/** 纸跟着正文滚：离屏顶 y、高 h 的那一条，正文滚了 top 时放底图的哪一截。两张一正一反接着铺，同 index.wxss .pw-sheet */
function sheet(y, h, H, top, lean) {
  const q = (((y + top - lean) % (H * 2)) + H * 2) % (H * 2), back = q >= H;
  return { y: -Math.min(back ? q - H : q, H - h), flip: back ? -1 : 1 };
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

module.exports = { FADE, STEPS, BARS, bands, paint, sheet, melt, wave, slat, toneOf };
