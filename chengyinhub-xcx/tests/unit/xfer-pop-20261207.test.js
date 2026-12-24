// xfer-20261207 POP 车道:弹层材质 / 长出收回 / 按下弹簧 / 游玩工具底部卡。
// 物理逐值比对原型 web/src/world/spring.js 与 stop.js 的公式(下面 oracle 段是原型源码的直译);
// WXS 在 vm 里跑(只给 WXS 运行时有的全局 + getDate),行为用假视图层驱动。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadWxs(rel, clock) {
  const src = read(rel)
  const module = { exports: {} }
  const getDate = () => ({ getTime: () => clock.t })
  vm.runInNewContext(src, { module, Math, String, Number, parseFloat, getDate }, { filename: rel })
  return module.exports
}

function makeEl(rect, dataset = {}) {
  const st = {}
  return {
    rect, dataset, style: {}, classes: new Set(), frames: [],
    getState() { return st },
    getDataset() { return this.dataset },
    setStyle(s) { this.style = Object.assign({}, s) },
    addClass(c) { this.classes.add(c) },
    removeClass(c) { this.classes.delete(c) },
    getBoundingClientRect() { const r = this.rect; return Object.assign({ right: r.left + r.width, bottom: r.top + r.height }, r) },
    requestAnimationFrame(fn) { this.frames.push(fn) },
  }
}
/* 跑完一个元素上排队的帧,每帧时钟前进 16ms */
function drain(el, clock, max = 2000) {
  let n = 0
  while (el.frames.length && n++ < max) { clock.t += 16; const fns = el.frames.splice(0); fns.forEach((f) => f()) }
  return n
}

/* ---------- oracle:原型 spring.js springStep(单步部分)与 spring2、stop.js spring ---------- */
function protoPressStep(s, n) {
  const dt = 1 / 240
  for (let i = 0; i < n; i++) { const ax = -s.k * (s.x - s.tx) - s.c * s.vx, ay = -s.k * 0.82 * (s.y - s.ty) - s.c * 0.9 * s.vy; s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt }
  return s
}
function protoSpring2Step(x, v, b, k, c, n) {
  const dt = 1 / 240
  for (let i = 0; i < n; i++) { v.x += (-k * (x.x - b.x) - c * v.x) * dt; v.y += (-k * 0.78 * (x.y - b.y) - c * 0.88 * v.y) * dt; x.x += v.x * dt; x.y += v.y * dt }
}

test('press.wxs:按下 / 松手弹簧与原型 springStep 逐值一致(k520 c30 按下,k300 c11 松手;横竖两根弹簧)', () => {
  const clock = { t: 0 }
  const P = loadWxs('utils/wxs/press.wxs', clock)
  assert.equal(P.K.PRESS_K, 520); assert.equal(P.K.PRESS_C, 30); assert.equal(P.K.RELEASE_K, 300); assert.equal(P.K.RELEASE_C, 11)
  assert.deepEqual(JSON.parse(JSON.stringify(P.pressTarget(120))), { tx: 0.93, ty: 0.9 })
  assert.deepEqual(JSON.parse(JSON.stringify(P.pressTarget(260))), { tx: 0.975, ty: 0.96 })
  for (const [k, c, tx, ty] of [[520, 30, 0.93, 0.9], [300, 11, 1, 1]]) {
    const a = { x: 1, y: 1, vx: 0, vy: 0, tx, ty, k, c }
    const b = Object.assign({}, a)
    if (tx === 1) { a.x = b.x = 0.93; a.y = b.y = 0.9 }
    for (const n of [1, 4, 24, 3, 9]) {
      P.step(a, n); protoPressStep(b, n)
      for (const key of ['x', 'y', 'vx', 'vy']) assert.ok(Math.abs(a[key] - b[key]) < 1e-12, `${key} 偏离原型`)
    }
  }
  // 子步数按真实经过时间:60fps 4 步,15fps 16 步,封顶 24
  assert.equal(P.steps(16.7), 4); assert.equal(P.steps(66), 16); assert.equal(P.steps(500), 24); assert.equal(P.steps(0), 4)
})

test('press.wxs:松手回弹会冲过原尺寸再落定(控件跟着手指越过自身尺寸)', () => {
  const clock = { t: 0 }
  const P = loadWxs('utils/wxs/press.wxs', clock)
  const s = { x: 0.93, y: 0.9, vx: 0, vy: 0, tx: 1, ty: 1, k: 300, c: 11 }
  let peak = 0
  for (let i = 0; i < 200; i++) { P.step(s, 4); peak = Math.max(peak, s.x, s.y) }
  assert.ok(peak > 1.01, `应冲过 1(峰值 ${peak})`)
  assert.ok(P.atRest(s), '最后落定')
})

