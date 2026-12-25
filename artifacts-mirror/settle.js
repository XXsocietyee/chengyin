// 护照停稳：一直动着（每格照原样画）和停稳后头 18 格，一格多久、和同一刻照原样画的差多少。node settle.js <仓库根> <外观,…> [出图目录]，SIZE=320x568 DPR=2
const fs = require('fs'), path = require('path'), [, , root, looks, out] = process.argv; process.env.ROOT = root; const { launch } = require('../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js')
;(async () => { const k = await launch(), size = (process.env.SIZE || '390x844').split('x').map(Number); if (out) fs.mkdirSync(out, { recursive: true })
  for (const look of looks.split(',')) { const { p } = await k.open({ look, name: '九站', dpr: +(process.env.DPR || 2), size })
    const r = await p.evaluate(async ({ save }) => {
      const g = gl, w = g.drawingBufferWidth, h = g.drawingBufferHeight, px = new Uint8Array(4), read = () => { const d = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, d); return d }, med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], R = {}, pics = [], c0 = 11200
      const time = (f) => { const t = performance.now(); f(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now() - t }, draw = (c) => book.scene('pass', 5600, c), N = 18
      const { STEPS = 1 } = load(DIR + 'calm.js'); for (let i = 0; i < STEPS + 3; i++) book.calm(() => draw(c0), c0); book.calm(null)
      const move = [], runs = Array.from({ length: N }, () => []); for (let q = 0; q < 5; q++) { for (let i = 0; i < 4; i++) move.push(time(() => draw(c0 - 80 + i * 16))); for (let i = 0; i < N; i++) runs[i].push(time(() => book.calm(() => draw(c0 + i * 16), c0 + i * 16))); book.calm(null) }
      R.动 = +med(move).toFixed(1); R.停 = runs.map((a) => +med(a).toFixed(1)); R.倍 = +(Math.max(...R.停) / R.动).toFixed(2)
      const got = []; for (let i = 0; i < N; i++) { book.calm(() => draw(c0 + i * 16), c0 + i * 16); got.push(read()) } book.calm(null)
      R.差 = got.map((a, i) => { draw(c0 + i * 16); const b = read(); let m = 0, n = 0; for (let j = 0; j < a.length; j++) if (j % 4 < 3) { const d = Math.abs(a[j] - b[j]); if (d > m) m = d; if (d > 2) n++ } return m + '/' + n })
      if (save) for (let t = -120; t <= 400; t += 40) { if (t < 0) draw(c0 + t); else for (let u = t - 40 + (t ? 16 : 40); u <= t + 8; u += 16) book.calm(() => draw(c0 + u), c0 + u); pics.push([t, document.querySelector('canvas').toDataURL('image/jpeg', .9)]) }
      R.错 = g.getError(); return { R, pics } }, { save: !!out })
    console.log(look, JSON.stringify(r.R)); for (const [t, u] of r.pics) fs.writeFileSync(path.join(out, `${look}-${size[0]}-${String(t + 120).padStart(3, '0')}.jpg`), Buffer.from(u.split(',')[1], 'base64')); await p.close() }
  await k.close(); if (k.errs.length) console.log([...new Set(k.errs)].join('\n').slice(0, 800)) })().catch((e) => { console.error(e); process.exit(1) })
