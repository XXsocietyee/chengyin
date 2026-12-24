'use strict';
// LINE=1 node tests/playrun/cmp-image/six.js image <主题> --long
// 不截图：手正划着、镜片里、判错、合上、判对、站定，沿着线每 1 像素取一次线芯的亮度（0～255），打印平均、起伏（标准差）、最暗。
// 起伏一栏先减掉前后 12 像素的平均：灯管渐渐暗下去、墨的浓淡不算，只算一节亮一节暗。LINE=文件 另把每一点都存下来，XCX=目录 量改之前的。
const GRAB = () => { const P = WebGLRenderingContext.prototype, d = P.drawArrays; P.drawArrays = function (...a) { d.apply(this, a); if (!window.WANT || !this.canvas.isConnected || this.getParameter(this.FRAMEBUFFER_BINDING)) return; const c = document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(this.canvas, 0, 0); window.GOT = x.getImageData(0, 0, c.width, c.height); }; };
// 画完的那一帧里，沿着线取亮度；宽度是线芯最亮处两侧亮度掉到一半的距离
const TAKE = ([isP, lens]) => {
  const k = isP ? null : SHOT.live.kid(), g = isP ? JN.kinds.image._.G() : k.r.m.g, I = window.GOT, D = I.width / 390, up = isP ? 0 : I.height / D - g.H;
  const P = isP ? (g.st && g.st.p.length > 2 ? g.st.p : g.Q) : k.r.m.lines().find((l) => l.length > 2), [cx, cy, z] = g.cam, L = g.lens, out = [];
  const lum = (x, y) => { const X = x * D - 0.5, Y = (y + up) * D - 0.5, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, q = (a, b) => { const o = (b * I.width + a) * 4; return I.data[o] * 0.3 + I.data[o + 1] * 0.59 + I.data[o + 2] * 0.11; }; return q(i, j) * (1 - u) * (1 - v) + q(i + 1, j) * u * (1 - v) + q(i, j + 1) * (1 - u) * v + q(i + 1, j + 1) * u * v; };
  let left = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * z, nx = -(b[1] - a[1]) * z / len, ny = (b[0] - a[0]) * z / len;
    for (; left < len; left += 1) {
      const t = left / len, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; let p = [x * z + cx, y * z + cy];
      if (lens) { const dx = x - L.fx, dy = y - L.fy, r = Math.hypot(dx, dy); let e = r * 2.5; for (let n = 0; n < 30; n++) { const s = e / L.r; e = r / (0.4 + (1 / 1.55 - 0.4) * s ** 4); } if (!(e < L.r - 20)) continue; p = r ? [L.x + dx / r * e, L.y + dy / r * e] : [L.x, L.y]; }
      const cut = []; for (let n = -6; n <= 6; n += 0.25) cut.push(lum(p[0] + nx * n, p[1] + ny * n));
      out.push([cut[24], ...cut]);
    }
    left -= len;
  }
  return out;
};
const stat = (rows) => {
  const v = rows.map((r) => r[0]), n = v.length, m = v.reduce((a, b) => a + b, 0) / n, W = 12, d = v.map((x, i) => { const c = v.slice(Math.max(0, i - W), i + W + 1); return x - c.reduce((a, b) => a + b, 0) / c.length; });
  const s = v.slice().sort((a, b) => a - b); return { 点: n, 平均: +m.toFixed(1), 起伏: +Math.sqrt(d.reduce((a, b) => a + b * b, 0) / n).toFixed(1), 最暗: +s[0].toFixed(0), 最暗半成: +s[Math.floor(n * 0.05)].toFixed(0) };
};
async function lines(S, isP, h) {
  const p = S.page, all = {}, { c, till, path_, lift, loop } = h; await p.evaluate(GRAB); await S.go(6000 - S.t);
  const grab = async (k, lens) => { await p.evaluate(() => { window.WANT = 1; window.GOT = null; }); await S.draw(1); for (let i = 0; i < 6 && !(await p.evaluate(() => !!window.GOT)); i++) await S.go(16); await p.evaluate(() => { window.WANT = 0; }); await S.draw(0); all[k] = await p.evaluate(TAKE, [isP, lens]); };
  const part = loop(3).slice(0, 40); await path_(S, isP, part, 870, [], []); await grab('手正划着');
  // 镜片摆到线上最早画的那一段：平时要停在圈着的图上按住看才有，这里直接摆
  await p.evaluate(([x, q, y0]) => { const L = eval(x).lens, o = [q[0], q[1] - y0]; Object.assign(L, { r: 62, to: 62, fx: o[0], fy: o[1], x: 200, y: o[1] - 110, tx: 200, ty: o[1] - 110, hold: 0 }); }, [c, part[12], isP ? 0 : await p.evaluate(() => SHOT.live.kid().top)]);
  await grab('镜片里', true); await p.evaluate((x) => { const L = eval(x).lens; L.to = 0; L.r = 0; }, c);
  const rest = loop(3).slice(39); await S.page.evaluate(() => 0); const off = isP ? [S.clip.x, S.clip.y] : [0, 0];
  for (const q of rest) { await S.go(33); await p.evaluate((w) => F.move(w), [q[0] + off[0], q[1] + off[1]]); } S.last = [rest[rest.length - 1][0] + off[0], rest[rest.length - 1][1] + off[1]]; await lift(S);
  await till('bad'); let t0 = S.t; await S.go(300); await grab('判错 0.3 秒'); await S.go(4000);
  await path_(S, isP, loop(2), 1300, [], []); await lift(S); if (isP) await till('win'); await grab('合上'); await till('win'); t0 = S.t; await S.go(960); await grab('判对 1 秒'); await S.go(3000 - (S.t - t0) - 400); await S.draw(1); await S.go(250); await grab('站定');
  if (process.env.LINE !== '1') require('fs').writeFileSync(`${process.env.LINE}-${isP ? 'p' : 'm'}.json`, JSON.stringify(all));
  Object.keys(all).forEach((k) => console.log(`${isP ? '网页  ' : '小程序'} ${k}`, JSON.stringify(stat(all[k]))));
}
module.exports = { lines };
