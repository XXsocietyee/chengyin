// 弹层高度跟内容走(业主 2026-12-05)—— utils/wxs/fit.wxs 的量测、位移与弹簧。
//
// 在 Node 里直接跑 WXS(假视图层 + 可控时钟 + 手动推帧),钉的是**每一帧面板看起来在哪**:
//   · 内容变高 / 变矮:第一帧就接在旧高度上(没有「先跳到新高度」的一帧),单调滑到新高度,到位后行内样式清干净
//   · 底部按钮区不在位移名单里;变矮时盒子先钉在旧高度(裁切不动),到位同一帧撤钉
//   · 滑到一半改目标:从当前位置接着走,不回起点、不跳
//   · 居中弹窗:宿主反向移一半,上下沿对称
//   · 减动效 / 退场中 / 关闭本能力:一个样式都不写
//   · 只写 transform / opacity / 一次性 min-height;源码里没有 height 过渡、没有关键帧
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const WXS = path.join(ROOT, 'utils/wxs/fit.wxs')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function loadFit(clock, mutate) {
  let src = fs.readFileSync(WXS, 'utf8')
  if (mutate) {
    const next = mutate(src)
    if (next === src) throw new Error('负控没有真的改到 WXS 源码 —— 注入点写错了')
    src = next
  }
  const module = { exports: {} }
  // WXS 运行时没有 Date / require:时间只能走 getDate()
  vm.runInNewContext(src, { module, Math, String, Number, parseFloat, getDate: () => ({ getTime: () => clock.t }) }, { filename: WXS })
  return module.exports
}

function el(height) {
  return {
    height,
    style: {},
    writes: [],
    classes: new Set(),
    dataset: {},
    setStyle(s) { Object.assign(this.style, s); this.writes.push(Object.assign({}, s)) },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    getDataset() { return this.dataset },
    // 真实布局:min-height 钉住时盒高不低于它
    getBoundingClientRect() {
      const pin = parseFloat(this.style['min-height']) || 0
      return { width: 390, height: Math.max(this.height, pin) }
    },
  }
}

function rig({ height = 300, mode = 'bottom', ds = {} } = {}) {
  const clock = { t: 1000 }
  const host = el(height)
  // 名单里的 .gone 是没渲染的节点(如没传 title 的头部):选不到就跳过
  host.dataset = Object.assign({ fit: true, rm: false, off: false, fithost: '.host', fitroot: '.root', fitcls: 'is-fitting', fitrise: '.r0,.gone,.r1,.r2', fitmode: mode }, ds)
  const root = el(0)
  const rise = [el(0), el(0), el(0)]
  const frames = []
  const state = {}
  const owner = {
    getState: () => state,
    selectComponent: (sel) => ({ '.host': host, '.root': root, '.r0': rise[0], '.r1': rise[1], '.r2': rise[2] })[sel] || null,
    requestAnimationFrame: (fn) => { frames.push(fn) },
  }
  const fit = loadFit(clock)
  /* 推一帧(16ms):返回这一帧结束时「看起来的高度」= 盒高 − 上沿组位移 */
  const step = (ms = 16) => {
    const fn = frames.shift()
    if (!fn) return null
    clock.t += ms
    fn()
    return visible()
  }
  const offset = () => {
    const m = /translate3d\(0,(-?[\d.]+)px,0\)/.exec(rise[0].style.transform || '')
    return m ? Number(m[1]) : 0
  }
  const visible = () => host.getBoundingClientRect().height - offset()
  const run = (max = 200) => { const seen = []; for (let i = 0; i < max && frames.length; i++) seen.push(step()); return seen }
  return { clock, host, root, rise, frames, owner, fit, step, run, offset, visible, state }
}

test('弹簧:刚度 260 / 阻尼 26 —— 过冲不超过 2.5%,0.6s 内停稳', () => {
  const { fit } = rig()
  let x = 0; let v = 0; let peak = 0; let stoppedAt = null
  for (let i = 1; i <= 90; i++) {
    const s = fit.springStep(x, v, 100, 1 / 60, 260, 26); x = s.x; v = s.v
    peak = Math.max(peak, x)
    if (stoppedAt === null && fit.settled(x, v, 100)) stoppedAt = i / 60
  }
  assert.ok(peak > 100 && peak <= 102.5, `过冲 ${(peak - 100).toFixed(2)}% 应在 (0, 2.5%]`)
  assert.ok(stoppedAt !== null && stoppedAt <= 0.6, `停稳用时 ${stoppedAt}s 应 ≤ 0.6s`)
})

