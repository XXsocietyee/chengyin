'use strict'
// 圣诞颂歌 Lane C:每棵树拍完以后,读一句陌生人留在这一棵树下的话,再留一句给下一个人。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
const L = require('../../pages/playkit/components/xmas-tree-line/line.js')
const XP = require('../../pages/play/utils/xmas-play.js')

/** 用假的 Component / getApp 把组件跑起来 */
function mount(props, reply) {
  let def = null
  const calls = []
  global.Component = (d) => { def = d }
  global.getApp = () => ({ sendRequest(o) { calls.push(o); reply(o) } })
  const file = require.resolve('../../pages/playkit/components/xmas-tree-line/index.js')
  delete require.cache[file]
  require(file)
  const inst = {
    data: Object.assign({}, def.data, props),
    setData(p) { Object.assign(this.data, p) },
  }
  Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k].bind(inst) })
  def.observers['run, nodeId'].call(inst, props.run, props.nodeId)
  return { inst, calls }
}

test('读到陌生人的一句:带城市;没人留过就给故事里的原句(署名,不冒充玩家);读不到整块不出', () => {
  const v = L.view({ line: { text: '维港这边也亮了', cityCode: '810000' }, mine: null }, 2)
  assert.deepEqual(v.got, { text: '维港这边也亮了', from: '香港', seed: false })
  assert.equal(v.mine, '')
  const s = L.view({ line: null, mine: '我留过的' }, 3)
  assert.equal(s.got.seed, true)
  assert.equal(s.got.text, '上帝保佑我们每一个人！')
  assert.match(s.got.from, /《圣诞颂歌》$/)
  assert.equal(s.mine, '我留过的')
  assert.equal(L.view(null, 1), null)
  assert.equal(L.seedFor(6).text, L.SEED[0].text)
  // 原句都在业主朗读稿里
  const story = read('../assets/xfer-20261207/xmas/data/story.json')
  L.SEED.forEach((x) => { assert.ok(story.includes(x.text), x.text); assert.ok(Array.from(x.text).length <= L.MAX) })
  assert.equal(L.clip('一'.repeat(45)).length, 40)
})

test('组件:进来读一次;离线 / 报错整块不出;留一句成功后换成「你留下」,不再给输入框', () => {
  const ok = mount({ run: '77', nodeId: 9920022, no: 2 }, (o) => {
    if (o.url === '/api/xmas-card/line') o.success({ code: 200, data: { line: { text: '静安寺这棵好高', cityCode: '310100' }, mine: null } })
    else o.success({ code: 200, data: { mine: '愿你走得暖和', held: false } })
  })
  assert.equal(ok.calls[0].url, '/api/xmas-card/line')
  assert.deepEqual(ok.calls[0].data, { routeSessionId: '77', nodeId: 9920022 })
  assert.equal(ok.inst.data.ready, true)
  assert.equal(ok.inst.data.got.text, '静安寺这棵好高')
  ok.inst.onInput({ detail: { value: '愿你走得暖和' } })
  ok.inst.send()
  assert.equal(ok.calls[1].url, '/api/xmas-card/line/leave')
  assert.deepEqual(ok.calls[1].data, { routeSessionId: '77', nodeId: 9920022, text: '愿你走得暖和' })
  assert.equal(ok.inst.data.mine, '愿你走得暖和')
  ok.inst.send()
  assert.equal(ok.calls.length, 2)   // 一棵树一句

  const off = mount({ run: '77', nodeId: 9920022, no: 2 }, (o) => o.fail({}))
  assert.equal(off.inst.data.ready, false)
  const err = mount({ run: '77', nodeId: 9920022, no: 2 }, (o) => o.success({ code: 500, msg: '没有找到这一局' }))
  assert.equal(err.inst.data.ready, false)
  const none = mount({ run: '', nodeId: 9920022, no: 2 }, () => assert.fail('没有这一局就不请求'))
  assert.equal(none.calls.length, 0)
})

