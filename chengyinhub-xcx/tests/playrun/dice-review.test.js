'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { load: component } = require('./m5-0/load.js')
const { world, parse } = require('./m5-0/wx.js')
const { methods } = require('../../pages/play/utils/play-quiz.js')
const identity = require('../../utils/identity-sync.js')
const shell = 'pages/playrun/components/q-shell'
const qa = 'pages/playkit/components/playkit-qa'
const clock = new Map()
// 原测试器不展开 include，按原路径读取，不替换模板内容。
function load(dir) {
  const file = component(dir)
  if (dir !== shell) return file
  const read = path => require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../..', dir, path), 'utf8')
  const source = read('index.wxml')
  const still = read('still.wxml')
  for (const text of [source, still]) {
    const tags = text.match(/<q-[a-z]+ [^>]*>/g)
    assert.equal(tags.length, 9)
    for (const tag of tags) assert.ok(tag.includes('dice="{{dice}}"'))
  }
  assert.ok(source.includes('<include src="./still.wxml"/>'))
  return { ...file, wxml: parse(source.replace('<include src="./still.wxml"/>', still), read) }
}
// 模块加载和首掷期间不抢画布，进入正文后才开始预备题面。静帧另由 noEffects 验证。
const nativeLater = global.setTimeout
const preheat = []
global.setTimeout = (fn, delay) => preheat.push(delay)
try {
  load(shell)
  const stage = require('./m5-0/load').bare('pages/playrun/components/run-stage')
  const host = { _live: true, _v: { scene: 'open' }, _s: { run: {} }, data: {}, _dice: { pause() {}, drop() {} } }
  stage.methods._warm.call(host)
  assert.deepEqual(preheat, [])
  host._v.scene = 'story'
  stage.methods._warm.call(host)
  stage.methods._warm.call(host)
  assert.deepEqual(preheat.filter(ms => ms === 800), [800])
} finally { global.setTimeout = nativeLater }
const copy = x => JSON.parse(JSON.stringify(x))
const item = (id, text = id) => ({ id, text })
const options = [item('u'), item('v')]
const example = (kind, question, selection) => ({ kind, resultText: '例', question: { text: '试', ...question }, selection })
const choice = example('choice', { options }, { ids: ['v'] })
const table = example('choice', { options, variant: 'table', columns: ['甲', '乙'],
  rows: [{ id: 'u', cells: ['A', 'B'] }, { id: 'v', cells: ['C', 'D'] }] }, { ids: ['u'] })
const photo = example('image', { options: options.map(o => ({ ...o, image: '/profile/upload/2020/01/01/' + o.id + '.png' })) }, { ids: ['u'] })
const steps = [{ step: '1', text: '先', options }, { step: '2', text: '后', options: [item('p'), item('q')] }]
const feedback = '完成反馈'
const samples = [
  [choice, 'uv', ['v']],
  [table, '甲乙ABCD', ['u']],
  [photo, 'uv', ['u']],
  // 12-27 业主 A06 更正：四套选字只留解好的匾和作者反馈，不重复候选池、答案或题干。
  [example('spell', { slots: [item('a', ''), item('b', '一'), item('c', '')], candidates: [item('d', '文'), item('e', '文')] }, { picks: ['e', 'd'] }), '文一文', ['a', 'c']],
  [example('order', { items: options }, { order: ['v', 'u'] }), 'vu'],
  [example('match', { left: options, right: [item('x'), item('y'), item('z')] }, { pairs: [['v', 'x'], ['u', 'z']] }), 'uzvxy'],
  [example('sorting', { bins: options, items: [item('a'), item('b'), item('c')] }, { placement: [{ binId: 'v', ids: ['a'] }, { binId: 'u', ids: ['c', 'b'] }] }), 'ucbva'],
  [example('story', { step: '1', options }, { ids: ['v'] }), 'uv', ['v']],
  [example('story', { steps }, { ids: ['v', 'p'] }), '先uv后pq', ['v', 'p']]
]

function page(review, look = 'paper', edit = () => {}, args = [{ trusted: true }]) {
  const route = { sessionId: '83', configVersion: '7', status: 'ACTIVE', version: 3, nodeStates: { 37: 'COMPLETED' } }
  const node = { nodeId: '37', chapterId: '5', done: true, locked: false, doneAt: 1700000000000, completionMode: 'SOLVED',
    diceReview: copy(review) }
  const response = { registered: true, playable: true, playUntil: Date.now() + 60000, topicId: '68', runKey: '83', routeState: route, diceRun: { enabled: true }, contentSnapshotVersion: 2, nodes: [node] }
  const p = {
    ...methods(() => assert.fail('请求')), _playOwner: '19', _playLoadEpoch: 2, _playLoginContext: { generation: '4' },
    _diceStage: { data: { run: { enabled: true, sessionId: '83', stateVersion: 3 } } },
    member: '19', login: '4', _storyTop: 328, _routeState: route, writes: [],
    _capturePlayLoginContext() { return { generation: this.login } },
    _isPlayAccountCurrent() { return this.member === this._playOwner && this.login === this._playLoginContext.generation },
    _acceptRouteStateProjection() { return true }, _routeStateVersionKnown(r) { return !!r && Number.isFinite(r.version) },
    data: { topicId: '68', activityId: '8', routeSessionId: '83', chrome: { backMid: 44 }, chapterFull: true, chapter: { id: '6' },
      dice: { on: true, look, pal: 'default', scene: 'story', lock: false }, chapterPrior: [{ id: '5', items: [{ kind: 'stopdone', nodeId: '37' }] }],
      diceReview: null, chapterParas: [{ kind: 'text', i: 1 }], scrollTop: 328, hp: 4, bag: [], score: 2 },
    setData(patch) {
      this.writes.push(Object.keys(patch))
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'dice.lock') this.data.dice.lock = v
        else { assert.equal(k, 'diceReview'); this.data[k] = v }
      }
    }
  }
  edit(node, response, p)
  const history = require('../../pages/play/utils/play-history.js')
  p._historyConfigPin = { key: history.key(history.scope(p._playOwner, p.data.activityId, response.topicId, response.runKey)),
    version: '7', loadEpoch: p._playLoadEpoch }
  const before = JSON.stringify(response), props = Object.getOwnPropertyDescriptors(node)
  p._quizBoot(response.nodes, response, ...args)
  assert.equal(JSON.stringify(response), before)
  assert.deepEqual(Object.getOwnPropertyDescriptors(node), props)
  p._serverRunKey = response.runKey
  p._routeState = response.routeState
  p._routeNodeCatalog = response.nodes.map(n => ({ ...n }))
  p.data.nodes = copy(p._routeNodeCatalog).map(n => {
    if (n.diceReview) n.diceReview = { kind: n.diceReview.kind, resultText: n.diceReview.resultText }
    return n
  })
  return p
}

