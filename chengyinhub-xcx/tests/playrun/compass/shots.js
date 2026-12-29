'use strict'
// 出图：真 pages/play 页面 + 真 story-next（卡面照它自己的 look.js 画，走动照它自己的 move.wxs 走），和网页的图并排。写法照 ../base-look/shots.js。真机没有验。
// 正文末尾那格空位（#nextSeat）是另一组做的，这里临时补一个同样大的；原来「轻点」那一行出图时藏掉。
// 用法：node shots.js 目录 [主题]      四套 × 远、到了、没定位、罗盘、落进正文末尾，390×844 和 320×568，再加一组长出来、缩回去、飞下来的连拍
//       node shots.js --pair 目录 网页图目录   拼成 shots/*.jpg
const fs = require('node:fs'), path = require('node:path')
const SIZE = [[390, 844], [320, 568]], LOOKS = ['stardust', 'paper', 'survival', 'cyber']
const launch = () => require('playwright').chromium.launch()
const NAMES = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '第四格', '第五格', '第六格', '第七格', '第八格']
const TEXT = ['明早八点，搬东西的车就到。', '你只要做一件事：天亮以前，把架子上的东西送走。', '阿蓬说它也能帮忙。它挑了最轻的那把伞。', '架子上的东西都挂着签。', '只有最里头那一件，没有。']

