/* 推理组第二轮对齐原型(2026-12-08,kitsA):排序 / 连线 / 分类 / 时间轴对照 内嵌判对 750ms 后收起(原型 games.js gk-won),
 * 连线没连满点确认 → 「还有没连上的」(不提交),以物换物的次钮是「重来」(整份预演清空),指认 / 时间轴对照 / 作品命名 自己画内嵌卡。
 * 只钉结构与时序;对错始终只来自服务端回执(这里用 passed 属性模拟)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const kit = (name, file) => read('pages/playkit/components/playkit-' + name + '/' + file)

function loadComponent(rel) {
  let def = null
  const prev = global.Component
  global.Component = (d) => { def = d }
  global.Behavior = global.Behavior || ((b) => b)
  try { delete require.cache[require.resolve(path.join(ROOT, rel))]; require(path.join(ROOT, rel)) } finally { global.Component = prev }
  return def
}
/** 最小实例:data + methods + 假定时器(手动放行) */
function mount(name, data) {
  const def = loadComponent('pages/playkit/components/playkit-' + name + '/index.js')
  const timers = []
  const realSet = global.setTimeout, realClear = global.clearTimeout
  global.setTimeout = (fn, ms) => { const t = { fn, ms, off: false }; timers.push(t); return t }
  global.clearTimeout = (t) => { if (t && typeof t === 'object') t.off = true }
  const events = []
  const inst = { data: Object.assign({}, def.data, data), setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
    triggerEvent(n, d) { events.push([n, d]) }, selectComponent() { return null } }
  Object.assign(inst, def.methods)
  return { def, inst, timers, events, restore() { global.setTimeout = realSet; global.clearTimeout = realClear } }
}
const run = (timers, ms) => timers.filter((t) => !t.off && t.ms === ms).forEach((t) => { t.off = true; t.fn() })

test('排序 / 连线 / 分类 / 时间轴对照:刚判对等 750ms 才收起,重进旧视图 / 减少动态直接收起', () => {
  for (const name of ['sort', 'match', 'classify', 'compare']) {
    const m = mount(name, { verdict: 'ok', reducedMotion: false })
    try {
      m.inst._armWon(true)
      assert.equal(m.inst.data.won, false, name + ' 750ms 之内还没收')
      assert.equal(m.timers.filter((t) => !t.off).map((t) => t.ms).join(), '750', name)
      m.inst._armWon(false)   // 回执同值回流再进来一次:不许把等待顶掉
      assert.equal(m.inst.data.won, false, name + ' 回流不提前收')
      run(m.timers, 750)
      assert.equal(m.inst.data.won, true, name)
      const again = mount(name, { verdict: 'ok' })
      again.inst._armWon(false)
      assert.equal(again.inst.data.won, true, name + ' 旧视图直接收起')
      again.restore()
    } finally { m.restore() }
  }
})

test('收起只在内嵌档生效,收起后只剩那一行结果名 + 结果块(原型 .gk.gk-won)', () => {
  const rows = [['sort', 'so', '排序全对', 'inline'], ['match', 'ma', '连线全对', 'inline'], ['classify', 'cf', '分类全对', 'gkInl'], ['compare', 'so', '时间轴对照 · 全标对了', 'inline']]
  for (const [name, p, text, flag] of rows) {
    const wxml = kit(name, 'index.wxml')
    assert.ok(wxml.includes('class="' + p + '__won-a" wx:if="{{won && ' + flag + '}}">' + text + '</view>'), name + ' 结果名')
    assert.match(wxml, new RegExp("\\{\\{" + flag + " \\? '" + p + "--in[ a-z-]*' : ''\\}\\} \\{\\{won \\? '" + p + "--won' : ''\\}\\}"), name + ' 根上的两个类')
  }
  assert.match(kit('sort', 'index.wxss'), /\.so--in\.so--won \.so__prompt, \.so--in\.so--won \.so__list, \.so--in\.so--won \.pk-cd \{ display: none; \}/)
  assert.match(kit('match', 'index.wxss'), /\.ma--in\.ma--won \.ma__prompt, \.ma--in\.ma--won \.ma__cols, \.ma--in\.ma--won \.pk-cd \{ display: none; \}/)
  assert.match(kit('classify', 'index.wxss'), /\.cf--in\.cf--won \.cf__prompt, \.cf--in\.cf--won \.cf__stack, \.cf--in\.cf--won \.cf__bins, \.cf--in\.cf--won \.pk-cd \{ display: none; \}/)
  assert.match(kit('compare', 'index.wxss'), /\.so--in\.so--won \.cp__side, \.so--in\.so--won \.cp__list, \.so--in\.so--won \.cp__fb \{ display: none; \}/)
})

