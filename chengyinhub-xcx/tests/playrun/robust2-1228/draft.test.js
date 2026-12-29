'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const resume = require('../../../pages/play/utils/story-resume.js')
require('../m5-0/load.js')
const { ONE } = require('../q-quick/hands.js')

function disk() {
  const files = new Map()
  global.wx = Object.assign(global.wx || {}, {
    getStorageInfoSync: () => ({ keys: [...files.keys()] }),
    getStorageSync: key => files.has(key) ? JSON.parse(files.get(key)) : '',
    setStorageSync: (key, value) => files.set(key, JSON.stringify(value)),
    removeStorageSync: key => files.delete(key)
  })
  return files
}

const scope = (routeSessionId = '101') => ({ memberId: 8, topicId: 4, routeSessionId })
const storage = s => resume.draftKey(s, '').slice(0, -2) + ':q'
async function open(t, name, { run = scope(), node = 3, version = 1, dice = true, kit = {} } = {}) {
  // 不走 hide 或 detached。销毁整个题组件模块缓存，只留下序列化的 wx 本机存储。
  for (const key of Object.keys(require.cache)) {
    if (/playrun\/(components\/q-|m5-0\/load|feel\/phone)/.test(key)) delete require.cache[key]
  }
  const p = require('../feel/phone.js').phone(16)
  let live = true
  const kill = () => { if (live) { p.free(); live = false } }
  t.after(kill)
  p.kill = kill
  p.open(name, null, ONE[name], { modern: name !== 'story', show: false })
  Object.assign(p.kit, { sessionId: '7', version }, kit)
  const props = p.props
  p.props = () => ({ ...props(), show: true, run: dice ? props().run : null,
    data: { ...props().data, node, draftKey: storage(run), stop: dice ? node : undefined } })
  p.s.setProps(p.props())
  await p.go(4400)
  assert.equal(p.s.data.kind, name)
  assert.equal(p.s.data.phase, 'play')
  return p
}
const sent = p => p.acts.filter(([, a]) => ['kitaction', 'check', 'side'].includes(a.type))
const line = (a, b, n = 20) => Array.from({ length: n + 1 }, (_, i) => a.map((x, j) => x + (b[j] - x) * i / n))
async function drag(p, path) {
  p.down(path[0])
  await p.go(32)
  for (const at of path) { p.move(at); await p.go(20) }
  p.up(path.at(-1))
}

async function edit(p) {
  const k = p.kid()
  switch (p.name) {
    case 'choice': case 'choice-dot': case 'image':
      p.tap(0)
      break
    case 'spell':
      p.down([60, 600], { k: 0 })
      await p.go(32)
      p.up([60, 600])
      break
    case 'order': {
      const { top, h } = k.game.layout
      await drag(p, line([250, top + h / 2], [258, top + 1.5 * h]))
      break
    }
    case 'sorting': {
      const G = k._e.model.G
      for (let i = 0; G.demo && i < 60; i++) await p.go(100)
      p.tap(1)
      break
    }
    case 'match': {
      const { m, H, y } = k.r, z = m.g.S[0]
      const x = m.g.ox + 330, from = k.top + y + (z.slot + 0.5) * H, to = k.top + y + H / 2
      await drag(p, [...line([x, from], [x, to]), ...line([x, to], [x - z.x - 40, to])])
      break
    }
    case 'story': {
      const r = k.m.z.m.o[1], l = r.lines[0], y = l.y + r.lh / 2
      await drag(p, line([l.x + 4, y], [l.x + l.w * 0.6, y], 25))
      break
    }
  }
  await p.go(p.name === 'story' ? 100 : 900)
  assert.equal(sent(p).length, 0)
}

function view(p) {
  const k = p.kid(), s = k.save(true)
  switch (p.name) {
    case 'choice': case 'choice-dot': case 'image': return s.on
    case 'spell': return s.picks
    case 'order': return s.order
    case 'sorting': return s.lines
    case 'match': return s.wait.map(row => row.slice(0, 2))
    case 'story': return s && [s.stepId, s.id, Math.round(s.at * 100)]
  }
}