function noEffects(fn) {
  const app = global.getApp, old = global.wx, later = global.setTimeout, loop = global.setInterval, clear = global.clearTimeout
  const fail = () => assert.fail('只读期间调用了运行服务')
  global.wx = new Proxy({
    getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568 }),
    nextTick: fn => fn(),
    getStorageSync: () => false, worklet: undefined
  }, { get: (obj, k) => k in obj ? obj[k] : fail })
  global.setInterval = fail
  global.setTimeout = (fn, ms) => {
    assert.equal(fn.name, 'revoke')
    assert.ok(ms > 0 && ms <= 60000)
    clock.set(fn, ms)
    return fn
  }
  global.clearTimeout = fn => { clock.delete(fn) }
  try { fn() } finally { identity._resetForTest(); global.getApp = app; global.wx = old; global.setTimeout = later; global.setInterval = loop; global.clearTimeout = clear; clock.clear() }
}

for (const look of ['paper', 'stardust', 'survival', 'cyber']) {
  for (const [sample, words, selected] of samples) {
    const variant = sample.question.variant || (sample === choice && ['stardust', 'survival'].includes(look) ? 'choice-dot' : sample.kind)
    test(look + ' ' + variant + (sample.question.steps ? ' 多步' : ''), () => noEffects(() => {
      const p = page(sample, look, n => {
        if (variant === 'spell') {
          n.diceReview.resultText = words
          n.feedbackText = '[手写] ' + feedback
        }
      }), before = copy(p.data)
      assert.equal(p._openDiceReview('37'), true)
      assert.equal(p._openDiceReview('37'), false)
      assert.equal(p.data.dice.lock, true)
      const f = p.data.diceReview
      assert.equal(f.nodeId, '37')
      assert.equal(f.type, variant)
      if (variant === 'spell') assert.deepEqual(f.rows.map(x => x.pick), ['e', null, 'd'])
      if (variant === 'match') assert.deepEqual(f.rows.map(x => x.rightId), ['z', 'x'])
      if (variant === 'spell') {
        assert.equal(f.text, feedback)
        assert.ok(!('pool' in f) && !('candidates' in f))
      } else assert.equal(f.text, sample.question.text)
      assert.ok(!('resultText' in f))
      const env = world({ load, measure: () => assert.fail('不应创建画布') })
      const sh = env.mount(shell, { still: f, look }, { close: e => p.onCloseDiceReview(e) })
      if (variant === 'spell') assert.equal(sh._tree.map(env.text).join(''), feedback)
      assert.equal(env.insts.length, 2)
      const child = env.insts[1]
      assert.equal(child._host.id, 'r-' + (variant === 'choice-dot' ? 'dot' : variant))
      assert.equal(sh._m.view().ph, 'closed')
      assert.deepEqual(sh._m.drain(), [])
      assert.equal(sh._ready, undefined)
      for (const k of Object.keys(sh._m)) sh._m[k] = () => assert.fail('静帧启动了机器')
      assert.equal(clock.size, 1)
      assert.deepEqual(child.data.frame, f)
      const drawnText = child._tree.map(env.text).join('').replace(/[○●]/g, '')
      if (variant === 'choice-dot') {
        assert.equal(drawnText, sample.question.options.find(o => o.id === sample.selection.ids[0]).text)
        assert.equal(env.find(child, n => (n.at.style || '').includes('border-radius:50%')).length, 1)
      } else if (variant === 'sorting') {
        const { lines, size, gap } = child.data.print
        const { sheet } = require('../../pages/playrun/components/q-sorting/layout.js')
        const L = sheet({ W: 320, H: f.height - 110, top: 10, bot: f.height - 130, fold: f.height - 110,
          look, dice: true, face: 'sans-serif', names: ['u', 'v'], items: sample.question.items.map(x => ({ id: x.id, label: x.text })),
          measure: (font, t) => t.length * .56 * parseFloat(font.split(' ')[1]) })
        assert.equal(size, L.s)
        assert.equal(gap, L.gap)
        assert.deepEqual(lines.map(r => r.id), L.rows.map(r => r.id))
        assert.deepEqual(lines.map(r => Math.sign(r.x)), [1, -1, -1])
        assert.equal(drawnText, 'uvabc')
        assert.equal(f.rows.map(r => r.text + r.items.map(x => x.text).join('')).join(''), words)
      } else assert.equal(drawnText, words)
      if (selected) {
        const rows = variant === 'story' ? f.rows.flatMap(x => x.options) : f.rows
        assert.deepEqual(rows.filter(x => x.on).map(x => x.id), selected)
      }
      if (variant === 'image') assert.deepEqual(env.find(child, n => n.tag === 'image').map(x => x.n.at.src), sample.question.options.map(x => x.image))
      for (const c of env.insts) {
        for (const life of c._d.page) for (const name of ['show', 'resize']) if (life[name]) life[name].call(c)
        const drawn = env.find(c, () => true).map(x => x.n)
        assert.ok(!drawn.some(n => /^(canvas|run-pet|audio|video|input|button)$/.test(n.tag)))
        assert.equal(drawn.filter(n => n.tag === 'scroll-view').length, c === sh ? 1 : 0)
        const actions = drawn.flatMap(n => Object.entries(n.on || {}).filter(([k]) => !['load', 'error', 'close'].includes(k)).map(([, x]) => x.fn))
        assert.deepEqual(actions, c === sh ? ['closeFrame'] : [])
      }
      assert.deepEqual(env.log, [])
      assert.equal(env.tap(sh, 'qs__back'), true)
      sh.detach()
      assert.deepEqual(env.log.map(x => x[0]), ['close'])
      assert.deepEqual(p.data, before)
      assert.equal(p._storyTop, 328)
      assert.equal(p.writes.length, 2)
      assert.equal(clock.size, 0)
    }))
  }
}

