'use strict'
// 骰子画面起不来：真页面加假服务器，全程只按故事流里的文字按钮，从开局走到通关。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep, fetched, H } = require('../story-page/kit.js')
let real = null; const make = H.makePage; H.makePage = (config, o) => { real = config; return make(config, o) }   // 走查用的页面把到站换成了记一笔，这里要真的那个
const dead = () => { const p = Promise.reject(new Error('分包没下来')); p.catch(() => {}); return p }
const D = (w) => w.page.data.dice, list = (w) => D(w).plain || []
const btns = (w) => [].concat(...list(w).map((b, bi) => b.btns.map((o, oi) => ({ t: o.t, bi, oi, b }))))
const names = (w) => btns(w).map((b) => b.t)
const ENDING = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }
const bare = (t) => t.replace(/[\u2060\u200b\u00a0]/g, '')   // 正文排版会往数字中间塞不断行的记号
const paras = (w) => w.page.data.chapterParas.map((p) => bare(p.text))

async function press(w, t) {
  await w.until(() => names(w).includes(t) && !D(w).wait, '按钮「' + t + '」')
  const b = btns(w).find((x) => x.t === t)
  w.page.onPlainTap({ currentTarget: { dataset: { b: b.bi, i: b.oi } } })
  await sleep(10); await w.until(() => !D(w).on || !D(w).wait, '按完「' + t + '」')
}
/** 分包两次都没下来，进按钮路 */
async function plain(o) {
  const w = await open({ pack: dead(), ending: ENDING, ...o }); await w.enter()
  await w.until(() => D(w).lost, '提示条'); assert.equal(w.page.data.order === 'read' || !w.page.data.chapterParas.length, true, '还没开局就露了正文'); assert.equal(D(w).veil, false); assert.equal(D(w).lock, false)
  w.page.onDiceAgain(); await w.until(() => list(w).length && !w.page._diceTrying, '按钮路')
  return w
}
async function begin(w) { await press(w, '掷'); assert.deepEqual(names(w), ['就这样分']); await press(w, '就这样分'); assert.ok(!names(w).length) }
/** 一站一站走到能掷 at；路上归零就点恢复 */
async function to(w, at) {
  for (let i = 0; i < 20; i++) {
    const s = w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
    if (names(w).includes('恢复')) { await press(w, '恢复'); continue }
    if (s.canRoll === at) { await w.until(() => names(w).includes('掷'), '掷的按钮'); return s }
    await w.stop()
  }
  throw new Error('走不到 ' + at)
}
const state = (w) => w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
async function finish(w) {
  await w.until(() => w.page.data.chapter.ending && w.page.data.chapterFull, '结局'); await sleep(30)
  const s = state(w), card = list(w).find((b) => b.k === 'card')
  s.ending.lines.forEach((l) => assert.ok(paras(w).includes(l), '结局少了：' + l + JSON.stringify(paras(w))))
  assert.deepEqual(card.rows.map((r) => r.t), ['点数 ' + [s.start.n, s.mid.total, s.end.total].join(' · '), '编号 ' + s.card.serial])
  assert.equal(D(w).lost, false); assert.equal(w.page.data.showFinish, false, '结局没读完就弹了通关')
  w.page.onStoryDone(); await w.until(() => w.page.data.showFinish, '通关面板')
}

