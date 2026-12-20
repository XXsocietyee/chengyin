// sky-d(Skyline 第二轮,2026-12-20):pages/play 闭包里的每个 .wxs,在「假 WebView」与「假 Skyline」两种视图层上
// 用同一组输入跑一遍,Skyline 上多出来的异常 / NaN 样式就是 Skyline 缺陷。
// 依据(官方「WXS 响应事件」ComponentDescriptor 表,developers.weixin.qq.com/miniprogram/dev/framework/view/interactive-animation.html):
//   getBoundingClientRect —— webview 同步返回;skyline「此调用无法同步返回,会以回调形式异步返回」;
//   selectComponent / setStyle / requestAnimationFrame / getState / callMethod 两边都有。
// Skyline 概览(framework/runtime/skyline/introduction.html):WXS 移到 AppService,「询问页面信息等接口会变为异步」。
// 所以假 Skyline 的 getBoundingClientRect / getComputedStyle 同步一律返回 undefined,矩形只在下一拍从回调给。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { execFileSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '../..')
const RECT = { left: 20, top: 120, width: 300, height: 420, right: 320, bottom: 540, x: 20, y: 120 }

function closureWxs() {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/skyline-inventory.js'), '--json'], { cwd: ROOT, maxBuffer: 64 << 20 })
  return JSON.parse(String(out)).files.wxs
}

function loadWxs(rel, clock, cache = {}) {
  if (cache[rel]) return cache[rel]
  const abs = path.join(ROOT, rel)
  const module = { exports: {} }
  cache[rel] = module.exports
  const sandbox = {
    module, Math, String, Number, parseFloat, parseInt, isNaN, JSON, console: { log() {} },
    getDate: (a) => (a === undefined ? new Date(clock.now) : new Date(a)),
    getRegExp: (p, f) => new RegExp(p, f),
    require: (p) => loadWxs(path.posix.normalize(path.posix.join(path.posix.dirname(rel), p)), clock, cache),
  }
  vm.runInNewContext(fs.readFileSync(abs, 'utf8'), sandbox, { filename: abs })
  cache[rel] = module.exports
  return module.exports
}

/** 假视图层。sky = true:量布局只走回调(下一拍),同步返回 undefined。 */
function makeWorld(sky, ds) {
  const clock = { now: 1000000 }
  const frames = []
  const later = []
  const bad = []
  const nodes = {}
  function check(where, v) {
    const s = typeof v === 'string' ? v : JSON.stringify(v)
    if (/NaN|undefined|Infinity/.test(s)) bad.push(where + ' ' + s)
  }
  function el(name) {
    const e = {
      name, state: {}, classes: new Set(), dataset: Object.assign({}, ds),
      getDataset() { return this.dataset },
      getState() { return this.state },
      setStyle(s) { check(name + '.setStyle', s) },
      addClass(c) { this.classes.add(c) }, removeClass(c) { this.classes.delete(c) }, hasClass(c) { return this.classes.has(c) },
      getBoundingClientRect(cb) {
        if (!sky) return Object.assign({}, RECT)
        if (typeof cb === 'function') later.push(() => cb(Object.assign({}, RECT)))
        return undefined
      },
      getComputedStyle() { return sky ? undefined : { height: '420px', width: '300px', 'max-height': '640px', 'border-radius': '12px' } },
      selectComponent(sel) { return node(sel) },
      selectAllComponents(sel) { return [node(sel + '#0'), node(sel + '#1'), node(sel + '#2')] },
      requestAnimationFrame(cb) { frames.push(cb) },
      setTimeout(cb) { frames.push(cb); return frames.length },
      clearTimeout() {},
      callMethod(n, d) { check(name + '.callMethod:' + n, d || {}) },
      triggerEvent(n, d) { check(name + '.triggerEvent:' + n, d || {}) },
    }
    return e
  }
  function node(sel) { return nodes[sel] || (nodes[sel] = el(sel)) }
  const owner = el('owner')
  const inst = el('inst')
  function pump(n = 240) {
    for (let i = 0; i < n && (frames.length || later.length); i++) {
      clock.now += 16
      later.splice(0).forEach((f) => f())
      frames.splice(0).forEach((f) => f(clock.now))
    }
  }
  return { clock, owner, inst, bad, pump }
}

