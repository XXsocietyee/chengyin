'use strict'
// 剩下几处老样子，改前改后各拍一张。截图台、假服务器、走法都是 shots.js 那一份，这里只写走到哪、按下哪。浏览器画的，Skyline 和真机没有验。
// 用法：同 shots.js，--more shots-2.js --state 到站,章末,结局,横条,半屏；拼图 node shots-2.js --join <改前> <改后> <放哪>
const fs = require('node:fs'), path = require('node:path'), base = require('./shots.js'), UP = [195, 610, 195, 330]
const TIME = '距活动结束 90 分钟', LEAD = { exists: true, status: 1, freeEntry: false, arrived: 2, total: 3, meArrived: false, isLeader: true, members: [], skipRequests: [], releasedChapter: 1 }
function states(STATES, z) {
  const { prep, book, look, self, read, foot, shell } = base.states({}, z), dead = (m) => self(m, 'clearInterval(p._leadTimer); p._startLeadPoll = () => {}')
  STATES.到站 = { prep: prep(5), async mini(m) {
    const { step } = book(m, await look(m), 'a'); await read(m); const host = "(M.self.selectComponent('#cy-modal-host') || { data: {} }).data"
    await self(m, 'p.goStop(9006)'); for (let k = 0; k < 40 && !(await m.is(z.PH + " === 'play'")); k += 1) { if (await m.is(host + '.show')) await self(m, "p.selectComponent('#cy-modal-host').onConfirm()"); await m.adv(500, 32) }
    await shell(m, 'c.onAnswer({ detail: { answer: a } })', z.DEFS.choice.right); await m.until(z.PH + " === 'read'", '读回复', 30000); await m.adv(3200, 32)
    await step('到站半秒', async () => { await shell(m, 'c.onNext()'); await m.until('d.doneCount === 6', '6/8', 20000); await m.adv(500, 32) })
    await step('徽章', async () => { await m.adv(4200, 32) })
    await step('徽章收走', async () => { await self(m, 'p.closeRewardDrop()'); await m.adv(260, 32) })
    await step('徽章收完', async () => { await m.adv(1500, 32) })
  } }
  STATES.章末 = { prep: prep(2), async mini(m) {
    const { step } = book(m, await look(m), 'b'); await read(m); m.srv.stop(3, 'order'); await self(m, 'p.loadData()'); await m.adv(1500, 32)
    await step('章末刚出', async () => { await self(m, 'p.onStoryDone()'); await m.until('d.chapterGate.show', '章末'); await m.adv(500, 32) })
    await step('章末', async () => { await m.adv(4200, 32) })
    await step('章末走开', async () => { await m.ev(() => { const c = window.M7N.self.selectComponent('#chapterFlip'); c.onTap() }); await m.adv(400, 32) })
    await step('章末以后', async () => { await m.adv(2600, 32) })
    await step('下一章开场', async () => { for (let i = 0; i < 4 && await m.is('d.chapterGate.endOnly || d.routeFly.show || !d.chapterGate.show'); i += 1) { await self(m, 'if (p.data.routeFly.show) p.onRouteFlyGo(); else if (p.data.chapterGate.show) p.continueChapterGate()'); await m.adv(1500, 32) } await m.until('d.chapterGate.show && !d.chapterGate.endOnly', '下一章的门'); await m.adv(2600, 32) })
  } }
  STATES.结局 = { prep: prep(7), async mini(m) {
    const { step } = book(m, await look(m), 'c'); await read(m); m.srv.stop(8, 'story'); await self(m, 'p.loadData()'); await m.adv(1800, 32); await m.until('d.allDone && d.dice.end', '结尾那颗'); await foot(m)
    await self(m, "p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } })"); await m.until("d.dice.scene === 'duel'", '掷骰'); await m.adv(2800, 32)
    m.srv.dice(18, 18); await m.drag(UP, 240); await m.until("M.part('run-duel') && M.part('run-duel').data.ask || d.dice.scene === 'ending' || d.dice.scene === 'read'", '掷出来', 40000); if (await m.is("d.dice.scene === 'duel'")) await m.ev(() => window.M7N.part('run-duel').onAccept())
    await m.until("d.dice.scene === 'read' && d.chapter.ending", '结局', 60000); await m.adv(3200, 32)
    await step('结局完成', async () => { await foot(m); await m.adv(1200, 32) })
  } }
  STATES.横条 = { prep: prep(4), async mini(m) {
    const { step } = book(m, await look(m), 'd'), bar = (t) => self(m, 'p.setData({ timeBanner: a })', t); await m.until('d.chapterParas.length', '正文到了'); await self(m, 'clearInterval(p._endCdT)'); await bar(TIME); await read(m)
    await step('倒计时', async () => { await m.adv(300, 32) })
    await step('倒计时和下一站', async () => { await m.adv(1500, 32); await self(m, "p._next && p._next.open && p._next.open()"); await m.adv(700, 32) })
    await step('倒计时在章底', async () => { await foot(m); await m.adv(1500, 32) })
    await step('倒计时遇断网', async () => { await self(m, 'p.setData({ netOff: true })'); await m.adv(600, 32) })
    await self(m, 'p.setData({ netOff: false })')
    await step('已结束', async () => { await bar('活动已结束，仍可查看足迹'); await m.adv(600, 32) })
  } }
  STATES.开局横条 = { prep: prep(-1), async mini(m) {
    const { step } = book(m, await look(m), 'f'); await m.until("d.dice.scene === 'open'", '开局', 40000); await m.adv(2800, 32)
    await step('开局倒计时', async () => { await self(m, 'clearInterval(p._endCdT); p.setData({ timeBanner: a })', TIME); await m.adv(500, 32) })
  } }
  STATES.半屏 = { prep: prep(4), async mini(m) {
    const { step } = book(m, await look(m), 'e'); await read(m); await dead(m)
    await step('更多', async () => { await self(m, 'p.toggleSessionTools()'); await m.adv(1500, 32) }); await self(m, 'if (p.data.sessionToolsOpen) p.toggleSessionTools()'); await m.adv(1000, 32)
    await step('换个方式开局', async () => { await self(m, "p.setData({ startModeSheetItems: ['扫码到达', '按桌面完成'], startModeSheetShow: true })"); await m.adv(1500, 32) })
    await self(m, 'p.onStartModeCancel()'); await m.adv(900, 32)
    await step('等待放行', async () => { await self(m, "p.setData({ chapterGate: Object.assign({}, p.data.chapterGate, { show: true, held: true, away: false }) })"); await m.adv(1500, 32) })
    await self(m, 'p.setData({ chapterGate: { show: false } })'); await m.adv(500, 32)
    await step('集合中', async () => { await self(m, 'p.setData({ lead: a })', LEAD); await m.adv(1500, 32) })
    await step('集合中到了', async () => { await self(m, 'p.setData({ lead: a })', Object.assign({}, LEAD, { arrived: 3, meArrived: true, isLeader: false })); await m.adv(900, 32) })
  } }
}
/** 每处一张大图：改前一张（纸本），改后四套 */
async function join(was, now, to) {
  const br = await require('playwright').chromium.launch(), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }; fs.mkdirSync(to, { recursive: true })
  for (const n of [...new Set(fs.readdirSync(now).map((f) => /^\w+-([a-f]\d+-.*\.jpg)$/.exec(f)).filter(Boolean).map((m) => m[1]))]) {
    const list = [['改前', path.join(was, 'paper-' + n)], ...Object.keys(CN).map((l) => [CN[l], path.join(now, l + '-' + n)])].filter((x) => fs.existsSync(x[1])), p = await br.newPage({ viewport: { width: list.length * 398 + 8, height: 600 } })
    await p.setContent(`<body style="margin:0;background:#777;color:#fff;font:16px/26px sans-serif"><main style="display:flex;gap:8px;padding:4px 8px 8px">${list.map(([t, f]) => `<div>${t}<img style="display:block;width:390px" src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}"></div>`).join('')}</main>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: path.join(to, n.replace(/^[a-f]\d+-/, '')), type: 'jpeg', quality: 80, fullPage: true }); await p.close()
  }
  await br.close()
}
if (require.main === module && process.argv[2] === '--join') join(...process.argv.slice(3, 6)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
module.exports = { states, H: base.H, wx: base.wx, patch: base.patch }