test('全赢：开局、分点、路上、支线、结尾都按得动，走到通关', async (t) => {
  const w = await plain({ rolls: [15, 19, 18] }); t.after(() => w.close())
  assert.equal(w.stage.c, null); assert.deepEqual(names(w), ['掷']); assert.equal(D(w).lost, true)
  await press(w, '掷'); const first = list(w)[0]; assert.equal(first.num, '15'); assert.equal(first.word, '过了')
  assert.deepEqual(first.rows.map((r) => r.t), Object.entries({ HP: 'hp', 体力: 'sta', 幸运: 'luck' }).map(([n, k]) => n + ' ' + state(w).suggest[k]))
  await press(w, '就这样分'); assert.ok(state(w).stat); assert.equal(D(w).lost, false, '读故事时提示条还挡着')
  await to(w, 'mid'); assert.equal(w.page.data.chapterParas[list(w)[0].at].bk, 't' + state(w).place.afterStop)
  await press(w, '掷'); assert.equal(list(w).find((b) => b.k === 'mid').num, String(state(w).mid.total))
  const side = list(w).find((b) => b.k === 'side'); assert.equal(side.head, state(w).side.title); assert.equal(side.btns.length, 2)
  await press(w, side.btns[0].t); assert.equal(state(w).side.done, true); assert.ok(list(w).find((b) => b.k === 'side').text.includes(state(w).side.gift)); assert.ok(!names(w).length)
  await to(w, 'end'); assert.equal(w.page.data.showFinish, false); assert.equal(list(w).find((b) => b.k === 'now').at, -1)
  await press(w, '掷'); assert.ok(state(w).end.ok); await w.until(() => paras(w).includes('故事讲完了。'), '原来的结局照讲'); await finish(w)
})

test('全输：不重掷，认了；遗憾版换字，照样通关', async (t) => {
  const w = await plain({ rolls: [2, 6, 6] }); t.after(() => w.close())
  await begin(w); await to(w, 'mid'); await press(w, '掷'); assert.deepEqual(names(w), ['再掷', '认了']); await press(w, '认了')
  assert.equal(state(w).mid.final, true); const mid = list(w).find((b) => b.k === 'mid'); assert.equal(mid.word, '没过'); assert.ok(mid.text.includes(state(w).miss)); assert.ok(!list(w).some((b) => b.k === 'side'))
  await to(w, 'end'); await press(w, '掷'); await press(w, '认了'); assert.equal(state(w).ending.version, 'regret'); await finish(w); assert.ok(!paras(w).includes('故事讲完了。'), '遗憾版没换字')
})

test('再掷：花 1 点体力，幸运不动，用第二次的点数', async (t) => {
  const w = await plain({ rolls: [15, 6, 19] }); t.after(() => w.close())
  await begin(w); await to(w, 'mid'); await press(w, '掷'); const was = state(w).stat; await press(w, '再掷')
  const s = state(w); assert.equal(s.mid.rerolled, true); assert.deepEqual([s.stat.sta, s.stat.luck], [was.sta - 1, was.luck]); assert.equal(list(w).find((b) => b.k === 'mid').num, String(s.mid.total))
})

test('体力再掷到 0：按钮换成「恢复」，点一下补 1 点，又能接着再掷；幸运从头到尾没动', async (t) => {
  const w = await plain({ rolls: [15, ...Array(12).fill(6)] }); t.after(() => w.close())
  await begin(w); await to(w, 'mid'); await press(w, '掷'); const { sta, luck } = state(w).stat
  for (let i = 1; i <= sta; i++) { assert.deepEqual(names(w), ['再掷', '认了']); await press(w, '再掷'); assert.equal(state(w).mid.rerolls, i) }
  assert.equal(state(w).stat.sta, 0); assert.deepEqual(names(w), ['恢复', '认了'])
  await press(w, '恢复'); assert.equal(state(w).stat.sta, 1); assert.deepEqual(names(w), ['再掷', '认了'])
  await press(w, '再掷'); assert.equal(state(w).mid.rerolls, sta + 1); assert.equal(state(w).stat.luck, luck); assert.equal(state(w).mid.final, false)
})

test('归零：下一站前面出「恢复」，点一下就好；两样都归零一样一样来', async (t) => {
  const w = await plain({ rolls: [15] }); t.after(() => w.close()); await begin(w); await w.stop()
  for (let i = 0; i < 9 && !state(w).zero.includes('hp'); i++) w.call('GET', '/dev/wrong', { topicId: 1, stop: 2, kind: 'choice' })
  w.page._diceStopped(); await w.until(() => names(w).includes('恢复'), '恢复'); assert.deepEqual(names(w), ['恢复'])
  await press(w, '恢复'); assert.deepEqual(state(w).zero, []); assert.equal(state(w).heals.hp, 1); assert.ok(!names(w).length)
})

