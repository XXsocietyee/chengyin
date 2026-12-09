'use strict'
/* 迷雾 Mist v2 引擎:逐条核对原型 mist.js 的数值与规则(窄雾带、贴街、九成走完、圈、谜、口袋、片区四档)。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const mist = require('../../subpackageRoam/utils/mist-v2.js')

const O = { lat: 31.2, lng: 121.44 }
const K = 111320
const at = (x, y) => ({ lat: O.lat - y / K, lng: O.lng + x / (K * Math.cos(O.lat * Math.PI / 180)) })
const place = (x, y, street, name) => Object.assign(at(x, y), { id: name || street + x + ',' + y, name: name || street + '小店', address: '上海市徐汇区' + street + (10 + x) + '号', cat: 'merchant' })

/* 一个 300 × 200 m 的街块:南 湖南路、北 乙路、西 丙路、东 丁路 */
function block() {
  const ps = []
  for (let x = 0; x <= 300; x += 50) { ps.push(place(x, 0, '湖南路')); ps.push(place(x, -200, '乙路')) }
  for (let y = 0; y >= -200; y -= 50) { ps.push(place(0, y, '丙路')); ps.push(place(300, y, '丁路')) }
  ps.push(place(150, -100, '乙路', '街区图书馆'))
  return ps
}
function walkLine(g, from, to, events, stepM) {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.ceil(d / (stepM || 5))
  for (let k = 1; k <= n; k += 1) {
    const p = at(from[0] + (to[0] - from[0]) * k / n, from[1] + (to[1] - from[1]) * k / n)
    g.walkTo(p.lat, p.lng, { places: block(), knownCells: {} }).forEach((e) => events.push(e))
  }
}

test('数值逐值照原型', () => {
  assert.equal(mist.BAND_M, 20); assert.equal(mist.STEP_M, 6); assert.equal(mist.WALK_R, 15)
  assert.equal(mist.PICK_M, 26); assert.equal(mist.GLOW_M, 170); assert.equal(mist.MAX_GLOWS, 5)
  assert.equal(mist.LOOP_MIN, 2800); assert.equal(mist.LOOP_BACK, 26); assert.equal(mist.LOOP_CLOSE_M, 14)
  assert.deepEqual(mist.TIERS.map((t) => t[0]), [10, 35, 60, 90])
  assert.equal(mist.TIERS[2][1], '点亮')
})

test('地址取路名', () => {
  assert.equal(mist.streetNameOf({ address: '上海市徐汇区淮海中路1555号' }), '淮海中路')
  assert.equal(mist.streetNameOf({ address: '湖南路菜市场旁' }), '湖南路')
  assert.equal(mist.streetNameOf({ address: '武康路100弄' }), '武康路')
  assert.equal(mist.streetNameOf({ address: '', name: '山阴路' }), '山阴路')
  assert.equal(mist.streetNameOf({ address: '某某大厦' }), '')
})

test('街从地点里拼出来,不足 9 个样点的丢掉;演示点不算', () => {
  const g = mist.createGame({})
  g.addPlaces(block().concat([place(0, 400, '短路'), place(60, 400, '短路'), Object.assign(place(0, 600, '演示路'), { demo: true })]), O)
  assert.deepEqual(g.streetNames().sort(), ['丁路', '丙路', '乙路', '湖南路'].sort())
})

test('走完一条街(九成)、绕一圈(≥2800 m²)、谜一与谜二', () => {
  let t = 1000
  const g = mist.createGame({ now: () => t })
  g.addPlaces(block(), O)
  const start = at(0, 0)
  const ev = g.startWalk(start.lat, start.lng)
  assert.equal(ev[0].m.title, '信上三个谜，随便先解哪个。')
  const events = []
  walkLine(g, [0, 0], [300, 0], events)
  const street = events.find((e) => e.k === 'street')
  assert.ok(street && street.name === '湖南路', '湖南路走完')
  assert.equal(street.sign.kind, '路牌')
  const r1 = events.find((e) => e.k === 'riddle')
  assert.equal(r1.line, '湖南。一个省。就这么简单。')
  assert.equal(r1.delay, 1900)
  walkLine(g, [300, 0], [300, -200], events)
  walkLine(g, [300, -200], [0, -200], events)
  walkLine(g, [0, -200], [0, 0], events)
  const loops = events.filter((e) => e.k === 'loop')
  assert.equal(loops.length, 1, '一圈只算一个(每走一步都会再命中起点附近,去重守卫挡住)')
  assert.ok(loops[0].area >= 2800)
  const r2 = events.find((e) => e.k === 'riddle' && e.i === 1)
  assert.ok(r2, '图书馆在圈里,谜二解开')
  assert.equal(r2.line, '一整圈。书都在里面。')
  assert.equal(r2.delay, 1700)
  /* 原型在 setTimeout 里才划掉:印章落下之前,读数卡上的 n/3 不变 */
  assert.equal(g.hud().riddles, '0/3')
  t += 1900
  assert.equal(g.hud().riddles, '2/3')
  assert.equal(g.hud().loops, 1)
})

test('窄雾带外的街不算走过;城市百分比按街长', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  const ev = []
  walkLine(g, [0, 0], [150, 0], ev)
  const pct = Number(g.hud().city)
  assert.ok(pct > 0 && pct < 30, '只走了一条街的一半:' + pct)
  assert.equal(g.hud().street.name, '湖南路')
  assert.ok(g.hud().street.pct > 40 && g.hud().street.pct < 70)
})

