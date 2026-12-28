'use strict'
// 封面到第一段那一截，放在真浏览器里走：真 pages/play 页面 + 真的封面、外观转场、溶解三个组件 + 合同里的假服务器，时间按真实速度。
// 每 50 毫秒记一次：封面的章名、走着的那行、故事页的章名和第一段各在哪、看得见几成；另外录屏，拼连续帧。
// 用法：node stand.js                 四套外观 × 五种进法全走，写 $OPEN_DIR/<外观>-<进法>.json 和 .jpg
//       node stand.js stardust 第二章  只走一段
// 骰子那层走静态画面，路线图不挂。Skyline 和真机这里没有。
const wait = setTimeout, nowMs = Date.now
const fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const kit = require('../story-page/kit.js'), { component } = require('../story-page/mount.js'), draw = require('../story-page/film-draw.js')
const quick = { wait: global.setTimeout, now: Date.now }, speed = (one) => { global.setTimeout = one ? wait : quick.wait; Date.now = one ? nowMs : quick.now }
const sleep = (ms) => new Promise((r) => wait(r, ms)), X = kit.X, W = 390, H = 867, OUT = process.env.OPEN_DIR || path.join(require('node:os').tmpdir(), 'story-open')
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], WAYS = ['第一章', '封面时退出再进', '第二章', '重进', '减弱动态']
const NAMES = ['最后一夜', '簿子上的名字', '对岸的灯', '天亮以前'], DESC = ['架子上的东西，要在天亮以前送完。', '她来问过一次。', '两盏灯，隔着一条河。', '还有十分钟。']
const TEXT = [['今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。', '你只要做一件事：天亮以前，把架子上的东西送走。\n阿蓬说它也能帮忙。它挑了最轻的那把伞。'],
  ['登记簿里夹着一张明信片，寄给「失物招领处」。\n「我丢了一盘带子。不急，等我回来拿。」', '没有名字，也没有地址，只有一枚盖花了的邮戳。\n可是来过的人，簿子上都有。']]
const LINE = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }
const body = (d) => { d.chapters.forEach((c, k) => { Object.assign(c, { name: NAMES[k], description: DESC[k] }); if (TEXT[k]) c.blocks = TEXT[k].map((content, i) => ({ type: 'text', key: 'a' + k + i, content })).concat(c.blocks.slice(1)) }); d.city = '白塔渡口' }
const HOSTS = ['cy-chapter-flip', 'cy-look-transition', 'cy-chapter-dissolve'], IDS = { '#chapterFlip': HOSTS[0], '#lookTx': HOSTS[1], '#chDissolve': HOSTS[2] }

