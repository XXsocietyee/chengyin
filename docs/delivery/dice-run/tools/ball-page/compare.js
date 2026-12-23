#!/usr/bin/env node
'use strict'
/* 恢复球：左网页右小程序，同一颗随机种子、同一串手势、同一格时间，逐帧对球的位置，再截同一毫秒。
   node compare.js --site <proto/run/site> --pets <pet-art/peng> --out <目录> [--k hp|sta] [--hand] [--reduced] [--look a,b] [--at 100,700] [--size 390x844] [--until end] [--log] [--slow 每秒 60 格，只看拖尾]
   只在这里改：两边的随机数换成同一串，网页手机的圆角去掉。产品代码一个字不动。
   小程序的底图：网页同一毫秒把球那一层藏掉截一张，垫在小程序下面；字单独一层，按组件发的 page.quiet 退、回。 */
const fs = require('node:fs'), path = require('node:path')
const XCX = path.resolve(__dirname, '../../../../../chengyinhub-xcx'), SHOT = path.join(XCX, 'scripts/dice-shot')
const { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js')), { buildPage } = require(path.join(SHOT, 'page.js'))
const F = (process.argv.includes('--slow') ? 1000 / 60 : 1000 / 120) + 1e-7, SEED = 5
const o = { looks: ['stardust', 'paper', 'survival', 'cyber'], k: 'hp', w: 390, h: 844, at: [], pal: 'default' }
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
  const k = a[i].slice(2)
  if (['hand', 'reduced', 'log', 'slow'].includes(k)) o[k] = true
  else { const v = a[++i]; if (k === 'look') o.looks = v.split(','); else if (k === 'at') o.at = v.split(',').map((x) => (/^\d+$/.test(x) ? +x : x)); else if (k === 'size') [o.w, o.h] = v.split('x').map(Number); else o[k] = v }
}
/** 手势：1.2 秒按下，每 25 毫秒一格，左右来回带一点上下；4 秒松手，歇 0.4 秒再来 */
const hand = (n) => { const t = n * 25; if (!o.hand || t < 1200) return null; const u = (t - 1200) % 3200, x = 195 + Math.sin(u / 95) * 88, y = 420 + Math.sin(u / 170) * 60; return u === 0 ? ['down', x, y] : u < 2800 ? ['move', x, y] : u === 2800 ? ['up', x, y] : null }