test('结果块:淡出在外层、入场 pk-in 在里层(pk-in 末帧 opacity:1 会压住同节点的淡出);间距照原型 .gres', () => {
  for (const [name, p] of [['sort', 'so'], ['match', 'ma'], ['classify', 'cf']]) {
    const wxml = kit(name, 'index.wxml'), wxss = kit(name, 'index.wxss')
    assert.doesNotMatch(wxml, new RegExp('class="' + p + '__res [^"]*pk-in'), name + ' 外层不挂 pk-in')
    assert.match(wxml, new RegExp('<view class="' + p + '__res-b pk-in">'), name)
    assert.match(wxss, new RegExp('\\.' + p + '__res \\{ margin-top: 31rpx; transition: opacity \\.45s; \\}'), name + ' 上 16px')
    assert.match(wxss, new RegExp('\\.' + p + '__res \\.' + p + '__fb-m \\{ margin: 8rpx 0 19rpx; \\}'), name + ' 记号 4 / 10px')
    assert.match(wxss, new RegExp('\\.' + p + '__res \\.' + p + '__fb \\{ margin: 4rpx 15rpx 12rpx;'), name + ' 一句 2 / 8 / 6px')
    assert.doesNotMatch(wxss, /@keyframes/, name)
  }
})

test('连线:没连满点「确认连线」→ 「还有没连上的」,什么都不交;2.2s 后淡掉', () => {
  const m = mount('match', { total: 4, verdict: '', passed: false, submitting: false, cooldownLeft: 0 })
  try {
    m.inst.onSubmit()
    assert.equal(m.inst.data.verdict, 'inc')
    assert.deepEqual(m.events, [], '不提交')
    run(m.timers, 2200)
    assert.equal(m.inst.data.fbFade, true)
    m.inst._pairedCount = 4; m.inst._pairs = [['a', 'b']]
    m.inst.onSubmit()
    assert.equal(m.events.length, 1, '连满才交')
    assert.equal(m.events[0][0], 'submit')
  } finally { m.restore() }
  assert.ok(kit('match', 'index.wxml').includes("verdict === 'inc' ? '还有没连上的'"))
})

test('以物换物:次钮「重来」清空整份预演;「就这样换」只在预演达成目标时出现', () => {
  const def = loadComponent('pages/playkit/components/playkit-barter/index.js')
  const inst = { data: Object.assign({}, def.data, { passed: false, finished: false, submitting: false, items: [], start: [], goals: [], offers: [] }), _order: ['o1', 'o2'],
    setData(p) { Object.assign(this.data, p) }, triggerEvent() {} }
  Object.assign(inst, def.methods)
  inst.onUndo()
  assert.deepEqual(inst._order, [], '原型 bag = d.start.slice()')
  const wxml = kit('barter', 'index.wxml')
  // 2026-12-09 AUDIT-GAMES:WXML 不读 .length(本项目视图层的坑),目标数在预演视图里算好成 v.goalCount
  assert.match(wxml, /wx:if="\{\{!passed && \(v\.allMet \|\| \(!v\.goalCount && v\.canSubmit\)\)\}\}" class="g-btn gk-btn/)
  assert.ok(wxml.includes('<text class="bt__goal-k">目标：</text>'))
  assert.doesNotMatch(wxml, /bt-ic--glyph/, '没配图标不再画首字圈(原型是纯字胶囊)')
})

test('分类:「分好了」只在全部分完时出现,没有「还有 N 条没分」;空箱不留小标签那一行', () => {
  const wxml = kit('classify', 'index.wxml')
  assert.match(wxml, /wx:if="\{\{!passed && placed >= total && total > 0\}\}" class="g-btn gk-btn/)
  assert.doesNotMatch(wxml, /条没分/)
  // 2026-12-09 AUDIT-GAMES:WXML 不读 .length,用 binView 已算好的 bin.count
  assert.ok(wxml.includes('<view class="cf__chips" wx:if="{{bin.count}}">'))
})

test('指认 / 时间轴对照 / 作品命名:内嵌卡画在玩法自己身上(.gk--inl + 眉标 + 角标),按钮排在卡里', () => {
  const ac = kit('accusation', 'index.wxml')
  assert.ok(ac.includes("{{inline ? 'ac--inline ac--card gk--inl' : 'ac--full'}}"))
  assert.ok(ac.includes('<view class="gk__k">指认</view>'))
  // 2026-12-09 AUDIT-GAMES:WXML 不读 .length,嫌疑人数在观察者里算成 susCount
  assert.match(ac, /wx:if="\{\{inline && !pending && susCount\}\}" class="ac__bar ac__bar--in"/)
  assert.match(kit('accusation', 'index.wxss'), /\.ac-cf__btn \{ background: var\(--lk-ink, /, '弹窗主钮 = 世界墨色底(原型 .mg-pop .sbtn2.pri)')
  const cp = kit('compare', 'index.wxml')
  assert.ok(cp.includes("{{inline ? 'so--in cp--card gk--inl' : ''}}"))
  assert.ok(cp.includes('<view class="gk__k">时间轴对照</view>'))
  const dn = kit('diyname', 'body.wxml')
  assert.ok(dn.includes("{{inline ? 'dn--card gk--inl' : ''}}"))
  assert.ok(dn.includes('<view wx:if="{{inline}}" class="dn__cta'))
  assert.match(kit('diyname', 'index.js'), /gkLookClass\(lookClassOfHost\(this\)\)/, '外观类来自玩家页 lookClass(look_json),不认主题 id')
})
