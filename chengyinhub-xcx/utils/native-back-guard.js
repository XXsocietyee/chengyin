'use strict'

const LEAVE_SETTLE_MS = 60
// 每页只允许一个 page-container。游玩页换收件人，其他页等原守卫退完再挂。
const isSkyline = vm => vm.renderer === 'skyline'

const PCD = { beforeleave: () => console.info('[page-container] beforeleave'), afterleave: () => console.info('[page-container] afterleave'), back: () => console.info('[page-container] back') }
let pcdOn = null
function diag(tag) {
  if (pcdOn === null) { try { pcdOn = wx.getAccountInfoSync().miniProgram.envVersion !== 'release' } catch (_) { pcdOn = false } }
  if (pcdOn && PCD[tag]) PCD[tag]()
}
const SUSPEND_MS = 800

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
    if (isSkyline(vm) && pageKey(vm) === key) {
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

// 同优先级后登记的在上。
const prio = (vm) => Number(vm.data && vm.data.priority) || 0
function register(vm) {
  if (isSkyline(vm) && !vm._nbgTargets) {
    if (vm._nbgDead) return
    const host = hosts.get(pageKey(vm))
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

let leaving = 0
function unregister(vm) {
  const host = isSkyline(vm) && hosts.get(pageKey(vm))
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

// 安卓左缘横拖可能触发原生返回，松手后短暂忽略。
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
  if (!vm._nbgWanted) return          // 程序收起
  vm._nbgWanted = false
  const fromDrag = dragging || Date.now() < dragUntil
  if (vm._nbgTargets) return leaveHost(vm, fromDrag)
  setTimeout(() => {
    if (stack.indexOf(vm) < 0 || vm._nbgDead) return
    if (fromDrag) { diag('drag'); setGuard(vm, false, () => setTimeout(() => { if (stack.indexOf(vm) >= 0) sync() }, 0)); return }
    // 离页等 show 再挂。
    if (vm._nbgPageHidden || pageDepth() > vm._nbgDepth) { setGuard(vm, false); return }
    setGuard(vm, false, () => {
      diag('back')
      if (typeof vm._onNativeBack === 'function') vm._onNativeBack()
      // 宿主可能拒绝关闭。
      setTimeout(() => { if (stack.indexOf(vm) >= 0) sync() }, 0)
    })
  }, LEAVE_SETTLE_MS)
}

function onBeforeLeave(vm) {
  if (!isSkyline(vm)) return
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

function withNativeBackGuard(definition, onBack) {
  const def = Object.assign({}, definition)
  def.properties = Object.assign({
    backGuard: { type: Boolean, value: true },
  }, def.properties)
  def.data = Object.assign({}, def.data, { _backGuard: false })
  def.observers = Object.assign({}, def.observers, {
    'show, backGuard'(show, enabled) {
      if (show && enabled) register(this)
      else if (stack.includes(this) || this.data._backGuard ||
        (isSkyline(this) && hosts.get(pageKey(this))?._nbgTargets.has(this))) unregister(this)
    },
  })
  const lifetimes = Object.assign({}, def.lifetimes)
  lifetimes.attached = chain(lifetimes.attached, function () {
    this._nbgDead = false
    if (isSkyline(this)) {
      pageKey(this)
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
