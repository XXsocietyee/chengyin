'use strict'
// 对照图：左网页，右小程序。node shots.js <原型 site 目录> [只出哪张: page fall ground]
// 小程序这边：真页面走出来的数据 + 真 index.wxml / index.wxss + 真 proto-world 画的底；Skyline 那一格是照 story-veil/model.js 的数摆的，不是真机。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http')
const { chromium } = require('playwright')
const clock = { setTimeout, now: Date.now }
const { page: layout, style } = require('../m7-i/render.js'), { open, sleep, X } = require('../story-page/kit.js')
const { bundle } = require('../../../scripts/dice-shot/bundle.js'), { buildPage } = require('../../../scripts/dice-shot/page.js'), { back } = require('../m5-0/back.js')
const F = require(path.join(X, 'pages/play/utils/page-fall.js')), V = require(path.join(X, 'pages/playrun/components/story-veil/model.js')), E = require(path.join(X, 'pages/playrun/story/page-edges.js')), B = require(path.join(X, 'pages/play/utils/dice-bar.js')), shadeOf = (ink, top) => { const m = B.depth(ink, top); return m.a ? B.gradient(m) : '' }
const WXS = (() => { const module = { exports: {} }; new Function('module', 'Date', fs.readFileSync(path.join(X, 'pages/play/utils/page-fall.wxs'), 'utf8'))(module, Date); return module.exports })()
const SITE = path.resolve(process.argv[2] || ''), ONLY = process.argv.slice(3), OUT = path.join(__dirname, 'shots'), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const city = (pal) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(X, '../assets/xfer-20261207/city/city-' + pal + '-0.jpg')).toString('base64')
const want = (k) => !ONLY.length || ONLY.includes(k)

