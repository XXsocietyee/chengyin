'use strict'
// 故事页接不下去的几处（安卓 Skyline 报的），按玩家看见的样子断言。只用合成站点。
// 已有的不重复：章底收尾见 end.test.js，点「继续」见 back.test.js，快滑空屏见 tail-own.test.js、chapter-return.test.js。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { start, sleep, VH, X, layers } = require('./kit.js')
const WX = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const expr = (re) => { const f = new Function('d', 'with (d) { return (' + re.exec(WX)[1] + ') }'); return (d) => f(d) }
const SCROLL = expr(/class="chfull__scroll[^>]*scroll-y="\{\{([^"]*)\}\}"/), TITLE = expr(/<view class="chh" style="\{\{([^"]*)\}\}">/)
/** 进了新的一章以后：正文在、滑得动、没有东西盖着、飘着的章名收了 */
async function readable(w, id) {
  const d = w.page.data
  await w.until(() => String(d.chapter.id) === id && !d.dice.fly && d.chapterParas.length, '第三章正文', 4000); await sleep(300)
  assert.ok(d.chapterParas.some((p) => p.kind === 'text' && p.text), '没有正文'); assert.ok(SCROLL(d), '滑不动')
  assert.deepEqual([d.chapterGate.show, d.chEnter || '', !!d.dice.lock, !!d.dice.veil], [false, '', false, false])
  assert.ok(!layers(w).includes('空'), '整屏空')
}

test('跳过路上骰、第 5 站排在第二章末：自己进第三章（名字飞过去），正文出来、滑得动', async (t) => {
  const { open } = require('../story-page/kit.js'), { component } = require('../story-page/mount.js')
  const w = await open({ rolls: [15, 19, 18], body(d) { d.chapters[1].blocks.push(...d.chapters[2].blocks.splice(1, 2)); d.nodes[4].chapterId = d.chapters[1].chapterId } })
  t.after(() => w.close())
  const p = w.page, d = p.data
  await w.enter(); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '开章')
  await w.stop(); await w.stop(); p.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: null } } })
  await w.until(() => d.chapter.id === 702 && !p._wayT, '进第二章')
  await w.stop(); await w.stop(); await w.stop(); assert.equal(d.dice.way.way.slow, true)
  const c = component(path.join(X, 'pages/playrun/components/story-side/index'), { show: true, data: d.dice.way, reduced: false }), eyes = {}
  t.after(() => c.gone())
  c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(s, f) { eyes[s] = f }, disconnect() {} })
  c.createSelectorQuery = () => { let send, sel; const q = { select: (s) => { sel = s; return q }, fields(o, f) { send = f; return q }, exec: () => send(sel === '.sd__name' ? { left: 30, top: 500, width: 330, height: 30 } : null) }; return q }
  c.on.act = (e) => p.onDiceAct(e); c.up()
  await w.until(() => eyes['.sd__end'], '章底观察器'); eyes['.sd__end']({ intersectionRatio: 0 }); eyes['.sd__end']({ intersectionRatio: 1 })
  await w.until(() => d.chapter.id === 703, '进第三章')
  await w.until(() => !p._wayT && !d.dice.fly, '章名收掉', 4000)
  assert.ok(d.chapterParas.some((x) => x.kind === 'text' && x.text), '没有正文'); assert.ok(SCROLL(d), '滑不动')
  assert.deepEqual([d.chapterGate.show, d.chEnter || '', !!d.dice.lock, !!d.dice.veil], [false, '', false, false])
})

/** 一直做到第二章最后一站，点「继续」走完。滚动区按真机那样：整章重铺以后自己回到 0 */
async function twoChapters(t) {
  const w = await start({ kinds: ['choice'], cut: true, jump: true }); t.after(() => w.close()); await w.opening(); w.clear(); w.jumpy = true
  const tops = []
  for (let n = 1; n <= 4; n += 1) {
    await w.start(n); await w.give('choice', true); await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
    const film = n === 4 ? w.film() : null; w.shell.onNext(); await w.until(() => w.done.has(n), '走完'); await sleep(400)
    if (film) { film.stop(); tops.push(...film.l.map((x) => x.top)) }
    if (n === 2) { for (let i = 0; i < 12 && String(w.page.data.chapter.id) !== '702'; i += 1) { w.box.swipe(900); await sleep(30) } await w.until(() => String(w.page.data.chapter.id) === '702', '第二章', 4000); await w.door() }
  }
  return { w, tops }
}
test('第二章做完：停在原处，不跳回第一章开头', async (t) => {
  const { w, tops } = await twoChapters(t)
  assert.equal(String(w.page.data.chapter.id), '702'); assert.ok(tops.length && Math.min(...tops) > 200, '跳到最上面：' + Math.min(...tops)); assert.ok(w.box.top > 200)
})
test('连滑几下到第二章底：进第三章，正文出来、滑得动；章名飞着的时候原位标题藏着，只有一层', async (t) => {
  const { w } = await twoChapters(t), d = w.page.data
  w.page.setData({ reducedMotion: false })
  w.page._sky = true; w.page._tailOn(); w.page._sky = false
  await w.until(() => d.dice.way, '第二章章底', 4000)
  const set = w.page.setData, both = []; let flew = 0
  w.page.setData = (p, cb) => { set(p, cb); if (d.dice.fly) { flew += 1; if (TITLE(d) !== 'opacity:0') both.push(Object.keys(p).join()) } }
  for (let i = 0; i < 8 && String(d.chapter.id) === '702'; i += 1) { w.box.swipe(900); await sleep(8) }
  await readable(w, '703')
  assert.ok(flew > 0, '名字没飞，没量到'); assert.deepEqual(both, [])
  await w.until(() => !d.tail, '垫的那截撤掉', 4000); assert.ok(w.box.top + VH <= Math.max(VH, w.box.rows().end) + 1, '底下留空白')
})

test.after(() => setImmediate(() => process.exit()))