const calc = (s, d) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(s); return m ? new Function('d', 'with(d){return (' + m[1] + ')}')(new Proxy(d, { has: (_, k) => typeof k === 'string' && !(k in globalThis) })) : s }
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase())
/** 页面上这几个组件照 index.wxml 挂真的；封面的画布和量尺寸送去浏览器 */
function kids(w) {
  const L = draw.load(draw.PLAY), hosts = {}, find = (l) => l.forEach((n) => { if (HOSTS.includes(n.tag)) hosts[n.tag] = n; if (n.kids) find(n.kids) }); find(L.tree)
  return () => Object.entries(hosts).forEach(([name, n]) => {
    const d = w.page.data, show = !n.attrs['wx:if'] || calc(n.attrs['wx:if'], d); let c = w.on[name]
    if (!show) { if (c) { delete w.on[name]; c.gone() } return }
    const props = {}; Object.entries(n.attrs).forEach(([k, v]) => { if (!/^(wx:|bind|class$|style$|id$)/.test(k)) props[camel(k)] = calc(v == null ? '{{true}}' : v, d) })
    if (!c) {
      c = w.on[name] = component(L.using[name], props)
      if (name === HOSTS[0]) { const R = draw.recorder(w.draw), node = R.main(); c._off = R.off; c.createSelectorQuery = () => { const q = w.query(), pick = q.select; q.select = (s) => (s !== '#cf' ? pick(s) : { fields: () => ({ exec: (cb) => setTimeout(() => { if (c.live) cb([{ node, width: W, height: H }]) }, 16) }) }); return q } }
      const say = c.setData; c.setData = (p, cb) => { say(p, cb); w.dirty() }
      Object.entries(n.attrs).forEach(([k, v]) => { const m = /^bind:?(.+)$/.exec(k); if (m) c.on[m[1]] = (e) => w.page[v](e) }); c.up(); return
    }
    const diff = Object.fromEntries(Object.entries(props).filter(([k, v]) => JSON.stringify(c.data[k]) !== JSON.stringify(v))); if (Object.keys(diff).length) c.setData(diff)
  })
}
/** 打开一页，还没进 */
async function page(look, o) {
  const w = await kit.open(Object.assign({ rolls: [15], stay: true, body, look: { style: look.toUpperCase(), palette: 'DEFAULT' } }, o)), p = w.page, sel = p.selectComponent; w.on = {}
  p.selectComponent = (s) => (IDS[s] ? w.on[IDS[s]] || null : s === '#routeFly' ? { seek() {} } : sel(s))
  Object.defineProperty(p, '_flyLayout', { get: () => LINE, set() {} }); p.data.reducedMotion = !!o.reduced
  return w
}
async function toGate(w) {   // 掷骰、分点、路线图一路点过去
  const p = w.page; await w.until(() => w.scene === 'open' || p.data.routeFly.show, '开局', 12000)
  if (!p.data.routeFly.show) { await w.tap('run-duel'); await w.until(() => w.run.start, '掷出', 9000); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点', 9000); await w.tap('run-points') }
  await w.until(() => p.data.routeFly.show, '路线图', 9000); return () => p.onRouteFlyGo()
}
/** 前一次进来，不录：走到要的那一步，留下这台手机上存的东西 */
async function before(look, way) {
  speed(false); const w = await page(look, { reduced: way !== '封面时退出再进' }), p = w.page; p.loadData(true); const go = await toGate(w)
  if (way !== '第一章' && way !== '减弱动态') { go(); await w.until(() => p.data.chapterGate.show, '封面'); await sleep(120) }
  if (way === '第二章' || way === '重进') { p.continueChapterGate(); await w.until(() => p.data.order === 'read', '正文'); await sleep(80); await w.stop() }
  const o = { user: w.user, done: w.done, store: w.kept() }; w.close(); return o
}

/** 在浏览器里：这几行字各在哪、露出几成（一路的不透明度，再乘上面盖着的东西透过来几成） */
function eyes() {
  const S = { cover: '.cf__ct', walk: '.cf__ctl', title: '.chh .chh__t', first: '.ch-cin__keep', prior: '.chprior .chh__t' }
  const line = (el) => {
    const t = el && document.createTreeWalker(el, 4).nextNode(); if (!t) return null
    const r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); if (!b.width) return null
    let a = 1; if (getComputedStyle(t.parentElement).visibility !== 'visible') return [b.left, b.top, 0]
    for (let e = t.parentElement; e && e.nodeType === 1; e = e.parentElement) a *= +getComputedStyle(e).opacity
    const y = b.top + b.height / 2, x = b.left + Math.min(b.width, 40) / 2; if (y < 0 || y > innerHeight) return [b.left, b.top, 0]
    for (const e of document.elementsFromPoint(x, y)) {
      if (e === el || el.contains(e) || e.contains(el)) break
      const s = getComputedStyle(e), m = /rgba?\(([^)]+)\)/.exec(s.backgroundColor), q = m[1].split(/[ ,/]+/); let k = q.length > 3 ? +q[3] : 1
      if (s.visibility !== 'visible') continue
      if (!k && s.backgroundImage !== 'none') k = /lt__/.test(e.className) ? 1 : 0
      for (let p = e; p && p.nodeType === 1; p = p.parentElement) k *= +getComputedStyle(p).opacity
      a *= 1 - k
    }
    return [b.left, b.top, a].map((v) => +v.toFixed(2))
  }
  window.EYES = []
  setInterval(() => { const o = { t: Date.now() }; for (const k in S) o[k] = line(document.querySelector(S[k])); const hd = document.querySelector('.fx-story__hd'); o.gate = !!document.querySelector('.cf'); o.hd = hd && getComputedStyle(hd).visibility === 'visible' ? +getComputedStyle(hd).opacity : 0; window.EYES.push(o) }, 50)
}

