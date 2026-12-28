'use strict'
/* 圣诞颂歌 · 边走边拾 + 单页收尾(业主 2026-12-14 第五版原型 proto-carol-items)。
 * 纯逻辑(排程触发 / 补发 / 补齐 / 背包与分享锁)+ 接线契约(到站弹窗无扫码、拾得卡、单页收尾、留一句、分享锁、素材走 OSS)。 */
require('../helpers/loaded-acts.js');
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
global.getApp = () => ({ globalData: {} })
const C = require('../../pages/playkit/utils/carol-items.js')

const PLAN = { v: 1, keyWalkM: 1500, picks: [
  { id: 'candle', p: 0.12, mode: 'walk' }, { id: 'tile', p: 0.3, mode: 'read' }, { id: 'scarf', p: 0.5, mode: 'walk' },
  { id: 'shilling', p: 0.7, mode: 'read' }, { id: 'crutch', p: 0.95, mode: 'walk' }] }

test('进度 = (路线进度 + 读到的进度) / 2;坐车少走的路由走完的站补上', () => {
  assert.equal(C.progress({ walked: 500, routeM: 1000, readP: 0.5 }), 0.5)
  assert.equal(C.progress({ walked: 0, routeM: 1000, stopsDone: 2, stopsTotal: 4, readP: 0.2 }), 0.35)
  assert.equal(C.progress({ walked: 5000, routeM: 1000, readP: 3 }), 1)
  assert.equal(C.progress(null), 0)
})

test('走路时的点只在走路时弹,读段落的点只在读到时弹;钥匙走满 1500 米', () => {
  const ctx = { walked: 400, routeM: 2000, readP: 0.2 }   // 进度 0.2
  assert.deepEqual(C.due(PLAN, [], ctx, 'walk'), ['candle'])
  assert.deepEqual(C.due(PLAN, [], ctx, 'read'), [])
  assert.deepEqual(C.due(PLAN, ['candle'], ctx, 'walk'), [])
  assert.deepEqual(C.due(PLAN, ['candle'], { walked: 1500, routeM: 6000, readP: 0 }, 'read'), ['key'])
})

test('到站补发:进度已过、还没弹的,不论走路 / 读段落都马上弹', () => {
  const ctx = { walked: 100, routeM: 4000, stopsDone: 3, stopsTotal: 4, readP: 0.3 }   // 进度 (0.75 + 0.3) / 2
  assert.deepEqual(C.due(PLAN, ['candle'], ctx, 'arrive'), ['tile', 'scarf'])
})

test('结局前补齐:还没弹过的依次弹出,钥匙一定在内;丢下的(找到过)不再弹', () => {
  assert.deepEqual(C.due(PLAN, ['candle', 'tile'], {}, 'final'), ['scarf', 'shilling', 'crutch', 'key'])
  assert.deepEqual(C.due(PLAN, ['candle', 'tile', 'scarf', 'shilling', 'crutch', 'key'], {}, 'final'), [])
})

test('背包 = 找到过且没丢;分享锁按找到过算(丢下也算),6 格', () => {
  const items = ['tile', 'scarf', 'candle', 'shilling', 'key', 'crutch'].map((id) => ({ id, name: id, kind: id === 'key' ? 'key' : 'keep', line: 'l' }))
  const v = C.view({ items, found: [{ id: 'tile', place: '愚园路', at: '19:26' }, { id: 'key', place: '', at: '20:07' }], dropped: ['tile'], bag: ['key'] })
  assert.deepEqual(v.bag.map((b) => b.id), ['key'])
  assert.equal(v.bag[0].from, '20:07')
  assert.equal(v.left, 4)
  assert.equal(v.cap, 6)
  assert.equal(v.shelf.find((s) => s.id === 'tile').got, true)
  assert.equal(v.shelf.find((s) => s.id === 'tile').from, '愚园路 · 19:26')
})

test('13 帧转动图:正面第 6 帧,每 14px 一帧,夹在 0–12', () => {
  assert.equal(C.framePos(C.FRONT), '50.00%')
  assert.equal(C.dragFrame(6, 28), 8)
  assert.equal(C.dragFrame(6, -500), 0)
  assert.equal(C.dragFrame(6, 500), 12)
})

