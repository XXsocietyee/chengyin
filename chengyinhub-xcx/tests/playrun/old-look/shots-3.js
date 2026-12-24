'use strict'
// 八处要紧的地方，四套各拍一张大图。截图台、假服务器、走法都是 shots.js 那一份，这里只写走到哪、停在哪。浏览器画的，Skyline 和真机没有验。
// 用法：同 shots.js，--more shots-3.js --state 一,二,三,四,五,六,七；拼图 node shots-3.js --join <拍好的> <放哪>
const fs = require('node:fs'), path = require('node:path'), base = require('./shots.js'), TIME = '距活动结束 90 分钟'
const CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
const NAME = { 1: '1-章首下一站的卡', 2: '2-提示条', 3: '3-得到徽章', 4: '4-一章走完的左上角', 5: '5-落卡逐格', 6: '6-开场路线图', 7: '7-这一趟的记录', 8: '8-小地图圆心' }
function states(STATES, z) {
  const { OUT, prep, look, self, read, foot, shell } = base.states({}, z)
  const cut = async (m, n, name) => { await m.ev(() => window.SHOT.run(0)); await m.ev(() => window.DRAW && window.DRAW()); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${await look(m)}-${n}-${name}.png`), await m.page.screenshot({ type: 'png' })) }
  const roll = (m, to) => m.ev((t) => { const e = document.querySelector('#phone .chfull__scroll'); e.scrollTop = t; e.dispatchEvent(new Event('scroll')) }, to)
  /** 页面此刻的几个数，看图拿不准时对 */
  const say = async (m, t) => console.log('量', await look(m), t, JSON.stringify(await m.ev(() => { const d = window.M7N.self.data, r = (s) => { const e = document.querySelector('#phone ' + s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round) }; return { edge: d.dice.edge, mode: d.dice.next && d.dice.next.mode, off: d.dice.next && d.dice.next.off, soft: d.dice.soft, card: r('.nc'), title: r('.chh__t') || r('.chh'), bar: r('.play-timebar') || r('cy-offline-banner') || r('.cob'), compass: r('.fx-story__compass'), top: document.querySelector('#phone .chfull__scroll').scrollTop } })))
  const arrive = async (m) => {   // 第七站：开题、答对、点「继续」。做完这一章还有下一站，卡才会落下来
    const host = "(M.self.selectComponent('#cy-modal-host') || { data: {} }).data"; await self(m, 'p.goStop(9007)')
    for (let k = 0; k < 40 && !(await m.is(z.PH + " === 'play'")); k += 1) { if (await m.is(host + '.show')) await self(m, "p.selectComponent('#cy-modal-host').onConfirm()"); await m.adv(500, 32) }
    await shell(m, 'c.onAnswer({ detail: { answer: a } })', z.DEFS.dot.right); await m.until(z.PH + " === 'read'", '读回复', 30000); await m.adv(3200, 32); await shell(m, 'c.onNext()'); await m.until('d.doneCount === 7', '7/8', 20000)
  }
  STATES.一 = { prep: prep(0), async mini(m) {
    await read(m); await roll(m, 0); await m.until("d.dice.next && d.dice.next.mode === 'open'", '卡弹出来', 12000).catch(() => self(m, 'p._next.open()')); await m.adv(1200, 16); await say(m, '章首'); await cut(m, 1, '卡开着')
  } }
  STATES.二 = { prep: prep(4), async mini(m) {
    await read(m); await self(m, 'clearInterval(p._endCdT)')
    for (const [t, on, off] of [['断网', 'p.setData({ netOff: true })', 'p.setData({ netOff: false })'], ['路线没同步', "p._showRouteRetry('路线状态暂未同步')", "p.setData({ routeNotice: '' })"], ['倒计时', `p.setData({ timeBanner: '${TIME}' })`, "p.setData({ timeBanner: '' })"]]) {
      await self(m, on); await m.adv(3800, 32); await roll(m, 0); await m.adv(900, 32); await say(m, t + '章首'); await cut(m, 2, t + '-章首'); await roll(m, 260); await m.adv(900, 32); await say(m, t + '半路'); await cut(m, 2, t + '-半路'); await self(m, off); await m.adv(1200, 32)
    }
  } }
  STATES.三 = { prep: prep(6), async mini(m) {
    await read(m); await arrive(m); let was = 0
    for (const t of [500, 1500, 3000, 5000, 8000]) { await m.adv(t - was, 32); was = t; await cut(m, 3, String(t).padStart(4, '0') + '毫秒') }
    await say(m, '徽章'); await self(m, 'p.toggleSessionTools()'); await m.adv(1600, 32); await cut(m, 3, '再点开更多'); await self(m, 'p.toggleSessionTools()'); await m.adv(1600, 32)
    await self(m, 'p.closeRewardDrop()'); await m.adv(3000, 32); await cut(m, 3, '点了继续'); await say(m, '点了继续')
  } }
  STATES.四 = { prep: prep(2), async mini(m) {
    await read(m); await self(m, 'p._setNav(true)'); await m.adv(1200, 32); await cut(m, 8, '小地图')
    console.log('自己的记号', await look(m), await m.ev(() => document.querySelectorAll('#phone .radar__me').length), JSON.stringify(await m.ev(() => { const d = window.M7N.self.data; return { navMap: d.navMap, navFar: d.navFar, radarImg: !!d.radarImg, player: d.fmPlayer } })))
    await self(m, 'p.foldNavMap()'); m.srv.stop(3, 'order'); await self(m, 'p.loadData()'); await m.adv(3000, 32); await roll(m, 0); await m.adv(800, 32); await say(m, '走完'); await cut(m, 4, '走完'); await self(m, 'p._setNav(true)'); await m.adv(1200, 32); await cut(m, 4, '走完-小地图开着')
  } }
  STATES.五 = { prep: prep(4), async mini(m) {
    await read(m); await self(m, 'p.setData({ paraLimit: 99 })'); await m.adv(200, 32); await self(m, "p._next && p._next.open && p._next.open()"); await m.adv(900, 32)
    const all = await m.ev(() => { const e = document.querySelector('#phone .chfull__scroll'); return e.scrollHeight - e.clientHeight }); for (let y = 0; y < all + 24 && !(await m.is('d.dice.soft')); y += 24) { await roll(m, Math.min(y, all)); await m.adv(32, 16) }   // 一路划下来，不是跳下来：每行走到屏上才显出来
    for (let t = 0; t < 9000 && !(await m.is('d.dice.soft')); t += 16) await m.adv(16, 16)   // 起飞那一下就开始拍
    const rows = []
    for (let i = 0; i < 20; i += 1) { await cut(m, 5, String(i * 80).padStart(4, '0')); rows.push(await m.ev(() => { const e = document.querySelector('#phone .chfull__scroll'), li = [...document.querySelectorAll('#phone .chfull__para')].filter((x) => { const b = x.getBoundingClientRect(); return b.bottom > 120 && b.top < 700 && b.height }); let o = 1; for (let x = li[0]; x && x.id !== 'phone'; x = x.parentElement) o *= +getComputedStyle(x).opacity; return [li.length, +o.toFixed(2), window.M7N.self.data.dice.next && window.M7N.self.data.dice.next.mode] })); await m.adv(80, 16) }
    console.log('逐格', await look(m), JSON.stringify(rows))
  } }
  STATES.六 = { prep: prep(-1), async mini(m) {
    await m.until("d.dice.scene === 'open'", '开局', 40000); await m.adv(2800, 32); await m.drag([195, 610, 195, 330], 240); await m.until("M.part('run-open') && M.part('run-open').data.btn", '收下', 40000); await m.adv(600, 32); await m.tap('.ro__btn')
    await m.until("M.part('run-points') && M.part('run-points').data.ready", '分点'); await m.adv(1200, 32); await m.ev(() => window.M7N.part('run-points').onGo()); await m.until('d.routeFly.show', '路线图', 30000); let was = 0
    for (const t of [200, 800, 1600, 2600, 4000, 7000]) { await m.adv(t - was, 32); was = t; await cut(m, 6, String(t).padStart(4, '0') + '毫秒') }
  } }
  STATES.七 = { prep: prep(5), async mini(m) {
    await read(m)
    const open = 'p._diceEnded = true; p._lifeEndingShown = true; p._lifeEndingShownScope = JSON.stringify([p._boundPlayOwner(), p._sessionKey(), String((p._routeState || {}).sessionId || "")]); p.openFinish()'
    await self(m, open); await m.until('d.showFinish', '记录'); await m.adv(9000, 64); console.log('记录', await look(m), JSON.stringify(await m.ev(() => { const d = window.M7N.self.data; return { card: d.routeCard.on, ready: d.routeCard.ready, err: d.routeCard.error, snap: !!d.finishSnap, line: d.fmPolyline.length, pts: d.routeMap.points.length } }))); await cut(m, 7, '有路线')
    await self(m, "p.setData({ 'routeCard.on': false, finishSnap: '', fmPolyline: [] })"); await m.adv(700, 32); await cut(m, 7, '没路线')
  } }
}
/** 每处一张：一行一套太长，四套横着排，一个时刻一行。逐格那处一套一行 */
async function join(from, to) {
  const br = await require('playwright').chromium.launch(), all = fs.readdirSync(from).filter((f) => /^\w+-[1-8]-.*\.png$/.test(f)); fs.mkdirSync(to, { recursive: true })
  for (const n of Object.keys(NAME)) {
    const rows = [...new Set(all.filter((f) => f.split('-')[1] === n).map((f) => f.replace(/^\w+?-\d-|\.png$/g, '')))].sort(), film = n === '5', w = film ? 195 : 390, cols = film ? 10 : 4; if (!rows.length) continue
    const list = film ? Object.keys(CN).flatMap((l) => rows.map((r) => [CN[l] + ' ' + r, `${l}-${n}-${r}.png`])) : rows.flatMap((r) => Object.keys(CN).map((l) => [CN[l] + ' · ' + r, `${l}-${n}-${r}.png`]))
    const p = await br.newPage({ viewport: { width: cols * (w + 8) + 8, height: 600 } })
    const page = path.join(from, `拼-${n}.html`); fs.writeFileSync(page, `<!doctype html><meta charset=utf-8><body style="margin:0;background:#777;color:#fff;font:15px/24px sans-serif"><main style="display:grid;grid-template-columns:repeat(${cols},${w}px);gap:8px;padding:4px 8px 8px">${list.map(([t, f]) => `<div>${t}${fs.existsSync(path.join(from, f)) ? `<img style="display:block;width:${w}px" src="${encodeURIComponent(f)}">` : '<br>拍不到'}</div>`).join('')}</main>`); await p.goto(require('node:url').pathToFileURL(page).href)   // 图从文件读：八十张塞进一页，浏览器会撑死
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: path.join(to, NAME[n] + '.jpg'), type: 'jpeg', quality: 80, fullPage: true }); await p.close(); console.log(NAME[n], list.length)
  }
  await br.close()
}
if (require.main === module && process.argv[2] === '--join') join(process.argv[3], process.argv[4]).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
module.exports = { states, H: base.H, wx: base.wx, patch: base.patch }
