// 圣诞颂歌 · 两个人走(Lane E,2026-12-14):一部手机两个人,手机的结局 = 你,同行的人在收尾页自己选幽灵;两枚徽章并排,照片卡多一行名字
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const XCX = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
const DUO = require('../../pages/playkit/utils/xmas-duo.js')
const FIN = 'pages/play/components/xmas-finale/'
const CMP = 'pages/playkit/components/xmas-duo/'

function mem() {
  const m = {}
  return { m, getStorageSync: (k) => m[k], setStorageSync: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)) } }
}

test('名字:去空白、最多 8 个字(按字符,不切半个 emoji)', () => {
  assert.equal(DUO.cleanName('  小 王\n '), '小 王')
  assert.equal(DUO.cleanName('一二三四五六七八九十'), '一二三四五六七八')
  assert.equal(DUO.cleanName('😀😀😀😀😀😀😀😀😀'), '😀'.repeat(8))
  assert.equal(DUO.cleanName(null), '')
})

test('存取按局:同行的人没写名字 = 回到一个人;坏数据读成 null;最多留 20 局', () => {
  const s = mem()
  assert.equal(DUO.read('r1', s), null)
  assert.deepEqual(DUO.save('r1', { a: '小王', b: '小李', g: 'past' }, s), { a: '小王', b: '小李', g: 'past' })
  assert.deepEqual(DUO.read('r1', s), { a: '小王', b: '小李', g: 'past' })
  assert.equal(DUO.read('r2', s), null, '别的局不串')
  assert.equal(DUO.save('r1', { a: '小王', b: '  ', g: 'past' }, s), null)
  assert.equal(DUO.read('r1', s), null, '清掉名字就删掉这一局')
  assert.equal(DUO.save('r1', { b: '小李', g: 'nope' }, s), null, '幽灵只认 past / future')
  s.m[DUO.KEY] = { r9: { b: '小李', g: 'x' } }
  assert.equal(DUO.read('r9', s), null)
  s.m[DUO.KEY] = []
  assert.equal(DUO.read('r9', s), null)
  for (let i = 0; i < 25; i++) DUO.save('k' + i, { b: 'b' + i, g: 'future' }, s)
  assert.equal(Object.keys(s.m[DUO.KEY]).length, DUO.MAX)
  assert.ok(DUO.read('k24', s))
  assert.equal(DUO.save('', { b: 'x', g: 'past' }, s), null, '没有局号不存')
})

test('并排的两枚徽章:手机的结局 = 你,同行的人跟另一个幽灵;年份与收尾页同一规则', () => {
  assert.equal(DUO.pairView('', null, '2026.12.24'), null, '不是圣诞结局不出入口')
  const off = DUO.pairView('future', null, '2026.12.24')
  assert.deepEqual(off, { on: false, mine: 'future', other: 'past' })
  const pv = DUO.pairView('future', { a: '小王', b: '小李', g: 'past' }, '2026.12.24')
  assert.equal(pv.on, true); assert.equal(pv.same, false)
  assert.deepEqual(pv.people.map((p) => [p.name, p.ghost, p.reward, p.glyph]), [['小王', '跟未来之灵', '2027 年的一盏灯', '灯'], ['小李', '跟过去之灵', '2026 年的一页', '页']])
  assert.equal(pv.line, '小王 · 2027 年的一盏灯　小李 · 2026 年的一页')
  assert.equal(pv.people[0].line, '明年的今天，它还会在这里等你。')
  assert.equal(pv.people[1].line, '回头看看，再接着往前走。')
  const same = DUO.pairView('past', { a: '', b: '阿May', g: 'past' }, '2027.01.02')
  assert.equal(same.same, true)
  assert.equal(same.people[0].name, '你', '没写自己的名字就写「你」')
  assert.equal(same.people[0].reward, '2026 年的一页', '元旦后走完:过去 = 刚过去那年')
  // 与 pages/play/utils/xmas-end.js 的年份规则一致(那份在 pages/play 包里,分包间不能同步 require)
  const XE = require('../../pages/play/utils/xmas-end.js')
  for (const d of ['2026.12.24', '2027.01.02', '2027.12.01']) assert.equal(DUO.futureYear(d), XE.yearFor(d), d)
  assert.equal(XE.view({ date: '2026.12.24', endingKey: 'past' }).badge.name, DUO.pairView('past', { b: 'x', g: 'past' }, '2026.12.24').people[1].reward)
})

