'use strict'
// 并排图:左网页原型(原样跑),右小程序真的弹层 + 真的 openMapPopup。两边同一站、同一个人走到的位置。
// 用法:node tests/playrun/m7-nav/shots.js <proto/dice-run 的检出目录> [主题,…]
// 小程序的底图是把网页自己画的那张街区图存下来当「烘好的路线图」,街名也取自网页那张假地图,没有真实路线。
const fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), D = path.join(X, 'scripts/dice-shot'), OUT = path.join(__dirname, 'shots')
// 返回手势那个组件(page-container)不画东西,截图工具没有它:读到时换成空的
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (/components\/cy\/back-guard\/index\.wxml$/.test(String(f)) ? '<view />' : read(f, ...a))
const { SITE, launch, openPage } = require(path.join(D, 'browser.js')), { buildPage } = require(path.join(D, 'page.js'))
const { manifest, pageData, ll } = require('./sample.js')
const PROTO = path.join(path.resolve(process.argv[2] || '../proto'), 'proto/run/site'), LOOKS = (process.argv[3] || 'stardust,paper,survival,cyber').split(',')
const DONE = +(process.env.DONE || 3), NAME = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, FROM = 0.12, TIMES = [0, 300, 600, 900, 1200]

/* global RP, S, GAMES, cityLayout, playerPos, mapPopup, drawProcedural, drawLabels, MAPKIND, guidance, routeDist, __vt */
async function web(b, look) {
  const { page, close } = await openPage(b, { w: 1440, h: 1000, mounts: { '/': PROTO } })
  // 跟着滚动走的动画没有时刻可拨,跳过(只在内存里改,工具文件不动)
  await page.addInitScript(fs.readFileSync(path.join(D, 'vtime.js'), 'utf8').replace("if (a.playState !== 'running') return;", "if (a.playState !== 'running' || (a.timeline && a.timeline !== document.timeline)) return;") + ';window.__vt=makeVTime(true);')
  await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 })
  const adv = (ms, f) => page.evaluate(([n, k]) => window.__vt.adv(n, k), [ms, f || 16]), shot = () => page.locator('#ph').screenshot()
  await page.evaluate(() => { while (GAMES.length < 5) GAMES.push(GAMES[0]) }); await adv(64)
  await page.evaluate((l) => { RP.set(0, l, 'default'); RP.go('side', '') }, look); await adv(1500, 80)
  // 站到第 DONE 站之后,人在这一段走了 FROM。米数按网页自己「1 图上像素 = 0.5 米」统一(样例里每站的米数是随手编的,和图对不上)
  const info = await page.evaluate(([done, from]) => {
    S.stops.forEach((s, i) => { s.done = i < done }); S.si = done; const L = cityLayout(S.g), len = routeDist(L, done + 1) - routeDist(L, done), st = S.stops[done]
    st.m = len * 0.5; st.min = Math.max(1, Math.round(st.m / 70)); S._readP = from; S.inEnding = false
    const was = window.playerPos; window.playerPos = (l, p) => { window.__sim = p; return was(l, p) }
    const bake = (kind) => { const c = document.createElement('canvas'); c.width = c.height = 1600; const x = c.getContext('2d'), M = MAPKIND[kind]; x.fillStyle = M.bg; x.fillRect(0, 0, 1600, 1600); drawProcedural(x, L, M, 1); drawLabels(x, 1600, 1600, L, M, { x: 800, y: 800, s: 1, rot: 0 }, 1); return c.toDataURL('image/jpeg', 0.92) }
    const steps = L.path.slice(1, -1).map((p, i) => ({ name: guidance(L, 0, 0) && (Math.abs(L.path[i + 2].x - p.x) > Math.abs(L.path[i + 2].y - p.y) ? L.hName[Math.round(p.y / 140)] : L.vName[Math.round(p.x / 140)]), at: [p.x, p.y] }))
    mapPopup(); return { path: L.path, stopPts: L.stopPts, km: L.cum[L.cum.length - 1] * 0.5 / 1000, img: bake(S.mapKind), kind: S.mapKind, steps, total: S.stops.length, names: S.stops.map((s) => s.n.name) }
  }, [DONE, FROM])
  await adv(900); const at = () => page.evaluate(() => { const L = cityLayout(S.g), p = playerPos(L, window.__sim); return { x: p.x, y: p.y, sim: window.__sim } })
  const frames = []; for (let i = 0; i < TIMES.length; i += 1) { if (i) await adv(300); frames.push({ at: await at(), png: await shot() }) }
  const text = await page.evaluate(() => document.querySelector('#ph .sh').innerText)
  await page.locator('#ph .mapv').click(); await adv(400); const all = { at: await at(), png: await shot() }
  await close(); return { info, frames, all, text }
}

