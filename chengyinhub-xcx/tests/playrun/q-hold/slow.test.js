'use strict'
// 第 88 条：点「继续」以后服务器很慢，老面板、老站卡一帧都不出，停在做完那一屏等；服务器回来自己接着走。
// 没修时：题过了、readyForBase 还没到的，第三轮（约 12 秒）退回老面板。七种题 ×（到站、重读路线、玩法状态各慢 13、30 秒）×（readyForBase 到了、没到）。
// 时间快十倍（story-page/mount.js），七种题各开一个进程一起跑。KIND=match 只跑一种；拿旧代码跑就把这个目录拷过去
const { spawn } = require('node:child_process'), test = require('node:test'), assert = require('node:assert/strict')
const { start, KINDS, sleep } = require('../q-stuck/kit.js')
const BAD = ['老卡', '老面板', '老任务页', '开始弹窗', '空', '卡1'], SLOW = { 到站: /\/play\/(arrive|action-receipt)$/, 重读路线: null, 玩法状态: /advanced\/state/ }

/** 做到能点「继续」；ready=false：服务器从这一份回执起一直说还不能往下走，w.open() 以后才放 */
async function reading(t, kind, ready, slow) {
  const w = await start({ kinds: [kind], jump: true, cut: true, present: 'fullscreen' }); t.after(() => w.close()); w.shut = !ready; w.slow = {}
  const send = w.app.sendRequest; w.app.sendRequest = (r) => {
    const ok = r.success, mine = /advanced\/(state|action|start)/.test(r.url), q = mine ? Object.assign({}, r, { success: (x) => { if (w.shut && x.data && x.data.readyForBase) x = Object.assign({}, x, { data: Object.assign({}, x.data, { readyForBase: false }) }); ok(x) } }) : r
    const k = Object.keys(SLOW).find((n) => SLOW[n] && SLOW[n].test(r.url)), ms = Math.max(0, (w.slow[k] || 0) - Date.now()); if (/advanced\/state/.test(r.url)) w.asks = (w.asks || 0) + 1
    return ms ? setTimeout(() => send(q), ms) : send(q)
  }
  w.page.refreshRouteState = () => new Promise((ok) => setTimeout(() => ok(true), Math.max(0, (w.slow['重读路线'] || 0) - Date.now())))
  await w.opening(); w.clear(); w.jumpy = true; await w.start(1); if (kind === 'story') await w.give(kind, false); if (slow) { w.slow = slow(); w.from = Date.now() } await w.give(kind, true)
  if (kind === 'story') {
    assert.equal(w.shell, null)
    assert.equal(w.kit.quiz, 'told')
    assert.ok(w.kit.kit.ended && w.kit.told.text)
    w.ending = w.kit.told.text
  } else await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
  assert.equal(w.kit.readyForBase, !!ready, '台子没搭好')
  w.once = new Set(); const set = w.page.setData; w.page.setData = (p, cb) => { set(p, cb); const d = w.page.data, k = d.playKit || {}; if (d.sheet && d.sheet.show) w.once.add('老卡'); if (k.kit && !k.quiz) w.once.add('老面板') }
  return w
}
const clean = (w, f) => { const seen = new Set(f.l.flatMap((x) => x.up)); BAD.forEach((b) => assert.ok(!seen.has(b), b + ' 出来了：' + w.line(f.l))); assert.deepEqual([...w.once], []) }
const next = (w) => w.page.data.chapterParas.some((p) => p.kind === 'game' && String(p.nodeId) === '9002')