async function film(look, way) {
  const kept = await before(look, way); speed(true)
  const { chromium } = require('playwright'), br = await chromium.launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] }), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.OPEN_DPR) || 1 })).newPage(), err = []
  pg.on('pageerror', (e) => err.push(String(e)))
  const pic = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><defs><linearGradient id="g" x2="0.6" y2="1"><stop stop-color="#33506e"/><stop offset="1" stop-color="#7a5a35"/></linearGradient></defs><rect width="800" height="1000" fill="url(#g)"/></svg>'
  await pg.route('**/*', (r) => { const u = new URL(r.request().url()), f = path.join(X, decodeURIComponent(u.pathname)); if (u.pathname === '/__film') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.hostname === 'film' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.request().resourceType() === 'image' ? r.fulfill({ contentType: 'image/svg+xml', body: pic }) : r.abort() })
  await pg.goto('http://film/__film')
  const L = draw.load(draw.PLAY), roots = HOSTS.map((n) => L.using[n]).concat(path.join(X, 'pages/playrun/components/run-stage/index')), bases = [...new Set(roots.flatMap((f) => [f].concat(Object.values(draw.load(f).using).filter((q) => fs.existsSync(q + '.wxss')))))]
  await pg.addStyleTag({ content: draw.BASE + draw.style(bases) }); await pg.evaluate('(' + draw.browser + ')();(' + eyes + ')()')
  const smooth = /class="chfull__scroll[\s\S]*?scroll-with-animation="\{\{([^"]*)\}\}"/.exec(fs.readFileSync(draw.PLAY + '.wxml', 'utf8'))[1]

  const w = await page(look, Object.assign({ reduced: way === '减弱动态' }, kept)), p = w.page, sync = kids(w); let dirty = false, busy = null, soon = false, anchor = ''
  const paint = () => {
    dirty = true; if (busy) return busy
    busy = (async () => { while (dirty) { dirty = false; sync(); const d = p.data, v = draw.tree(draw.PLAY, d, (n) => (n.tag === 'run-stage' ? w.stage.c : w.on[n.tag]) || null); await pg.evaluate(([a, b]) => window.PATCH(a, b), [v, {}])
      const at = d.chapterGameAnchor || ''; if (at !== anchor) { anchor = at; if (at) await pg.evaluate(([id, s]) => { const e = document.getElementById(id), box = document.querySelector('.chfull__scroll'); if (e && box) box.scrollTo({ top: box.scrollTop + e.getBoundingClientRect().top - box.getBoundingClientRect().top, behavior: s ? 'smooth' : 'instant' }) }, [at, !!calc('{{' + smooth + '}}', d)]) } } })().catch((e) => { if (!/has been closed/.test(e)) err.push(String(e.stack)) }).finally(() => { busy = null })
    return busy
  }
  w.dirty = () => { if (soon) return; soon = true; setImmediate(() => { soon = false; paint() }) }
  const set = p.setData; p.setData = (a, cb) => { if (a['dice.edge']) a = Object.assign({}, a, { 'dice.edge': { top: a['dice.edge'].top, bottom: 60 } }); set(a, cb && (() => paint().then(() => cb.call(p)))); w.dirty() }   // 画上去了才回调，和手机一样；宠物在哪这里量不到，正文下边那道渐隐给个平常的数
  const tag = (c) => { if (!c || c._film) return; c._film = 1; const say = c.setData; c.setData = (a, cb) => { say(a, cb); Object.values(c.kids).forEach(tag); w.dirty() }; Object.values(c.kids).forEach(tag) }, sel = p.selectComponent; p.selectComponent = (q) => { const c = sel(q); if (q === '#diceStage') tag(c); return c }
  const query = () => { const r = []; let cur = {}; const add = (f) => { r.push(Object.assign({ f }, cur)); return q }, q = { in: () => q, select: (a) => { cur = { s: a }; return q }, selectAll: (a) => { cur = { s: a, all: 1 }; return q }, selectViewport: () => { cur = { s: 'viewport' }; return q }, boundingClientRect: add, scrollOffset: add, fields: (_, f) => add(f), node: add, context: add, exec: (cb) => { (async () => { await paint(); const l = await pg.evaluate((a) => window.RECTS(a), r.map(({ s: a, all }) => ({ s: a, all }))); r.forEach((x, i) => { if (typeof x.f === 'function') x.f(l[i]) }); if (cb) cb(l) })().catch(() => {}) } }; return q }
  global.wx.createSelectorQuery = query; p.createSelectorQuery = query; w.query = query; w.draw = (ops) => pg.evaluate((l) => window.DRAW(l), ops).catch(() => {}); p._wx = global.wx.getWindowInfo; global.wx.getWindowInfo = () => Object.assign({}, p._wx(), { windowWidth: W, windowHeight: H })

  const shots = [], cdp = await pg.context().newCDPSession(pg); cdp.on('Page.screencastFrame', (f) => { shots.push([f.metadata.timestamp * 1000, Buffer.from(f.data, 'base64')]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 })
  const cover = async () => { await w.until(() => p.data.chapterGate.show && !p.data.chapterGate.endOnly && w.on[HOSTS[0]], '封面', 15000); await sleep(3600); if (w.on[HOSTS[0]] && !p.data.chapterGate.first) w.on[HOSTS[0]].onTap() }
  p.loadData(true); let from = Date.now()
  if (way === '第一章' || way === '减弱动态' || way === '封面时退出再进') { const go = await toGate(w); await sleep(300); go(); from = Date.now(); await cover() } else if (way === '第二章') {
    await w.until(() => p.data.order === 'read' && !p.data.chEnter && p.data.chapterParas.length, '第一章', 15000); await sleep(900); await w.stop(); await sleep(900); from = Date.now()
    if (!p.data.chapterGate.show) { p.onStoryDone(); await sleep(600) }
    // 第二章起没有全屏开场：先等第一章收尾屏出现并点掉，淡出时底下第二章章名已先露（onGateBare）
    const two = () => String(p.data.chapter.id) === String(p.data.chapterCards[1].id)
    if (!p.data.chapterGate.show) p.onStoryDone()
    await w.until(() => p.data.chapterGate.show, '第一章收尾屏', 15000)
    if (p.data.chapterGate.endOnly) {
      await w.until(() => w.on[HOSTS[0]] && w.on[HOSTS[0]].data.capIn, '收尾屏字出来', 15000)
      from = Date.now()
      await sleep(900)
      w.on[HOSTS[0]].onTap()
    }
    await w.until(() => two() && !p.data.chapterGate.show, '第二章', 15000)
    if (p.data.chapterGate.show) throw new Error('第二章又盖了全屏开场')
  }
  await w.until(() => p.data.order === 'read' && !p.data.chapterGate.show, '正文', 15000); const land = Date.now(); await sleep(2000)
  // 真实看像素：落地 2 秒后截章名框，确认字和底之间有明显明暗差（防遮罩切掉 / 同色隐形）
  let titleDiff = null
  const tBox = await pg.evaluate(() => { const el = document.querySelector('.chh .chh__t'); if (!el) return null; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: Math.max(0, Math.floor(r.left)), y: Math.max(0, Math.floor(r.top)), width: Math.min(Math.ceil(r.width), innerWidth - Math.max(0, Math.floor(r.left))), height: Math.min(Math.ceil(r.height), innerHeight - Math.max(0, Math.floor(r.top))) } })
  if (tBox && tBox.width >= 2 && tBox.height >= 2) {
    const buf = await pg.screenshot({ clip: tBox, type: 'png' })
    titleDiff = await pg.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await new Promise((ok, bad) => { im.onload = ok; im.onerror = bad })
      const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height
      const ctx = cv.getContext('2d'); ctx.drawImage(im, 0, 0)
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let mn = 255, mx = 0
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; if (l < mn) mn = l; if (l > mx) mx = l }
      return Math.round(mx - mn)
    }, buf.toString('base64'))
  }
  await sleep(2600)
  await cdp.send('Page.stopScreencast'); const log = await pg.evaluate(() => window.EYES); await br.close(); w.close()
  const rows = log.filter((r) => r.t >= from), r = judge(rows, land); Object.assign(r, { look, way, titleDiff, err: [...new Set(err)].slice(0, 5) })
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, look + '-' + way + '.json'), JSON.stringify({ ...r, rows: rows.map((q) => ({ ...q, t: q.t - land })) }))
  const tap = way === '重进' ? land : r.at + land, at = (ms) => (shots.filter((s) => s[0] <= ms).pop() || shots[0])[1], cells = Array.from({ length: 41 }, (_, i) => at(tap - (way === '重进' ? 1000 : 500) + i * 100))
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=' + (process.env.OPEN_W || 180) + ':-2,tile=14x3:padding=3:color=gray', '-frames:v', '1', '-q:v', '6', path.join(OUT, look + '-' + way + '.jpg')], { input: Buffer.concat(cells) })
  console.log(look, way, JSON.stringify(r)); return r
}
/** move：章名从第一次看得见到最后，最多挪了几像素；blank：封面的字出来以后，屏上所有的字都不到三成的那几段；at：封面开始走的时刻（按落地算） */
function judge(rows, land) {
  const seen = rows.filter((r) => r.title && r.title[2] > 0.02 && r.t >= land - 1000), xs = (i) => seen.map((r) => r.title[i]), span = (l) => (l.length ? +(Math.max(...l) - Math.min(...l)).toFixed(2) : null)
  const best = (r) => Math.max(...['cover', 'walk', 'title', 'first'].map((k) => (r[k] ? r[k][2] : 0))), c0 = rows.findIndex((r) => r.cover && r.cover[2] > 0.9), blank = []; let on = null
  const from = c0 >= 0 ? c0 : rows.findIndex((r) => best(r) > 0.3)
  rows.slice(Math.max(0, from)).forEach((r) => { if (best(r) < 0.3) { if (!on) blank.push(on = [r.t - land, r.t - land]); on[1] = r.t - land } else on = null })
  const last = rows.filter((r) => r.cover && r.cover[2] > 0.95).pop(), low = Math.min(...rows.slice(Math.max(0, from)).map(best))
  return { move: Math.max(span(xs(0)) || 0, span(xs(1)) || 0), seen: seen.length, top: seen.length ? seen[seen.length - 1].title[1] : null, blank: blank.map(([a, b]) => [Math.round(a), Math.round(b - a + 50)]), low, at: last ? Math.round(last.t - land) : 0, gap: Math.max(...rows.map((r, i) => (i ? r.t - rows[i - 1].t : 0))) }
}
module.exports = { film, judge, LOOKS, WAYS, OUT }
if (require.main === module) {
  const [look, way] = process.argv.slice(2)
  if (way) film(look, way).then(() => process.exit(0), (e) => { console.error(look, way, e.message); process.exit(1) })
  else (async () => {   // 假服务器是一份全局状态：一段一个进程，两段一起，再多画面就跟不上了
    const list = LOOKS.filter((l) => !look || l === look).flatMap((l) => WAYS.map((x) => [l, x])); let bad = 0
    await Promise.all([0, 1].map(async () => { while (list.length) { const a = list.shift(); await new Promise((r) => spawn(process.execPath, [__filename, ...a], { stdio: ['ignore', 'inherit', 'inherit'] }).on('close', (q) => { bad += q ? 1 : 0; r() })) } })); process.exit(bad ? 1 : 0)
  })()
}
