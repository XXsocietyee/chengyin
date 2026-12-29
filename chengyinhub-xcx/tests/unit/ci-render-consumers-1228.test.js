'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const { scanU4 } = require('../lint/ui-integrity')
const { createEnv } = require('../playrun/pet/lib/host')
const kit = 'pages/playkit/components/'

test('舞台安全区、结果卡和盲品开场每次回写都能静态核对字段', () => {
  const files = ['play-stage', 'playkit-blindtaste'].map(name => path.join(root, kit + name + '/index.js'))
  assert.deepEqual(scanU4(files, new Map(), new Map()).dynamicReports, [])
})

test('猜词的禁用样式和读屏文案直接随提交状态变化，不再单独下发两份状态', () => {
  const env = createEnv({ root })
  const child = env.make(kit + 'playkit-hangman/index', { show: true, inline: true, slots: [{ i: 0, kind: 'BLANK' }] })
  const button = () => child.find(v => v.at.bindtap === 'onSubmit')[0].at
  const input = child.find(v => v.tag === 'input')[0]
  assert.equal(button()['aria-disabled'], true)
  child.self[input.at.bindinput]({ detail: { value: '字' } })
  assert.equal(button()['aria-disabled'], false)
  child.self[button().bindtap]()
  assert.equal(button()['aria-label'], '提交中')
  assert.equal(button()['aria-disabled'], true)
  assert.equal(Object.hasOwn(child.self.data, 'spoken'), false)
  assert.equal(Object.hasOwn(child.self.data, 'off'), false)
  child.destroy()
})

test('建档等待只改变真实提交按钮，回执到达后按当前表单恢复', () => {
  const env = createEnv({ root })
  const child = env.make(kit + 'playkit-profile/index', { show: true,
    questions: [{ key: 'a', required: true }], answers: { a: '甲' } })
  child.self.setData({ fullPlay: true })
  const button = () => child.find(v => v.at['aria-label'] === '建档')[0].at
  assert.equal(button().bindtap, 'onSubmit')
  child.self[button().bindtap]()
  assert.equal(button()['aria-disabled'], true)
  child.props({ answers: { a: '乙' } })
  assert.equal(button().bindtap, 'onSubmit')
  assert.equal(Object.hasOwn(child.self.data, 'sending'), false)
  child.destroy()
})

test('已有固定字号和圆角沿用原来的 rpx，禁止跟随系统字号缩放', () => {
  const tokens = read('style/tokens.wxss')
  for (const [file, token, value] of [
    ['playkit-bingo/index', 'legacy-18', 18], ['playkit-random/index', 'font-display', 40],
    ['playkit-walk/meter', 'type-data-xl', 64], ['playkit-diceroll/index', 'radius-md', 24],
    ['playkit-stopwatch/index', 'radius-2xl', 44],
  ]) {
    const definitions = [...tokens.matchAll(new RegExp('--cy-' + token + ':\\s*([^;]+);', 'g'))]
    assert.deepEqual(definitions.map(m => m[1]), [value + 'rpx'])
    assert.ok(read(kit + file + '.wxss').includes('var(--cy-' + token + ')'), file)
  }
})

test('回看只同步目标舞台一次，保留指定回合的舞台，没有舞台时安全退出', () => {
  const sync = require('../../pages/playkit/utils/stage-verdict')
  const env = createEnv({ root })
  const stage = env.make(kit + 'play-stage/index', { show: true })
  const owner = { selectComponent(id) { assert.equal(id, '#cy-play-stage'); return stage.self } }
  const patches = []
  const setData = stage.self.setData.bind(stage.self)
  stage.self.setData = (patch, cb) => { patches.push(patch); setData(patch, cb) }
  sync(owner, 'win')
  sync(owner, 'win')
  assert.equal(patches.filter(p => p.verdict === 'win').length, 1)
  const surface = () => stage.find(v => v.at.bindtap === 'onStageTap')[0].at.class
  assert.match(surface(), /st--verdict/)
  sync({ selectComponent() { assert.fail('不应切换舞台') } }, '', stage.self)
  assert.doesNotMatch(surface(), /st--verdict/)
  assert.equal(stage.events.filter(e => e.n === 'verdict').length, 0)
  sync(null, 'fail')
  stage.destroy()
})

test('共享的计步片段属于两个真实引用方，不能只核对最后一个', () => {
  const { includedWxml } = require('../../scripts/lib/xcx-scan')
  for (const name of ['steps', 'walk']) {
    const wxml = path.join(root, kit + 'playkit-' + name + '/index.wxml')
    assert.ok(includedWxml(wxml).includes(path.join(root, kit + 'playkit-walk/meter.wxml')), name)
  }
})

