'use strict'
// 真故事页 + 真总控 + 照合同的假服务器：背包、「我的状态」、结算读到的都是这一局的数。画面起不来、分包没来，换成按钮版也一样。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, opening, sleep } = require('../m7-aa/kit.js'), { sheet, bag } = require('./off.js')
const d = (w) => w.page.data, state = (w) => w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
const right = async (w) => { const n = w.done.size + 1; w.call('GET', '/dev/stop', { topicId: 1, stop: n, kind: 'choice', clean: 1 }); w.done.add(n); w.page.loadData(); await sleep(170) }
const wrong = async (w, stop, times = 1) => { for (let i = 0; i < times; i += 1) w.call('GET', '/dev/wrong', { topicId: 1, stop, kind: 'choice' }); w.page._diceStopped(); await sleep(60) }

/** 三处各打开一次，读到的数都要等于服务器现在这一局 */
function same(w, why) {
  const p = w.page, run = state(w), three = [run.stat.hp, run.stat.sta, run.stat.luck], t = run.tally
  p.openThemeBackpack(); assert.equal(d(w).themeBackpackOpen, true); const b = bag(p); p.closeThemeBackpack()
  assert.deepEqual(b.stats.map((s) => [s.name, s.value]), [['HP', three[0]], ['体力', three[1]], ['幸运', three[2]]], why + '：背包')
  p.openCharOverlay(); assert.equal(d(w).charOv.show, true, why + '：状态没打开'); const { pop } = d(w).charOv.view
  assert.deepEqual(pop.bars.map((x) => [x.n, x.v]), [['HP', three[0]], ['体力', three[1]], ['幸运', three[2]]], why + '：我的状态')
  assert.deepEqual(pop.facts.slice(-2), [{ v: t.act + '/8', k: '走过的站' }, { v: '' + t.first, k: '一次答对' }], why); p.closeCharOverlay()
  const { facts, chips } = sheet(p, 'recap'), of = (k) => facts.find((f) => f.k === k).v
  assert.deepEqual([of('走过的站'), of('一次答对')], [t.act + '/8', '' + t.first], why + '：结算'); assert.equal(chips.includes('HP 全满'), three[0] >= run.caps.hp, why + '：结算的 HP')
  assert.ok(sheet(p, 'record').rows.some((r) => r.t === `一次答对 ${t.first} 题 · 答错 ${t.wrong} 次`), why + '：游玩记录')
  return run
}
/** 骰子那套全收了：三处回到没开掷骰的样子 */
function plainAgain(w) {
  const p = w.page; assert.deepEqual([p._bagRun, p._runPanels, d(w).bagRunOn], [null, null, false])
  assert.deepEqual(bag(p).stats.map((s) => s.value), ['—', '—', '—']); assert.deepEqual(bag(p).items, []); assert.equal(sheet(p, 'recap').dice, undefined); assert.equal(d(w).charOv.show, false)
}

test('分完点、答错一次、用一件道具、归零：三处每次都是这一局的数', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
  const a = same(w, '分完点'); await right(w); await w.until(() => bag(w.page).items.length, '送的东西'); same(w, '答对一站')
  await wrong(w, 2); const b = same(w, '答错一次'); assert.equal(b.stat.hp, a.stat.hp - 1); assert.equal(b.tally.wrong, 1)
  w.page.openThemeBackpack(); await w.page.onThemeBagAction({ detail: { operation: 'USE', id: 'run:1' } }); assert.equal(d(w).themeBagBusy, true); await w.until(() => !d(w).themeBagBusy, '用掉')
  const c = same(w, '用一件道具'); assert.ok(c.stat.sta > b.stat.sta); assert.deepEqual(bag(w.page).items, [])
  await wrong(w, 2, c.stat.hp); const z = same(w, '归零'); assert.deepEqual([z.stat.hp, z.zero], [0, ['hp']]); assert.equal(d(w).themeBag.healRow.title, 'HP 归零')
})

