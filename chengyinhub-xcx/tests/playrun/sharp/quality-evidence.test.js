'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const source = require('node:fs').readFileSync(require.resolve('../../../utils/canvas-scale.js'), 'utf8')

// 每次单独装载，模拟新进程。forget 只忘设备，不是进程边界。
function boot(device = {}, step, day = 'today') {
  const calls = [], store = { cy_canvas_step: step, cy_canvas_day: day }
  const wx = {
    getWindowInfo() { calls.push('window'); return device },
    getDeviceInfo() { calls.push('device'); return device },
    getStorageSync(key) { calls.push(key); return store[key] },
    setStorageSync(key, value) { calls.push([key, value]); store[key] = value }
  }
  const box = { module: {}, wx, Date: class { toDateString() { return 'today' } } }
  vm.runInNewContext(source, box)
  const api = box.module.exports
  const check = (scale, top, lowered = false, tight = false) => {
    const count = calls.length
    const snapshot = api.qualityEvidence()
    if (scale === null) assert.equal(snapshot, null)
    else assert.deepEqual({ ...snapshot }, { scale, top, lowered, tight })
    assert.equal(calls.length, count)
  }
  return { api, calls, check, wx }
}

test('读快照不初始化、不触发微信调用，修改返回值不影响下一次', () => {
  const { api, calls, check } = boot({ pixelRatio: 3 })
  const fresh = api.qualityEvidence()
  assert.deepEqual({ ...fresh }, { fresh: true })
  fresh.fresh = false
  assert.deepEqual({ ...api.qualityEvidence() }, { fresh: true })
  assert.deepEqual(calls, [])
  assert.equal(api.moveScale(390, 2000), 4096 / 2000)
  const first = api.qualityEvidence()
  first.lowered = true
  first.scale = 1
  check(3, 3)
  assert.notEqual(first, api.qualityEvidence())
  assert.deepEqual(calls, ['window', 'device', 'cy_canvas_step'])
})

test('首次读设备之前忘掉或收到告警，均不能再报全新', () => {
  for (const actions of [['forget'], ['tight'], ['tight', 'forget']]) {
    const { api, calls, check } = boot({ pixelRatio: 3 })
    for (const action of actions) {
      api[action]()
      check(null)
    }
    assert.deepEqual(calls, [])
    api.stillScale()
    const low = actions.at(-1) === 'tight'
    check(low ? 2 : 3, 3, low, actions.includes('tight'))
    api.forget()
    check(null)
  }
})

test('初始化中重入读快照始终未知，像素比抛错后也不能报全新', () => {
  for (const fail of [false, true]) {
    const seen = []
    const { api, calls, check } = boot({
      get pixelRatio() {
        seen.push(api.qualityEvidence())
        if (fail) throw Error('不可用')
        return 3
      },
      get memorySize() {
        seen.push(api.qualityEvidence())
        return 8192
      }
    })
    assert.equal(api.moveScale(), fail ? 2 : 3)
    assert.deepEqual(seen, [null, null])
    assert.deepEqual(calls, ['window', 'device', 'cy_canvas_step'])
    if (fail) check(null)
    else check(3, 3)
    api.forget()
    check(null)
  }
})

test('设备或存储在初始化中抛错：按原规则画，但不能签收', () => {
  for (const [fail, scale] of [['window', 2], ['device', 2.4], ['cy_canvas_step', 3], ['cy_canvas_day', 2.4]]) {
    const { api, check, wx } = boot({ pixelRatio: 3 }, 2)
    const seen = []
    const query = (key, value) => {
      seen.push([key, api.qualityEvidence()])
      if (key === fail) throw Error('读取失败')
      return value
    }
    wx.getWindowInfo = () => query('window', { pixelRatio: 3 })
    wx.getDeviceInfo = () => query('device', { memorySize: 8192 })
    wx.getStorageSync = key => query(key, key === 'cy_canvas_step' ? 2 : 'today')
    assert.equal(api.moveScale(), scale)
    assert.ok(seen.some(([key]) => key === fail))
    assert.ok(seen.every(([, snapshot]) => snapshot === null))
    check(null)
  }
})

test('初始只计实际落档：同日保留、隔日试升、低内存、设备本身的上限', () => {
  for (const [pixelRatio, memorySize, step, day, scale, top, lowered] of [
    [4, 8192, 2, 'today', 2.4, 3, true],
    [3, 8192, 2, 'past', 3, 3, false],
    [3, 8192, 3, 'past', 2.4, 3, true],
    [2.4, 8192, 2, 'today', 2.4, 2.4, false],
    [2.5, 3599, 1, 'today', 2, 2.5, true],
    [2.5, 3600, 1, 'today', 2.5, 2.5, false],
    [1.5, 2800, 3, 'today', 1.5, 1.5, false]
  ]) {
    const { api, check } = boot({ pixelRatio, memorySize }, step, day)
    api.stillScale()
    check(scale, top, lowered)
    assert.equal(api.moveScale(), scale)
  }
})

test('慢帧降到底再回原档：回调内已记录，回升和忘掉设备都不抹掉', () => {
  const { api, calls, check } = boot({ pixelRatio: 3 })
  const seen = []
  const p = api.pace(() => { check(api.moveScale(), 3, true); seen.push(api.moveScale()) })
  for (let i = 0; i < 55; i++) p.frame(i * 33)
  check(3, 3)
  for (let i = 55; i < 168; i++) p.frame(i * 33)
  assert.deepEqual(seen, [2.4, 2, 3])
  assert.deepEqual(calls, ['window', 'device', 'cy_canvas_step'])
  check(3, 3, true)
  api.forget()
  check(null)
  api.texScale()
  check(3, 3, true)
})

test('低于或等于下一档的设备没有实际降档；告警本身独立保留', () => {
  for (const pixelRatio of [1.5, 2, 2.4]) {
    const { api, check } = boot({ pixelRatio })
    const p = api.pace(() => assert.fail('不应重设大小'))
    for (let i = 0; i < 112; i++) p.frame(i * 33)
    check(pixelRatio, pixelRatio)
    api.tight()
    check(Math.min(pixelRatio, 2), pixelRatio, pixelRatio > 2, true)
  }
})

test('初始化前后收到告警：不提前读设备，忘掉后重新初始化仍有两项历史', () => {
  for (const early of [true, false]) {
    const { api, calls, check } = boot({ pixelRatio: 3 })
    if (!early) api.moveScale()
    api.tight()
    if (early) {
      check(null)
      assert.deepEqual(calls, [])
      api.moveScale()
    }
    check(2, 3, true, true)
    api.forget()
    check(null)
    api.moveScale()
    check(3, 3, true, true)
  }
})

test('缺失、不可用或被隐式转换的像素比不能签收，非法档位也不能', () => {
  for (const pixelRatio of [undefined, null, 0, -1, NaN, Infinity, '3', true]) {
    const device = { pixelRatio }
    const { api, check } = boot(device)
    assert.equal(api.moveScale(), Math.min(Number(pixelRatio) || 2, 3))
    check(null)
    api.forget()
    device.pixelRatio = 3
    api.moveScale()
    check(null)
  }
  const missing = boot({ get pixelRatio() { throw Error('不可用') } })
  assert.equal(missing.api.moveScale(), 2)
  missing.check(null)
  const bad = boot({ pixelRatio: 3 }, 1.5)
  assert.ok(Number.isNaN(bad.api.moveScale()))
  bad.check(null)
})
