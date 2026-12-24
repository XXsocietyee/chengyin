/* 做完的站前面那个圆记号，和网页 dot.js 的 DOT.face 同一种画法：同一个圆，四种材料。
   这一局错过几次就缺几个口（最多九个），一次答对的占几成外面就画多长的弧，true 是一整圈。没告诉就是素圆，不猜。
   坐标：圆心在 (0,0)，半径 R；整张图边长 SIZE。 */
const R = 4.5, SIZE = R * 3.3, TAU = Math.PI * 2;
const seed = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); };

function loop(g, n, at) {
  g.beginPath();
  for (let j = 0; j <= n; j++) { const q = at(j); if (j) g.lineTo(Math.cos(q[0]) * q[1], Math.sin(q[0]) * q[1]); else g.moveTo(Math.cos(q[0]) * q[1], Math.sin(q[0]) * q[1]); }
}
const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

const FACE = {
  stardust(g) {
    for (let i = 0; i < Math.round(60 + R * R * 0.5); i++) {
      const a = seed(i) * TAU, d = Math.pow(seed(i + 500), 0.62) * R;
      g.globalAlpha = 0.45 + 0.55 * seed(i + 900);
      disc(g, Math.cos(a) * d, Math.sin(a) * d, 0.5 + seed(i + 70) * 0.9);
    }
    g.globalAlpha = 0.28;
    disc(g, 0, 0, R * 0.92);
  },
  survival(g) {
    g.lineWidth = 1.1; g.lineCap = 'round'; g.globalAlpha = 0.9;
    for (let i = 0; i < 5; i++) { loop(g, 40, (j) => [(j / 40) * TAU * 1.08 + i, R * (0.97 - i * 0.2) + (seed(i * 41 + j) - 0.5) * R * 0.16]); g.stroke(); }
  },
  cyber(g, ink, scale) {
    g.shadowColor = ink; g.shadowBlur = R * 0.37 * scale; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, R * 0.82, 0, TAU); g.stroke();
    disc(g, 0, 0, R * 0.34);
    g.shadowBlur = 0;
  },
  paper(g) { loop(g, 60, (j) => { const a = (j / 60) * TAU; return [a, R * (0.95 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7))]; }); g.fill(); },
};

/* 画布上只有它：缺口是擦出来的。o = { look, ink, misses, clean, scale } */
function paint(g, o) {
  g.fillStyle = g.strokeStyle = o.ink;
  FACE[o.look](g, o.ink, o.scale || 1);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (o.misses || 0); i++) { const a = i * 2.4 - 0.7; disc(g, Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, R * 0.3); }
  g.globalCompositeOperation = 'source-over';
  if (!o.clean) return;
  g.lineWidth = 1.2; g.lineCap = o.look === 'paper' ? 'butt' : 'round';
  if (o.look === 'stardust') g.setLineDash([0.1, R * 0.16]);
  g.beginPath(); g.arc(0, 0, R * 1.4, -TAU / 4, TAU * (Number(o.clean) - 0.25)); g.stroke();
}

module.exports = { R, SIZE, paint };