test('道具拖动只更新位置，切换取消旧手势，转动图失败只降级当前道具一次', () => {
  const saved = global.Component
  let def
  global.Component = d => { def = d }
  try { require('../../pages/playkit/components/carol-item/index.js') } finally { global.Component = saved }
  const updates = []
  const item = { ...def.methods, data: { turn: true, reducedMotion: true }, setData(d) { updates.push(d); Object.assign(this.data, d) } }
  const touch = clientX => ({ touches: [{ clientX }] })
  def.lifetimes.attached.call(item)
  item.onDown(touch(0))
  item.onMove(touch(28))
  item.onMove(touch(28))
  item.onUp()
  item.onDown(touch(0))
  item.onMove(touch(14))
  assert.deepEqual(updates, [{ pos: C.framePos(8) }, { pos: C.framePos(9) }])
  item.data.item = 'key'
  def.observers.item.call(item, 'key')
  item.onMove(touch(42))
  assert.equal(updates.length, 3)
  assert.equal(updates[2].pos, C.framePos(C.FRONT))
  const fail = src => item.onSpriteError({ currentTarget: { dataset: { src } } })
  fail(C.sprite('scarf'))
  assert.equal(updates.length, 3)
  item.onDown(touch(0))
  fail(C.sprite('key'))
  assert.deepEqual(updates[3], { src: C.hero('key'), still: true })
  item.onMove(touch(28))
  item.onDown(touch(0))
  item.onMove(touch(28))
  fail(C.hero('key'))
  assert.equal(updates.length, 4)
  item.data.item = 'tile'
  def.observers.item.call(item, 'tile')
  assert.equal(item.data.src, C.sprite('tile'))
  assert.equal(item.data.still, false)
  assert.match(read('pages/playkit/components/carol-item/index.wxml'), /binderror="onSpriteError"/)
})

test('照片方阵 9 张以内 3 列、16 张以内 4 列;全国读数读不到不写 0', () => {
  assert.equal(C.photoRows(['a', 'b', 'c', 'd']).length, 2)
  assert.equal(C.photoRows(['a', 'b', 'c', 'd'])[1].cells.length, 3)
  assert.equal(C.photoRows(Array(10).fill('x'))[0].cells.length, 4)
  assert.equal(C.pulseLine({ trees: 0 }), '')
  assert.equal(C.pulseLine({ trees: 12408, cities: [{ lit: 3 }, { lit: 0 }] }), '全国 1 座城市 · 已点亮 12,408 棵树')
})

test('3D 物品走 OSS(xmas-end/items/),包里没有物品图', () => {
  assert.match(C.sprite('key'), /^https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\/upload\/xfer-20261207\/xmas-end\/items\/key\.webp$/)
  assert.match(C.hero('key'), /items\/key\.png$/)
  const imgs = []
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) { if (!/node_modules|miniprogram_npm/.test(e.name)) walk(f) } else if (/(tile|scarf|candle|shilling|crutch)\.(webp|png)$/.test(e.name)) imgs.push(f) })
  walk(path.join(ROOT, 'pages/playkit'))
  assert.deepEqual(imgs, [])
})

test('到站:圣诞颂歌是一个弹窗,只有导航 / 我已到达,没有扫码;别的主题仍是原来的站卡', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-carol-arrive wx:if="\{\{kitReady && sheet\.show && carol && mode!=2 && carolSheet != sheet\.node\.nodeId\}\}"[^>]*bind:go="carolGo"/)
  assert.match(wxml, /class="sheet [^"]*" wx:if="\{\{sheet\.show && !\(carol && mode!=2 && carolSheet != sheet\.node\.nodeId\)\}\}"/)
  const pop = read('pages/playkit/components/carol-arrive/index.wxml')
  assert.match(pop, /class="lk-pop ks"/)
  assert.match(pop, />导航</)
  assert.match(pop, />我已到达</)
  assert.doesNotMatch(pop, /扫码|scan/i)
  assert.equal(JSON.parse(read('pages/playkit/components/carol-arrive/index.json')).styleIsolation, 'apply-shared')
  const json = JSON.parse(read('pages/play/index.json'))
  for (const k of ['cy-carol-arrive', 'cy-carol-pick']) assert.equal(json.componentPlaceholder[k], 'view')
})