const DS = {
  panel: '.sh__panel', root: '.sh', mask: '.sh__mask', dragcls: 'sh--dragging', host: '.cy-tabs', mode: 'center', anchor: '.t',
  fithost: '.sh__panel', fitroot: '.sh', fitcls: 'sh--fit', fitrise: '.sh__rise', fitmode: 'center',
  spring: 1, wh: 800, wf: 390, ms: 1, rad: 12, rm: 0, star: 1, k: 1, loop: 0, tx: -4, ty: -4, z: 0.5, p: 1, u: 'u', origin: 1,
  big: 0, sx: 0, sy: 0, level: 'half', levels: 'half,full', grow: 1, pager: '.pg', n: 3, i: 0,
}
const VALUES = ['open|0|10,20,80,44', 'close|0', 1, 2, '1:1', '0.3,0.2', 'star', 'xmas', true, '', { on: 1, step: 40, op: 300, tr: 400, rm: 0 }, { on: 0 }]

function touch(x, y) { return { clientX: x, clientY: y, pageX: x, pageY: y, x, y } }
function evt(w, x, y, t) {
  const tt = touch(x, y)
  return { instance: w.inst, currentTarget: { dataset: w.inst.dataset }, target: { dataset: w.inst.dataset },
    touches: [tt], changedTouches: [tt], timeStamp: t, detail: { scrollTop: y, scrollHeight: 4000, x, y, value: 50 } }
}

/** 同一套输入:先按事件形状(起手 → 拖 → 松手),再按属性观察者形状。每一步各自 try,记下异常信息。 */
function drive(mod, w) {
  const errors = []
  const fns = Object.keys(mod).filter((k) => typeof mod[k] === 'function')
  const rank = (k) => (/start|down|begin|arm/i.test(k) ? 0 : /move|scroll/i.test(k) ? 1 : /end|up|cancel/i.test(k) ? 2 : 3)
  const ordered = fns.slice().sort((a, b) => rank(a) - rank(b))
  const step = (label, f) => { try { f() } catch (e) { errors.push(label + ': ' + (e && e.message)) } w.pump() }
  let t = 1000
  for (const k of ordered) {
    const r = rank(k)
    if (r === 1) for (let i = 1; i <= 5; i++) { t += 16; const y = 300 + i * 30; step(k + '#move' + i, () => mod[k](evt(w, 100 + i * 12, y, t), w.owner)) }
    else { t += 16; step(k + '#evt', () => mod[k](evt(w, 100, 300, t), w.owner)) }
  }
  for (const k of fns) {
    let ov
    for (const nv of VALUES) { step(k + '#obs(' + nv + ')', () => mod[k](nv, ov, w.owner, w.inst)); ov = nv }
  }
  return errors
}

test('sky-d:play 闭包里的每个 .wxs,Skyline(量布局只给回调)上不比 WebView 多出异常或 NaN 样式', () => {
  const files = closureWxs()
  assert.ok(files.length >= 15, '扫描器应找到 play 闭包里的 wxs:' + files.length)
  const regressions = []
  for (const rel of files) {
    const run = (sky) => {
      const w = makeWorld(sky, Object.assign({}, DS, { sky: sky ? 1 : 0 }))
      const mod = loadWxs(rel, w.clock)
      const errors = drive(mod, w)
      return { errors, bad: w.bad }
    }
    const web = run(false)
    const sky = run(true)
    const onlySky = (a, b) => b.filter((x) => !a.includes(x))
    const e = onlySky(web.errors, sky.errors)
    const b = [...new Set(onlySky(web.bad, sky.bad))]
    if (e.length || b.length) regressions.push(rel + '\n  ' + e.concat(b).slice(0, 8).join('\n  '))
  }
  assert.deepEqual(regressions, [], 'Skyline 才有的问题:\n' + regressions.join('\n'))
})

/* ——— 三处 Skyline 修复的定向用例(假 Skyline:同步 undefined,矩形下一拍从回调给) ——— */
function skyEl(rect, dataset = {}) {
  const pending = []
  return {
    pending, dataset, state: {}, styles: [], classes: new Set(),
    getDataset() { return this.dataset }, getState() { return this.state },
    setStyle(s) { this.styles.push(s) }, addClass(c) { this.classes.add(c) }, removeClass(c) { this.classes.delete(c) },
    getBoundingClientRect(cb) { if (typeof cb === 'function') pending.push(() => cb(Object.assign({}, rect))); return undefined },
    flush() { pending.splice(0).forEach((f) => f()) },
  }
}