async function web(browser, look, dir) {
  const { page, errors, close } = await openPage(browser, { w: 1440, h: 1000, scale: 2, mounts: { '/': o.site } })
  const src = fs.readFileSync(path.join(o.site, 'run.js'), 'utf8'), i = src.indexOf('const HEAL ='), j = src.indexOf('const _hz = hpZero', i)
  if (i < 0 || j < 0) throw new Error('网页源码变了，找不到恢复球那一段')
  await page.route(/\/run\.js(\?|$)/, (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: src.slice(0, i) + src.slice(i, j).replace(/Math\.random\(\)/g, 'window.__br()') + src.slice(j) }))
  await page.addInitScript(() => { const all = document.getAnimations.bind(document); document.getAnimations = () => all().filter((x) => !x.timeline || x.timeline instanceof DocumentTimeline) })   // 跟着滚动走的那几个，假时间推不动
  await page.addInitScript(`${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);${require(path.join(XCX, 'pages/playrun/components/run-ball/engine/sim.js')).rng.toString()};window.__br=rng(${SEED});`)
  await page.goto(`${SITE}/index.html`)
  await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 })
  await page.evaluate(async ([l, p, reduced, k]) => {
    while (GAMES.length < 5) GAMES.push(GAMES[0])
    await __vt.adv(64, 32); RP.set(0, l, p); RP.go('snd'); await __vt.adv(2400, 60)
    document.querySelectorAll('.swal2-container').forEach((e) => e.remove())
    const s = document.createElement('style'); s.textContent = '#ph{border-radius:0!important;-webkit-mask-image:none!important;mask-image:none!important;box-shadow:none!important}.k-bg .bb,.k-bg :is(.rd,.pt,.jn,.hud2,.seals,.gauge,.lamp,.walkpill,.eggb,.fl){visibility:hidden!important}.k-story .bb{visibility:hidden!important}.k-story :is(.rd,.pt,.jn,.hud2,.seals,.gauge,.lamp,.walkpill,.eggb,.fl){transition:none!important}'; document.head.append(s)
    if (reduced) ph().classList.add('reduced')
    RUNS[S.g.id].ball = { hp: 2, sta: 3, hits: 3 }; Object.assign(ST(), { hp: 5, sta: 9, luck: 4 }, { [k]: 0 })
  }, [look, o.pal, o.reduced, o.k])
  const box = await page.locator('#ph').boundingBox(), q = box.width / 390
  await page.evaluate((k) => { window.__t0 = performance.now(); HEAL.open(k); window.__me = HEAL.cur; window.__path = [] }, o.k)
  const shots = [], snap = async (n) => {
    const clip = { x: box.x, y: box.y, width: box.width, height: box.height }, one = async (name, cls) => {
      await page.evaluate((c) => { const p = ph(); if (c) { window.__keep = p.style.translate; p.style.translate = ''; p.classList.add(c); window.__on = p.classList.contains('bb-on'); if (c === 'k-story') p.classList.remove('bb-on') } }, cls)
      const f = path.join(dir, `${name}-${n}.png`); await page.screenshot({ path: f, clip })
      await page.evaluate((c) => { const p = ph(); if (c) { if (window.__on) p.classList.add('bb-on'); p.style.translate = window.__keep; void getComputedStyle(p.querySelector('.rd') || p).opacity; p.classList.remove(c) } }, cls); return f
    }
    shots.push({ n, web: await one('web', ''), bg: await one('bg', 'k-bg'), story: await page.evaluate(() => performance.now() - __t0 < 420 || !!__me.dead) ? await one('story', 'k-story') : path.join(dir, `bg-${n}.png`) })
  }
  await run(o.at, snap, async (n, ev) => page.evaluate(async ([n, ev, F, r, q]) => {
    const me = window.__me
    if (ev && me.el.isConnected) me.el.dispatchEvent(new PointerEvent('pointer' + ev[0], { bubbles: true, cancelable: true, pointerId: 1, clientX: r.x + ev[1] * q, clientY: r.y + ev[2] * q }))
    for (let i = 0; i < n; i++) { await __vt.adv(F, F); const m = /(-?[\d.]+)px(?: (-?[\d.]+)px)?/.exec(ph().style.translate) || [0, 0, 0]; __path.push([performance.now() - __t0, me.b.x, me.b.y, me.T.map((t) => t.n).join(''), +m[1] || 0, +m[2] || 0, me.dead ? 1 : 0, me.T.every((t) => t.gone) ? 1 : 0]) }
    return __path[__path.length - 1]
  }, [n, ev, F, box, q]))
  const way = await page.evaluate(() => __path); await close(); if (errors.length) console.log('网页报错', look, errors.slice(0, 3))
  return { shots, way }
}
/** 一格一格走。at 里的字：first 第一次撞上、full 撞满第一颗、fly+N 最后一颗撞满后 N 毫秒、win+N 最后一颗落位后 N 毫秒 */
async function run(at, snap, go) {
  const end = 30000; let first = 0, full = 0, over = 0, win = 0
  const when = (x) => { if (typeof x === 'number') return x; const [a, b] = x.split('+'), t = { first, full, fly: over, win }[a]; return t ? t + (+b || 0) : Infinity }
  const left = new Set(at)
  for (let n = 0; n * 25 < end && left.size; n++) {
    const p = await go(3, hand(n)), hits = p[3].split('').map(Number)
    if (!first && hits.some(Boolean)) first = p[0]; if (!full && hits.some((x) => x >= 3)) full = p[0]; if (!over && hits.every((x) => x >= 3)) over = p[0]; if (!win && p[7]) win = p[0]
    for (const x of left) if (p[0] >= when(x) - 12.6) { left.delete(x); await snap(String(x)) }
  }
  if (left.size) console.log('没等到', [...left])
}