test('断网：按了没成，按钮还在，网回来再按一次；点数没有多掷', async (t) => {
  let off = false; const w = await plain({ rolls: [15, 19], net: () => off }); t.after(() => w.close())
  off = true; await press(w, '掷'); assert.deepEqual(names(w), ['掷']); assert.equal(state(w).phase, 'START')
  off = false; await press(w, '掷'); assert.equal(state(w).start.n, 15); assert.deepEqual(names(w), ['就这样分'])
})

test('进来就断网：给「再试一次」，点了接上', async (t) => {
  let off = true; const w = await plain({ net: () => off }); t.after(() => w.close())
  assert.deepEqual(names(w), ['再试一次']); await press(w, '再试一次'); assert.deepEqual(names(w), ['再试一次']); off = false; await press(w, '再试一次'); assert.deepEqual(names(w), ['掷'])
})

test('登录过期：说登录过期，登回来接着', async (t) => {
  let bad = true; const w = await plain({ expired: () => bad }); t.after(() => w.close()); w.page.doRelogin = () => { bad = false }
  assert.deepEqual(list(w)[0].text, ['登录过期了']); await press(w, '重新登录'); await w.until(() => names(w).includes('掷'), '接上')
})

test('杀掉重进：正问要不要重掷、结尾没掷、结局没读完，都接得上', async (t) => {
  const a = await plain({ rolls: [15, 6, 18] }); await begin(a); await to(a, 'mid'); await press(a, '掷'); a.close()
  const b = await plain({ user: a.user, done: a.done, rolls: [18] }); assert.deepEqual(names(b), ['再掷', '认了']); await press(b, '认了'); await to(b, 'end'); b.close()
  const c = await open({ user: a.user, done: a.done, pack: dead(), ending: ENDING, rolls: [18] }); await c.enter(); await c.until(() => D(c).lost && names(c).length, '接着结尾'); assert.equal(c.page.finishes, 0, '没掷结尾就去了通关')
  await press(c, '掷'); if (names(c).includes('认了')) await press(c, '认了'); await c.until(() => c.page.data.chapter.ending, '结局'); c.close()
  const d = await open({ user: a.user, done: a.done, pack: dead(), ending: ENDING }); t.after(() => d.close()); await d.enter(); await finish(d)
})

/** 真的「我已到达」：没掷开局服务器不收，和线上一样；收了才算走过 */
function doors(w) {
  const send = w.app.sendRequest, seen = [], arrive = real.arrive; w.page.arrive = (id) => arrive.call(w.page, id, 'tap')
  w.app.getUserID = () => 'walk'   // 走查用的页面自己起了个账号名，请求那边要对得上
  w.app.sendRequest = (r) => {
    if (r.url === '/api/play/action-context') return setImmediate(() => r.success({ code: 200, data: { routeSessionId: 's1', expectedRouteVersion: w.done.size + 1 } }))
    if (r.url !== '/api/play/arrive') return send(r)
    setImmediate(() => {
      if (state(w).phase === 'START' || state(w).phase === 'POINTS') { seen.push('拦'); return r.success({ code: 409, errorCode: 'DR_NEED_UPDATE', msg: '小程序要更新', intentTerminal: true }) }
      const n = w.done.size + 1; w.call('GET', '/dev/stop', { topicId: 1, stop: n, kind: 'image' }); w.done.add(n); seen.push('过')
      r.success({ code: 200, intentTerminal: true, data: { nodeId: String(9000 + n), firstTime: true, done: n } })
    })
  }
  return seen
}
async function arrive(w, seen) {
  const n = w.done.size + 1, was = seen.length
  if (w.page._chapterTrailNext) { w.page.onStoryDone(); await sleep(60) }
  w.page.arrive(9000 + n); await w.until(() => seen.length > was, '第' + n + '站到站'); await sleep(60); w.page.loadData(); await sleep(170)
  return seen[seen.length - 1]
}