async function data(look, pal) {
  const w = await open({ rolls: [15], look: { style: look.toUpperCase(), palette: pal.toUpperCase() }, body: (d) => { d.chapters[0].name = '最后一夜'; d.chapters[0].blocks[0].content = '今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。'; d.nodes[0].name = '没有签的那一件'; d.chapters[0].blocks.splice(1, 0, ...['你只要做一件事：天亮以前，把架子上的东西送走。', '阿蓬说它也能帮忙。它挑了最轻的那把伞。', '架子最底下压着一盘带子，标签掉了。', '它把耳朵贴上去，一动不动。', '是个姑娘的声音，后面全是沙沙声。', '你把录音机的音量拧到最大。', '她在说一条河。', '说到一半，带子到头了。', '窗外的灯一盏一盏灭了。', '阿蓬打了个哈欠。', '还剩三个小时。'].map((content, i) => ({ type: 'text', key: 'x' + i, content }))) } })
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '掷'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '正文'); await sleep(60)
  const p = w.page; p._clearChapterEntrance(); p.setData({ chEnter: '', chShift: 0, chapterParas: p.data.chapterParas.map((x) => Object.assign({}, x, { in: true, chars: null })), 'chapterGate.show': false, 'dice.rise': false })
  const d = JSON.parse(JSON.stringify(p.data)); w.close(); return d
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__me') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta charset=utf-8><body>'); return } const f = path.join(SITE, path.normalize(u === '/' ? 'index.html' : u)); fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; r.end(); return } r.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); r.end(b) }) })
  await new Promise((k) => srv.listen(0, '127.0.0.1', k))
  const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), cell = {}, log = [], CSS = style()
  const local = async (o) => { const c = await br.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => log.push('报错 ' + String(e).slice(0, 160))); await p.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); return p }

  async function web(look, pal, step, key, at) {
    const p = await local({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 }); await p.goto(base + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.RP)
    await p.evaluate(([l, c, s]) => { while (GAMES.length < 5) GAMES.push(GAMES[0]); try { RP.set(0, l, c) } catch (e) { /* 审阅栏 */ } try { RP.go(...s) } catch (e) { /* 审阅栏 */ } setInterval(() => { if (S && S.world) { S.world.flashAt = 1e9; S.world.strobe = [] } }, 50) }, [look, pal, step]); await p.waitForTimeout(step[0] === 'pic' ? 11000 : 7000); if (step[0] === 'pic' && at === undefined) { await p.evaluate(() => { const f = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop').set; f.call(document.querySelector('#ph .rd'), 190) }); await p.waitForTimeout(2500) }
    const box = await p.locator('#ph').boundingBox(), snap = async (k) => { cell[k] = await p.screenshot({ clip: box }) }
    if (at === undefined) { await snap(key); log.push('网页 ' + key + ' ' + JSON.stringify(await p.evaluate(() => { const rd = document.querySelector('#ph .rd'), K = STAGE.skin(PLAY3.groundOf()); return { rt: rd && rd.style.getPropertyValue('--rt'), rb: rd && rd.style.getPropertyValue('--rb'), low: K.low.map(Math.round), top: K.top.map(Math.round), 影: (document.querySelector('#ph .st-shade') || { style: {} }).style.backgroundImage } }))) } else {
      await p.evaluate((v) => STAGE.tip(SCR, v, v, 1e9), at); await p.waitForTimeout(300); await snap(key)
    }
    await p.context().close()
  }
  const backOf = (p, look, pal) => (look === 'cyber' ? city(pal) : p.evaluate(([src, look, pal]) => { window.wx = { createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }) }; (0, eval)(src); const c = document.createElement('canvas'); c.width = 390; c.height = 844; const x = c.getContext('2d'), w = WORLD.create({ style: look.toUpperCase(), palette: pal.toUpperCase() }, 390, 844, {}); WORLD.backdrop(w, x); WORLD.draw(w, x, Date.now(), true); const d = x.getImageData(0, 46, 390, 59).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k += 1) s[k] += d[i + k]; window.TOP = [s.map((v) => v / (d.length / 4)), w.C.ink]; const m = x.getImageData(0, 169, 390, 253).data, z = [0, 0, 0]; for (let i = 0; i < m.length; i += 4) for (let k = 0; k < 3; k += 1) z[k] += m[i + k]; window.MID = `rgb(${z.map((v) => Math.round(v / (m.length / 4))).join(',')})`; return c.toDataURL('image/jpeg', 0.9) }, [bundle(path.join(X, 'pages/play/utils/proto-world.js'), 'WORLD'), look, pal]))

  async function mini(look, pal, d, key, o = {}) {
    const p = await local({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await p.goto(base + '/__me')
    const bg = await backOf(p, look, pal), D = Object.assign({}, d, look === 'cyber' ? { lookCity: bg, lookCityVideo: '' } : { worldBg: bg })
    const put = async (more) => { await p.evaluate(([css, body]) => { document.body.innerHTML = '<style>' + css + '\nhtml,body{margin:0;height:100%;overflow:hidden}.play{position:absolute;inset:0;height:844px}.chfull__scroll{overflow-y:scroll;scrollbar-width:none}img[data-fit=aspectFill]{object-fit:cover}img{max-width:none}</style>' + body }, [CSS, layout(Object.assign({}, D, { dice: Object.assign({}, D.dice, more) }), 'chfull')]); await p.waitForTimeout(250) }
    await put({ edge: null })
    const r = await p.evaluate(() => ['.chfull', '.fx-story__compass', '.theme-story-hud', '.fx-story__acts'].map((s) => { const b = document.querySelector(s); if (!b) return null; const q = b.getBoundingClientRect(); return { top: q.top, bottom: q.bottom, width: q.width, height: q.height } }))
    const e = E.edges({ page: r[0], tops: r.slice(1), bottoms: [{ top: 698, bottom: 724, width: 26, height: 26 }], pill: true })   // 宠物在总控里，这一格没有它，位置照网页
    await put({ edge: o.sky ? null : { top: e.top, bottom: e.bottom } });
    if (o.sky) await p.evaluate(() => { const s = document.querySelector('.chfull__scroll'); s.style.webkitMaskImage = s.style.maskImage = 'none' });   // Skyline 的渐变遮罩不生效
    if (o.sky && o.at === undefined) await p.evaluate(([b, url, tone]) => { const v = document.createElement('div'); v.style.cssText = 'position:absolute;inset:0;overflow:hidden;z-index:3'; v.innerHTML = b.map((q) => `<div style="position:absolute;left:0;right:0;overflow:hidden;top:${q.y}px;height:${q.h}px;opacity:${q.o};background:${tone}"><div style="position:absolute;left:-32px;width:454px;top:${-32 - q.y}px;height:908px;background:url(${url});background-size:100% 100%"></div></div>`).join(''); document.querySelector('.chfull').append(v) }, [V.bands(e, 844), D.worldBg || '', V.toneOf(look, pal)]); log.push('小程序 ' + key + ' ' + JSON.stringify({ top: e.top, bottom: e.bottom }))
    await p.evaluate((n) => { document.querySelector('.chfull__scroll').scrollTop = n }, o.scroll || 0)
    if (o.at !== undefined) await p.evaluate(([css, veil]) => { const s = document.querySelector('.chfull__stage'); s.style.transformOrigin = '50% 100%'; Object.entries(css).forEach(([k, v]) => s.style.setProperty(k, v)); if (veil) { const v = document.createElement('div'); v.style.cssText = 'position:absolute;inset:0;overflow:hidden;z-index:3'; v.innerHTML = veil; s.append(v) } }, o.sky ? sky(look, pal, o.at, await p.evaluate(() => window.MID)) : [WXS.style(look, o.at, 844, F.lens(844).hz, F.lens(844).f), ''])
    await p.waitForTimeout(150); cell[key] = await p.screenshot(); await p.context().close()
  }
  function sky(look, pal, q, mid) {   // Skyline：只有倒和淡出，字没掉的那部分由 story-veil 盖
    const s = WXS.style(look, q, 844, F.lens(844).hz, F.lens(844).f), tone = mid || V.toneOf(look, pal), css = { transform: s.transform, opacity: s.opacity }
    if (look === 'cyber') return [css, Array.from({ length: V.BARS }, (_, i) => `<div style="position:absolute;left:0;right:0;top:${844 * i / 11}px;height:${844 / 11 + 0.5}px;background:${tone};transform-origin:50% 100%;transform:scaleY(${V.slat(q, i)})"></div>`).join('')]
    const H = 844; return [css, `<div style="position:absolute;left:0;right:0;top:0;transform:translateY(${(V.melt(q) - 2.2) * H}px)"><div style="height:${1.6 * H + 1}px;background:${tone}"></div><div style='height:${0.6 * H - 1}px;background-image:${V.wave(tone).replace(/'/g, '%27')};background-size:100% 100%'></div></div>`]
  }
  async function ground(look, pal, key) {
    const { html } = buildPage(path.join(X, 'pages/playrun/components/run-ground'), true), f = path.join(require('node:os').tmpdir(), 'm7s-' + key + '.html'); fs.writeFileSync(f, html)
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), p = await c.newPage(); await p.route('http://shot.local/**', (r) => { const u = decodeURIComponent(new URL(r.request().url()).pathname); if (u === '/page.html') return r.fulfill({ contentType: 'text/html', body: html }); const q = u.replace(/^\/fs/, ''); return fs.existsSync(q) ? r.fulfill({ path: q }) : r.abort() }); fs.unlinkSync(f)
    await p.goto('http://shot.local/page.html'); await p.evaluate(back(look, pal)); await p.evaluate(([l, c2]) => SHOT.open({ scene: [l, c2, 'duel', 0.3].join('-'), look: l, pal: c2, pet: 'peng', w: 390, h: 844 }), [look, pal]); await p.evaluate(() => SHOT.to(1500)); await p.evaluate(() => BACK(document.getElementById('phone')))
    if (look !== 'cyber') { await backOf(p, look, pal); const [top, ink] = await p.evaluate(() => TOP), css = shadeOf(ink, top); log.push('小程序 影 ' + key + ' ' + top.map(Math.round) + ' ' + css); if (css) await p.evaluate((s) => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:0;right:0;top:0;height:190px;' + s; document.getElementById('phone').firstChild.append(e) }, css) }
    await p.waitForTimeout(200); cell[key] = await p.locator('#phone').screenshot(); await c.close()
  }

  const jobs = [], D = {}, LOOKS = ['stardust', 'paper', 'survival', 'cyber'], G = [['survival', 'default'], ['survival', 'yellow'], ['survival', 'blue'], ['cyber', 'red']]
  if (want('page') || want('fall')) for (const l of LOOKS) D[l] = await data(l, 'default')
  global.setTimeout = clock.setTimeout; Date.now = clock.now
  if (want('page')) { LOOKS.forEach((l) => jobs.push(() => web(l, 'default', ['pic', ''], 'w' + l), () => mini(l, 'default', D[l], 'm' + l, { scroll: 215 }))); jobs.push(() => mini('survival', 'default', D.survival, 'spsurvival', { scroll: 215, sky: 1 })) }
  if (want('fall')) ['survival', 'cyber'].forEach((l) => jobs.push(() => web(l, 'default', ['pic', ''], 'wf' + l, 0.42), () => mini(l, 'default', D[l], 'mf' + l, { at: 0.42 }), () => mini(l, 'default', D[l], 'sf' + l, { at: 0.42, sky: 1 })))
  if (want('ground')) G.forEach(([l, c]) => jobs.push(() => web(l, c, ['start', '18'], 'wg' + l + c), () => ground(l, c, 'mg' + l + c)))
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const j = jobs.shift(); try { await j() } catch (e) { log.push('没出来 ' + String(e).slice(0, 300)) } } }))
  async function sheet(name, title, keys, w) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 } }), img = (k) => (cell[k] ? `<img style="width:${w}px;display:block" src="data:image/png;base64,${cell[k].toString('base64')}">` : '<i>没有</i>')
    await p.setContent('<body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px"><div style="margin:4px 0">' + title + '</div><div style="display:flex;gap:8px">' + keys.map(img).join('') + '</div></div>'); await p.waitForFunction(() => [...document.images].every((i) => i.complete))
    for (let q = 82; q > 30; q -= 8) { await p.locator('#a').screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: q }); if (fs.statSync(path.join(OUT, name)).size < 100 * 1024) break } await p.close()
  }
  if (want('page')) await sheet('1-正文页-底图和两头.jpg', '每组左网页右小程序：星尘、纸本、末世、城市；最右一格是末世的 Skyline（按数摆的，不是真机）', LOOKS.flatMap((l) => ['w' + l, 'm' + l]).concat('spsurvival'), 215)
  if (want('fall')) await sheet('2-倒到四成.jpg', '末世、城市，每组：网页、小程序 WebView、小程序 Skyline（按数摆的，不是真机）', ['survival', 'cyber'].flatMap((l) => ['wf' + l, 'mf' + l, 'sf' + l]), 260)
  if (want('ground')) await sheet('3-掷骰的地面.jpg', '每组左网页右小程序：末世默认、末世黄、末世蓝、城市红', G.flatMap(([l, c]) => ['wg' + l + c, 'mg' + l + c]), 230)
  await br.close(); srv.close(); console.log(log.join('\n')); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