test('press.wxs:整页委托按下点命中最里层控件,写 scale 不碰 transform;减少动态效果时不弹但仍交出起点', () => {
  const clock = { t: 1000 }
  const P = loadWxs('utils/wxs/press.wxs', clock)
  const outer = makeEl({ left: 0, top: 0, width: 390, height: 200 })
  const inner = makeEl({ left: 20, top: 20, width: 100, height: 44 })
  const calls = []
  const owner = { selectAllComponents: (sel) => { assert.match(sel, /\.drow/); assert.match(sel, /\.fx-story__act/); return [outer, inner] }, callMethod: (m, a) => calls.push([m, a]) }
  const root = makeEl({ left: 0, top: 0, width: 390, height: 844 }, { pressSel: 'play', pressOrigin: '1', pressRm: false })
  P.down({ instance: root, touches: [{ clientX: 40, clientY: 30 }] }, owner)
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), ['onPressOrigin', { left: 20, top: 20, width: 100, height: 44 }])
  assert.equal(outer.frames.length, 0)
  drain(inner, clock, 6)
  assert.match(inner.style.scale, /^0\.\d+ 0\.\d+$/)
  assert.equal(inner.style.transform, undefined, '只写单独的 scale 属性')
  P.up({ instance: root })
  drain(inner, clock)
  assert.equal(inner.style.scale, '', '落定后清掉内联 scale')

  const rmRoot = makeEl({ left: 0, top: 0, width: 390, height: 844 }, { pressSel: 'play', pressOrigin: '1', pressRm: true })
  const quiet = makeEl({ left: 20, top: 20, width: 100, height: 44 })
  const calls2 = []
  P.down({ instance: rmRoot, touches: [{ clientX: 40, clientY: 30 }] }, { selectAllComponents: () => [quiet], callMethod: (m, a) => calls2.push(m) })
  assert.deepEqual(calls2, ['onPressOrigin'])
  assert.equal(quiet.frames.length, 0, '减少动态效果:不弹')
})

test('morph.wxs:弹窗从按下的控件长出来(原型 liquidOpen:k260 c19,y 软一档;起点缩放下限 .12 / .06)', () => {
  const clock = { t: 5000 }
  const M = loadWxs('components/proto-pop/morph.wxs', clock)
  // spring2 与原型逐值一致
  const m = { x: 0, y: 0, vx: 0, vy: 0, bx: 1, by: 1, k: 260, c: 19 }
  const x = { x: 0, y: 0 }, v = { x: 0, y: 0 }
  for (const n of [4, 4, 16, 24, 1]) {
    M.spring2Step(m, n); protoSpring2Step(x, v, { x: 1, y: 1 }, 260, 19, n)
    assert.ok(Math.abs(m.x - x.x) < 1e-12 && Math.abs(m.y - x.y) < 1e-12 && Math.abs(m.vx - v.x) < 1e-12 && Math.abs(m.vy - v.y) < 1e-12)
  }
  assert.deepEqual(JSON.parse(JSON.stringify(M.parse('open|3|10,20,44,44'))), { op: 'open', seq: '3', from: { left: 10, top: 20, width: 44, height: 44 } })
  assert.equal(M.parse('open|4|').from, undefined)

  const pop = makeEl({ left: 30, top: 322, width: 330, height: 200 }, { rm: false })
  M.popCmd('open|1|300,60,44,44', '', {}, pop)
  assert.equal(pop.style.opacity, '0')
  assert.equal(pop.style.translate, `${300 + 22 - 195}px ${60 + 22 - 422}px`)
  assert.equal(pop.style.scale, `${Math.round(44 / 330 * 1e4) / 1e4} ${Math.round(44 / 200 * 1e4) / 1e4}`)
  drain(pop, clock)
  assert.equal(pop.style.translate, ''); assert.equal(pop.style.scale, ''); assert.equal(pop.style.opacity, '')
  // 关:缩回起点并淡出
  M.popCmd('close|1', 'open|1|300,60,44,44', {}, pop)
  drain(pop, clock)
  assert.equal(pop.style.opacity, '0')
  assert.equal(pop.style.translate, `${300 + 22 - 195}px ${60 + 22 - 422}px`)
  // 减少动态效果:不跑弹簧
  const still = makeEl({ left: 30, top: 322, width: 330, height: 200 }, { rm: true })
  M.popCmd('open|1|300,60,44,44', '', {}, still)
  assert.equal(still.frames.length, 0)
})

