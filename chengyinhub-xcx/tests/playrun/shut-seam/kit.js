'use strict'
// 护照合上回票夹：从点下去到票停稳，每 20 毫秒取一格。票以外的地方不许黑下去（扣上封面那一下灯只暗到平常的六成以上），也不许一下子亮起来；最后一格和盖在真票夹上的那张图是同一格。
// 真的护照在无头浏览器里走，时间是假的。四套分两份文件跑（一份装四套在 CI 上超过 240 秒）。   SHUT_XCX=别的那份 chengyinhub-xcx 就能拿老代码跑
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
let chromium = null; try { chromium = require('playwright').chromium } catch (e) { /* 没装就跳过 */ }
const X = path.resolve(process.env.SHUT_XCX || path.join(__dirname, '../../..')), { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), T = require(path.join(X, 'subpackagePass/run-passport/times.js')).home, { sample } = require('../passport-samples.js')
const COVER = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(X, 'images/home-route-city-placeholder.jpg')).toString('base64')
/** 左右两张：左红右蓝，和 subpackagePass/enter/sides.js 剪出来的一样大小 */
const near = () => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 134; c.height = 711; x.fillStyle = '#f00'; x.fillRect(0, 0, 20, 711); x.fillStyle = '#00f'; x.fillRect(114, 0, 20, 711); return c.toDataURL('image/png') }
/** 两条边上平均多亮（票从底下升上来走过的那一竖条不算）；同一格里左右露没露 */
const look = async ([b64, more]) => {
  const pix = async (src) => { const im = await createImageBitmap(await (await fetch(src)).blob()), c = new OffscreenCanvas(195, 422), x = c.getContext('2d'); x.drawImage(im, 0, 0, 195, 422); return x.getImageData(0, 0, 195, 422).data }, d = await pix('data:image/png;base64,' + b64), lum = (i) => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11
  let s = 0, n = 0; for (let y = 0; y < 422; y += 1) for (let q = 0; q < 195; q += 1) if (y < 90 || q < 20 || q > 174) { s += lum((y * 195 + q) * 4); n += 1 }
  let off = -1; if (more) { const e = await pix(more); off = 0; for (let i = 0; i < d.length; i += 4) off += Math.abs(d[i] - e[i]) + Math.abs(d[i + 1] - e[i + 1]) + Math.abs(d[i + 2] - e[i + 2]); off /= d.length * .75 }
  const p = (200 * 195 + 3) * 4, r = (200 * 195 + 191) * 4; return { v: s / n, left: d[p] - d[p + 2], right: d[r + 2] - d[r], off }
}
module.exports = (looks) => test(`合上回票夹：中间不黑、不跳，左右两张跟着浮出来（${looks.join('、')}）`, { skip: chromium ? false : '没有 playwright' }, async (t) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), html = path.join(os.tmpdir(), `shut-${process.pid}.html`); t.after(async () => { await b.close(); fs.rmSync(html, { force: true }) })
  const read = fs.readFileSync; fs.readFileSync = (f, ...o) => { const v = read(f, ...o); return /back-guard[\\/]index\.wxml$/.test(String(f)) ? String(v).replace('<page-container', '<view') : v }   // 返回守卫用的 page-container 截图工具没有，它不画东西
  try { fs.writeFileSync(html, buildPage(path.join(__dirname, 'page'), true).html) } finally { fs.readFileSync = read }
  await Promise.all(looks.map((o) => t.test(o, async () => {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.route(/^https?:/, (r) => (/shut\.html/.test(r.request().url()) ? r.fulfill({ path: html, contentType: 'text/html; charset=utf-8' }) : r.abort()))
    await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, q) { return g.call(this, k, /webgl/.test(k) ? { ...q, preserveDrawingBuffer: true } : q) } })
    await p.goto('https://web/shut.html'); await p.evaluate((l) => window.SHOT.open({ scene: '合上', look: l, w: 390, h: 844 }), o)
    let now = 0; const go = async (ms) => { now += ms; await p.evaluate((x) => window.SHOT.to(x), now) }, at = () => p.evaluate(() => window.SHUT.at()), shot = async (more) => p.evaluate(look, [(await p.screenshot()).toString('base64'), more])
    await p.evaluate((q) => window.SHUT.begin(q), { near: await p.evaluate(near), data: { seen: true, trips: [sample('没拍').trip], ticket: { image: COVER, title: '样例路线', sub: '城市定向', tag: '已通关', go: '查看记录' } } })
    for (let i = 0; !(await at()).ready; i += 1) { assert.ok(i < 200, '护照没备好 ' + errs.join()); await go(50) }
    await go(300); const desk = await shot(); await p.evaluate(() => window.SHUT.shut()); const rows = []
    for (;;) { const { at: a } = await at(); if (a.i && a.t >= T.ms || rows.length > 200) break; await go(20); rows.push({ t: Math.round(a.t), ...await shot() }) }
    assert.ok(rows.length > 85, '取的格数不对 ' + rows.length); const end = rows[rows.length - 1], low = Math.min(desk.v, end.v) * .8, away = T.wait - 40, say = rows.map((r) => `${r.t}:${r.v.toFixed(0)}`).join(' ')   // away 以前书还在桌上扣上那一拍，跟护照停着时的灯比
    if (process.env.SHUT_SAY) console.log(o, '平常', desk.v.toFixed(1), say)
    rows.forEach((r, i) => { assert.ok(r.v >= (r.t < away ? desk.v * .6 : low), `${r.t} 毫秒只剩 ${r.v.toFixed(1)}，平常 ${desk.v.toFixed(1)}，停稳 ${end.v.toFixed(1)}\n${say}`); if (i) assert.ok(Math.abs(r.v - rows[i - 1].v) <= 6, `${r.t} 毫秒跳了 ${(r.v - rows[i - 1].v).toFixed(1)}\n${say}`) })
    const mid = rows.find((r) => r.t >= (T.rise[0] + T.rise[1]) / 2); assert.ok(end.left > 150 && end.right > 150, '左右两张没出来'); assert.ok(mid.left > 30 && mid.left < end.left - 20, '票还在往上走，左右两张就该浮出来一半了'); assert.equal(rows.filter((r) => r.t >= T.gone + 20 && Math.abs(r.left - end.left) > 2).length, 0)
    const pic = await p.evaluate(() => window.SHUT.pic()); assert.ok(pic, '没有把最后一格画成图交给票夹'); await p.addStyleTag({ content: '.rp__wallet,.rp__btn,.rp__head,.rp__back{display:none!important}' }).catch(() => {})
    const { off } = await shot(pic); assert.ok(off < 3, `最后一格和交给票夹的那张差 ${off.toFixed(1)}`); assert.deepEqual(errs, []); await p.close()
  })))
})
