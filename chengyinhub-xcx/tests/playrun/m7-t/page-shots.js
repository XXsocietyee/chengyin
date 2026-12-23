'use strict'
// 截图：左网页原型同一步，右小程序的文字按钮路。小程序这边是真页面走出来的数据 + 真 index.wxml / dice-plain.wxml / index.wxss + 真 cy-btn、提示条。
// 这是整张故事页，看按钮和顶栏、正文怎么摆；shots.js 是逐个状态的小台子。用法：node page-shots.js <原型 site 目录>。Skyline、真机字体验不到；页面背景层（画布、远端素材）在这里没有。
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), Module = require('node:module')
const { chromium } = require('playwright')
const clock = { setTimeout, now: Date.now }   // kit 会把钟调快十倍，走完数据就调回来
const { open, sleep, X } = require('../story-page/kit.js')
const SITE = path.resolve(process.argv[2] || ''), OUT = path.join(__dirname, 'shots')
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }

// 排版借 m7-i/render.js，补上它留空的三样：include、cy-btn、提示条（连图标）
const R = (() => {
  const f = path.join(__dirname, '../m7-i/render.js'), m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f))
  let s = fs.readFileSync(f, 'utf8'); const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error('m7-i/render.js 变了：' + a); s = s.replace(a, () => b) }
  swap("if (n.tag === 'wxs' || n.tag === 'include') return ''", `if (n.tag === 'wxs') return ''
  if (n.tag === 'include') return html(parse(read(path.join(PLAY, n.attrs.src))), d, L)
  if (REAL[n.tag]) { const p = {}; Object.entries(n.attrs).forEach(([k, v]) => { p[k.replace(/-(\\w)/g, (_, c) => c.toUpperCase())] = val(v, d) }); p._v = p.disabled ? 'disabled' : p.variant; const slot = html(n.kids, d, L); return '<div data-tag="' + n.tag + '">' + html(parse(read(path.join(X, REAL[n.tag] + '.wxml'))), p, L).replace(/<div data-tag="slot"[^>]*><\\/div>/, () => slot) + '</div>' }`)
  swap('const px = (s)', "const REAL = { 'cy-btn': 'components/cy/btn/index', 'cy-offline-banner': 'components/cy/offline-banner/index', 'cy-icon': 'components/cy/icon/index' }\nconst px = (s)")
  swap("css(path.join(PLAY, 'index.wxss')))", "css(path.join(PLAY, 'index.wxss')) + Object.keys(REAL).map((k) => css(path.join(X, REAL[k] + '.wxss')).replace(/:host/g, '[data-tag=' + k + ']')).join(''))")
  m._compile(s, f); return m.exports
})()

const dead = () => { const p = Promise.reject(new Error('分包没下来')); p.catch(() => {}); return p }
const TEXT = ['今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。', '是个姑娘的声音，后面全是沙沙声。\n阿蓬把耳朵贴上去，一动不动。']
/** 真页面按着按钮走一遍，每一步留一份页面数据 */
async function data(look, o = {}) {
  let off = !!o.off
  const w = await open({ pack: dead(), rolls: o.rolls || [15, 19, 18], net: () => off, look: { style: look.toUpperCase(), palette: 'DEFAULT' }, ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '车开走的时候，天刚亮。' }] } }), send = w.app.sendRequest, out = {}, D = () => w.page.data.dice
  w.app.sendRequest = (r) => { const ok = r.success; send(r.url !== '/api/play/nodes' ? r : Object.assign({}, r, { success: (b) => { b.data.chapters.forEach((c) => c.blocks.forEach((x) => { if (x.type === 'text') x.content = TEXT[/^t/.test(x.key) ? 1 : 0] })); ok(b) } })) }
  const snap = async (k) => { await sleep(60); const p = w.page; p._clearChapterEntrance(); p.setData({ chEnter: '', chShift: 0, chapterParas: p.data.chapterParas.map((x) => Object.assign({}, x, { in: true, chars: null })), 'chapterGate.show': false }); out[k] = JSON.parse(JSON.stringify(p.data)) }
  const names = () => [].concat(...(D().plain || []).map((b) => b.btns.map((x) => x.t))), state = () => w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
  const press = async (t) => { await w.until(() => names().includes(t) && !D().wait, t); const b = D().plain.findIndex((x) => x.btns.some((y) => y.t === t)); w.page.onPlainTap({ currentTarget: { dataset: { b, i: D().plain[b].btns.findIndex((y) => y.t === t) } } }); await sleep(10); await w.until(() => !D().wait, t) }
  await w.enter(); await w.until(() => names().length, '按钮'); if (o.off) { await snap('net'); w.close(); return out }
  await snap('start'); await press('掷'); await snap('points'); await press('就这样分')
  while (state().canRoll !== 'mid') { if (names().includes('恢复')) await press('恢复'); await w.stop() }
  await snap('mid'); await press('掷'); if (names().includes('认了')) { await snap('ask'); await press('认了') } else await snap('side')
  while (state().canRoll !== 'end') { if (names().includes('恢复')) { if (!out.zero) await snap('zero'); await press('恢复') } else await w.stop() }
  await snap('end'); await press('掷'); if (names().includes('认了')) await press('认了'); await w.until(() => w.page.data.chapter.ending && (D().plain || []).some((b) => b.k === 'card'), '结局'); await snap('fin'); w.close(); return out
}

