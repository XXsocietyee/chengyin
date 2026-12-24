'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { X, open, settle } = require('./kit.js'), { GRID, manifest, NAMES } = require('./sample.js')
const RF = require(path.join(X, 'pages/play/utils/route-fly.js'))
const baked = (more) => RF.layoutFromManifest(manifest(GRID, more)), coords = () => RF.layoutFromCoords(GRID.stopPts.slice(1).map((s) => { const q = require('./sample.js').ll(s.x, s.y); return [q.lng, q.lat] }))
const meters = (v) => Number((/^(\d+) 米$/.exec(v.left) || [])[1])
/** 假的钟 */
async function clock(t, fn) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 }); const adv = async (ms) => { for (let i = 0; i < ms; i += 10) { t.mock.timers.tick(10); await settle() } }; await settle(); await fn(adv) }

test('1 弹层开着:人一走,图和米数跟着变,最快 0.3 秒一次;关掉就停,不留定时器', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1330] })   // 第 2 站在 (520,1340),往第 3 站
  k.page.openMapPopup(); await settle(); await adv(400)
  const first = meters(k.view()), map = k.view().map; assert.ok(first > 0, '开的时候就有米数')
  const n0 = k.paints.length, seen = []
  // 每 50 毫秒来一次定位,走 3 秒
  for (let i = 1; i <= 60; i += 1) { k.go(520, 1340 - i); const was = k.paints.length; await adv(50); if (k.paints.length > was) seen.push([Date.now(), meters(k.view())]) }
  await adv(400)
  assert.ok(k.paints.length - n0 >= 9 && k.paints.length - n0 <= 12, '3 秒里换了 ' + (k.paints.length - n0) + ' 次')
  seen.slice(1).forEach(([at], i) => assert.ok(at - seen[i][0] >= 300, '两次隔 ' + (at - seen[i][0]) + ' 毫秒'))
  assert.ok(seen.every(([, m], i) => !i || m < seen[i - 1][1]), '米数一路变小 ' + seen.map((s) => s[1])); assert.notEqual(k.view().map, map, '图也换了')
  // 站着不动:来再多定位也不重画
  const still = k.paints.length; for (let i = 0; i < 10; i += 1) { k.go(520, 1280); await adv(300) } assert.equal(k.paints.length, still)
  // 关:哪怕刚排了一次更新也不再画,页面上的钩子摘掉
  k.go(520, 1262); k.pop().onClose(); const p = k.pop(); assert.equal(p._tick, null); assert.equal(k.page._navMove, null)
  await adv(1000); assert.equal(k.pop(), null, '收完就卸掉'); k.go(560, 1260); await adv(1000); assert.equal(k.paints.length, still)
  assert.deepEqual([p._tick, p._arm, p._leave], [null, null, null], '没有留下定时器')
}))

test('1 「几米后转弯」也一步一步跟着人变,量到真的拐角', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1338] }); k.page.openMapPopup(); await settle(); await adv(400)
  const mpp = 1200 / baked().total, got = []   // 拐角在 y = 1260
  for (let y = 1338; y >= 1300; y -= 4) { k.go(520, y); await adv(400); got.push(Number(/^(\d+) 米后右转$/.exec(k.view().turn)[1])); assert.ok(Math.abs(got[got.length - 1] - (y - 1260) * mpp) <= 1, y + ' ' + got) }
  assert.equal(new Set(got).size, got.length, '每走一步都变 ' + got)
  // 前面紧挨着两个弯:报近的那个,哪怕后一个更急
  const NAV = require(path.join(X, 'pages/playkit/utils/nav-live.js')), path2 = [[0, 0], [100, 0], [130, 30], [100, 60], [0, 60]].map(([x, y]) => ({ x, y })), L = RF.layoutFromManifest({ W: 200, H: 200, path: path2.map((q) => [q.x, q.y]), stops: [[0, 0, 0], [0, 60, 4]] })
  assert.equal(NAV.corner(RF, L, { d: 10, toTurn: 60, b: L.total }), 100)
}))

