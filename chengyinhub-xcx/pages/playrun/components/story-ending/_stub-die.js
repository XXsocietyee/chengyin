/* 替身：和 M7-d 的 run-card/die-mini.js 同签名。点数和输赢只认 die 里服务器给的值。换掉以后删除本文件。 */
const RIM = [[20, 1.5], [36.5, 11], [36.5, 29], [20, 38.5], [3.5, 29], [3.5, 11]], FACE = [[20, 9], [30.5, 27], [9.5, 27]];
const value = (d) => { const v = d && (d.kind === 'start' ? d.n : d.total); return v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v; };
const tone = (d) => (d && d.lucky ? 'lucky' : d && d.ok === true ? 'ok' : d && d.ok === false ? 'no' : 'plain');
const label = (d) => { const v = value(d); return v === null ? '' : '掷出 ' + v; };
const palette = () => { const c = (num) => ({ body: '#f3f1ed', face: '#e2dfd8', num }); return { ok: c('#0c6b2c'), no: c('#b81a12'), plain: c('#26231f'), lucky: { body: '#e9b949', face: '#f6d684', num: '#2a1900' } }; };
function paint(ctx, at, die, colors) {
  const c = colors[tone(die)], v = value(die), k = at.size / 40;
  const poly = (p, f) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
  ctx.save(); ctx.translate(at.x, at.y); ctx.rotate((at.rot || 0) * Math.PI / 180); ctx.scale(k, k); ctx.translate(-20, -20);
  poly(RIM, c.body); poly(FACE, c.face);
  if (v !== null) { ctx.font = '800 14px -apple-system,"PingFang SC",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = c.num; ctx.fillText(String(v), 20, 20.5); }
  ctx.restore();
}

module.exports = { paint, palette, value, tone, label };
