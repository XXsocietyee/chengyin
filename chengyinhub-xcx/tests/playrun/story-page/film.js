'use strict'
// 逐帧录像：从点「出发」录到故事页稳定后 1 秒。真 pages/play 页面 + 真组件 + 合同里的假服务器，时间按真实速度走。
// 用法：node film.js            录全部（几段一起录），写 film/*.mp4、film/*.jpg、film/data/*.json（FILM.md 照着这些数写）
//       node film.js 快-新开     只录这一段；FILM_DIR 换个地方放
// 骰子和章节门的画布在 node 里没有，走组件自己的静态画面；Skyline、真机没有验。
const wait = setTimeout, nowMs = Date.now
const fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process')
const kit = require('./kit.js'), { component } = require('./mount.js'), { layerOf } = require('./order.js'), draw = require('./film-draw.js')
const quick = { wait: global.setTimeout, now: Date.now }   // 前一次进来（不录）照旧快十倍；录的时候是一倍
const speed = (one) => { global.setTimeout = one ? wait : quick.wait; Date.now = one ? nowMs : quick.now }
const sleep = (ms) => new Promise((r) => wait(r, ms))
const X = kit.X, OUT = process.env.FILM_DIR || path.join(__dirname, 'film'), FPS = 30, W = 390, H = 844
const RF = require(path.join(X, 'pages/play/utils/route-fly.js'))
const NETS = { 快: () => ({}), 慢: () => ({ slow: 3000 }), 断网: (s) => ({ net: () => s.off }) }, INS = ['新开', '没分点', '开场一半']
const TAKES = {}
Object.keys(NETS).forEach((n) => INS.forEach((i) => { TAKES[n + '-' + i] = { net: n, into: i, look: 'STARDUST' } }))
TAKES['没有掷骰'] = { net: '快', into: '新开', look: 'STARDUST', dice: false }
Object.entries({ 纸本: 'PAPER', 末世: 'SURVIVAL', 城市: 'CYBER' }).forEach(([k, look]) => { TAKES['快-新开-' + k] = { net: '快', into: '新开', look } })
const TEXT = ['今晚是失物招领处的最后一夜。\n明早八点，搬东西的车就到。', '你只要做一件事：天亮以前，把架子上的东西送走。\n阿蓬说它也能帮忙。它挑了最轻的那把伞。']   // 同 m7-i 的样例
const PATH = Array.from({ length: 8 }, (_, i) => [120 + i * 0.0021, 30 + Math.sin(i * 0.9) * 0.0016])   // 编的一条线，不是真路线
const body = (d) => { const c = d.chapters[0]; Object.assign(c, { name: '最后一夜', description: '架子上的东西，要在天亮以前送完。', cover: 'https://film.local/cover.jpg' }); c.blocks = TEXT.map((content, i) => ({ type: 'text', key: 'a' + i, content })).concat(c.blocks.slice(1)); d.topicDesc = '失物招领处今晚关门，还剩一盘没人领的带子'; d.city = '白塔渡口' }

/** 走到出发页 */
async function door(t, o) {
  const w = await kit.open(Object.assign({ rolls: [15], stay: true, body, look: { style: t.look, palette: 'DEFAULT' } }, t.dice === false ? { dice: false, topic: 9 } : {}, o)), p = w.page
  w.on = {}; const old = p.selectComponent; p.selectComponent = (s) => (s === '#routeFly' ? w.on['cy-route-fly'] || null : s === '#chapterFlip' ? w.on['cy-chapter-flip'] || null : old(s))
  if (o.live) o.live(w)
  p.setData({ reducedMotion: !!o.reduced }); p.loadData(true)
  await w.until(() => p.data.storyIntro.show, '出发页')
  if (!p.data.storyIntro.brief) p.setData({ 'storyIntro.brief': true })
  p.setData({ 'storyIntro.bg': 'https://film.local/bg.jpg' })   // 真机上是画布烘出来的一张图，这里给一张编的星点
  p._flyFor = 'film'; p._flyLayout = RF.layoutFromCoords(PATH); p.setData({ reducedMotion: !!o.reduced })
  return w
}
/** 前一次进来：不录，走到要退出的地方 */
async function before(t) {
  speed(false); const w = await door(t, { reduced: true }), p = w.page; p.startStoryIntro()
  await w.until(() => w.scene === 'open', '开局', 9000); await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.until(() => w.scene === 'points', '分点')
  if (t.into === '开场一半') { await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => p.data.routeFly.show, '路线地图'); await sleep(30); p.onRouteFlyGo(); await w.until(() => p.data.chapterGate.show, '开场') }
  const o = { user: w.user, store: w.kept() }; w.close(); return o
}

