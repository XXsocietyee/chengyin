'use strict'
const __zhView = require('../helpers/i18n-zh-view.js') // 2026-12-09 中英双语:按中文词典还原模板再断言
// 队伍邀请码胶囊(pages/team/detail):节拍是不碰 wx 的纯逻辑(pages/team/utils/invite-pill.js),
// 页面只按节拍换类名。这里用假时钟把三拍、收起、复制、离页、退队各走一遍,再静态钉住出现条件与动效写法。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const invitePill = require('../../pages/team/utils/invite-pill.js')
const PAGE_PATH = require.resolve('../../pages/team/detail/index.js')

function fakeClock() {
  let now = 0, seq = 0
  const queue = new Map()
  return {
    setTimeout(fn, ms) { const id = ++seq; queue.set(id, { fn, at: now + ms }); return id },
    clearTimeout(id) { queue.delete(id) },
    tick(ms) {
      const end = now + ms
      for (;;) {
        const due = [...queue.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        queue.delete(due[0]); now = due[1].at; due[1].fn()
      }
      now = end
    },
    size() { return queue.size },
  }
}

test('展开三拍:0 / 180 / 380ms,减弱动态直接落到第三拍', () => {
  assert.deepEqual(invitePill.openPlan(false).map((b) => [b.ph, b.at]), [[1, 0], [2, 180], [3, 380]])
  assert.deepEqual(invitePill.openPlan(true).map((b) => [b.ph, b.at]), [[3, 0]])
  assert.equal(invitePill.COPIED_MS, 2200)
  invitePill.openPlan(false)[0].ph = 9
  assert.equal(invitePill.OPEN_BEATS[0].ph, 1, 'openPlan 不能把共享节拍表交出去被改')
})

test('节拍令牌:next() 之后旧定时器既被清掉,也不会迟到执行', () => {
  const clock = fakeClock()
  const run = invitePill.createBeatRunner(clock)
  const fired = []
  run.later(() => fired.push('a'), 100)
  run.later(() => fired.push('b'), 200)
  clock.tick(150)
  run.next()
  assert.equal(run.pending(), 0)
  assert.equal(clock.size(), 0)
  clock.tick(500)
  assert.deepEqual(fired, ['a'])
  // 即便宿主的 clearTimeout 失效,令牌也拦得住迟到的回调
  const leaky = invitePill.createBeatRunner({ setTimeout: clock.setTimeout, clearTimeout() {} })
  leaky.later(() => fired.push('late'), 50)
  leaky.next()
  clock.tick(100)
  assert.deepEqual(fired, ['a'])
})

// 同 p2-team-l08-120-124 的 boot:真 require 页面,桩掉 app / wx
function boot({ reduced = false, clipboard = 'ok' } = {}) {
  let definition
  const clip = []
  const toasts = []
  global.getApp = () => ({
    globalData: { authorization: 'session', statusBarHeight: 20, navBarHeight: 44 },
    getUserID: () => '71', getAuthorization: () => 'session', getUserRole: () => '', getUserType: () => 1,
    getRequestErrorMessage: (res, fallback) => (res && res.msg) || fallback,
    sendRequest() {},
  })
  global.wx = {
    getStorageSync: (key) => (key === 'play_reduced_motion' ? reduced : ''),
    setStorageSync() {}, removeStorageSync() {}, navigateBack() {}, redirectTo() {}, stopPullDownRefresh() {},
    showToast: (o) => toasts.push(o.title),
    setClipboardData(o) {
      if (clipboard === 'ok') { clip.push(o.data); if (o.success) o.success() } else if (o.fail) o.fail({})
    },
  }
  global.getCurrentPages = () => []
  global.Page = (page) => { definition = page }
  delete require.cache[PAGE_PATH]
  require(PAGE_PATH)
  const page = Object.assign({}, definition)
  page.data = JSON.parse(JSON.stringify(definition.data))
  page.setData = function (patch) { Object.assign(this.data, patch) }
  page.setData({ team: { id: 12, status: 0, inviteCode: 'AB2XYZ' }, joined: true })
  const clock = fakeClock()
  page._invitePillBeats = invitePill.createBeatRunner(clock)
  page._invitePillCopyBeats = invitePill.createBeatRunner(clock)
  return { page, clock, clip, toasts }
}

test('点胶囊:第一拍立刻上,180ms 第二拍,380ms 第三拍;已展开再点不重播', () => {
  const { page, clock } = boot()
  page.openInvitePill()
  assert.equal(page.data.invitePh, 1)
  assert.equal(page.data.inviteReduced, false)
  clock.tick(179); assert.equal(page.data.invitePh, 1)
  clock.tick(1); assert.equal(page.data.invitePh, 2)
  clock.tick(200); assert.equal(page.data.invitePh, 3)
  page.openInvitePill()
  assert.equal(page.data.invitePh, 3)
})

test('不该邀请的人点不开:非成员 / 不在招募 / 码被清空', () => {
  for (const patch of [{ joined: false }, { team: { id: 12, status: 1, inviteCode: 'AB2XYZ' } }, { team: { id: 12, status: 0, inviteCode: '' } }]) {
    const { page, clock } = boot()
    page.setData(patch)
    page.openInvitePill()
    clock.tick(1000)
    assert.equal(page.data.invitePh, 0, JSON.stringify(patch))
  }
})

test('第二拍之前收起:直接回 0,排着的拍不会再把它掀开', () => {
  const { page, clock } = boot()
  page.openInvitePill()
  clock.tick(100)
  page.foldInvitePill()
  assert.equal(page.data.invitePh, 0)
  clock.tick(1000)
  assert.equal(page.data.invitePh, 0)
})

test('减弱动态:不走三拍,直接第三拍且挂上减弱类', () => {
  const { page, clock } = boot({ reduced: true })
  page.openInvitePill()
  assert.equal(page.data.invitePh, 3)
  assert.equal(page.data.inviteReduced, true)
  assert.equal(clock.size(), 0, '减弱动态不该排定时器')
})

test('复制:写进剪贴板后翻成已复制,2.2s 回来;再复制重新计时;收起立刻复位;不补 toast', () => {
  const { page, clock, clip, toasts } = boot()
  page.copyInvitePill()
  assert.deepEqual(clip, [], '合着的时候不复制')
  page.openInvitePill(); clock.tick(400)
  page.copyInvitePill()
  assert.deepEqual(clip, ['AB2XYZ'])
  assert.equal(page.data.inviteCopied, true)
  clock.tick(2000)
  page.copyInvitePill()
  clock.tick(2199); assert.equal(page.data.inviteCopied, true, '第二次复制要从头计时')
  clock.tick(1); assert.equal(page.data.inviteCopied, false)
  page.copyInvitePill()
  page.foldInvitePill()
  assert.equal(page.data.inviteCopied, false)
  clock.tick(5000)
  assert.equal(page.data.inviteCopied, false)
  assert.deepEqual(toasts, [])
})

test('复制失败不谎报已复制', () => {
  const { page, clock } = boot({ clipboard: 'fail' })
  page.openInvitePill(); clock.tick(400)
  page.copyInvitePill()
  assert.equal(page.data.inviteCopied, false)
})

test('离页落到终态、卸载清掉定时器、退队 / 换人清码时胶囊一起复位', () => {
  const hide = boot()
  hide.page.openInvitePill(); hide.clock.tick(100)
  hide.page.onHide()
  assert.equal(hide.page.data.invitePh, 3, '离页时展开到一半直接落定,回来不接着播半截')
  assert.equal(hide.clock.size(), 0)

  const gone = boot()
  gone.page.openInvitePill()
  let writes = 0
  const set = gone.page.setData
  gone.page.setData = function (p) { writes += 1; set.call(this, p) }
  gone.page.onUnload()
  const before = writes
  gone.clock.tick(1000)
  assert.equal(writes, before, '卸载后迟到的拍不再 setData')
  assert.equal(gone.clock.size(), 0)

  const left = boot()
  left.page.openInvitePill(); left.clock.tick(400)
  left.page._clearMembership()
  assert.equal(left.page.data.team.inviteCode, '')
  assert.equal(left.page.data.invitePh, 0)
  assert.equal(left.clock.size(), 0)
})

test('结构:出现条件跟着可邀请判定走;三处可点都有按压态与读屏语义;邀请队友与分享卡原样', () => {
  const wxml = __zhView('pages/team/detail/index.wxml')
  const start = wxml.indexOf('<view wx:if="{{joined && team.status == 0 && team.inviteCode}}" class="ivp ')
  assert.ok(start > 0, '胶囊必须只在 在队 + 招募中 + 有码 时渲染')
  const block = wxml.slice(start, wxml.indexOf('<view class="team-actions cy-fade-in" wx:if="{{team.status == 0}}">'))
  assert.ok(block.length > 100 && block.length < 3000, '胶囊块应紧挨在「邀请队友」那一行之前')
  const taps = [...block.matchAll(/<view[^>]*bindtap="(\w+)"[^>]*>/g)]
  assert.deepEqual(taps.map((m) => m[1]), ['foldInvitePill', 'copyInvitePill', 'openInvitePill'])
  for (const m of taps) {
    assert.match(m[0], /hover-class="cy-pressed"/)
    assert.match(m[0], /hover-stay-time="80"/)
    assert.match(m[0], /aria-role="button"/)
    assert.match(m[0], /aria-label="/)
  }
  assert.match(wxml, /<view class="team-action primary" bindtap="openInvite" aria-role="button" aria-label="邀请队友" hover-class="cy-pressed" hover-stay-time="80">邀请队友<\/view>/)
  assert.match(wxml, /<cy-share-card show="\{\{inviteShow\}\}" card="\{\{inviteCard\}\}" bind:close="closeInvite" \/>/)
})

test('动效写法:不加 @keyframes、不过渡布局属性、不用 linear()、颜色走 token、减弱动态有兜底', () => {
  const css = read('pages/team/detail/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  const ivp = css.slice(css.indexOf('.ivp {'), css.indexOf('.team-report { transition'))
  assert.ok(ivp.length > 500, '胶囊样式没找到')
  assert.doesNotMatch(ivp, /@keyframes|linear\(/)
  const allowed = new Set(['transform', 'opacity', 'filter', 'background-color', 'color'])
  for (const m of ivp.matchAll(/transition\s*:\s*([^;}]+)/g)) {
    for (const seg of m[1].split(/,(?![^(]*\))/)) {
      assert.ok(allowed.has(seg.trim().split(/\s+/)[0]), '过渡了非合成属性:' + seg.trim())
    }
  }
  assert.doesNotMatch(ivp, /(?:^|[;{\s])(?:color|background(?:-color)?|border)\s*:[^;]*(?:#[0-9a-fA-F]{3,8}|rgba?\()/, '硬编码颜色')
  assert.match(ivp, /\.ivp\.ivp--reduced[^{]*\{[^}]*transform: none !important/)
})

test('pages/play/circle 不再有胶囊(圈层页是退役壳,只做跳转)', () => {
  assert.doesNotMatch(read('pages/play/circle/index.wxml'), /ivp/)
  assert.equal(fs.existsSync(path.join(ROOT, 'pages/play/utils/invite-pill.js')), false)
})