test('几何:变高不钉、变矮钉在旧高度,居中宿主反向移一半', () => {
  const { fit } = rig()
  assert.deepEqual({ ...fit.frame(500, 320, false, 0) }, { box: 500, pin: false, rise: 180, host: 0 })
  assert.deepEqual({ ...fit.frame(300, 460.4, false, 500) }, { box: 500, pin: true, rise: 39.6, host: 0 })
  assert.deepEqual({ ...fit.frame(500, 300, true, 0) }, { box: 500, pin: false, rise: 200, host: -100 })
  // 过冲高过自然高:盒子跟着垫高(只升不降),上沿真的越过去再回来,不会被面板自己的裁切削平
  assert.deepEqual({ ...fit.frame(500, 502.4, false, 0) }, { box: 503, pin: true, rise: 0.6, host: 0 })
  assert.deepEqual({ ...fit.frame(500, 500.9, false, 503) }, { box: 503, pin: true, rise: 2.1, host: 0 })
})

test('变高 300 → 500:第一帧接在旧高度上,单调滑到新高度,到位后样式清干净', () => {
  const r = rig({ height: 300 })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 500                       // 宿主换了内容,布局一步到位
  const first = r.step()
  assert.ok(first >= 300 && first < 312, `第一帧看起来的高度 ${first} 必须接在旧高度 300 上(不是 500)`)
  assert.ok(r.root.classes.has('is-fitting'), '起跑的同一帧挂上滑动态类')
  const seen = [first, ...r.run()]
  const reach = seen.findIndex((h) => h >= 500)
  for (let i = 1; i <= reach; i++) assert.ok(seen[i] >= seen[i - 1] - 0.11, `第 ${i} 帧不能往回走:${seen[i - 1]} → ${seen[i]}`)
  assert.ok(Math.max(...seen) <= 500 + 200 * 0.025, `过冲 ${Math.max(...seen) - 500}px 不超过行程的 2.5%`)
  assert.equal(r.visible(), 500)
  assert.equal(r.root.classes.has('is-fitting'), false, '到位后摘掉滑动态类')
  r.rise.forEach((x) => assert.equal(x.style.transform, '', '到位后撤掉行内位移'))
  assert.ok(r.host.writes.every((w) => !('transform' in w)), '底部弹层全程不写面板自己的 transform(那归拖拽管)')
  assert.ok(r.host.writes.length <= 4, `变高时布局只在过冲垫高与撤钉时动,不逐帧改:实际 ${r.host.writes.length} 次`)
  assert.equal(r.host.style['min-height'], '')
  assert.equal(r.frames.length, 0, '盯完就停,不留常驻的逐帧回调')
})

test('变矮 500 → 300:盒子先钉在旧高度,上沿往下滑到位,同一帧撤钉', () => {
  const r = rig({ height: 500 })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 300
  const first = r.step()
  assert.ok(first <= 500 && first > 488, `第一帧看起来的高度 ${first} 必须接在旧高度 500 上`)
  assert.equal(r.host.style['min-height'], '500px', '变矮时盒子钉在旧高度,面板自身的裁切不动')
  const seen = [first, ...r.run()]
  const reach = seen.findIndex((h) => h <= 300)
  for (let i = 1; i <= reach; i++) assert.ok(seen[i] <= seen[i - 1] + 0.11, `第 ${i} 帧不能往回走`)
  assert.ok(Math.min(...seen) >= 300 - 200 * 0.025, '下探不超过行程的 2.5%')
  const pins = r.host.writes.filter((w) => w['min-height'])
  assert.ok(pins.every((w) => w['min-height'] === '500px'), '钉子全程是同一个值:滑动途中不逐帧改布局')
  assert.equal(r.visible(), 300)
  assert.equal(r.host.style['min-height'], '', '到位后撤钉')
  r.rise.forEach((x) => assert.equal(x.style.transform, ''))
})

