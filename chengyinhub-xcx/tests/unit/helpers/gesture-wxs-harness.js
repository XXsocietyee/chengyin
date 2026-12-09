// qx-u1:在 Node 里跑 utils/wxs/gesture.wxs —— 给它一个假的视图层(ownerInstance / ComponentDescriptor),
// 记录 setStyle / addClass / callMethod,让单测按真实触摸序列驱动、断言面板最后去了哪。
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const WXS = path.resolve(__dirname, '../../../utils/wxs/gesture.wxs')

function loadWxs(mutate) {
  let src = fs.readFileSync(WXS, 'utf8')
  if (mutate) {
    const next = mutate(src)
    if (next === src) throw new Error('负控没有真的改到 WXS 源码 —— 注入点写错了')
    src = next
  }
  const module = { exports: {} }
  // WXS 运行时只有这些全局;不给 Date / require,写错了这里会直接抛。时间只能走 WXS 的 getDate(),由 clock 控制
  vm.runInNewContext(src, { module, Math, String, Number, parseFloat, getDate: () => new Date(clock.now) }, { filename: WXS })
  return module.exports
}

// sheet-spring:假时钟。WXS 里的弹簧按 getDate() 算 dt,单测逐帧推进它
const clock = { now: 1000000 }

function makeEl({ width = 390, height = 600, rect = null, dataset = {} } = {}) {
  return {
    dataset,
    getDataset() { return this.dataset },
    style: {},
    classes: new Set(),
    styles: [],
    setStyle(s) { this.style = Object.assign({}, s); this.styles.push(this.style) },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    getBoundingClientRect() { return rect ? Object.assign({ width, height }, rect) : { width, height } },
  }
}

function makeOwner(map, { raf = true } = {}) {
  const state = {}
  const calls = []
  const frames = []
  const owner = {
    calls,
    frames,
    getState() { return state },
    selectComponent(sel) { return map[sel] || null },
    callMethod(name, detail) { calls.push({ name, detail }) },
  }
  if (raf) owner.requestAnimationFrame = (cb) => { frames.push(cb) }
  return owner
}

/* 逐帧推进:每帧先把时钟拨 stepMs,再跑这一帧排进来的回调;返回实际跑了几帧(没有待跑的帧就停) */
function runFrames(owner, { stepMs = 16, max = 600, onFrame } = {}) {
  let n = 0
  while (owner.frames.length && n < max) {
    clock.now += stepMs
    const batch = owner.frames.splice(0)
    for (const cb of batch) cb(clock.now)
    n++
    if (onFrame) onFrame(n)
  }
  return n
}

const SHEET_DS = { panel: '.sh__panel', root: '.sh', dragcls: 'sh--dragging', off: false, blocked: false, rm: false, wh: 800 }

/* 驱动一次纵向拖拽:steps 是每一帧的位移增量(px),stepMs 每帧耗时 */
function sheetDrag(gs, owner, { steps, stepMs = 16, ds = {}, y0 = 300 }) {
  const dataset = Object.assign({}, SHEET_DS, ds)
  let t = 1000
  let y = y0
  const ev = () => ({ currentTarget: { dataset }, touches: [{ clientX: 100, clientY: y }], timeStamp: t })
  gs.sheetStart(ev(), owner)
  for (const dy of steps) { y += dy; t += stepMs; gs.sheetMove(ev(), owner) }
  gs.sheetEnd({ currentTarget: { dataset }, touches: [], timeStamp: t }, owner)
}

/* 驱动一次横向侧滑 */
function edgeDrag(gs, owner, layer, { steps, stepMs = 16, x0 = 10, dyPerStep = 0, ds = {} }) {
  const dataset = Object.assign({ close: 'close', rm: false, glayer: '1' }, ds)
  let t = 1000
  let x = x0
  let y = 400
  const ev = () => ({ currentTarget: { dataset }, target: { dataset }, instance: layer, touches: [{ clientX: x, clientY: y }], timeStamp: t })
  gs.edgeStart(ev(), owner)
  for (const dx of steps) { x += dx; y += dyPerStep; t += stepMs; gs.edgeMove(ev(), owner) }
  gs.edgeEnd({ currentTarget: { dataset }, instance: layer, touches: [], timeStamp: t }, owner)
}

const offsetOf = (style) => {
  const m = /translate3d\(0,(-?[\d.]+)(px|%),0\)/.exec(style.transform || '')
  return m ? (m[2] === '%' ? m[1] + '%' : Number(m[1])) : null
}

module.exports = { loadWxs, makeEl, makeOwner, runFrames, clock, sheetDrag, edgeDrag, offsetOf, WXS }