test('选字回看取本局成品，临时图失效仍可读，缺完成句不拿题干或答案补', () => noEffects(() => {
  const [sample, words] = samples[3]
  for (const dice of [false, true]) {
    const open = edit => reviewPage('stardust', dice, edit, sample)
    const bare = open()
    assert.ok(bare._openDiceReview(37))
    assert.equal(bare.data.diceReview.text, '')
    bare._clearDiceReview()
    const p = open(n => { n.passText = feedback })
    assert.ok(p._openDiceReview(37))
    assert.equal(p.data.diceReview.text, feedback)
    p.onCloseDiceReview()
    const image = 'wxfile://tmp/plate.png'
    const reply = '回执反馈'
    p._quizSaid = { 37: { lines: [reply] } }
    p._keepSpellReview({ nodeId: '37', kit: { type: 'hangman', solved: true }, read: { at: { w: 300, h: 180 } } },
      { kind: 'spell', image, text: reply })
    assert.ok(p._openDiceReview(37))
    const f = p.data.diceReview, env = world({ load })
    const sh = env.mount(shell, { still: f, look: f.look }), child = env.insts[1]
    const pics = () => env.find(child, n => n.tag === 'image').map(x => x.n.at)
    assert.deepEqual(pics().map(a => [a.src, a['aria-label']]), [[image, words]])
    assert.equal(sh._tree.map(env.text).join(''), reply)
    child.onFrameError()
    assert.equal(pics().length, 0)
    assert.equal(child._tree.map(env.text).join(''), words)
    sh.detach()
    assert.deepEqual(env.log, [])
    p._clearDiceReview()
  }
}))

test('未确认的内容和失效的归属都不打开', () => noEffects(() => {
  for (const patch of [{ done: false }, { locked: true }, { skipped: true }, { visitedByTeam: true }, { completedByTeam: true },
    { completionMode: 'EXHAUSTED' }, { completionMode: 'REVEALED' }, { completionMode: 'SKIPPED' }, { history: true },
    { doneAt: 0 }, { expired: true }, { diceReview: undefined }, { diceReview: { ...choice, unknown: true } }]) {
    const p = page(choice, 'paper', n => Object.assign(n, patch))
    assert.equal(p._openDiceReview(37), false)
    assert.deepEqual(p.writes, [])
  }
  for (const change of [
    p => { p.data.nodes[0].done = false }, p => { p._routeNodeCatalog[0].locked = true },
    p => { p._routeState.nodeStates[37] = 'LOCKED' }, p => { p.data.dice.scene = 'quiz' },
    p => { p.member = '20' }, p => { p.login = '5' }, p => { p.data.activityId = '99' },
    p => { p._routeState.sessionId = p.data.routeSessionId = '84' }, p => { p._playLoadEpoch++ },
    p => { p._routeState.status = 'EXPIRED' }, p => { p._routeState.version++ },
    p => { p.data.topicId = '69' }, p => { p._passExpiresAt = 1700000000000 },
    p => { p._diceStage = { data: { run: { enabled: true, sessionId: '9' } } } },
    p => { p.data.dice.on = false }, p => { p.data.carol = true }, p => { p.data.isPreview = true },
    p => { p.data.isMock = true }, p => { p._routeOfflineCopy = true }, p => { p._themeHidden = true }
  ]) {
    const p = page(choice)
    change(p)
    assert.equal(p._openDiceReview('37'), false)
    assert.deepEqual(p.writes, [])
    const active = page(choice)
    assert.ok(active._openDiceReview('37'))
    change(active)
    active._quizAgain()
    assert.equal(active.data.diceReview, null)
  }
}))

test('逐项拒绝不完整的快照及多余字段', () => noEffects(() => {
  for (const [sample] of samples) {
    for (const bad of [{ ...sample, question: { ...sample.question, event: 'x' } },
      { ...sample, selection: { ...sample.selection, path: 'x' } }, { ...sample, selection: {} }]) {
      assert.equal(page(bad)._openDiceReview(37), false)
    }
  }
  for (const bad of [
    { ...choice, selection: { ids: ['u', 'u'] } }, { ...choice, selection: { ids: ['x'] } },
    { ...photo, question: { text: '试', options: options.map(x => ({ ...x, image: '../u.png' })) } },
    { ...samples[3][0], selection: { picks: ['d', 'd'] } },
    { ...samples[4][0], selection: { order: ['u'] } },
    { ...samples[5][0], selection: { pairs: [['u', 'x'], ['v', 'x']] } },
    { ...samples[6][0], selection: { placement: [{ binId: 'u', ids: ['a'] }, { binId: 'v', ids: ['b'] }] } },
    { ...samples[8][0], selection: { ids: ['p', 'u'] } }
  ]) assert.equal(page(bad)._openDiceReview(37), false)
  assert.equal(page(table, 'paper', n => { delete n.diceReview.question.columns })._openDiceReview(37), false)
  assert.equal(page(choice, 'paper', (n, r) => { r.nodes.push(copy(n)) })._openDiceReview(37), false)
  const p = page(choice)
  p.data.nodes[0].diceReview = copy(choice)
  p.data.nodes[0].diceReview.selection.ids = ['u']
  assert.equal(p._openDiceReview(37), false)
  assert.equal(p._openDiceReview('037'), false)
}))

test('只认本人本场投影，锁只随回看生效', () => noEffects(() => {
  for (const change of [{ leadSpectator: true }, { registered: false }, { playable: false }, { expiresAt: 1700000000000 },
    { routeState: null }, { diceRun: {} }, { topicId: null }]) {
    const p = page(choice, 'paper', (n, d) => Object.assign(d, change))
    assert.equal(p._openDiceReview(37), false)
  }
  const p = page(choice)
  p.data.dice.scene = 'off'
  assert.ok(p._openDiceReview(37))
  p.data.dice.lock = false
  p._quizAgain()
  assert.equal(p.data.dice.lock, true)
  p.onCloseDiceReview()
  assert.equal(p.data.dice.lock, false)
}))

test('分支未开放或进度冲突时不发凭据，不改节点', () => noEffects(() => {
  for (const nodeStates of [{}, { 37: 'HIDDEN' }, { 37: 'PLAYABLE' }, { 37: 'DISCOVERED_LOCKED' }]) {
    const p = page(choice, 'paper', (n, d) => Object.assign(d.routeState, { routeMode: 'BRANCH_GRAPH', nodeStates }))
    assert.equal(p._reviewScope, null)
    assert.deepEqual(p._routeNodeCatalog[0].diceReview, choice)
    assert.equal(p._openDiceReview(37), false)
  }
  const p = page(choice, 'paper', (n, d) => { d.routeState.routeMode = 'BRANCH_GRAPH' })
  assert.ok(p._openDiceReview(37))
  delete p._routeState.nodeStates[37]
  p._quizAgain()
  assert.equal(p.data.diceReview, null)
}))