test('滑到一半改目标:从当前位置接着走,不回起点也不跳', () => {
  const r = rig({ height: 300 })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 600
  let last = null
  for (let i = 0; i < 8; i++) last = r.step()
  assert.ok(last > 330 && last < 590, `8 帧后应在半路,实际 ${last}`)
  r.fit.arm(2, 1, r.owner, r.host)          // 又点了一个页签
  r.host.height = 380
  const next = r.step()
  assert.ok(Math.abs(next - last) < 30, `改目标那一帧 ${last} → ${next} 不能跳(速度连续)`)
  const seen = r.run()
  assert.equal(r.visible(), 380)
  assert.ok(Math.max(next, ...seen) < 600, '不会先冲到旧目标再回来')
})

test('宿主晚几帧才换内容也接得住;一直不变就安静退出', () => {
  const r = rig({ height: 300 })
  r.fit.arm(1, 0, r.owner, r.host)
  for (let i = 0; i < 5; i++) assert.equal(r.step(), 300)
  r.host.height = 420
  const first = r.step()
  assert.ok(first < 312, '晚到的变化同样从旧高度起跑')
  r.run()
  assert.equal(r.visible(), 420)

  const idle = rig({ height: 300 })
  idle.fit.arm(1, 0, idle.owner, idle.host)
  idle.run()
  assert.equal(idle.frames.length, 0)
  assert.equal(idle.rise[0].writes.length, 0, '高度没变:一个样式都不写')
  assert.equal(idle.root.classes.size, 0)
})

test('居中弹窗:宿主上移半个差值、上沿组下移一个差值 —— 上下沿对称张合', () => {
  const r = rig({ height: 200, mode: 'center' })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 400
  r.step()
  const rise = r.offset()
  const m = /translate3d\(0,(-?[\d.]+)px,0\)/.exec(r.host.style.transform)
  assert.ok(m, '居中模式要写宿主位移')
  assert.ok(Math.abs(Number(m[1]) + rise / 2) < 0.11, `宿主位移 ${m[1]} 应为上沿组位移 ${rise} 的负一半`)
  r.run()
  assert.equal(r.host.style.transform, '')
  assert.equal(r.host.style['min-height'], '')
})

test('减动效 / 退场中 / 关闭本能力 / 正在拖拽:不起跑;滑到一半遇上则立刻落定', () => {
  for (const ds of [{ rm: true }, { off: true }, { fit: false }]) {
    const r = rig({ height: 300, ds })
    r.fit.arm(1, 0, r.owner, r.host)
    r.host.height = 500
    r.run()
    assert.equal(r.rise[0].writes.length, 0, JSON.stringify(ds) + ' 下不该写任何位移')
    assert.equal(r.frames.length, 0)
  }
  const drag = rig({ height: 300 })
  drag.state.sd = { on: true }
  drag.fit.arm(1, 0, drag.owner, drag.host)
  assert.equal(drag.frames.length, 0, '拖拽中不起盯')

  const r = rig({ height: 500 })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 300
  r.step(); r.step()
  r.host.dataset.off = true                 // 滑到一半被关掉
  r.step()
  assert.equal(r.host.style['min-height'], '', '退场时撤钉')
  assert.equal(r.rise[0].style.transform, '')
  assert.equal(r.root.classes.has('is-fitting'), false)
  assert.equal(r.frames.length, 0)
})

test('content-key:首次挂载不算变化,之后每变一次起盯一次', () => {
  const r = rig({ height: 300 })
  r.fit.key('loading', undefined, r.owner, r.host)
  assert.equal(r.frames.length, 0, '挂载那一下不起盯')
  r.fit.key('ready', 'loading', r.owner, r.host)
  r.host.height = 440
  r.run()
  assert.equal(r.visible(), 440)
  assert.ok(r.rise[0].writes.length > 2)
})

test('弹层卸载后逐帧回调自己停', () => {
  const r = rig({ height: 300 })
  r.fit.arm(1, 0, r.owner, r.host)
  r.host.height = 500
  r.step()
  r.owner.selectComponent = () => null
  r.step()
  assert.equal(r.frames.length, 0)
})

