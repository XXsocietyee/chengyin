'use strict'
// 支线那一行按下去：左网页右小程序，原尺寸。用法：node shots.js <原型分支的检出目录>
const fs = require('node:fs'), http = require('node:http'), path = require('node:path')
const { open } = require('../m7-b/browser.js')
const site = path.join(path.resolve(process.argv[2]), 'proto/run/site'), F = (n) => path.join(site, 'assets/fonts', n)
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const serve = () => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(site, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(site) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r) }).listen(0, '127.0.0.1', () => ok(s)) })
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], H = 96, b64 = (b) => 'data:image/png;base64,' + b.toString('base64')
/** 截那一行：左右到屏边，上下各多一点 */
const cut = async (p, sel, box) => { const q = await p.locator(sel).first().boundingBox(), o = await p.locator(box).first().boundingBox(), y = q.y + q.height / 2 - H / 2; return b64(await p.screenshot({ clip: { x: o.x, y, width: 390, height: H } })) }

async function web(b, url, look) {
  const p = await b.browser.newPage({ viewport: { width: 1300, height: 920 } }); await p.goto(url); await p.waitForTimeout(1200)
  await p.evaluate((l) => { try { RP.set(0, l, 'default') } catch (_) { /* 看稿面板缺别的路线 */ } try { RP.go('side', '') } catch (_) { /* 同上 */ } }, look); await p.waitForTimeout(2200)
  const S = '.nx.ec-side:not(.ec)'; await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), S); await p.waitForTimeout(500)
  const up = await cut(p, S + ' .nx__t', '#ph'), q = await p.locator(S + ' .nx__t').boundingBox(); await p.mouse.move(q.x + 40, q.y + q.height / 2); await p.mouse.down(); await p.waitForTimeout(700)
  const t = await p.evaluate((s) => getComputedStyle(document.querySelector(s)).transform, S), down = await cut(p, S + ' .nx__t', '#ph'); await p.close(); return { up, down, t }
}
async function mine(b, look) {
  const p = b.page; await p.evaluate((l) => { const P = document.getElementById('page'); P.className = 'play look--' + l + ' look-palette--default look-dice'; P.innerHTML = '<div style="height:200px"></div><div id="h"></div>'; const d = window.load('pages/playrun/components/story-side/demo.js').states.idle; window.M = window.mount('story-side', document.getElementById('h'), Object.assign({}, d, { look: l })) }, look); await p.waitForTimeout(900)
  const up = await cut(p, '.sd__go', '#page'); await p.evaluate(() => document.querySelector('.sd__go').classList.add('is-down')); await p.waitForTimeout(150)
  const t = await p.evaluate(() => getComputedStyle(document.querySelector('.sd__go')).transform), down = await cut(p, '.sd__go', '#page'); return { up, down, t }
}
(async () => {
  const s = await serve(), url = 'http://127.0.0.1:' + s.address().port + '/'
  const all = await Promise.all(LOOKS.map(async (look) => { const b = await open({ font: F('mashan.woff2'), kai: F('wenkai-sub.woff2') }); const r = { look, w: await web(b, url, look), m: await mine(b, look) }; await b.browser.close(); return r }))
  all.forEach((r) => console.log(r.look, '网页', r.w.t, '小程序', r.m.t))
  const b = await open({ w: 1660, h: 500 }), p = await b.browser.newPage({ viewport: { width: 1660, height: 480 } })
  await p.setContent('<style>body{margin:0;padding:10px;background:#777;color:#fff;font:14px sans-serif}td{padding:2px 4px}img{display:block}</style><table><tr><td><td>网页<td>小程序<td>网页，按住<td>小程序，按住</tr>' + all.map((r) => '<tr><td>' + r.look + [r.w.up, r.m.up, r.w.down, r.m.down].map((x) => '<td><img src="' + x + '">').join('') + '</tr>').join('') + '</table>'); await p.waitForTimeout(200)
  fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'shots/支线-按下去.jpg'), await p.locator('table').screenshot({ type: 'jpeg', quality: 82 })); await b.browser.close(); s.close()
})()
