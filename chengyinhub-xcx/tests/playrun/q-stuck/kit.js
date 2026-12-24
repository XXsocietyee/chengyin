'use strict'
// m7-q/kit.js 的真页面，再加三样：服务器回话慢几毫秒（lag）、正文是一个真的会滚的盒子（量得到每一段在哪）、每 50 毫秒记一次哪几层在屏上、滚到哪。
// 红米上量到的一条照着做：整章重铺以后，滚动区自己回到 0（jump）。什么时候回到 0 是照录像猜的，不是微信文档写的。
const path = require('node:path')
const { open, KINDS, sleep, now, X } = require('../m7-q/kit.js'), H = require('../../helpers/route-playthrough-page.js'), { component } = require('../story-page/mount.js')
const VH = 844, PAD = 110, TALL = { text: 90, game: 150, kit: 150, stopdone: 60, image: 220 }
const tall = (p) => TALL[p.kind] || 60

/** 正文的盒子：前几章在上面，这一章接着，每一段多高是定的 */
function box(w) {
  const page = w.page, b = { top: 0, moves: [] }
  const rows = () => {
    const d = page.data, out = []; let y = PAD
    ;(d.chapterPrior || []).forEach((c) => { y += 80; (c.items || []).forEach((p) => { out.push({ p, y, h: tall(p), old: 1 }); y += tall(p) }) })
    out.cur = y; y += 80
    ;(d.chapterParas || []).forEach((p, i) => { out.push({ p, i, y, h: tall(p) }); y += tall(p) })
    out.end = y + (d.dice && d.dice.way ? VH * 0.7 : PAD); out.all = out.end + (d.tail || 0)   // tail：最底下临时垫的那截（story-tail.js）
    return out
  }
  const most = () => Math.max(0, rows().all - VH), rect = (r) => (r ? { left: 24, top: r.y - b.top, bottom: r.y - b.top + r.h, right: 366, width: 342, height: r.h } : null)
  const put = (y, why) => { const to = Math.max(0, Math.min(most(), y)); if (Math.abs(to - b.top) < 0.5) return; b.top = to; b.moves.push([Date.now(), Math.round(to), why]); page.onStoryScroll({ detail: { scrollTop: to, scrollHeight: rows().all } }) }
  const node = { scrollTo: (o) => put(o.top, 'page'), scrollIntoView: (s) => { const r = rows(); if (s === '#chapter-cur') put(r.cur - 60, 'page') } }
  const d0 = () => page.data
  const find = (sel) => {
    const r = rows(); let m
    if (sel === '.chfull__scroll') return { node, scrollTop: b.top, scrollHeight: r.all, width: 390, height: VH, top: 0, left: 0, right: 390, bottom: VH }
    if ((m = /^#chapter-block-(\d+)$/.exec(sel))) return rect(r.find((x) => x.i === Number(m[1])))
    if ((m = /^#chapter-game-(\d+)$/.exec(sel))) return rect(r.find((x) => !x.old && String(x.p.nodeId) === m[1]))
    if (sel === '#storyTail') return r.end < b.top + VH ? { left: 0, right: 390, top: r.end - b.top, bottom: r.all - b.top, width: 390, height: d0().tail || 0 } : null   // 在屏外不回话
    if (sel === '.chh .chh__t') return { left: 24, top: r.cur - b.top, width: 300, height: 30, bottom: r.cur - b.top + 30 }
    return null
  }
  Object.assign(b, { rows, put, most, rect, swipe: (d) => { const at = Date.now(); if (page._dice) page._dice.touched = () => at; put(b.top + d, 'hand') } })   // 手滑的：手指按下过，自己往下带的那一套要收手
  page.createSelectorQuery = () => {
    const l = [], q = {}; let cur = {}
    const add = (f) => { l.push([cur, f]); return q }
    Object.assign(q, { in: () => q, select: (s) => { cur = { s }; return q }, selectAll: (s) => { cur = { s, all: 1 }; return q }, selectViewport: () => { cur = { s: '' }; return q }, boundingClientRect: add, scrollOffset: () => q, fields: (_, f) => add(f), node: add,
      exec: (f) => setImmediate(() => { const r = l.map(([{ s, all }]) => (all ? (s === '.chfull__para' ? rows().filter((x) => !x.old).map((x) => Object.assign(rect(x), { fontSize: '17px', lineHeight: '30px', fontWeight: '400', color: 'rgb(255, 255, 255)', opacity: '1' })) : []) : find(s))); l.forEach(([, g], i) => { if (typeof g === 'function') g(r[i]) }); if (f) f(r) }) })
    return q
  }
  const sel = page.selectComponent
  page.selectComponent = (s) => { const m = /^#echo-(\d+)$/.exec(s); if (!m) return sel(s); const r = rows().find((x) => x.p.kind === 'stopdone' && String(x.p.nodeId) === m[1]); return r && r.y + r.h > b.top && r.y < b.top + VH ? { spot: (f) => setImmediate(() => { const k = rect(r); f({ left: 24, top: k.top + 10, width: 12, height: 12 }) }) } : null }
  return b
}
/** 章底那一块：真的 story-side，看不看得见按盒子滚到哪算 */
function side(w) {
  let c = null, eyes = []
  const vis = (sel) => { const r = w.box.rows(), at = sel === '.sd__end' ? r.all - 1 : r.all - VH * 0.7; return Math.max(0, Math.min(1, (w.box.top + VH - at) / (sel === '.sd__end' ? 1 : VH * 0.7))) }
  const look = () => eyes.slice().forEach((e) => { const v = Math.round(vis(e.sel) * 20) / 20; if ((e.v || 0) !== v) { e.v = v; e.f({ intersectionRatio: v }) } })   // 微信：一开始就看不见的（0，和 initialRatio 一样）不回话
  const sync = () => {
    const d = w.page.data, way = d.dice && d.dice.way
    if (!way) { if (c) { c.gone(); c = null; eyes = [] } return }
    if (c) { if (JSON.stringify(c.data.data) !== JSON.stringify(way)) c.setData({ data: way }); return }
    c = component(path.join(X, 'pages/playrun/components/story-side/index'), { show: true, look: 'stardust', pal: 'default', reduced: !!d.reducedMotion, data: way })
    c.createIntersectionObserver = () => { const mine = []; return { relativeToViewport() { return this }, observe(sel, f) { const e = { sel, f }; mine.push(e); eyes.push(e) }, disconnect() { eyes = eyes.filter((e) => !mine.includes(e)) } } }
    c.createSelectorQuery = () => { let f, sel; const q = { select: (s) => { sel = s; return q }, fields: (o, g) => { f = g; return q }, exec: () => { const s = sel, g = f; setImmediate(() => g(s === '.sd__end' ? { left: 0, top: w.box.rows().all - w.box.top - 1, width: 390, height: 1 } : { left: 30, top: 400, width: 330, height: 30, fontSize: '24px' })) } }; return q }
    c.on.act = (e) => { w.log.push('way ' + e.detail.type); w.page.onDiceAct(e) }
    c.up()
  }
  const set = w.page.setData; w.page.setData = (p, cb) => { set(p, cb); sync() }
  const id = setInterval(look, 2); return { get c() { return c }, stop() { clearInterval(id); if (c) c.gone() } }
}
const COVER = new Function('d', 'with (d) { return !!(' + /\{\{([^{}]*'is-covered'[^{}]*)\}\}/.exec(require('node:fs').readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'))[1] + ') }')   // 整屏盖住、故事不可见：直接拿 index.wxml 那一句来算
/** 现在屏上有哪几层。照 index.wxml 的显示条件，只看数据 */
function layers(w) {
  const d = w.page.data, k = d.playKit || {}, up = [], hid = !d.chapterFull || COVER(d) || (d.dice.on && d.dice.veil) || (d.quiz.veil && k.quiz && k.show) || (d.chapterGate.show && !d.chapterGate.held)
  if (d.sheet && d.sheet.show) up.push('老卡')
  if (d.screen === 'gamePlay') up.push('老任务页')
  if (d.kitStart && d.kitStart.show) up.push('开始弹窗')
  if (k.kit && !k.quiz && k.show) up.push('老面板')
  if (!hid) {
    up.push('故事')
    const seen = w.box.rows().filter((r) => !r.old && r.y + r.h > w.box.top && r.y < w.box.top + VH)
    if (seen.some((r) => r.p.kind === 'kit') && k.kit && !k.quiz) up.push('老面板')
    seen.filter((r) => r.p.kind === 'game').forEach((r) => up.push('卡' + (Number(r.p.nodeId) - 9000)))
  }
  const c = w.shell; if (c && c.data.on) up.push('题')
  return up.length ? up : ['空']
}
async function start(o) {
  o = Object.assign({ dice: true, rolls: [15, 19, 18] }, o)
  let real = null; const make = H.makePage; H.makePage = (c, r) => { H.makePage = make; real = c.arrive; return make(c, r) }
  const serve = o.body; let far = false; o.body = (d) => { if (far) d.routeState.sessionId = '71'; if (serve) serve(d); if (o.cut) d.chapters.forEach((c) => { const n = c.blocks.findIndex((b) => b.type === 'node' && !(d.nodes.find((x) => x.nodeId === b.nodeId) || {}).done); if (n >= 0) c.blocks = c.blocks.slice(0, n + 1) }) }   // 真服务器只给到第一个没做完的站
  const w = await open(o), page = w.page; w.lag = 0; w.box = box(w); w.side = side(w)
  const send = w.app.sendRequest; w.app.sendRequest = (r) => (w.lag ? setTimeout(() => send(r), w.lag) : send(r))
  // 到站走真的 arrive：请求发出去，回执按假服务器的样子回
  const come = page.arrive; w.deaf = false
  const raw = w.app.sendRequest; w.app.sendRequest = (r) => { if (r.url === '/api/play/action-context') { r.success({ code: 200, data: { routeSessionId: String(page._routeState.sessionId), expectedRouteVersion: w.done.size + 1 } }); return undefined } if (r.url !== '/api/play/arrive' && r.url !== '/api/play/action-receipt') return raw(r);   // 没说清送没送到的，再点一次先问原来那一份
    w.log.push('POST ' + r.url); const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; setTimeout(() => {
    if (w.deaf) { r.fail({ errMsg: 'request:fail' }); return }
    const done = page.onComplete; let got = null; page.onComplete = (_, d) => { got = d }; come(q.nodeId); setTimeout(() => { page.onComplete = done; r.success({ code: 200, intentTerminal: true, data: got }) }, 20) }, w.lag); return undefined }
  page.arrive = real; page._playOwner = '1'; page._boundPlayOwner = () => '1'
  page.refreshRouteState = () => new Promise((ok) => setTimeout(() => ok(!w.deaf), w.lag))   // 到站以前先重读一次路线：也慢
  if (o.jump) { const set = page.setData; page.setData = (p, cb) => { const re = 'chapterParas' in p && page.data.chapterFull && w.jumpy; set(p, re ? function () { w.box.put(0, 'jump'); if (cb) cb.call(this) } : cb) } }
  /** 每 50 毫秒看一眼（页面里的时间） */
  w.film = () => { const t0 = Date.now(), l = []; let on = true; (async () => { let next = t0; while (on) { if (Date.now() >= next) { l.push({ at: Date.now() - t0, up: layers(w), top: Math.round(w.box.top) }); next += 50 } await sleep(2) } })(); return { l, t0, stop() { on = false; return l } } }
  w.line = (l) => { const o = []; l.forEach((x) => { const s = x.up.join('+') + '@' + x.top; if (!o.length || o[o.length - 1].s !== s) o.push({ s, at: x.at }) }); return o.map((x) => x.at + ' ' + x.s).join(' → ') }
  const begin = w.opening; w.opening = async () => { await begin(); far = true; page.loadData(); await sleep(40) }   // 局号要像真的：有局号才会在到站以前先重读一次路线
  w.clear = () => page.setData({ 'chapterGate.show': false, 'storyIntro.show': false })
  /** 章节门：像玩家那样一扇扇点开，等正文真的露出来 */
  w.door = async () => { for (let i = 0, calm = 0; i < 60 && calm < 6; i += 1) { if (page.data.chapterGate.show) { calm = 0; page.continueChapterGate() } else calm += 1; await sleep(20) } w.clear() }
  const shut = w.close; w.close = () => { w.side.stop(); shut() }
  return w
}
module.exports = { start, KINDS, sleep, now, layers, X, VH, TALL }
