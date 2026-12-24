'use strict'
// 截图：左（上）网页原型，右（下）小程序。小程序这边是真页面走出来的数据 + 真 index.wxml / index.wxss + 真 story-pic。
// 用法：node shots.js <原型 site 目录>。Skyline、真机字体验不到；页面背景层（画布、远端素材）在这里没有。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { chromium } = require('playwright')
const clock = { setTimeout, now: Date.now }   // kit 会把钟调快十倍，走完数据就调回来，不然截图等不对
const { page: layout, style } = require('./render.js'), { open, sleep, X } = require('../story-page/kit.js')
const SITE = path.resolve(process.argv[2] || ''), OUT = path.join(__dirname, 'shots'), DIR = path.join(X, 'pages/playrun/components/story-pic'), M7A = path.join(__dirname, '../m7-a')
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8'), { skin } = require(path.join(DIR, '../../skins/index.js'))
const LEAD = 240   // 正文短，图一进章就已经揭了一半（网页 64%、小程序 61%~65% 屏高）；要看从头揭，两边在图上方垫同样一段空
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, AT = [0.84, 0.75, 0.66, 0.57, 0.46]   // 框顶在屏高的几分之几：没揭、四分之一、一半、四分之三、揭满
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const TEXT = [['今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。', '你只要做一件事：天亮以前，把架子上的东西送走。\n阿蓬说它也能帮忙。它挑了最轻的那把伞。'], ['是个姑娘的声音，后面全是沙沙声。\n阿蓬把耳朵贴上去，一动不动。']]

// ---- 真页面走到「正文」和「再次进来的出发页」 ----
async function data(look, o = {}) {
  const go = async (user, done) => {
    const w = await open({ rolls: [15], look: { style: look.toUpperCase(), palette: 'DEFAULT' }, user, done }), send = w.app.sendRequest
    w.app.sendRequest = (r) => { const ok = r.success; send(r.url !== '/api/play/nodes' ? r : Object.assign({}, r, { success: (b) => { const c = b.data.chapters[0], n = b.data.nodes; c.cover = 'assets/sample/counter.jpg'; c.name = '最后一夜'; c.description = '架子上的东西，要在天亮以前送完。'; c.blocks = TEXT[0].map((content, i) => ({ type: 'text', key: 'a' + i, content })).concat(c.blocks.slice(1)); c.blocks.filter((x) => /^t/.test(x.key)).forEach((x) => { x.content = TEXT[1][0] })
      n[0].name = '没有签的那一件'; n[1].name = '洇开的两个字'; b.data.topicDesc = '失物招领处今晚关门，还剩一盘没人领的带子'; b.data.city = '白塔渡口'; ok(b) } })) }
    if (o.reduced) w.page.setData({ reducedMotion: true })
    w.page.loadData(true); await sleep(80); return w
  }
  const a = await go(); a.page.startStoryIntro(); await a.until(() => !a.page.data.storyIntro.show, '出发')
  await a.tap('run-duel'); await a.until(() => a.run.start, '掷'); if (!a.run.start.final) await a.tap('run-duel', 1); await a.tap('run-duel'); await a.tap('run-open'); await a.tap('run-points'); await a.until(() => a.run.stat, '分'); await a.tap('run-points'); await a.until(() => a.scene === 'story', '正文'); await sleep(60)
  const p = a.page; p._clearChapterEntrance(); p.setData({ chEnter: '', chShift: 0, chapterParas: p.data.chapterParas.map((x) => Object.assign({}, x, { in: true, chars: null })), 'chapterGate.show': false })
  if (o.fail) p.onStoryPic({ currentTarget: { dataset: { i: p.data.chapterParas.findIndex((x) => x.pic) } }, detail: { type: 'pic-fail', payload: { id: '701-cover' } } })
  const story = JSON.parse(JSON.stringify(p.data)); a.close(); if (o.only) return { story }
  const b = await go(a.user, a.done); await b.until(() => b.page.data.dice.back, '接着上次'); const brief = JSON.parse(JSON.stringify(b.page.data)); b.close()
  return { story, brief }
}

// 组件的浏览器替身借 m7-a/shots.js 的 boot，只把「自己搭一页」换成「用页面上那个空位」
const BOOT = (() => {
  const s = /function boot\([\s\S]*?\n}\n/.exec(fs.readFileSync(path.join(M7A, 'shots.js'), 'utf8'))[0], a = s.indexOf('  document.body.innerHTML = '), b = s.indexOf('  // 最小 WXML')
  if (a < 0 || b < a) throw new Error('m7-a 的 boot 变了')
  return '(' + s.slice(0, a) + "  const st = document.querySelector('.chfull__scroll'), host = document.getElementById('sp-cover');\n" + s.slice(b) + ')'
})()