if (!process.env.KIND) {
  const jobs = Object.keys(KINDS).flatMap((k) => [[k, 13000], [k, 30000]]).concat([['else', 0]])
  test('第 88 条', { concurrency: 8 }, (t) => Promise.all(jobs.map(([kind, lag]) => t.test(kind + (lag ? ` 慢 ${lag / 1000} 秒` : ''), () => new Promise((ok, no) => { const env = Object.assign({}, process.env, { KIND: kind, LAG: lag || '' }); delete env.NODE_TEST_CONTEXT; const c = spawn(process.execPath, ['--test-force-exit', __filename], { env }); let out = ''; c.stdout.on('data', (d) => { out += d }); c.stderr.on('data', (d) => { out += d }); c.on('close', (code) => (code ? no(new Error(out)) : ok())) })))))
} else if (process.env.KIND === 'else') {
  for (const how of ['按返回', '画布坏了', '外壳还没报读到回复画布就坏了']) test(`题过了、还没让往下走时${how}：不出老面板，等到了自己接着走`, async (t) => {
    const w = await reading(t, 'match', false), f = w.film(); if (how === '按返回') w.shell.onClose(); else { if (how !== '画布坏了') w.page._quizNow.read = null; w.page._quizBack(true) }
    await sleep(800); assert.equal(w.done.size, 0); w.shut = false; await w.until(() => w.done.has(1) && next(w), '自己接着走', 2000); f.stop(); clean(w, f)
  })
  test('服务器一直明白回「还不能往下走」：那一站放回没做完，点得动，点了就再走一次', async (t) => {
    const w = await reading(t, 'match', false); w.shell.onNext(); await w.until(() => !w.page._quizLaid, '放回没做完', 9000); assert.deepEqual([...w.once], [])
    const n0 = w.asks; await w.until(() => w.asks > n0 && !w.page._quizAsks, '自己又问了一次', 1000); const n = w.asks
    w.page.openSheet(w.page.data.nodes[0]); await sleep(5); assert.ok(w.asks > n, '点了没反应'); w.shut = false; await w.until(() => w.done.has(1), '接着走', 2000); assert.deepEqual([...w.once], [])
  })
  test('等的时候断网：不出老面板、不空着，网回来自己接着走', async (t) => {
    const w = await reading(t, 'choice', false), was = w.app.sendRequest; let off = true; w.app.sendRequest = (r) => (off && /api\/play/.test(r.url) ? setImmediate(() => r.fail({ errMsg: 'request:fail' })) : was(r))
    const f = w.film(); w.shell.onNext(); await sleep(2500); w.shut = false; off = false; await w.until(() => w.done.has(1) && next(w), '网回来接着走', 2500); f.stop(); clean(w, f)
  })
  test('没过的照旧：还没答对就退回，老面板接着做', async (t) => {
    const w = await start({ kinds: ['match'] }); t.after(() => w.close()); await w.opening(); w.clear(); await w.start(1); w.page._quizBack(false); assert.equal(w.old(), true)
  })
  test('没开掷骰的照旧：过了、点了继续没走成，四秒放出现有面板', async (t) => {
    const w = await require('../m7-q/kit.js').open({ kinds: ['match'] }); t.after(() => w.close()); await w.enter(); await w.start(1); w.page.continueStoryGame = () => {}
    w.page.setData({ 'playKit.kit': Object.assign({}, w.kit.kit, { passed: true }) }); w.page._quizRest(); await w.until(() => w.old(), '现有面板', 1500)
  })
} else {
  const kind = process.env.KIND
  for (const what of Object.keys(SLOW)) for (const lag of process.env.LAG ? [+process.env.LAG] : [13000, 30000]) for (const ready of [true, false]) test(`${kind}：${what}慢 ${lag / 1000} 秒，readyForBase ${ready ? '到了' : '没到'}`, async (t) => {
    const late = () => ({ [what]: Date.now() + lag }), early = ready && what !== '玩法状态', w = await reading(t, kind, ready, early && late); if (!early) w.slow = late()   // 判对那一刻就在后面交站了（story-gate）：慢要从交以前算起。服务器到这一刻才缓过来：请求自己 20 秒会超时，再问一次才拿得到
    if (what === '玩法状态' && !ready) w.shut = false; else if (!ready) setTimeout(() => { w.shut = false }, 13000)
    const f = w.film(), t0 = w.from || Date.now(); if (kind !== 'story') w.shell.onNext(); await w.until(() => w.done.has(1) && next(w), '自己接着走', 7000); f.stop(); clean(w, f)
    if (kind === 'story') {
      assert.deepEqual(w.arrived, [1])
      assert.equal(w.srv.sessions[9001].version, 3)
      assert.ok(f.l.some(x => x.up.includes('正文选择')))
      assert.ok(w.ending.split('\n').every(line => w.paras().filter(p => p.text === line).length === 1))
    }
    if (what !== '玩法状态' || !ready) assert.ok(Date.now() - t0 >= lag - 200, '没慢下来，白测了')
  })
}
