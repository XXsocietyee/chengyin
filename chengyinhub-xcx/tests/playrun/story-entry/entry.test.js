'use strict'
// 一站只有一个入口。四套 ×（有坐标、没坐标、在家）×（第一站、第二站、退出再进、慢 3 秒、断网、太远、拒绝定位），真页面，时间快十倍。
// 十二组各开一个进程；只跑一组：LOOK=paper AT=lat node --test entry.test.js
const { spawn } = require('node:child_process'), test = require('node:test'), assert = require('node:assert/strict')
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], ATS = { lat: '有坐标', none: '没坐标', home: '在家' }
if (!process.env.LOOK) {
  const jobs = LOOKS.flatMap((l) => Object.keys(ATS).map((a) => [l, a]))
  test('四套 × 三种站', { concurrency: 4 }, (t) => Promise.all(jobs.map(([l, a]) => t.test(l + ' ' + ATS[a], () => new Promise((ok, no) => { const env = Object.assign({}, process.env, { LOOK: l, AT: a }); delete env.NODE_TEST_CONTEXT; const c = spawn(process.execPath, ['--test-force-exit', '--test-reporter=tap', __filename], { env }); let out = ''; c.stdout.on('data', (d) => { out += d }); c.stderr.on('data', (d) => { out += d }); c.on('close', (code) => (code ? no(new Error(out)) : ok())) })))))
} else {
  const { start, again, sleep, desk } = require('../story-gate/kit.js'), LOOK = process.env.LOOK, AT = process.env.AT
  const wear = (o) => Object.assign({ look: { style: LOOK.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + LOOK + ' look-dice' }, AT === 'home' ? { at: 'none', placed: false } : { at: AT }, o)
  const one = (w) => { assert.deepEqual(w.up(), { seat: true, go: false, next: false, old: false }) }
  /** 记下从现在起：going 走过哪几步、空位的高、有没有多出别的入口 */
  function watch(w) {
    const p = w.page, set = p.setData, r = { going: [], h: [], more: 0, toasts: w.toasts.length }; let last = null
    p.setData = (x, cb) => { set(x, cb); const d = p.data.dice, g = d.going ? d.going.state : null, u = w.up(); if (g !== last) { last = g; r.going.push(g) } if (d.seat) r.h.push([d.seat.sign, d.seat.h]); else r.h.push(null); if (u.go || u.next || u.old) r.more += 1 }
    r.ok = () => { assert.equal(r.more, 0, '多出一个入口'); assert.equal(w.cards, 0, '出了站卡'); r.h.reduce((a, b) => { if (a && b && a[0] === b[0]) assert.ok(b[1] >= a[1], '空位变矮了'); if (a && !b) assert.fail('正文没接长空位就没了'); return b }, null) }
    return r
  }
  const tap = (w, n) => { const p = w.page, d = p.data, was = JSON.stringify([p._going, p._quizLaid, d.advancedPlay.show, d.playKit.quiz, d.dice.scene, d.dice.seat]); assert.equal(p.goStop(9000 + n), true, '没接住 ' + was); assert.equal(w.page.data.dice.going.state, 'sent'); assert.equal(w.page.goStop(9000 + n), false, '正在进又接了一次') }
  // 题壳能点「继续」时，到站请求可能还没发出。沿用 go 的 6 秒，在同一窗口等第一站提交。
  const finishFirst = async (w) => {
    await w.give('choice', true)
    await w.until(() => w.done.has(1) && w.ph === 'read' && w.shell._m.view().ready, '第一站已提交且能点继续', 6000)
    w.shell.onNext()
  }
  const quiet = (w) => w.until(() => !w.page.data.dice.going, '不等了')
  const slow = (w, ms) => { const was = w.app.sendRequest; w.app.sendRequest = (r) => (w.slow && /advanced\/start/.test(r.url) ? setTimeout(() => was(r), ms) : was(r)); w.slow = true }

  test('第一站、第二站：最多点两下到题，中间不出站卡，空位不变矮', async (t) => {
    const w = await start(t, wear()), r = watch(w); one(w); assert.equal(w.page.data.dice.seat.id, 9001); tap(w, 1); await w.until(w.can, '题'); assert.ok(1 + w.asked.length <= 2, w.asked.join()); await quiet(w); assert.equal(r.going[0], 'sent'); assert.equal(r.going[r.going.length - 1], null)
    await finishFirst(w); await w.until(() => w.count() === 1, '1/8'); await w.ready(2); await sleep(150); one(w); assert.equal(w.page.data.dice.seat.id, 9002); const n = w.asked.length
    tap(w, 2); await w.until(w.can, '第二题'); assert.equal(w.asked.length, n, '又问了'); r.ok(); assert.equal(w.page.goStop(9001), false, '做完的站')
  })
  // 在家的站上次开着题：重进直接回到题里，是原来就有的
  test('退出再进：还是只有空位', async (t) => {
    const a = await start(t, wear()); a.page.goStop(9001); await a.until(a.can, '题'); const b = await again(t, a, wear()); await b.until(() => b.up().seat || b.can(), '再进'); const r = watch(b); if (!b.can()) one(b); if (!b.can()) b.page.goStop(9001); await b.until(b.can, '题'); r.ok()
  })
  // 真机：题里按返回，只剩宠物那一行，没有回到这一站的卡
  test('题里按返回：空位还在，再点回到同一题', async (t) => {
    const w = await start(t, wear()), r = watch(w); tap(w, 1); await w.until(w.can, '题'); await sleep(300); w.page.onGameStageBack(); await w.until(() => !w.can() && w.up().seat, '回到故事有空位', 6000); await sleep(200); one(w); assert.equal(w.page.data.dice.seat.id, 9001)
    assert.equal(w.page.goStop(9001), true, '点了没反应'); await w.until(w.can, '再进同一题'); assert.equal(w.count(), 0); void r
  })
  test('慢 3 秒：按下、三个点、题到了收掉；不出别的提示', async (t) => {
    const w = await start(t, wear()); slow(w, 3000); const r = watch(w); tap(w, 1); await w.until(w.can, '题', 9000); await quiet(w); const g = r.going.filter(Boolean); assert.deepEqual(g.slice(-1), ['wait']); assert.ok(!g.includes('late')); assert.equal(w.toasts.length, r.toasts, w.toasts.join()); r.ok()
  })
  test('断网：再试一次；网好了再点就进，不多交', async (t) => {
    const w = await start(t, wear()); const r = watch(w); w.off = true; tap(w, 1); await w.until(() => (w.page.data.dice.going || {}).state === 'late', '再试一次', 9000); assert.equal(w.toasts.length, r.toasts, w.toasts.join()); one(w)
    w.off = false; tap(w, 1); await w.until(w.can, '题'); await quiet(w); assert.equal(w.posts.length, 0); r.ok()
  })
  test('拒绝定位：照原来的问，选了桌面完成就进，一局只问一次', async (t) => {
    const w = await start(t, wear({ say: desk })); const r = watch(w); tap(w, 1); await w.until(w.can, '题'); assert.deepEqual(w.asked, AT === 'home' ? [] : ['开启定位', '没开定位，按桌面完成？'])
    await finishFirst(w); await w.until(() => w.count() === 1, '1/8', 9000); await w.ready(2); const n = w.asked.length; tap(w, 2); await w.until(w.can, '第二题'); assert.equal(w.asked.length, n); r.ok()
  })
  if (AT === 'lat') test('太远：开题前就说，不开题，还停在原处，再点再问', async (t) => {
    const w = await start(t, wear({ away: { latitude: 31.3, longitude: 121.4 }, say: (m) => !/还没到起点/.test(m.title) })), r = watch(w); tap(w, 1); await w.until(() => w.asked.includes('还没到起点') || w.sheets.length, '说太远'); await quiet(w); assert.equal(w.page.data.advancedPlay.show, false); assert.equal(w.sent.length, 0); r.ok(); assert.equal(w.up().seat, true)
    if (w.page.data.startModeSheetShow) w.page.onStartModeCancel(); await sleep(60); assert.equal(w.page.goStop(9001), true)
  })
}