/** 章节门的画布和量尺寸：画布记下来送去浏览器画，尺寸去浏览器里量 */
function ink(c, w) {
  const R = draw.recorder(w.draw), node = R.main()
  c._off = R.off
  c.createSelectorQuery = () => { const q = w.query(), pick = q.select; q.select = (s) => { if (s !== '#cf') return pick(s); return { fields: () => ({ exec: (cb) => setTimeout(() => { if (c.live) cb([{ node, width: W, height: H }]) }, 16) }) } }; return q }
}
/** 页面上的两个大组件（路线地图、章节门）照 index.wxml 挂真的 */
function kids(w) {
  const L = draw.load(draw.PLAY), hosts = {}, find = (l) => l.forEach((n) => { if (['cy-route-fly', 'cy-chapter-flip'].includes(n.tag)) hosts[n.tag] = n; if (n.kids) find(n.kids) }); find(L.tree)
  const calc = (s, d) => { const m = /^\{\{([\s\S]*)\}\}$/.exec(s); return m ? new Function('d', 'with(d){return (' + m[1] + ')}')(new Proxy(d, { has: (_, k) => typeof k === 'string' && !(k in globalThis) })) : s }
  const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase())
  return () => Object.entries(hosts).forEach(([name, n]) => {
    const d = w.page.data, show = calc(n.attrs['wx:if'], d); let c = w.on[name]
    if (!show) { if (c) { delete w.on[name]; c.gone() } return }
    const props = {}; Object.entries(n.attrs).forEach(([k, v]) => { if (!/^(wx:|bind|class$|style$|id$)/.test(k)) props[camel(k)] = calc(v == null ? '{{true}}' : v, d) })
    if (!c) { c = component(L.using[name], props); w.on[name] = c; if (name === 'cy-chapter-flip' && w.draw) ink(c, w)
      const say = c.setData; c.setData = (p, cb) => { say(p, cb); w.dirty() }; c.on.go = () => w.page.onRouteFlyGo(); c.on.continue = () => w.page.continueChapterGate(); c.up(); return }
    const diff = Object.fromEntries(Object.entries(props).filter(([k, v]) => JSON.stringify(c.data[k]) !== JSON.stringify(v))); if (Object.keys(diff).length) c.setData(diff)
  })
}