test('「我的状态」开着的时候答错：跟着变，不用关了再开', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); w.page.openCharOverlay(); const hp = () => d(w).charOv.view.pop.bars[0].v, was = hp()
  await wrong(w, 1); assert.equal(hp(), was - 1)
})

test('急停：三处回到原样，开着的收起来', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); await right(w); w.page.openCharOverlay()
  w.call('GET', '/dev/off', { on: 1 }); t.after(() => w.call('GET', '/dev/off', { on: 0 })); await w.stop(); await w.until(() => !d(w).dice.on, '关掉'); plainAgain(w)
})

test('换了一局：上一局的数、开着的卡、没弹完的「获得」都不留', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); await right(w); w.page.openCharOverlay(); w.page._gains = [{ t: '上一局的' }]
  w.page._dicePanels({ ...w.run, sessionId: 'next', stat: null, items: [], tally: null, answers: [] })
  assert.deepEqual([d(w).charOv.show, w.page._gains, bag(w.page).items], [false, [], []]); assert.deepEqual(bag(w.page).stats.map((s) => s.value), ['—', '—', '—'])
})

test('画面起不来换成按钮版：数接着是这一局的，道具照样用得掉，归零那一行点了就恢复', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); await right(w); await w.until(() => bag(w.page).items.length, '东西')
  w.page._diceFail(true); await sleep(60); assert.ok(w.page._plain); const a = same(w, '换成按钮版'); assert.equal(bag(w.page).items.length, 1)
  await w.page.onThemeBagAction({ detail: { operation: 'USE', id: 'run:1' } }); await w.until(() => !d(w).themeBagBusy && !d(w).dice.wait, '用掉'); const b = same(w, '用一件道具'); assert.ok(b.stat.sta > a.stat.sta); assert.deepEqual(bag(w.page).items, [])
  await wrong(w, 2, b.stat.hp); await sleep(60); same(w, '归零'); w.page.onThemeBagAction({ detail: { operation: 'HEAL' } }); await w.until(() => !state(w).zero.length && !d(w).dice.wait, '恢复'); assert.ok(same(w, '恢复以后').stat.hp > 0)
})

test('按钮版没连上：点「使用」按钮松开、说一声，东西还在', async (t) => {
  let off = false; const w = await open({ rolls: [15], net: () => off }); t.after(() => w.close()); await opening(w); await right(w); await w.until(() => bag(w.page).items.length, '东西')
  w.page._diceFail(true); await sleep(60); const said = []; global.wx.showToast = (o) => said.push(o.title); off = true
  await w.page.onThemeBagAction({ detail: { operation: 'USE', id: 'run:1' } }); await w.until(() => !d(w).themeBagBusy, '松开'); assert.deepEqual([said, bag(w.page).items.length], [['断网了'], 1])
})

test('分包一直没来：按钮版走完开局，三处也是这一局的数；答错跟着变，急停回原样', async (t) => {
  const dead = Promise.reject(new Error('没下来')); dead.catch(() => {})
  const w = await open({ pack: dead, rolls: [15], say: () => false }); t.after(() => w.close()); await w.enter()
  const press = async (n) => { const b = () => (d(w).dice.plain || [])[0]; await w.until(() => b() && b().btns[0] && b().btns[0].t === n && !d(w).dice.wait, n, 9000); w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }) }
  await press('掷'); await press('就这样分'); await w.until(() => state(w).stat && !d(w).dice.wait, '分好'); assert.equal(w.page._diceKit, undefined)
  const a = same(w, '分完点'); await wrong(w, 1); await sleep(60); assert.equal(same(w, '答错一次').stat.hp, a.stat.hp - 1); await right(w); await sleep(60); same(w, '走一站')
  w.call('GET', '/dev/off', { on: 1 }); t.after(() => w.call('GET', '/dev/off', { on: 0 })); await w.stop(); await w.until(() => !d(w).dice.on, '关掉'); plainAgain(w)
})
