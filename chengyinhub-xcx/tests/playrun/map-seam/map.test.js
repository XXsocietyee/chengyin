'use strict'
// 结局后的路线图：点「收下纪念」0.1 秒内就动；走的时候、收拢的时候一次都不许解图、传图、编着色器、读回画布、开离屏画布。
// 真的总控、结局、路线图、护照在无头浏览器里连着走，时间是假的。late：点得早，底还没备好。
//   node --test tests/playrun/map-seam/map.test.js        MAP_XCX=别的那份 chengyinhub-xcx 就能拿老代码跑
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib')
let chromium = null; try { chromium = require('playwright').chromium } catch (e) { /* 没装就跳过 */ }
const X = path.resolve(process.env.MAP_XCX || path.join(__dirname, '../../..')), { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js'))
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i += 1) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0) } return ~c >>> 0 }
/** 一张纯色图 */
const png = (w, h) => { const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([n, b, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; const row = Buffer.alloc(1 + w * 3, 0x90); row[0] = 0; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), part('IEND', Buffer.alloc(0))]) }
const WIDE = png(3360, 1260), TALL = png(2880, 1524), PIC = png(400, 300)
const nodes = Array.from({ length: 8 }, (_, i) => ({ name: '第' + (i + 1) + '站的名字', done: true, doneAt: i + 1, latitude: .001 + i * .0009, longitude: .001 + (i % 3) * .0011, picUrl: '', imgUrl: i % 3 ? `https://web/pic${i}.jpg` : '' }))

test('路线图：点下去就动，动的时候什么都不备', { skip: chromium ? false : '没有 playwright' }, async (t) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), html = path.join(os.tmpdir(), `map-${process.pid}.html`); t.after(async () => { await b.close(); fs.rmSync(html, { force: true }) })
  fs.writeFileSync(html, buildPage(path.join(__dirname, 'page'), true).html)
  await Promise.all([['stardust', 4000], ['paper', 4000], ['survival', 4000], ['cyber', 4000], ['stardust', 200], ['cyber', 20]].map(([look, read]) => t.test(`${look}，结局读了 ${read} 毫秒才点`, async () => {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), errs = []; p.on('pageerror', (e) => errs.push(e.message))
    await p.route(/^https?:/, (r) => { const u = r.request().url(); if (/seam\.html/.test(u)) return r.fulfill({ path: html, contentType: 'text/html; charset=utf-8' }); const m = /\/peng\/(\w+)@/.exec(u); return m || /pic\d/.test(u) ? r.fulfill({ body: !m ? PIC : /idle|walkf|walkb/.test(m[1]) ? TALL : WIDE, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) : r.abort() })
    await p.addInitScript({ path: path.join(__dirname, 'count.js') }); await p.addInitScript(() => { const q = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...q, set(v) { if (/^https:/.test(v)) this.crossOrigin = 'anonymous'; q.set.call(this, v) } }) })
    await p.goto('https://web/seam.html'); await p.evaluate((o) => window.SHOT.open({ scene: '接缝', look: o, w: 390, h: 844 }), look)
    let now = 0; const go = async (ms) => { now += ms; await p.evaluate((x) => window.SHOT.to(x), now) }, st = () => p.evaluate(() => window.SEAM.state())
    await p.evaluate((o) => window.SEAM.begin(o), { info: { passport: { play: { topicName: '最后一件失物', nodes }, map: null, ticket: null } } }); await go(read)
    await p.evaluate(() => window.SEAM.take()); await go(100); let s = await st(); assert.equal(s.scene, 'map'); assert.equal(s.step, 'go', '点下去 100 毫秒了还没动'); assert.ok(!errs.length, errs.join())
    for (let i = 0; i < 160 && s.scene === 'map'; i += 1) { await go(50); s = await st() }
    assert.equal(s.scene, 'passport'); for (let i = 0; i < 200 && s.step; i += 1) { await go(50); s = await st() } assert.equal(s.step, '', '没收拢')
    const m = await p.evaluate(() => window.MOVED), g = {}; m.hits.forEach((h) => { const k = `${h.k} ${h.what} ← ${h.who}`; g[k] = (g[k] || 0) + 1 })
    assert.ok(m.still > 20, '计数没装上'); assert.equal(m.hits.length, 0, `动的时候做了 ${m.hits.length} 次：\n` + Object.entries(g).map(([k, n]) => n + ' 次 ' + k).join('\n')); assert.deepEqual(errs, []); await p.close()
  })))
})
