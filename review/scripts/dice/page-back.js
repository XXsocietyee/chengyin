// 真故事页 + 真总控 + 真组件，掷骰各时刻按返回。QROOT 指合好的那份代码
const path = require('path'), R = path.join(process.env.QROOT, 'chengyinhub-xcx'), { open, sleep } = require(path.join(R, 'tests/playrun/story-page/kit.js'))
const act = (w, k) => w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: k, from: null } } })
const posts = (w) => w.log.filter((l) => /^POST/.test(l)).map((l) => l.split('/').pop())
async function trip(name, how, walk) {
  const w = await open({ rolls: [15, 19, 18, 12, 11] }); let left = 0; w.page.goBackDetail = () => { left++ }
  try {
    await w.enter(); await w.until(() => w.scene === 'open', '开局')
    await walk(w); const s0 = w.scene, p0 = w.log.length, stat0 = JSON.stringify(w.run.stat || null), st0 = JSON.stringify(w.run.start || null)
    const press = how === 'top' ? () => w.page.openLeaveConfirm() : () => w.page[w.page.onSysBack ? 'onSysBack' : 'openLeaveConfirm']()
    const t = performance.now(); press(); const ms = (performance.now() - t).toFixed(1); press(); press()
    const pop = !!w.page.data.leavePop.show; await w.until(() => ['story', 'read'].includes(w.scene), '回故事'); await sleep(120)
    const paras = w.page.data.chapterParas.length
    console.log(name, how, '| 从', s0, '| 按下到开始', ms + 'ms', '| 连按三次 离开', left, '弹离开', pop, '| 落到', w.scene, '| 正文段', paras, '| 点数前后', st0, JSON.stringify(w.run.start || null), '| 发过', posts(w).join(','))
    if (w.run.phase !== 'PLAY') { act(w, 'start'); await sleep(200); console.log('   再点 →', w.scene, JSON.stringify(w.run.start || null)) }
  } catch (e) { console.log(name, how, 'ERR', String(e.message).slice(0, 300)) } finally { w.close() }
}
(async () => {
  await trip('开局等你扔', 'top', async (w) => { await sleep(200) })
  await trip('掷完那一刻', 'top', async (w) => { const c = () => w.stage.c.kids['run-duel']; await w.until(() => c() && c().data.hand, '能掷'); c().onCast(); await sleep(5) })
  await trip('分点', 'top', async (w) => { await w.tap('run-duel'); await w.until(() => w.scene === 'points', '分点', 9000).catch(async () => { await w.tap('run-open') }); await w.until(() => w.scene === 'points', '分点', 9000) })
  process.exit(0)
})()
