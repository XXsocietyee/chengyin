// 四样工具：排笔、布包、点火笔、显影刮板。贴图一次画好，接触的那条线在 y=0。照搬原型 tool()。
const { mixHex: mx, fb, wn } = require('../q-kit/u.js');
const { D } = require('./layout.js');
const { rgba, rr } = require('./strips.js');

function paintTool(G) {
  const { C, mat: m, cw, make } = G;
  const Z = G.T || D;
  const { lt } = C;
  const w = Math.ceil((cw + 24) * Z);
  const t = make(w, 84 * Z);
  const c = t.ctx;
  const X = w / Z / 2;
  const Y = 66;
  const fade = (y0, y1, a, b) => {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  };
  const drop = (col, blur, y) => {
    c.shadowColor = col;
    c.shadowBlur = blur;
    c.shadowOffsetY = y;
  };
  c.scale(Z, Z);
  c.translate(X, Y);
  c.lineJoin = 'round';
  if (m === 'paper') { // 一把用淡墨画出来的排笔
    const bw = Math.min(92, cw * 0.8);
    const s = bw / 9;
    const ik = lt ? mx(C.ink, '#8a5f2e', 0.6) : C.ink;
    const pa = lt ? '#EFE7D6' : mx(C.bg, C.ink, 0.3);
    drop('rgba(40,28,12,.2)', 6, 3);
    c.fillStyle = pa;
    c.beginPath();
    rr(c, -bw / 2, -60, bw, 40, 3);
    c.fill();
    drop('transparent', 0, 0);
    for (let i = 0; i < 9; i += 1) {
      const q = -bw / 2 + i * s;
      const g = c.createLinearGradient(q, 0, q + s, 0);
      g.addColorStop(0, rgba(ik, 0.5));
      g.addColorStop(0.35, rgba(ik, 0.12));
      g.addColorStop(1, rgba(ik, 0.34));
      c.fillStyle = g;
      c.fillRect(q, -60 + wn(i * 9, 5) * 2.4, s - 0.5, 38);
    }
    c.fillStyle = rgba(ik, 0.62);
    [-45, -41.5, -28].forEach((y) => c.fillRect(-bw / 2 - 0.6, y, bw + 1.2, 1.5));
    c.beginPath();
    c.moveTo(-bw / 2, -22);
    c.lineTo(bw / 2, -22);
    for (let i = 0; i <= 60; i += 1) c.lineTo(bw / 2 + 2.5 - ((bw + 5) * i) / 60, (wn(i * 7, 3) - 0.5) * 4 + 1);
    c.closePath();
    c.fillStyle = pa;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 90; i += 1) {
      const hx = -bw / 2 + (bw * i) / 90;
      c.strokeStyle = rgba(ik, 0.06 + wn(i, 8) * 0.28);
      c.lineWidth = 0.5 + wn(i, 12) * 0.7;
      c.beginPath();
      c.moveTo(hx, -22);
      c.quadraticCurveTo(hx * 1.02, -9, hx * 1.06 + (wn(i, 15) - 0.5) * 3, 5);
      c.stroke();
    }
    c.fillStyle = fade(-13, 3, rgba(ik, 0), rgba(ik, 0.5));
    c.fillRect(-99, -24, 198, 30);
    c.restore();
  } else if (m === 'survival') { // 石头色的布包，布纹和墨是同一种颗粒
    const R = Math.min(38, cw * 0.34);
    const li = C.k;
    const bag = () => {
      c.beginPath();
      c.moveTo(-7, -37);
      [[-13, -48, -19, -53, -15, -57], [-9, -55, -6, -59, 0, -57], [7, -60, 11, -54, 17, -56], [18, -50, 10, -46, 7, -37],
        [R * 1.02, -31, R * 1.16, -9, R, 2], [R * 0.5, 8, -R * 0.5, 8, -R, 2], [-R * 1.16, -9, -R * 1.02, -31, -7, -37],
      ].forEach((b) => c.bezierCurveTo(b[0], b[1], b[2], b[3], b[4], b[5]));
      c.closePath();
    };
    drop('rgba(0,0,0,.5)', 9, 4);
    bag();
    c.fillStyle = mx(C.bg, '#0b0c0e', 0.7); /* ds-ok */
    c.fill();
    drop('transparent', 0, 0);
    c.save();
    bag();
    c.clip();
    [-0.95, -0.66, -0.36, -0.1, 0.2, 0.48, 0.8].forEach((q, i) => {
      c.strokeStyle = rgba(li, 0.16 + wn(i, 40) * 0.16);
      c.lineWidth = 0.8 + wn(i, 44);
      c.beginPath();
      c.moveTo(q * 6, -38);
      c.quadraticCurveTo(q * R * 1.05, -24, q * R * (0.8 + wn(i, 47) * 0.3), -9 + wn(i, 50) * 8);
      c.stroke();
      c.beginPath();
      c.moveTo(q * 6, -38);
      c.lineTo(q * 15, -56);
      c.stroke();
    });
    c.fillStyle = fade(-8, 5, rgba(li, 0), rgba(li, 0.75));
    c.fillRect(-60, -8, 120, 16);
    c.restore();
    c.strokeStyle = rgba(li, 0.75);
    c.lineWidth = 1.7;
    c.lineCap = 'round';
    [-38.6, -36, -33.6].forEach((y) => {
      c.beginPath();
      c.moveTo(-7.4, y);
      c.quadraticCurveTo(0, y + 2.4, 7.4, y);
      c.stroke();
    });
    bag();
    c.lineWidth = 0.9;
    c.strokeStyle = rgba(li, 0.4);
    c.stroke();
  } else if (m === 'cyber') { // 和灯箱同一种黑壳，亮的只有笔尖
    c.rotate(0.42);
    c.scale(0.74, 0.74);
    c.strokeStyle = rgba(C.ink, 0.42);
    c.lineWidth = 1.3;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -24);
    c.stroke();
    c.fillStyle = '#07090d'; /* ds-ok */
    c.beginPath();
    rr(c, -7, -66, 14, 43, 4);
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = rgba(C.ink, 0.2);
    c.stroke();
  } else { // 搁在相纸上的物影：白的是挡住光的地方
    const b = Math.min(116, cw * 0.9);
    drop('rgba(0,0,0,.55)', 9, 4);
    c.fillStyle = '#ECEBE6'; /* ds-ok */
    c.beginPath();
    c.moveTo(-6, -62);
    c.quadraticCurveTo(0, -66, 6, -62);
    c.lineTo(4.4, -24);
    c.lineTo(-4.4, -24);
    c.closePath();
    c.fill();
    c.fillStyle = '#121212'; /* ds-ok */
    c.beginPath();
    rr(c, -b / 2, -25, b, 13, 2);
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,.3)';
    c.stroke();
    drop('transparent', 0, 0);
    c.fillStyle = '#565654'; /* ds-ok */
    c.fillRect(-b / 2 + 2, -12, b - 4, 12);
    c.fillStyle = fade(-12, 1, 'rgba(255,255,255,.05)', 'rgba(255,255,255,.42)');
    c.fillRect(-b / 2 + 2, -12, b - 4, 12);
    c.fillStyle = 'rgba(255,255,255,.3)';
    c.fillRect(-b / 2 + 2, -23.4, b - 4, 0.9);
  }
  if (m !== 'cyber') { // 颗粒
    const im = c.getImageData(0, 0, w, Math.ceil(84 * Z));
    const d = im.data;
    const [f, k] = { survival: [34, 18], paper: [15, 22], stardust: [24, 18] }[m];
    for (let o = 0; o < d.length; o += 4) {
      if (d[o + 3] <= 200) continue;
      const x = (((o / 4) % w) * D / Z) | 0;   // 颗粒多大不跟着倍数变
      const y = (((o / 4 / w) | 0) * D / Z) | 0;
      const g = (wn(x + 50, y) - 0.5) * f + (fb(x * 2.3, y * 2.3) - 0.5) * k;
      d[o] += g;
      d[o + 1] += g;
      d[o + 2] += g;
    }
    c.putImageData(im, 0, 0);
  }
  return { canvas: t.canvas, x: X, y: Y, w: w / Z, h: 84 };
}

// 点火笔尖上的那点亮
function spark(c, col, on, k) {
  const r = on ? 50 : 24;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= k;
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(on ? 0.09 : 0.1, 'rgba(255,255,255,.9)');
  g.addColorStop(0.2, rgba(col, 0.62));
  g.addColorStop(0.5, rgba(col, 0.16));
  g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
}

module.exports = { paintTool, spark };
