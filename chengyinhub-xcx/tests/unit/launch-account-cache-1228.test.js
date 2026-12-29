'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createSessionStore } = require('../../utils/session/session-store')
const { clearStorageForLogout } = require('../../utils/roam-player-memory')
const cache = require('../../pages/play/utils/station-cache')
const timing = require('../../utils/first-open')

for (const action of ['退出', '注销', '换号']) test(action + '清理站图文件、索引和首进计时，旧观察器不再记时', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const previous = [global.wx, global.getApp]
  t.after(() => { [global.wx, global.getApp] = previous })
  const data = {}, disk = new Map(), files = new Set()
  const dir = '/local/cy-station-v1'
  const fs = {
    statSync() { return { size: 16 } }, mkdirSync() {},
    readdirSync(path) { assert.equal(path, dir); return Array.from(files) },
    copyFileSync(src, path) { files.add(path.slice(dir.length + 1)) },
    unlinkSync(path) { assert.ok(path.startsWith(dir + '/')); files.delete(path.slice(dir.length + 1)) }
  }
  let stopped = 0, observe
  global.wx = {
    env: { USER_DATA_PATH: '/local' }, getFileSystemManager: () => fs,
    getStorageInfoSync: () => ({ keys: [...disk.keys()] }),
    getStorageSync: k => disk.get(k), setStorageSync: (k, v) => disk.set(k, v), removeStorageSync: k => disk.delete(k),
    getAccountInfoSync: () => ({ miniProgram: { envVersion: 'trial' } }),
    getPerformance: () => ({ createObserver(fn) {
      observe = fn
      return { observe() {}, disconnect() { stopped++ } }
    } })
  }
  global.getApp = () => ({ globalData: data })
  const session = createSessionStore({ target: data, storage: wx })
  session.applySnapshot({ user_id: 8 })
  wx.setStorageSync('cy_first_open', true)
  timing.start('wallet')
  const page = { data: { topicId: 1 }, _runSessionScope: () => ({ memberId: 8 }) }
  cache.confirm(page, { img: {} }, 'v1')
  cache.save(page, 'key', 'temp')
  assert.ok(cache.lookup(page, 'key').src)
  files.add('1-2.png')
  files.add('keep.txt')
  session.applySnapshot({ user_id: '8' })
  assert.equal(files.size, 3)
  assert.equal(data.firstOpen.length, 1)
  const rows = data.firstOpen
  if (action === '退出') assert.ok(clearStorageForLogout(wx))
  if (action === '换号') session.applySnapshot({ user_id: 9 })
  else session.clearSession()
  observe({ getEntries: () => [{ name: 'firstRender', duration: 20 }] })
  assert.deepEqual([...files], ['keep.txt'])
  assert.equal(stopped, 1)
  assert.equal(rows.length, 1)
  assert.equal(data.firstOpen, undefined)
  assert.equal(data._firstClock, undefined)
  assert.equal(disk.has('cy_first_open'), false)
  assert.equal(disk.has('cy_station_crops_v1'), false)
})
