'use strict'
// 从开局拍到结局，每屏一张。真故事页在浏览器里跑（截图台是 ../m7-q/shoot.js）。浏览器画的，Skyline 和真机没有验。路线只用《最后一件失物》。
// 用法：node ../m7-q/shoot.js --more shots.js --tool <dice/m7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --proto <proto/dice-run 那份>/proto --state 前,中,后,旁 --look all --only mini --out <放哪>
//       node shots.js --join <放哪> <长图放哪>      每套一条长图
const fs = require('node:fs'), path = require('node:path'), W = 390, H = 844, LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
const UP = [195, 610, 195, 330]
function states(STATES, z) {
  const OUT = path.resolve(process.argv[process.argv.indexOf('--out') + 1]), KIND = ['image', 'spell', 'order', 'match', 'sorting', 'choice', 'dot', 'story']
  const prep = (n, more) => (srv) => {   // 已经走过 n 站；n < 0 是一局还没开
    const go = n >= 0
    if (go) z.prep(KIND[n], true)(srv); else srv.dice(15)
    if (n > 3) { srv.dice(14); srv.op('roll', { at: 'mid' }); if (srv.run().mid && !srv.run().mid.final) srv.op('accept', { at: 'mid' }) }   // 没掷路上那颗就掷不了结尾
    if (more) more(srv)
    const old = srv.answer, next = () => [1, 2, 3, 4, 5, 6, 7, 8].find((i) => !srv.done.has(i)), rs = () => old({ method: 'GET', url: '/api/play/nodes' }).data.routeState
    srv.answer = (r) => {
      if (srv.off) return null
      if (r.url === '/api/play/route-state') return { code: 200, data: { routeState: rs() } }
      if (r.url === '/api/play/action-context') return { code: 200, data: { routeSessionId: rs().sessionId, expectedRouteVersion: srv.done.size + 1 } }
      if (r.url === '/api/play/arrive') { const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data, at = Number(q.nodeId) - 9000; srv.stop(at, KIND[at - 1]); return { code: 200, intentTerminal: true, data: { nodeId: Number(q.nodeId), done: srv.done.size, firstTime: true, completionMode: 'SOLVED', newBadges: [{ code: 'A', name: '第一步' }], routeState: rs() } } }
      const res = old(r);
      if (r.url === '/api/play/nodes') { res.data.chapters.forEach((c) => c.blocks.forEach((b) => { delete b.locationRequired })); res.data.nodes.forEach((x) => { x.latitude = 31.2 + x.sortId * 0.004; x.longitude = 121.4 + (x.sortId % 3) * 0.003; x.present = 'fullscreen'; x.address = x.address || '样例' }) }
      return res
    }
  }
  const book = (m, look, part) => {
    const lost = []; let i = 0
    const f = async (name) => { await m.ev(() => window.SHOT.run(0)); await m.ev(() => window.DRAW && window.DRAW()); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${look}-${part}${String(i += 1).padStart(2, '0')}-${name}.jpg`), await m.page.screenshot({ type: 'jpeg', quality: 86 })) }
    /** 走一步拍一张；走不到就记下来，不拿别的顶 */
    const step = async (name, go) => { try { await go(); await f(name) } catch (e) { i += 1; lost.push(name); console.log('拍不到', look, part, name, String(e.message).split('\n')[0].slice(0, 260)) } }
    return { step, lost }
  }
  const look = (m) => m.ev(() => (/look--(\w+)/.exec(window.M7N.self.data.lookClass) || [])[1] || 'stardust')
  const self = (m, js, a) => m.ev(([s, b]) => new Function('p', 'a', s)(window.M7N.self, b), [js, a])
  const gate = async (m) => { if (await m.is('d.chapterGate.show')) { await self(m, 'p.continueChapterGate()'); await m.adv(400, 32) } }
  const read = async (m) => { await m.until("d.dice.scene === 'story' && d.chapterFull && (d.order === 'read' || d.chapterGate.show || d.routeFly.show)", '进故事', 30000); if (await m.is('d.routeFly.show')) { await self(m, 'p.onRouteFlyGo()'); await m.adv(1500, 32) } await m.adv(1800, 32); await gate(m); await m.until("d.order === 'read' && !d.chapterGate.show", '正文'); await m.adv(5200, 32) }
  const foot = async (m) => { await self(m, 'p.setData({ paraLimit: 99 })'); await m.adv(200, 32); await m.ev(() => { const e = document.querySelector('#phone .chfull__scroll'); e.scrollTop = 1e6; e.dispatchEvent(new Event('scroll')) }); await m.adv(2200, 32) }
  const shell = (m, js, a) => m.ev(([s, j, b]) => new Function('M', 'a', 'const c = ' + s + ';' + j)(window.M7N, b), [z.SHELL, js, a])

  STATES.前 = { prep: prep(-1), async mini(m) {
    const l = await look(m), { step } = book(m, l, 'a')
    await step('等骰子', async () => { await m.adv(64) })
    await step('开局', async () => { await m.until("d.dice.scene === 'open'", '开局', 40000); await m.adv(2800, 32) })
    await step('掷出来', async () => { await m.drag(UP, 240); await m.until("M.part('run-open') && M.part('run-open').data.btn", '收下', 40000); await m.adv(600, 32) })
    await step('分点', async () => { await m.tap('.ro__btn'); await m.until("M.part('run-points') && M.part('run-points').data.ready", '分点'); await m.adv(1200, 32) })
    await step('路线图', async () => { await m.ev(() => window.M7N.part('run-points').onGo()); await m.until('d.routeFly.show', '路线图', 30000); await m.adv(3200, 32) })
    await step('第一章开场', async () => { await self(m, 'p.onRouteFlyGo()'); await m.until('d.chapterGate.show', '开场'); await m.adv(2600, 32) })
    await step('正文', async () => { await read(m) })
    await step('下一站的卡', async () => { await foot(m) })
    await step('大地图', async () => { await self(m, 'p.openStoryMap()'); await m.until('d.storyMap', '大地图'); await m.adv(1500, 32) })
    await self(m, 'if (p.data.storyMap) p.closeStoryMap()'); await m.adv(600, 32)
    await step('背包', async () => { await self(m, 'p.openThemeBackpack()'); await m.until('d.themeBackpackOpen', '背包'); await m.adv(1600, 32) })
    await self(m, 'p.openLeaveConfirm()'); await m.adv(1200, 32)
    await step('更多', async () => { await self(m, 'p.toggleSessionTools()'); await m.until('d.sessionToolsOpen', '更多'); await m.adv(1400, 32) })
    await self(m, 'if (p.data.sessionToolsOpen) p.toggleSessionTools()'); await m.adv(1200, 32)
    await step('离开', async () => { await self(m, 'p.openLeaveConfirm()'); await m.until('d.leavePop.show', '离开'); await m.adv(1200, 32) })
    await self(m, 'p.closeLeaveConfirm()'); await m.adv(1200, 32)
    const host = "(M.self.selectComponent('#cy-modal-host') || { data: {} }).data"
    await step('开启定位', async () => { await self(m, 'p.goStop(9001)'); await m.until(host + '.show', '定位那一问'); await m.adv(900, 32) })
    await step('按桌面完成', async () => { await self(m, "p.selectComponent('#cy-modal-host').onCancel()"); await m.adv(700, 32); if (!(await m.is(host + '.show'))) { await self(m, 'p.goStop(9001)'); await m.adv(600, 32) } await m.until(host + '.show', '桌面那一问'); await m.adv(900, 32) })
    await step('到站半秒', async () => { await self(m, "p.selectComponent('#cy-modal-host').onConfirm()"); await m.until('d.doneCount === 1', '1/8', 20000); await m.adv(500, 32) })
    await step('回到正文', async () => { await m.adv(4200, 32) })
  } }
  STATES.中 = { prep: prep(2), async mini(m) {
    const l = await look(m), { step } = book(m, l, 'b'); await read(m)
    await step('路上那颗', async () => { m.srv.stop(3, 'order'); await self(m, 'p.loadData()'); await m.adv(1500, 32); await m.until('d.dice.mid', '骰子长出来'); await self(m, 'p.setData({ paraLimit: 99 })'); await m.adv(400, 32); await m.scroll('#diceMid', 440); await m.adv(1600, 32) })
    await step('掷骰', async () => { await self(m, "p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } })"); await m.until("d.dice.scene === 'duel'", '掷骰'); await m.adv(2800, 32) })
    await step('掷完', async () => { m.srv.dice(14); await m.drag(UP, 240); await m.adv(4200, 32) })
    await step('掷完回正文', async () => { await m.until("d.dice.scene === 'story'", '回正文', 30000); await m.adv(2400, 32) })
    await step('宠物模式', async () => { await self(m, "p._diceTell('pet-open')"); await m.until("d.dice.scene === 'pet'", '宠物'); await m.adv(3200, 32) })
    await self(m, "if (p.data.dice.scene === 'pet') p.openLeaveConfirm()"); await m.until("d.dice.scene === 'story'", '回正文'); await m.adv(900, 32)
    await step('支线的题', async () => { await self(m, "p.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } })"); await m.until("d.dice.scene === 'quiz'", '支线'); await m.adv(4200, 32) })
    await self(m, 'if (p.data.dice.scene === "quiz") p.openLeaveConfirm()'); await m.adv(2500, 32)
    await step('这一章走完', async () => { await self(m, 'p.onStoryDone()'); await m.until('d.chapterGate.show', '章末'); await m.adv(4800, 32) })
    await step('下一章开场', async () => { for (let i = 0; i < 4 && await m.is('d.chapterGate.endOnly || d.routeFly.show || !d.chapterGate.show'); i += 1) { await self(m, 'if (p.data.routeFly.show) p.onRouteFlyGo(); else if (p.data.chapterGate.show) p.continueChapterGate()'); await m.adv(1500, 32) } await m.until('d.chapterGate.show && !d.chapterGate.endOnly', '下一章的门'); await m.adv(2600, 32) })
    await step('第二章正文', async () => { await read(m) })
  } }
  STATES.后 = { prep: prep(7), async mini(m) {
    const l = await look(m), { step } = book(m, l, 'd'); await read(m)
    await step('结尾那颗', async () => { m.srv.stop(8, 'story'); await self(m, 'p.loadData()'); await m.adv(1800, 32); await m.until('d.allDone && d.dice.end', '结尾那颗'); await foot(m) })
    await step('结尾掷骰', async () => { await self(m, "p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } })"); await m.until("d.dice.scene === 'duel'", '掷骰'); await m.adv(2800, 32) })
    await step('收尾那句', async () => { m.srv.dice(18, 18); await m.drag(UP, 240); await m.until("M.part('run-duel') && M.part('run-duel').data.ask || d.dice.scene === 'ending' || d.dice.scene === 'read'", '掷出来', 40000); if (await m.is("d.dice.scene === 'duel'")) await m.ev(() => window.M7N.part('run-duel').onAccept()); await m.until("d.dice.scene === 'ending'", '收尾', 30000); await m.adv(1300, 32) })
    await step('结局', async () => { await m.until("d.dice.scene === 'read' && d.chapter.ending", '结局', 40000); await m.adv(3200, 32) })
    await step('最后一屏', async () => { await self(m, 'p.setData({ paraLimit: 99 }); p.onStoryDone()'); await m.until("M.part('story-ending') && M.part('story-ending').data.at === 'last'", '最后一屏', 30000); await m.adv(3000, 32) })
    await step('护照', async () => { await m.ev(() => window.M7N.part('story-ending').onTake()); await m.until("d.dice.scene === 'passport'", '护照', 40000); await m.adv(4200, 32) })
    await step('护照停下', async () => { await m.adv(9000, 32) })
  } }
  STATES.旁 = { prep: prep(5), async mini(m) {
    const l = await look(m), { step } = book(m, l, 'e'); await read(m)
    await step('题', async () => { await self(m, 'p.goStop(9006)'); const host = "(M.self.selectComponent('#cy-modal-host') || { data: {} }).data"; for (let k = 0; k < 40 && !(await m.is(z.PH + " === 'play'")); k += 1) { if (await m.is(host + '.show')) await self(m, "p.selectComponent('#cy-modal-host').onConfirm()"); await m.adv(500, 32) } await m.until(z.PH + " === 'play'", '题'); await m.adv(2800, 32) })
    await step('读回复', async () => { await shell(m, 'c.onAnswer({ detail: { answer: a } })', z.DEFS.choice.right); await m.until(z.PH + " === 'read'", '读回复', 30000); await m.adv(3200, 32) })
    await step('点了继续半秒', async () => { await shell(m, 'c.onNext()'); await m.until('d.doneCount === 6', '6/8', 20000); await m.adv(500, 32) })
    await m.adv(4200, 32)
    await step('路线没读到', async () => { await self(m, "p._showRouteRetry('路线状态暂未同步')"); await m.adv(400, 32) })
    await self(m, "p.setData({ routeNotice: '' })")
    await step('断网', async () => { await self(m, 'p.setData({ netOff: true })'); await m.adv(600, 32) })
    await self(m, 'p.setData({ netOff: false })')
    await step('换个方式开局', async () => { await self(m, "p.setData({ startModeSheetItems: ['扫码到达', '按桌面完成'], startModeSheetShow: true })"); await m.adv(900, 32) })
    await self(m, 'p.setData({ startModeSheetShow: false })'); await m.adv(700, 32)
    await step('这一趟的记录', async () => { await self(m, 'p._diceEnded = true; p._lifeEndingShown = true; p._lifeEndingShownScope = JSON.stringify([p._boundPlayOwner(), p._sessionKey(), String((p._routeState || {}).sessionId || "")]); p.openFinish()'); await m.until('d.showFinish', '通关面板'); await m.adv(1800, 32) })
  } }
  return { OUT, prep, book, look, self, read, foot, shell }
}
/** 每套一条长图：八张一行 */
async function join(from, to) {
  const br = await require('playwright').chromium.launch(); fs.mkdirSync(to, { recursive: true })
  for (const [l, cn] of Object.entries(LOOKS)) {
    const list = fs.readdirSync(from).filter((f) => f.startsWith(l + '-') && f.endsWith('.jpg')).sort(); if (!list.length) continue
    const p = await br.newPage({ viewport: { width: 8 * 238 + 8, height: 600 } })
    await p.setContent(`<body style="margin:0;background:#777;color:#fff;font:14px/22px sans-serif"><main style="display:flex;flex-wrap:wrap;gap:8px;padding:8px 0 8px 8px">${list.map((f) => `<div>${cn} · ${f.slice(l.length + 5, -4)}<img style="display:block;width:230px" src="data:image/jpeg;base64,${fs.readFileSync(path.join(from, f)).toString('base64')}"></div>`).join('')}</main>`)
    await p.waitForFunction(() => [...document.images].every((i) => i.complete)); await p.screenshot({ path: path.join(to, l + '.jpg'), type: 'jpeg', quality: 80, fullPage: true }); await p.close(); console.log(l, list.length)
  }
  await br.close()
}
/** 只在内存里换：彩片、路线图原来在截图台里空着，这里要看见；菜单里的 <template> 写在它自己那份文件里，挪到页面这份；页签和弹层互相认的 relations 截图台没有，拿掉 */
const patch = (X) => {
  const rel = {}
  for (const n of ['sheet', 'tabs', 'modal', 'pane']) { const f = path.join(X, 'components/cy', n, 'index.js'), m = /\n {2}relations: [^\n]*,/.exec(raw(f, 'utf8')); if (m) rel[f] = [[m[0], '\n']] }
  return rel
}
const raw = fs.readFileSync, HOIST = "files.forEach((f) => { const s = hoist(shim(raw(f)));"
fs.readFileSync = (f, ...a) => {
  const s = raw(f, ...a); if (typeof s !== 'string') return s
  if (/(components|playkit)[\\/].*\.wxml$/.test(String(f))) return s.replace(/<page-container(?=[\s>])/g, '<view style="display:none"').replace(/<\/page-container>/g, '</view>').replace(/<(\/?)(root-portal|video|icon)(?=[\s>/])/g, '<$1view')   // 接返回键的空壳、挪到根上的壳、飞越的视频、勾选的图标：截图台没有
  if (!/m7-n[\\/]pack\.js$/.test(String(f))) return s
  if (!s.includes(HOIST)) throw new Error('截图工具变了')
  return s.replace('|cy-celebrate', '').replace('|cy-route-fly', '').replace(HOIST, "files.forEach((f) => { let s = hoist(shim(raw(f))); if (f === path.join(PLAY, 'index.wxml')) s += files.filter((g) => g !== f).flatMap((g) => shim(raw(g)).match(/<template\\s+name=[\\s\\S]*?<\\/template>/g) || []).join('\\n');")
}
if (require.main === module && process.argv[2] === '--join') join(process.argv[3], process.argv[4]).then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
module.exports = { states, H, wx: 'getLocation: (o) => reply(o, 1, { latitude: 31.2, longitude: 121.4, accuracy: 10 })', patch }
