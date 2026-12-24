'use strict'
// 真的故事页、真的总控、真的题壳和恢复球，对着合同里的假服务器：题开着心没了 → 球 → 回到同一题同一步 → 做完 → 下一站能走。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, KINDS } = require('../m7-q/kit.js')
const wrongOf = (kind) => (kind === 'match' ? { pairs: [['b', '3']] } : KINDS[kind].steps ? KINDS[kind].steps.wrong[0] : KINDS[kind].wrong)
const feel = (w) => w.stage.c.data.d['run-feel']
/** 直接把心扣到剩 n 颗：服务器先扣，画面再重读 */
async function heartsTo(w, n) { while (w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data.stat.hp > n) w.call('GET', '/dev/wrong', { topicId: 1, stop: 2, kind: 'image' }); w.page._diceStopped(); await w.until(() => w.run.stat.hp === n && !w.run.zero.length, '剩 ' + n) }
async function broke(w, kind) {
  if (kind === 'choice') w.call('GET', '/dev/wrong', { topicId: 1, stop: 1, kind })   // 整份交的走现有玩法接口，那边扣心；假服务器分两份，这里替它扣
  w.answer(wrongOf(kind)); await w.until(() => w.run.zero.includes('hp'), '心没了')
  // 这里没有画布，题里东西坏掉那一下由题组件的震动名说
  w.shell.kids[Object.keys(w.shell.kids).find((k) => /^q-/.test(k))].triggerEvent('feel', { name: 'wrong' })
}
async function start(t, kind, more) {
  const w = await open(Object.assign({ kinds: [kind], dice: true, rolls: [15] }, more)); t.after(() => w.close()); await w.opening(); await heartsTo(w, 1); await w.start(1); return w
}

for (const kind of ['match', 'spell', 'choice']) {
  test('题做到一半心没了：' + kind + ' 当场进球，补完回到同一题同一步，做完下一站能走', async (t) => {
    const w = await start(t, kind)
    if (kind === 'match') { w.answer(KINDS.match.steps.right[0]); await w.until(() => w.shell._m.view().receipt.seq > 0 && w.ph === 'play', '先连对一根') }
    const shell = w.shell, key = w.page._quizNow.key, done = () => JSON.stringify((w.run.judges || {})[1] && w.run.judges[1].done)
    await broke(w, kind)
    assert.equal(feel(w).event.type, 'lose'); assert.equal(w.stage.c.data.d['run-ball'], undefined, '先碎心，不马上来球')
    const kept = done()
    await w.until(() => w.stage.c.kids['run-ball'], '题里当场来球', 6000)
    assert.equal(w.scene, 'quiz'); assert.equal(w.shell, shell, '题拆了')
    const beats = [], n = w.shell._nudge; if (n) ['pause', 'touch'].forEach((k) => { const f = n[k]; n[k] = (...a) => { beats.push(k); return f.apply(n, a) } })
    await w.until(() => w.stage.c.data.under, '题退下去'); assert.equal(w.page.data.dice.quiet, true)
    await w.tap('run-ball'); await w.until(() => !w.stage.c.kids['run-ball'], '球走了', 9000)
    assert.equal(w.run.stat.hp, w.run.healTo.hp); assert.equal(w.stage.c.data.under, false); assert.equal(w.page.data.dice.quiet, false); assert.ok(!n || beats.includes('touch'), '露出来没有从头数五秒')
    assert.equal(w.scene, 'quiz'); assert.equal(w.shell, shell); assert.equal(w.page._quizNow.key, key); assert.equal(done(), kept, '做到哪一步变了')
    await w.until(() => w.ph === 'play', '又能动')
    if (kind === 'match') for (const a of KINDS.match.steps.right.slice(1)) { const q = w.shell._m.view().receipt.seq; w.answer(a); await w.until(() => w.shell._m.view().receipt.seq > q, '接着连') } else await w.give(kind, true)
    await w.go(); await w.until(() => w.done.has(1) && w.scene === 'story' && w.run.road.now === 2, '走到第二站'); await w.start(2)
    assert.equal(w.page._quizNow.nodeId, '9002')
  })
}

test('球到一半杀掉重进：先把球补完，题还在、还能做', async (t) => {
  let cut = false; const a = await start(t, 'match', { net: () => cut }); a.answer(KINDS.match.steps.right[0]); await a.until(() => a.shell._m.view().receipt.seq > 0 && a.ph === 'play', '先连对一根')
  await broke(a, 'match'); cut = true   // 没有画布的球会自己补满：断着网，让它停在一半
  await a.until(() => a.stage.c.kids['run-ball'], '来球', 6000); const kept = JSON.stringify(a.run.judges[1].done), store = a.kept(); a.close()
  const w = await open({ kinds: ['match'], dice: true, user: a.user, done: a.done, store }); t.after(() => w.close()); await w.enter()
  await w.until(() => w.scene === 'ball', '重进先补'); await w.tap('run-ball'); await w.until(() => w.scene !== 'ball' && w.run.stat.hp > 0, '补完回故事', 9000)
  await w.until(() => w.scene === 'quiz' && w.ph === 'play', '题自己又打开', 9000); assert.equal(JSON.stringify(w.run.judges[1].done), kept)
  for (const x of KINDS.match.steps.right.slice(1)) { const q = w.shell._m.view().receipt.seq; w.answer(x); await w.until(() => w.shell._m.view().receipt.seq > q, '接着连') }
  await w.go(); await w.until(() => w.done.has(1), '做完')
})

