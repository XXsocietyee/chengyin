'use strict'
// 章末「轻点 · 去下一站 X」：正文把哪一站铺成做完了，这一行就不能再写它。真页面、真外壳，盯着每一次 setData。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, X } = require('../m7-q/kit.js')
const { nextGo } = require(path.join(X, 'pages/play/utils/story-tap.js'))
const [own, old] = /wx:if="\{\{(dice\.go)\}\}" class="nxd__t">轻点 · \{\{dice\.go\}\}<\/text><text wx:else class="nxd__t">轻点 · \{\{(.*?)\}\}<\/text>/.exec(fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')).slice(1)
const line = (d) => new Function('d', 'with(d){return ' + own + ' || (' + old + ')}')(Object.assign({}, d, { nextNode: d.nextNode || {} }))   // wxml 里空的取不到就是空
/** 从现在起，每次重画记一笔：这一行写着的站，正文里是不是已经打了勾 */
function watch(w) {
  const bad = [], set = w.page.setData, name = (id) => (w.page.data.nodes.find((n) => String(n.nodeId) === String(id)) || {}).name
  w.page.setData = (p, cb) => { set(p, cb); const s = line(w.page.data), done = w.paras().filter((x) => x.kind === 'stopdone').map((x) => name(x.nodeId)); done.forEach((n) => { if (s === '去下一站 ' + n) bad.push(s) }) }
  return bad
}

test('答对那一刻起，一直到做完下一站：不写刚做完的那站', async (t) => {
  const w = await open({ dice: true, kinds: ['choice'], rolls: [15, 19, 18] }); t.after(() => w.close()); await w.opening()
  assert.equal(line(w.page.data), '去下一站 第1站'); const bad = watch(w)
  await w.start(1); await w.give('choice', true); await w.until(() => w.paras().some((p) => p.kind === 'stopdone'), '正文先摆成做完')
  assert.ok(!w.page.data.nodes[0].done, '页面还没重读，站还没算做完'); assert.equal(line(w.page.data), '去下一站 第2站')
  await w.go(); await w.until(() => w.done.has(1), '走完'); await w.at(2); assert.equal(line(w.page.data), '去下一站 第2站'); assert.deepEqual(bad, [])
})

test('退出再进：接着写没做的那一站', async (t) => {
  const w = await open({ dice: true, kinds: ['choice'], rolls: [15, 19, 18] }); await w.opening(); await w.start(1); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  const { user, done } = w; w.close()
  const b = await open({ dice: true, kinds: ['choice'], user, done }); t.after(() => b.close()); const bad = watch(b); await b.enter(); await b.until(() => b.paras().some((p) => p.kind === 'stopdone'), '重进铺好')
  assert.equal(line(b.page.data), '去下一站 第2站'); assert.deepEqual(bad, [])
})

test('跳过一站：打了勾就写再下一站；路线状态晚一拍也不写回去', async (t) => {
  const w = await open({ dice: true, kinds: ['choice'], rolls: [15, 19, 18] }); t.after(() => w.close()); await w.opening(); const bad = watch(w)
  w.done.add(1); w.page.onComplete(9001, { nodeId: 9001, done: 1, firstTime: true, skipped: true, completionMode: 'SKIPPED' })   // 回执没带路线状态，那边还停在第 1 站
  await w.until(() => w.paras().some((p) => p.kind === 'stopdone'), '打勾'); assert.deepEqual(bad, []); assert.notEqual(line(w.page.data), '去下一站 第1站')
  w.page.loadData(); await w.until(() => line(w.page.data) === '去下一站 第2站', '读回来')
})

test('数站：做完的、停用的不算；这一章没有了写后面的；分支不猜', () => {
  const N = (id, o) => Object.assign({ nodeId: id, name: 'S' + id }, o), nodes = [N(3), N(1, { done: true }), N(2, { paused: true }), N(4)]
  const d = { nextNode: N(1), chapter: { blocks: [1, 2, 4].map((nodeId) => ({ type: 'node', nodeId })) } }
  assert.equal(nextGo(d, nodes, false), '去下一站 S4'); assert.equal(nextGo(d, nodes, true), '去下一站')
  assert.equal(nextGo(Object.assign({}, d, { chapter: {} }), nodes, false), '去下一站 S3'); assert.equal(nextGo(d, [N(1, { done: true })], false), '下一章')
  assert.equal(nextGo({ nextNode: N(2) }, nodes, false), '', '没做完就照旧'); assert.equal(nextGo({ nextNode: null }, nodes, false), '')
})

test('没开掷骰：不多这一项数据，写的和原来一样', async (t) => {
  const w = await open({ kinds: ['choice'] }); t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  assert.equal('go' in w.page.data.dice, false); assert.equal(line(w.page.data), '去下一站 第2站')
})