test('sky-d:翻卡纪念卡在 Skyline 上拖动不再抛错,第二拍起按回调量到的卡片矩形算指下位置', () => {
  const clock = { now: 1000 }
  const card = loadWxs('pages/playkit/components/chapter-flip/card.wxs', clock, {})
  const inst = skyEl({ left: 100, top: 200, width: 200, height: 300 })
  const owner = { getState: () => inst.state, callMethod() {}, requestAnimationFrame() {}, selectComponent: () => inst }
  const ev = (x, y) => ({ instance: inst, currentTarget: { dataset: {} }, touches: [{ clientX: x, clientY: y }] })
  card.start(ev(150, 260), owner)
  assert.doesNotThrow(() => card.move(ev(160, 260), owner))
  assert.equal(inst.state.mx, 0.5, '头一拍没有矩形:按指下居中')
  inst.flush()
  card.move(ev(150, 350), owner)
  assert.equal(inst.state.mx, 0.25, '(150 - 100) / 200')
  assert.equal(inst.state.my, 0.5, '(350 - 200) / 300')
})

test('sky-d:章末溶解在 Skyline 上等矩形回来再按屏上顺序错开淡出;期间值被清掉就作废', () => {
  const clock = { now: 1000 }
  const cd = loadWxs('pages/play/utils/wxs/chapter-dissolve.wxs', clock, {})
  const host = skyEl({ top: 0, height: 800 })
  const lo = skyEl({ top: 500, height: 40 }), hi = skyEl({ top: 100, height: 40 }), off = skyEl({ top: 1200, height: 40 })
  const frames = []
  const owner = { selectComponent: () => host, selectAllComponents: (s) => (s === '.chfull__para' ? [lo, hi, off] : []), requestAnimationFrame: (f) => frames.push(f) }
  const nv = { on: 1, step: 40, op: 300, tr: 400, rm: 0 }
  cd.lift(nv, null, owner)
  assert.equal(hi.styles.length + lo.styles.length, 0, '矩形没回来前不动')
  ;[host, lo, hi, off].forEach((e) => e.flush())
  assert.match(hi.styles[0].transition, /opacity 300ms 0ms/, '屏上靠上的先走')
  assert.match(lo.styles[0].transition, /opacity 300ms 40ms/, '下一行晚 step')
  assert.equal(off.styles.length, 0, '屏外的不动')
  frames.splice(0).forEach((f) => f())
  assert.equal(hi.styles[1].opacity, 0)

  const late = skyEl({ top: 100, height: 40 })
  const owner2 = { selectComponent: () => host, selectAllComponents: (s) => (s === '.chfull__para' ? [late] : []), requestAnimationFrame: (f) => frames.push(f) }
  cd.lift(nv, null, owner2)
  cd.lift(null, nv, owner2)   // 新一章已铺好,值清空
  ;[host, late].forEach((e) => e.flush())
  assert.ok(!late.styles.some((x) => x.transition), '作废:迟到的矩形不再把新一章淡出')
})

test('sky-d:页签指示条在 Skyline 上下一帧就按回调量到的矩形落位,不再空转 30 帧退回旧样式', () => {
  const clock = { now: 1000 }
  const cache = {}
  const ind = loadWxs('components/cy/tabs/indicator.wxs', clock, cache)
  const els = {
    '.cy-tabs': skyEl({ left: 0, width: 300 }),
    '.cy-tabs__item--on': skyEl({ left: 100, width: 60 }),
    '.cy-tabs__root': skyEl({}),
  }
  const bar = skyEl({ left: 0, width: 20 }, { host: '.cy-tabs', root: '.cy-tabs__root', mode: 'center' })
  const frames = []
  const owner = { selectComponent: (s) => els[s] || null, requestAnimationFrame: (f) => frames.push(f) }
  ind.onChange('1', '0', owner, bar)
  let n = 0
  while (frames.length && n < 40) { n++; frames.splice(0).forEach((f) => f()); Object.values(els).concat(bar).forEach((e) => e.flush()) }
  assert.ok(n <= 4, '几帧内落位,而不是重试满 30 帧:' + n)
  assert.ok(els['.cy-tabs__root'].classes.has('cy-tabs--travel-on'), '落位成功才挂 travel-on')
  const last = bar.styles[bar.styles.length - 1]
  assert.equal(last.transform, 'translateX(120.00px) scaleX(1.0000)', '中心对准选中项:100 + 60/2 - 20/2')
})
