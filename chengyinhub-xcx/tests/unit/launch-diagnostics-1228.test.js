'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const probe = require('../../pages/playkit/utils/perf-probe')
const { methods } = require('../../pages/play/utils/story-sky')
const { createSessionStore } = require('../../utils/session/session-store')

for (const envVersion of ['release', undefined, '', 'unknown', 'develop', 'trial']) {
  test('计时、错误监听和诊断存储仅限开发版与体验版 ' + String(envVersion), t => {
    const previous = [global.wx, global.getApp]
    const disk = new Map()
    const listeners = new Set()
    const page = { data: {}, setData(patch, done) { Object.assign(this.data, patch); done?.() } }
    const timers = new Set()
    t.mock.method(global, 'setInterval', fn => { timers.add(fn); return fn })
    t.mock.method(global, 'clearInterval', fn => timers.delete(fn))
    t.mock.method(console, 'warn', () => {})
    global.wx = {
      getAccountInfoSync: () => ({ miniProgram: { envVersion } }),
      onError: cb => listeners.add(cb), offError: cb => listeners.delete(cb),
      getStorageInfoSync: () => ({ keys: [...disk.keys()] }),
      setStorageSync: (k, v) => disk.set(k, v), getStorageSync: k => disk.get(k),
      removeStorageSync: k => disk.delete(k)
    }
    const session = createSessionStore({ storage: wx })
    session.applySnapshot({ user_id: 8 })
    global.getApp = () => ({ getSession: () => session })
    t.after(() => { probe.detach(page); [global.wx, global.getApp] = previous })
    const enabled = envVersion === 'develop' || envVersion === 'trial'
    probe.attach(page)
    methods._skyDiag.call(page)
    page.setData({ missing: undefined })
    assert.deepEqual([timers.size, listeners.size, disk.has('sky-diag')],
      enabled ? [2, 1, true] : [0, 0, false])
    session.clearSession()
    page.setData({ afterExit: undefined })
    assert.equal(disk.has('sky-diag'), false)
    probe.detach(page)
    assert.equal(timers.size + listeners.size, 0)
  })
}