test('拾得卡:弹出就记拾到(没处理 = 放进背包),丢下再记丢下;钥匙只有「放进背包」', () => {
  const js = read('pages/playkit/components/carol-pick/index.js')
  assert.match(js, /this\._post\(id, 'found', true\)/)
  assert.match(js, /it\.kind === 'key' \? \[\{ text: '放进背包', value: 'keep' \}\]/)
  assert.match(js, /onClose\(\) \{ this\._close\(\); \}/)
  const wxml = read('pages/playkit/components/carol-pick/index.wxml')
  assert.match(wxml, /<cy-carol-item item="\{\{cur\.id\}\}"[^>]*turn/)
})

test('单页收尾在 xmas-finale 里(不加新路由):本局拾得 → 留一句 → 礼物 → 金字 → 已完成', () => {
  const fin = read('pages/playkit/components/xmas-finale/index.js')
  assert.match(fin, /this\._later\(\(\) => this\._pages\(\), 420\)/)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /<cy-carol-end wx:if="\{\{stage === 'pages'\}\}"[^>]*bind:done="keepCard"/)
  const end = read('pages/playkit/components/carol-end/index.wxml')
  assert.match(end, /pg === 'summary'/)
  assert.match(end, /结束游戏/)
  assert.doesNotMatch(end, /ce-dots|translateX/)
  assert.match(end, /<text class="ce-merry \{\{gold \? 'on' : ''\}\}">圣诞快乐<\/text>/)   // 2026-12-18 业主:黑底白字,不要手写金字视频
  assert.match(end, /已完成/)
  assert.match(end, /maxlength="40"/)
  assert.match(end, />给明年的自己</)
  assert.match(end, />给陌生人</)
  assert.match(end, /to === 'self' \? '收好' : '放到树下'/)
  assert.ok(end.includes("'还差 ' + left + ' 件'"))
  const js = read('pages/playkit/components/carol-end/index.js')
  assert.ok(js.includes("if (photos.length) this._steps.push('photos')"))
  assert.match(js, /if \(this\.data\.locked\) \{ toast\(this\.data\.left \? '集齐 6 件才能保存'/)
  assert.match(js, /\/api\/xmas-card\/wish', \{ routeSessionId: info\.routeSessionId, text, to, photo: pick \}/)
})

test('背包:圣诞颂歌的六格由 carol 属性占「物品」页,丢弃交给 carol-pick;钥匙没有丢弃', () => {
  const js = read('pages/playkit/components/proto-bag/index.js')
  assert.match(js, /canDiscard: it\.kind !== 'key'/)
  assert.match(js, /this\.triggerEvent\('carol', \{ id: d\.id \}\)/)
  assert.match(read('pages/play/theme-backpack.wxml'), /carol="\{\{carol && carolBag \|\| null\}\}" bind:carol="onCarolDrop"/)   // Q77e:第一次回包前 carolBag 未定义,递 null 不递 undefined
})

test('只用 motion token,不手写贝塞尔曲线', () => {
  for (const f of ['carol-end', 'carol-item', 'carol-pick', 'carol-arrive']) assert.doesNotMatch(read('pages/playkit/components/' + f + '/index.wxss'), /cubic-bezier/)
})

/* ---------- 审查修复 2026-12-14 ---------- */
test('#2 排程第一次没读到:放开局号,退避后下一次 ctx 重读(2.5s 起翻倍,最多 60s)', () => {
  const js = read('pages/playkit/components/carol-pick/index.js')
  assert.match(js, /if \(Date\.now\(\) < \(this\._wait \|\| 0\)\) return;/)
  assert.match(js, /if \(res\._err !== undefined\) \{ this\._run = null; this\._back = Math\.min\(60000, \(this\._back \|\| 2500\) \* 2\);/)
})

test('#8 拾得 / 丢下回包带序号,先发后到的旧回包不盖新的', () => {
  const js = read('pages/playkit/components/carol-pick/index.js')
  assert.match(js, /const seq = this\._seq = \(this\._seq \|\| 0\) \+ 1;/)
  assert.match(js, /if \(seq !== this\._seq\) return true;/)
})

test('#3 重进走完的局:只圣诞颂歌、一局只放一次(本机按局记);没有排程直接收尾页;结尾时不弹拾得;分享前重读六件', () => {
  const fin = read('pages/playkit/components/xmas-finale/index.js')
  assert.match(fin, /if \(!XP\.isCarol\(String\(info\.runKey\)\.split\(':'\)\[0\]\) \|\| seen\[info\.runKey\]\) \{ this\.keepCard\(\); return; \}/)
  assert.match(fin, /wx\.setStorageSync\(K, seen\)/)
  const end = read('pages/playkit/components/carol-end/index.js')
  assert.match(end, /if \(r\.plan\) this\._shelf\(C\.view\(r\)\);\s*else if \(r\._err === undefined\) this\.done\(\);/)
  assert.match(end, /openGift\(\) \{[\s\S]*?C\.req\('\/api\/xmas-card\/items'[\s\S]*?this\._shelf\(C\.view\(r\)\);[\s\S]*?this\._share\(\);/)
  assert.match(end, /run && seen\[info.runKey\]/)
  assert.match(read('pages/play/index.wxml'), /<cy-carol-pick wx:if="\{\{kitReady && carol && carolCtx && !xmasFinale\.show\}\}"/)
})

test('#7 要申诉 / 改去别站 / 要现场核验时回原站卡;#12 到站完成就补发', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /carolSheet: guard && \(guard\.appealable \|\| \(guard\.fallbacks \|\| \[\]\)\[0\]\) \? guard\.nodeId : ''/)
  assert.match(js, /'sheet\.node': node, carolSheet: node\.nodeId \}/)
  assert.match(js, /this\.rebuild\(\); this\._carolTick\(\);/)
})

test('请求共用一处:网络失败提示一次,业务拒绝把原话交回', async () => {
  let opts
  global.getApp = () => ({ globalData: {}, sendRequest: (o) => { opts = o } })
  const p = C.req('/api/xmas-card/items', { routeSessionId: 1 })
  opts.success({ code: 500, msg: '没有找到这一局' })
  assert.deepEqual(await p, { _err: '没有找到这一局' })
  const q = C.req('/api/xmas-card/items', {})
  opts.success({ code: 200, data: { plan: null } })
  assert.deepEqual(await q, { plan: null })
  global.getApp = () => ({ globalData: {} })
})

/* ---------- 设计 / 玩法审计修复 2026-12-14 ---------- */
test('A2 页面忙(章节门 / 开始弹窗 / 站卡 / 离开确认)时拾得卡等着,一次只动一张', () => {
  // 1.06 业主「不要一下子弹一堆」:相机 / 玩法 / 地图 / 选章 / 工具 / 勋章 / 完成页开着时也等
  assert.match(read('pages/play/index.wxml'), /busy="\{\{chapterGate\.show \|\| kitStart\.show \|\| sheet\.show \|\| leavePop\.show \|\| playKit\.show \|\| advancedPlay\.show \|\| mapPopup\.show \|\| chapterPick\.show \|\| sessionToolsOpen \|\| medal\.show \|\| showFinish \|\| storyMap \|\| pSheet \|\| journeyRewards\.show \|\| carolTreesShow[^"]*\}\}"/)   // z40 Q85b:底部卡开着也算忙
  const js = read('pages/playkit/components/carol-pick/index.js')
  assert.match(js, /busy\(v\) \{ if \(v\) this\._park\(\); else this\._next\(\); \}/)   // 1.06:门后到也先收起拾得卡
  assert.match(js, /if \(this\.data\.busy \|\| this\._saving \|\| this\.data\.show \|\| this\.data\.cur\) return;/)
})

