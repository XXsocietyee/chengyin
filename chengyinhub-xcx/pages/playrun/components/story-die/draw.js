/* 小骰子的画面。画法只有 die-mini 那一套；这里给它一支「写成 SVG 的笔」，
 * 得到一张背景图：不占画布名额，滚动时不闪，多大都清楚。点数另用普通文字压在上面。 */
const mini = require('../../core/die-mini.js');
const { skin } = require('../../skins/index.js');

const r2 = (n) => Math.round(n * 100) / 100;

function svgPen() {
  const out = [];
  const stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  let d = '';
  const at = (x, y) => r2(m[0] * x + m[2] * y + m[4]) + ' ' + r2(m[1] * x + m[3] * y + m[5]);
  const mul = (b) => { const a = m; m = [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; };
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, lineJoin: 'round', /* ds-ok: 画布的默认值 */
    save() { stack.push([m, ctx.fillStyle, ctx.strokeStyle, ctx.lineWidth, ctx.globalAlpha]); },
    restore() { const s = stack.pop(); if (s) [m, ctx.fillStyle, ctx.strokeStyle, ctx.lineWidth, ctx.globalAlpha] = s; },
    translate(x, y) { mul([1, 0, 0, 1, x, y]); },
    scale(x, y) { mul([x, 0, 0, y, 0, 0]); },
    rotate(a) { mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
    beginPath() { d = ''; },
    moveTo(x, y) { d += 'M' + at(x, y); },
    lineTo(x, y) { d += 'L' + at(x, y); },
    closePath() { d += 'Z'; },
    fill() { out.push(`<path d="${d}" fill="${ctx.fillStyle}"/>`); },
    stroke() { out.push(`<path d="${d}" fill="none" stroke="${ctx.strokeStyle}" stroke-width="${r2(ctx.lineWidth * Math.hypot(m[0], m[1]))}" stroke-linejoin="round" opacity="${r2(ctx.globalAlpha)}"/>`); },
    fillText() {},
  };
  return { ctx, svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${out.join('')}</svg>` };
}

const cache = {};
/* solid：棱画实。原型里正文那颗的棱是八成，尽头那颗是实的
 * → { bg: 可以写进 background-image 的值, num: 点数颜色, edge: 边的颜色（赢绿、没过红）, grounds: 点数压着的几个面 } */
function face(look, pal, die, solid) {
  const tone = mini.tone(die);
  const k = [look, pal, tone, solid ? 1 : 0].join('/');
  if (cache[k]) return cache[k];
  const colors = mini.palette(skin(look, pal).die, 'line');
  if (solid) colors.line = 1;
  const pen = svgPen();
  // 只给输赢，不给点数：数字不进图
  mini.paint(pen.ctx, { x: 20, y: 20, size: 40 }, die ? { kind: die.kind, ok: die.ok, lucky: die.lucky } : null, colors);
  const c = colors[tone];
  cache[k] = { bg: `url("data:image/svg+xml,${encodeURIComponent(pen.svg())}")`, num: c.num, edge: c.edge, grounds: [c.body, c.face] };
  return cache[k];
}

module.exports = { face, value: mini.value, tone: mini.tone, label: mini.label };