test('1 直接被页面拆掉(没走关闭)也一样停', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1330] }); k.page.openMapPopup(); await settle(); await adv(400)
  const n = k.paints.length, p = k.pop(); k.go(520, 1300); k.page.setData({ 'mapPopup.show': false }); await adv(1000)
  assert.equal(k.paints.length, n); assert.equal(p._tick, null); assert.equal(k.page._navMove, null)
}))

test('2 没有烘图、连路线都没有:照样打开,画的是真站点和直线,没有底图、不写转向和街名', (t) => clock(t, async (adv) => {
  for (const layout of [coords(), null]) {
    const k = open({ grid: GRID, layout, done: 2, at: [520, 1330] }); k.page.openMapPopup(); await settle(); await adv(400)
    const v = k.view(), p = k.paints[k.paints.length - 1]
    assert.ok(v.on && v.map, '开了,有图'); assert.equal(p.image, 0, '没有底图'); assert.equal(v.title, '导航 · 第 3 站'); assert.equal(v.sub, NAMES[2])
    assert.match(v.turn, /^\d+ 米后到达$/); assert.doesNotMatch(v.turn + v.sub, /左转|右转|进入/)
    assert.ok(p.texts.includes('3') && !p.texts.some((s) => /OpenStreetMap/.test(s)), '下一站的号在图上,没有底图就不署名'); assert.equal(p.lines[0], 8, '八站一条线')
    k.pop().onToggle(); await settle(); const q = k.paints[k.paints.length - 1]; assert.notEqual(q, p); assert.ok(q.texts.includes(NAMES[2]), '全段写站名')
    // 直线距离:往前走 50 图上像素(1 像素 ≈ 0.5 米)
    k.pop().onToggle(); await adv(400); const a = meters(k.view()); k.go(570, 1330); await adv(700); assert.ok(a - meters(k.view()) > 10, '也跟着人走')
    k.page.setData({ 'mapPopup.show': false })
  }
}))

test('2 只连页面算好的那条路线;页面说不连线就只画站点', (t) => clock(t, async (adv) => {
  const two = open({ grid: GRID, layout: null, done: 2, at: [520, 1330] }); two.page.data.fmPolyline[0].points.length = 4; two.page.openMapPopup(); await settle(); await adv(400)
  assert.equal(two.paints[0].lines[0], 4)
  const none = open({ grid: GRID, layout: null, done: 2, at: null, plain: { fmPolyline: [] } }); none.page.openMapPopup(); await settle(); await adv(400)
  assert.ok(none.view().map); assert.ok(none.paints[0].lines.every((n) => n === 2), '只剩这一段的直线')
}))

test('3 副标题:有街名写「进入 某路」,没有就没有这一行', (t) => clock(t, async (adv) => {
  const at = [520, 1330], turn = GRID.path[5]   // 第 3 站之前的那个转弯
  const read = async (more) => { const k = open({ grid: GRID, layout: baked(more), done: 2, at }); k.page.openMapPopup(); await settle(); await adv(400); const v = k.view(); k.page.setData({ 'mapPopup.show': false }); return v }
  const bare = await read(); assert.match(bare.turn, /^\d+ 米后右转$/); assert.equal(bare.sub, '')
  assert.equal((await read({ steps: [{ name: '示例路', at: [turn.x, turn.y] }] })).sub, '进入 示例路')
  assert.equal((await read({ steps: [{ name: '别处的路', at: [GRID.path[12].x, GRID.path[12].y] }] })).sub, '', '不是这个转弯的路名不拿来凑')
  const next = GRID.path[6]; assert.equal((await read({ steps: [{ name: '站那边的路', at: [next.x, next.y] }] })).sub, '', '过了下一站的路名不写')
  assert.match(fs.readFileSync(path.join(X, 'pages/playkit/components/map-popup/index.wxml'), 'utf8'), /<text class="nav2__s" wx:if="\{\{sub \|\| !live\}\}">/)
}))