test('morph.wxs:底部卡可见区从 ⋯ 按钮矩形用弹簧展开到整张(clip-path),内容 120ms 后从模糊清出;关时收回', () => {
  const clock = { t: 9000 }
  const M = loadWxs('components/proto-pop/morph.wxs', clock)
  const sh = makeEl({ left: 8, top: 92, width: 374, height: 744 }, { rm: false, rad: 34 })
  M.sheetCmd('open|1|330,52,44,44', '', {}, sh)
  assert.match(sh.style['clip-path'], /^inset\(-?0px 8px 740px 322px round 22px\)$/)
  assert.ok(!sh.classes.has('shm-in'))
  drain(sh, clock, 8)
  assert.ok(sh.classes.has('shm-in'), '120ms 后内容清出')
  drain(sh, clock)
  assert.equal(sh.style['clip-path'], '', '展开完撤掉 clip-path')
  M.sheetCmd('close|1', 'open|1|330,52,44,44', {}, sh)
  assert.ok(!sh.classes.has('shm-in'))
  drain(sh, clock)
  assert.match(sh.style['clip-path'], /^inset\(-?0px 8px 740px 322px round 22px\)$/, '收回到按钮')
  // 没有起点:整张从屏外弹上来(原型 sheet 覆写 k220 c22)
  const sh2 = makeEl({ left: 8, top: 92, width: 374, height: 744 }, { rm: false, rad: 34 })
  M.sheetCmd('open|2|', '', {}, sh2)
  assert.equal(sh2.style.transform, 'translateY(764px)')
  drain(sh2, clock)
  assert.equal(sh2.style.transform, '')
})

test('deckle.js:纸本毛边在盒子内 0.4–3px、同种子同一道边;印字边是 28 点多边形;look → 材质族', () => {
  const D = require('../../components/proto-pop/deckle.js')
  const e = D.tearEdge(300, 200, D.rng(42))
  const nums = e.i.replace(/[MZL]/g, ' ').trim().split(/\s+/).map(Number)
  for (let i = 0; i < nums.length; i += 2) {
    const [px, py] = [nums[i], nums[i + 1]]
    const inset = Math.min(px, 300 - px, py, 200 - py)
    assert.ok(inset >= 0.39 && inset <= 3.01 + 2.5, `点 (${px},${py}) 离边 ${inset}`)
  }
  assert.equal(D.tearUrl(300, 200, 7), D.tearUrl(300, 200, 7))
  assert.notEqual(D.tearUrl(300, 200, 7), D.tearUrl(300, 200, 8))
  assert.match(D.tearUrl(300, 200, 7), /^url\("data:image\/svg\+xml,/)
  assert.equal(D.tearUrl(0, 10, 1), '')
  assert.equal(D.rough(3).match(/,/g).length, 27)
  assert.equal(D.lookKind('look--paper look-palette--red'), 'paper')
  assert.equal(D.lookKind('look--cyber look-neon--red_cyan'), 'cyber')
  assert.equal(D.lookKind(''), 'base')
})

test('origin.js:只用 2 秒内按下的控件当起点', () => {
  const O = require('../../components/proto-pop/origin.js')
  const page = {}
  O.recordPressOrigin(page, { left: 1, top: 2, width: 30, height: 40 })
  const comp = { selectOwnerComponent: () => page }
  assert.deepEqual(O.pressOrigin(comp, page._pressOrigin.at + 100), { left: 1, top: 2, width: 30, height: 40 })
  assert.equal(O.pressOrigin(comp, page._pressOrigin.at + 2500), null)
  assert.equal(O.openCmd(3, { left: 1.234, top: 2, width: 30, height: 40 }), 'open|3|1.2,2,30,40')
  assert.equal(O.openCmd(4, null), 'open|4|')
})

test('游玩页:右上角「更多」角菜单换成原型 openTools 底部卡,行内容整段原样插进卡里', () => {
  const wxml = require('../lib/play-wxml').playWxml()
  assert.ok(!wxml.includes('tools--corner'), '角菜单容器已退场')
  const open = wxml.indexOf('<tools-sheet wx:if="{{sessionToolsOpen}}" class="tsh-host {{lookClass}}"')
  const close = wxml.indexOf('</tools-sheet>')
  assert.ok(open > 0 && close > open)
  const rows = wxml.slice(open, close)
  for (const label of ['扫成员票核销', '整团结算', '同行者榜', '扫码到达', '动态效果', '音频']) assert.ok(rows.includes(label), `${label} 仍在卡里`)
  assert.match(wxml.slice(open, open + 400), /out="\{\{toolsOut\}\}" look="\{\{lookClass\}\}" title="\{\{topicName\}\}" reduced-motion="\{\{reducedMotion\}\}" bind:close="toggleSessionTools"/)
  assert.match(read('pages/play/index.json'), /"tools-sheet": "\.\/components\/tools-sheet\/index"/)
  // proto/pop-1208:行样式只有游玩页用,从主包挪回游玩分包(主包源码棘轮)
  assert.match(read('pages/play/index.wxss'), /@import "\.\/proto-rows\.wxss";/)
  // 工具卡是主包通用底部卡的薄壳(游玩分包 est 余量只够一层壳),没有按下记录时从右上角 ⋯ 长出来。
  // 设置是另一张卡,工具单里多了进入设置的一行,所以 <slot /> 后面还有这一行,不再紧挨 </proto-sheet>。
  const tools = read('pages/play/components/tools-sheet/index.wxml')
  // lead r7:原型 openTools 只有一列圆角卡,没有带主题名的第二段;<slot /> 后紧跟「设置」「回到主题列表」两张卡
  assert.match(tools, /<proto-sheet show="\{\{show\}\}" out="\{\{out\}\}" look="\{\{look\}\}" kicker="游玩工具" anchor="\.fx-story__act, \.fx-lhd__more"[^>]*><slot \/><view class="tsh-row"[^>]*catchtap="openSettings"/)
  // proto/sheetsB-r7:原型 openTools 点「设置」先收工具卡再单独开设置卡,设置卡挪到 playkit 的 proto-sheets(kind=settings)
  assert.match(read('pages/play/components/tools-sheet/index.js'), /page\.openPSheet\('settings'\)/)
  // 整页按下弹簧 + 弹层起点
  assert.match(wxml, /<wxs src="\.\.\/\.\.\/utils\/wxs\/press\.wxs" module="press" \/>/)
  assert.match(wxml.split('\n')[0], /bindtouchstart="\{\{press\.down\}\}" bindtouchend="\{\{press\.up\}\}" bindtouchcancel="\{\{press\.up\}\}" data-press-sel="play" data-press-origin="1" data-press-rm="\{\{reducedMotion \|\| lookPlain\}\}"/)   // proto-1208 theme:外观「按压 · 轻按」(look.press PLAIN)也关掉弹簧
  const js = read('pages/play/index.js')
  assert.match(js, /onPressOrigin\(r\) \{ recordPressOrigin\(this, r\);( if \(this\._huTap\) this\._huTap\(\);)? \}/)   // r17-L16 §8:同一次按下顺带喂抬头安全层(走路中点屏提示一次)
  assert.match(js, /\}, (380|msScaled\(380\))\);/, '等卡收回 ⋯ 再卸载')   // motion-pop-1208:时长乘慢放倍数(线上恒为 1)
})