test('分包没下到：不用先点「再试一次」，第一站前面就有「掷」，掷完真的到得了站', async (t) => {
  const w = await open({ pack: dead(), rolls: [15] }); t.after(() => w.close()); await w.enter(); await w.until(() => names(w).includes('掷'), '按钮'); const seen = doors(w)
  assert.equal(D(w).lost, true, '没有「再试一次」'); assert.equal(list(w)[0].at, -1, '按钮不在第一站前面'); assert.ok(!w.page.data.chapterParas.some((p) => p.kind === 'stopdone'))
  assert.equal(await arrive(w, seen), '拦'); assert.deepEqual(names(w), ['掷'], '被拦了以后按钮没了')
  await begin(w); assert.equal(await arrive(w, seen), '过'); assert.equal(w.page.data.nodes[0].done, true)
})

test('断网进来，一直没有分包：网回来以后一站一站到站，走到结尾和通关', async (t) => {
  let off = true; const w = await open({ pack: dead(), ending: ENDING, rolls: [15, 19, 18], net: () => off }); t.after(() => w.close()); await w.enter()
  await w.until(() => names(w).includes('再试一次'), '断网的提示'); assert.equal(w.page.data.chapterParas.length, 0, '还没开局就露了正文'); assert.deepEqual(list(w)[0].text, ['断网了'])
  const seen = doors(w); off = false; await press(w, '再试一次'); await begin(w)
  for (let i = 0; i < 30 && !names(w).includes('掷') || state(w).canRoll === 'mid'; i++) {
    if (names(w).includes('恢复')) await press(w, '恢复'); else if (state(w).canRoll === 'mid') { await press(w, '掷'); assert.ok(state(w).mid.final) } else assert.equal(await arrive(w, seen), '过')
  }
  assert.equal(w.done.size, 8); assert.equal(seen.filter((x) => x === '过').length, 8); assert.equal(state(w).canRoll, 'end'); assert.equal(w.page.data.showFinish, false)
  await press(w, '掷'); await finish(w); assert.equal(w.stage.c, null, '中间用到了分包')
})

test('路上那颗没掷就读进后面的章：按钮跟过来，掷了还能到结尾', async (t) => {
  const w = await plain({ rolls: [15, 19, 18] }); t.after(() => w.close()); await begin(w); await to(w, 'mid')
  while (w.done.size < 8) { await w.stop(); if (names(w).includes('恢复')) await press(w, '恢复'); assert.deepEqual(names(w), ['掷'], '第' + w.done.size + '站以后按钮没了') }
  await press(w, '掷'); assert.ok(state(w).mid.final); await w.until(() => names(w).includes('掷') && state(w).canRoll === 'end', '结尾'); await press(w, '掷'); await finish(w)
})

test('隔一章才掷：点数和支线留在掷的地方，支线能做', async (t) => {
  const w = await plain({ rolls: [15, 19, 18] }); t.after(() => w.close()); await begin(w); await to(w, 'mid'); const first = w.page.data.chapter.id
  while (w.page.data.chapter.id === first) { await w.stop(); if (names(w).includes('恢复')) await press(w, '恢复') }
  const was = list(w).find((b) => b.k === 'now').at; await press(w, '掷'); await w.until(() => list(w).some((b) => b.k === 'side'), '支线'); assert.deepEqual(list(w).filter((b) => b.k === 'mid' || b.k === 'side').map((b) => b.at), [was, was])
  await press(w, list(w).find((b) => b.k === 'side').btns[0].t); assert.equal(state(w).side.done, true)
})

test('掷完结尾，结局没拿到：问要不要再试，拿到了照讲；先跳过也到得了通关', async (t) => {
  for (const skip of [false, true]) {
    const w = await plain({ rolls: [15, 19, 18] }); await begin(w); await to(w, 'mid'); await press(w, '掷'); await to(w, 'end')
    const send = w.app.sendRequest, was = wx.showModal, asked = []; let bad = true
    w.app.sendRequest = (r) => (r.url === '/api/play/journey/ending' && bad ? setImmediate(() => r.fail({ errMsg: 'request:fail' })) : send(r))
    wx.showModal = (o) => { asked.push(o.confirmText); bad = false; o.success({ confirm: !skip, cancel: skip }) }
    try { await press(w, '掷'); await finish(w); assert.deepEqual(asked, ['再试一次']); assert.equal(paras(w).includes('故事讲完了。'), !skip) } finally { wx.showModal = was; w.close() }
  }
})