test('实走 12-14:树下留一句在游玩页上弹(站卡跟着换章会卸载);这一局刚拍完的树排一次,回到阅读面才弹;最后一棵 / 进页前走完 / 试玩不弹', async () => {
  const nodes = [
    { nodeId: 9920021, name: '沿途的一棵圣诞树', done: false },
    { nodeId: 9920022, name: '第二棵', done: false },
    { nodeId: 9920023, name: '终点 · 最后一棵', done: false },
  ]
  const page = { data: { topicId: '9920001', topicName: '圣诞颂歌', nodes, chapterFull: true, chapterGate: { show: true } }, _routeState: {}, setData(p) { Object.assign(this.data, p) } }
  Object.assign(page, XP.methods())
  page._xmasLight = () => {}
  page._xmasStops()                       // 进页:还没开局(第一棵树「我已到达」才开),先记下已走完的(没有)
  assert.equal(page._xmasLinePending, undefined)
  page._routeState = { sessionId: 77 }
  page.data.nodes = nodes.map((n, i) => Object.assign({}, n, { done: i === 0 }))
  page._xmasStops()                       // 第一棵刚拍完
  assert.deepEqual(page._xmasLinePending, { run: '77', nodeId: 9920021, no: 1 })
  clearTimeout(page._xmasLineT)
  page._xmasLineFlush(0); await new Promise((r) => setTimeout(r, 20))
  assert.equal(page.data.xmasLine, undefined, '章节门还开着:先不弹')
  clearTimeout(page._xmasLineT)
  page.data.chapterGate = { show: false }
  page._xmasLineFlush(0); await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(page.data.xmasLine, { run: '77', nodeId: 9920021, no: 1 })
  page.closeXmasLine()
  assert.equal(page.data.xmasLine, null)
  page.data.nodes = page.data.nodes.map((n) => Object.assign({}, n, { done: true }))
  page._xmasStops()                       // 第二棵 + 最后一棵:只排第二棵
  assert.deepEqual(page._xmasLinePending, { run: '77', nodeId: 9920022, no: 2 })
  clearTimeout(page._xmasLineT)

  page.data.allDone = true
  page._xmasLineFlush(0); await new Promise((r) => setTimeout(r, 20))
  assert.equal(page._xmasLinePending, null, '走完了:没弹出去的那句丢掉,不和收尾弹窗叠')
  assert.equal(page.data.xmasLine, null)
  page.data.allDone = false
  const again = Object.assign({}, XP.methods(), { data: Object.assign({}, page.data), _routeState: { sessionId: 77 }, _xmasLight() {}, setData(p) { Object.assign(this.data, p) } })
  again._xmasStops()                      // 重进:已经走完的都不弹
  assert.equal(again._xmasLinePending, undefined)

  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['cy-xmas-line'], '/pages/playkit/components/xmas-tree-line/index')
  assert.equal(json.componentPlaceholder['cy-xmas-line'], 'view')
  assert.match(read('pages/play/index.wxml'), /<cy-xmas-line wx:if="\{\{xmasLine\}\}" run="\{\{xmasLine\.run\}\}" node-id="\{\{xmasLine\.nodeId\}\}" no="\{\{xmasLine\.no\}\}" bind:close="closeXmasLine" \/>/)
  assert.doesNotMatch(read('pages/play/components/xmas-finale/stop/index.wxml'), /cy-xmas-line/)
  assert.match(read('pages/play/index.wxml'), /!chapterGate\.show && !xmasLine && /, '弹窗开着时「边走边听」不压在输入框上')
  const wxml = read('pages/playkit/components/xmas-tree-line/index.wxml')
  assert.match(wxml, /^<proto-sheet wx:if="\{\{show\}\}" show="\{\{show\}\}" out="\{\{out\}\}" neutral kicker="树下留一句"/)
  assert.match(wxml, /树下有人留了一句/)
  assert.match(wxml, /placeholder="留一句给下一个人"/)
  assert.match(wxml, /maxlength="40"/)
  const css = read('pages/playkit/components/xmas-tree-line/index.wxss')
  assert.match(css, /#262626/)
  assert.match(css, /#D9B76A/)
  assert.match(css, /serif/)
})