async function mini(browser, look, shots, dir, html) {
  const { page, errors, close } = await openPage(browser, { w: o.w, h: o.h, scale: 2, mounts: { '/page.html': html, '/fs': '/', ['/fs' + XCX + '/__pets']: o.stage, '/__bg': dir } })
  await page.goto(`${SITE}/page.html`)
  await page.evaluate(async ([look, pal, reduced, scene, w, h, SEED, F]) => {
    await SHOT.open({ scene, look, pal, pet: 'peng', reduced, force: reduced ? ['reduced'] : [], w, h })
    const vt = SHOT.vt, find = () => { for (const e of document.querySelectorAll('#phone *')) { const i = e.inst; if (!i) continue; for (const c of [i, ...Object.values(i)]) if (c && typeof c === 'object' && c._game && c._game.sim) return c } return null }
    for (let i = 0; i < 200 && !(window.__b = find()); i++) await vt.adv(F, F)
    if (!window.__b) throw new Error('球没起来'); const T0 = 1798000000000; vt.Date.now = () => T0 + vt.now(); window.__g = window.__b._game; window.__path = []
  }, [look, o.pal, !!o.reduced, o.k, o.w, o.h, SEED, F])
  const ks = o.w / 390, by = new Map(shots.map((s) => [s.n, s])), out = []
  const snap = async (n) => {
    const s = by.get(n); if (!s) return
    await page.evaluate(async (q) => { for (const [sel, u] of q) { const im = new Image(); im.src = u; await im.decode(); const e = document.querySelector(sel); if (e) e.style.backgroundImage = `url(${u})` } await SHOT.vt.paint() }, [['.pg__bg', '/__bg/' + path.basename(s.bg)], ['.pg__story', '/__bg/' + path.basename(s.story)]])
    const f = path.join(dir, `mini-${n}.png`); await page.locator('#phone').screenshot({ path: f }); out.push({ ...s, mini: f })
  }
  let skip = false
  await run(o.at, snap, async (n, ev) => { const r = await page.evaluate(async ([n, ev, F, skip, ks]) => {
    const g = window.__g, b = window.__b, vt = SHOT.vt, T = g.sim.T
    if (ev && b._game) { const p = { clientX: ev[1] * ks, clientY: ev[2] * ks }; if (ev[0] === 'up') b.onUp({ touches: [], changedTouches: [p] }); else b[ev[0] === 'down' ? 'onDown' : 'onMove']({ touches: [p], changedTouches: [p] }) }
    for (let i = 0; i < n; i++) { if (!(skip && i === 0)) await vt.adv(F, F); const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px/.exec(b.data.lean) || [0, 0, 0]; window.__e = (window.__e || 0) + F; __path.push([__e, g.sim.b.x, g.sim.b.y, T.map((t) => t.n).join(''), +m[1], +m[2], g.phase === 'bye' || g.phase === 'over' ? 1 : 0, T.every((t) => t.gone) ? 1 : 0, g.now]) }
    return __path[__path.length - 1]
  }, [n, ev, F, skip, ks]); skip = false; return r })
  const way = await page.evaluate(() => __path), rep = await page.evaluate(() => SHOT.report()); await close()
  const bad = [...new Set([...errors, ...rep.errors])]; if (bad.length) console.log('小程序报错', look, bad.slice(0, 5))
  return { shots: out, way, events: rep.events }
}
/** 两边的路差多少，第几毫秒开始分开 */
function diff(a, b) {
  const n = Math.min(a.length, b.length); let max = 0, split = null, lean = 0
  for (let i = 0; i < n; i++) { const d = Math.min(...[-1, 0, 1].map((j) => (b[i + j] ? Math.hypot(a[i][1] - b[i + j][1], a[i][2] - b[i + j][2]) : 1e9))); if (split === null) { max = Math.max(max, d); if (d > 12) split = Math.round(a[i][0]) } lean = Math.max(lean, Math.min(...[-4, -3, -2, -1, 0, 1].map((j) => (b[i + j] ? Math.hypot(a[i][4] - b[i + j][4], a[i][5] - b[i + j][5]) : 1e9)))) }
  const mark = (p, f) => { const i = p.findIndex(f); return i < 0 ? null : Math.round(p[i][0]) }, first = (q) => +q[3].split('').some(Number), over = (q) => q[3].split('').every((x) => +x >= 3)
  return { frames: n, maxPx: +max.toFixed(2), split, leanPx: +lean.toFixed(2), leanMax: +Math.max(...a.map((q) => Math.abs(q[4]))).toFixed(1), first: [mark(a, first), mark(b, first)], over: [mark(a, over), mark(b, over)], land: [mark(a, (q) => q[7]), mark(b, (q) => q[7])], close: [mark(a, (q) => q[6]), mark(b, (q) => q[6])] }
}
;(async () => {
  // 小程序的宠物图：缺的动作用网页自己的
  o.stage = path.join(path.resolve(o.out), '_pets'); fs.mkdirSync(o.stage, { recursive: true })
  for (const [dir, list] of [[path.join(o.site, 'pet')], [o.pets]].map(([d]) => [d, fs.readdirSync(d)])) list.filter((f) => f.endsWith('.webp')).forEach((f) => { for (const t of ['', 'peng/']) { fs.mkdirSync(path.join(o.stage, t), { recursive: true }); fs.copyFileSync(path.join(dir, f), path.join(o.stage, t, f.replace('.webp', '@small.webp'))) } })
  const page = buildPage(__dirname, true), html = page.html.replace('seed: Date.now() % 1e9', 'seed: ' + SEED), browser = await launch(), book = {}
  if (html === page.html) throw new Error('小程序的种子没换上')
  try {
    await Promise.all(o.looks.map(async (look) => {
      const dir = path.resolve(o.out, look); fs.mkdirSync(dir, { recursive: true })
      const a = await web(browser, look, dir), b = await mini(browser, look, a.shots, dir, html)
      book[look] = { ...diff(a.way, b.way), shots: b.shots.map((s) => s.n) }; console.log(look, JSON.stringify(book[look]))
      if (o.log) fs.writeFileSync(path.join(dir, 'way.json'), JSON.stringify({ web: a.way, mini: b.way, events: b.events }))
    }))
    fs.writeFileSync(path.join(o.out, 'book.json'), JSON.stringify(book, null, 1))
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exitCode = 1 })
