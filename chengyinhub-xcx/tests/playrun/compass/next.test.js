'use strict'
// 罗盘弹出下一站：什么时候出、收、落，点下去叫谁。node --test tests/playrun/compass/next.test.js
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, N, X } = require('./kit.js')
const use = (t, o) => { const w = open(o).go(100); t.after(() => w.close()); return w }

test('一进故事就弹：不等第一段写完，不等滑动', (t) => {
  const w = use(t); assert.equal(w.mode, 'open'); const v = open(); t.after(() => v.close()); v.d.chapterParas[0].in = false; v.page._penFree = 9e9; v.go(100); assert.equal(v.mode, 'open')
})
test('正文自己往下跟着走不算玩家在滑；玩家一滑就收', (t) => { const w = use(t); w.page._following = true; w.scroll(300); assert.equal(w.mode, 'open'); w.page._following = false; w.scroll(330); assert.equal(w.mode, 'dial') })
const BUSY = { 开局没走完: (w) => { w.d.order = 'dice' }, 封面: (w) => { w.d.chapterGate = { show: true } }, 弹层: (w) => { w.d.sheet = { show: true } }, 背包: (w) => { w.d.themeBackpackOpen = true }, 工具: (w) => { w.d.sessionToolsOpen = true }, 收下: (w) => { w.d.frag = { show: true } }, 题: (w) => { w.d.dice.scene = 'quiz' }, 章名入场: (w) => { w.d.chEnter = 'in' }, 故事没开: (w) => { w.d.chapterFull = false } }
Object.entries(BUSY).forEach(([k, f]) => test('不出：' + k, (t) => { const w = open(); t.after(() => w.close()); f(w); w.scroll(60).go(8000); assert.equal(w.mode, 'dial') }))
test('一个要走过去的都没有、预览、没有下一站：不出', (t) => {
  for (const f of [(d) => { d.nodes.forEach((n) => { n.lat = n.lng = 0; n.address = '' }) }, (d) => { d.isPreview = true }, (d) => { d.nextNode = null }, (d) => { d.allDone = true }]) {
    const w = open(); f(w.d); w.go(100).scroll(60).go(5000); assert.equal(w.mode, 'dial'); assert.ok(!w.card); w.close()
  }
})
test('在家：写后面第一个要走过去的，只指路不算到站；进了那一章再弹一次', (t) => {
  const w = open(); t.after(() => w.close()); w.d.nodes[0].lat = w.d.nodes[0].lng = 0; w.d.nodes[0].address = ''; w.d.nodes[1].chapterId = 8; w.d.gpsOk = false; w.go(100)
  assert.deepEqual([w.mode, w.card.id, w.card.s, w.card.min, w.card.map], ['open', 2, 'far', 0, true]); assert.equal(w.c.here(), false); assert.equal(w.did('到站'), 0); w.c.act('next-go'); assert.equal(w.did('地图'), 1)
  w.d.gpsOk = true; w.go(100); assert.ok(w.card.min > 0 && w.card.needle !== null); w.page._loc = { latitude: 31.02, longitude: 121 }; w.go(100); assert.equal(w.card.s, 'far', '人就在那儿也不算到站')
  w.go(7000); assert.equal(w.mode, 'dial'); w.d.nodes[0].done = true; w.d.chapter = { id: 8 }; w.d.nextNode = w.d.nodes[1]; w.go(100); assert.equal(w.mode, 'open'); assert.equal(w.card.id, 2)
})
test('缩回：6 秒没碰、点别处、接着往下滑；自己只出一次；点罗盘去小地图', (t) => {
  const w = use(t); w.go(5800); assert.equal(w.mode, 'open'); w.go(400); assert.equal(w.mode, 'dial')
  w.scroll(200).go(9000); assert.equal(w.mode, 'dial', '不会自己再出'); w.c.act('next-dial'); assert.equal(w.did('小地图'), 1); assert.equal(w.mode, 'dial')
  w.c.open(); w.c.touch({ touches: [{ clientX: 100, clientY: w.card.y + 60 }] }); assert.equal(w.mode, 'open', '手指落在卡上不收')
  w.c.touch({ touches: [{ clientX: 100, clientY: 600 }] }); assert.equal(w.mode, 'dial'); w.page.onStoryTap(); assert.equal(w.did('翻页'), 0, '那一下只收卡'); w.page.onStoryTap(); assert.equal(w.did('翻页'), 1)
  w.c.open(); w.scroll(210); assert.equal(w.mode, 'open', '抖一下不算'); w.scroll(240); assert.equal(w.mode, 'dial')
  w.c.open(); w.d.sheet = { show: true }; w.go(100); assert.equal(w.mode, 'dial', '弹层开了就收')
  w.d.sheet = null; w.go(100); w.d.flowCompass = { needle: 1, state: 'here', text: '到了' }; w.go(100); w.c.act('next-dial'); assert.equal(w.mode, 'open', '已经到了：先给到了那张'); assert.equal(w.did('小地图'), 1)
})
test('没给定位：点顶栏的罗盘先长成卡，再点才出小地图', (t) => {
  const w = use(t, { data: { gpsOk: false } }); w.page._loc = null; w.go(100); w.c.touch(); assert.equal(w.mode, 'dial'); w.c.act('next-dial'); assert.equal(w.mode, 'open'); assert.equal(w.did('小地图'), 0); w.c.act('next-dial'); assert.equal(w.mode, 'dial'); assert.equal(w.did('小地图'), 1)
})
test('到了的那张不因为 6 秒没碰就收', (t) => { const w = use(t); w.d.flowCompass = { needle: 1, state: 'here', text: '到了' }; w.go(9000); assert.equal(w.mode, 'open') })
test('换站：旧的先收，新的一站再出一次', (t) => {
  const w = use(t); assert.equal(w.card.id, 1)
  w.d.nodes[0].done = true; w.d.nextNode = w.d.nodes[1]; w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.card.id, 2); w.go(800); assert.equal(w.mode, 'open'); assert.equal(w.card.name, '第2件')
})
test('三种状态：远有分钟和针；到了；没定位不写分钟、针不转、卡更高', (t) => {
  const w = use(t); w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle, w.d.dice.seatH], ['far', 2, 40, 88])
  w.d.flowCompass = { needle: 40, state: 'here', text: '到了' }; w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle], ['near', 0, null])
  w.d.flowCompass = { needle: null, state: 'far', text: '' }; w.d.gpsOk = false; w.go(100); assert.deepEqual([w.card.s, w.card.min, w.card.needle, w.d.dice.seatH], ['noloc', 0, null, 108])
  assert.equal(N.where({ gpsOk: true, flowCompass: { needle: 3, state: 'far', text: '1.2 公里' } }, { lat: 1, lng: 1 }, {}).min, 15)
  const s = use(t, { W: 320 }); s.go(100); assert.equal(s.d.dice.seatH, 84); s.d.gpsOk = false; s.go(100); assert.equal(s.d.dice.seatH, 116)
})
test('高度在卡一挂上就写，不等弹出来', (t) => { const w = open(); t.after(() => w.close()); w.d.sheet = { show: true }; w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.d.dice.seatH, 88) })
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
  const w = use(t); w.go(7000); w.d.dice.gate = true; w.go(3000); assert.equal(w.mode, 'dial', '没有 #nextSeat')
  w.page.seat = { left: 16, top: 500, width: 358, height: 88 }; w.scroll(900); w.log.length = 0; w.go(700)
  assert.equal(w.mode, 'end'); assert.deepEqual([w.card.seat.x, w.card.seat.y, w.card.seat.s], [16, 500, 900])
  const at = (f) => w.log.findIndex((x) => x && f(x)); assert.ok(at((x) => /opacity:\.6/.test(x.soft)) < at((x) => x.next && x.next.mode === 'end'), '字先淡'); w.c.act('next-set'); assert.ok(!/opacity:\.6/.test(w.d.dice.soft), '落好了字回来')
  w.d.dice.gate = false; w.go(100); assert.equal(w.mode, 'dial'); assert.ok(!w.d.dice.soft)
})
test('展开着空位进了屏：同一张卡直接飞下去；落着的时候滑动不收', (t) => {
  const w = use(t); assert.equal(w.mode, 'open'); w.page.seat = { left: 16, top: 500, width: 358, height: 88 }; w.d.dice.gate = true; w.go(800); assert.equal(w.mode, 'end'); w.scroll(120); w.go(7000); assert.equal(w.mode, 'end')
})
test('展开着正文从卡下面开始，收了还原', (t) => {
  const w = use(t); w.c.touch(); const e = { top: 160, bottom: 150 }; assert.deepEqual(w.c.edge(e), e); w.c.open(); assert.deepEqual(w.c.edge(e), { top: 237, bottom: 150 }, "正文在最上头：渐隐收进卡里，章名不变淡"); w.c.touch(); assert.deepEqual(w.c.edge(e), e)
})
test('罗盘在卡开着时点：卡收起，出小地图；卡只有一个节点，页面上只挂一处，原来的罗盘这时藏着', (t) => {
  const w = use(t); w.c.act('next-dial'); assert.equal(w.mode, 'dial'); assert.equal(w.did('小地图'), 1)
  const page = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), own = fs.readFileSync(path.join(X, 'pages/playrun/components/story-next/index.wxml'), 'utf8')
  assert.equal(page.split('<story-next').length, 3, '天上一张，正文空位里一张'); assert.match(page, /id="nextSeat"[^>]*>(?:<block wx:if="\{\{modern\}\}">[\s\S]*?<\/block><block wx:else>)?<story-next wx:if="\{\{dice\.inn && !dice\.seat\.own\}\}" id="nextCard"/); assert.match(page, /<view wx:if="\{\{dice\.next\}\}" [^>]*><story-next id="diceNav"/); assert.equal(own.split('class="nc"').length, 2); assert.match(page, /fx-story__compass [^>]*visibility:hidden[^>]*bindtap="onNavTap"/)
})
test('手机上（Skyline）：落下时问正文里那张自己；落好换正文里那张；不回话也照样在正文里出来', (t) => {
  let box = { left: 16, top: 560, width: 375 }; const w = use(t, { page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => { if (box) cb(box) } } : { link() {} }) } })
  assert.equal(w.d.dice.inn.off, true, '没落的时候藏着'); w.scroll(491); w.d.dice.gate = true; w.go(1500); assert.equal(w.mode, 'end'); assert.deepEqual([w.card.seat.x, w.card.seat.y, w.card.flow], [16, 560, false])
  w.c.act('next-set'); assert.equal(w.card.flow, true); assert.deepEqual([w.d.dice.inn.off, w.d.dice.inn.mode, w.d.dice.inn.x, w.d.dice.inn.y], [false, 'end', 0, 0]); assert.ok(!/opacity:\.6/.test(w.d.dice.soft))
  w.d.dice.gate = false; w.go(100); assert.equal(w.mode, 'dial'); assert.equal(w.d.dice.inn.off, true)
  box = null; w.d.dice.gate = true; w.go(2500); assert.equal(w.mode, 'end'); assert.equal(w.card.seat, null); assert.equal(w.d.dice.inn.off, false, '问不到位置也出得来')
})
test('点了「我到了」：卡按着留在原地，到题盖上来才收；没打开、出了别的玩法就不留', (t) => {
  const up = () => { const w = use(t, { page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => cb({ left: 16, top: 560, width: 375 }) } : { link() {} }) } }); w.scroll(491); w.d.dice.gate = true; w.go(1500); w.c.act('next-set'); assert.equal(w.d.dice.inn.off, false); w.d.advancedPlay = { show: true, node: { nodeId: w.card.id } }; w.d.dice.gate = false; w.go(300); return w }
  let w = up(); assert.deepEqual([w.mode, w.d.dice.inn.off, w.d.dice.inn.going], ['end', false, 'sent']); const n = w.log.length; w.c.act('next-here'); assert.ok(!w.log.slice(n).includes('到站'), '留着的时候再按不算')
  w.d.playKit = { kit: {}, quiz: 'on', show: true }; w.go(300); assert.equal(w.d.dice.inn.off, false, '题还没盖上来'); w.d.quiz = { veil: true }; w.go(200); assert.deepEqual([w.mode, w.d.dice.inn.off], ['dial', true])
  w = up(); w.d.advancedPlay.err = '没打开'; w.go(200); assert.equal(w.d.dice.inn.off, true); w = up(); w.d.playKit = { kit: {}, show: true }; w.go(200); assert.equal(w.d.dice.inn.off, true)
})
test('手机回得慢：前一次还没落完不再问第二次，字藏了一定落得下来', (t) => {
  for (const ms of [100, 300, 390, 900]) for (const busy of [true, false]) {
    const w = use(t, { busy, page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => { setTimeout(() => cb({ left: 16, top: 560, width: 375 }), ms) } } : { link() {} }) } })
    w.scroll(491); w.d.dice.gate = true; w.go(2000); assert.equal(w.mode, 'end', ms + ' 毫秒才回'); w.go(1400); assert.equal(w.card.flow, true, '没人说停稳也换成正文里那张'); assert.ok(!/opacity:\.6/.test(w.d.dice.soft)); w.close()
  }
})
test('落到一半空位没了：藏了的字还回来', (t) => {
  let hold = null; const w = use(t, { page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => { hold = cb } } : { link() {} }) } }), box = { left: 16, top: 560, width: 375 }
  w.scroll(491); w.d.dice.gate = true; for (let i = 0; i < 20 && !hold; i += 1) w.go(100); hold(box); assert.ok(/opacity:\.6/.test(w.d.dice.soft)); w.go(200); w.d.dice.gate = false; hold(box); assert.ok(!/opacity:\.6/.test(w.d.dice.soft || '')); assert.notEqual(w.mode, 'end')
})
test('往回滑：卡的下边进了底下渐隐那一段就整张收回罗盘；再滑下来又落', (t) => {
  const w = use(t, { page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => cb({ left: 16, top: 560, width: 375 }) } : { link() {} }) } }), H = wx.getWindowInfo().windowHeight
  w.c.edge({ top: 100, bottom: 160 }); w.scroll(491); w.d.dice.gate = true; w.go(1500); w.c.act('next-set'); assert.equal(w.card.flow, true); const room = H - 160 - 20 - 560 - w.d.dice.seatH
  if (room > 24) { w.scroll(491 - room + 4); assert.equal(w.mode, 'end', '还整张露着，不动') }
  w.scroll(491 - Math.max(room, 24) - 6); assert.equal(w.mode, 'dial'); w.go(2000); assert.equal(w.mode, 'dial', '停在这儿不来回跳'); w.scroll(491); w.go(1500); assert.equal(w.mode, 'end')
})
test('手机上接手指的外面一层 none 都没有；外框只罩住罗盘或卡；藏着、落下去了才不接', (t) => {
  const w = use(t, { page: { _sky: true, selectComponent: (s) => (s === '#nextCard' ? { spot: (cb) => cb({ left: 16, top: 560, width: 375 }) } : { link() {} }) } }), y = w.card.y, NONE = /pointer-events:none/
  assert.equal(w.mode, 'open'); assert.equal(w.card.box, `left:16px;top:${y}px;width:358px;height:${66 + w.d.dice.seatH}px;`); w.c.touch(); assert.equal(w.card.box, `left:16px;top:${y}px;width:60px;height:60px;`)
  w.scroll(491); w.d.dice.gate = true; w.go(1500); assert.match(w.card.box, NONE); assert.equal(w.d.dice.inn.box, 'in'); w.d.dice.gate = false; w.go(100); assert.doesNotMatch(w.card.box, NONE); w.d.sheet = { show: true }; w.go(100); assert.match(w.card.box, NONE)
  const page = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), css = fs.readFileSync(path.join(X, 'pages/playrun/components/story-next/index.wxss'), 'utf8'); assert.doesNotMatch(/<story-next[^>]*id="nextCard"[^>]*>/.exec(page)[0], /pointer-events/); assert.match(css, /\.is-sky, \.is-sky \.nc-roll, \.is-sky \.nc__clip \{ pointer-events: auto; \}/)
  const web = use(t); assert.equal(web.card.box, undefined, '普通页面照旧'); web.close()
})
test('没定位也写走几分钟：按刚做完的上一站算；一站都没做、太远的不写', (t) => {
  const w = use(t, { data: { gpsOk: false } }); w.page._loc = null; w.go(100); assert.deepEqual([w.card.s, w.card.min], ['noloc', 0]); w.d.nodes[0].done = true; w.d.nextNode = w.d.nodes[1]; w.go(100); assert.deepEqual([w.card.s, w.card.min], ['noloc', 14]); w.d.nodes[1].lat = 32; w.go(100); assert.equal(w.card.min, 0)
})
test('收走以后什么都不剩：点正文还是原来的', () => { const w = open(), was = w.page.onStoryTap; w.close(); assert.notEqual(w.page.onStoryTap, was); w.page.onStoryTap(); assert.equal(w.did('翻页'), 1) })
test('老样子第二轮：落卡时正文只变淡不清空；章走完罗盘收掉；提示条占正文上沿；掷骰开场不出第几站；没路线不留空框；小地图上「我」只画一个', () => {
  const fs = require('node:fs'), path = require('node:path'), read = (p) => fs.readFileSync(path.join(__dirname, '../../..', p), 'utf8'), w = read('pages/play/index.wxml'), n = read('pages/play/utils/dice-next.js')
  assert.ok(!/opacity:0[;'"]/.test(n)); assert.match(n, /opacity:\.6;/)
  assert.match(w, /dice\.walked && !navMap/); assert.match(read('pages/playrun/story/look.js'), /TOPS = \[[^\]]*'\.play-timebar', '\.dice-lost'\]/); assert.match(read('pages/playkit/components/route-fly/index.js'), /lvOn = !leg && !this\._by &&/)
  assert.match(w, /!\(dice\.on && !finishSnap && !fmPolyline\.length\)/); assert.match(w, /radar__me" wx:if="\{\{!radarImg && !navFar && !dice\.on\}\}/)
  const boot = require('../../../pages/play/utils/play-boot.js'), seen = [], p = { data: { routeNotice: '' }, _diceLook: { view: () => seen.push(p.data.routeNotice) }, setData(x) { Object.assign(p.data, x) } };
  boot.wrapParaLimit(p); p.setData({ routeNotice: '请稍后重试' }); p.setData({ routeNotice: '请稍后重试' }); p.setData({ routeNotice: '' }); assert.deepEqual(seen, ['请稍后重试', ''], '来了、走了各量一次')
})