test('离开、刷新与再进', () => noEffects(() => {
  const p = page(choice)
  assert.ok(p._openDiceReview(37))
  const env = world({ load }), s = env.mount(shell, { still: p.data.diceReview }, { close: e => p.onCloseDiceReview(e) })
  s._d.page[0].hide.call(s)
  s.detach()
  assert.equal(p.data.diceReview, null)
  assert.equal(p._checkDiceReview(), false)
  assert.equal(p._openDiceReview(37), false)
  const reload = page(choice)
  assert.ok(reload._openDiceReview(37))
  reload._quizBoot([], {})
  assert.equal(reload.data.diceReview, null)
  assert.equal(reload._openDiceReview(37), false)
  const next = page(choice)
  assert.ok(next._openDiceReview(37))
  next._quizFree()
  assert.equal(next.data.diceReview, null)
  assert.equal(next._openDiceReview(37), false)
}))

test('只认显式可信对象，原响应、非枚举属性和冻结节点不变', () => noEffects(() => {
  for (const args of [[], [true], [false], [{}], [null], [{ trusted: 1 }], [{ trusted: false }],
    [Object.create({ trusted: true })], [{ trusted: 'true' }]]) {
    assert.equal(page(choice, 'paper', undefined, args)._openDiceReview(37), false)
  }
  const p = page(choice, 'paper', (n, d, host) => {
    host._routeState = { sessionId: '81', version: 9 }
    host._serverRunKey = '81'
    Object.freeze(n)
    Object.freeze(d)
  })
  assert.ok(p._openDiceReview(37))
  p.onCloseDiceReview()
  p._routeNodeCatalog[0].diceReview = copy(choice)
  assert.equal(p._openDiceReview(37), false)
  const d = { nodes: p.data.nodes }
  p._quizBoot(copy(d.nodes), d, { trusted: true })
  assert.equal(p._reviewScope, null)
}))

test('拒绝缓存副本、无效场次和过期投影', () => noEffects(() => {
  for (const edit of [
    (n, d) => Object.defineProperty(d, 'savedAt', { value: 0 }),
    (n, d) => { d.offlineCopy = true }, (n, d, p) => { p._routeOfflineCopy = true },
    (n, d, p) => { p.data.routeCopy = true }, (n, d, p) => { p.data.netOff = true },
    (n, d, p) => { p._playOwner = '' }, (n, d, p) => { p.login = '5' },
    (n, d, p) => { p._acceptRouteStateProjection = () => false },
    (n, d) => { d.runKey = '84' }, (n, d) => { delete d.runKey },
    (n, d) => { delete d.routeState.sessionId }, (n, d) => { delete d.routeState.version },
    (n, d) => { d.playUntil = Date.now() - 1 }, (n, d) => { d.expiresAt = 'x' }, (n, d) => { d.selfPlay = true }
  ]) {
    const p = page(choice, 'paper', edit)
    assert.equal(p._reviewScope, null)
    assert.equal(p._openDiceReview(37), false)
  }
}))

test('退出、失效、切换与断线立即撤销，重复清理和无刷新恢复都不重开', () => noEffects(() => {
  for (const change of [
    () => identity.resetIdentity(), p => { p.data.netOff = true }, p => { p._playable = false },
    p => { p._serverRunKey = '84' }, p => { p.data.routeSessionId = '84' }, p => { p._themeHidden = true },
    p => { p.data.storyExpired = true }, p => p._clearDiceReview()
  ]) {
    const p = page(choice)
    assert.ok(p._openDiceReview(37))
    change(p)
    if (p._reviewScope) p._checkDiceReview()
    assert.equal(p.data.diceReview, null)
    assert.equal(p._reviewScope, null)
    p.data.netOff = p._themeHidden = false
    p._clearDiceReview()
    p._clearDiceReview()
    assert.equal(p.writes.length, 2)
    assert.equal(p._openDiceReview(37), false)
  }
  const p = page(choice)
  assert.ok(p._openDiceReview(37))
  identity.resetIdentity()
  assert.equal(p.data.diceReview, null)
  assert.equal(p._reviewScope, null)
}))

test('异步显示之前重新核验身份、场次、节点和前台状态', () => noEffects(() => {
  for (const change of [
    p => { p.member = '20' }, p => { p.login = '7' }, p => { p._serverRunKey = '84' },
    p => { p.data.nodes[0].locked = true }, p => { p._routeState.version++ }, p => { p._themeHidden = true },
    p => { p.data.playKit = { quiz: 'wait' } }, p => { p._quizNow = {} }, p => p._clearDiceReview(),
    p => p.onCloseDiceReview(), () => identity.resetIdentity()
  ]) {
    let show
    global.wx.nextTick = fn => { show = fn }
    const p = page(photo)
    assert.ok(p._openDiceReview(37))
    assert.equal(p._openDiceReview(37), false)
    change(p)
    show()
    assert.deepEqual(p.writes, [])
    assert.equal(p.data.diceReview, null)
  }
}))

test('活题与回看互斥，等待中的题不被回看截断', () => noEffects(() => {
  for (const state of [{ quiz: { data: {} } }, { quiz: { kept: true } }, { playKit: { quiz: 'wait' } }, { advancedPlay: { show: true } }]) {
    const p = page(choice)
    Object.assign(p.data, state)
    assert.equal(p._openDiceReview(37), false)
  }
  const p = page(choice)
  assert.ok(p._openDiceReview(37))
  p.data.playKit = { quiz: 'wait', kit: {} }
  p._quizRaw = {}
  let calls = 0
  p._quizTake = () => { assert.equal(p.data.diceReview, null); calls++; return {} }
  p.setData = patch => { Object.assign(p.data, patch) }
  p._quizAgain()
  assert.equal(calls, 1)
}))

test('表格只接受同序同格的原快照，拒绝规则及额外字段', () => noEffects(() => {
  for (const change of [
    q => { delete q.rows }, q => { q.rows.reverse() }, q => { q.rows[0].cells.pop() }, q => { q.rows[0].cells.push('附') },
    q => { q.columns[0] = 1 }, q => { q.rows[0].cells[0] = null }, q => { q.rules = [] },
    q => { q.rows[0].rule = {} }, q => { q.lastRule = '' }, q => { q.options[0].answer = true },
    q => { q.image = '/images/u.png' }
  ]) assert.equal(page(table, 'paper', n => change(n.diceReview.question))._openDiceReview(37), false)
  assert.equal(page({ ...table, selection: { ids: ['u', 'v'] } })._openDiceReview(37), false)
}))

