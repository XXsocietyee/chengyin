/* 夹具：六边形加数字 */
function paint(ctx, at, die, c) {
  if (!die) return; const r = at.size / 2, col = die.lucky ? c.gold : die.ok ? c.ok : c.no; ctx.save(); ctx.translate(at.x, at.y); ctx.rotate((at.rot || 0) * Math.PI / 180);
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fillStyle = c.face; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = col; ctx.font = 'bold ' + Math.round(at.size * 0.38) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(die.total), 0, 0); ctx.restore();
}
module.exports = { paint };