test('口袋:26 m 内捡到;停 20 秒自动打开;收好进图鉴', () => {
  let t = 0
  const g = mist.createGame({ now: () => t })
  g.addPlaces(block(), O)
  const finds = g.debugFinds()
  assert.ok(finds.length > 0, '片区里生成了东西')
  const f = finds[0]
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  const ev = g.walkTo(f.lat + 20 / K, f.lng)
  /* 先挪到 20 m 外(仍在 26 m 内)*/
  assert.ok(ev.some((e) => e.k === 'pick' && e.find.id === f.id))
  assert.equal(g.hud().pocket >= 1, true)
  assert.equal(g.stillDue(), false)
  t += 20000
  assert.equal(g.stillDue(), true)
  assert.equal(g.stillDue(), false, '一次停下只开一次')
  g.keepPocket()
  assert.equal(g.hud().pocket, 0)
  assert.ok(g.home().kinds >= 1)
})

test('空口袋:向导说一句,不打开', () => {
  const g = mist.createGame({})
  const r = g.openPocket()
  assert.equal(r.ok, false)
  assert.equal(r.events[0].m.title, '口袋是空的。')
  assert.equal(r.events[0].m.sub, '朝有光的地方走。')
})

test('雾里的光:170 m 内最多 5 个,近的在前', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const me = at(150, -100)
  const extra = [0, 1, 2, 3, 4, 5, 6].map((i) => Object.assign(at(150 + i * 10, -100), { cat: 'merchant' }))
  const list = g.glows(me.lat, me.lng, extra)
  assert.ok(list.length <= 5)
  for (let i = 1; i < list.length; i += 1) assert.ok(list[i - 1].close >= list[i].close)
})

test('片区四档:到 60% 是点亮,发片区邮票', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  const ev = []
  walkLine(g, [0, 0], [300, 0], ev); walkLine(g, [300, 0], [300, -200], ev); walkLine(g, [300, -200], [0, -200], ev); walkLine(g, [0, -200], [0, 0], ev)
  const tiers = ev.filter((e) => e.k === 'tier').map((e) => e.tier)
  assert.ok(tiers.indexOf('点亮') >= 0, '整块走完必过 60%:' + tiers.join(','))
  const lit = ev.find((e) => e.k === 'say' && /点亮$/.test(e.m.title))
  assert.equal(lit.m.sub, '这片算是点亮了。夜里再来，会不一样。')
  assert.ok(g.state().stamps.some((s2) => s2.t === '片区'))
})

test('存档往返:走过的样点与走完的街重放后一致', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  walkLine(g, [0, 0], [300, 0], [])
  const saved = JSON.parse(JSON.stringify(g.state()))
  const h = mist.createGame({ state: saved })
  h.addPlaces(block(), O)
  assert.equal(h.hud().city, g.hud().city)
  assert.ok(h.state().done['湖南路'])
  assert.deepEqual(h.debugFinds().map((f) => f.id), g.debugFinds().map((f) => f.id), '东西的位置存下后不变')
})

test('结算:故事照原型的句式', () => {
  const g = mist.createGame({})
  g.addPlaces(block(), O)
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  walkLine(g, [0, 0], [300, 0], [])
  const r = g.endWalk()
  assert.deepEqual(r.streets, ['湖南路'])
  assert.match(r.story, /^从.+走到.+。把湖南路从头走到了尾/)
  assert.match(r.story, /这些路，你以后会认得。$/)
  assert.equal(r.solved, 1)
})

test('贴纸是 ASCII 的 SVG data URI', () => {
  const uri = mist.stickerUri('店猫', '#FF9F0A')
  assert.match(uri, /^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/)
})

/* 2026-12-09 DevTools 走查:GPS 静止期没回调(iOS 会节流)时,一抬脚第一个定位就把口袋弹出来。
   引擎口径:真走了一步就重置「停下」计时;漫游页先记步再问 stillDue(见 pages/roam/index.js _realTick)。 */
test('口袋:停了 20 秒后再走一步,不再判「停下」', () => {
  let t = 0
  const g = mist.createGame({ now: () => t })
  g.addPlaces(block(), O)
  const f = g.debugFinds()[0]
  const s = at(0, 0)
  g.startWalk(s.lat, s.lng)
  g.walkTo(f.lat + 20 / K, f.lng)
  assert.ok(g.hud().pocket >= 1)
  t += 25000
  g.walkTo(f.lat + 20 / K, f.lng + 30 / (K * Math.cos(O.lat * Math.PI / 180)))
  assert.equal(g.stillDue(), false, '刚走了一步')
})

test('漫游页 _realTick:真走的一步先记步再问「停下」;没走(被过滤)的点照常问', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/roam/index.js'), 'utf8')
  const body = src.slice(src.indexOf('  _realTick(loc) {'), src.indexOf('\n  },', src.indexOf('  _realTick(loc) {')))
  assert.match(body, /if \(!accepted\) \{ this\._mistTick\(\); return; \}/)
  assert.ok(body.indexOf('this._mistStep(seg);') < body.lastIndexOf('this._mistTick();'), '记步在前')
  assert.equal(body.split('this._mistTick();').length - 1, 2)
})
