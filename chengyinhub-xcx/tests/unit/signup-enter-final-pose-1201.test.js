'use strict'
// A-04(12-01 验收):票夹入场动画途中第二路票单回来、下标重排后,动画结束时当前那张票必须落在卡堆中间,
// 不能停在「从下面升上来」的起步位(3.5s 截图里票卡压在「开始游戏」下面)。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('../helpers/ui-sandbox-vm.js')

const FILE = path.resolve(__dirname, '../../subpackageMember/signup/index.js')

function setPath(target, dotted, value) {
  const parts = dotted.replace(/\[(\d+)\]/g, '.$1').split('.')
  let cursor = target
  for (let i = 0; i < parts.length - 1; i += 1) cursor = cursor[parts[i]] || (cursor[parts[i]] = {})
  cursor[parts.at(-1)] = value
}

function loadDeckPage() {
  const timers = []
  const app = {
    getImgUrl: name => name,
    getPageSize: () => 10,
    getTotalPage: () => 1,
    getRequestErrorMessage: (r, f) => f,
    getUserID: () => '1001',
    sendRequest() {},
  }
  const context = {
    getApp: () => app,
    Page(config) { context.config = config },
    setTimeout(fn, ms) { timers.push({ fn, ms, done: false }); return timers.length },
    clearTimeout() {},
    wx: { showToast() {}, navigateTo() {}, getStorageSync() { return false } },
    console,
  }
  vm.createContext(context)
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), context, { filename: 'subpackageMember/signup/index.js' })
  const page = Object.assign({}, context.config)
  page.data = JSON.parse(JSON.stringify(context.config.data))
  page.setData = (patch) => Object.entries(patch).forEach(([k, v]) => setPath(page.data, k, v))
  page._cw = 200
  // 依次跑到期的计时器(含回调里新挂的)
  page.flush = () => {
    for (let guard = 0; guard < 20; guard += 1) {
      const next = timers.filter(t => !t.done).sort((a, b) => a.ms - b.ms)[0]
      if (!next) return
      next.done = true
      next.fn()
    }
  }
  return page
}

const centered = pose => /translate3d\(0px,0px,0px\)/.test(pose) && /opacity: 1/.test(pose) && !/560px/.test(pose)

test('入场途中当前票下标变了:动画结束当前票居中,其余票不压在它上面', () => {
  const page = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a' }]
  page.data.currentSwiperTicket = 0
  page._playEnter(false)
  assert.match(page.data.deckPoses[0], /translate\(0px,560px\)/, '起步位在下面')
  // 第二路票单回来:排序后原票落到下标 2
  page.data.ticketList = [{ wKey: 't1' }, { wKey: 't2' }, { wKey: 'a' }]
  page.data.currentSwiperTicket = 2
  page.flush()
  assert.equal(page._entering, false)
  assert.equal(page.data.deckPoses.length, 3)
  assert.ok(centered(page.data.deckPoses[2]), '当前票居中:' + page.data.deckPoses[2])
  assert.match(page.data.deckPoses[0], /opacity: 0/)
  assert.match(page.data.deckPoses[1], /opacity: 0/)
})

test('首次进页(从未清过计时器)入场计时器照常落地,不被代际判定丢掉', () => {
  const page = loadDeckPage()
  assert.equal(page._deckGen, undefined)
  page.data.ticketList = [{ wKey: 'a' }]
  page.data.currentSwiperTicket = 0
  page._playEnter(false)
  page.flush()
  assert.equal(page.data.deckStill, false, '卡堆过渡放开')
  assert.ok(centered(page.data.deckPoses[0]), '票卡不停在起步位:' + page.data.deckPoses[0])
})

test('无重排的正常入场:终态当前票居中', () => {
  const page = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a' }, { wKey: 'b' }]
  page.data.currentSwiperTicket = 0
  page._playEnter(false)
  page.flush()
  assert.ok(centered(page.data.deckPoses[0]))
  assert.match(page.data.deckPoses[1], /opacity: 0/)
})
