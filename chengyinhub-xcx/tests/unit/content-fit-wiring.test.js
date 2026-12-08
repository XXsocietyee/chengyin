// 弹层高度跟内容走(业主 2026-12-05)—— 逻辑层接线:谁在什么时候告诉弹层「内容要变了」。
//   · cy-tabs 在弹层里:先通知弹层(带页签顺序的方向)再发 change;不在弹层里行为与以前逐字相同
//   · contentWillChange:先让 cy-pane 落到起点,再让视图层起盯;退场中 / 未挂载不动
//   · 模板:底部按钮区不在位移名单里;full / fixed / morph / 被压在下面的弹层不参与
//   · 采用方:背包页签、分身引导换步都在 setData 之前通知
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const fit = require('../../behaviors/content-fit.js')

function loadComponent(rel) {
  const file = path.join(ROOT, rel)
  delete require.cache[require.resolve(file)]
  let def = null
  const prev = global.Component
  global.Component = (d) => { def = d }
  try { require(file) } finally { global.Component = prev }
  return def
}

function popup(over = {}) {
  const log = []
  const vm = Object.assign({
    data: { _render: true, _closing: false, _fitCmd: 0 },
    setData(patch) { Object.assign(this.data, patch); log.push(['setData', patch]) },
  }, fit.contentFit.methods, over)
  vm.log = log
  return vm
}

test('页签顺序 → 方向:往后 1,往前 -1,找不到或原地 0', () => {
  const keys = ['items', 'clues', 'game']
  assert.equal(fit.tabDirection(keys, 'items', 'game'), 1)
  assert.equal(fit.tabDirection(keys, 'game', 'clues'), -1)
  assert.equal(fit.tabDirection(keys, 'clues', 'clues'), 0)
  assert.equal(fit.tabDirection(keys, 'nope', 'clues'), 0)
  assert.equal(fit.tabDirection(null, 'a', 'b'), 0)
})

test('contentWillChange:先让 cy-pane 落到起点,再让视图层起盯;默认开(fit=true)', () => {
  assert.equal(fit.contentFit.properties.fit.value, true, '高度跟内容走是默认行为,不是要逐个打开的开关')
  const vm = popup()
  const order = []
  vm._linkFitPane({ play(d) { order.push('pane:' + d) } })
  const set = vm.setData
  vm.setData = function (p) { order.push('arm'); set.call(this, p) }
  assert.equal(vm.contentWillChange(1), true)
  assert.deepEqual(order, ['pane:1', 'arm'])
  assert.equal(vm.data._fitCmd, 1)
  vm.contentWillChange(-3)
  assert.equal(order[2], 'pane:-1', '方向归一成 ±1')
  assert.equal(vm.data._fitCmd, 2)
})

test('contentDidChange 只起盯不重播内容入场;退场中 / 未挂载两个入口都不动', () => {
  const vm = popup()
  let played = 0
  vm._linkFitPane({ play() { played += 1 } })
  assert.equal(vm.contentDidChange(), true)
  assert.equal(played, 0)
  assert.equal(vm.data._fitCmd, 1)
  for (const data of [{ _render: false, _closing: false, _fitCmd: 0 }, { _render: true, _closing: true, _fitCmd: 0 }]) {
    const off = popup({ data })
    assert.equal(off.contentWillChange(1), false)
    assert.equal(off.contentDidChange(), false)
    assert.equal(off.log.length, 0)
  }
})

test('cy-pane 卸载后不再被调用', () => {
  const vm = popup()
  const pane = { n: 0, play() { this.n += 1 } }
  vm._linkFitPane(pane); vm._linkFitPane(pane)
  vm.contentWillChange(1)
  assert.equal(pane.n, 1, '重复登记只算一次')
  vm._unlinkFitPane(pane)
  vm.contentWillChange(1)
  assert.equal(pane.n, 1)
})

test('cy-tabs 在弹层里:先通知弹层(带方向)再发 change;点当前页签不通知', () => {
  const def = loadComponent('components/cy/tabs/index.js')
  const order = []
  const vm = {
    data: { tabs: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], active: 'a', reducedMotion: true },
    _fitPopup: { contentWillChange(d) { order.push('popup:' + d) } },
    triggerEvent(name, detail) { order.push(name + ':' + detail.key) },
  }
  def.methods.onTab.call(vm, { currentTarget: { dataset: { key: 'c' } } })
  assert.deepEqual(order, ['popup:1', 'change:c'])
  vm.data.active = 'c'
  def.methods.onTab.call(vm, { currentTarget: { dataset: { key: 'b' } } })
  assert.deepEqual(order.slice(2), ['popup:-1', 'change:b'])
  def.methods.onTab.call(vm, { currentTarget: { dataset: { key: 'c' } } })
  assert.equal(order.length, 4, '点当前页签:不通知、不发 change')
})