async function mini(b, look, w) {
  const { page, errors, close } = await openPage(b, { w: 390, h: 844, mounts: { '/page.html': buildPage(path.join(__dirname, 'page'), true).html, '/fs': '/' } })
  await page.goto(SITE + '/page.html'); const L = { path: w.info.path, stopPts: w.info.stopPts }, kind = w.info.kind === 'light' ? 'light' : 'dark', out = {}
  const step = (s) => page.evaluate((q) => window.SHOT.live.step(q), s), adv = (ms) => page.evaluate((n) => window.SHOT.run(n), ms), shot = async () => { await adv(0); return page.locator('#phone').screenshot() }
  const open = async (p) => { await page.evaluate((l) => window.SHOT.open({ scene: '弹层', look: l, pal: 'default', pet: 'peng', force: [], w: 390, h: 844 }), look); await step({ props: { page: p, lookClass: 'look--' + look + ' look-palette--default' } }); await step({ call: ['begin'] }); await adv(1300) }
  const data = pageData(L, DONE), man = (steps) => manifest(L, { km: w.info.km, steps }), one = (at) => ll(at.x, at.y)
  const base = { data, kind, img: w.info.img, at: one(w.frames[0].at) }
  await open({ ...base, manifest: man(w.info.steps) }); out.frames = []
  for (let i = 0; i < TIMES.length; i += 1) { if (i) { await step({ call: ['walkTo', one(w.frames[i].at)] }); await adv(300) } out.frames.push(await shot()) }
  out.text = await page.evaluate(() => document.querySelector('.sh__in').innerText)
  await step({ call: ['walkTo', one(w.all.at)] }); await step({ tap: '.mapv' }); await adv(700); out.all = await shot()
  await open({ ...base, manifest: man() }); out.noName = await shot()
  await open({ ...base, coords: data.nodes.map((n) => [n.lng, n.lat]) }); out.line = await shot(); await step({ tap: '.mapv' }); await adv(700); out.lineAll = await shot()
  await open({ ...base, coords: data.nodes.map((n) => [n.lng, n.lat]), at: null }); out.noFix = await shot()
  const rep = await page.evaluate(() => window.SHOT.report()); out.bad = [...new Set([...rep.errors, ...errors])]; await close(); return out
}

/** cells:[[字, png], …] 排成行;crop 只留这一截(390 宽下的像素);第三个数是往下挪多少(两边卡高不同) */
async function sheet(b, file, rows, crop) {
  const [y, h] = crop || [0, 844], src = (p) => 'data:image/png;base64,' + p.toString('base64'), page = await b.newPage({ viewport: { width: 100, height: 100 }, deviceScaleFactor: 2 })
  await page.setContent(`<style>body{margin:0;display:inline-block;background:#6f7176;color:#fff;font:600 13px "Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif}td{padding:6px}p{margin:0 0 4px}i{display:block;width:390px;height:${h}px;overflow:hidden}img{width:390px;display:block}</style><table>${rows.map((r) => '<tr>' + r.map(([t, p, up = 0]) => `<td><p>${t}</p><i><img src="${src(p)}" style="margin-top:${up - y}px"></i></td>`).join('') + '</tr>').join('')}</table>`)
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  let q = 86, j; do { j = await page.locator('table').screenshot({ type: 'jpeg', quality: q }); q -= 6 } while (j.length > 198e3 && q > 30)
  fs.writeFileSync(path.join(OUT, file), j); console.log(file, Math.round(j.length / 1024) + ' KB', '质量 ' + (q + 6)); await page.close()
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await launch(); let bad = 0
  await Promise.all(LOOKS.map(async (l) => {
    const w = await web(b, l), m = await mini(b, l, w), n = NAME[l]
    console.log(`\n${n}\n网页:${w.text.replace(/\s+/g, ' ')}\n小程序:${m.text.replace(/\s+/g, ' ')}`); m.bad = m.bad.filter((x) => !/clip-path：Skyline 没有这个属性/.test(x))   // 卡壳和纸本按钮原有的 clip-path,不归这里
    if (m.bad.length) { bad += 1; console.log(n, m.bad) }
    await sheet(b, `${l}-跟随.jpg`, [[['网页 · ' + n, w.frames[0].png], ['小程序 · ' + n, m.frames[0]]]])
    await sheet(b, `${l}-没有路线图.jpg`, [[['网页 · ' + n, w.frames[0].png], ['小程序 · 没有烘好的路线图', m.line]]])
    if (l === 'stardust') {
      await sheet(b, '连续几帧.jpg', [0, 1, 2, 3].map((i) => [['网页 · ' + TIMES[i] + ' 毫秒', w.frames[i].png], ['小程序 · ' + TIMES[i] + ' 毫秒', m.frames[i], 35]]), [185, 400])
      await sheet(b, '全段.jpg', [[['网页 · 全段', w.all.png], ['小程序 · 全段', m.all], ['小程序 · 没有路线图 · 全段', m.lineAll]]])
      await sheet(b, '没有街名-没有定位.jpg', [[['小程序 · 清单里没有街名(现在线上的样子)', m.noName], ['小程序 · 没有路线图也没有定位', m.noFix]]])
    }
  }))
  await b.close(); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