test('弹层材质:四种外观各一套 --lkp-*(按 lookClass 的外观 × 配色),纸本纸纹走 OSS;新文件不加关键帧、不 transition: all、不描边', () => {
  const tokens = read('components/proto-pop/palette.wxss')
  for (const sel of ['.lk--stardust {', '.lk--paper {', '.lk--survival {', '.lk--cyber {']) assert.ok(tokens.includes(sel + ' --lkp-ink'), sel)
  for (const f of ['components/proto-pop/index.wxss', 'components/proto-pop/sheet/index.wxss']) assert.match(read(f), /@import "\.\.?\/palette\.wxss";/)
  assert.match(read('components/proto-pop/sheet/index.wxml'), /class="shw tsh-mask lk--\{\{_kind\}\} pal--\{\{_pal\}\}/)
  const D = require('../../components/proto-pop/deckle.js')
  assert.equal(D.lookPal('look--survival look-palette--white'), 'white'); assert.equal(D.lookPal('look--paper'), 'default')
  for (const k of ['default', 'blue', 'red', 'yellow', 'white']) assert.ok(tokens.includes(`https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/pop/pop-paper-${k}.jpg`), k)
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '../docs/handoff/xfer-20261207-oss-manifest-cloud-pop.json'), 'utf8'))
  for (const [local, key] of Object.entries(manifest.files)) {
    assert.ok(fs.existsSync(path.join(ROOT, '..', local)), local)
    assert.equal(key, local.replace(/^assets\//, 'upload/'))
  }
  for (const f of ['components/proto-pop/index.wxss', 'components/proto-pop/palette.wxss', 'components/proto-pop/sheet/index.wxss', 'pages/play/proto-rows.wxss']) {
    const css = read(f)
    assert.ok(!/@keyframes/.test(css), `${f} 不新增关键帧`)
    assert.ok(!/transition:\s*all/.test(css), `${f} 不 transition: all`)
    assert.ok(!/(^|[;{\s])border:\s*\d/.test(css), `${f} 弹层没有描边`)
  }
})
