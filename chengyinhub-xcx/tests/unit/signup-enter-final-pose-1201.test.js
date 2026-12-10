'use strict'
// A-04(12-01 验收):票夹入场动画途中第二路票单回来、下标重排后,动画结束时当前那张票必须落在卡堆中间,
// 不能停在「从下面升上来」的起步位(3.5s 截图里票卡压在「开始游戏」下面)。
//
// 2026-12-05 peek 卡带:位姿不再由页面 setData(deckPoses / _armDeck 计时器整套删除),由视图层 deck.wxs 跟着
// currentSwiperTicket|票数 落位 —— 重排后当前票居中这一条在 signup-peek-carousel.test.js 里直接驱动 WXS 断言。
// 本文件改钉页面这一侧:进场只发一条指令、不再挂计时器;首次左探只给一次;换票回调做原 onDeckEnd 那一套。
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

function loadDeckPage({ storage = {}, reduced = false } = {}) {
  const timers = []
  const vibrations = []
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
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length },
    clearTimeout() {},
    wx: {
      showToast() {}, navigateTo() {},
      getStorageSync(k) { return k === 'cy_reduce_motion' ? reduced : storage[k] },
      setStorageSync(k, v) { storage[k] = v },
      vibrateShort(o) { vibrations.push(o && o.type) },
    },
    console,
    require: (r) => { if (/(^|\/)i18n(\/member\w+)?$/.test(r)) return require(path.join(__dirname, '../..', /\/i18n\//.test(r) ? 'subpackageMember/i18n/' + r.split('/').pop() : 'utils/i18n')); throw new Error('unexpected require: ' + r) }, // mp-i18n:字典与运行时用真模块
  }
  vm.createContext(context)
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), context, { filename: 'subpackageMember/signup/index.js' })
  const page = Object.assign({}, context.config)
  page.data = JSON.parse(JSON.stringify(context.config.data))
  page.data.reduced = reduced
  page.setData = (patch) => Object.entries(patch).forEach(([k, v]) => setPath(page.data, k, v))
  return { page, timers, vibrations, storage }
}

test('进场只给视图层发一条 enter 指令,不再 setData 位姿、不挂计时器', () => {
  const { page, timers } = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a' }]
  page.data.currentSwiperTicket = 0
  page._playEnter(false)
  assert.match(page.data.deckCmd, /^enter,0,0,\d+$/, '一张票不左探')
  assert.equal(page.data.deckPoses, undefined)
  assert.equal(timers.length, 0)
  page._playArrive()
  assert.match(page.data.deckCmd, /^enter,1,0,\d+$/, '新票到账从右上落入')
})

test('首次 2 张以上:进场指令带左探,记进本地,只探一次', () => {
  const storage = {}
  const first = loadDeckPage({ storage })
  first.page.data.ticketList = [{ wKey: 'a' }, { wKey: 'b' }]
  first.page._playEnter(false)
  assert.match(first.page.data.deckCmd, /^enter,0,1,\d+$/)
  assert.ok(storage.wallet_peek_nudged)
  const again = loadDeckPage({ storage })
  again.page.data.ticketList = [{ wKey: 'a' }, { wKey: 'b' }]
  again.page._playEnter(false)
  assert.match(again.page.data.deckCmd, /^enter,0,0,\d+$/, '第二次打开不再探')
})

test('进场时只有一张、第二路票单回来凑够两张:那时再探一次', () => {
  const { page, storage } = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a' }]
  page._playEnter(false)
  assert.equal(storage.wallet_peek_nudged, undefined)
  page.data.ticketList = [{ wKey: 'a' }, { wKey: 'b' }]
  page._deckNudge()
  assert.match(page.data.deckCmd, /^nudge,,,\d+$/)
  const cmd = page.data.deckCmd
  page._deckNudge()
  assert.equal(page.data.deckCmd, cmd, '同一页只探一次')
})

test('减动效:不进场、不左探', () => {
  const { page, storage } = loadDeckPage({ reduced: true })
  page.data.ticketList = [{ wKey: 'a' }, { wKey: 'b' }]
  page._playEnter(false)
  page._deckNudge()
  assert.equal(page.data.deckCmd, '')
  assert.equal(storage.wallet_peek_nudged, undefined)
})

test('onDeckIndex:翻回正面、清入场码与续签计时、换背景、同步队伍、轻震一次;同一张 / 越界不动', () => {
  const { page, vibrations } = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a', wImg: 'a.jpg', kind: 'topic', ownerId: 1 }, { wKey: 'b', wImg: 'b.jpg', kind: 'topic', ownerId: 2 }]
  page.data.currentSwiperTicket = 0
  page.data.flipped = true
  page.data.qrState = 'ready'
  page.data.qrUrl = 'x'
  page._qrFor = '9'
  let cleared = 0
  const clear = page._clearQrTimer
  page._clearQrTimer = function () { cleared += 1; return clear.call(this) }
  page._myTeams = { '1:2': { id: 7, title: 't', joinedCount: 1, maxMembers: 4 } }
  page.onDeckIndex({ index: 1 })
  assert.equal(page.data.currentSwiperTicket, 1)
  assert.equal(page.data.flipped, false)
  assert.equal(page.data.qrState, 'idle')
  assert.equal(page.data.qrUrl, '')
  assert.equal(page._qrFor, '')
  assert.equal(cleared, 1)
  assert.equal(page.data.wbg[page.data.wbgOn], 'b.jpg')
  assert.equal(page.data.currentTeam.id, 7)
  assert.deepEqual(vibrations, ['light'])
  page.onDeckIndex({ index: 1 })
  page.onDeckIndex({ index: 5 })
  assert.equal(vibrations.length, 1)
})

test('点邻卡:发 go 指令交给视图层弹过去;刚换完票的那一下 tap 不翻面', () => {
  const { page } = loadDeckPage()
  page.data.ticketList = [{ wKey: 'a', id: 1 }, { wKey: 'b', id: 2 }, { wKey: 'c', id: 3 }]
  page.data.currentSwiperTicket = 0
  page.onCardTap({ currentTarget: { dataset: { index: 2 } } })
  assert.match(page.data.deckCmd, /^go,2,,\d+$/)
  assert.equal(page.data.flipped, false)
  page.onDeckIndex({ index: 2 })
  page.onCardTap({ currentTarget: { dataset: { index: 2 } } })
  assert.equal(page.data.flipped, false, '换票后 350ms 内的 tap 不算点')
  page._deckAt = 0
  page.onCardTap({ currentTarget: { dataset: { index: 2 } } })
  assert.equal(page.data.flipped, true)
})
