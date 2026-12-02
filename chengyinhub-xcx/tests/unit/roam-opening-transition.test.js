const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const PAGE_MODULE = '../../pages/roam/index.js'
const settle = () => new Promise(resolve => setImmediate(resolve))
const ROOT = path.resolve(__dirname, '../..')

function loadRoamPage() {
  let definition
  const previous = { Page: global.Page, getApp: global.getApp, getCurrentPages: global.getCurrentPages, wx: global.wx }
  try {
    global.Page = config => { definition = config }
    // 2026-09-16 C-06:GO 前会判登录态并补一次登录,桩里必须有会话,否则永远停在 intro。
    global.getApp = () => ({ globalData: {}, getUserID: () => '9' })
    global.getCurrentPages = () => []
    global.wx = { getStorageSync: () => undefined }
    delete require.cache[require.resolve(PAGE_MODULE)]
    require(PAGE_MODULE)
  } finally {
    global.Page = previous.Page
    global.getApp = previous.getApp
    global.getCurrentPages = previous.getCurrentPages
    global.wx = previous.wx
  }
  const page = Object.assign({}, definition, { data: JSON.parse(JSON.stringify(definition.data)) })
  page.setData = function (patch, done) {
    Object.assign(this.data, patch)
    if (done) done()
  }
  return page
}

function startWithLocation({ reducedMotion = false } = {}) {
  const page = loadRoamPage()
  const previous = { getApp: global.getApp, wx: global.wx, setTimeout: global.setTimeout }
  const timers = []
  global.setTimeout = (fn, delay) => {
    const timer = { fn, delay }
    timers.push(timer)
    return timer
  }
  global.getApp = () => ({ sendRequest(options) { if (options.url === '/api/compliance/consents/latest') options.success({ code: 200, data: null }); else if (options.fail) options.fail({}); },
    globalData: {},
    getUserID: () => '9',
    recordConsent: () => Promise.resolve(),
  })
  global.wx = {
    getStorageSync: () => undefined,
    showModal: options => options.success({ confirm: true }),
    getLocation(options) {
      options.success({ latitude: 31.2304, longitude: 121.4737 })
      if (options.complete) options.complete()
    },
  }
  page.data.reducedMotion = reducedMotion
  page.markRoamIntroSeen = () => {}
  page._disposeFogRenderer = () => { page._fogLifecycleGen = (page._fogLifecycleGen || 0) + 1 }
  page._initWorld = () => {}
  page._syncPlayHeader = () => {}
  page._scheduleFootprintHint = () => {}
  page._syncGoal = () => {}
  page._mapLoadWatch = () => {}
  page._animateZoom = function () { this._animateZoomCalled = true }
  page._npc = null

  return {
    page,
    timers,
    restore() {
      global.getApp = previous.getApp
      global.wx = previous.wx
      global.setTimeout = previous.setTimeout
    },
  }
}

test('2026-12-02 点击 GO 明确同意且定位成功后直接进入漫游地图，不再播放 4.2s 入场动画', async () => {
  const h = startWithLocation()
  try {
    h.page.goStart()
    await settle()
    assert.equal(h.page.data.screen, 'map', '定位成功后应直接进入真实漫游地图')
    assert.equal(h.page.data.mapScale, 17, '直接落到步行缩放层级，不再停在远景开场')
    assert.equal(h.timers.find(timer => timer.delay === 4200), undefined, '不应再安排 4.2s 开场动画定时器')
  } finally {
    h.restore()
  }
})

test('减少动态效果时同样直接进入漫游地图，不阻塞在开场层', async () => {
  const h = startWithLocation({ reducedMotion: true })
  try {
    h.page.goStart()
    await settle()
    assert.equal(h.page.data.screen, 'map')
    assert.equal(h.timers.find(timer => timer.delay === 220), undefined)
  } finally {
    h.restore()
  }
})

test('roam WXML 已移除入场动画层与飘动装饰云块', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/roam/index.wxml'), 'utf8')
  assert.doesNotMatch(wxml, /class="roam-opening"/)
  assert.doesNotMatch(wxml, /class="roam-clouds/)
})

test('继续旧记录不把恢复时刻冒充原始开始时间', async () => {
  const h = startWithLocation()
  try {
    h.page.data.unfinishedRoam = true
    h.page.goStart()
    await settle(); await settle()
    assert.equal(h.page.data.screen, 'map')
    assert.equal(h.page._roamStartedAt || 0, 0)
  } finally { h.restore() }
})