test('组件放在 playkit 分包按需加载,收尾页只挂钩:徽章旁一个入口、两枚并排时藏自己那枚、照片卡与保存的图多一行', () => {
  const json = JSON.parse(read(FIN + 'index.json'))
  assert.equal(json.usingComponents['cy-xmas-duo'], '/pages/playkit/components/xmas-duo/index')
  assert.equal(json.componentPlaceholder['cy-xmas-duo'], 'view')
  const wxml = read(FIN + 'index.wxml')
  assert.match(wxml, /<view wx:if="\{\{!duo\}\}" class="xe-badge"/)
  assert.match(wxml, /<cy-xmas-duo class="xe-duo" info="\{\{info\}\}" reduced-motion="\{\{reducedMotion\}\}" bind:change="onDuo" bind:open="onDuoOpen" \/>/)
  assert.match(wxml, /wx:if="\{\{duo\}\}" class="xp-meta xp-duo"><text>\{\{duo\.line\}\}<\/text>/)
  const js = read(FIN + 'index.js')
  assert.match(read('pages/playkit/utils/xmas-lot-image.js'), /if \(duo\) \{ x\.textAlign = 'left'; x\.fillText\(duo\.line,/, '保存图片画进两个人的名字(集成后画布挪到 playkit 分包)')
  assert.match(js, /delete this\._img\.lot/, '改了名字,保存的图重画')
  assert.match(js, /this\.data\.duo \? 53 : 0/, '多一行时方阵缩一点,弹窗仍一屏放下')
  assert.match(js, /onDuoOpen\(\) \{ const w = this\.selectComponent && this\.selectComponent\('#xmasWish'\); if \(w && w\.close\) w\.close\(\); \}/, '两张底部卡不叠')
  const cj = read(CMP + 'index.js')
  assert.match(cj, /require\('\.\.\/\.\.\/utils\/xmas-duo\.js'\)/)
  assert.doesNotMatch(cj, /sendRequest|wx\.request/, '只存本机,不上传')
  const cw = read(CMP + 'index.wxml')
  for (const t of ['两个人', '同行的人', '放在一起']) assert.ok(cw.includes(t), t)
  assert.doesNotMatch(cw, /placeholder=/, '不加提示文字')
  assert.ok(fs.existsSync(path.join(XCX, CMP + 'index.wxss')))
})

test('组件行为:载入读本机、确认后存并告诉收尾页、清掉名字回到一个人', () => {
  const s = mem()
  global.wx = s
  let def
  global.Component = (d) => { def = d }
  delete require.cache[require.resolve('../../' + CMP + 'index.js')]
  require('../../' + CMP + 'index.js')
  const events = []
  const inst = {
    data: Object.assign({}, def.data, { info: { runKey: 'run-1', endingKey: 'future', date: '2026.12.24' }, reducedMotion: true }),
    setData(p) { Object.assign(this.data, p) },
    triggerEvent(n, d) { events.push([n, d]) },
  }
  Object.assign(inst, def.methods)
  def.lifetimes.attached.call(inst)
  assert.deepEqual(inst.data.pv, { on: false, mine: 'future', other: 'past' })
  assert.equal(events.length, 0, '一个人时不打扰收尾页')
  inst.open()
  assert.equal(inst.data.show, true); assert.equal(inst.data.g, 'past', '默认跟另一个幽灵')
  assert.deepEqual(events.pop(), ['open', undefined])
  inst.onA({ detail: { value: '小王' } }); inst.onB({ detail: { value: '小李' } })
  inst.pick({ currentTarget: { dataset: { g: 'future' } } })
  inst.confirm()
  assert.equal(inst.data.show, false)
  const [name, pv] = events.pop()
  assert.equal(name, 'change'); assert.equal(pv.on, true); assert.equal(pv.same, true)
  assert.deepEqual(DUO.read('run-1', s), { a: '小王', b: '小李', g: 'future' })
  // 再进收尾页:载入就把两个人告诉收尾页
  inst.data.pv = null; def.lifetimes.attached.call(inst)
  assert.equal(events.pop()[1].line, '小王 · 2027 年的一盏灯　小李 · 2027 年的一盏灯')
  inst.open(); events.pop()
  assert.equal(inst.data.b, '小李', '打开时带上已存的名字')
  inst.onB({ detail: { value: '' } }); inst.confirm()
  assert.equal(events.pop()[1].on, false)
  assert.equal(DUO.read('run-1', s), null)
  delete global.wx; delete global.Component
})
