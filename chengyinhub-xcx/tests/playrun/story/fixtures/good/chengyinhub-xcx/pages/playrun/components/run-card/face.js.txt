/* 卡的正面：屏幕上的画布和分享图用同一个函数 */
const M = require('./model.js');
const ink = require('../story-echo/ink.js');
const mini = require('./die-mini.js');
function face(g, d, c, imgs) {
  const W = M.W, H = M.H; g.fillStyle = c.bg; g.fillRect(0, 0, W, H);
  if (imgs.photo) { g.drawImage(imgs.photo, 0, 0, W, 150); const l = g.createLinearGradient(0, 60, 0, 150); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, c.bg); g.fillStyle = l; g.fillRect(0, 60, W, 91); }
  if (imgs.pet) g.drawImage(imgs.pet, M.PET.x, M.PET.y, M.PET.w, M.PET.h);
  const q = d.said && d.said.text ? d.said : { text: d.closing || '' }, m = (t, fs) => { g.font = fs + 'px sans-serif'; return g.measureText(t).width; }, dice = d.dice || [], o = { width: 254, height: dice.length ? 118 : 190, max: 42, min: 16 };
  g.save(); g.translate(20, 156); ink.paint(g, ink.layout(m, q, { fs: ink.fit(m, q, o), width: o.width }), { colors: c, p: 1 }); g.restore();
  M.place(dice).forEach((p, i) => mini.paint(g, p, dice[i], c));
  M.items(d).forEach((t) => { g.fillStyle = c.ink; g.textAlign = t.r ? 'right' : 'left'; g.textBaseline = 'middle'; g.font = t.fs + 'px sans-serif'; g.fillText(t.t, t.x, t.y); });
}
module.exports = { face };