async function film(name) {
  const t = TAKES[name], s = { off: false }, kept = t.into === '新开' ? {} : await before(t); speed(true)
  const { chromium } = require('playwright'), br = await chromium.launch({ args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'] }), pg = await (await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'no-preference' })).newPage(), err = []
  pg.on('pageerror', (e) => err.push(String(e)))
  const pic = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><defs><linearGradient id="g" x2="0.6" y2="1"><stop stop-color="#33506e"/><stop offset="1" stop-color="#b98a55"/></linearGradient></defs><rect width="800" height="1000" fill="url(#g)"/><circle cx="560" cy="300" r="120" fill="#f0d9a8" opacity=".7"/></svg>`
  const stars = `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><rect width="390" height="844"/>${Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 137.5) % 390}" cy="${(i * 91.7) % 844}" r="${0.6 + (i % 4) * 0.35}" fill="#fff" opacity="${0.35 + (i % 5) * 0.12}"/>`).join('')}</svg>`
  await pg.route('**/*', (r) => { const u = new URL(r.request().url()), f = path.join(X, decodeURIComponent(u.pathname)); if (u.pathname === '/__film') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><body><div id=app></div>' }); if (u.hostname === 'film' && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ path: f }); return r.request().resourceType() === 'image' ? r.fulfill({ contentType: 'image/svg+xml', body: u.pathname === '/bg.jpg' ? stars : pic }) : r.abort() })
  await pg.goto('http://film/__film')
  const bases = [...new Set(['pages/playkit/components/route-fly/index', 'pages/playkit/components/chapter-flip/index', 'pages/playrun/components/run-stage/index'].flatMap((b) => { const f = path.join(X, b); return [f].concat(Object.values(draw.load(f).using).filter((q) => fs.existsSync(q + '.wxss'))) }))]
  await pg.addStyleTag({ content: draw.BASE + draw.style(bases) }); await pg.evaluate('(' + draw.browser + ')()')

  let w, sync, dirty = false, busy = null
  const paint = () => {   // 数据变了就重画；上一张还没贴上去就等它
    dirty = true; if (busy) return busy
    busy = (async () => { while (dirty) { dirty = false; sync(); const d = w.page.data, v = draw.tree(draw.PLAY, d, (n) => (n.tag === 'run-stage' ? w.stage.c : w.on[n.tag]) || null); await pg.evaluate(([a, b]) => window.PATCH(a, b), [v, { layer: layerOf(d), order: d.order, enter: d.chEnter }]) } })().catch((e) => { if (!/has been closed/.test(e)) err.push(String(e.stack)) }).finally(() => { busy = null })
    return busy
  }
  const live = (x) => {
    w = x; sync = kids(w); let soon = false; w.dirty = () => { if (soon) return; soon = true; setImmediate(() => { soon = false; paint() }) }
    const p = w.page, set = p.setData; p.setData = (a, cb) => { set(a, cb); w.dirty() }
    const tag = (c) => { if (!c || c._film) return; c._film = 1; const say = c.setData; c.setData = (a, cb) => { say(a, cb); Object.values(c.kids).forEach(tag); w.dirty() }; Object.values(c.kids).forEach(tag) }
    const sel = p.selectComponent; p.selectComponent = (q) => { const c = sel(q); if (q === '#diceStage') tag(c); return c }
    const query = () => { const r = []; let cur = {}; const add = (f) => { r.push(Object.assign({ f }, cur)); return q }, q = { in: () => q, select: (a) => { cur = { s: a }; return q }, selectAll: (a) => { cur = { s: a, all: 1 }; return q }, selectViewport: () => { cur = { s: 'viewport' }; return q }, boundingClientRect: add, scrollOffset: add, fields: (_, f) => add(f), node: add, context: add, exec: (cb) => { (async () => { await paint(); const l = await pg.evaluate((a) => window.RECTS(a), r.map(({ s: a, all }) => ({ s: a, all }))); r.forEach((x, i) => { if (typeof x.f === 'function') x.f(l[i]) }); if (cb) cb(l) })().catch((e) => err.push(String(e))) } }; return q }
    global.wx.createSelectorQuery = query; p.createSelectorQuery = query; w.query = query; w.draw = (ops) => pg.evaluate((l) => window.DRAW(l), ops).catch(() => {})   // 量尺寸去真的浏览器里量
  }
  await door(t, Object.assign({ live }, NETS[t.net](s), kept)); await paint(); await sleep(900)

  // 录屏：有变化浏览器才给一张，带时刻
  const shots = [], cdp = await pg.context().newCDPSession(pg)
  cdp.on('Page.screencastFrame', (f) => { shots.push([f.metadata.timestamp * 1000, Buffer.from(f.data, 'base64')]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, everyNthFrame: 1 }); await sleep(250)
  const p = w.page, t0 = Date.now(); if (t.net === '断网') { s.off = true; wait(() => { s.off = false }, 6000) }
  p.startStoryIntro()
  // 玩家：看见能点的，过一会儿点
  let cast = false, gate = null, taps = 0, rolled = null
  while (p.data.order !== 'read') {
    if (Date.now() - t0 > 75000) { err.push('75 秒没走到正文，停在 ' + p.data.order + ' ' + w.scene); break }
    const d = p.data, fly = w.on['cy-route-fly'], door2 = w.on['cy-chapter-flip'], b = d.order === 'dice' && d.dice.plain && d.dice.plain[0]
    if (b && !d.dice.wait && b.btns && b.btns.length) { await sleep(900); if (p.data.dice.plain && !p.data.dice.wait) p.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }); await sleep(150) }
    else if (d.order === 'dice' && w.scene === 'open' && !cast) { cast = true; await sleep(1000); await w.tap('run-duel'); await w.until(() => w.run.start, '掷出', 15000); if (!w.run.start.final) { await sleep(900); await w.tap('run-duel', 1) } rolled = Date.now() - t0; await w.tap('run-duel'); await sleep(900); await w.tap('run-open'); taps += 2 }
    else if (d.order === 'dice' && w.scene === 'points' && w.stage.c.data.d['run-points']) { await sleep(1200); await w.tap('run-points'); taps++; await w.until(() => w.run.stat, '分好点', 15000); await w.until(() => p.data.order !== 'dice', '分完', 15000) }
    else if (d.order === 'fly' && fly && fly.data.cardOn && !fly._going) { await sleep(1300); fly.onGo(); taps++ }
    else if (d.chapterGate.show && door2 && !gate) gate = Date.now()   // 第一章的封面自己往下走，玩家不点
    else if (d.chapterGate.show && gate && Date.now() - gate > (process.env.FILM_TAP ? 2200 : 9000) && door2) { gate = Date.now(); door2.onTap(); taps++ }
    await sleep(40)
  }
  const read0 = Date.now(); while (p.data.chEnter && Date.now() - read0 < 6000) await sleep(40)
  await sleep(1900); const t1 = Date.now()   // 入场收完（末段过渡还有不到一秒）再留 1 秒
  await cdp.send('Page.stopScreencast'); const log = await pg.evaluate(() => window.LOG); await br.close(); w.close()

  // 30 帧一秒，边写 mp4 边出一份小灰图给空底、不动用
  const n = Math.floor((t1 - t0) / 1000 * FPS), pick = []; for (let i = 0, k = 0; i < n; i++) { while (k + 1 < shots.length && shots[k + 1][0] <= t0 + i * 1000 / FPS) k++; pick.push(k) }
  fs.mkdirSync(path.join(OUT, 'data'), { recursive: true })
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-threads', '2', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-filter_complex', '[0:v]split[a][b];[a]format=yuv420p[v];[b]scale=195:422:flags=area,format=gray[g]', '-map', '[v]', '-c:v', 'libx264', '-crf', '29', '-maxrate', '260k', '-bufsize', '900k', '-preset', 'medium', '-movflags', '+faststart', path.join(OUT, name + '.mp4'), '-map', '[g]', '-f', 'rawvideo', '-']), gray = []
  ff.stdout.on('data', (b) => gray.push(b)); ff.stderr.on('data', (b) => err.push('ffmpeg ' + b)); ff.stdin.on('error', () => {}); const end = new Promise((r) => ff.on('close', r))
  for (const k of pick) if (!ff.stdin.write(shots[k][1])) await new Promise((r) => ff.stdin.once('drain', r))
  ff.stdin.end(); await end
  const r = judge(name, log.filter((q) => q[0] >= t0 && q[0] <= t1).map((q) => [q[0] - t0].concat(q.slice(1))), Buffer.concat(gray), pick.length); r.err = [...new Set(err)].slice(0, 5); r.shots = shots.length; r.taps = taps; r.rolled = rolled; if (r.firstLine != null) r.toRead = r.firstLine - (rolled || 0)
  sheet(name, r.steps, (ms) => shots[pick[Math.max(0, Math.min(pick.length - 1, Math.round(ms * FPS / 1000)))]][1])
  fs.writeFileSync(path.join(OUT, 'data', name + '.json'), JSON.stringify(r, null, 1)); console.log(name, JSON.stringify(r)); return r
}