test('原图走原解析，加载失败仍可从原题返回，拒绝越界资源', () => noEffects(() => {
  const host = require('../../utils/config.js').trustedAssetHosts.find(h => h.includes('.oss-'))
  const origin = 'https://' + host + '/upload/'
  const media = i => origin + String(i).repeat(32) + '.jpg'
  global.getApp = () => ({ getImgUrl: url => url.startsWith(origin) ? url : '' })
  const remote = copy(photo)
  for (const option of remote.question.options) {
    option.image = media(option.id === 'u' ? 1 : 2)
    option.text = ''
  }
  const p = page(remote)
  assert.ok(p._openDiceReview(37))
  const env = world({ load }), sh = env.mount(shell, { still: p.data.diceReview }, { close: e => p.onCloseDiceReview(e) })
  const pics = env.find(env.insts[1], n => n.tag === 'image')
  assert.deepEqual(pics.map(x => x.n.at.src), [media(1), media(2)])
  assert.ok(pics.every(x => x.n.on.error.fn === 'frameError' && x.n.on.load.fn === 'frameLoad'))
  const child = env.insts[1]
  for (const i of [0, 1]) child.frameLoad({ detail: { width: i ? 40 : 380, height: 100 }, currentTarget: { dataset: { i } } })
  assert.equal(child.data.print.boxes.length, 2)
  assert.ok(child.data.print.boxes.every(box => !box.includes('NaN')))
  assert.ok(pics.every(x => x.n.at.mode === 'aspectFill'))
  assert.ok(sh._tree.map(env.text).join('').includes('试'))
  child.frameError()
  assert.equal(p.data.diceReview, null)
  sh.detach()
  assert.equal(p.data.diceReview, null)
  assert.equal(p._storyTop, 328)
  assert.equal(p.data.dice.lock, false)
  for (const bad of ['', origin + 'api/x.jpg', origin + '../x.jpg', 'media-asset:1', '//x', origin + 'a.gif', '/bad', '/images/no.png', origin + 'x.jpg', origin + '0'.repeat(32) + '.gif', media(1) + '#', media(1).replace('/upload/', '/upload%2f'), '/profile/upload/x.png']) {
    assert.equal(page(remote, 'paper', n => { n.diceReview.question.options[0].image = bad })._openDiceReview(37), false)
  }
  global.getApp = () => ({ getImgUrl() { throw Error('不可用') } })
  assert.equal(page(remote)._openDiceReview(37), false)
}))


test('两条场次路径必须有同一版本，期限到达立即撤销，旧回调不影响重开', () => noEffects(() => {
  for (const edit of [d => { delete d.playUntil }, d => { d.playUntil = '' }, d => { delete d.routeState.version },
    d => { d.activityId = '9' }, d => { d.routeState.status = 'ENDED' }, d => { d.routeState.status = 'STATUS_ENDED' }, d => { d.playable = false },
    d => { d.selfPlay = true }, d => { d.routeCopy = true }, d => { d._routeOfflineCopy = true }]) {
    assert.equal(page(choice, 'paper', (n, d) => edit(d))._openDiceReview(37), false)
  }
  for (const plain of [false, true]) {
    for (const change of [r => { delete r.stateVersion }, r => { r.stateVersion++ }, r => { r.sessionId = '84' }]) {
      const p = page(choice)
      const run = copy(p._diceStage.data.run)
      if (plain) p._plain = { run }
      else p._diceStage.data.run = run
      assert.ok(p._openDiceReview(37))
      change(run)
      assert.equal(p._checkDiceReview(), false)
      assert.equal(p.data.diceReview, null)
      assert.equal(clock.size, 0)
    }
  }
  const p = page(choice)
  assert.ok(p._openDiceReview(37))
  const old = p._reviewScope.revoke
  p.onCloseDiceReview()
  assert.equal(clock.size, 0)
  assert.ok(p._openDiceReview(37))
  old()
  assert.ok(p.data.diceReview)
  const now = Date.now
  const scope = p._reviewScope
  try {
    Date.now = () => scope.until
    scope.revoke()
    assert.equal(p.data.diceReview, null)
    assert.equal(p._reviewScope, null)
    assert.equal(p._openDiceReview(37), false)
    assert.equal(clock.size, 0)
  } finally { Date.now = now }
}))

test('窄屏点选收尾只显示本人所选和右侧句号，不再摆进场圆环', () => noEffects(() => {
  for (let n = 2; n <= 6; n++) {
    const options = Array.from({ length: n }, (_, i) => item(String(i)))
    const p = page(example('choice', { options }, { ids: ['0'] }), 'stardust')
    assert.ok(p._openDiceReview(37))
    const env = world({ load })
    const sh = env.mount(shell, { still: p.data.diceReview, look: 'stardust' })
    const child = env.insts[1], end = child.data.print
    assert.equal(child._tree.map(env.text).join(''), '0')
    assert.equal(end.dot, 100 * (320 / 390))
    assert.ok(end.top >= 0 && end.height >= end.dot)
    assert.ok(end.w + 2 * end.left + end.dot <= 320)
    assert.equal(end.boxes, undefined)
    sh.detach()
    p.onCloseDiceReview()
  }
}))

test('七步长剧情和长题干不截取，只有内容区能滚动', () => noEffects(() => {
  const chain = Array.from({ length: 7 }, (_, i) => ({ step: String(i), text: '段'.repeat(70) + i, options: [item('a' + i), item('b' + i)] }))
  const ids = chain.map(row => row.options[1].id)
  const p = page(example('story', { text: '题'.repeat(500), steps: chain }, { ids }))
  assert.ok(p._openDiceReview(37))
  const env = world({ load })
  const sh = env.mount(shell, { still: p.data.diceReview }, { close: e => p.onCloseDiceReview(e) })
  assert.equal(env.insts[1]._tree.map(env.text).join(''), chain.map(r => r.text + r.options.map(x => x.text).join('')).join(''))
  assert.equal(p.data.diceReview.text.length, 500)
  assert.equal(env.find(sh, n => n.tag === 'scroll-view').length, 1)
  assert.ok(env.tap(sh, 'qs__back'))
  assert.equal(p._storyTop, 328)
  sh.detach()
}))