test('cy-tabs 不在弹层里:只发 change,和以前一样', () => {
  const def = loadComponent('components/cy/tabs/index.js')
  const events = []
  const vm = { data: { tabs: [{ key: 'a' }, { key: 'b' }], active: 'a' }, triggerEvent(n, d) { events.push([n, d]) } }
  def.methods.onTab.call(vm, { currentTarget: { dataset: { key: 'b' } } })
  assert.deepEqual(events, [['change', { key: 'b' }]])
})

test('relations 两侧成对:cy-tabs / cy-pane 认 cy-sheet 与 cy-modal 为祖先,弹层认它们为后代', () => {
  const child = fit.childRelations()
  assert.deepEqual(Object.keys(child).sort(), ['../modal/index', '../sheet/index'])
  Object.values(child).forEach((r) => assert.equal(r.type, 'ancestor'))
  const host = {}
  child['../sheet/index'].linked.call(host, 'S')
  assert.equal(host._fitPopup, 'S')
  child['../sheet/index'].unlinked.call(host, 'other')
  assert.equal(host._fitPopup, 'S', '别的弹层卸载不清掉自己这层')
  child['../sheet/index'].unlinked.call(host, 'S')
  assert.equal(host._fitPopup, null)
  const pop = fit.popupRelations()
  assert.deepEqual(Object.keys(pop).sort(), ['../pane/index', '../tabs/index'])
  Object.values(pop).forEach((r) => assert.equal(r.type, 'descendant'))
  for (const rel of ['components/cy/tabs/index.js', 'components/cy/pane/index.js']) assert.match(read(rel), /relations: childRelations\(\)/)
  for (const rel of ['components/cy/sheet/index.js', 'components/cy/modal/index.js']) assert.match(read(rel), /relations: popupRelations\(\)/)
  for (const rel of ['components/cy/tabs/index.js', 'components/cy/pane/index.js', 'components/cy/sheet/index.js', 'components/cy/modal/index.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), rel)
  }
})

test('cy-pane.play:每次一条新指令,方向归一', () => {
  const def = loadComponent('components/cy/pane/index.js')
  const vm = { data: { _cmd: '' }, setData(p) { Object.assign(this.data, p) } }
  def.methods.play.call(vm, 5); assert.equal(vm.data._cmd, '1:1')
  def.methods.play.call(vm, -1); assert.equal(vm.data._cmd, '2:-1')
  def.methods.play.call(vm); assert.equal(vm.data._cmd, '3:0')
})

test('announceContentChange:找不到弹层(假页面 / 未挂载)什么都不做,也不抛', () => {
  assert.equal(fit.announceContentChange({}, '#x', 1), false)
  assert.equal(fit.announceContentChange({ selectComponent: () => null }, '#x', 1), false)
  let got = null
  const page = { selectComponent: (sel) => ({ sel, contentWillChange(d) { got = [sel, d]; return true } }) }
  assert.equal(fit.announceContentChange(page, '#tb-sheet', -1), true)
  assert.deepEqual(got, ['#tb-sheet', -1])
})

test('cy-sheet 模板:按钮区不在位移名单里;full / fixed / morph / 被压在下面的不参与', () => {
  const wxml = read('components/cy/sheet/index.wxml')
  const rise = /data-fitrise="([^"]+)"/.exec(wxml)[1].split(',')
  assert.deepEqual(rise, ['.sh__shell', '.sh__grip', '.sh__nav', '.sh__progress', '.sh__head', '.sh__body'])
  assert.equal(rise.includes('.sh__footer'), false, '底部按钮区不在名单里:全程不动')
  rise.forEach((sel) => assert.match(wxml, new RegExp('class="' + sel.slice(1) + '[ "]'), sel + ' 必须是模板里真实存在的节点'))
  assert.match(wxml, /data-fit="\{\{fit && variant !== 'full' && !fixed && !anchorSelector && !stacked && !_under\}\}"/)
  assert.match(wxml, /change:fitcmd="\{\{ft\.arm\}\}" fitcmd="\{\{_fitCmd\}\}" change:fitkey="\{\{ft\.key\}\}" fitkey="\{\{contentKey\}\}"/)
  assert.match(wxml, /data-rm="\{\{reducedMotion\}\}" data-off="\{\{_closing\}\}"/, '减动效与退场都要传到视图层')
  assert.match(wxml, /data-fithost="\.sh__panel" data-fitroot="\.sh" data-fitcls="sh--fitting"/)
  assert.match(wxml, /data-fitmode="bottom"/)
})

