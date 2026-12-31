'use strict'

/**
 * 原生返回守卫(G-2,业主 2026-10-27 m694:「所有页面的弹窗:手机返回会直接退回一级页面」)
 *
 * 病:共享弹层(cy-sheet / cy-scene-sheet / cy-modal / cy-date-sheet / cy-publish-sheet)只拦了点遮罩和点 ✕,
 * 安卓物理返回与 iOS 侧滑直接把整页弹出去。
 * 做法与 #589 玩法预览、play hero 同一套:弹层开着时挂一个 0 尺寸、无遮罩的 page-container,
 * 返回手势被它吃掉后落到 afterleave,由弹层自己走「关闭/上一步」出口。
 * 在共享组件里实现一次 —— 凡用这些组件的页面不改一行就接入。
 *
 * 三条规矩:
 *   ① 一页同时只能有一个 page-container:模块级登记表只让**最上层**弹层挂守卫,
 *      叠层(脏数据确认盖在编辑弹层上)关一层退一层。
 *   ② 程序收起守卫(换顶 / 关闭 / 让路)也会触发 afterleave,靠 _nbgWanted 区分,不当成返回键。
 *   ③ 离页(navigateTo、选图)同样会让守卫 leave(见 merchant-decor-store-info-l04):
 *      afterleave 后等一拍,页面若已 hide 或页栈变深就不是返回键,回到页面(pageLifetimes.show)再挂。
 *
 * page-container 显示时 wx.navigateBack 会被它吃掉:宿主要在弹层仍开着时退页,先 releaseNativeBackGuards(cb)。
 * 页面自己已有 page-container 守卫并覆盖了某个弹层时,给那个弹层传 back-guard="{{false}}" 让位。
 */
const LEAVE_SETTLE_MS = 60

// Skyline 返回键无反应(真机 Q44):beforeleave 也接;开发版打固定标签
const PCD = { beforeleave: () => console.info('[page-container] beforeleave'), afterleave: () => console.info('[page-container] afterleave'), back: () => console.info('[page-container] back') }
let pcdOn = null
function diag(tag) {
  if (pcdOn === null) { try { pcdOn = wx.getAccountInfoSync().miniProgram.envVersion !== 'release' } catch (_) { pcdOn = false } }
  if (pcdOn && PCD[tag]) PCD[tag]()
}
const SUSPEND_MS = 800

// Skyline 游玩页只把总守卫放进原生栈。弹层在页内登记，切换时不碰 page-container。
const hosts = new Map()
function pageKey(vm) {
  if (vm._nbgPage != null) return vm._nbgPage
  if (vm.getPageId) {
    const id = vm.getPageId()
    if (id != null) return (vm._nbgPage = id)
  }
  const pages = typeof getCurrentPages === 'function' && getCurrentPages()
  return (vm._nbgPage = pages && pages[pages.length - 1])
}

// 对照包：总守卫可能晚于共享弹层挂载。组件首次挂载时记住所属页，避免换页后误判。
function withoutContainer(vm) {
  if (vm._nbgSkip != null) return vm._nbgSkip
  const pages = typeof getCurrentPages === 'function' && getCurrentPages()
  const play = vm.data.pageGuard || pages && pages[pages.length - 1]?.route === 'pages/play/index'
  return (vm._nbgSkip = !!play && wx.getDeviceInfo?.().platform === 'android')
}

function recipient(host) {
  let top
  for (const item of host._nbgTargets.values()) {
    if (!item.vm._nbgPageHidden && (!top || prio(item.vm) >= prio(top.vm))) top = item
  }
  return top
}

function attachHost(host) {
  const key = pageKey(host)
  hosts.set(key, host)
  host._nbgTargets = new Map()
  // sky 在 onLoad 才定，先亮的弹层也要让出自己的容器。
  for (const vm of stack.slice()) {
    if (vm.renderer === 'skyline' && pageKey(vm) === key) {
      unregister(vm)
      register(vm)
    }
  }
}

const stack = []          // 开着且启用守卫的弹层实例,后开的在后
let suspended = false
let suspendTimer = null

function pageDepth() {
  try { return getCurrentPages().length } catch (_) { return 0 }
}

function setGuard(vm, on, cb) {
  vm._nbgWanted = on
  if (vm._nbgDead || vm.data._backGuard === on) { if (cb) cb(); return }
  vm.setData({ _backGuard: on }, cb)
}