test('原问答的题干图与同类选项，拒绝混选及其他题型，原图失败关闭', () => noEffects(() => {
  const image = '/profile/upload/2020/01/01/q.png'
  for (const sample of [choice, photo, table]) {
    const p = page(sample, 'paper', n => { n.diceReview.question.image = image })
    assert.ok(p._openDiceReview(37))
    const env = world({ load })
    const c = env.mount(qa, { still: p.data.diceReview }, { close: e => p.onCloseDiceReview(e) })
    assert.equal(env.insts[0], c)
    assert.ok(env.insts.slice(1).every(x => x.data && x.data.name === 'check'))
    const nodes = env.find(c, () => true).map(x => x.n)
    assert.ok(!nodes.some(x => /^(cy-play-stage|canvas|audio|video|button|input)$/.test(x.tag)))
    assert.deepEqual(nodes.flatMap(n => Object.keys(n.on || {}).filter(k => k !== 'error')), ['tap'])
    const images = nodes.filter(n => n.tag === 'image')
    assert.equal(images.length, sample === photo ? 3 : 1)
    assert.equal(images[0].at.src, image)
    assert.equal(images[0].at.mode, 'widthFix')
    assert.equal(images[0].on.error.fn, 'closeFrame')
    c.closeFrame()
    c.detach()
    assert.equal(p.data.diceReview, null)
    assert.equal(clock.size, 0)
  }
  for (const [sample] of samples.slice(3)) assert.equal(page(sample, 'paper', n => { n.diceReview.question.image = image })._openDiceReview(37), false)
  assert.equal(page(photo, 'paper', n => { n.diceReview.question.image = image; delete n.diceReview.question.options[0].image })._openDiceReview(37), false)
}))

test('在线旧章必须绑定本次登录、原局、配置和成功快照，正文不能覆盖当前成功题', () => noEffects(() => {
  function loadHistory(edit = () => {}, live = false, self = false) {
    const p = page(choice, 'paper', (n, d, host) => {
      if (!self) d.routeState.configVersion = '7'
      else {
        host.data.activityId = d.activityId = '0'
        d.selfPlay = true
        host._passExpiresAt = d.expiresAt = d.playUntil
      }
    })
    if (!live) p.data.nodes = p._routeNodeCatalog = []
    const row = { nodeId: '37', chapterId: '5', done: true, history: true, diceReview: copy(samples[7][0]) }
    const d = { readOnly: true, activityId: p.data.activityId, topicId: '68', routeSessionId: '83', configVersion: '7', nodes: [row] }
    const h = { ...d, owner: '19', nodes: [{ ...row, readOnly: true }] }
    p._currentCompletedHistory = () => p._completedHistory
    p._completedHistory = h
    p._historyNodes = h.nodes
    p._historyReadGeneration = 1
    const trusted = { trusted: true }
    edit(d, h, p, trusted)
    p._bindDiceHistoryReview(d, h, trusted)
    return p
  }
  const spell = loadHistory((d, h) => {
    d.nodes[0].diceReview = h.nodes[0].diceReview = copy(samples[3][0])
    d.nodes[0].feedbackText = feedback
  })
  assert.ok(spell._openDiceReview(37))
  assert.equal(spell.data.diceReview.text, feedback)
  spell._clearDiceReview()
  for (const change of [(d, h) => { h.owner = '20' }, d => { d.routeSessionId = '99' }, d => { d.configVersion = '8' },
    d => { d.configVersion = null }, d => { d.configVersion = 7 }, d => { d.activityId = 8 },
    d => { d.topicId = 68 }, d => { d.routeSessionId = 83 }, d => { d.nodes[0].results = [{}]; delete d.nodes[0].diceReview },
    d => { d.nodes[0].done = false }, d => { delete d.nodes[0].diceReview }, d => { d.nodes[0].completedByTeam = true },
    (d, h, p) => { p._historyConfigPin.version = '8' }, (d, h, p) => { p._historyConfigPin = null },
    d => { d.status = 'STATUS_ENDED' }, d => Object.defineProperty(d, 'savedAt', { value: 1 }),
    (d, h) => { h.nodes = copy(h.nodes) }, (d, h, p) => { p.login = '5' }, (d, h, p, o) => { o.trusted = false }]) {
    assert.equal(loadHistory(change)._openDiceReview(37), false)
  }
  const early = loadHistory((d, h, p) => { p._diceStage.data.run = null }, false, true)
  assert.equal(early._openDiceReview(37), false)
  early._diceStage.data.run = { enabled: true, sessionId: '83', stateVersion: 3 }
  assert.ok(early._openDiceReview(37))
  early._diceStage.data.run = null
  assert.equal(early._checkDiceReview(), false)
  assert.equal(early.data.diceReview, null)
  assert.equal(early._reviewScope, null)
  const p = loadHistory()
  assert.ok(p._openDiceReview(37))
  assert.equal(p.data.diceReview.type, 'story')
  p._historyReadGeneration++
  p._checkDiceReview()
  assert.equal(p.data.diceReview, null)
  const q = loadHistory()
  assert.ok(q._openDiceReview(37))
  q._clearDiceHistoryReview()
  assert.equal(q.data.diceReview, null)
  assert.equal(q._openDiceReview(37), false)
  const current = loadHistory(undefined, true)
  assert.ok(current._openDiceReview(37))
  assert.equal(current.data.diceReview.type, 'choice')
  current._clearDiceHistoryReview()
  assert.ok(current.data.diceReview)
  current.onCloseDiceReview()
}))

test('摘要只读核验，原引用、章、版本和本轮凭据缺一不可', () => noEffects(() => {
  for (const change of [
    p => { p.data.nodes[0].diceReview.kind = 'story' },
    p => { p.data.nodes[0].diceReview.resultText += '改' },
    p => { p.data.nodes[0].chapterId = '9' },
    p => { p._routeNodeCatalog.push(p._routeNodeCatalog[0]) },
    p => { p._routeNodeCatalog[0].diceReview = copy(choice) },
    p => { p._historyConfigPin.version = '8' },
    p => { delete p._historyConfigPin.loadEpoch },
    p => { p._offlineReviewLoad = p._playLoadEpoch }
  ]) {
    const p = page(choice)
    assert.equal(p._canDiceReview(37), true)
    assert.equal(p._reviewScope.stage, undefined)
    assert.deepEqual(Object.keys(p.data.nodes[0].diceReview), ['kind', 'resultText'])
    change(p)
    assert.equal(p._canDiceReview('37'), false)
    assert.equal(p._openDiceReview('37'), false)
    assert.deepEqual(p.writes, [])
  }
  for (const config of [null, undefined, '', 7, '8']) {
    const p = page(choice, 'paper', (n, d) => { d.routeState.configVersion = config })
    assert.equal(p._reviewScope, null)
  }
}))