test('减弱动态：不抖、不让字，来球早 1.4 秒，回来还是那道题', async (t) => {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15], store: { play_reduced_motion: true } }); t.after(() => w.close()); await w.opening(); await heartsTo(w, 1); await w.start(1)
  assert.equal(w.stage.c.data.reduced, true); const shell = w.shell; await broke(w, 'choice')
  const t0 = Date.now(); await w.until(() => w.stage.c.kids['run-ball'], '来球'); const ms = Date.now() - t0; assert.ok(ms > 1200 && ms < 2400, String(ms)); await w.tap('run-ball'); await w.until(() => !w.stage.c.kids['run-ball'], '球走了', 9000)
  assert.equal(w.shell, shell); assert.equal(w.scene, 'quiz')
})

test('答错：题不晃，题面让开；故事里掉心抖的是故事那一页', async (t) => {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15] }); t.after(() => w.close()); await w.opening(); await w.start(1)
  const dims = []; w.shell.animate = (sel, f, ms) => dims.push([sel, ms, f.map((x) => x.opacity).join()]); w.call('GET', '/dev/wrong', { topicId: 1, stop: 1, kind: 'choice' }); w.answer(wrongOf('choice'))
  await w.until(() => w.run.stat.hp < 5 && w.stage.c._s.feels.length, '服务器扣了'); w.stage.c.onFeel({ detail: { name: 'wrong' }, currentTarget: { dataset: { part: 'q-shell' } } })
  const moved = []; const was = w.page.setData; w.page.setData = function (d, f) { if (/quake/.test(JSON.stringify(Object.keys(d).concat(Object.keys(d.dice || {}))))) moved.push(d); return was.call(this, d, f); };
  await w.until(() => dims.length, '题面让开', 6000); assert.deepEqual(dims, [['.qs__stem', 940, '1,0.2,0.2,1']], '星尘碎 1150，让 690，再用 250 回来')
  assert.equal(w.page.data.dice.quake, undefined); assert.deepEqual(moved, []); assert.ok(!('quake' in w.stage.c.data))
  const s = await open({ dice: true, kinds: ['choice'], rolls: [15] }); t.after(() => s.close()); await s.opening(); s.page.setData({ reducedMotion: false }); s.call('GET', '/dev/wrong', { topicId: 1, stop: 1, kind: 'choice' }); s.page._diceStopped()
  await s.until(() => s.page.data.dice.quake, '故事抖')
})

test('答对得星：题收好以后当场拼；满五颗也亮', async (t) => {
  for (const luck of [1, 5]) {
    const w = await open({ kinds: ['choice'], dice: true, rolls: [15] }); t.after(() => w.close())
    await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.until(() => w.scene === 'points', '分点')
    w.stage.c.onAct({ detail: { type: 'points', payload: { hp: 5, sta: 10 - luck, luck } } }); await w.until(() => w.run.stat, '分好'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '故事'); await w.start(1)
    // 满五颗那一下很短，机器忙的时候轮询会错过：每次画都记下来
    const st = w.stage.c, paint = st._paint; let at = 0, e = null, on = 0; st._paint = function () { paint.call(st); const x = feel(w) && feel(w).event; if (x && !e) { e = x; on = Date.now() } }
    const go = st._go; st._go = function (ev) { if (ev.type === 'seen' && ev.what === 'read') at = Date.now(); return go.call(st, ev) }
    w.answer(KINDS.choice.right); await w.until(() => e, '得星', 9000); assert.ok(at && on - at >= 600, '没等收好'); assert.deepEqual([e.type, e.k, e.from, e.to], ['gain', 'luck', luck, Math.min(5, luck + 1)]); assert.equal(w.scene, 'quiz'); assert.equal(w.run.stat.luck, luck, '这时服务器还没给，到站才给')
    await w.until(() => !feel(w).event, '拼完', 9000); await w.go(); await w.until(() => w.done.has(1) && w.scene === 'story', '到站'); assert.deepEqual(w.stage.c._s.feels, [], '又演了一遍')
  }
})

test('网页的数：等多久、抖多少、让多久，都还在原来那几行', (t) => {
  let web; try { web = (f) => require('node:child_process').execFileSync('git', ['show', 'origin/proto/dice-run:proto/run/src/' + f], { cwd: __dirname, encoding: 'utf8', stdio: 'pipe', maxBuffer: 1 << 26 }); web('run.css') } catch (e) { t.skip('没有 origin/proto/dice-run'); return }
  assert.ok(web('ball.js').includes("(JN.X() && !still() ? 1900 : 500) : 1700")); assert.ok(web('base.html').includes("s.hp === 0) setTimeout(hpZero, 900)")); assert.ok(web('feel.js').includes("DICE.still() ? 0 : 650")); assert.ok(web('feel.js').includes("[0, -1, .85, -.55, .3, 0]"))
  assert.match(web('run.css'), /#ph\.bb-on :is\(\.rd,.*\.jn,.*transition:opacity \.35s/); assert.ok(web('run.css').includes('.fl-q .jn-q{opacity:.2!important}'))
})

test('没开掷骰的主题：故事那一层的样式一个字没变', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../../pages/play/index.wxml'), 'utf8'), m = /<view class="chfull__stage"[^>]*? style="\{\{(dice\.on \?[^"]*? : '')\}\}/.exec(src)
  const css = (d) => new Function('d', 'with(d){return (' + m[1] + ')}')(d); assert.equal(css({ dice: { on: false }, reducedMotion: false }), '')
  const on = (x, r) => css({ dice: Object.assign({ on: true, veil: false }, x), reducedMotion: !!r }); assert.equal(on({}), 'transform-origin:50% 100%;opacity:1;'); assert.equal(on({ quiet: true }), 'transform-origin:50% 100%;opacity:0;transition:opacity .35s;'); assert.equal(on({ quiet: true, quake: 'a' }, true), 'transform-origin:50% 100%;opacity:0;')
})