test('A9 拾到先悄悄存上再弹,n / 6 按存下的算;存不上 15 秒后再试,不弹「网络不好」', () => {
  const js = read('pages/playkit/components/carol-pick/index.js')
  assert.match(js, /this\._post\(id, 'found', true\)\.then\(\(ok\) => \{/)
  assert.match(js, /const n = \(this\._res\.found \|\| \[\]\)\.length;/)
  assert.match(js, /C\.req\('\/api\/xmas-card\/items', \{ routeSessionId: this\._run \}, true\)/)
  assert.match(read('pages/playkit/utils/carol-items.js'), /fail: \(\) => \{ if \(!quiet\) toast\(/)
})

test('A3 / A4 单页留言不会被碰空白误关，上一步再返回仍有草稿，输入框 fixed', () => {
  const wxml = read('pages/playkit/components/carol-end/index.wxml')
  assert.doesNotMatch(wxml, /kicker="留一句"/)
  assert.match(wxml, /<textarea class="ce-m__in" fixed="\{\{true\}\}"/)
  const end = carolComponent('playkit/components/carol-end')
  Object.assign(end.data, { reducedMotion: true, shelf: [{}], text: '留给明年', pick: 'photo' })
  end._steps = ['items']
  end._buzz = () => {}
  end.next()
  end.back()
  end.next()
  assert.equal(end.data.pg, 'message')
  assert.equal(end.data.text, '留给明年')
  assert.equal(end.data.pick, 'photo')
})

test('A5 到站弹窗跟着站卡的 280ms 收起淡出;A10 关闭钮命中区 88rpx', () => {
  assert.match(read('pages/playkit/components/carol-arrive/index.wxml'), /\{\{on && !out \? 'is-on' : ''\}\} \{\{out \? 'is-out' : ''\}\}/)
  assert.match(read('pages/play/index.wxml'), /<cy-carol-arrive [^>]*out="\{\{sheetOut\}\}"/)
  assert.match(read('pages/play/play-stage.wxss'), /\.ks__x::after \{[^}]*width: 88rpx; height: 88rpx;/)
})

test('A6 / A7 留一句收回去以后分享卡才出来,分享卡收回去以后才可结束;A8 读不到六件再试一次,再用游玩页的;A13 没有祝福不出那一页', () => {
  const js = read('pages/playkit/components/carol-end/index.js')
  assert.match(js, /const wait = this\.data\.msgShow && !this\.data\.reducedMotion \? OUT_MS : 0;/)
  assert.match(js, /this\.setData\(\{ shareOut: true \}\);[\s\S]*?this\._later\(hide, OUT_MS\);/)
  assert.match(js, /if \(this\._done \|\| this\.data\.shareShow \|\| this\._gone\) return/)
  assert.match(js, /else if \(r\._err === undefined\) this\.done\(\);\s*else if \(again\) load\(false\);/)
  assert.match(js, /info\.bag && info\.bag\.shelf && info\.bag\.shelf\.length\) this\._shelf\(info\.bag\)/)
  assert.match(js, /if \(list\.length[\s\S]*?this\._steps\.push\('wishes'\)/)
})

test('A12 用时按这一局的计时(暂停不算);A14 门的状态空值不算变化;B15 看不见的东西不换端点', () => {
  const xp = read('pages/play/utils/xmas-play.js') + read('pages/playkit/utils/xmas-play-acts.js')
  assert.match(xp, /this\._runElapsedSeconds \? this\._runElapsedSeconds\(\) : 0/)   // 1.06:与通关页同一个用时
  assert.match(xp, /\(o\.door \|\| ''\) !== \(b\.door \|\| ''\)/)
  const item = read('pages/playkit/components/carol-item/index.js')
  assert.match(item, /if \(!this\._gone && this\._vis\) this\.setData/)
  assert.match(item, /this\._io\.disconnect\(\)/)
})

// 组件夹具仅验证展示层事件，不发起拾得请求。
function carolComponent(file) {
  let def
  const key = require.resolve('../../pages/' + file + '/index.js')
  const prev = global.Component, behavior = global.Behavior
  try {
    global.Component = spec => { def = spec }
    global.Behavior = spec => spec
    delete require.cache[key]
    require(key)
  } finally {
    delete require.cache[key]
    if (prev) global.Component = prev
    else delete global.Component
    if (behavior) global.Behavior = behavior
    else delete global.Behavior
  }
  return {
    ...def.methods, observers: def.observers, data: { ...def.data },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() },
  }
}

test('背包计数以发现过为准，丢弃不回退；非圣诞保持原容量', () => {
  const c = carolComponent('playkit/components/proto-bag')
  c.data.carol = { found: ['key', 'tile'], cap: 6, used: 1, bag: [{ id: 'key', name: '库房钥匙' }] }
  const render = c.observers['bag, lookClass, nodes, city'].bind(c)
  render({}, '', [], '')
  assert.equal(c.data.counts.found, 2)
  assert.equal(c.data.counts.items, 2)   // 2026-12-18:每条圣诞路线都配胶片相机(拍 5 棵圣诞树)
  assert.equal(c.data.pips.filter((p) => p.on).length, 2)
  c.data.carol = null
  render({ used: 1, capacity: 3 }, '', [], '')
  assert.deepEqual(c.data.pips.map((p) => p.on), [true, false, false])
  assert.equal(new Set(c.data.pips.map((p) => p.k)).size, 3)   // Q77e:每格独立 wx:key
})

test('只有确认放进背包才从弹窗中心飞入，减少动态效果时跳过', () => {
  const c = carolComponent('playkit/components/carol-pick'), events = []
  const q = { select() { return q }, boundingClientRect(cb) { cb({ left: 8, width: 80, top: 10, height: 50 }); return q }, exec() {} }
  c.createSelectorQuery = () => q
  c.triggerEvent = (name, detail) => events.push([name, detail])
  c._close = () => { c.data.show = false }
  c.data.cur = { id: 'key', name: '库房钥匙' }
  c.data.show = true
  c.onAct({ detail: { value: 'keep' } })
  c.onAct({ detail: { value: 'keep' } })
  c.data.show = true
  c.data.reducedMotion = true
  c.onAct({ detail: { value: 'keep' } })
  assert.deepEqual(events, [['stow', { id: 'key', name: '库房钥匙', x: 48, y: 35 }]])
})

test('拾得卡在场时，退出确认和钟声排队去重；退出确认收起后才处理钟声', () => {
  const page = {
    ...require('../../pages/play/utils/xmas-play').methods(),
    ...require('../../pages/play/utils/play-look').methods(),
    data: { carol: true, leavePop: {} },
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        if (key.startsWith('leavePop.')) this.data.leavePop[key.slice(9)] = value
        else this.data[key] = value
      }
    },
  }
  let bells = 0
  page._ringCarol = () => { bells++ }
  page.onCarolOverlay({ detail: { active: true } })
  page.openLeaveConfirm()
  page.openLeaveConfirm()
  assert.ok(page.data.carolWaiting && !page.data.leavePop.show)
  assert.equal(page._queueCarol('bell'), true)
  page.onCarolOverlay({ detail: { active: false } })
  const c = carolComponent('playkit/components/carol-pick')
  c.triggerEvent = name => { if (name === 'drain') page.drainCarol() }
  c.data.waiting = true
  c._next()
  assert.equal(page.data.leavePop.show, true)
  assert.equal(bells, 0)
  c.data.busy = true
  c._next()
  assert.equal(bells, 0)
  page.data.leavePop.show = c.data.busy = false
  c._next()
  assert.equal(bells, 1)
  assert.equal(page.data.carolWaiting, false)
})

test('夜间提示先退出，才打开一次照片卡；不与收藏卡重叠', () => {
  const c = carolComponent('playkit/components/xmas-finale')
  c.data.stage = 'done'
  const tasks = []
  c._later = fn => tasks.push(fn)
  c._buzz = () => {}
  c.selectComponent = () => ({ data: { show: true }, close() {} })
  c.openLottery()
  c.openLottery()
  c.openCards()
  assert.equal(c.data.stage, 'done')
  assert.ok(!c.data.lotShow)
  assert.equal(tasks.length, 1)
  tasks[0]()
  assert.ok(c.data.lotShow && c.data.nightSeen)
})

test('关闭夜间提示后，打开再关闭照片卡不重复挂载或上报', () => {
  const c = carolComponent('playkit/components/xmas-finale')
  Object.assign(c.data, { stage: 'done', reducedMotion: true, info: { night: true } })
  c._buzz = () => {}
  c.selectComponent = () => ({ data: { show: false } })
  c.openLottery()
  c.closeLottery()
  assert.ok(!c.data.lotShow && c.data.nightSeen)
  assert.match(read('pages/playkit/components/xmas-finale/index.wxml'), /!lotShow && !nightSeen/)
})

test('过时或已响过的钟声不阻塞后面的退出确认，圣诞混音不再另起钟声音轨', () => {
  const gate = require('../../utils/xmas-gate')
  const bell = gate.bell, calls = []
  try {
    gate.bell = (notify, sound) => { calls.push(sound) }
    const page = {
      ...require('../../pages/play/utils/xmas-play').methods(),
      data: { carol: true, carolWaiting: true, themeBgmOn: true },
      _carolWaiting: ['bell', 'leave'],
      setData(patch) { Object.assign(this.data, patch) },
    }
    page.drainCarol()
    assert.deepEqual(calls, [false])
    assert.equal(page.data['leavePop.show'], true)
    assert.equal(page.data.carolWaiting, false)
    assert.deepEqual(page._carolWaiting, [])
  } finally { gate.bell = bell }
})

test('结局镜头只认当前局的服务端 A/B，开门回执先于混音，重复 ready 不重播', () => {
  const XP = require('../../pages/play/utils/xmas-play')
  const gate = require('../../utils/xmas-gate')
  assert.ok(gate.MEDIA)
  // 1.06 iPhone 走查:线上 /ending 回的是小写 xmas_past / xmas_future,两种写法都要放片
  for (const [code, side] of [['XMAS_PAST','B'], ['XMAS_FUTURE','A'], ['xmas_past','B'], ['xmas_future','A']]) {
    const calls = []
    let active = true
    const page = {
      ...XP.methods(), _lifeEndingMeta: { code },
      data: { carol: true, chapter: { ending: true }, carolBag: { found: ['key'], shelf: [] } },
      setData(patch) { Object.assign(this.data, patch) },
      openChapterFull() { calls.push('choice') },
      _narration() { return { playMix({ url }) { calls.push(url) } } },
      selectComponent() { return { start() { calls.push('film') } } },
    }
    const chapter = { audioUrl: 'previous', videoUrl: 'old', blocks: [{ type: 'text', voice: 'old' }] }
    page._prepareCarolEnding(chapter, () => active)
    page._openCarolEnding()
    assert.deepEqual(calls, ['choice'])
    assert.equal(page.data.carolFilm, undefined)
    assert.equal(chapter.audioUrl, '')
    assert.equal(chapter.videoUrl, '')
    const mixed = gate.MEDIA + 'ending-' + side + '.m4a'
    assert.equal(chapter.blocks[0].voice, mixed)
    page.data.carolBag.door = 'open'
    page._openCarolEnding()
    assert.equal(page.data.carolFilm.side, side)
    assert.equal(page.data.carolFilm.door, true)
    active = false
    page.onCarolFilmReady()
    assert.deepEqual(calls, ['choice'])
    active = true
    page.onCarolFilmReady()
    page.onCarolFilmReady()
    assert.deepEqual(calls, ['choice', mixed, 'film'])
  }
})

test('礼物只在核实本局六件并主动查看后出码，拒绝跨局回执，失败不自动重试，绝不核销', async () => {
  const prev = C.req, env = global.wx
  const calls = []
  const x = carolComponent('playkit/components/carol-end')
  x._buzz = () => {}
  const info = { topicId: '9920001', routeSessionId: '127', runKey: '9920001:127' }
  Object.assign(x.data, { info, reducedMotion: true, pg: 'summary' })
  const items = ['key', 'tile', 'scarf', 'shilling', 'crutch', 'candle'].map(id => ({ id }))
  let count = 5, res
  try {
    global.wx = { showToast() {} }
    C.req = async (url, data) => {
      calls.push({ url, data })
      if (url.endsWith('/items')) return { plan: [{}], items, found: items.slice(0, count) }
      return res
    }
    x.openGift()
    await Promise.resolve()
    assert.equal(x.data.locked, true)
    x.claim()
    assert.equal(calls.length, 1)
    x.closeGift()
    count = 6
    x.openGift()
    await Promise.resolve()
    assert.equal(x.data.locked, false)
    assert.equal(calls.length, 2)
    for (res of [{ _err: '' }, { code: 'OTHER', routeSessionId: '128', topicId: info.topicId }, { code: 'OTHER', routeSessionId: '127', topicId: '1234' }]) {
      const before = calls.length
      x.claim()
      x.claim()
      await Promise.resolve()
      assert.equal(x.data.code, '')
      assert.equal(calls.length, before + 1)
    }
    res = { code: 'RECEIPT', topicId: 9920001, routeSessionId: 127, redeemed: true }
    x.claim()
    await Promise.resolve()
    assert.equal(x.data.code, res.code)
    assert.equal(x.data.redeemed, true)
    x.claim()
    assert.equal(calls.length, 6)
    assert.ok(calls.slice(2).every(c => c.url === '/api/xmas-card/claim-code' && c.data.routeSessionId === info.routeSessionId))
  } finally { C.req = prev; global.wx = env; x._clear() }
})

test('金字只在礼物收起后播放一次，完成票可回原票夹，跨入口落回本主题', () => {
  const previous = global.wx, previousPages = global.getCurrentPages
  const calls = []
  try {
    const c = carolComponent('playkit/components/carol-end')
    c.data.reducedMotion = true
    c.data.shareShow = true
    c.triggerEvent = name => calls.push(name)
    c.done()
    assert.deepEqual(calls, [])
    c.closeGift()
    c.done()
    c.done()
    assert.equal(c.data.pg, 'gold')
    c.ticket()
    assert.equal(c.data.pg, 'ticket')
    c.wallet()
    c._clear()
    const fin = carolComponent('playkit/components/xmas-finale')
    fin.data.info = { topicId: '9920001' }
    global.wx = { navigateBack() { calls.push('back') }, redirectTo({url}) { calls.push(url) } }
    global.getCurrentPages = () => [{ route: 'subpackageMember/signup/index' }, { route: 'pages/play/index' }]
    fin.onWallet()
    global.getCurrentPages = () => [{ route: 'pages/play/index' }]
    fin.onWallet()
    assert.deepEqual(calls, ['gold', 'wallet', 'back', '/subpackageMember/signup/index?topicId=9920001'])
  } finally {
    global.wx = previous
    global.getCurrentPages = previousPages
  }
})

test('票夹先用原封面和玻璃卡带，点击圣诞票开始游戏后才挂载夜景', () => {
  const wallet = read('subpackageMember/signup/index.wxml')
  assert.match(wallet, /glassOn && gbgA/)
  assert.doesNotMatch(wallet, /wallet\.jpg|carolSky/)
  assert.match(wallet, /<video wx:if="{{carolStage && carolStage < 4 && ticketList\[currentSwiperTicket\]\.wCarol}}" id="skyFilm"/)
})

test('开门后按年份播放全屏原片，混音过了 15.9 秒也必须等到片尾', () => {
  const saved = global.wx
  global.wx = { getWindowInfo: () => ({windowWidth:390, windowHeight:844}), createVideoContext: () => ({ play() {}, pause() {} }) }
  try {
    for (const side of ['A', 'B']) {
      const c = carolComponent('playkit/components/carol-film')
      c.data.film = { side, door: true, from: { x: 300, y: 80 } }
      let time = 0, ended = false
      c.triggerEvent = name => { ended = name === 'end' }
      function tick(t) { time = t; c._step(); clearTimeout(c._tick) }
      c.start({ held: () => false, mixTime: () => time })
      clearTimeout(c._tick)
      const names = c.data.clips.map(v => v.url.split('/').pop())
      assert.deepEqual(names, side === 'A'
        ? ['door-A.mp4', 'light-2027.mp4', 'shop-2027.mp4']
        : ['door-B.mp4', 'city-2026.mp4'])
      const advance = i => c.advance({currentTarget:{dataset:{i}}})
      tick(4.6)
      advance(0)
      advance(0)
      assert.equal(c.data.at, 1)
      if (side === 'A') {
        tick(8.4)
        advance(1)
        tick(12.2)
        advance(2)
        tick(15.1)
        assert.equal(ended, false)
        tick(16)
      } else {
        tick(16)
        tick(42.6)
        assert.equal(ended, false)
        assert.equal(c.data.fading, false)
        advance(1)
        tick(43)
        assert.equal(c.data.fading, true)
        assert.equal(ended, false)
        tick(44)
      }
      assert.equal(ended, true)
    }
    assert.match(read('pages/playkit/components/carol-film/index.wxml'), /object-fit="cover" muted="{{true}}"/)
  } finally { global.wx = saved }
})

test('1.06 iPhone 走查:重进已通关的局,结局先于背包回包 —— 等背包回来再开演,带钥匙开过门就有开门镜头', () => {
  const XP = require('../../pages/play/utils/xmas-play')
  const page = {
    ...XP.methods(), _lifeEndingMeta: { code: 'xmas_past' },
    data: { carol: true, chapterFull: true, chapter: { ending: true }, carolBag: { cap: 6, used: 0, bag: [], found: [], shCamera: true } },
    setData(patch) { Object.assign(this.data, patch) },
    openChapterFull() {}, createSelectorQuery() { return { select() { return { boundingClientRect(cb) { return { exec() { cb(null) } } } } } } },
  }
  page._prepareCarolEnding({ blocks: [] }, () => true)
  page._openCarolEnding()
  assert.equal(page.data.carolFilm, undefined, '种子背包(无 shelf)时先不开演')
  page.onCarolBag({ detail: { shelf: [], bag: ['key'], found: ['key'], door: 'open' } })
  assert.equal(page.data.carolFilm.side, 'B')
  assert.equal(page.data.carolFilm.door, true, '背包回来:开过门、有钥匙 → 开门镜头')
  clearTimeout(page._carolBagT)
})