test('撤销后只重绘一次，重入和卸载不通知', async () => {
  for (const disposed of [false, true]) {
    let calls = 0
    noEffects(() => {
      const p = page(choice)
      p._refreshDiceReviewCards = () => {
        calls++
        assert.equal(p.data.diceReview, null)
        assert.equal(p._canDiceReview('37'), false)
        p._clearDiceReview()
      }
      assert.ok(p._openDiceReview('37'))
      p._historyConfigPin = { ...p._historyConfigPin, loadEpoch: undefined }
      p._checkDiceReview()
      p._clearDiceReview()
      p._playDisposed = disposed
      assert.equal(p.data.diceReview, null)
      assert.equal(p._openDiceReview('37'), false)
      assert.equal(clock.size, 0)
    })
    await Promise.resolve()
    assert.equal(calls, disposed ? 0 : 1)
  }
})

test('三十天授权按剩余时间撤销，只挂一个回调', () => noEffects(() => {
  const now = Date.now
  let at = now()
  Date.now = () => at
  global.setTimeout = (fn, ms) => {
    assert.equal(clock.size, 0)
    clock.set(fn, ms)
    return fn
  }
  try {
    const p = page(choice, 'paper', (n, d) => { d.playUntil = at + 2592000000 })
    assert.ok(p._openDiceReview(37))
    for (const ms of [2147483647, 444516353]) {
      const fn = p._reviewScope.revoke
      assert.equal(clock.get(fn), ms)
      assert.ok(p.data.diceReview)
      clock.delete(fn)
      at += ms
      fn()
    }
    assert.equal(p.data.diceReview, null)
    assert.equal(clock.size, 0)
  } finally { Date.now = now }
}))

test('图片查询中的斜杠保留，先到的图可见，另一张失败可退', () => noEffects(() => {
  const host = require('../../utils/config.js').trustedAssetHosts.find(h => h.includes('.oss-'))
  const path = 'https://' + host + '/upload/' + 'a'.repeat(32) + '.png'
  global.getApp = () => ({ getImgUrl: url => url })
  const signed = [path + '?x=%2f', path + '?v=a%2Fb']
  const p = page(photo, 'paper', n => n.diceReview.question.options.forEach((x, i) => { x.image = signed[i] }))
  assert.ok(p._openDiceReview(37))
  const env = world({ load }), sh = env.mount(shell, { still: p.data.diceReview }, { close: e => p.onCloseDiceReview(e) })
  const child = env.insts[1]
  assert.deepEqual(env.find(child, n => n.tag === 'image').map(x => x.n.at.src), signed)
  child.frameLoad({ detail: { width: 90, height: 120 }, currentTarget: { dataset: { i: 1 } } })
  assert.match(child.data.print.boxes[1], /width:[1-9]/)
  child.frameError()
  assert.equal(p.data.diceReview, null)
  sh.detach()
  for (const bad of [path.replace('/upload/', '/upload%2F'), path.replace(host, 'invalid.example')]) {
    assert.equal(page(photo, 'paper', n => { n.diceReview.question.options[0].image = bad })._canDiceReview(37), false)
  }
}))

function bindStory(p, chapterId = '5') {
  const row = { nodeId: '37', chapterId, done: true, history: true, diceReview: copy(samples[7][0]) }
  const d = { readOnly: true, activityId: '8', topicId: '68', routeSessionId: '83', configVersion: '7', nodes: [row] }
  const h = { ...d, owner: '19', nodes: [{ ...row, readOnly: true }] }
  p._historyNodes = h.nodes
  p._historyReadGeneration = 1
  p._currentCompletedHistory = () => h
  assert.ok(p._bindDiceHistoryReview(d, h, { trusted: true }))
  return row.diceReview
}

test('同站前置剧情不能替代后题，旧章必须与原章一致', () => noEffects(() => {
  const config = { branch: { enabled: true }, qa: { enabled: true, mode: 'PICK', judge: true } }
  for (const mode of ['missing', 'story', 'chapter', 'pure', 'solved']) {
    const p = page(mode === 'story' ? samples[7][0] : choice, 'paper', n => {
      n.advancedConfig = mode === 'pure' || mode === 'chapter' ? { branch: config.branch } : config
      if (mode !== 'solved' && mode !== 'story') delete n.diceReview
    })
    bindStory(p, mode === 'chapter' ? '9' : '5')
    const ok = mode === 'pure' || mode === 'solved'
    assert.equal(p._canDiceReview(37), ok)
    assert.equal(p._openDiceReview(37), ok)
    if (ok) assert.equal(p.data.diceReview.type, mode === 'pure' ? 'story' : 'choice')
    else assert.deepEqual(p.writes, [])
    p._clearDiceReview()
  }
}))

test('同一引用的选中项被改写后，本章和旧章都拒绝', () => noEffects(() => {
  for (const past of [false, true]) {
    const p = page(choice, 'paper', n => { if (past) delete n.diceReview })
    const proof = past ? bindStory(p) : p._routeNodeCatalog[0].diceReview
    assert.equal(p._canDiceReview(37), true)
    proof.selection.ids[0] = 'u'
    assert.equal(p._canDiceReview(37), false)
    assert.equal(p._openDiceReview(37), false)
    assert.deepEqual(p.writes, [])
  }
}))

test('回看中收到旧章，返回后只重绘一次，失效或卸载不恢复', async () => {
  for (const mode of ['back', 'expired', 'unload']) {
    const seen = []
    noEffects(() => {
      const p = page(choice)
      p._refreshDiceReviewCards = () => noEffects(() => {
        seen.push(p._canDiceReview(37))
        p.onCloseDiceReview()
      })
      assert.ok(p._openDiceReview(37))
      bindStory(p)
      assert.equal(p._canDiceReview(37), false)
      if (mode === 'expired') p._reviewScope.until = Date.now()
      p.onCloseDiceReview()
      p.onCloseDiceReview()
      if (mode === 'unload') p._playDisposed = true
      if (mode === 'expired') assert.equal(clock.size, 0)
      assert.equal(p.data.diceReview, null)
      assert.equal(p.data.scrollTop, 328)
    })
    await Promise.resolve()
    assert.deepEqual(seen, mode === 'unload' ? [] : [mode === 'back'])
  }
})

function reviewPage(look, dice, edit = () => {}, sample = choice) {
  return page(sample, look, (node, d, p) => {
    d.look = JSON.stringify({ style: look.toUpperCase() })
    p._look = require('../../pages/play/utils/theme-look.js').normalizeLook(d.look)
    p.data.lookOn = true
    if (dice) p._look.dice = true
    else {
      delete d.diceRun
      delete p._diceStage
      p.data.dice = { on: false }
    }
    edit(node, d, p)
  })
}

