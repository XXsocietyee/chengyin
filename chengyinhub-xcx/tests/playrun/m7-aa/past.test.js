'use strict'
// L2-033：读到后面的章，前一章里掷出的那颗、支线、写的那句都留在原来那一段；退出重进、换了手机也在
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, won, walk, ask, shell, write, sleep, X } = require('./kit.js')
const { pastAt } = require(path.join(X, 'pages/playrun/story/place.js'))
const D = (w) => w.page.data.dice, prior = (w) => w.page.data.chapterPrior
const at = (w) => { const p = D(w).past, c = p && prior(w).find((x) => String(x.id) === String(p.c)); return c ? c.items.find((x) => x.k === p.k) : null }
/** 做完支线，再走到下一章 */
async function on(w) { await ask(w); await write(w); shell(w).onNext(); await w.until(() => w.scene === 'story', '回故事'); const was = w.page.data.chapterParas[D(w).side.at], ch = w.page.data.chapter.id; for (let g = 0; w.page.data.chapter.id === ch; g += 1) { assert.ok(g < 6, '换不了章'); await w.stop() } await sleep(150); return { was, ch } }

test('翻回去：骰子、支线、写的那句、回复都在原来那一段后面；当前这一章没有多一份', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); const { was, ch } = await on(w)
  assert.equal(String(D(w).past.c), String(ch)); assert.equal(at(w).text, was.text); assert.equal(at(w).bk, was.bk)
  assert.deepEqual([D(w).mid, D(w).side], [null, null]); const s = D(w).past.side
  assert.equal(D(w).past.d.state, 'done'); assert.equal(s.state, 'done'); assert.equal(s.said[0].text, w.run.echo.find((e) => e.stop === 0).text); assert.ok(s.said[0].after.length); assert.ok(s.gift)
  assert.equal(s.said[0].fs, 26, '写的时候的字号没了')
})

test('退出重进、换一台手机（本机什么都没存）：还在', async (t) => {
  const a = await open(); await won(a); const { was, ch } = await on(a), user = a.user, done = a.done, store = a.kept(); a.close()
  for (const kept of [store, {}]) {
    const b = await open({ user, done, store: kept }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'story', '进故事'); await sleep(100)
    assert.ok(D(b).past, '重进以后不见了'); assert.equal(String(D(b).past.c), String(ch)); assert.equal(at(b).text, was.text); assert.equal(D(b).past.side.state, 'done')
  }
})

test('没做的支线翻回去还能做；做完就在那里变成写过的样子', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); const ch = w.page.data.chapter.id; for (let g = 0; w.page.data.chapter.id === ch && g < 6; g += 1) await w.stop(); await sleep(150)
  assert.equal(D(w).past.side.state, 'idle'); await ask(w); assert.equal(D(w).past.side.state, 'opening'); await w.until(() => D(w).veil, '收起')
  await write(w); shell(w).onNext(); await w.until(() => w.scene === 'story', '回故事'); assert.equal(D(w).past.side.state, 'done'); assert.equal(D(w).past.side.said.length, 1)
})

test('收起的章先不放，点开才有；没掷、还能掷、作者改了那一段都不出错', () => {
  const L = [{ k: 0, kind: 'text', text: '甲', bk: 'a' }, { k: 1, kind: 'stopdone', nodeId: 1 }, { k: 2, kind: 'text', text: '乙', bk: 'b' }], run = { mid: { ok: true }, place: { afterStop: 1, afterLine: 1 }, answers: [{ stop: 1, nodeId: 1 }] }, C = (items) => [{ id: 7, items }]
  assert.equal(pastAt(run, C([]), { ch: 7, kind: 'text', bk: 'b', n: 0 }), null); assert.equal(pastAt(run, C(L), { ch: 7, kind: 'text', bk: 'b', n: 0 }).k, 2)
  assert.equal(pastAt(run, C(L), { ch: 7, kind: 'text', bk: '改了', n: 0 }).k, 2); assert.equal(pastAt(run, C(L), null).k, 2); assert.equal(pastAt(run, C(L), { ch: 8, kind: 'text', bk: 'b', n: 0 }), null)
  assert.equal(pastAt({ ...run, mid: null }, C(L), null), null); assert.equal(pastAt({ ...run, canRoll: 'mid' }, C(L), null), null)
})

test('没掷就进了下一章：前面那句跟着骰子过来；那一段不是正文就空着', () => {
  const { leadOf } = require('../../../pages/playrun/story/place.js'), run = { answers: [], place: { afterChapter: '2', afterKey: 'b', afterPara: 1 } }
  const prior = [{ id: '1', items: [{ kind: 'text', bk: 'b', text: '别的章' }] }, { id: '2', items: [{ kind: 'text', bk: 'a', text: '前一段' }, { kind: 'text', bk: 'b', text: '背面还有一行字' }] }]
  assert.equal(leadOf(run, prior), '背面还有一行字'); assert.equal(leadOf(run, [prior[0]]), ''); assert.equal(leadOf({ answers: [] }, prior), ''); assert.equal(leadOf(run, [{ id: '2' }]), '')
})
