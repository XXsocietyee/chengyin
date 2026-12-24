// 两处路线图（结局后 run-map、大地图上的静止图 route-still），改前改后同一毫秒各画一张。
// node map.js <改前的仓库根> <出图目录> <线上那几张远景的目录> <网页的 proto/run/site>；SIZES=390x844,320x568 LOOKS=cyber,stardust AT=1500,4620
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http'), NEW = path.resolve(__dirname, '..'), [OLD, OUT, FAR, WEB] = process.argv.slice(2).map((p) => path.resolve(p))
const { url } = require('../chengyinhub-xcx/pages/playrun/components/scene-pic/scene.js'), list = (k, d) => (process.env[k] || d).split(','), PAL = process.env.PAL || 'default'
const names = ['旧书摊', '桥头', '没有名字的小巷子', '灯塔', '渡口', '雨棚', '天台', '钟楼'], GEO = [[.001, .001], [.0021, .0019], [.003, .0009], [.0043, .0014], [.0051, .0027], [.0046, .0041], [.006, .005], [.0074, .0044]]
;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const from = { old: OLD, new: NEW, far: FAR, web: WEB }
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url).split('/'); fs.readFile(path.join(from[u[1]] || '/none', ...u.slice(2)), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(q.url) ? 'text/html' : /js$/.test(q.url) ? 'text/javascript' : 'application/octet-stream' }); r.end(e ? '' : d) }) }).listen(0); await new Promise((ok) => srv.on('listening', ok))
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), base = 'http://127.0.0.1:' + srv.address().port, errs = []
  const one = async (side, look, size) => {
    const [w, h] = size.split('x').map(Number), p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => errs.push(`${side} ${look} ${e.message}`)); p.on('console', (m) => /GL_INVALID|INVALID_|warn/.test(m.text() + m.type()) && !/GPU stall|willRead/.test(m.text()) && errs.push(`${side} ${look} ${m.text()}`)); await p.goto(`${base}/${side}/artifacts-map/page.html`)
    const got = await p.evaluate(async ({ side, look, w, h, far, names, GEO, at, tiny, PAL }) => {
      const X = `/${side}/chengyinhub-xcx/pages/playkit/`, out = {}, F = far ? await image(far) : null, stops = names.map((name, i) => ({ name, lat: GEO[i][0], lng: GEO[i][1] })), any = (a, c) => { const q = document.createElement('canvas'); q.width = Math.round(a); q.height = Math.round(c); return q }
      { const c = any(w * 2, h * 2); load(X + 'utils/route-still.js').drawRoute(c.getContext('2d'), { w, h, dpr: 2, look, pal: PAL, stops: stops.map((s, i) => ({ name: s.name, state: i < 3 ? 'done' : i === 3 ? 'next' : 'todo' })), bg: F, make: any }); out['静止'] = c.toDataURL('image/png') }
      const c = document.getElementById('c'); c.width = w * 1.5; c.height = h * 1.5; const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: false, preserveDrawingBuffer: true }), sheets = {}
      for (const k of ['walkr', 'walkf', 'walkb', 'cheer']) { const im = await image(`/web/pet/${k}.webp`); if (!im) continue; const q = any(im.width * .75, im.height * .75); q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); q.w = q.width / 8; sheets[k] = Promise.resolve(q); sheets[k].w = q.w }
      const film = await load(X + 'components/run-map/film.js').open({ gl, sw: w, sh: h, look, stops, map: null, far: far ? [Promise.resolve(F), image(tiny)] : null, dim: load(X + 'utils/far.js').dimOf(look, PAL), sheets, cell: (k) => (sheets[k].w > 360 ? { w: 420, h: 420 } : { w: 360, h: 381 }), pics: stops.map((s, i) => image(`/web/assets/sample/s${i + 1}.jpg`)), make: any, alive: () => true, wait: (ms) => new Promise((r) => setTimeout(() => r(null), ms)), rest: () => new Promise((r) => setTimeout(() => r(true))) })
      for (const t of at) { film.frame(t, t); out[t] = c.toDataURL('image/png') } const e = gl.getError(); if (e) throw new Error('显卡 ' + e); film.off(); return out
    }, { side, look, w, h, far: ['stardust', 'cyber'].includes(look) ? '/far/' + url(look, PAL, 'far').split('/').pop() : '', tiny: `/${side}/chengyinhub-xcx/pages/playrun/components/scene-pic/bag/${look}-${PAL}.jpg`, names, GEO, at: list('AT', '1500,4620').map(Number), PAL })
    for (const k in got) fs.writeFileSync(`${OUT}/${look}-${w}-${k}-${side}.png`, Buffer.from(got[k].split(',')[1], 'base64')); await p.close()
  }
  const jobs = []; for (const s of list('SIZES', '390x844,320x568')) for (const l of list('LOOKS', 'stardust,paper,survival,cyber')) for (const side of ['old', 'new']) jobs.push([side, l, s])
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await one(...jobs.shift()) })); await b.close(); srv.close(); console.log(errs.length ? [...new Set(errs)].join('\n').slice(0, 2500) : '没有报错')
})().catch((e) => { console.error(e); process.exit(1) })
