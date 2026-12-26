/* 纸本骰子上的 0～9：霞鹜文楷的笔画轮廓，一个字一条 [字宽, 轮廓]，一千个单位一个字高。x,y 是点，带 ~ 的不在线上（二次曲线的控制点），| 隔开两圈。
   LXGW WenKai, Copyright 2021-2026 LXGW, SIL Open Font License 1.1（https://openfontlicense.org）。取自原型已裁剪的那一份，只留十个数字，没有改形状。
   别的主题画不出字时也用它：自己填，不用二维画布，所以数字一定有。 */
/* 十条用 / 隔开，整串压过（core/inflate.js），第一次用才解。test/pair.test.js 拿压之前的指纹比 */
const {inflate} = require('../../../core/inflate.js');
const ZIP = 'XZcJkiytCka34gK4cWWGvf3Ra398kv2mGOqc0KxUEahuraaqYx7E0T9PPOTnaF0KiaPOFH5ngAtyxG0H2JyseEVujKQSqx2uptafI9ZkPl91A//hNgrLI86UrFjEV0yVIuK4FHnOAETdHrmxsRRqO8aX/nDNWiWfiFHlwdJ1f0DD/pmFPGKmi4Kx3RAK75GyJ38lkziPZBNff4wbR0zJy/dBTxnKkPcVK4pHciWujpiN5BG7FDiz1My0HemkxPoq/IkXRcUn3hChEPnk3kdmHhr9+QXjDmIFW7efvxpFWNPnk8MIO7pKf+x04bN4PieYSVIPPotEUtQEqgmXV0pVL1qsMyoaJJm4GiXtQkZcsl/xxi4bZ5x9S+QKV82UjySTOx+eGbeXGzMjmBFZ6RmIuyzGRFBIjrzEkiNiX1LIXXGZGeEVK0xpkr7QhZB0HmEjztxkDDvcA2yxbXgM11LHL0aPc71J1ybV5Z99/XCmASzSlBNkdlLsKwtEjJTU9Ag3OGv2SPqKXZtHmEf8qBkZI3j3FcsxdXKWnxXfgXD+rS8+It8AI955DxtimohUQ4a5A+3kWY/BhrtHKPVwy1dfHJBjdwtuA6C8Yp27D3u5lbhwOcYNzkzjmC9MSZK8wu4zVUyWiL5tEcqNFb5FoptkerxpvgfwnTfWJVbsO5d8dYQPq1MzombbL4wfTZJahxHEKSvCucTJtfjdyV/HGt77aPAxy+FdXj3mjKtd4G7ZVjSDbME5KPSCpeeLPZsjSUFs+SuU4qUPI5cd7+DCPfNBYrPlVhIkT13yFzK7X9EjONdeBufupD7pOzPy8j/q/qx4flTsHoVX7/jecgQpigbC+lrxe5dwPhrX0FF9S0VoWT6xnpn7yc1h4iuPIvdY+JCPFSjbmkVyxPmTvMR9P0Fr5XDS1jPTZAiDskKOiiyzhriIDNL6zbLWFQ7sqJTs1TjKc0RYV/ii8n5OCqWdcHQygNle5NkZD/mvNLHZCw7jd0rkkoHYhONuADX7T9bZMIo4Y0VEl917U1q8p9KSo7cfxQJEHxRSzREt0htDH+oMcK40kyovvTaztOMwEkRBobD8WfFaZi/7LZKfdFOguVwMxDGPYSO4tpmUsawEUf5BEfmJjlgbBKU9jG2xsaniI3rkKgXnX8tLInYeAw8oDmvbDhQRE+8VbFHlxcFILFa4c6kXlyFk+HLZI17L8+Q/nLpBVSPDjlQu5Gg9vja04XZjksoVDsFUkV+8VSZlEsv0CmO9mQkl1nyUYFwMxu/2bo8eqaAoGWlEPCGIox69qFls2vqTxMxdiayRGIk60v79rTBiEtOrdMvZJSjsdWWjuIVdX/K4R1m2i4gb+ZHfrsX9K1n0yxd55e3iZoJbO+xJwXd4KW5vZ4gbI7dWcDqd1ZFF8Ut/SJtpBQ9zD2V/QduPuQwR/NTNJSuBDH3ZNUTbxzmTf/5KKWncIygTnJNfC4kVzlja93cUsx6ur0SLh69JGhb1JGZfEb3bCqVlG6vq5I1kkkkdjSKrV79JHj70oSFIv6JBnnW0v8aqVyFHtHeAg8mrPrnIAUbTmHWseqZ0SwhX71yQ42o7APGypTs6u5OZ73Fwv6pJdvmYXtIINNdGOq70xVfyS+BiCJoguAmL+0NI5C5TASnZutJGBhSZ2Gs01vHo1Qi1UqB+RYuSXwh7xYQpSkeiKYxHWimur3jPpVqM5P6yeiSi2pBjCmJAirx1hO0lo9b9v/8lbAf2T+ySlwfOX2KY66MKNikJOcq6A5pG2nyM4+sGJuTIP9SMCjaPatKffzQRQz3qDP486feJQGoO33AbCd5tt0k6N7vUZH+C1fNoOSnbXofEt/WV+7V4NL/yR9MG3Gz7yoaZFYJs2AEztAo7FkOz7dshPUQa8tbYXkgHZFiPzj3k/TEOt08sPuKJ2ORD5XLWMaRnf79z8+nbUrRecP4F';
let LINES = null;
/* 轮廓变成一圈圈折线：两个控制点中间补一个线上的点，每段曲线切成 6 截 */
function lines() {
  if (LINES) return LINES;
  LINES = inflate(ZIP).split('/').map(s => s.split('|').map(c => {
    const p = [], raw = c.split(' ').map(t => { const [x, y] = t.split(','); return [+x, parseFloat(y), !t.endsWith('~')]; });
    raw.forEach((a, i) => { const b = raw[(i + 1) % raw.length]; p.push(a); if (!a[2] && !b[2]) p.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, true]); });
    while (!p[0][2]) p.push(p.shift());
    const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (!a[2]) continue; if (b[2]) { o.push([a[0], a[1]]); continue; } const c2 = p[(i + 2) % p.length]; for (let k = 0; k < 6; k++) { const u = k / 6, v = 1 - u; o.push([v * v * a[0] + 2 * u * v * b[0] + u * u * c2[0], v * v * a[1] + 2 * u * v * b[1] + u * u * c2[1]]); } }
    return o;
  }));
  return LINES;
}
const width = t => t.replace(/\D/g, '').length * .6;   // 十个字一样宽
/* 把一串数字填进 w×h 的格子，回每个点盖住了多少（0～1）。size 字高，sx 横着压多少，by 基线在第几行；fat 笔画往外描几个点 */
function fill(t, w, h, {size, sx, by, fat}) {
  t = t.replace(/\D/g, ''); const N = 4, W = w * N, H = h * N, k = size / 1000, segs = []; let x0 = w / 2 - width(t) * size * sx / 2;
  for (const c of t) { lines()[+c].forEach(o => o.forEach((a, i) => { const b = o[(i + 1) % o.length]; segs.push([(x0 + a[0] * k * sx) * N, (by - a[1] * k) * N, (x0 + b[0] * k * sx) * N, (by - b[1] * k) * N]); })); x0 += 600 * k * sx; }
  /* 一行只记盖住的几段 [起, 止, …]，往外描就是每段上下挪、左右放宽；原生 fill 整段涂，四个点一起数。没有 JIT 的手机上快好几倍，出来的数和逐点填一样 */
  const rows = [], r = fat * N, R = Math.ceil(r), sp = [], out = new Float32Array(w * h), ln = new Uint8Array(W), u = new Uint32Array(ln.buffer);
  for (const [ax, ay, bx, b2] of segs) for (let y = Math.max(0, Math.floor(Math.min(ay, b2)) - 1); y < H && y < Math.max(ay, b2); y++) { const Y = y + .5; if ((ay <= Y) !== (b2 <= Y)) (rows[y] || (rows[y] = [])).push([ax + (Y - ay) / (b2 - ay) * (bx - ax), ay < b2 ? 1 : -1]); }
  rows.forEach((xs, y) => { const o = rows[y] = []; xs.sort((a, b) => a[0] - b[0]); let n = 0; for (let i = 0; i < xs.length - 1; i++) { n += xs[i][1]; const a = Math.max(0, Math.round(xs[i][0])), b = Math.min(W, Math.round(xs[i + 1][0])); if (n && a < b) o.push(a, b); } });
  for (let d = -R; d <= R; d++) sp.push(d * d > r * r ? -1 : Math.floor(Math.sqrt(r * r - d * d) * sx));
  for (let q = 0; q < H; q++) {
    ln.fill(0);
    for (let d = -R; d <= R; d++) { const m = sp[d + R], o = rows[q - d]; if (m >= 0 && o) for (let i = 0; i < o.length; i += 2) ln.fill(1, Math.max(0, o[i] - m), o[i + 1] + m); }
    for (let c = 0; c < w; c++) out[(q >> 2) * w + c] += (Math.imul(u[c], 0x01010101) >>> 24) / 16;
  }
  return out;
}
module.exports = {fill, width};
