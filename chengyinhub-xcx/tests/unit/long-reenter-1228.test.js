'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('重进 10 次 run-stage：监听与定时器数量不涨，离场后归零', () => {
  let errListeners = 0, netListeners = 0
  const prevWx = global.wx
  global.wx = {
    onError: () => { errListeners += 1 },
    offError: () => { errListeners = Math.max(0, errListeners - 1) },
    onNetworkStatusChange: () => { netListeners += 1 },
    offNetworkStatusChange: () => { netListeners = Math.max(0, netListeners - 1) },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 44 }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, height: 32, left: 290, right: 378, width: 88 }),
    getStorageSync: () => null,
    getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, statusBarHeight: 44, platform: 'ios' }),
  }
  let def = null
  const prevComp = global.Component
  global.Component = (o) => { def = o }
  try {
    delete require.cache[require.resolve(path.join(X, 'pages/playrun/components/run-stage/index.js'))]
    require(path.join(X, 'pages/playrun/components/run-stage/index.js'))
  } finally {
    global.Component = prevComp
  }
  assert.ok(def && def.methods && def.methods._listen && def.methods._deaf)

  try {
    for (let i = 0; i < 10; i++) {
      const inst = {
        data: JSON.parse(JSON.stringify(def.data)),
        _bells: {},
        _bookPoll: 0,
        _live: true,
        _away: false,
        _shut() {},
        _listen: def.methods._listen,
        _deaf: def.methods._deaf,
        _quiet: def.methods._quiet,
        _mute: def.methods._mute,
      }
      inst._listen()
      inst._bookPoll = setInterval(() => {}, 1000)
      inst._quiet()
      inst._deaf()
      assert.equal(errListeners, 0, `第 ${i + 1} 次离场后 onError 未归零`)
      assert.equal(netListeners, 0, `第 ${i + 1} 次离场后 onNetworkStatusChange 未归零`)
      assert.equal(inst._bookPoll, 0, `第 ${i + 1} 次离场后 _bookPoll 未归零`)
    }
  } finally {
    global.wx = prevWx
  }
})

test('pages/play onUnload 涵盖全部长会话定时器与前台监听清理', () => {
  const js = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8')
  const start = js.indexOf('  onUnload() {')
  const end = js.indexOf('\n  onHide() {', start)
  const body = js.slice(start, end)
  for (const token of ['_suspendForeground()', '_endCdT', '_coverT', '_spotT', '_chEnterSafe', '_landT', '_airT', '_offNet', 'audioSession.pauseAll', '_tiltStop()']) {
    assert.ok(body.includes(token), `onUnload 缺少清理：${token}`)
  }
})
