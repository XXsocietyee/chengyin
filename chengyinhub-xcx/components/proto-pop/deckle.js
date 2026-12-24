'use strict';
/* 纸本弹层的毛边与印字边(xfer-20261207 POP 车道,逐行照原型 web/src/world/popskin.js tearEdge / psRough)。
 * 毛边:沿四边走一圈,边线在盒子内 0.4–3px(慢波 + 细纤维噪声),角稍微收圆;两条路径 = 半透明纤维毛 + 纸身。
 * 结果写成 --tear(SVG 数据 URL),由 WXSS 的 ::before 当遮罩。印字边:每个纸本按钮一个带亚像素抖动的多边形。 */

/* 原型 core.js rng(mulberry32) */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tearEdge(w, h, r) {
  const inner = []; const outer = [];
  const side = (len, map) => {
    const a = 0.35 + r() * 0.45; const f = 0.01 + r() * 0.02; const p = r() * 6.28;
    const a2 = 0.15 + r() * 0.25; const f2 = 0.05 + r() * 0.06; const p2 = r() * 6.28;
    const n = Math.max(6, Math.round(len / 3)); const c0 = 1 + r() * 1.5; const c1 = 1 + r() * 1.5;
    for (let k = 0; k <= n; k++) {
      const t = c0 + (len - c0 - c1) * k / n;
      let d = 1.3 + a * Math.sin(t * f + p) + a2 * Math.sin(t * f2 + p2) + r() * 0.7;
      d = Math.max(0.4, Math.min(3, d));
      inner.push(map(t, d)); outer.push(map(t, Math.max(0, d - 0.5 - r() * 0.9)));
    }
  };
  side(w, (t, d) => [t, d]); side(h, (t, d) => [w - d, t]); side(w, (t, d) => [w - t, h - d]); side(h, (t, d) => [d, h - t]);
  const P = (arr) => 'M' + arr.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z';
  return { i: P(inner), o: P(outer) };
}

/* 尺寸(px)→ --tear 值;seed 固定则同一张纸每次打开同一道边 */
function tearUrl(w, h, seed) {
  w = Math.round(w); h = Math.round(h);
  if (!(w > 0) || !(h > 0)) return '';
  const e = tearEdge(w, h, rng(seed || 1));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${e.o}" fill-opacity=".72"/><path d="${e.i}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/* 原型 psRough:印出来的字块边不会切得笔直 */
function rough(seed) {
  const r = rng(seed || 1); const j = () => (r() * 1.7).toFixed(2); const pts = [];
  for (let k = 0; k <= 10; k++) pts.push(`${k * 10}% ${j()}px`);
  for (let k = 1; k <= 4; k++) pts.push(`calc(100% - ${j()}px) ${k * 25}%`);
  for (let k = 1; k <= 10; k++) pts.push(`${100 - k * 10}% calc(100% - ${j()}px)`);
  for (let k = 1; k <= 3; k++) pts.push(`${j()}px ${100 - k * 25}%`);
  return `polygon(${pts.join(',')})`;
}

/* 页面 lookClass(如 "look--paper look-palette--red")→ 弹层材质族;作者单选了弹窗款式(look-pop--<款>,theme-look SKINS)就用那一款 */
function lookKind(look) {
  const s = String(look || '');
  const m = /look-pop--(stardust|paper|survival|cyber)\b/.exec(s) || /look--(stardust|paper|survival|cyber)\b/.exec(s);
  return m ? m[1] : 'base';
}

/* 页面 lookClass → 配色档(弹层材质里随配色变的几项按它取值,见 palette.wxss) */
function lookPal(look) {
  const m = /look-palette--(\w+)/.exec(String(look || ''));
  return m ? m[1] : 'default';
}

/* 开了掷骰的主题,页面外观类里才有 look-dice */
const isDice = (look) => /(^|\s)look-dice(\s|$)/.test(String(look || ''));
/* 掷骰·纸本。Skyline 不认 clip-path,遮罩也抠不出 SVG 的形,只有单张 SVG 背景画得出:毛边和印字边画成背景图。
 * 每档:纸(原型 popPaperTile 那张的平均色)、主色(--lk-a)、印在主色上的字(--lkp-lbl)、墨(--lk-ink-rgb) */
const DICE_PAPER = { default: ['#272623', '#D9A93F', '#1C1A18', '238,230,210'], blue: ['#CFB695', '#521811', '#FBF6EC', '42,30,18'], red: ['#EBE6DD', '#B02C24', '#FBF6EC', '42,36,32'], yellow: ['#DCCFB4', '#8A2B1C', '#FBF6EC', '46,36,22'], white: ['#E0DED8', '#B0302A', '#FBF6EC', '31,28,24'] };
const paperOf = (look) => DICE_PAPER[lookPal(look)] || DICE_PAPER.white;
const svgBg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`)}")`;
/* 一整张毛边的纸 */
function sheetUrl(w, h, seed, look) {
  w = Math.round(w); h = Math.round(h);
  if (!(w > 0) || !(h > 0)) return '';
  const e = tearEdge(w, h, rng(seed || 1)), c = paperOf(look)[0];
  return svgBg(w, h, `<path d="${e.o}" fill="${c}" fill-opacity=".72"/><path d="${e.i}" fill="${c}"/>`);
}
/* 一块印字:边同 rough;主按钮(pri)是主色,上面漏几点墨(原型 --speck) */
function inkUrl(w, h, seed, look, pri) {
  const r = rng(seed || 1), j = () => r() * 1.7, p = [], [, acc, lbl, ink] = paperOf(look);
  for (let k = 0; k <= 10; k++) p.push([w * k / 10, j()]);
  for (let k = 1; k <= 4; k++) p.push([w - j(), h * k / 4]);
  for (let k = 1; k <= 10; k++) p.push([w - w * k / 10, h - j()]);
  for (let k = 1; k <= 3; k++) p.push([j(), h - h * k / 4]);
  let dots = '';
  if (pri) for (let k = 0; k < w * h / 90; k++) { const s = (0.2 + r() * 0.5).toFixed(1); dots += `M${(2 + r() * (w - 4)).toFixed(1)} ${(2 + r() * (h - 4)).toFixed(1)}h${s}v${s}h-${s}z`; }
  return svgBg(w, h, `<path d="M${p.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')}Z" fill="${pri ? acc : `rgb(${ink})`}"${pri ? '' : ' fill-opacity=".09"'}/>` + (dots && `<path d="${dots}" fill="${lbl}"/>`));
}

module.exports = { rng, tearEdge, tearUrl, rough, lookKind, lookPal, isDice, DICE_PAPER, sheetUrl, inkUrl };
