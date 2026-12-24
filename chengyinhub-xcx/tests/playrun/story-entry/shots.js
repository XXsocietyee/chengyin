'use strict'
// 出图：真 pages/play 的 wxml、wxss 在浏览器里画，正文最后那一格空位改前改后。写法照 ../compass/shots.js。浏览器画的，Skyline 和真机没有验。
// 用法：W=390 node shots.js 目录 [主题]（320 的另跑一遍）；改前的：NAME=改前，在旧代码的检出里跑这一份。拼图：node shots.js --pair 改前目录 改后目录 放哪
const fs = require('node:fs'), path = require('node:path')
const ALL = [[390, 844], [320, 568]], SIZE = ALL.filter((x) => !process.env.W || x[0] === +process.env.W)
const raw = fs.readFileSync; fs.readFileSync = (p, ...a) => { const t = raw(p, ...a); return typeof t === 'string' && /film-draw\.js$/.test(String(p)) ? t.replace('* 390 / 750', '* ' + SIZE[0][0] + ' / 750') : t }   // 画图那份的 rpx 写死按 390 算：一个宽一个进程，按自己的宽
const LOOKS = ['stardust', 'paper', 'survival', 'cyber']
const launch = () => require('playwright').chromium.launch()
const TOKENS = raw(path.join(__dirname, '../../../style/tokens.wxss'), 'utf8').replace(/([\d.]+)rpx/g, (_, v) => v * SIZE[0][0] / 750 + 'px').replace(/\bpage\b/g, ':root')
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
  const OLD = process.env.NAME === '改前', { visit, legs } = require('../story-page/screens.js'), draw = require('../story-page/film-draw.js'), { component } = require('../story-page/mount.js')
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
        await pg.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.pathname === '/__shot') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.pathname === '/__font') return r.fulfill({ path: path.join(REPO, 'assets/xfer-20261208/audit-system/wenkai-sub.woff2') }); const f = [path.join(draw.X, decodeURIComponent(u.pathname)), path.join(REPO, 'assets/xfer-20261207/city', path.basename(u.pathname))].find((q) => fs.existsSync(q) && fs.statSync(q).isFile()); return f ? r.fulfill({ path: f }) : r.abort() })
        await pg.goto('http://shot/__shot'); await pg.addStyleTag({ content: TOKENS + css + '@font-face{font-family:CyWenKai;src:url(/__font)}' }); await pg.evaluate('(' + draw.browser + ')()')
        await pg.evaluate((src) => { const M = {}; const get = (n) => { const m = { exports: {} }; const k = /core\/look/.test(n) ? 'core' : n.split('/').pop(); M[k](m, m.exports, get); return m.exports }; new Function('M', src)(M); window.wx = { createOffscreenCanvas: (o) => { const c = document.createElement('canvas'); c.width = o.width; c.height = o.height; return c }, canvasToTempFilePath: (o) => o.canvas.toBlob((b) => o.success({ tempFilePath: URL.createObjectURL(b) })) }; window.LOOK = get('look.js') }, bundle)
        const cs = {}, base = Object.assign({}, p.data)
        // more：{ dice, paras 末尾接着的几段, data }；next 是罗盘卡，null 就不画
        const put = async (next, more = {}) => {
          const d = Object.assign(p.data, base, { sky: false, skyIco: icoVars(p.data.lookClass), chEnter: '', act: {}, paraLimit: 99, advancedPlay: Object.assign({}, base.advancedPlay, { show: false }) }, more.data); d.dice = Object.assign({}, base.dice, { next, veil: false, lock: false, mid: null, side: null, way: null, going: null, edge: { top: 180, bottom: 150 } }, more.dice)
          const para = base.chapterParas.find((x) => x.kind === 'text'); d.chapterParas = TEXT.map((t, i) => Object.assign({}, para, { i, text: t, chars: null, in: true, drop: '', routeBefore: false, routeAfter: false })).concat(more.paras || [])
          if (next) { if (!cs.c) { cs.c = component(L.using['story-next'], { show: true, look: style, pal: 'default', reduced: false, data: next }); cs.c.up() } else cs.c.setData({ data: next }); await ms(50); cs.c.data.art = await pg.evaluate(([a, b, c]) => { const q = window.LOOK.size(b, c); return window.LOOK.art(a, 'default', q.w, q.h) }, [style, W, next.s === 'noloc']) }
          const btn = (n, e) => { const v = (t) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(t || ''); return m ? new Function('d', 'with (d) { try { return ' + m[1] + ' } catch (x) { return "" } }')(e) : t || '' }, c = component(L.using['cy-btn'], { variant: v(n.attrs.variant), act: v(n.attrs.act) }); c.data._v = v(n.attrs.variant) || 'primary'; return c }
          const kid = (n, d2) => (n.tag === 'story-next' ? cs.c : n.tag === 'run-stage' ? w.stage.c : n.tag === 'cy-btn' ? btn(n, d2) : n.tag === 'story-side' && d.dice.way ? component(L.using['story-side'], { show: true, look: style, pal: 'default', data: d.dice.way }) : n.tag === 'cy-icon' ? component(L.using['cy-icon'], { name: n.attrs.name, size: n.attrs.size }) : null)
          await pg.evaluate((v) => window.PATCH(v, {}), draw.tree(draw.PLAY, d, kid)); if (next && !cs.on) { cs.on = true; await pg.evaluate(`(${wire})(${JSON.stringify(wxs)})`) }
          await pg.evaluate(() => document.querySelectorAll('[class*=components-cy-btn]').forEach((e) => { const l = e.querySelector('.btn__label'); if (l) [...e.childNodes].filter((n) => n !== l && !(n.classList && n.classList.contains('btn'))).forEach((n) => l.append(n)) }))   // 画图那份把按钮里的字放在按钮外面，挪进去
          if (next) await pg.evaluate((g) => window.GO(g), cs.c.data.go)
        }
        const snap = async (n) => { await pg.evaluate(() => { document.querySelector('.chfull__scroll').scrollTop = 1e6 }); await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(out, `${style}-${W}-${n}.png`) }) }
        const seat = (o) => ({ dice: Object.assign({ seat: Object.assign({ id: 9001, name: NAMES[0], addr: '样例路 12 号', h: 88, see: true, own: true, map: true, sign: '' }, o.seat) }, o.dice) }), going = (state) => ({ going: { id: '9001', state }, beat: 1 })
        const real = p.data.dice.seat; console.log(style, W, OLD ? '' : '真页面自己写的空位 ' + JSON.stringify(real) + ' seatH ' + p.data.dice.seatH)
        if (OLD) {
          await put(null, { paras: [{ i: 5, kind: 'gostart', nodeId: 9001, name: NAMES[0], addr: '样例路 12 号', far: '约 1.2 公里 · 步行 15 分钟', in: true }] }); await snap('起点')
          await put(null); await snap('没坐标')
          await put(null, { dice: { way: { stop: { id: 9002, name: NAMES[1], addr: '样例路 12 号', k: '下一站 · 第 2 站', where: true, map: '', obj: '', what: '', hold: false } } } }); await snap('第二站')
        } else {
          await put(null, seat({})); await snap('有坐标'); await put(null, seat({ dice: going('sent') })); await snap('按下'); await put(null, seat({ dice: going('wait') })); await snap('等'); await put(null, seat({ dice: going('late') })); await snap('再试')
          await put(null, seat({ seat: { map: false, addr: '' } })); await snap('没坐标'); await put(null, seat({ seat: { map: false, addr: '' }, dice: going('late') })); await snap('没坐标再试')
          const N = { id: 1, name: NAMES[0], s: 'near', min: 0, needle: null, map: true, x: 16, y: 100, w: W, mode: 'dial', seat: null, top: 0, going: '', back: false, off: false }, h = W < 360 ? 84 : 88, own = seat({ seat: { own: false, h } })
          await put(N, own); const at = await pg.evaluate(() => { const q = document.querySelector('.chfull__scroll'), e = document.querySelector('#nextSeat'); q.scrollTop = 1e6; const r = e.getBoundingClientRect(); return { x: r.left, w: r.width, h: r.height, y: r.top, s: q.scrollTop, max: q.scrollHeight - q.clientHeight } }); console.log('空位量出来', JSON.stringify(at))
          await put(Object.assign({}, N, { mode: 'end', top: at.s, seat: at }), own); await pg.waitForFunction(() => window.REST()); await pg.waitForTimeout(3000); await snap('罗盘卡')
        }
        global.wx.getWindowInfo = win; await pg.close(); console.log(style, W)
      }
    } catch (e) { console.error(style, e.stack) } finally { w.close() }
  }
  await br.close()
}
/** 一套主题一种宽一张：改前三格，改后七格 */
async function pair(old, now, out) {
  const br = await launch(); fs.mkdirSync(out, { recursive: true }); const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64')
  for (const look of LOOKS) for (const [W] of SIZE) {
    const p = await br.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: 1 }), cell = (dir, t, n) => `<div>${t} · ${n}<img style="width:${W}px;display:block" src="${b64(path.join(dir, `${look}-${W}-${n}.png`))}"></div>`
    await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif"><div id="a" style="display:inline-grid;grid-template-columns:repeat(5,auto);gap:8px;padding:10px">${['起点', '没坐标', '第二站'].map((n) => cell(old, '改前', n)).join('')}${['有坐标', '按下', '等', '再试', '没坐标', '没坐标再试', '罗盘卡'].map((n) => cell(now, '改后', n)).join('')}</div>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.locator('#a').screenshot({ path: path.join(out, `${look}-${W}.jpg`), type: 'jpeg', quality: 78 }); await p.close()
  }
  await br.close()
}
const [mode, x, y, z] = process.argv.slice(2)
if (require.main === module) (mode === '--pair' ? pair(x, y, z) : take(path.resolve(mode), x)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