test('分包没回音又没理提示条就走了一站：按钮路自己接上', async (t) => {
  const w = await open({ pack: new Promise(() => {}), say: () => false }); t.after(() => w.close()); await w.enter(); await w.until(() => D(w).lost, '提示条', 9000)
  w.page._diceStopped(); await w.until(() => names(w).includes('掷'), '按钮')
})

test('老系统没有的全局函数删掉，照样从开局走到通关', async (t) => {
  const gone = [[Object, 'hasOwn'], [Array.prototype, 'at'], [String.prototype, 'at'], [global, 'structuredClone'], [Array.prototype, 'findLast'], [Object, 'groupBy'], [String.prototype, 'replaceAll'], [Promise, 'any']].map(([o, k]) => [o, k, Object.getOwnPropertyDescriptor(o, k)]).filter((x) => x[2])
  gone.forEach(([o, k]) => { delete o[k] }); t.after(() => gone.forEach(([o, k, d]) => Object.defineProperty(o, k, d)))
  const w = await plain({ rolls: [15, 19, 18] }); t.after(() => w.close()); await begin(w); await to(w, 'mid'); await press(w, '掷'); await to(w, 'end'); await press(w, '掷'); await finish(w); assert.equal(Object.hasOwn, undefined)
})

test('分包一直没回音，玩家不想再等：换按钮版，再试也没回音还是按钮版，正文一直没先露', async (t) => {
  const w = await open({ pack: new Promise(() => {}), say: () => false }); t.after(() => w.close()); await w.enter()
  await w.until(() => D(w).lost && names(w).includes('掷') && !D(w).wait, '按钮版', 9000); assert.equal(w.page.data.chapterParas.length, 0); w.page.onDiceAgain(); await w.until(() => D(w).lost, '又没回音', 9000); await begin(w); await w.until(() => w.page.data.order === 'read' && w.page.data.chapterParas.length, '正文')
})

test('走到一半「再试一次」成功：换回真画面，从现在的状态接着', async (t) => {
  const w = await plain({ rolls: [15, 19] }); t.after(() => w.close()); await begin(w); await to(w, 'mid'); assert.equal(D(w).lost, true)
  const before = state(w); global.__pack = undefined; w.page.onDiceAgain(); await w.until(() => w.scene === 'story', '真画面')
  assert.equal(D(w).plain, null); assert.equal(D(w).lost, false); assert.equal(w.page._plain, null); assert.equal(state(w).stateVersion, before.stateVersion); assert.equal(D(w).mid.d.state, 'idle')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.mid, '真画面里掷出')
})

test('总控拿到了却起不来：直接走按钮路', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); const sel = w.page.selectComponent; w.page.selectComponent = (s) => (s === '#diceStage' ? null : sel(s))
  await w.enter(); await w.until(() => names(w).includes('掷'), '按钮路', 9000); assert.equal(D(w).ready, false); assert.equal(w.page.data.chapterParas.length, 0); await begin(w)
})

test('急停：不出按钮，正文照旧', async (t) => {
  const w = await plain({ rolls: [15] }); t.after(() => { w.call('GET', '/dev/off', { on: 0 }); w.close() }); await begin(w)
  w.call('GET', '/dev/off', { on: 1 }); await w.stop(); await w.until(() => !D(w).on, '关掉'); assert.equal(D(w).on, false); assert.deepEqual(Object.keys(D(w)).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.ok(w.page.data.chapterParas.length)
})

test('没开掷骰：不取分包、不发请求、没有提示条和按钮', async (t) => {
  const n = fetched.length, w = await open({ topic: 9, dice: false, pack: dead() }); t.after(() => w.close()); await w.enter(); await w.stop(); w.page._diceStopped()
  assert.equal(fetched.length, n); assert.equal(D(w).on, false); assert.deepEqual(Object.keys(D(w)).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.ok(!w.log.some((l) => l.includes('/check/run/'))); assert.equal(w.page._plain, undefined)
})