// 1.06 真机(安卓 vConsole 实录「<page-container>: Only one instance can exist」后整页点不动):
// 换顶先撤旧守卫,回执后再等一拍(z23)才挂新的
let syncSeq = 0
function sync() {
  const seq = ++syncSeq
  if (leaving) return
  const top = stack[stack.length - 1]
  const want = top && !suspended && !top._nbgPageHidden ? top : null
  const off = stack.filter((vm) => vm !== want && vm.data._backGuard)
  stack.forEach((vm) => { if (vm !== want) vm._nbgWanted = false })
  const arm = () => {
    if (seq !== syncSeq || !want || want._nbgPending || !stack.includes(want)) return
    if (want._nbgTargets && !want._nbgTargets.size) return
    setGuard(want, true)
  }
  if (!off.length) { arm(); return }
  let left = off.length
  off.forEach((vm) => setGuard(vm, false, () => { left -= 1; if (!left) setTimeout(arm, LEAVE_SETTLE_MS) }))
}

// z26:后挂 = 最上层只按登记先后;判定屏这类必须压在最上的层给 priority,晚亮起的整页/玩法守卫不再越过它
const prio = (vm) => Number(vm.data && vm.data.priority) || 0
function register(vm) {
  if (vm.renderer === 'skyline' && !vm._nbgTargets) {
    if (vm._nbgDead) return
    const host = hosts.get(pageKey(vm))
    if (withoutContainer(host || vm)) return
    if (host) {
      clearTimeout(host._nbgEmpty)
      if (host._nbgTargets.has(vm)) return
      host._nbgTargets.set(vm, { vm })
      if (host._nbgTargets.size === 1) register(host)
      return
    }
  }
  if (stack.indexOf(vm) < 0) {
    vm._nbgDepth = pageDepth()
    stack.push(vm)
    stack.sort((a, b) => prio(a) - prio(b))
  }
  sync()
}

// z24 撤顶也等退完
let leaving = 0
function unregister(vm) {
  const host = vm.renderer === 'skyline' && hosts.get(pageKey(vm))
  if (host && host._nbgTargets.delete(vm)) {
    // 同批更新可能先拆旧层、再挂新层。等这一次交接结束才认空。
    if (!host._nbgTargets.size) host._nbgEmpty = setTimeout(() => {
      if (!host._nbgDead && !host._nbgTargets.size) unregister(host)
    }, LEAVE_SETTLE_MS)
    return
  }
  const i = stack.indexOf(vm)
  if (i >= 0) stack.splice(i, 1)
  if (!vm.data._backGuard) { setGuard(vm, false); sync(); return }
  leaving += 1
  setGuard(vm, false, () => setTimeout(() => { leaving -= 1; sync() }, LEAVE_SETTLE_MS))
}

// 真机 z36 Q76:玩法里横拖(猜数字滑条)从屏幕左缘起手,安卓把它认成返回手势 → 守卫收到「返回」、玩法被关。
// 拖动中(及松手后一小段)落下的返回只当手势:不交给宿主,守卫照常挂回(page-container 官方:返回时离开的是容器,不是页面)
const DRAG_SETTLE_MS = 600
let dragging = false, dragUntil = 0
function holdBackWhileDragging(on) { dragging = !!on; if (!on) dragUntil = Date.now() + DRAG_SETTLE_MS }

// 一次返回绑定当时的登记项。收件人重开、换页或主动退页后，旧回调不再投递。
function leaveHost(host, fromDrag) {
  const target = recipient(host)
  const pending = host._nbgPending = {}
  setTimeout(() => {
    if (host._nbgPending !== pending) return
    if (pageDepth() > host._nbgDepth) host._nbgPageHidden = true
    setGuard(host, false, () => {
      if (host._nbgPending !== pending) return
      try {
        if (!fromDrag && !host._nbgPageHidden && target && target === recipient(host)) {
          diag('back')
          target.vm._onNativeBack()
        }
      } finally {
        setTimeout(() => {
          if (host._nbgPending !== pending) return
          host._nbgPending = null
          sync()
        }, 0)
      }
    })
  }, LEAVE_SETTLE_MS)
}

function onLeave(vm, via) {
  diag(via || 'afterleave')
  if (!vm._nbgWanted) return          // ② 程序收起
  vm._nbgWanted = false
  const fromDrag = dragging || Date.now() < dragUntil
  if (vm._nbgTargets) return leaveHost(vm, fromDrag)
  setTimeout(() => {
    if (stack.indexOf(vm) < 0 || vm._nbgDead) return
    if (fromDrag) { diag('drag'); setGuard(vm, false, () => setTimeout(() => { if (stack.indexOf(vm) >= 0) sync() }, 0)); return }
    // ③ 离页 / 选图:不是返回键。守卫记成已撤,页面回来时 show 再挂
    if (vm._nbgPageHidden || pageDepth() > vm._nbgDepth) { setGuard(vm, false); return }
    setGuard(vm, false, () => {
      diag('back')
      if (typeof vm._onNativeBack === 'function') vm._onNativeBack()
      // 宿主没关掉它(脏数据确认、表单不许关)⇒ 重新挂上,下一次返回仍先落在弹层上
      setTimeout(() => { if (stack.indexOf(vm) >= 0) sync() }, 0)
    })
  }, LEAVE_SETTLE_MS)
}

