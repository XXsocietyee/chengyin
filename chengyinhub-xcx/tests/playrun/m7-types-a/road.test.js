'use strict'
// 开着掷骰，选字、排序、分类各走一遍答对回故事：真的故事页、总控、外壳，题组件交的那几下由 m7-q/kit.js 代交，成品图的位置用录像里量到的
const test = require('node:test'), assert = require('node:assert/strict')
const { open, KINDS } = require('../m7-q/kit.js'), { stubs } = require('../spell-2/stubs.js')
const AT = { spell: { x: 0, y: 304.5, w: 390, h: 274 }, order: { x: 12, y: 273, w: 366, h: 388 }, sorting: { x: 11, y: 203.5, w: 368, h: 309.39 } }
const SAID = { spell: '等她来', order: '末班船', sorting: '第a条、第d条' }, MARK = { left: 10.4, top: 276, width: 12, height: 30.7 }
// 真服务器判对排序就给大词（DiceRunStory.words），合同的假服务器要等走完才给，这里照真的补上
const mock = require('../../../../contract/dice-run/mock-server.js'), call = mock.call
mock.call = (...a) => { const r = call(...a), d = r && r.data; if (d && d.judges) Object.entries(d.judges).forEach(([n, j]) => { if (j.kind === 'order' && j.result === 'solved' && !(d.words || []).some((x) => x.stop === +n)) d.words = (d.words || []).concat({ stop: +n, text: '末班船' }) }); return r }
const kid = (w) => w.shell._m.view()

async function start(t, kind, o) { const w = await open(Object.assign({ dice: true, rolls: [15], kinds: [kind] }, o)); t.after(() => w.close()); await w.opening(); await w.start(1); return w }

for (const kind of Object.keys(AT)) test('掷骰：' + kind + ' 答对回故事，成品图落在小记号正中，那一行是答案和已完成', async (t) => {
  const w = await start(t, kind), p = w.page, find = p.selectComponent, at = AT[kind]
  p.selectComponent = (q) => (q === '#echo-9001' ? { spot: (cb) => cb(MARK) } : find(q))
  const rects = p._quizRects; let to = null; p._quizRects = (sels, cb) => (sels.length ? rects.call(p, sels, cb) : cb({ scrollTop: 900, node: { scrollTo(x) { to = x.top } } }, []))
  const list = KINDS[kind].steps ? KINDS[kind].steps.right : [KINDS[kind].right]
  for (const [i, a] of list.entries()) { const seq = kid(w).receipt.seq; w.answer(a); await w.until(() => kid(w).receipt.seq > seq || kid(w).ph === 'right', '判第 ' + (i + 1) + ' 下') ; if (i < list.length - 1) { w.shell.onSettle({ detail: { seq: kid(w).receipt.seq } }); await w.until(() => kid(w).ph === 'play', '接着做') } }
  await w.until(() => kid(w).ph === 'right', '判对'); w.shell.onSettle({ detail: { seq: kid(w).receipt.seq, image: 'wxfile://tmp/a.png', at } })
  await w.until(() => w.shell.data.data.home, '量好落点'); assert.equal(to, Math.round(900 + MARK.top - global.wx.getWindowInfo().windowHeight * 276 / 844), '没滚到位')
  await w.until(() => w.ph === 'read' && kid(w).ready && w.shell.data.img && w.shell.data.img.move, '能点继续'); const c = w.shell; c.onNext()
  await w.until(() => c.data.img && /scale\(0\.0/.test(c.data.img.move), '起飞'); const [x, y, k] = c.data.img.move.match(/-?[\d.]+(?=px|\))/g).map(Number)
  assert.ok(Math.abs(at.x + x + at.w * k / 2 - (MARK.left + MARK.width / 2)) <= 1, '横着差了'); assert.ok(Math.abs(at.y + y + at.h * k / 2 - (MARK.top + MARK.height / 2)) <= 1, '竖着差了'); assert.ok(Math.abs(at.w * k - 12) < 0.1, '不是缩到小记号那么宽')
  await w.until(() => w.done.has(1), '走完'); await w.at(2); const line = w.paras().find((q) => q.kind === 'stopdone'); assert.equal(line.echo.answer, SAID[kind]); assert.equal(line.mineImg, '')
})

const FEED = { spell: { spell: stubs(KINDS.spell.face(), '渡口') }, order: { order: { hasWord: true } } }
test('掷骰：服务器给的残笔、有没有大词，都到了题里', async (t) => {
  const a = await start(t, 'spell', { face: FEED.spell }); assert.deepEqual(kid(a).data.slots.map((s) => !!s.stub), [true, true, false]); a.close()
  const b = await start(t, 'order', { face: FEED.order }); assert.equal(kid(b).data.hasWord, true); b.close()
  const c = await start(t, 'order'); assert.equal(kid(c).data.hasWord, false)
})
test('没开掷骰：残笔和大词照旧不带，画面不变', async (t) => {
  for (const kind of ['spell', 'order']) { const w = await open({ kinds: [kind], face: FEED[kind] }); await w.enter(); await w.start(1); assert.ok(kind === 'spell' ? kid(w).data.slots.every((s) => !s.stub) : kid(w).data.hasWord === false); w.close() }
})

test('掷骰：排序捋完才裂，只报一次 wrong，掉心一次、震一次；没捋完就去挪条不补报', async (t) => {
  const w = await start(t, 'order'), stage = w.stage.c, seen = [], felt = [], go = stage._go, fire = w.shell.fireFeel
  stage._go = function (e) { if (e.type === 'seen') seen.push(e.what); return go.call(this, e) }; w.shell.fireFeel = function (n) { felt.push(n); return fire.call(this, n) }
  const wrong = () => felt.filter((n) => n === 'wrong').length, settle = async () => { w.shell.onSettle({ detail: { seq: kid(w).receipt.seq } }); await w.until(() => w.ph === 'play', '又能排') }
  const bad = async () => { const s = kid(w).receipt.seq; w.answer(KINDS.order.wrong); await w.until(() => kid(w).receipt.seq > s, '判错') }, step = (n) => w.shell.onStep({ detail: { n, total: 4 } })
  await bad(); [1, 2, 3, 4].forEach(step); assert.deepEqual(seen, [], '还没裂就掉了'); w.shell.onFeel({ detail: { name: 'wrong' } }); assert.deepEqual([seen, wrong()], [['wrong'], 1]); await settle(); assert.deepEqual([seen, wrong()], [['wrong'], 1], '又掉了一次')
  await bad(); step(1); await settle(); assert.deepEqual([seen.length, wrong()], [1, 1], '外壳自己补报了')
})
