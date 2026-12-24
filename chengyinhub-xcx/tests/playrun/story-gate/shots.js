'use strict'
// 「去起点」卡、重进那一屏。真故事页在浏览器里跑，2 倍。浏览器画的，Skyline 和真机没有验。
// 用法：W=390 H=844 node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --state 去起点,重进 --look all --only mini --out <放哪>
//       改前的：在旧代码的检出里跑它自己的 ../m7-q/shoot.js，--more 指到这一份，前面加 NAME=改前
const fs = require('node:fs'), path = require('node:path'), W = +(process.env.W || 390), H = +(process.env.H || 844), read = fs.readFileSync
fs.readFileSync = (f, ...a) => { const s = read(f, ...a); return typeof s === 'string' && /m7-n[\\/]shoot\.js$/.test(String(f)) ? s.replace('W = 390', 'W = ' + W) : s }   // 截图台的宽写死了 390
function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), N = process.env.NAME || '改后'
  const prep = (back) => (srv) => {
    z.prep('image', true)(srv); const old = srv.answer, next = () => [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !srv.done.has(i)), rs = () => old({ method: 'GET', url: '/api/play/nodes' }).data.routeState
    if (back) { const own = (op, data) => { let r; srv.adv.serve({ method: 'POST', url: '/api/play/advanced/' + op, data, success: (x) => { r = x }, fail() {}, successStatusAbnormal: (x) => { r = x } }); return r }, s = own('start', { nodeId: 9001 }).data; own('action', { sessionId: s.sessionId, version: s.version, action: 'QA_ANSWER', idempotencyKey: 'k', payload: { optionId: 'abcdefgh'[z.DEFS.image.right.index] } }) }   // 上次答对了，没点「继续」
    srv.answer = (r) => {
      if (r.url === '/api/play/route-state') return { code: 200, data: { routeState: rs() } }
      if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: rs().sessionId, expectedRouteVersion: srv.done.size + 1 } }
      if (r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; srv.stop(Number(q.nodeId) - 9000, 'image'); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', routeState: rs() } } }
      const res = old(r)
      if (r.url === '/api/play/nodes') { res.data.chapters.forEach((c) => c.blocks.forEach((b) => { delete b.locationRequired })); res.data.nodes.forEach((x) => { x.latitude = 31.2 + x.sortId * 0.004; x.longitude = 121.4; x.present = 'fullscreen'; x.address = x.address || '中山东一路 12 号' }) }
      if (/^\/api\/play\/advanced/.test(r.url) && res && res.data && res.data.playKit) res.data.present = 'fullscreen'
      if (res && res.data && res.data.road) res.data.leg = { stop: res.data.road.now, thing: 'mailbox', part: 'stamp', play: 'toss', paper: 'card' }
      return res
    }
  }
  const shot = (what, back) => ({ prep: prep(back), async mini(m) {
    if (back) await m.ev((o) => { window.__back = o }, { intro: true, gates: ['701'], pos: { chapterId: '701', i: 1, nodeId: '' }, openNodeId: '9001', owe: '9001', startChoice: { startMode: 'DESK' }, mine: { 9001: { img: 'https://shot.test/assets/sample/radio.jpg', echo: { look: '', pal: '', misses: 0, clean: true }, said: { lines: ['就是这张船票。'], images: [], remember: '' } } } })   // 这台手机上次记下的
    await m.until("d.dice.scene === 'story' && d.chapterFull && d.nextNode", '进故事'); await m.adv(2600, 32); if (await m.is('d.chapterGate.show')) await m.ev(() => window.M7N.self.continueChapterGate())
    await m.until("!d.chapterGate.show && d.order === 'read'", '翻开这一章'); await m.adv(6000, 32)
    await m.ev(() => { const M = window.M7N, e = document.querySelector('#phone .chfull__scroll'); M.self.setData({ paraLimit: 99 }); e.scrollTop = 1e6; e.dispatchEvent(new Event('scroll')) }); await m.adv(2500, 32); await m.ev(() => { document.querySelector('#phone .chfull__scroll').scrollTop = 1e6 }); await m.adv(1200, 32)
    await m.ev((u) => { const s = window.M7N.self; if (s.data.dice.at) s.setData({ 'dice.obj': u }) }, 'https://shot.test/assets/sample/clock.jpg'); await m.adv(300, 32); await m.ev(() => window.SHOT.run(0))   // 小物件的图在线上，截图台取不到：拿一张样例图占那个位置
    const look = await m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1])
    // 白底深字的按钮：字上有没有影，按浏览器算出来的说；小物件压没压到字和按钮
    console.log(what, look, W, N, JSON.stringify(await m.ev(() => { const q = (s) => [...document.querySelectorAll('#phone .chfull__scroll ' + s)], r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round) }, o = q('.dice-obj')[0], d = window.M7N.self.data
      const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect() }, hit = o ? q('.nxd text, .nxd .nxd__k, .nxd .gos__t, .nxd .nxd__lk, .gos__a > *').filter((e) => { const a = box(e), b = o.getBoundingClientRect(); return a.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top }).map((e) => e.textContent) : []
      return { 影: q('.btn__label').map((e) => [e.textContent.trim(), getComputedStyle(e).textShadow]), 物: o && r(o), 压到: hit, 卡: q('.nxd').length, 做完: d.nodes.filter((n) => n.done).length, 末段: d.chapterParas.slice(-2).map((p) => p.kind), next: !!document.querySelector('#phone #diceNext') } })))
    fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${what}-${look}-${W}-${N}.jpg`), await m.page.screenshot({ type: 'jpeg', quality: 84 }))
  } })
  STATES.去起点 = shot('去起点'); STATES.重进 = shot('重进', true)
}
// 本机存储自己管一份：重进那一屏要带着上次存的
const STORE = "getStorageSync: (k) => { const S = window.__st = window.__st || {}, m = /^cy_story_resume:.*:r(\\d+)$/.exec(k), v = k in S ? JSON.parse(S[k]) : ''; return m && window.__back ? Object.assign({ runId: m[1] }, window.__back, v || {}) : v }, setStorageSync: (k, v) => { (window.__st = window.__st || {})[k] = JSON.stringify(v) }, removeStorageSync: (k) => { delete (window.__st || {})[k] }, "
module.exports = { states, H, wx: STORE + 'getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })' }
