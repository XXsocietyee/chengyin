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

test('站卡:走完的树挂上这一块(最后一棵除外,那里有收尾弹窗的「树下留一句」);试玩不挂;不占 pages/play 体积', () => {
  const nodes = [
    { nodeId: 9920021, name: '沿途的一棵圣诞树', done: true },
    { nodeId: 9920022, name: '第二棵', done: false },
    { nodeId: 9920023, name: '终点 · 最后一棵', done: true },
  ]
  const page = { data: { topicId: '9920001', topicName: '圣诞颂歌', nodes }, _routeState: { sessionId: 77 }, setData(p) { Object.assign(this.data, p) } }
  Object.assign(page, XP.methods())
  page._xmasLight = () => {}
  page._xmasStops()
  const m = page.data.xmasStops
  assert.equal(m[9920021].line, true)
  assert.equal(m[9920021].run, '77')
  assert.equal(m[9920021].no, 1)
  assert.equal(m[9920022].line, false)   // 还没走到
  assert.equal(m[9920023].line, false)   // 最后一棵
  const preview = Object.assign({}, page, { data: Object.assign({}, page.data, { isPreview: true }), _xmasStopSig: '' })
  preview._xmasStops()
  assert.equal(preview.data.xmasStops[9920021].line, false)

  const json = JSON.parse(read('pages/play/components/xmas-finale/stop/index.json'))
  assert.equal(json.usingComponents['cy-xmas-line'], '/pages/playkit/components/xmas-tree-line/index')
  assert.equal(json.componentPlaceholder['cy-xmas-line'], 'view')
  assert.match(read('pages/play/components/xmas-finale/stop/index.wxml'), /<cy-xmas-line wx:if="\{\{lineOn\}\}" run="\{\{stop\.run\}\}" node-id="\{\{stop\.nodeId\}\}" no="\{\{stop\.no\}\}" bind:close="lineOff" \/>/)
  const wxml = read('pages/playkit/components/xmas-tree-line/index.wxml')
  assert.match(wxml, /<view class="xl xl-tapsurface" catchtap="noop"/)   // 点这一块不打开外层站卡
  assert.match(wxml, /树下有人留了一句/)
  assert.match(wxml, /placeholder="留一句给下一个人"/)
  assert.match(wxml, /maxlength="40"/)
  const css = read('pages/playkit/components/xmas-tree-line/index.wxss')
  assert.match(css, /#262626/)
  assert.match(css, /#D9B76A/)
  assert.match(css, /serif/)
})

test('业主 12-14:树下留一句做成弹窗(标准底部卡),这一局刚拍完这棵树时弹一次,不改站卡版面', () => {
  const wx = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/xmas-tree-line/index.wxml'), 'utf8')
  assert.match(wx, /^<proto-sheet wx:if="\{\{show\}\}" show="\{\{show\}\}" out="\{\{out\}\}" neutral kicker="树下留一句"/)
  const js = fs.readFileSync(path.join(__dirname, '../../pages/play/components/xmas-finale/stop/index.js'), 'utf8')
  assert.match(js, /if \(s\.line\) setTimeout\(\(\) => \{ if \(!this\._dead\) this\.setData\(\{ lineOn: true \}\) \}, s\.badge \? 3200 : 600\)/)
  assert.match(js, /if \(was !== false \|\| !done \|\| !s \|\| this\._dead\) return/, '进页时已经走完的树不弹')
})
