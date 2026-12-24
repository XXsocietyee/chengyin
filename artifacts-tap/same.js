'use strict';
// 停着的时候和「每格照原样整屏重画」差多少：同一个钟，两种画法逐点比。node same.js cyber 输出图的目录
const { lab } = require('./ms.js'), fs = require('fs'), [, , look, out] = process.argv;
(async () => {
  const k = await lab(), R = await k.page.evaluate(async (l) => {
    const res = [], shot = async (x, d, name) => { const c = document.createElement('canvas'), w = c.width = x.canvas.width, h = c.height = x.canvas.height, i = new ImageData(w, h); for (let y = 0; y < h; y += 1) i.data.set(d.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); c.getContext('2d').putImageData(i, 0, 0); return [name, c.toDataURL('image/png').split(',')[1]]; }, imgs = [];
    const go = async (x, what) => {
      const { book } = x, calm = book.calm; let last = null; book.calm = (p, c) => { if (p) last = [p, c]; calm(p, c); }; const errs = () => x.gl.getError();
      for (const n of [2, 6, 40]) { let c = 0; const g = x.film.place.clock; x.tick(); while (x.film.place.clock - g < n * 16) { x.tick(); c += 1; } const got = x.read(), [p, clk] = last, was = x.film.place.clock; const e = errs(); x.exact(clk); const want = x.read(); let sum = 0, big = 0, most = 0; for (let i = 0; i < got.length; i += 1) { const d = Math.abs(got[i] - want[i]); sum += d; if (d > 12) big += 1; if (d > most) most = d; } res.push([what, n, +(sum / got.length).toFixed(3), +(big / got.length * 100).toFixed(2) + '%', most, e]); if (n === 40) { imgs.push(await shot(x, got, `${what}-calm`), await shot(x, want, `${what}-exact`)); } calm(null); x.tick(); x.tick(); }
      book.calm = calm;
    };
    const x = await window.LAB.open(l); x.until('盖章'); x.exact = (c) => x.book.scene('pass', x.book.ms.pass, c); await go(x, '等盖章'); x.film.press(); x.until('回到票夹'); x.exact = (c) => x.book.shot({ ...x.film.hand.pose(), clock: c }); await go(x, '等回票夹');
    return { res, imgs };
  }, look);
  R.res.forEach((r) => console.log(look, r.join(' '))); if (out) R.imgs.forEach(([n, b]) => fs.writeFileSync(`${out}/${look}-${n}.png`, Buffer.from(b, 'base64'))); console.log(k.errors.slice(0, 3).join('\n')); await k.end();
})().catch((e) => { console.error(look, e.message); process.exit(1); });
