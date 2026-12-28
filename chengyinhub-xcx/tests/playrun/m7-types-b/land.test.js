'use strict'
// 开着掷骰，图片、选择（圆形句号 / 竹简）、剧情选择各走一遍：答对、点继续、回故事。
// 页面、总控、外壳、落点的算法都是真的；这里没有画布，成品图和故事里那一行的位置由用例给。看飞到哪、落完滚没滚、留下什么
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep, KINDS } = require('../m7-q/kit.js')
const FAR = 700          // 做完那一行在长卷里离顶多远
const AT = { image: { x: 7, y: 100, w: 377, h: 484 }, choice: { x: 0, y: 286, w: 390, h: 128 }, story: { x: 0, y: 360, w: 390, h: 183, crop: { y: 4, h: 62 } } }
const SAID = [{ text: '应一声', fs: 27.5, lines: ['应一声'], dwell: '12', after: [] }]      // 题组件现在不带结局的正文

async function play(t, kind, look, o) {
  const w = await open(Object.assign({ dice: true, rolls: [15], kinds: [kind], lookClass: 'look--' + look }, o)); t.after(() => w.close()); await w.opening()
  const p = w.page, scroll = { y: 0, went: 0, scrollTo(q) { this.y = q.top; this.went += 1 } }, find = p.selectComponent, id = '9001', echo = () => ((p.data.dice || {}).echo || {})[id]
  // 做完那一行：小记号 12 宽、30 高；写过的那句从它下面 30 起。还没摆成做完的样子就量不到
  const top = () => FAR - scroll.y
  const row = { spot: (cb) => cb(echo() ? { left: 10.4, top: top(), width: 12, height: 30.7 } : null), where: () => Promise.resolve(echo() && echo().kind === 'said' ? { top: top(), x: 30, y: top() + 30, w: 330, drawn: true } : null) }
  p.selectComponent = (q) => (q === '#echo-' + id ? row : find(q))
  const query = p.createSelectorQuery; p.createSelectorQuery = () => { const q = query(), f = q.fields, s = q.select, x = q.exec; let sel = ''; const box = []; q.select = (v) => { sel = v; return s(v) }; q.fields = (v) => { box.push(sel === '.chfull__scroll'); sel = ''; return f(v) }; q.exec = (cb) => x((r) => cb(r.map((v, i) => (box[i] ? { node: scroll, scrollTop: scroll.y, height: 844, width: 390 } : v)))); return q }
  await w.start(1)
  const shell = w.shell, win = global.wx.getWindowInfo(), at = kind === 'story' ? Object.assign({}, AT.story, { w: win.windowWidth }) : AT[kind]   // 剧情的成品图是整屏宽
  if (kind === 'story') { await w.give(kind, false); shell._kid().end = () => {} }   // 没有画布时它一到结局马上说演完，这里等用例说
  // 题组件演完交成品图的那一下，由用例替它说
  w.answer(KINDS[kind].right); await w.until(() => w.ph === 'right', '判对'); shell.onSettle({ detail: Object.assign({ seq: shell._m.view().receipt.seq, image: 'wxfile://one.png', at }, kind === 'story' ? { said: SAID } : null) })
  await w.until(() => w.ph === 'read' && shell._m.view().ready, '读回复'); await w.until(() => shell._home, '量到落点')
  const paras = () => { const L = p.data.chapterParas, i = L.findIndex((x) => x.kind === 'stopdone' && String(x.nodeId) === id); return L.slice(i + 1, i + 4).map((x) => x.text) }
  await sleep(60); const before = scroll.went, y = scroll.y, laid = echo(), under = paras()
  shell.onNext(); await w.until(() => shell._ph === 'fly' && /scale/.test((shell.data.img || {}).move || '') && shell._offs.due, '飞起来'); await sleep(20)
  const m = /translate\(([-\d.]+)px,([-\d.]+)px\) scale\(([\d.]+)\)/.exec(shell.data.img.move).slice(1).map(Number), img = { x: at.x + m[0], y: at.y + m[1], w: at.w * m[2], h: at.h * m[2], k: m[2], crop: shell.data.img.crop }
  await w.until(() => w.done.has(1) && !p.data.quiz.data, '落地'); await sleep(150)
  return { w, win, stop: win.windowHeight * 276 / 844, img, laid, under, echo: echo(), top: FAR - y, moved: scroll.went - before, paras }
}

