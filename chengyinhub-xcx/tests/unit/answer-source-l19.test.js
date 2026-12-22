/* r17-L19 答案来源标签(c3 评审 P1:题要不要在现场看,得事先告诉玩家)。
 * 服务端根层 answerSource(onsite / knowledge / story)→ 运行期视图 playKit.answerSource
 * → pickPlayKit 的 kit.answerSource → 台面眉标「选项问答 · 现场观察」/ 整屏抬头一个小标签。没有就一字不变。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js')

const view = (extra) => Object.assign({
  sessionId: 9, version: 1, status: 'RUNNING', present: 'inline',
  playKit: { qa: { mode: 'PICK', title: '赖府横匾上的府号是？', options: [{ id: 'a', label: '振威' }, { id: 'b', label: '镇威' }] } },
}, extra || {})

test('pickPlayKit:服务端给了 answerSource 才带上,只认三个字面量', () => {
  assert.equal(pickPlayKit(view(), new Date()).answerSource, undefined, '没配:kit 上没有这个键(老回包逐字不变)')
  const onsite = view(); onsite.playKit.answerSource = 'onsite'
  assert.equal(pickPlayKit(onsite, new Date()).answerSource, 'onsite')
  const story = view(); story.playKit.qa.answerSource = 'story'
  assert.equal(pickPlayKit(story, new Date()).answerSource, 'story', '段内也认')
  const bad = view(); bad.playKit.answerSource = '<b>x</b>'
  assert.equal(pickPlayKit(bad, new Date()).answerSource, undefined, '认不出的值不画')
})

/** 加载台面组件,用假宿主链(玩法组件 inline → cy-playkit 的 kit → 玩家页 lookClass)跑 show 观察器 */
function stageWith(kit, inline) {
  let def
  const prevC = global.Component, prevWx = global.wx
  global.Component = (d) => { def = d }
  global.wx = Object.assign({}, prevWx, { getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375, pixelRatio: 2 }), getMenuButtonBoundingClientRect: () => ({ top: 24, height: 32 }) })
  const path = require.resolve('../../pages/playkit/components/play-stage/index.js')
  delete require.cache[path]
  require(path)
  global.Component = prevC
  const page = { data: { lookClass: '' } }
  const playkit = { data: { kit, shellHead: inline ? null : { station: '第3站', chapter: '第一章', lead: '' } }, selectOwnerComponent: () => page }
  const game = { data: { inline }, selectOwnerComponent: () => playkit }
  const inst = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), renderer: 'webview', setData(o) { Object.assign(this.data, o) }, selectOwnerComponent: () => game }, def.methods)
  inst._clearReceipt = () => {}; inst._clearEnter = () => {}
  inst.data.reducedMotion = true
  def.observers.show.call(inst, true)
  global.wx = prevWx
  return inst.data
}

test('台面:内嵌卡的眉标并上答案来源;整屏写在抬头;没配照旧', () => {
  assert.equal(stageWith({ type: 'qa', mode: 'pick', answerSource: 'onsite' }, true).cardLabel, '选项问答 · 现场观察')
  assert.equal(stageWith({ type: 'sort', answerSource: 'story' }, true).cardLabel, '排序 · 线索推理')
  const plain = stageWith({ type: 'qa', mode: 'pick' }, true)
  assert.equal(plain.cardLabel, '选项问答')
  assert.equal(plain.srcLabel, '')
  const full = stageWith({ type: 'classify', answerSource: 'knowledge' }, false)
  assert.equal(full.card, false)
  assert.equal(full.srcLabel, '知识题')
})

test('台面抬头:aria-label 覆盖了子节点,答案来源也要读出来(与 iOS VoiceOver 一致)', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/play-stage/index.wxml'), 'utf8')
  const head = wxml.match(/<view class="st__head"[^>]*>/)[0]
  assert.match(head, /aria-label="\{\{head\.label\}\}\{\{srcLabel \? '，' \+ srcLabel : ''\}\}"/)
})