function onBeforeLeave(vm) {
  if (vm.renderer !== 'skyline') return
  onLeave(vm, 'beforeleave')
}

/** 弹层仍开着时要 navigateBack:先把守卫全撤下(渲染层生效后)再执行 cb。 */
function releaseNativeBackGuards(cb) {
  for (const host of hosts.values()) host._nbgPending = null
  suspended = true
  if (suspendTimer) clearTimeout(suspendTimer)
  suspendTimer = setTimeout(() => { suspendTimer = null; suspended = false; sync() }, SUSPEND_MS)
  const armed = stack.filter((vm) => vm.data._backGuard)
  if (!armed.length) { if (cb) cb(); return }
  let left = armed.length
  armed.forEach((vm) => setGuard(vm, false, () => { left -= 1; if (!left && cb) cb() }))
}

function chain(a, b) {
  if (!a) return b
  return function chained(...args) { a.apply(this, args); return b.apply(this, args) }
}

/**
 * 把守卫混进组件定义。onBack(this) = 返回键落下时的出口(关闭或上一步)。
 * 组件 wxml 里放:
 *   <page-container show="{{_backGuard}}" duration="{{0}}" overlay="{{false}}"
 *     custom-style="width:0;height:0;background:transparent;pointer-events:none" bind:afterleave="_onBackGuardLeave" />
 */
function withNativeBackGuard(definition, onBack) {
  const def = Object.assign({}, definition)
  // 组件应在自己的 properties 里显式声明 backGuard(属性契约门禁按源码静态核对);没声明时这里补上
  def.properties = Object.assign({
    backGuard: { type: Boolean, value: true },
  }, def.properties)
  def.data = Object.assign({}, def.data, { _backGuard: false })
  def.observers = Object.assign({}, def.observers, {
    'show, backGuard'(show, enabled) {
      if (show && enabled) register(this)
      else if (stack.includes(this) || this.data._backGuard ||
        (this.renderer === 'skyline' && hosts.get(pageKey(this))?._nbgTargets.has(this))) unregister(this)
    },
  })
  const lifetimes = Object.assign({}, def.lifetimes)
  lifetimes.attached = chain(lifetimes.attached, function () {
    this._nbgDead = false
    if (this.renderer === 'skyline') {
      pageKey(this)
      withoutContainer(this)
      if (this.data.pageGuard) return attachHost(this)
    }
    if (this.data.show && this.data.backGuard) register(this)
  })
  lifetimes.detached = chain(lifetimes.detached, function () {
    this._nbgDead = true
    if (this._nbgTargets) {
      clearTimeout(this._nbgEmpty)
      this._nbgPending = null
      this._nbgTargets.clear()
      if (hosts.get(pageKey(this)) === this) hosts.delete(pageKey(this))
    }
    unregister(this)
  })
  def.lifetimes = lifetimes
  const pageLifetimes = Object.assign({}, def.pageLifetimes)
  pageLifetimes.hide = chain(pageLifetimes.hide, function () { this._nbgPageHidden = true; this._nbgPending = null; sync() })
  pageLifetimes.show = chain(pageLifetimes.show, function () {
    if (!this._nbgPageHidden) return
    this._nbgPageHidden = false
    if (stack.indexOf(this) >= 0) { this._nbgDepth = pageDepth(); sync() }
  })
  def.pageLifetimes = pageLifetimes
  // 组件可以自己声明 _onBackGuardLeave(wxml 绑定的 handler 要能在组件源码里定位,见 action-ledger)
  def.methods = Object.assign({ _onBackGuardLeave() { onLeave(this) } }, def.methods, {
    _onNativeBack() { if (typeof onBack === 'function') onBack(this) },
  })
  return def
}

// 单测用
function _reset() {
  hosts.clear()
  stack.splice(0)
  leaving = 0
  suspended = false
  dragging = false; dragUntil = 0
  if (suspendTimer) { clearTimeout(suspendTimer); suspendTimer = null }
}

module.exports = { LEAVE_SETTLE_MS, onBackGuardLeave: (vm) => onLeave(vm), onBackGuardBefore: onBeforeLeave, withNativeBackGuard, releaseNativeBackGuards, holdBackWhileDragging, _stack: stack, _reset }
