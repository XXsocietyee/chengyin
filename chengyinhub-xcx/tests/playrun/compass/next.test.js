'use strict'
// 罗盘弹出下一站：什么时候出、收、落，点下去叫谁。node --test tests/playrun/compass/next.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, N, X } = require('./kit.js')
const use = (t, o) => { const w = open(o).go(100); t.after(() => w.close()); return w }

test('第一段出完、往下滑过一下就出；没滑停 3 秒也出', (t) => {
  let w = use(t); w.go(600); assert.equal(w.mode, 'dial'); w.scroll(60).go(100); assert.equal(w.mode, 'dial', '还在滑'); w.go(200); assert.equal(w.mode, 'open')
  w.close(); w = use(t); w.go(2700); assert.equal(w.mode, 'dial'); w.go(500); assert.equal(w.mode, 'open')
})
test('第一段还在写：等它写完', (t) => {
  const w = use(t); w.d.chapterParas[0].in = false; w.scroll(60).go(6000); assert.equal(w.mode, 'dial')
  w.d.chapterParas[0].in = true; w.go(300); assert.equal(w.mode, 'open')
})
const BUSY = { 开局没走完: (w) => { w.d.order = 'dice' }, 封面: (w) => { w.d.chapterGate = { show: true } }, 弹层: (w) => { w.d.sheet = { show: true } }, 背包: (w) => { w.d.themeBackpackOpen = true }, 工具: (w) => { w.d.sessionToolsOpen = true }, 收下: (w) => { w.d.frag = { show: true } }, 宠物说话: (w) => { w.page._diceStage = { selectComponent: () => ({ data: { say: '走吧' } }) } }, 题: (w) => { w.d.dice.scene = 'quiz' }, 章名入场: (w) => { w.d.chEnter = 'in' }, 故事没开: (w) => { w.d.chapterFull = false } }
Object.entries(BUSY).forEach(([k, f]) => test('不出：' + k, (t) => { const w = use(t); f(w); w.scroll(60).go(8000); assert.equal(w.mode, 'dial') }))
test('在家的那一章、预览、没有下一站：不出', (t) => {
  for (const f of [(d) => { d.chapter.home = true }, (d) => { d.nextNode = { nodeId: 1, home: true } }, (d) => { d.nodes.forEach((n) => { n.lat = n.lng = 0; n.address = '' }) }, (d) => { d.isPreview = true }, (d) => { d.nextNode = null }, (d) => { d.allDone = true }]) {
    const w = open(); f(w.d); w.go(100).scroll(60).go(5000); assert.equal(w.mode, 'dial'); assert.ok(!w.card); w.close()
  }
})
test('缩回：6 秒没碰、点别处、接着往下滑；自己只出一次，点罗盘再展开', (t) => {
  const w = use(t); w.scroll(60).go(700); assert.equal(w.mode, 'open'); w.go(5800); assert.equal(w.mode, 'open'); w.go(400); assert.equal(w.mode, 'dial')
  w.scroll(200).go(9000); assert.equal(w.mode, 'dial', '不会自己再出'); w.c.act('next-dial'); assert.equal(w.mode, 'open', '点下去马上展开')
  w.c.touch(); assert.equal(w.mode, 'dial'); w.page.onStoryTap(); assert.equal(w.did('翻页'), 0, '那一下只收卡'); w.page.onStoryTap(); assert.equal(w.did('翻页'), 1)
  w.c.act('next-dial'); w.scroll(210); assert.equal(w.mode, 'open', '抖一下不算'); w.scroll(240); assert.equal(w.mode, 'dial')
  w.c.act('next-dial'); w.d.sheet = { show: true }; w.go(100); assert.equal(w.mode, 'dial', '弹层开了就收')
})
test('到了的那张不因为 6 秒没碰就收', (t) => { const w = use(t); w.d.flowCompass = { needle: 1, state: 'here', text: '到了' }; w.scroll(60).go(9000); assert.equal(w.mode, 'open') })
test('换站：旧的先收，新的一站再出一次', (t) => {
  const w = use(t); w.scroll(60).go(700); assert.equal(w.card.id, 1)
  w.d.nodes[0].done = true; w.d.nextNode = w.d.nodes[1]; w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.card.id, 2); w.scroll(120).go(2600); assert.equal(w.mode, 'open'); assert.equal(w.card.name, '第2件')
})
test('三种状态：远有分钟和针；到了；没定位不写分钟、针不转、卡更高', (t) => {
  const w = use(t); w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle, w.d.dice.seatH], ['far', 2, 40, 88])
  w.d.flowCompass = { needle: 40, state: 'here', text: '到了' }; w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle], ['near', 0, null])
  w.d.flowCompass = { needle: null, state: 'far', text: '' }; w.d.gpsOk = false; w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle, w.d.dice.seatH], ['noloc', 0, null, 108])
  assert.equal(N.where({ gpsOk: true, flowCompass: { needle: 3, state: 'far', text: '1.2 公里' } }, { lat: 1, lng: 1 }, {}).min, 15)
  const s = use(t, { W: 320 }); s.go(100); assert.equal(s.d.dice.seatH, 84); s.d.gpsOk = false; s.go(100); assert.equal(s.d.dice.seatH, 116)
})
test('高度在卡一挂上就写，不等弹出来', (t) => { const w = use(t); w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.d.dice.seatH, 88) })
test('goStop：叫的是这一站；true 接住、别的不算；没有它走原来到站那一条；「去这里」不叫它', (t) => {
  const asked = []; let back = true; const w = use(t, { page: { goStop: (id) => { asked.push(id); return back } } }); w.go(100)
  assert.equal(w.c.here(), true); back = undefined; assert.equal(w.c.here(), false); assert.deepEqual(asked, [1, 1]); w.c.act('next-go'); assert.equal(w.did('地图'), 1); assert.equal(asked.length, 2); assert.equal(w.did('到站'), 0)
  const v = use(t); v.go(100); v.c.act('next-here'); assert.equal(v.did('到站'), 1)
  const said = [], u = use(t, { dice: { way: { stop: { id: 1 } } }, page: { _wayStopTap: (x) => said.push(x) } }); u.go(100); u.c.act('next-here'); u.c.act('next-go'); assert.deepEqual(said, ['stop-arrive', 'stop-how'])
})
test('going 四种：sent、wait 时再按不重复叫；late 再点还是 goStop；别的站的不认', (t) => {
  let n = 0; const w = use(t, { page: { goStop: () => { n += 1; return true } } }); w.go(100)
  for (const [g, want, calls] of [[{ id: 1, state: 'sent' }, 'sent', 0], [{ id: '1', state: 'wait' }, 'wait', 0], [{ id: 1, state: 'late' }, 'late', 1], [null, '', 1], [{ id: 2, state: 'wait' }, '', 1]]) { n = 0; w.d.dice.going = g; w.go(100); assert.equal(w.card.going, want); w.c.act('next-here'); assert.equal(n, calls, want) }
})
test('gate：真就先把字淡掉再落进空位，假就收回罗盘；没有空位不落、不报错', (t) => {
  const w = use(t); w.go(100); w.d.dice.gate = true; w.go(3000); assert.equal(w.mode, 'dial', '没有 #nextSeat')
  w.page.seat = { left: 16, top: 500, width: 358, height: 88 }; w.scroll(900); w.log.length = 0; w.go(700)
  assert.equal(w.mode, 'end'); assert.deepEqual([w.card.seat.x, w.card.seat.y, w.card.seat.s], [16, 500, 900])
  const at = (f) => w.log.findIndex((x) => x && f(x)); assert.ok(at((x) => /opacity:0/.test(x.soft)) < at((x) => x.next && x.next.mode === 'end'), '字先淡'); assert.match(w.d.dice.soft, /opacity:0/); w.go(700); assert.ok(!/opacity:0/.test(w.d.dice.soft), '落好了字回来')
  const n = w.log.length; for (let i = 1; i < 9; i += 1) w.scroll(900 + i * 5).go(100); assert.ok(!w.log.slice(n).some((x) => x && x.next && JSON.stringify(x.next) !== JSON.stringify(w.card)), '滑的时候卡的数据不变')
  w.d.dice.gate = false; w.go(100); assert.equal(w.mode, 'dial'); assert.ok(!w.d.dice.soft)
})
test('展开着空位进了屏：同一张卡直接飞下去；落着的时候滑动不收', (t) => {
  const w = use(t); w.scroll(60).go(700); assert.equal(w.mode, 'open'); w.page.seat = { left: 16, top: 500, width: 358, height: 88 }; w.d.dice.gate = true; w.go(800); assert.equal(w.mode, 'end'); w.scroll(120); w.go(7000); assert.equal(w.mode, 'end')
})
test('展开着正文从卡下面开始，收了还原', (t) => {
  const w = use(t); w.go(100); const e = { top: 160, bottom: 150 }; assert.deepEqual(w.c.edge(e), e); w.c.act('next-dial'); assert.deepEqual(w.c.edge(e), { top: 243, bottom: 150 }); w.c.touch(); assert.deepEqual(w.c.edge(e), e)
})
test('罗盘在卡开着时点：开路线弹层；卡只有一个节点，页面上只挂一处，原来的罗盘这时藏着', (t) => {
  const w = use(t); w.go(100); w.c.act('next-dial'); w.c.act('next-dial'); assert.equal(w.did('弹层'), 1)
  const page = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), own = fs.readFileSync(path.join(X, 'pages/playrun/components/story-next/index.wxml'), 'utf8')
  assert.equal(page.split('<story-next').length, 2); assert.match(page, /<story-next wx:if="\{\{dice\.next\}\}"/); assert.equal(own.split('class="nc"').length, 2); assert.match(page, /fx-story__compass [^>]*visibility:hidden[^>]*bindtap="onNavTap"/)
})
test('收走以后什么都不剩：点正文还是原来的', () => { const w = open(), was = w.page.onStoryTap; w.close(); assert.notEqual(w.page.onStoryTap, was); w.page.onStoryTap(); assert.equal(w.did('翻页'), 1) })