;(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__me') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8><body>'); return } const f = path.join(SITE, path.normalize(u === '/' ? 'index.html' : u)); fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; r.end(); return } r.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); r.end(b) }) })
  await new Promise((k) => srv.listen(0, '127.0.0.1', k))
  const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), files = {}, cell = {}, log = []
  fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).forEach((f) => { files[f] = read(f) }); files['skin.js'] = 'module.exports = { skin: () => window.SKIN }'
  const code = { files, rt: fs.readFileSync(path.join(M7A, 'runtime.js'), 'utf8'), css: '', wxml: read('index.wxml'), wxs: read('reveal.wxs') }, CSS = style() + read('index.wxss')

  async function mini(look, d, at, key, reduced) {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await c.newPage(); p.on('pageerror', (e) => log.push(key + ' 报错 ' + e))
    await p.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); await p.goto(base + '/__me')
    await p.evaluate(([css, body, LEAD]) => { document.body.innerHTML = '<style>' + css + '\nhtml,body{margin:0;height:100%;overflow:hidden}.play{position:absolute;inset:0;height:844px}.chfull__scroll{overflow-y:scroll;scrollbar-width:none}img[data-fit=aspectFill]{object-fit:cover}img{max-width:none}.is-pic{margin-top:' + LEAD + 'px!important}</style>' + body }, [CSS, layout(d, at ? 'chfull' : 'st-intro'), LEAD])
    if (!at) { await p.waitForTimeout(700); cell[key] = await p.screenshot(); await c.close(); return }
    const pic = d.chapterParas.find((x) => x.pic)
    if (pic) { await p.evaluate((s) => { window.SKIN = s }, skin(look, 'default')); await p.evaluate(BOOT + '(' + JSON.stringify({ ...code, state: { show: true, look, pal: 'default', reduced: !!reduced, data: pic.pic }, bg: '' }) + ')') }
    for (let i = 0; i < at.length; i += 1) {
      const r = await p.evaluate(async (v) => { const st = document.querySelector('.chfull__scroll'), h = document.querySelector('.dice-cover, .hero'), y = () => h.getBoundingClientRect().top - st.getBoundingClientRect().top; const to = st.scrollTop + y() - v * st.clientHeight; for (let k = 0; k < 6; k += 1) { st.scrollTop += (to - st.scrollTop) * 0.5; await new Promise(requestAnimationFrame) } st.scrollTop = to; await new Promise((f) => setTimeout(f, 160)); const pl = document.querySelector('.sp__pl'), sl = document.querySelectorAll('.sp__sl'); return { y: +(y() / st.clientHeight).toFixed(2), 盖层: pl ? pl.style.transform : sl.length ? [...sl].map((e) => +(e.style.transform.replace(/[^\d.]/g, '') || 1)).map((n) => n.toFixed(1)).join(' ') : '没有' } }, at[i])
      cell[key + i] = await p.screenshot(); log.push('小程序 ' + key + i + ' ' + JSON.stringify(r))
    }
    await c.close()
  }
  async function proto(look, o = {}) {
    const c = await br.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, reducedMotion: o.reduced ? 'reduce' : 'no-preference' }), p = await c.newPage(); if (o.fail) await p.route('**/assets/sample/counter.jpg', (r) => r.abort())
    await p.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort())
    await p.addInitScript(() => { const P = window.NATIVE = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop'); Object.defineProperty(Element.prototype, 'scrollTop', { configurable: true, get() { return P.get.call(this) }, set(v) { if (!this.matches('.rd')) P.set.call(this, v) } }) })   // 原型会自己滚一段给人看，截图时不让
    await p.goto(base + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.RP); await p.addStyleTag({ content: '#ph .rd .hero{margin-top:' + LEAD + 'px!important}' });
    await p.evaluate((l) => { try { RP.set(0, l, 'default') } catch (e) { /* 审阅栏 */ } try { RP.go('pic', '') } catch (e) { /* 审阅栏 */ } }, look); await p.waitForSelector('#ph .rd .hero')
    const box = await p.locator('#ph').boundingBox()
    await p.waitForTimeout(5500)
    await p.evaluate(async () => { const P = window.NATIVE, rd = document.querySelector('#ph .rd'), l = rd.querySelector('.lens'), y = () => l.getBoundingClientRect().top; P.set.call(rd, 0); let was = null; for (let i = 0, same = 0; i < 60 && same < 8; i += 1) { await new Promise((f) => setTimeout(f, 100)); same = y() === was ? same + 1 : 0; was = y() } if (l._p < 1) l._p = l._to = 0 })   // 等进场走完；进场时版面会动，揭开从头算
    for (let i = 0; i < (o.at || AT).length; i += 1) {
      const r = await p.evaluate(async (v) => { const P = window.NATIVE, rd = document.querySelector('#ph .rd'), h = rd.querySelector('.hero'), k = rd.getBoundingClientRect().height / rd.clientHeight, y = () => (h.getBoundingClientRect().top - rd.getBoundingClientRect().top) / k; P.set.call(rd, P.get.call(rd) + y() - v * rd.clientHeight); const to = Math.max(0, Math.min(1, (0.84 - v) / 0.36)); for (let i = 0; i < 40; i += 1) { await new Promise((f) => setTimeout(f, 100)); if (i > 5 && (h.querySelector('.lens')._p || 0) >= to - 0.006) break } return { y: +(y() / rd.clientHeight).toFixed(2), p: +(h.querySelector('.lens')._p || 0).toFixed(2) } }, (o.at || AT)[i])
      cell[(o.key || 'w') + look + i] = await p.screenshot({ clip: box }); log.push('网页 ' + (o.key || 'w') + look + i + ' ' + JSON.stringify(r))
    }
    if (!o.key) { await p.evaluate(() => { S.run = Object.assign({}, S.run, { start: { n: 15, total: 15, ok: true } }); openChapter(); showBrief() }); await p.waitForTimeout(1800); cell['wb' + look] = await p.screenshot({ clip: box }) }
    await c.close()
  }
  const made = {}; for (const l of LOOKS) made[l] = await data(l)   // 假服务器是一份全局状态，一个一个走
  const still = await data('paper', { only: 1, reduced: 1 }), bad = await data('paper', { only: 1, fail: 1 })
  global.setTimeout = clock.setTimeout; Date.now = clock.now
  const jobs = LOOKS.flatMap((l) => [() => proto(l), () => mini(l, made[l].story, AT, 'm' + l), () => mini(l, made[l].brief, null, 'mb' + l)]).concat([() => proto('paper', { key: 's', reduced: 1, at: [0.75] }), () => proto('paper', { key: 'f', fail: 1, at: [0.46] }), () => mini('paper', still.story, [0.75], 'mspaper', true), () => mini('paper', bad.story, [0.46], 'mfpaper')])
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()() }))
  async function sheet(name, rows, w) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 } }), img = (b) => `<img style="width:${w}px;height:${Math.round(w * 844 / 390)}px;object-fit:cover;object-position:top;display:block" src="data:image/png;base64,${b.toString('base64')}">`
    await p.setContent('<body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px">' + rows.map(([t, l]) => `<div style="margin:4px 0">${t}</div><div style="display:flex;gap:8px;margin-bottom:8px">${l.map((k) => img(cell[k])).join('')}</div>`).join('') + '</div>')
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); for (let q = 80; q > 30; q -= 8) { await p.locator('#a').screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: q }); if (fs.statSync(path.join(OUT, name)).size < 200 * 1024) break } await p.close()
  }
  let k = 0
  for (const l of LOOKS) await sheet(++k + '-揭开-' + CN[l] + '.jpg', [['网页　没揭 → 四分之一 → 一半 → 四分之三 → 揭满', AT.map((_, i) => 'w' + l + i)], ['小程序　同样五个位置', AT.map((_, i) => 'm' + l + i)]], 220)
  await sheet('5-揭到一半-四主题.jpg', [['每组左网页右小程序：星尘、纸本、末世、城市', LOOKS.flatMap((l) => ['w' + l + 2, 'm' + l + 2])]], 220)
  await sheet('6-出发页-四主题.jpg', [['每组左网页右小程序：星尘、纸本、末世、城市', LOOKS.flatMap((l) => ['wb' + l, 'mb' + l])]], 220)
  await sheet('7-减弱动态和加载失败.jpg', [['左网页右小程序：减弱动态、图加载失败', ['spaper0', 'mspaper0', 'fpaper0', 'mfpaper0']]], 260)
  await br.close(); srv.close(); console.log(log.join('\n')); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