for (const [kind, look, name] of [['image', 'stardust', '图片'], ['image', 'paper', '图片'], ['choice', 'stardust', '圆形句号'], ['choice', 'survival', '圆形句号'], ['choice', 'paper', '竹简'], ['choice', 'cyber', '竹简']]) {
  test(name + '（' + look + '）：成品图缩进行首小记号，中心差不超过 1 像素，落地后不再滚', async (t) => {
    const r = await play(t, kind, look); assert.equal(r.w.page.data.dice.on, true)
    const dx = r.img.x + r.img.w / 2 - 16.4, dy = r.img.y + r.img.h / 2 - (r.top + 15.35)
    assert.ok(Math.abs(dx) <= 1 && Math.abs(dy) <= 1, '差 ' + dx + '、' + dy); assert.ok(Math.abs(r.img.w - 12) < 0.1, '缩到小记号那么宽'); assert.equal(r.img.crop, null)
    assert.ok(Math.abs(r.top - r.stop) <= 1, '这一行停在离顶 276/844 的地方'); assert.equal(r.moved, 0, '落地后又滚了')
    // 留下的那一行：小记号 + 答案 + 已完成。没答错过，读回复时底下就已经是这个样子
    assert.equal(r.echo.kind, kind === 'image' ? 'image' : 'text'); if (kind === 'image') assert.match(r.echo.img, /b\.jpg$/); else assert.equal(r.echo.answer, '选项b')
    assert.equal(r.laid.kind, r.echo.kind)
  })
}

test('剧情选择：两次落笔都留在原行，接下来的结局只出一遍', async t => {
  const w = await open({ dice: true, rolls: [15], kinds: ['story'] })
  t.after(() => w.close())
  await w.opening()
  await w.start(1)
  const { options } = require('../m7-q/told.js')
  const first = options(w)[0].text, row = () => w.paras().findIndex(p => p.nodeId == 9001)
  const at = row(), top = w.page._storyTop
  assert.ok(at >= 0)
  await w.give('story', false)
  assert.equal(row(), at)
  assert.deepEqual(w.kit.told.prev.map(x => x.line), [first])
  const last = options(w)[1].text
  await w.give('story', true)
  assert.equal(w.shell, null)
  assert.equal(w.page.data.quiz.veil, false)
  assert.equal(w.page._storyTop, top)
  assert.equal(row(), at)
  const chosen = [first, last]
  assert.deepEqual(w.kit.told.prev.map(x => x.line), chosen)
  const step = w.srv.sessions[9001].state.story.currentStep
  const end = [step.title, step.body].map(x => x.replace(/。/g, ''))
  assert.deepEqual(w.kit.told.text.split('\n'), end)
  await w.until(() => w.done.has(1) && w.page.data.dice.echo[9001]?.said, '原行留存')
  const echo = w.page.data.dice.echo[9001]
  assert.equal(echo.kind, 'said')
  assert.deepEqual(echo.said.map(x => x.text), chosen)
  assert.deepEqual(echo.said.flatMap(x => x.after || []), [])
  assert.equal(row(), at)
  assert.deepEqual(w.paras().slice(at + 1, at + 3).map(x => x.text), end)
  assert.deepEqual(w.paras().filter(p => end.includes(p.text)).map(p => p.text), end)
})

test('剧情选择没开掷骰：行内续写，完成后不用掷骰回声', async (t) => {
  const w = await open({ dice: false, kinds: ['story'] }); t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('story', false); await w.give('story', true); await w.go(); await w.until(() => w.done.has(1), '走完')
  await w.until(() => w.paras().some(x => x.kind === 'stopdone'), '完成行')
  const c = w.paras().find((x) => x.kind === 'stopdone'); assert.equal(c.echo, null); assert.equal((w.page.data.dice || {}).on, false)
})
