'use strict'
// 第 37 条：章压在正文上；第 25 条：退出再进，答对那句没了；顶栏收题时不挪。整页跑：真页面、真题壳、真总控。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, KINDS, X } = require('../m7-q/kit.js')
const H = 844, MARK = { x: 10, y: 1500, w: 12, h: 12 }, AT = { x: 12, y: 112, w: 366, h: 508 }

/** 一块真会滚的正文：这一站的小记号写死在 1500 处，屏上的位置随滚动变（和 m7-q/land.test.js 同一个做法） */
function paper(w) {
  const p = w.page, was = p.createSelectorQuery, find = p.selectComponent, s = { top: 900 }
  const node = { scrollTo(o) { s.top = Math.max(0, o.top) }, scrollIntoView() {} }, box = () => ({ node, scrollTop: s.top, scrollHeight: 4000, height: H, width: 390, top: 0, left: 0, bottom: H })
  p.createSelectorQuery = () => {
    const q = was(), r = q.exec, hit = []; let sel = '', n = 0
    const pick = (f) => (...a) => { sel = a[0]; f.apply(q, a); return q }, seat = (f) => (...a) => { if (sel === '.chfull__scroll') hit.push(n); n += 1; f.apply(q, a); return q }
    q.select = pick(q.select); q.selectAll = pick(q.selectAll); ['boundingClientRect', 'fields', 'scrollOffset'].forEach((k) => { q[k] = seat(q[k]) }); q.exec = (f) => r((res) => f && f(res.map((x, i) => (hit.includes(i) ? box() : x)))); return q
  }
  p.selectComponent = (q) => (q === '#echo-9001' ? { spot: (cb) => setImmediate(() => cb({ left: MARK.x, top: MARK.y - s.top, width: MARK.w, height: MARK.h })) } : find(q)); return s
}
/** 章落在屏上哪：从外壳写的那一下算 */
const landed = (img) => { const m = /translate\((-?[\d.]+)px, ?(-?[\d.]+)px\) scale\((-?[\d.e-]+)\)/.exec(img.move), b = Object.fromEntries([...img.box.matchAll(/(left|top|width|height):(-?[\d.]+)px/g)].map((x) => [x[1], +x[2]])); return b.top + +m[2] + b.height * +m[3] / 2 }
async function reading(t) {
  const w = await open({ dice: true, rolls: [15], kinds: ['match'] }); t.after(() => w.close()); w.page.data.reducedMotion = false; await w.opening(); await w.start(1); const s = paper(w)
  for (const a of KINDS.match.steps.right) { const q = w.shell._m.view().receipt.seq; w.answer(a); await w.until(() => w.shell._m.view().receipt.seq > q, '判完'); w.shell.onSettle({ detail: { seq: w.shell._m.view().receipt.seq, image: 'wxfile://done.png', at: AT } }) }
  await w.until(() => w.ph === 'read' && w.shell._m.view().ready && w.shell.data.data.home, '落点量好', 8000); await sleep(400); return { w, s }
}
const own = (s) => MARK.y - s.top + MARK.h / 2
const fly = async (w) => { const c = w.shell, still = c.data.img.move; c.onNext(); await w.until(() => c.data.img && c.data.img.move !== still, '起飞'); return landed(c.data.img) }

test('读回复的时候故事被滚到别处（整章重铺、回到最上面）：章照样落在这一站自己那一行', async (t) => {
  const { w, s } = await reading(t); s.top = 0; await sleep(120); const at = await fly(w); await sleep(40); assert.ok(at > 100 && Math.abs(at - own(s)) <= 1, `章在 ${at}，这一行在 ${own(s)}`)
})
test('刚点「继续」、章正在飞的时候故事挪了：故事挪回来，章底下还是自己那一行', async (t) => {
  const { w, s } = await reading(t), at = await fly(w); s.top = 0; await w.until(() => Math.abs(at - own(s)) <= 1, '挪回来', 900)
})
test('章飞着的时候手指碰了屏幕：不跟手指抢', async (t) => {
  const { w, s } = await reading(t); await fly(w); await sleep(10); w.page._dice.touched = () => Date.now() + 1e6; await sleep(20); s.top = 300; await sleep(120); assert.equal(s.top, 300)
})