/** 逐帧判断 */
function judge(name, log, gray, n) {
  const S = 195 * 422, step = (q) => (q[1] === 'story' ? (q[3] ? 'word' : 'story') : q[1]), steps = []
  log.forEach((q) => { const k = step(q), l = steps[steps.length - 1]; if (l && l.k === k) l.to = q[0]; else steps.push({ k, from: q[0], to: q[0] }) })
  const word = log.find((q) => q[1] === 'story'), spans = (f) => { const o = []; log.forEach((q) => { const l = o[o.length - 1]; if (f(q)) { if (l && l.on) l[1] = q[0]; else o.push(Object.assign([q[0], q[0]], { on: 1 })) } else if (l) l.on = 0 }); return o.map((x) => [x[0], x[1]]) }
  const see = (q) => q[4] || q[5], first = log.find(see), title = log.find((q) => q[1] === 'story' && q[6]), rest = spans((q) => q[7])
  // 只剩底色 = 空底或全黑
  const flat = [], still = []; let on = -1, hold = 0
  for (let i = 0; i < n; i++) {
    const a = i * S, h = new Uint32Array(256); let d = 0, top = 0, c = 0; for (let j = 0; j < S; j++) { const v = gray[a + j]; h[v]++; if (i) { const x = Math.abs(v - gray[a - S + j]); if (x > d) d = x } }
    for (let k = 1; k < 256; k++) if (h[k] > h[top]) top = k
    for (let k = 0; k < 256; k++) if (Math.abs(k - top) > 18) c += h[k]
    if (c < 300) { if (on < 0) on = i } else if (on >= 0) { flat.push([on, i]); on = -1 }   // 底以外不到千分之四：几颗星、一个角标，等于空的
    if (i && d > 3) { still.push([hold, i]); hold = i }
  }
  if (on >= 0) flat.push([on, n]); still.push([hold, n])
  const ms = (i) => Math.round(i * 1000 / FPS), who = (t) => { const l = steps.filter((x) => x.k !== 'wait'), a = l.filter((x) => x.from <= t).pop(), b = l.find((x) => x.from > t); return (a ? a.k : '') + '→' + (b ? b.k : '') }
  const gate = log.find((q) => q[1] === 'gate'), brief = still.map(([a, b]) => [ms(a), ms(b - a)])
  return Object.assign(seams(log, gray, n), { name, len: ms(n), frames: n, sampled: log.length, gap: Math.max(...log.map((q, i) => (i ? q[0] - log[i - 1][0] : 0))), steps, first: first ? first[0] : null, word: word ? word[0] : null, early: spans((q) => see(q) && q[1] !== 'story'), title: title ? title[0] : null,
    whole: rest.filter(([a]) => !title || a < title[0] + 300), rest: rest.length ? rest[0][0] : null, again: rest.length > 1 ? rest : [],
    blank: flat.map(([a, b]) => [ms(a), ms(b - a)]).filter((x) => x[1] > 150).map((x) => x.concat(who(x[0]))), stuck: brief.filter(([a, d]) => d > 1000 && a < (gate ? gate[0] : 1e9)).map((x) => x.concat(who(x[0]))) })
}
/** 接头：章名从看得见到停稳动了多少、封面那行走到哪一格、天气断没断、地图多久能按 */
function seams(log, gray, n) {
  const o = {}, T = (q) => q[9], K = (q) => q[10], L = (q) => q[11], CT = (q) => q[12]
  const drift = (f) => { const l = log.filter(f).map((q) => f(q)); return l.length ? +Math.max(...[0, 1].map((i) => Math.max(...l.map((b) => b[i])) - Math.min(...l.map((b) => b[i])))).toFixed(2) : null }
  o.titleMove = drift(T); o.lineMove = drift(K)
  const line = log.filter(L), last = line[line.length - 1], t0 = log.find(T), k0 = log.find((q) => K(q) && K(q)[3] > 0.9)
  if (line.length) { const ct = log.filter((q) => CT(q) && q[0] < line[0][0]).pop(); o.walk = [line[0][0], last[0]]; o.start = ct && [0, 1, 2].map((i) => +(L(line[0])[i] - CT(ct)[i]).toFixed(1)); if (t0) o.land = [0, 1, 2].map((i) => +(L(last)[i] - T(t0)[i]).toFixed(1)); o.dim = Math.min(...line.map((q) => L(q)[3])) }
  o.titleAt = t0 ? t0[0] : null; o.firstLine = k0 ? k0[0] : null
  const gate = log.filter((q) => q[13] > 0.05), end = gate.length ? gate[gate.length - 1][0] : 0, after = log.filter((q) => q[0] > end && q[14] >= 0); o.skyMin = after.length ? Math.min(...after.map((q) => q[14])) : null
  o.skyGap = after.filter((q) => q[14] < 0.15).reduce((a, q, i, l) => (i && q[0] - l[i - 1][0] < 100 ? a + q[0] - l[i - 1][0] : a), 0)
  const fly = log.filter((q) => q[15] > 0.02), go = log.find((q) => q[16] > 0.9); if (fly.length) { o.mapMs = go ? go[0] - fly[0][0] : null; const g = log.filter((q) => q[13] > 0.02 && q[13] < 0.99 && q[0] > fly[0][0]); o.mapGone = fly[fly.length - 1][0]; o.gateFull = (log.find((q) => q[13] > 0.99) || [null])[0]; o.gateFadeOut = g.length ? g[g.length - 1][0] : null
    const S = 195 * 422, at = (ms) => { const i = Math.min(n - 1, Math.max(0, Math.round(ms * FPS / 1000))); let s = 0; for (let j = 0; j < S; j += 3) s += gray[i * S + j]; return Math.round(s / (S / 3)) }; o.light = Array.from({ length: 13 }, (_, i) => at(fly[0][0] - 400 + i * 100)) }
  o.leak = log.filter((q) => q[17] && q[1] !== 'dice' && (q[13] > 0.02 || (q[3] && q[3] !== 'go'))).length
  return o
}
/** 每一步开头、中间、结尾各一帧，横着拼 */
function sheet(name, steps, at) {
  const cells = steps.filter((x) => x.to - x.from > 100).flatMap((x) => [x.from + 40, (x.from + x.to) / 2, x.to - 30]).map(at)
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=150:-2,tile=${cells.length}x1:padding=4:color=gray`, '-frames:v', '1', '-q:v', '6', path.join(OUT, name + '.jpg')], { input: Buffer.concat(cells) })
}

module.exports = { TAKES, OUT }
if (require.main === module) {
  const want = process.argv.slice(2)
  if (want.length === 1 && TAKES[want[0]]) film(want[0]).then(() => process.exit(0), (e) => { console.error(want[0], e); process.exit(1) })
  else (async () => {   // 假服务器是一份全局状态：一段一个进程，三段一起
    const list = want.length ? want : Object.keys(TAKES); let bad = 0
    await Promise.all([0, 1, 2].map(async () => { while (list.length) { const n = list.shift(); await new Promise((r) => { const c = spawn(process.execPath, [__filename, n], { stdio: ['ignore', 'inherit', 'inherit'] }); c.on('close', (q) => { bad += q ? 1 : 0; r() }) }) } }))
    process.exit(bad ? 1 : 0)
  })()
}
