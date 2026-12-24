'use strict'
// 真故事页走出来的数据 + 真 wxml / wxss，摆进浏览器，量逐字出的字。
// 环境变量：STORY_FONT = lxgw-wenkai-webfont 解开的目录（没有就用机器上的字体）
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), cp = require('node:child_process')
const { page: layout, style } = require('../m7-i/render.js'), { open, X } = require('../story-page/kit.js')
const FONT = process.env.STORY_FONT || ''
const PALS = ['default', 'red', 'yellow', 'blue', 'white']
const TEXT = ['今晚是失物招领处的最后一夜。明早八点，搬东西的车就到。墙上的架子空了大半，只剩一排没人来认的旧东西，每一件上都系着一张手写的牌子。', '你在柜台后面找到一本登记簿，最后一页只写了一半：「如果有人来问那只箱子，请告诉她——我一直留着。」', '窗外的灯一盏一盏灭下去。你把登记簿翻回第一页，1987 年的墨水已经褪成了浅褐色，可那个名字还看得清。', '箱子就放在最里面的架子上，锁是开着的。']

/** 走到读故事那一刻的页面数据。dice 开没开掷骰 */
async function walk(look, pal, dice) {
  const w = await open({ topic: dice === false ? 9 : 1, dice: dice !== false, rolls: [15], look: { style: look.toUpperCase(), palette: pal.toUpperCase() }, body: (d) => { d.chapters[0].name = '最后一夜'; d.chapters[0].blocks.splice(0, 1, ...TEXT.map((t, i) => ({ type: 'text', key: 'x' + i, content: t }))) } })
  w.page.data.reducedMotion = false;
  let laid = null; const lay = w.page.setData   // 正文刚铺好、还没开始写的那一刻
  w.page.setData = function (q, cb) { const r = lay.call(this, q, cb); if (q.chapterParas && q.chapterParas.some((x) => x.ink)) laid = JSON.parse(JSON.stringify(q.chapterParas)); return r }
  await w.enter()
  if (dice !== false) { await w.tap('run-duel'); await w.until(() => w.run.start, '掷'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事') }
  await w.until(() => w.page.data.chapterParas.length && w.page.data.chapterFull, '正文铺好')
  const p = w.page; if (p._clearChapterEntrance) p._clearChapterEntrance()
  p.setData({ order: dice === false ? p.data.order : 'read', chEnter: '', chShift: 0, 'chapterGate.show': false, 'dice.rise': false, 'dice.veil': false })
  const d = JSON.parse(JSON.stringify(p.data)); w.close(); d.laid = laid; return d
}
/** 走一局放在另一个进程里：走完留下的定时器不算到用例头上 */
const data = (look, pal, dice) => new Promise((ok, no) => {
  const f = path.join(os.tmpdir(), ['story-paper', process.pid, look, pal, dice].join('-') + '.json')
  cp.execFile(process.execPath, [__filename, look, pal, dice === false ? 'plain' : 'dice', f], { timeout: 90000 }, (e, out, err) => { if (!fs.existsSync(f)) return no(e || new Error('没走到故事：' + err)); const d = JSON.parse(fs.readFileSync(f, 'utf8')); fs.unlinkSync(f); return ok(d) })
})
const settled = (d) => Object.assign({}, d, { chapterParas: d.chapterParas.map((x) => Object.assign({}, x, { in: true, chars: null, drop: '' })) })
/** 逐字出的那一份：同一套拆法，时刻也是真的 _textFx 给的 */
const wet = (d, on) => Object.assign({}, d, { chapterParas: d.laid.map((x) => Object.assign({}, x, { in: !!on })) })

const css = () => (FONT ? fs.readFileSync(path.join(FONT, 'lxgwwenkai-regular.css'), 'utf8').replace(/font-family:\s*['"][^'"]+['"]/g, "font-family:'CyWenKai'").replace(/url\(['"]?\.?\/?/g, (m) => "url(" + (m.includes("'") ? "'" : m.includes('"') ? '"' : '') + 'http://font.test/') : '') + style() + '\nhtml,body{margin:0;height:100%;overflow:hidden;font-family:"Noto Sans CJK SC"}.play{position:absolute;inset:0;height:100vh}.chfull__scroll{overflow-y:scroll;scrollbar-width:none}img[data-fit=aspectFill]{object-fit:cover}img[data-tag=image]{display:block}'
const FACE = css()
/** 开一页。做假：只有网络这一层 */
async function sheet(br, o) {
  const c = await br.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: o.dpr || 2 }), p = await c.newPage()
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url()), f = u.host === 'font.test' && FONT ? path.join(FONT, decodeURIComponent(u.pathname)) : ''
    if (u.host === 'page.test') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><style></style><body>' })
    return f && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: 'font/woff2' }) : r.abort()
  })
  await p.goto('http://page.test/')
  await p.evaluate((s) => { document.querySelector('style').textContent = s }, FACE)
  return p
}
/** 开始写，停在 ms 那一刻（过渡全停住，自己拨时间，每次一样） */
async function at(p, ms, n) {
  await p.evaluate((n) => { if (window.__on) return; window.__on = 1; const l = [...document.querySelectorAll('.chfull__para.is-ink')]; document.body.offsetWidth; l.slice(0, n || 1).forEach((e) => e.classList.add('is-in')) }, n)
  await p.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t }), ms)
}
async function put(p, d) { await p.evaluate((b) => { document.body.innerHTML = b }, layout(d, 'chfull')); await p.evaluate(() => Promise.all([document.fonts.ready].concat([...document.images].map((i) => i.decode().catch(() => {}))))) }
/** base-9 的平纸：真的 story/ground.js 在页面里画一张，返回 data URL */
const pack = (f, seen = {}) => { if (!seen[f]) { seen[f] = 1; seen[f] = fs.readFileSync(f, 'utf8').replace(/require\('(\.[^']+)'\)/g, (_, p) => { const g = path.resolve(path.dirname(f), p.replace(/(\.js)?$/, '.js')); pack(g, seen); return `__req(${JSON.stringify(g)})` }) } return seen }
const GROUND = path.join(X, 'pages/playrun/story/ground.js'), WORLD = path.join(X, 'pages/play/utils/proto-world.js')
async function flat(p, pal) {
  const src = pack(WORLD, pack(GROUND))
  return p.evaluate(([src, g, w, pal]) => {
    window.wx = { createOffscreenCanvas: ({ width, height }) => Object.assign(document.createElement('canvas'), { width, height }) }
    const done = {}, req = window.__req = (f) => { if (!done[f]) { const m = done[f] = { exports: {} }; new Function('module', 'exports', '__req', src[f])(m, m.exports, req) } return done[f].exports }
    const o = req(g).open(req(w), { style: 'PAPER', palette: pal.toUpperCase(), dice: true }, 390, 844), c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h }); o.paint(c.getContext('2d')); return c.toDataURL('image/png')
  }, [src, GROUND, WORLD, pal])
}
module.exports = { data, settled, wet, sheet, put, at, flat, PALS, TEXT, X }
if (require.main === module) { process.on('uncaughtException', () => {}); const [look, pal, dice, f] = process.argv.slice(2); walk(look, pal, dice !== 'plain').then((d) => { fs.writeFileSync(f, JSON.stringify(d)); process.exit() }) }