const lines = (w) => w.paras().filter((p) => p.kind === 'text').map((p) => p.text), again = async (t, a, o) => { const b = await open(Object.assign({ dice: true, rolls: [15], kinds: ['choice'], user: a.user, store: a.kept(), done: a.done }, o)); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'story', '进故事'); return b }
const YES = '就是这张船票。'
test('答对那句：退出再进还在，在完成卡后面；只出一次', async (t) => {
  const a = await open({ dice: true, rolls: [15], kinds: ['choice'] }); t.after(() => a.page._playDisposed || a.close()); await a.opening(); await a.start(1); await a.give('choice', true); await a.go(); await a.until(() => a.done.has(1) && a.scene === 'story', '第一站走完'); assert.equal(lines(a).filter((x) => x === YES).length, 1); a.close()
  const b = await again(t, a), L = b.paras(), at = L.findIndex((p) => p.kind === 'stopdone'); assert.ok(at >= 0); assert.equal(L[at + 1].text, YES); assert.equal(lines(b).filter((x) => x === YES).length, 1)
})
test('换了一局、手机里没有、存坏了：照旧不显示，不报错', async (t) => {
  const a = await open({ dice: true, rolls: [15], kinds: ['choice'] }); t.after(() => a.page._playDisposed || a.close()); await a.opening(); await a.start(1); await a.give('choice', true); await a.go(); await a.until(() => a.done.has(1) && a.scene === 'story', '第一站走完'); const p = a.page, R = require(path.join(X, 'pages/play/utils/story-resume.js')), scope = p._runSessionScope(); p._quizSaid = null
  const got = () => { const o = []; p._quizParas(9001, '', (x) => o.push(x.text)); return o }; assert.deepEqual(got(), [YES])
  const was = p._runSessionScope; p._runSessionScope = () => Object.assign({}, scope, { routeSessionId: '999' }); assert.deepEqual(got(), [], '串到别的局'); p._runSessionScope = was
  const m = R.read(scope).mine; m['9001'].said = { lines: null, images: 'x', remember: 3 }; R.patch(scope, { mine: m }); assert.doesNotThrow(() => p.openChapterFull()); R.patch(scope, { mine: null }); assert.deepEqual(got(), []); a.close()
})
test('翻到下一章，上一章那句也还在', () => {
  const { chapterItems } = require(path.join(X, 'pages/play/utils/story-continuous.js')), card = { blocks: [{ type: 'text', content: '前文' }, { type: 'node', nodeId: 1 }, { type: 'text', content: '后文' }] }, nodes = [{ nodeId: 1, done: true, name: '一', story: '手记' }], mine = { 1: { t: '车票', echo: {}, said: { lines: ['对，表不见了', '手记'], images: [], remember: '' } } }
  const say = (bk) => chapterItems(card, nodes, null, mine, bk).filter((x) => x.kind === 'text').map((x) => x.text); assert.deepEqual(say(true), ['前文', '对，表不见了', '手记', '后文']); assert.deepEqual(say(false), ['前文', '手记', '后文'], '没开掷骰的不变')
})

test('点开、收题：顶栏的排法一次都不变（is-kit 会让左边两块不占位，按钮跳到左边）', async (t) => {
  const cls = /<view class="fx-story__hd ([^"]*)"/.exec(fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'))[1], at = (d) => cls.replace(/\{\{([^}]*)\}\}/g, (_, e) => new Function('d', 'with(d){return (' + e + ')}')(d)).trim()
  const w = await open({ dice: true, rolls: [15], kinds: ['choice'] }), p = w.page, saw = new Set(); t.after(() => w.close()); await w.opening(); const set = p.setData; p.setData = (x, cb) => { set(x, cb); saw.add(at(p.data)) }
  await w.start(1); await w.until(() => p.data.quiz.veil, '正文收起'); w.shell.onClose(); await w.until(() => !w.kit.kit && !p.data.quiz.veil, '回故事'); assert.deepEqual([...saw].filter((x) => /is-kit/.test(x)), [])
})
