// r17-L18(G2 #8「接着走」):qa 打字题命中作者标的中间答案(wrongReplies 行 keepGoing:true)——
// 服务端不计次、不用掉 maxTries;客户端显示中性 ◐,不描红、不起冷却,输入保留全选。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const path = require('node:path')
const fs = require('node:fs')

const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js')
const ROOT = path.join(__dirname, '../..')

function loadQa() {
  let def = null
  const prevC = global.Component, prevB = global.Behavior
  global.Behavior = (b) => b
  global.Component = (d) => { def = d }
  const file = path.join(ROOT, 'pages/playkit/components/playkit-qa/index.js')
  delete require.cache[require.resolve(file)]
  require(file)
  global.Component = prevC; global.Behavior = prevB
  return def
}

test('playkit-view 把 lastKeepGoing / keepGoingSeq 交给 qa;老回包没有字段 = 关', () => {
  const now = new Date()
  const on = pickPlayKit({ sessionId: 1, version: 2, status: 'RUNNING', playKit: { qa: { mode: 'TYPE', title: 't', attempts: 0, lastKeepGoing: true, keepGoingSeq: 2, lastFeedback: '年份对了' } } }, now)
  assert.equal(on.keepGoing, true)
  assert.equal(on.keepGoingSeq, 2)
  const off = pickPlayKit({ sessionId: 1, version: 2, status: 'RUNNING', playKit: { qa: { mode: 'TYPE', title: 't', attempts: 1 } } }, now)
  assert.equal(off.keepGoing, false)
  assert.equal(off.keepGoingSeq, 0)
  const passed = pickPlayKit({ sessionId: 1, version: 2, status: 'RUNNING', playKit: { qa: { mode: 'TYPE', title: 't', passed: true, lastKeepGoing: true, keepGoingSeq: 1 } } }, now)
  assert.equal(passed.keepGoing, false, '过了就不再亮 ◐')
})

test('命中中间答案:◐ 亮、不描红、不起冷却,作者那句话照写', () => {
  const def = loadQa()
  const c = Object.assign({
    data: Object.assign({}, def.data, { mode: 'type', show: true, passed: false, finished: false, attempts: 0, feedbackText: '', mistakeCooldownSec: 5, sessionId: 1, nodeId: 2, reducedMotion: true }),
    setData(patch) { Object.assign(this.data, patch) },
  }, def.methods, { selectComponent: () => null, triggerEvent() {} })
  const fields = Object.keys(def.observers).find(k => k.startsWith('show, options'))
  const sync = patch => { Object.assign(c.data, patch); def.observers[fields].apply(c, fields.split(',').map(k => c.data[k.trim()])) }
  sync({})
  def.observers.keepGoingSeq.call(c, 0)
  c.data.typed = '1923'
  sync({ keepGoing: true, feedbackText: "门牌上的年份对了，再想它对应哪条路" }); def.observers.keepGoing.call(c)
  def.observers.keepGoingSeq.call(c, 1)
  assert.equal(c.data.kgOn, true)
  assert.equal(c.data.typeWrong, false)
  assert.equal(c.data.cooldownLeft, 0)
  assert.equal(c.data.feedback.indexOf('门牌上的年份对了') >= 0, true)
  assert.equal(c.data.typed, '1923', '输入保留')
  // 之后一次普通错答:服务端摘掉 lastKeepGoing,attempts 涨 → 回到 ✗
  sync({ keepGoing: false, attempts: 1, feedbackText: "不是这条" }); def.observers.keepGoing.call(c)
  assert.equal(c.data.kgOn, false)
  assert.equal(c.data.typeWrong, true)
})

test('wxml 把 keep-going 接到 qa 组件,◐ 只在 kgOn 时出现', () => {
  const dispatcher = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit/index.wxml'), 'utf8')
  assert.match(dispatcher, /keep-going="\{\{kit\.keepGoing\}\}" keep-going-seq="\{\{kit\.keepGoingSeq\}\}"/)
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit-qa/index.wxml'), 'utf8')
  // round-2:不用 ◐ unicode 字形当图标,走共享的 cy-icon 组件
  assert.match(wxml, /wx:if="\{\{kgOn\}\}" class="qa__fb-m" aria-role="img" aria-label="方向对了"><cy-icon name="arrow-right" size="108" \/>/)
  assert.doesNotMatch(wxml.replace(/<!--[\s\S]*?-->/g, ''), /◐/, '模板里不再有 ◐ 字形')
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit-qa/index.json'), 'utf8'))
  assert.equal(json.usingComponents['cy-icon'], '/components/cy/icon/index')
})