for (const name of Object.keys(ONE)) for (const dice of [true, false]) {
  test(name + (dice ? ' 掷骰' : ' 普通') + '：未确认直接中断，重进保留原操作，不自动交卷', async t => {
    disk()
    const p = await open(t, name, { dice })
    const before = name === 'story' ? null : structuredClone(view(p))
    await edit(p)
    const state = view(p), enabled = p.s.data.go
    assert.notDeepEqual(state, before, '手势确实改变了题面')
    p.kill()
    const b = await open(t, name, { dice })
    assert.deepEqual(view(b), state)
    assert.equal(sent(b).length, 0)
    assert.equal(b.s.data.go, enabled)
  })
}

test('按玩家、局、站和题版本分开，换局清旧稿，交卷立即清当前稿', async t => {
  const files = disk()
  const a = await open(t, 'choice')
  await edit(a)
  const picked = view(a)
  a.kill()
  assert.ok(files.has(storage(scope())))
  for (const opts of [{ node: 4 }, { run: { ...scope(), memberId: 9 } }]) {
    const other = await open(t, 'choice', opts)
    assert.notDeepEqual(view(other), picked)
    other.kill()
  }
  const b = await open(t, 'choice')
  assert.deepEqual(view(b), picked)
  assert.ok(b.env.tap(b.s, 'is-now'))
  await b.go(800)
  assert.equal(sent(b).length, 1)
  assert.equal(files.has(storage(scope())), false)
  b.kill()
  const c = await open(t, 'choice')
  await edit(c)
  c.kill()
  const d = await open(t, 'choice', { version: 2 })
  assert.notDeepEqual(view(d), picked)
  await edit(d)
  d.kill()
  resume.questionKey(scope('102'))
  assert.ok(!files.has(storage(scope())))
})

test('本机稿损坏时照常打开，不交卷，能重新选择', async t => {
  const files = disk()
  const a = await open(t, 'choice')
  await edit(a)
  a.kill()
  const key = storage(scope()), rows = JSON.parse(files.get(key))
  rows[0].state.on = { broken: true }
  files.set(key, JSON.stringify(rows))
  const b = await open(t, 'choice')
  assert.ok(!view(b)?.length)
  assert.equal(sent(b).length, 0)
  await edit(b)
  assert.equal(view(b).length, 1)
})

test('第一次判错后重新选择，中断回来留的是第二次还没有交的答案', async t => {
  disk()
  const a = await open(t, 'choice')
  await edit(a)
  assert.ok(a.env.tap(a.s, 'is-now'))
  await a.go(800)
  a.judge()
  await a.go(4500)
  assert.equal(a.s.data.phase, 'play')
  assert.equal(a.kit.attempts, 1)
  a.tap(1)
  await a.go(800)
  const state = view(a)
  assert.ok(state?.length)
  assert.equal(sent(a).length, 1)
  a.kill()
  const b = await open(t, 'choice', { kit: a.kit })
  assert.deepEqual(view(b), state)
  assert.equal(sent(b).length, 0)
})

for (const action of ['clearSession', 'applySnapshot', 'setUserID']) {
  test('会话退出或换号清掉原账号答题草稿，迟到的手势不能写回 ' + action, async t => {
    const files = disk()
    const session = require('../../../utils/session/session-store').createSessionStore({ storage: wx })
    t.mock.method(global, 'getApp', () => ({ getSession: () => session }))
    session.applySnapshot({ user_id: 8 })
    const key = storage(scope())
    const other = storage({ ...scope(), memberId: 81 })
    const progress = key.slice(0, -2)
    const page = await open(t, 'choice')
    await edit(page)
    assert.ok(files.has(key))
    session.applySnapshot({ user_id: '8' })
    assert.ok(files.has(key))
    wx.setStorageSync(other, [])
    wx.setStorageSync(progress, { pos: 2 })
    wx.setStorageSync('sky-diag', { hot: 'a' })
    if (action === 'clearSession') session.clearSession()
    else if (action === 'applySnapshot') session.applySnapshot({ user_id: 81 })
    else session.setUserID(81)
    assert.ok(!files.has(key))
    assert.ok(!files.has('sky-diag'))
    assert.ok(files.has(other))
    assert.deepEqual(wx.getStorageSync(progress), { pos: 2 })
    // 旧题仍在收尾时重新登录原账号，也不允许它把已清的选择写回来。
    session.applySnapshot({ user_id: 8 })
    page.tap(1)
    await page.go(900)
    assert.ok(!files.has(key))
    assert.equal(sent(page).length, 0)
  })
}