for (const dice of [false, true]) {
  test('新版回看四种外观与原位返回 ' + (dice ? '掷骰' : '普通'), () => noEffects(() => {
    for (const look of ['paper', 'cyber', 'stardust', 'survival']) {
      const p = reviewPage(look, dice), before = copy(p.data)
      assert.equal(p._canDiceReview('37'), true)
      assert.deepEqual(p.writes, [])
      assert.equal(p._openDiceReview('37'), true)
      p._quizAgain()
      const f = p.data.diceReview
      assert.deepEqual([f.look, f.pal, f.dice], [look, 'default', dice])
      const env = world({ load, measure: () => assert.fail('静帧不能开画布') })
      const sh = env.mount(shell, { still: f, look: f.look, pal: f.pal }, { close: e => p.onCloseDiceReview(e) })
      assert.equal(env.insts[1]._host.id, ['paper', 'cyber'].includes(look) ? 'r-choice' : 'r-dot')
      assert.deepEqual(env.insts[1].data.frame.rows.map(r => r.on), [false, true])
      assert.equal(sh._m.view().ph, 'closed')
      assert.deepEqual(sh._m.drain(), [])
      assert.equal(env.tap(sh, 'qs__back'), true)
      sh.detach()
      assert.deepEqual(env.log.map(x => x[0]), ['close'])
      assert.deepEqual(p.data, before)
      assert.equal(p._storyTop, 328)
      if (!dice) assert.deepEqual(p.writes, [['diceReview'], ['diceReview']])
      assert.equal(clock.size, 0)
      p._clearDiceReview()
    }
  }))
}

test('新版回看普通七类沿用掷骰成功态和本人选择', () => noEffects(() => {
  for (const [sample] of samples) {
    const frames = [false, true].map(dice => {
      const p = reviewPage('paper', dice, undefined, sample)
      assert.equal(p._openDiceReview('37'), true)
      const f = p.data.diceReview
      p._clearDiceReview()
      return f
    })
    const f = frames[0]
    assert.deepEqual(f, { ...frames[1], dice: false })
    const env = world({ load, measure: () => assert.fail('静帧不能开画布') })
    const sh = env.mount(shell, { still: f, look: f.look, pal: f.pal })
    assert.deepEqual(env.insts[1].data.frame, f)
    for (const c of env.insts) {
      const nodes = env.find(c, () => true).map(x => x.n)
      assert.ok(!nodes.some(n => /^(canvas|run-pet|audio|video|input|button)$/.test(n.tag)))
      const taps = nodes.filter(n => n.on?.tap).map(n => n.on.tap.fn)
      assert.deepEqual(taps, c === sh ? ['closeFrame'] : [])
    }
    sh.detach()
    assert.deepEqual(env.log, [])
    assert.equal(clock.size, 0)
  }
}))

test('新版回看拒绝未解析、圣诞、预览、模拟、错配及无证', () => noEffects(() => {
  for (const edit of [
    (n, d) => { delete d.look }, (n, d) => { d.look = '{' },
    (n, d) => { d.look = { style: 'UNKNOWN' } },
    (n, d) => { d.look = { style: 'STARDUST', palette: 'XMAS' } },
    (n, d, p) => { p.data.carol = true }, (n, d, p) => { p.data.isMock = true },
    (n, d, p) => { p.data.isPreview = true }, (n, d) => { d.diceRun = { enabled: true } },
    (n, d, p) => { delete p._look }, (n, d, p) => { p.data.lookOn = false },
    (n, d) => { d.playUntil = Date.now() - 1 }, (n, d) => { d.routeState.status = 'ENDED' },
    (n, d) => { delete d.playUntil }, (n, d) => { delete d.routeState.configVersion },
    (n, d) => { d.offlineCopy = true }, n => { delete n.diceReview }
  ]) {
    const p = reviewPage('stardust', false, edit)
    assert.equal(p._canDiceReview('37'), false)
    assert.equal(p._openDiceReview('37'), false)
    assert.deepEqual(p.writes, [])
  }
}))

test('新版回看普通旧章在换号、换局、换版、换外观及断网撤销后不恢复', () => noEffects(() => {
  for (const change of [
    p => { p.member = '20' }, p => { p.login = '5' }, p => { p.data.routeSessionId = '84' },
    p => { p._routeState.version++ }, p => { p._historyConfigPin.version = '8' },
    p => { p._look.style = 'CYBER' }, p => { p._revokedReviewLoad = p._playLoadEpoch },
    p => { p.data.netOff = true }
  ]) {
    const p = reviewPage('paper', false, n => { delete n.diceReview })
    bindStory(p)
    assert.equal(p._openDiceReview('37'), true)
    assert.equal(p.data.diceReview.type, 'story')
    change(p)
    assert.equal(p._checkDiceReview(), false)
    assert.equal(p.data.diceReview, null)
    p.data.netOff = false
    assert.equal(p._openDiceReview('37'), false)
    assert.equal(clock.size, 0)
  }
}))

test('A06 选字完成事件留下匾面，普通和掷骰从回看打开', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const tag = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../pages/play/index.wxml'), 'utf8')
  const done = tag.match(/<q-shell\b[^>]*bind:done="(\w+)"/)[1]
  const image = 'wxfile://tmp/finished.png'
  for (const dice of [false, true]) {
    const p = reviewPage('paper', dice, () => {}, samples[3][0])
    const live = { ...p, ...require('../../pages/playrun/story/quiz').methods({
      passed: k => k.solved, lookOf: () => 'paper', mineMap: () => ({})
    }), [done]: require('../../pages/play/utils/dice-run').methods(null, {})[done],
    _quizNow: { nodeId: '37', laid: true, hints: [], kit: { type: 'hangman', solved: true }, read: { at: { w: 300, h: 180 } } },
    _runSessionScope: () => ({}), _noteMine() {}, setData() {}, _quizUnder() {}, _quizShow: () => true }
    live[done]({ detail: { kind: 'spell', image, text: feedback } })
    p._quizSaid = live._quizSaid
    assert.ok(p._openDiceReview(37))
    const env = world({ load }), sh = env.mount(shell, { still: p.data.diceReview, look: 'paper' })
    assert.deepEqual(env.find(env.insts[1], n => n.tag === 'image').map(x => x.n.at.src), [image])
    sh.detach()
    p._clearDiceReview()
  }
})