test('导入只认实际使用的模板，也追踪模板里再用的模板', t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'e-templates-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const js = path.join(dir, 'index.js')
  const scan = () => require('../lint/ui-integrity').scanU3([js], new Map()).violations
  fs.writeFileSync(js, 'Page({onField(){}})')
  fs.writeFileSync(path.join(dir, 'index.wxml'), '<import src="cards.wxml"/><template is="card"/>')
  const cards = path.join(dir, 'cards.wxml')
  const wrap = body => '<template name="card">' + body + '</template><template name="part"><view bindtap="onField"/></template>'
  fs.writeFileSync(cards, wrap('<!-- <template is="part"/> -->'))
  assert.equal(scan().length, 1)
  fs.writeFileSync(cards, wrap('<template is="part"/>'))
  assert.deepEqual(scan(), [])
  fs.writeFileSync(cards, wrap('<template is="other"/>'))
  assert.equal(scan().length, 1)
  const local = '<import src="cards.wxml"/><template name="local"><template is="part"/></template>'
  fs.writeFileSync(path.join(dir, 'index.wxml'), local)
  assert.equal(scan().length, 1, '没实例化的本地模板不能替导入模板作证')
  fs.writeFileSync(path.join(dir, 'index.wxml'), local + '<template is="local"/>')
  assert.deepEqual(scan(), [])
})

test('父页调组件必须有真实选择器、组件声明和调用，别名、空桩与其它组件不算', t => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'e-callers-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const p = f => path.join(dir, f)
  fs.writeFileSync(p('host.json'), JSON.stringify({ usingComponents: { piece: './part' } }))
  fs.writeFileSync(p('host.wxml'), '<piece id="target"/>')
  fs.writeFileSync(p('part.wxml'), '<view/>')
  fs.writeFileSync(p('part.js'), 'Component({methods:{retryLoad(){}}})')
  fs.writeFileSync(p('host.js'), "const work = require('./work.js'); Page({run(){work.retry(this)}})")
  const count = () => require('../lint/ui-integrity').scanU3([p('host.js'), p('part.js')], new Map()).violations.length
  const write = (id, action) => fs.writeFileSync(p('work.js'),
    "function retry(page){const child = page.selectComponent('#" + id + "'); " + action + "} module.exports = { retry }")
  write('other', 'child.retryLoad()')
  assert.equal(count(), 1)
  write('target', '/*child.retryLoad()*/ other.retryLoad()')
  assert.equal(count(), 1)
  write('target', 'if (child) child.retryLoad()')
  assert.equal(count(), 0)
  fs.writeFileSync(p('host.js'), "const work = require('./work.js'); Page({run(work){work.retry(this)}})")
  assert.equal(count(), 1, '同名形参遮住了导入的 helper')
  fs.writeFileSync(p('host.js'), "Page({run(){const work = require('./work.js'); work.retry(this)}})")
  assert.equal(count(), 0, '方法里实际调用的局部导入仍有效')
  fs.writeFileSync(p('host.js'), "Page({run(){const work = require('./work.js')},other(work){work.retry(this)}})")
  assert.equal(count(), 1, '另一个方法拿不到局部导入')
  fs.writeFileSync(p('host.js'), "const work = require('./work.js'); Page({run(){}})")
  assert.equal(count(), 1)
})

test('旧填字同一份字格收到判错时，只解除本次提交，父层不回写子组件属性', () => {
  const env = createEnv({ root })
  const child = env.make(kit + 'playkit-hangman/index', { show: true, inline: true, slots: [{ i: 0, kind: 'BLANK' }] })
  const button = () => child.find(v => v.at.bindtap === 'onSubmit')[0].at
  const input = child.find(v => v.tag === 'input')[0]
  child.self[input.at.bindinput]({ detail: { value: '字' } })
  child.self[button().bindtap]()
  assert.equal(button()['aria-disabled'], true)
  child.self.slotsMiss()
  assert.equal(button()['aria-disabled'], false)
  assert.equal(child.self.data.verdict, 'no')
  child.self.slotsMiss()
  assert.equal(child.events.filter(e => e.n === 'submit').length, 1)
  assert.doesNotMatch(read(kit + 'playkit/index.js'), /child\.setData\(\{ slots/)
  child.destroy()
})

test('角色头像、问题标签和物品插画沿用相同的固定字高及左右圆角', () => {
  const tokens = read('style/tokens.wxss')
  for (const [file, property, token, value] of [
    ['pages/play/cast-play', 'font-size', 'legacy-72', 72],
    [kit + 'cast-moment/index', 'font-size', 'legacy-72', 72],
    [kit + 'playkit-qa/index', 'font-size', 'legacy-36', 36],
    [kit + 'playkit-barter/item-art', 'border-radius', 'radius-sm', 16],
    [kit + 'playkit-barter/item-art', 'border-radius', 'radius-xl', 40],
  ]) {
    const definitions = [...tokens.matchAll(new RegExp('--cy-' + token + ':\\s*([^;]+);', 'g'))]
    assert.deepEqual(definitions.map(m => m[1]), [value + 'rpx'])
    const variable = 'var(--cy-' + token + ')'
    assert.ok(read(file + '.wxss').replace(/: +/g, ':').includes(property + ':' + variable +
      (property === 'font-size' ? '' : ' ' + variable + ' 0 0')), file)
  }
})