;(async () => {
  const made = {}; for (const l of LOOKS) made[l] = await data(l)   // 假服务器是一份全局状态，一个一个走
  const lose = await data('paper', { rolls: [15, 6, 6] }), net = await data('stardust', { off: true }); Object.assign(made.paper, { ask: lose.ask }); made.stardust.net = net.net
  global.setTimeout = clock.setTimeout; Date.now = clock.now
  fs.mkdirSync(OUT, { recursive: true })
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(SITE, path.normalize(u === '/' ? 'index.html' : u)); fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; r.end(); return } r.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); r.end(b) }) })
  await new Promise((k) => srv.listen(0, '127.0.0.1', k))
  const base = 'http://127.0.0.1:' + srv.address().port, br = await chromium.launch(), cell = {}, log = [], CSS = R.style()
  const local = (p) => p.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort())

  async function mini(look, k) {
    const d = made[look][k], p = await br.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => log.push(k + ' 报错 ' + e)); await local(p)
    const root = R.page(d, 'chfull'), lost = d.dice.lost ? R.page(d, 'dice-lost') : ''
    await p.setContent('<style>' + CSS + '\nhtml,body{margin:0;height:100%;overflow:hidden}.play{position:absolute;inset:0;height:844px}.chfull__scroll{overflow-y:scroll;scrollbar-width:none}img{max-width:none}</style>' + root.replace(/<\/div>$/, () => lost.replace(/^<div[^>]*>/, '')))
    const y = await p.evaluate(() => { const st = document.querySelector('.chfull__scroll'), all = [...document.querySelectorAll('.dplain')], b = all.find((e) => e.querySelector('.btn')) || all[all.length - 1]; st.scrollTop += b.getBoundingClientRect().bottom - 640; const r = b.getBoundingClientRect(), t = b.querySelector('.btn'); return { 块: [Math.round(r.top), Math.round(r.bottom)], 按钮高: t && Math.round(t.getBoundingClientRect().height), 字: b.innerText.replace(/\n+/g, ' / ') } })
    await p.waitForTimeout(300); cell['m' + look + k] = await p.screenshot(); log.push(CN[look] + ' ' + k + ' ' + JSON.stringify(y)); await p.close()
  }
  async function proto(look, k) {
    const p = await br.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 }); await local(p)
    await p.goto(base + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.RP)
    await p.evaluate(([l, s]) => { try { RP.set(0, l, 'default') } catch (e) { /* 审阅栏 */ } try { RP.go(s, '') } catch (e) { /* 审阅栏 */ } }, [look, k]); await p.waitForTimeout(6500)
    cell['w' + look + k] = await p.screenshot({ clip: await p.locator('#ph').boundingBox() }); await p.close()
  }
  const PAIR = ['start', 'mid', 'end', 'fin'], jobs = LOOKS.flatMap((l) => PAIR.flatMap((k) => [() => proto(l, k), () => mini(l, k)])).concat([['stardust', 'net'], ['stardust', 'points'], ['paper', 'ask'], ['survival', 'zero'], ['cyber', 'side']].map(([l, k]) => () => mini(l, k)))
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()() }))
  async function sheet(name, title, keys, w) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 } }), img = (b) => `<img style="width:${w}px;height:${Math.round(w * 844 / 390)}px;object-fit:cover;object-position:top;display:block" src="data:image/png;base64,${b.toString('base64')}">`
    await p.setContent(`<body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px">${title}<div style="display:flex;gap:8px;margin-top:6px">${keys.map((k) => img(cell[k])).join('')}</div></div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); for (let q = 84; q > 30; q -= 6) { await p.locator('#a').screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: q }); if (fs.statSync(path.join(OUT, name)).size < 100 * 1024) break } await p.close()
  }
  let i = 0
  for (const l of LOOKS) await sheet('整页-' + ++i + '-' + CN[l] + '.jpg', CN[l] + '　每组左网页右小程序：开局、路上、结尾、走完', PAIR.flatMap((k) => ['w' + l + k, 'm' + l + k]), 200)
  await sheet('整页-5-其余几步.jpg', '小程序：断网进来（星尘）、分点（星尘）、要不要重掷（纸本）、归零（末世）、支线（城市）', ['mstardustnet', 'mstardustpoints', 'mpaperask', 'msurvivalzero', 'mcyberside'], 240)
  await br.close(); srv.close(); console.log(log.join('\n')); fs.readdirSync(OUT).filter((f) => f.startsWith('整页')).forEach((f) => console.log(f, fs.statSync(path.join(OUT, f)).size)); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
