/* 小骰子：正文、结算面板、结局最后一行、分享图共用。纯二维画布，不依赖微信。
 *   paint(ctx, { x, y, size, rot }, die, colors)   x,y 是中心；size 是外框边长；rot 是角度（度）
 *   colors = palette(dieBase, 'card' | 'line')     card：深底亮棱；line：正文里的一颗
 * 数字、过没过、是不是幸运，只认 die 里服务器给的值；没有 ok 就画没掷完的素色，没有数就不写数。 */
const tint = require('./tint.js');

const OK = '#22b455';
const NO = '#ff3b30';
/* 40×40 的格子，和原型 DICE.D20 同一组点 */
const RIM = [[20, 1.5], [36.5, 11], [36.5, 29], [20, 38.5], [3.5, 29], [3.5, 11]];
const FACE = [[20, 9], [30.5, 27], [9.5, 27]];
const EDGES = [
  [[20, 1.5], [20, 9]],
  [[36.5, 11], [20, 9], [3.5, 11]],
  [[36.5, 11], [30.5, 27]],
  [[3.5, 11], [9.5, 27]],
  [[36.5, 29], [30.5, 27]],
  [[3.5, 29], [9.5, 27]],
  [[20, 38.5], [30.5, 27], [9.5, 27], [20, 38.5]],
];

const value = (die) => {
  const v = die && (die.kind === 'start' ? die.n : die.total);
  return v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v;
};
const tone = (die) => (die && die.lucky ? 'lucky' : die && die.ok === true ? 'ok' : die && die.ok === false ? 'no' : 'plain');

const hue = (c) => {
  const q = tint.rgb(c);
  const m = Math.max(q[0], q[1], q[2]);
  return m - Math.min(q[0], q[1], q[2]) > 40 ? 'rgb'[q.indexOf(m)] : '';
};
/* 掷完以后换色；骰子本身就是红的、绿的，就翻成白的再变 */
function settled(k, ok) {
  const c = ok ? OK : NO;
  const flip = (tint.contrast(k[0], c) < 2.6 && tint.lum(k[0]) < 0.7) || hue(k[0]) === (ok ? 'g' : 'r');
  const b = flip ? '#f3f1ed' : k[0], pale = tint.lum(b) > 0.4;
  return [b, pale ? (ok ? '#12883b' : '#e0251b') : k[1], pale ? tint.mix(b, c, 0.55) : c];
}
function faces(k) {
  const pale = tint.lum(k[0]) > 0.55;
  const face = tint.mix(k[0], pale ? '#8891a3' : '#ffffff', pale ? 0.18 : 0.16);
  return { body: k[0], face, edge: pale && tint.lum(k[2]) > 0.55 ? '#8d95a6' : k[2], num: k[1] };
}
const legible = (c) => Object.assign(c, { num: tint.readable(c.num, [c.body, c.face], 3) });

/* 幸运：金底深字。原型是浅黄字压在金面和棕面上，压到金面的那截只有 1.5:1 */
const gold = () => legible({ body: '#e9b949', face: '#f6d684', edge: '#8a5a10', num: '#2a1900', flat: true });

function palette(base, where) {
  const ok = faces(settled(base, true));
  const no = faces(settled(base, false));
  const plain = faces(base);
  if (where === 'line') {
    return { rim: false, line: 0.8, ok: legible(ok), no: legible(no), plain: legible(plain), lucky: gold() };
  }
  const dark = (c, t) => legible({ body: '#191613', face: '#2a2521', edge: c.edge, num: tint.mix('#ffffff', c.num, t) });
  return {
    rim: true, line: 1, glow: true,
    ok: dark(ok, 0.2), no: dark(no, 0.24), plain: dark(plain, 0.2),
    lucky: gold(),
  };
}

function trace(ctx, pts, close) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  if (close) ctx.closePath();
}

function paint(ctx, at, die, colors) {
  const c = colors[tone(die)] || colors.plain;
  const v = value(die);
  const size = at.size;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate((at.rot || 0) * Math.PI / 180);
  ctx.save();
  ctx.scale(size / 40, size / 40);
  ctx.translate(-20, -20);
  ctx.lineJoin = 'round';
  trace(ctx, RIM, true); ctx.fillStyle = c.body; ctx.fill();
  trace(ctx, FACE, true); ctx.fillStyle = c.face; ctx.fill();
  ctx.strokeStyle = c.edge;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha *= colors.line;
  EDGES.forEach((e) => { trace(ctx, e, false); ctx.stroke(); });
  if (colors.rim) { ctx.lineWidth = 1.3; trace(ctx, RIM, true); ctx.stroke(); }
  ctx.restore();
  if (v !== null) {
    const fs = size * (size > 72 ? 0.375 : 0.35);
    ctx.font = '800 ' + fs.toFixed(2) + 'px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.num;
    if (colors.glow && !c.flat) { ctx.shadowColor = tint.alpha(c.num, 0.75); ctx.shadowBlur = size * 0.15; }
    ctx.fillText(String(v), 0, fs * 0.04);
  }
  ctx.restore();
}

/* 读屏念的 */
const label = (die) => { const v = value(die); return v === null ? '' : '掷出 ' + v; };

module.exports = { paint, palette, value, tone, label };
