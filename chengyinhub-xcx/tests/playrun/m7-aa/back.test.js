'use strict'
// 支线的题开着按返回：先回故事里原来那一行，不问离开；再点接着做，走过的步数还在；在故事里再按才问
const test = require('node:test'), assert = require('node:assert/strict')
const kit = require('./kit.js'), { open, won, ask, shell, write, sleep, mock } = kit
const leaving = (w) => !!w.page.data.leavePop.show
/** 合同假服务器的支线只有一步，这里在它前面垫一步：第一次选完换到第二步，不算做完 */
function twoSteps(t) {
  const real = mock.call; let step = 0
  mock.call = (user, m, u, q) => {
    if (m === 'POST' && /\/side$/.test(u) && !step) { step = 1; return mock.call(user, 'GET', '/api/play/check/run/state', { topicId: q.topicId }) }
    const r = real.call(mock, user, m, u, q), s = r && r.data && r.data.side
    if (s && s.question && !s.done && !step) s.question = { ...s.question, config: { enabled: true, steps: [{ id: 's0', title: '先看一眼', body: '灯还亮着。', terminal: false, options: [{ id: 'x', label: '走近一点' }, { id: 'y', label: '站着听' }] }] } }
    return r
  }
  t.after(() => { mock.call = real })
}

test('页面级返回（侧滑、返回键、左上角同一个出口）：收题回故事，正文不重铺，不问离开；再按才问', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); await ask(w); await w.until(() => w.page.data.dice.veil, '收起')
  const paras = w.page.data.chapterParas, at = w.page.data.dice.side.at; let laid = 0; const lay = w.page.openChapterFull; w.page.openChapterFull = function () { laid += 1; return lay.call(this) }
  let moved = 0; const land = w.page._landAt; w.page._landAt = function (a) { moved += 1; return land.call(this, a) }
  w.page.openLeaveConfirm(); assert.equal(leaving(w), false, '问了要不要离开'); await w.until(() => w.scene === 'story', '回故事'); const d = w.page.data.dice
  assert.deepEqual([d.veil, d.lock, d.side.d.state, d.side.at], [false, false, 'idle', at]); assert.equal(w.page.data.chapterParas, paras); assert.deepEqual([laid, moved], [0, 0], '位置动了')
  await sleep(120); assert.equal(w.scene, 'story', '自己又打开了')
  w.page.openLeaveConfirm(); assert.equal(leaving(w), true)
})

test('做到第二步退出来，再点还在第二步；题里左上角也一样；接着能做完', async (t) => {
  twoSteps(t); const w = await open(); t.after(() => w.close()); await won(w); await ask(w); const step = () => shell(w)._m.view().data.stepId
  await w.until(() => shell(w)._m.view().ph === 'play', '能写'); assert.equal(step(), 's0'); shell(w).onAnswer({ detail: { answer: { index: 0 } } }); await w.until(() => step() === 's1', '到第二步')
  w.page.openLeaveConfirm(); await w.until(() => w.scene === 'story', '回故事'); await ask(w); assert.equal(step(), 's1', '从头来了')
  shell(w).onClose(); await w.until(() => w.scene === 'story', '题里左上角'); assert.equal(leaving(w), false); await ask(w); assert.equal(step(), 's1')
  await write(w); shell(w).onNext(); await w.until(() => w.scene === 'story', '做完'); assert.equal(w.page.data.dice.side.d.state, 'done')
})

test('正在读回复、正飞回来时按返回：都不问离开，也不卡住；减弱动态一样', async (t) => {
  for (const reduced of [false, true]) {
    const w = await open({ reduced }); t.after(() => w.close()); await won(w); await ask(w); await write(w, true)
    w.page.openLeaveConfirm(); assert.equal(leaving(w), false); await w.until(() => w.scene === 'story', '回故事'); await w.until(() => w.page.data.dice.side.d.state === 'done', '收下了'); assert.deepEqual([w.page.data.dice.veil, w.page.data.dice.lock], [false, false])
  }
  const w = await open(); t.after(() => w.close()); await won(w); await ask(w); await write(w, true); shell(w).onNext(); w.page.openLeaveConfirm(); assert.equal(leaving(w), false); await w.until(() => w.scene === 'story', '回故事'); await w.until(() => !w.page.data.dice.side.d.hold, '那句出来')
})

test('没开掷骰：返回照旧马上问', async (t) => {
  const w = await kit.open({ topic: 9, dice: false }); t.after(() => w.close()); await w.enter(); assert.equal(w.page._sideBack, undefined); w.page.openLeaveConfirm(); assert.equal(leaving(w), true)
})
