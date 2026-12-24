'use strict'
// B：选完回故事，同一句回应只出一次，留正文行里那份。顺序：写的那句 → 结局的标题 → 结局的正文。
// 从读回复到服务器回来，那一行下面一段不多一段不少；以前存在手机里的（结局记在写的那句上，正文行里没有）也照这个显示。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep, KINDS } = require('../m7-q/kit.js'), INK = 'cy_dice_ink_v1'
const TITLE = '门开了', BODY = '屋里亮着一盏灯。\n钥匙还挂在原处。', END = [TITLE].concat(BODY.split('\n'))
const under = (w) => { const L = w.paras(), at = L.findIndex((p) => p.kind === 'stopdone'); let n = at + 1; while (L[n] && L[n].kind === 'text') n += 1; return L.slice(at + 1, n).map((p) => p.text) }
const line = (w) => ((w.page.data.dice.echo || {})['9001'] || {}).said || []
const seen = (w) => line(w).flatMap((s) => s.after || []).concat(under(w))
const me = (w) => { w.page._playOwner = w.page._playMember(); w.page._boundPlayOwner = function () { return this._playOwner }; w.page.setData({ reducedMotion: false }) }
const again = async (t, a, change) => { const store = a.kept(); if (change) change(store); const b = await open({ dice: true, rolls: [15], kinds: ['story'], user: a.user, store, done: a.done }); t.after(() => b.close()); me(b); await b.enter(); await b.until(() => b.scene === 'story' && b.paras().some((p) => p.kind === 'stopdone') && line(b).length, '进故事'); await sleep(80); return b }
async function start(t) {
  const w = await open({ dice: true, rolls: [15], kinds: ['story'] }), send = w.app.sendRequest; t.after(() => w.page._playDisposed || w.close())
  w.app.sendRequest = (r) => send(/advanced\/(action|state)/.test(r.url) ? Object.assign({}, r, { success: (x) => { const v = JSON.parse(JSON.stringify(x)), s = ((v.data.playKit || {}).branch || {}).currentStep; if (s && s.terminal) { s.title = TITLE; s.body = BODY } r.success(v) } }) : r)
  me(w); await w.opening(); await w.start(1); await w.give('story', false); const s = w.shell; s._kid().end = () => {}
  // 这里没有画布：题组件演完交成品图的那一下，由这里替它说
  w.answer(KINDS.story.right); await w.until(() => w.ph === 'right', '判对'); s.onSettle({ detail: { seq: s._m.view().receipt.seq, image: 'wxfile://one.png', at: { x: 0, y: 360, w: 375, h: 183 }, said: [{ text: '应一声', fs: 40, lines: ['应一声'], dwell: '12', after: [] }] } })
  await w.until(() => w.ph === 'read' && line(w).length, '读回复'); return w
}

test('读回复、落进故事、服务器回来以后：结局三段都只出一遍，次序对，一直没变过', async (t) => {
  const w = await start(t), log = []; const look = () => { const s = JSON.stringify(under(w)); if (log[log.length - 1] !== s) log.push(s) }
  await sleep(40); look(); const set = w.page.setData; w.page.setData = function (p, cb) { const r = set.call(this, p, cb); look(); return r }
  assert.deepEqual(under(w).slice(0, 3), END); assert.ok(line(w).every((s, i, L) => i < L.length - 1 || !(s.after || []).length), '写的那句下面还带着结局')
  await w.go(); await w.until(() => w.done.has(1) && w.scene === 'story' && !w.page.data.quiz.data, '落地'); await sleep(150); look()
  assert.equal(log.length, 1, `那一行下面变过：${log.join(' → ')}`); END.forEach((x) => assert.equal(seen(w).filter((y) => y === x).length, 1, x))
})
test('刚点继续、题还在淡：故事里同一句先空着，连标题带正文', async (t) => {
  const w = await start(t), L = w.paras(), at = L.findIndex((p) => p.kind === 'stopdone'); await w.go(); await w.until(() => w.page.data.quiz.hi > 0, '开始淡'); assert.deepEqual([w.page.data.quiz.lo, w.page.data.quiz.hi], [at, at + 3])
})
test('退出再进：还是一遍，次序一样', async (t) => { const w = await start(t); await w.go(); await w.until(() => w.done.has(1) && w.scene === 'story', '落地'); await sleep(80); const was = under(w); w.close(); const b = await again(t, w); assert.deepEqual(under(b), was); END.forEach((x) => assert.equal(seen(b).filter((y) => y === x).length, 1, x)) })
test('以前存的：结局只记在写的那句上，正文行里没有。照样铺成正文、只一遍', async (t) => {
  const w = await start(t); await w.go(); await w.until(() => w.done.has(1) && w.scene === 'story', '落地'); await sleep(80); w.close()
  let ink = 0, mine = 0
  const b = await again(t, w, (store) => {
    store[INK].forEach((r) => Object.values(r.s).forEach((L) => { L[L.length - 1].after = END.slice(); ink += 1 }))
    Object.values(store).forEach((v) => { const m = v && v.mine; if (m) Object.values(m).forEach((x) => { if (x.said) { x.said.lines = ['', '']; mine += 1 } }) })
  })
  assert.ok(ink && mine, '没找到要改旧的那两份'); assert.deepEqual(under(b).slice(0, 3), END); END.forEach((x) => assert.equal(seen(b).filter((y) => y === x).length, 1, x))
})