/** 跑在浏览器里：把 move.wxs 接到画出来的节点上 */
function wire(src) {
  const m = { exports: {} }; new Function('module', 'exports', src)(m, m.exports)
  const root = document.querySelector('.nc-root'), st = {}, own = { selectComponent: (s) => { const e = root.querySelector(s); return e && { setStyle: (o) => Object.entries(o).forEach(([k, v]) => e.style.setProperty(k, v)) } }, requestAnimationFrame: (f) => requestAnimationFrame(f) }
  window.GO = (p) => m.exports.go(p, null, own, { getState: () => st }); window.REST = () => !st.on
}
async function take(out, only) {
  const ms = (n) => new Promise((r) => setTimeout(r, n))
  const { visit, legs } = require('../story-page/screens.js'), draw = require('../story-page/film-draw.js'), { component } = require('../story-page/mount.js')
  const { icoVars } = require(path.join(draw.X, 'pages/play/utils/story-sky.js')), REPO = path.join(draw.X, '..'), CMP = path.join(draw.X, 'pages/playrun/components/story-next')
  fs.mkdirSync(out, { recursive: true })
  const br = await launch(), L = draw.load(draw.PLAY), wxs = fs.readFileSync(path.join(CMP, 'move.wxs'), 'utf8')
  const bundle = ['skins/table.js', 'core/look.js', 'skins/row.js', 'components/story-next/look.js'].map((f) => `M[${JSON.stringify(path.basename(f) === 'look.js' && f.startsWith('core') ? 'core' : path.basename(f))}]=(module,exports,require)=>{${fs.readFileSync(path.join(draw.X, 'pages/playrun', f), 'utf8')}};`).join('\n')
  const using = Object.values(L.using).filter((q) => fs.existsSync(q + '.wxss')), stage = path.join(draw.X, 'pages/playrun/components/run-stage/index')
  const css = (draw.BASE + draw.style([...new Set([stage].concat(Object.values(draw.load(stage).using).filter((q) => fs.existsSync(q + '.wxss')), using))])).replace(/ image(?=[ ,{])/g, ' img')
  for (const style of LOOKS) {
    if (only && only !== style) continue
    const w = await visit({ style, body: (d) => { d.nodes.forEach((n, i) => { n.name = NAMES[i]; n.lat = 31.2 + i / 500; n.lng = 121.4 + i / 700; n.address = '样例' }); d.chapters.forEach((c) => { c.name = '最后一夜' }) } }, [])
    try {
      await legs(w, ['start', 'open', 'points', 'map', 'gate']); await ms(5000)
      const p = w.page
      for (const [W, H] of SIZE) {
        const win = global.wx.getWindowInfo; global.wx.getWindowInfo = () => Object.assign({}, win(), { windowWidth: W, windowHeight: H, screenWidth: W, screenHeight: H })
        const pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage()
        await pg.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.pathname === '/__shot') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.pathname === '/__font') { const fp = path.join(REPO, 'assets/xfer-20261208/audit-system/wenkai-sub.woff2'); return fs.existsSync(fp) ? r.fulfill({ path: fp }) : r.fulfill({ status: 204, body: '' }); } const f = [path.join(draw.X, decodeURIComponent(u.pathname)), path.join(REPO, 'assets/xfer-20261207/city', path.basename(u.pathname))].find((q) => fs.existsSync(q) && fs.statSync(q).isFile()); return f ? r.fulfill({ path: f }) : r.abort() })
        await pg.goto('http://shot/__shot'); await pg.addStyleTag({ content: css + '@font-face{font-family:CyWenKai;src:url(/__font)}' }); await pg.evaluate('(' + draw.browser + ')()')
        await pg.evaluate((src) => { const M = {}; const get = (n) => { const m = { exports: {} }; const k = /core\/look/.test(n) ? 'core' : n.split('/').pop(); M[k](m, m.exports, get); return m.exports }; new Function('M', src)(M); window.wx = { createOffscreenCanvas: (o) => { const c = document.createElement('canvas'); c.width = o.width; c.height = o.height; return c }, canvasToTempFilePath: (o) => o.canvas.toBlob((b) => o.success({ tempFilePath: URL.createObjectURL(b) })) }; window.LOOK = get('look.js') }, bundle)
        const cs = {}, base = Object.assign({}, p.data)
        const put = async (next, more) => {
          const d = Object.assign(p.data, base, { sky: false, skyIco: icoVars(p.data.lookClass), chEnter: '' }, more); d.dice = Object.assign({}, d.dice, { next, veil: false, mid: null, side: null, way: null, edge: { top: next.mode === 'open' ? next.y + 52 + (next.s === 'noloc' ? (W < 360 ? 116 : 108) : W < 360 ? 84 : 88) + 3 : next.y + 68, bottom: 150 } })
          const para = d.chapterParas.find((x) => x.kind === 'text'); d.chapterParas = TEXT.map((t, i) => Object.assign({}, para, { i, text: t, chars: null, in: true, drop: '', routeBefore: false, routeAfter: false }))
          if (!cs.c) { cs.c = component(L.using['story-next'], { show: true, look: style, pal: 'default', reduced: false, data: next }); cs.c.up() } else cs.c.setData({ data: next })
          await ms(50); cs.c.data.art = await pg.evaluate(([a, b, c]) => { const s = window.LOOK.size(b, c); return window.LOOK.art(a, 'default', s.w, s.h) }, [style, W, next.s === 'noloc'])
          const kid = (n) => (n.tag === 'story-next' ? cs.c : n.tag === 'run-stage' ? w.stage.c : n.tag === 'cy-icon' ? component(L.using['cy-icon'], { name: n.attrs.name, size: n.attrs.size }) : null)
          await pg.evaluate((v) => window.PATCH(v, {}), draw.tree(draw.PLAY, d, kid)); if (!cs.on) { cs.on = true; await pg.evaluate(`(${wire})(${JSON.stringify(wxs)})`) }
          await pg.evaluate(() => { const q = document.querySelector('.chfull__scroll'); let e = document.querySelector('#nextSeat'); if (!e) { e = document.createElement('div'); e.id = 'nextSeat'; e.style.cssText = 'margin:34px 0 40px 16px'; const ps = q.querySelectorAll('.chfull__para'); ps[ps.length - 1].parentNode.after(e) } })
          await pg.evaluate((g) => window.GO(g), cs.c.data.go)
        }
        const N = { id: 1, name: NAMES[0], s: 'far', min: 2, needle: 62, map: true, x: 16, y: 100, w: W, mode: 'dial', seat: null, top: 0, going: '', back: false, off: false }
        const snap = async (n) => { await pg.waitForFunction(() => window.REST()); await pg.waitForTimeout(450); await pg.screenshot({ path: path.join(out, `${style}-${W}-${n}.png`) }) }
        await put(N); await pg.waitForTimeout(300); const y = await pg.evaluate(() => document.querySelector('.compass__dial').getBoundingClientRect().top); N.y = y; await put(Object.assign({}, N)); await snap('dial')
        const films = async (tag, next, at) => { await put(next); for (const [i, wait] of at.entries()) { await pg.waitForTimeout(wait); await pg.screenshot({ path: path.join(out, `${style}-${W}-${tag}${i}.png`), clip: { x: 0, y: y - 16, width: W, height: tag === 'fly' ? H - y : 190 } }) } }
        if (W === 390) { await films('grow', Object.assign({}, N, { mode: 'open' }), [0, 0, 0, 900]); await films('back', Object.assign({}, N), [0, 0, 0, 900]) }
        await put(Object.assign({}, N, { mode: 'open' })); await snap('far')
        await put(Object.assign({}, N, { mode: 'open', s: 'near', min: 0, needle: null })); await pg.waitForTimeout(7000); await snap('near')
        for (const g of ['wait', 'late']) { await put(Object.assign({}, N, { mode: 'open', s: 'near', min: 0, needle: null, going: g })); await snap(g) }
        await put(Object.assign({}, N, { mode: 'open', s: 'noloc', min: 0, needle: null })); await snap('noloc')
        await put(Object.assign({}, N)); const h = W < 360 ? 84 : 88
        const seat = await pg.evaluate((k) => { const e = document.querySelector('#nextSeat'); document.querySelectorAll('.nxd').forEach((x) => { x.style.display = 'none' }); e.style.height = k + 'px'; const q = document.querySelector('.chfull__scroll'); q.scrollTop = 1e6; const r = e.getBoundingClientRect(); q.scrollTop -= Math.max(0, innerHeight * 0.62 - r.top); const s = e.getBoundingClientRect(); return { x: 16, y: s.top, s: q.scrollTop, max: q.scrollHeight - q.clientHeight } }, h)
        await pg.waitForTimeout(700); await put(Object.assign({}, N, { mode: 'end', seat })); await snap('end')
        global.wx.getWindowInfo = win; await pg.close(); console.log(style, W)
      }
    } catch (e) { console.error(style, e.stack) } finally { w.close() }
  }
  await br.close()
}
/** 网页那张长图里，第几格是哪一屏 */
const COLS = ['far', 'near', 'noloc', 'dial', 'end']
async function pair(dir, web) {
  const out = path.join(__dirname, 'shots'), br = await launch(); fs.mkdirSync(out, { recursive: true })
  const b64 = (f, t) => `data:image/${t};base64,${fs.readFileSync(f).toString('base64')}`
  for (const look of LOOKS) for (const [W] of SIZE) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 2 }), mine = COLS.map((n) => `<div>${n}<img style="width:${W}px;display:block" src="${b64(path.join(dir, `${look}-${W}-${n}.png`), 'png')}"></div>`).join('')
    await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px"><div>网页（已点头；街道格子后来说去掉）</div><img style="width:${(W + 8) * 5}px;display:block" src="${b64(path.join(web, `${look}-${W}.jpg`), 'jpeg')}"><div style="margin-top:10px">小程序</div><div style="display:flex;gap:8px">${mine}</div></div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(out, `${look}-${W}.jpg`), type: 'jpeg', quality: 72 }); await p.close()
  }
  for (const look of LOOKS) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 }), row = (t) => `<div style="display:flex;gap:8px;margin-top:8px">${[0, 1, 2, 3].map((i) => `<img style="width:390px" src="${b64(path.join(dir, `${look}-390-${t}${i}.png`), 'png')}">`).join('')}</div>`
    await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-block;padding:10px">网页<img style="width:1584px;display:block" src="${b64(path.join(web, look + '-morph.jpg'), 'jpeg')}">小程序：长出来 / 缩回去${row('grow')}${row('back')}</div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(out, `${look}-morph.jpg`), type: 'jpeg', quality: 75 }); await p.close()
  }
  await br.close()
}
const [mode, x, y] = process.argv.slice(2)
if (require.main === module) (mode === '--pair' ? pair(x, y) : take(path.resolve(mode), x)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
