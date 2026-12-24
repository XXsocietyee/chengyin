'use strict'
// 掷定以后重拉章节：输赢看到的正文不一样；没开的不多发；拉不到接着用手上的；换局不串
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('../story-page/kit.js')
const WON = '纸条在它脚边。', LOST = '纸条进了柜子底下。', TAIL = '门口有人咳了一声。'

async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story' && w.page.data.order === 'read', '进故事')
}
async function to(w, till) { let g = 0; while (!till(w.run)) { assert.ok(g++ < 20, '走不到'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }

/** 服务器照这一局的标签筛过的正文：路上那颗后面按输赢换一段 */
const tagged = (w) => (d) => {
  const { data } = w.now().call('GET', '/dev/story', { topicId: d.topicId }), tags = ((data || {}).story || data || {}).tags || []
  const own = [['tag.lost_item_found', WON], ['tag.lost_item_missed', LOST]].filter(([t]) => tags.includes(t)).map(([, content], i) => ({ type: 'text', key: 'when' + i + content, content }))
  const b = d.chapters[1].blocks; b.splice(b.findIndex((x) => x.nodeId === 9004), 0, ...own, { type: 'text', key: 'tail', content: TAIL })
}
async function start(o) {
  let w; const got = [], fail = { on: '' }
  w = await open({ topic: 3, ...o, body: tagged({ now: () => w }), serve: (r) => { if (r.url !== '/api/play/nodes') return false; got.push(w && w.scene); if (!fail.on) return false; if (fail.on === 'net') r.fail({ errMsg: 'request:fail' }); else r.success({ code: 500, msg: '忙' }); return true } })
  return Object.assign(w, { got, fail })
}
const texts = (w) => w.page.data.chapterParas.filter((p) => p.kind === 'text').map((p) => p.text)
async function roll(w, kind = 'mid') {
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
  await w.tap('run-duel'); await w.until(() => w.run[kind], '掷出'); if (!w.run[kind].final) await w.tap('run-duel', 1); await w.until(() => w.run[kind].final, '定了')
}
const back = async (w) => { await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事') }

for (const [name, rolls, ok, mine, other] of [['赢', [15, 19, 19], true, WON, LOST], ['输', [15, 6, 7], false, LOST, WON]]) {
  test(`路上掷${name}：骰子收好以后正文换成${name}的那一段，读过的不重出、不回开头`, async (t) => {
    const w = await start({ rolls }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid')
    assert.ok(!texts(w).some((x) => [WON, LOST].includes(x)), '没掷就露了')
    const before = w.page.data.chapterParas.map((p) => p.text), n = w.got.length, ch = w.page.data.chapter.id
    w.page.data.chapterParas.forEach((p) => { p.in = true }); w.page._storyTop = 640
    const laid = [], set = w.page.setData; w.page.setData = (p, cb) => { if (p.chapterParas) laid.push({ scene: w.scene, paras: p.chapterParas }); if (p.chapterGameAnchor) laid.push({ anchor: p.chapterGameAnchor }); set(p, cb) }
    await roll(w); assert.equal(w.run.mid.ok, ok); await back(w)
    await w.until(() => texts(w).includes(mine), '换成这一段'); assert.ok(!texts(w).includes(other)); await sleep(120)
    assert.equal(w.got.length, n + 1, '多拉了'); assert.equal(w.page.data.chapter.id, ch); assert.equal(w.page._storyTop, 640)
    assert.deepEqual(laid.filter((x) => x.anchor), [], '滚走了'); assert.equal(laid.filter((x) => x.paras).length, 1, '铺了不止一次'); assert.equal(laid[0].scene, 'story', '骰子还没收好就铺了')
    laid[0].paras.filter((p) => before.includes(p.text) && p.text).forEach((p) => assert.equal(p.in, true, '读过的又出一遍：' + p.text))
    assert.equal(w.page.data.dice.mid.d.state, 'done')
  })
}

test('没配第 10 节的主题：掷完一次都不多拉', async (t) => {
  const w = await start({ topic: 1, rolls: [15, 19, 18] }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid')
  const n = w.got.length; await roll(w); await back(w); await sleep(150); assert.equal(w.got.length, n)
})

for (const how of ['net', '500']) test(`拉章节没成（${how}）：手上的正文留着能接着走，通了以后自己换上`, async (t) => {
  const w = await start({ rolls: [15, 6, 7] }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid')
  const was = texts(w); w.fail.on = how; await roll(w); await back(w); await sleep(150)
  assert.deepEqual(texts(w), was); assert.equal(w.page.data.emptyTip, '', '整页换成了加载失败'); assert.equal(w.scene, 'story'); assert.equal(w.page._taleOn, null)
  w.fail.on = ''; w.page._tale.at -= 60000; w.stage.c._go({ type: 'page', name: 'stopped' }); await w.until(() => texts(w).includes(LOST), '通了换上'); assert.equal(w.page._tale.owe, false)
})

test('停在「要不要再掷」时关掉重进：认了以后照样换', async (t) => {
  const a = await start({ rolls: [15, 6, 7] }); await opening(a); await to(a, (r) => r.canRoll === 'mid')
  a.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid' } } }); await a.tap('run-duel'); await a.until(() => a.run.phase === 'ASK', '问重掷'); a.close()
  const b = await start({ user: a.user, done: a.done }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'duel', '接着问')
  await b.tap('run-duel', 1); await b.until(() => b.run.mid.final, '认了'); await back(b); await b.until(() => texts(b).includes(LOST), '换上'); assert.ok(!texts(b).includes(WON))
})

test('结尾掷定也拉一次；拉回来不盖掉正在讲的结局', async (t) => {
  const w = await start({ rolls: [15, 19, 19, 18, 18], ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid'); await roll(w); await back(w); await to(w, (r) => r.canRoll === 'end')
  const n = w.got.length; await roll(w, 'end'); await w.tap('run-duel'); await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => w.page.data.chapter.ending, '讲结局'); await sleep(200); assert.equal(w.got.length, n + 1); assert.ok(w.page.data.chapter.ending); assert.ok(w.page.data.chapterParas.length)
})

test('换了一局：上一局欠着的不带过来', async (t) => {
  const w = await start({ rolls: [15, 6, 7] }); t.after(() => w.close()); await opening(w); const run = w.run, n = w.got.length
  w.page._tale = { sid: 'old', now: '0,', odds: true, owe: true, from: 1, at: Date.now() }; w.page._taleRun(run); assert.equal(w.page._tale.sid, String(run.sessionId)); assert.equal(w.page._tale.owe, false); assert.equal(w.got.length, n)
})

test('按钮版掷定也换：分包没来的时候一样', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {})
  const w = await start({ rolls: [15, 19, 19], pack }); t.after(() => w.close()); await w.enter()
  const press = async (re) => { let hit; await w.until(() => { const l = w.page.data.dice.plain || []; hit = l.map((b, i) => [i, b.btns.findIndex((x) => re.test(x.t))]).find(([, i]) => i >= 0); return !w.page.data.dice.wait && !!hit }, '按钮 ' + re, 9000); w.page.onPlainTap({ currentTarget: { dataset: { b: hit[0], i: hit[1] } } }); await sleep(60) }
  await press(/^掷$/); await press(/就这样分/); await w.until(() => w.page.data.order === 'read', '进正文')
  for (let i = 0; i < 3; i++) await w.stop()
  await press(/^掷$/); await w.until(() => texts(w).includes(WON), '换上'); assert.ok(!texts(w).includes(LOST))
})