test('cy-modal 模板:✕ / 标题 / 正文跟上沿,按钮跟下沿(不在名单里),居中模式', () => {
  const wxml = read('components/cy/modal/index.wxml')
  const rise = /data-fitrise="([^"]+)"/.exec(wxml)[1].split(',')
  assert.deepEqual(rise, ['.mo__shell', '.mo__close', '.mo__title', '.mo__content'])
  rise.forEach((sel) => assert.match(wxml, new RegExp('class="' + sel.slice(1) + '[ "]'), sel))
  assert.match(wxml, /data-fitmode="center"/)
  const css = read('components/cy/modal/index.wxss')
  assert.match(css, /\.mo\.mo--fitting \.mo__content \{ flex-grow: 1; \}/, '钉在旧高度时按钮要留在卡片底')
})

test('采用方:背包页签与分身引导换步都在 setData 之前通知,且内容包在 cy-pane 里', () => {
  const bag = read('pages/play/utils/theme-backpack.js')
  const at = bag.indexOf('changeThemeBackpackTab(e) {')
  const body = bag.slice(at, bag.indexOf('},', at))
  assert.ok(body.indexOf("announceContentChange(this, '#tb-sheet'") > 0)
  assert.ok(body.indexOf('announceContentChange') < body.indexOf('this.setData('), '先通知再换内容')
  const bagView = read('pages/play/theme-backpack.wxml')
  // 2026-12-07:背包外壳改成 proto-bag 里的 proto-pop 底部卡,id 仍在这一层,页面还是 selectComponent('#tb-sheet')
  assert.match(bagView, /<proto-bag [^>]*id="tb-sheet"/)
  assert.match(bagView, /bind:close="closeThemeBackpack"/)
  // 2026-12-07 cloud-bag:背包内容由 components/proto-bag 排(原型 .bag2);页签经 bind:tab 回到 changeThemeBackpackTab(先通知弹层再换),
  // 换下来的内容在组件里自己从方向一侧滑入(原型 morphH,26px),页签栏在滑动块外面不跟着滑
  assert.match(bagView, /<proto-bag [^>]*bind:tab="changeThemeBackpackTab"/)
  const pbView = read('pages/playkit/components/proto-bag/index.wxml')
  assert.ok(pbView.indexOf('class="pb-tabs"') < pbView.indexOf('class="pb-body'), '页签栏留在滑动内容外面,不跟着滑')
  // proto/pop-1208:背包外壳是 proto-sheet(不是 cy-sheet),页面那一声通知由 proto-bag.contentWillChange 接住,转给自己的底部卡滑高度、并让新内容横向滑入
  const pb = read('pages/playkit/components/proto-bag/index.js')
  assert.match(pb, /contentWillChange\(dir\) \{[\s\S]*?selectComponent\('#pbSheet'\)[\s\S]*?sheet\.contentWillChange\(\)[\s\S]*?this\._slide\(dir > 0 \? 'r' : 'l'\)/)
  assert.match(pbView, /<proto-sheet show="\{\{sheetOn\}\}"[^>]* id="pbSheet" switching /)

  const npc = read('pages/merchant/decor/ai-npc/index.js')
  const go = npc.slice(npc.indexOf('_goIntro(step) {'), npc.indexOf('_introBeats(step) {'))
  assert.ok(go.indexOf("announceContentChange(this, '#ni-sheet', step > this.data.introStep ? 1 : -1)") > 0)
  assert.ok(go.indexOf('announceContentChange') < go.indexOf('this.setData('))
  const npcView = read('pages/merchant/decor/ai-npc/index.wxml')
  assert.match(npcView, /<cy-sheet id="ni-sheet" show="\{\{introVisible\}\}" inset footer /)
  assert.match(npcView, /<view slot="footer" class="ni-foot">\s*<view class="ni-btn" bindtap="nextIntro"/, '主按钮在 footer 里,换步时不动')
  assert.match(npcView, /<cy-pane class="ni-pane">/)
  for (const json of ['pages/play/index.json', 'pages/merchant/decor/ai-npc/index.json']) {
    assert.equal(JSON.parse(read(json)).usingComponents['cy-pane'], '/components/cy/pane/index')
  }
})