/* ——— 内容换场(cy-pane) ——— */
function paneRig(ds = {}) {
  const clock = { t: 1000 }
  const pane = el(0)
  pane.dataset = Object.assign({ rm: false, dist: 28 }, ds)
  const frames = []
  const state = {}
  const owner = {
    getState: () => state,
    selectComponent: (sel) => (sel === '.pn' ? pane : null),
    requestAnimationFrame: (fn) => { frames.push(fn) },
  }
  const fit = loadFit(clock)
  const run = () => { for (let i = 0; i < 200 && frames.length; i++) { clock.t += 16; frames.shift()() } }
  return { pane, frames, owner, fit, run }
}
const paneX = (pane) => Number((/translate3d\((-?[\d.]+)px,0,0\)/.exec(pane.style.transform || '') || [0, 0])[1])

test('内容换场:往后的页签从右侧进、往前从左侧进;起点透明,结束后样式清干净', () => {
  const next = paneRig()
  next.fit.paneCmd('1:1', '', next.owner, next.pane)
  assert.equal(paneX(next.pane), 28)
  assert.equal(next.pane.style.opacity, '0')
  next.run()
  assert.deepEqual({ ...next.pane.style }, { transform: '', opacity: '', transition: '' })
  const xs = next.pane.writes.map((w) => Number((/translate3d\((-?[\d.]+)px/.exec(w.transform || '') || [0, 0])[1]))
  assert.ok(Math.min(...xs) > -1, '回弹不超过 1px,文字不来回晃')

  const prev = paneRig()
  prev.fit.paneCmd('1:-1', '', prev.owner, prev.pane)
  assert.equal(paneX(prev.pane), -28)
})

test('内容换场 · 减动效:不位移,只做 150ms 淡入', () => {
  const r = paneRig({ rm: true })
  r.fit.paneCmd('1:1', '', r.owner, r.pane)
  assert.equal(r.pane.style.transform, '')
  assert.equal(r.pane.style.opacity, '0')
  r.run()
  assert.equal(r.pane.style.opacity, '1')
  assert.equal(r.pane.style.transition, 'opacity 150ms linear')
  assert.ok(r.pane.writes.every((w) => !/translate/.test(w.transform || '')), '减动效下全程没有位移')
})

/* ——— 静态:只用 transform / opacity ——— */
test('WXS 只写 transform / opacity / 一次性 min-height,没有 height 过渡', () => {
  const src = fs.readFileSync(WXS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const keys = new Set()
  const re = /setStyle\(\{([^}]*)\}\)/g
  let m
  // 只取「键:」—— 值里的逗号 / 冒号(translate3d(0,…)) 不算
  while ((m = re.exec(src))) (m[1].match(/(?:^|,)\s*'?([a-z-]+)'?\s*:/g) || []).forEach((k) => keys.add(k.replace(/[^a-z-]/g, '')))
  // visibility:分页时把相邻页显出来(2026-12-05 sheet-card),不触发布局
  assert.deepEqual([...keys].sort(), ['min-height', 'opacity', 'transform', 'transition', 'visibility'])
  const transitions = src.match(/transition: '[^']*'/g) || []
  transitions.forEach((t) => assert.match(t, /^transition: '(|none|opacity )/, `行内过渡只许 none / opacity:${t}`))
})

test('组件样式:滑动态规则里没有 transition / animation / 关键帧', () => {
  for (const [file, marker] of [['components/cy/sheet/index.wxss', '.sh__shell {'], ['components/cy/modal/index.wxss', '.mo { --mo-fit-bg']]) {
    const css = read(file)
    const at = css.indexOf(marker)
    assert.ok(at > 0, file + ' 缺高度跟内容走的样式段')
    const block = css.slice(at).replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(block, /transition|animation|@keyframes/, file + ' 的滑动态只许静态声明')
  }
  assert.doesNotMatch(read('components/cy/pane/index.wxss').replace(/\/\*[\s\S]*?\*\//g, ''), /transition|animation|@keyframes/)
})

test('负控:把「接在旧高度上」拆掉(起跑时直接从新高度算),变高用例必须判红', () => {
  const clock = { t: 1000 }
  const broken = loadFit(clock, (s) => s.replace('f.to = nat; begin(ins, f);', 'f.to = nat; f.h = nat; begin(ins, f);'))
  const r = rig({ height: 300 })
  broken.arm(1, 0, r.owner, r.host)
  r.host.height = 500
  clock.t += 16
  r.frames.shift()()
  assert.equal(r.visible(), 500, '拆掉之后第一帧就是新高度 —— 正是业主说的「跳」;上面的用例钉的就是这一帧')
})