test('4 「全程」留着:点它收卡,再开全程地图(眼下没有别的常驻入口)', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1330] }); k.page.openMapPopup(); await settle(); await adv(400)
  assert.equal(k.page.data.mapPopup.info.full, true); k.pop().onFull(); await adv(500); assert.deepEqual(k.opened, ['全程地图']); assert.equal(k.pop(), null)
}))

test('没有定位:不写米数、不画蓝点;拿到定位才开始写', (t) => clock(t, async (adv) => {
  for (const layout of [baked(), coords(), null]) {
    const k = open({ grid: GRID, layout, done: 2 }); k.page.openMapPopup(); await settle(); await adv(400)
    const v = k.view(), p = k.paints[k.paints.length - 1]
    assert.ok(v.map); assert.equal(v.turn, '前往下一站'); assert.equal(v.left, ''); assert.doesNotMatch(v.eta, /米/); assert.equal(p.arcs.filter((c) => c.r === 26).length, 0, '没有蓝点')
    k.go(520, 1300); await adv(700); assert.ok(meters(k.view()) > 0); assert.equal(k.paints[k.paints.length - 1].arcs.filter((c) => c.r === 26).length, 1)
    k.page.setData({ 'mapPopup.show': false })
  }
}))

test('开着的时候这一站走完:换成下一站', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1330] }); k.page.openMapPopup(); await settle(); await adv(400)
  k.page.data.nodes[2].done = true; k.page.data.nextNode = k.page.data.nodes[3]; k.go(680, 1250); await adv(700); assert.equal(k.view().title, '导航 · 第 4 站')
}))

test('第一站没有定位也没有上一站:有图,只有站点', (t) => clock(t, async (adv) => {
  const k = open({ grid: GRID, layout: null, done: 0 }); k.page.openMapPopup(); await settle(); await adv(400); assert.ok(k.view().map); assert.equal(k.view().title, '导航 · 第 1 站'); assert.ok(k.paints[0].texts.includes('1'))
}))

test('没开掷骰的主题:卡和原来一样——不跟着人走,写「前往 某站」,没有路线就只写站名', (t) => clock(t, async (adv) => {
  const old = { dice: { on: false } }
  const k = open({ grid: GRID, layout: baked({ steps: [{ name: '示例路', at: [840, 1040] }] }), done: 2, at: [520, 1330], plain: old })
  k.page.openMapPopup(); await settle(); await adv(400)
  assert.equal(k.paints.length, 1); assert.equal(k.view().sub, '前往 ' + NAMES[2], '有街名也不写街名'); assert.equal(k.view().live, false)
  assert.equal(k.page._navMove, undefined, '页面上没有钩子')
  const left = k.view().left; for (let i = 1; i <= 20; i += 1) { k.go(520, 1330 - i * 10); await adv(300) }
  assert.equal(k.paints.length, 1, '人走了也不重画'); assert.equal(k.view().left, left)
  k.pop().onToggle(); await settle(); assert.equal(k.paints.length, 2, '点图照旧换成全段')
  // 没有路线:原来就不画图
  const n = open({ grid: GRID, layout: null, done: 2, at: [520, 1330], plain: old }); n.page.openMapPopup(); await settle(); await adv(400)
  assert.equal(n.paints.length, 0); assert.equal(n.view().map, ''); assert.equal(n.view().on, true); assert.ok(n.view().eta.includes(NAMES[2]))
  // 老页面数据里连 dice 都没有
  const z = open({ grid: GRID, layout: baked(), done: 2, at: [520, 1330], plain: { dice: undefined } }); z.page.openMapPopup(); await settle(); await adv(400)
  assert.equal(z.view().sub, '前往 ' + NAMES[2]); assert.equal(z.page._navMove, undefined)
}))
