'use strict'
// 场景里每个会动的部件（骰子、对掷、地、恢复球、分点、每种题……）收成那台手机的样子再演一遍，和不收的比：
// 该画的 WebGL 画布一块不少、都真的画了、报错没有、没有整片黑或一个颜色、画面差不多。谁以后接上新画布、再硬要别的功能，这条就红。
// 用法：node parts.js 部件目录名 [外观，逗号隔开] [场景，逗号隔开]。场景不写就取 demo.js 里头两个
const path = require('path'), X = path.join(__dirname, '../../chengyinhub-xcx'), HAVE = require('./have.js')
const { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), { SITE, launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js'))
const [name, looks = 'stardust,cyber,paper,survival', want] = process.argv.slice(2)
/** 每块 WebGL 画布画了几次、有没有变成退路；随机数固定，两遍才比得了 */
const COUNT = () => {
  const G = WebGLRenderingContext.prototype, seen = (window.DREW = new Map()), get = HTMLCanvasElement.prototype.getContext
  ;['drawArrays', 'drawElements'].forEach((k) => { const f = G[k]; G[k] = function (...a) { seen.set(this, (seen.get(this) || 0) + 1); return f.apply(this, a) } })
  HTMLCanvasElement.prototype.getContext = function (t, o) { return get.call(this, t, /webgl/.test(t) ? Object.assign({}, o, { preserveDrawingBuffer: true }) : o) }
  let s = 7; Math.random = () => { s = s * 48271 % 2147483647; return s / 2147483647 }
}
const LOOK = async (b64) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), c = new OffscreenCanvas(130, 281), x = c.getContext('2d'); x.drawImage(im, 0, 0, 130, 281); const d = x.getImageData(0, 0, 130, 281).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(Math.round((d[i] + d[i + 1] + d[i + 2]) / 3)); return v }
;(async () => {
  let { html } = buildPage(path.join(X, 'pages/playrun/components', name), true)
  html = html.replace("env: { USER_DATA_PATH", () => "getFileSystemManager: () => new Proxy({}, { get: () => (q) => { if (q && q.fail) setTimeout(() => q.fail({ errMsg: 'fail' }), 0) } }), downloadFile: (o) => { setTimeout(() => o.fail && o.fail({ errMsg: 'fail' }), 0); return { abort() {}, onProgressUpdate() {} } }, getStorageInfoSync: () => ({ keys: [], currentSize: 0, limitSize: 10240 }), env: { USER_DATA_PATH")   // 截图工具没有的接口：当成本机什么都没存、图下不来
  const b = await launch(), out = {}, bad = []
  const kinds = ['full', 'phone', 'bare'], each = async (f) => { if (process.env.SLOW) for (const k of kinds) await f(k); else await Promise.all(kinds.map(f)) }   // 特别慢的一样一样来
  await each(async (kind) => {
    const P = await openPage(b, { w: 390, h: 844, scale: 1, mounts: { '/page.html': html, '/fs': '/' } }), pg = P.page, warn = []
    pg.on('console', (m) => { if (m.type() === 'warning' && /画不出|没有|缺/.test(m.text())) warn.push(m.text()) })
    await pg.addInitScript(COUNT); await pg.addInitScript(HAVE.patch(kind)); await pg.goto(SITE + '/page.html')
    const eye = await pg.context().newPage(), scenes = want ? want.split(',') : (await pg.evaluate(() => window.SHOT.scenes)).slice(0, 2)
    for (const scene of scenes) for (const look of looks.split(',')) {
      const k = scene + '·' + look, info = await pg.evaluate((s) => window.SHOT.info(s), scene); let err = ''
      try {
        await pg.evaluate((o) => { window.DREW.clear(); return window.SHOT.open(o) }, { scene, look, pal: 'default', w: 390, h: 844 })
        for (let i = 0; i < info.steps.length; i++) if (!info.steps[i].shot) await pg.evaluate((n) => window.SHOT.step(n), i)
        await pg.evaluate((t) => window.SHOT.to(t), Math.min(2500, Math.max(600, ...info.at)))
      } catch (e) { err = e.message.slice(0, 200) }
      const v = await eye.evaluate(LOOK, (await pg.screenshot()).toString('base64')), rep = await pg.evaluate(() => [[...window.DREW.values()].filter((n) => n > 0).length, window.ASKED, window.SHOT.report().errors])
      ;(out[k] = out[k] || {})[kind] = { v, drew: rep[0], asked: rep[1], err: err || String(rep[2].filter((x) => !/微信单边最多|Skyline 不认/.test(x))[0] || ''), warn: warn.splice(0) }
    }
    await P.close()
  })
  for (const [k, o] of Object.entries(out)) for (const kind of ['phone', 'bare']) {
    const a = o.full, c = o[kind], avg = c.v.reduce((s, n) => s + n, 0) / c.v.length, dev = Math.sqrt(c.v.reduce((s, n) => s + (n - avg) ** 2, 0) / c.v.length), far = c.v.reduce((s, n, i) => s + Math.abs(n - a.v[i]), 0) / c.v.length, no = []
    if (c.err && c.err !== a.err) no.push('报错 ' + c.err); if (c.warn.length > a.warn.length) no.push('退回 ' + c.warn[0]); if (c.drew !== a.drew) no.push(`画了 ${c.drew} 块，本来 ${a.drew} 块`)
    if (Math.max(...c.v) < 12) no.push('整片黑'); else if (dev < 0.8) no.push('整片一个颜色'); if (far > 4) no.push('画面差了 ' + far.toFixed(1))
    if (a.err && kind === 'phone') no.push('这一幕本来就没走完，等于没查：' + a.err.slice(0, 120))
    if (no.length) bad.push(`${k} ${kind}：${no.join('，')}`)
  }
  const ask = new Set(); let gl = 0; Object.values(out).forEach((o) => { gl = Math.max(gl, o.full.drew); o.phone.asked.forEach((x) => ask.add(x)) })
  console.log(bad.length ? '不过' : '过', name, Object.keys(out).length + ' 幕', 'WebGL 画布 ' + gl, '问过没有的：' + ([...ask].join(' ') || '无'), bad.slice(0, 5).join('；'))
  await b.close(); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('不过', name, e.message.slice(0, 300)); process.exit(1) })
