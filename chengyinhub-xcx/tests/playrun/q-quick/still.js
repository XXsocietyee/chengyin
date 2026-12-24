#!/usr/bin/env node
'use strict';
// 减弱动态：手指落下 100 毫秒，屏上那一块明暗变没变。浏览器里逐像素比：node tests/playrun/q-quick/still.js [小程序目录]
const zlib = require('zlib'), { launch } = require('../../../scripts/dice-shot/browser.js'), { page } = require('./page.js'), { LOOKS } = require('./hands.js');
const root = process.argv[2] ? require('path').resolve(process.argv[2]) : undefined;
// PNG（8 位，不隔行）→ 像素
function png(b) {
  let p = 8, w, h, n, z = []; while (p < b.length) { const l = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + l); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = d[9] === 6 ? 4 : 3; } else if (t === 'IDAT') z.push(d); p += 12 + l; }
  const s = zlib.inflateSync(Buffer.concat(z)), L = w * n, o = Buffer.alloc(L * h);
  for (let y = 0, i = 0; y < h; y += 1) { const f = s[i++]; for (let x = 0; x < L; x += 1, i += 1) { const a = x >= n ? o[y * L + x - n] : 0, u = y ? o[(y - 1) * L + x] : 0, c = x >= n && y ? o[(y - 1) * L + x - n] : 0, q = a + u - c, P = Math.abs(q - a), Q = Math.abs(q - u), R = Math.abs(q - c); o[y * L + x] = s[i] + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? (P <= Q && P <= R ? a : Q <= R ? u : c) : 0); } }
  return { w, h, n, o };
}
const diff = (a, b) => { const A = png(a), B = png(b); let k = 0, top = 0; for (let i = 0; i < A.o.length; i += A.n) { const d = Math.max(Math.abs(A.o[i] - B.o[i]), Math.abs(A.o[i + 1] - B.o[i + 1]), Math.abs(A.o[i + 2] - B.o[i + 2])); if (d > 6) k += 1; if (d > top) top = d; } return [k, top]; };
(async () => {
  const b = await launch(), jobs = Object.keys(LOOKS).flatMap((name) => LOOKS[name].map((look) => [name, look])), out = [];
  const one = async ([name, look]) => {
    const q = await page(b, { root, name, look, reduced: true }); await q.p.waitForTimeout(3500);
    const at = await q.p.evaluate((n) => { const L = [...document.querySelectorAll('.qs__kid [aria-label]')].map((e) => [e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter((x) => x[1].height > 8), pick = (re) => L.find((x) => re.test(x[0])), hit = (n === 'spell' ? [pick(/第 1 个空/), pick(/放进空里/)] : n === 'match' ? [pick(/第 1 行/), pick(/^(?!第)/)] : n === 'order' ? [pick(/第 1 条/), pick(/捋/)] : [L[0]]).filter(Boolean); return hit.map(([t, r]) => [t, r.left + r.width / 2, r.top + r.height / 2]); }, name);
    for (const [t, x, y] of at) {
      const a = await q.p.screenshot(), a2 = await q.p.screenshot(); await q.down(x, y); await q.p.waitForTimeout(100); const c = await q.p.screenshot(); await q.up(); await q.p.waitForTimeout(700);
      const idle = diff(a, a2), hit = diff(a2, c); out.push(`${name} ${look} ${t.slice(0, 12)}：变了 ${hit[0]} 个像素，最多 ${hit[1]}（没按时 ${idle[0]}）${hit[0] > idle[0] + 60 ? '' : '  ← 没反应'}`);
    }
    await q.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(jobs.shift()); })); await b.close(); console.log(out.sort().join('\n'));
})();
