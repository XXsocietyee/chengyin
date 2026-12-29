'use strict'
const test = require('node:test')
const A = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const { load } = require('./m5-0/load')
const { world, parse, flat } = require('./m5-0/wx')
const dice = require('../../pages/play/utils/dice-run')
const src = name => fs.readFileSync(path.join(__dirname, '../../pages', name), 'utf8')
const page = src('play/index.wxml')
const bound = (tag, attr) => {
  const name = tag.match(new RegExp(attr + '="(\\w+)"'))
  A.ok(name, attr)
  return name[1]
}
const stage = 'pages/playrun/components/run-stage'
const stageTag = page.match(/<run-stage id="diceStage"[^>]+>/)[0]
const stageEvent = bound(src('playrun/components/run-stage/index.wxml').match(/<run-feel [^>]+>/)[0], 'bind:stage')
const onPage = bound(stageTag, 'bind:page')
function host() {
  const p = { ...dice.methods(null, {}), data: { dice: { on: true, scene: 'story', look: 'paper' } },
    setData(diff) {
      for (const [k, v] of Object.entries(diff)) {
        const parts = k.split('.'), last = parts.pop()
        parts.reduce((d, x) => d[x], this.data)[last] = v
      }
    } }
  p._dice = require('../../pages/playrun/story/host').createHost({
    set: d => p._diceSet(d), page: { up() {}, lay() {}, still: () => !!p.data.reducedMotion, who: () => null }
  })
  return p
}
test('L2-036 恢复球的 quiet 穿过总控，Skyline 退字和还原同一层', t => {
  const p = host()
  t.after(() => p._dice.free())
  const old = wx.worklet
  t.after(() => { wx.worklet = old })
  const times = []
  wx.worklet = { shared: value => ({ value }), timing(to, o) { times.push(o.duration); return to }, Easing: { linear: 0 } }
  p.renderer = 'skyline'
  p.applyAnimatedStyle = (sel, f) => { A.equal(sel, '.chfull__stage'); p.frame = f }
  p._diceFallSky()
  const cue = bound(src('playrun/components/run-stage/index.wxml').match(/<run-ball [^>]+>/)[0], 'bind:cue')
  const c = { _s: { scene: 'ball' }, triggerEvent: (k, detail) => p[onPage]({ detail }) }
  for (const on of [true, false]) {
    load(stage).def.methods[cue].call(c, { detail: { who: 'page', do: 'quiet', args: [on] } })
    A.equal(p.frame().opacity, on ? 0 : 1)
  }
  A.equal(times[0], 350)
})

test('L2-058/060 顶栏真组件掉心，先亮红边，330ms 后下落，只有正文抖', () => {
  const { world: mount } = require('../../pages/playrun/components/run-open/test/kit/mount')
  const dir = path.resolve(__dirname, '../../pages/playrun/components/run-feel')
  load(stage)
  const w = mount()
  try {
    for (const [quiz, kit, reduced] of [[false,false,false],[true,false,false],[false,true,false],[false,false,true]]) {
      const c = w.mount(dir, { show: true, reduced, data: { quiz, kit, event: { id: 1, type: 'lose', k: 'hp', from: 2, to: 1 } } })
      w.T.run(320)
      A.equal(!!c.data.flash, !reduced)
      A.equal(c.of('stage').length, 0)
      A.equal(c.data.drop, '')
      w.T.run(60)
      const env = world({ load: () => ({ wxml: parse(src('playrun/components/run-feel/index.wxml')), using: {}, def: flat({ data: c.data }) }) })
      const tree = env.mount('view', {})
      const has = cls => env.find(tree, n => (n.at.class || '').split(' ').includes(cls)).length
      A.equal(has('is-falling'), Number(!reduced))
      A.equal(has('rf__hit'), Number(!reduced))
      const events = []
      for (const detail of c.of('stage')) load(stage).def.methods[stageEvent].call({ _s: { scene: quiz ? 'quiz' : 'story' }, triggerEvent: (k,d) => events.push(d.type) }, { detail })
      A.deepEqual(events, quiz || kit || reduced ? [] : ['shake'])
      const p = host()
      p._dice.view({ scene: 'story' })
      for (const type of events) p[onPage]({ detail: { type } })
      A.equal(!!p.data.dice.quake, !quiz && !kit && !reduced)
      w.T.run(300)
      A.ok(!p.data.dice.quake)
      p._dice.free()
      A.equal(w.canvases.length, 0)
      w.T.run(500)
      A.equal(c.data.row.n, 1)
      A.equal(c.of('done').length, 1)
      tree.detach()
      c.detach()
    }
  } finally { w.end() }
  A.match(src('playrun/components/run-feel/index.wxss'), /rf__drop[^}]*\.26s/)
  A.match(page, /class="chfull [^>]+dice\.quake/)
  A.match(page, /class="dice-stage [^>]+dice\.quake[^>]+data-pane="pet"/)
})

test('L2-060 故事页两层一起抖，开题、小游戏和减弱动态不抖', () => {
  const quake = 'transform:translate(5rpx,1rpx);'
  for (const [quiz, game, reduced] of [[false,false,false],[true,false,false],[false,true,false],[false,false,true]]) {
    const d = { chapterFull: true, dice: { on: true, ready: true, where: 'page', scene: 'story', frame: { live: 'opacity:1' }, quake },
      quiz: { show: quiz }, playKit: { quiz: game }, reducedMotion: reduced, clueDrawer: {}, chapter: {} }
    for (const cls of ['chfull', 'dice-stage']) {
      const tag = page.match(cls === 'chfull' ? /class="chfull [^>]+>/ : /class="dice-stage {{dice\.lock[^>]+>/)[0]
      const style = tag.match(/style="([^"]+)"/)[1]
      const env = world({ load: () => ({ wxml: parse('<view class="layer" style="' + style + '"></view>'), using: {}, def: flat({ data: d }) }) })
      const tree = env.mount('view', {})
      const actual = env.find(tree, n => n.at.class === 'layer')[0].n.at.style
      A.equal(actual.includes(quake), !(quiz || game || reduced))
      if (cls === 'dice-stage') A.match(actual, /opacity:1/)
      tree.detach()
    }
  }
})

test('E01–E03 展开的地图跟着定位停闻、跳起，只有抵达后点标记才收一次', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = host(), d = p.data
  const n = { nodeId: 7, chapterId: 2, name: '甲', lat: 1, lng: 1, roadPickup: { id: 'a', name: '乙' } }
  Object.assign(d, { chapterFull: true, topicId: 3, carol: false, gpsOk: true, chapter: { id: 2 }, nextNode: n,
    nodes: [n], storyMap: true, fmStyleReady: true, themeBag: { items: [], counts: { clues: 2, items: 0 } } })
  p._runSessionScope = () => ({ topicId: 3, memberId: 5, activityId: 6, routeSessionId: 9 })
  d.dice.map = { flat: false }
  const jobs = []
  p.selectComponent = () => ({ getMapContext: () => ({ toScreenLocation: o => jobs.push(o) }) })
  p.closeStoryMap = () => { d.storyMap = false; d.dice.map = null }
  p._diceKit = { petKit: { art: require('../../pages/playrun/skins/assets-manifest'), pets: { idOf: () => 'peng' } } }
  const map = page.match(/<free-map class="story-map__map"[^>]+>/)[0]
  const update = bound(map, 'bindregionchange')
  const fix = offset => {
    p._loc = { latitude: 1 + offset, longitude: 1, accuracy: 1, capturedAt: Date.now() }
    p._leadLay()
    p[update]({ detail: { phase: 'end' } })
    const o = jobs.at(-1)
    o.success({ x: 151, y: 280 })
    return o
  }
  const first = fix(.002)
  p[update]({ detail: { phase: 'begin' } })
  A.equal(d.dice.pin, null)
  const mid = fix(.0008)
  A.match(d.dice.pin.url, /sniff/)
  A.equal(fix(.0007).latitude, mid.latitude)
  first.success({ x: 9, y: 9 })
  A.equal(d.dice.pin.x, 151)
  t.mock.timers.tick(1500)
  A.match(fix(.0006) && d.dice.pin.url, /walk/)
  A.equal(d.themeBag.items.length, 0)
  const marker = page.match(/<view class="story-map__pet[\s\S]*?<\/view>/)[0]
  const tap = bound(marker, 'catchtap')
  const env = world({ load: () => ({ wxml: parse(marker), using: {}, def: flat({ data: d, methods: { [tap]: e => p[tap](e) } }) }) })
  const before = env.mount('view', {})
  env.tap(before, 'story-map__pet')
  A.ok(d.storyMap)
  before.detach()
  const arrival = fix(0)
  A.match(d.dice.pin.url, /cheer/)
  const tree = env.mount('view', {})
  A.equal(env.find(tree, n => n.tag === 'image')[0].n.at.src, d.dice.pin.url)
  A.ok(env.tap(tree, 'story-map__pet'))
  env.tap(tree, 'story-map__pet')
  tree.detach()
  A.equal(d.storyMap, false)
  arrival.success({ x: 3, y: 3 })
  A.notEqual(d.dice.pin?.x, 3)
  A.deepEqual(d.themeBag.counts, { clues: 2, items: 1 })
  A.equal(d.themeBag.items.length, 1)
  A.equal(d.roadPickupBanner.badgeDelta, 1)
  A.match(page, /class="road-pickup-banner [^>]+position:fixed/)
  A.match(page, /themeBag.counts.items \+ themeBag.counts.clues/)
  p._dice.free()
})

test('E03 路上叼起后背包已收到同一件，不重计待领取或已入包的行', () => {
  for (const key of ['items', 'pendingRows']) {
    const p = host(), item = { id: 'a', name: '甲' }
    A.ok(p._diceRoadPickup({ type: 'dig', item }).carrying)
    p.data.themeBag = { [key]: [{ id: 'run:1', storyItemId: 'a' }] }
    A.equal(p._diceRoadPickup({ type: 'tap', id: item.id }).badgeDelta, 0)
    p._dice.free()
  }
})

test('E01–E03 过期定位、未开放站点以及切走后的回调不能留下可领标记', () => {
  const p = host(), d = p.data
  const n = { nodeId: 1, chapterId: 1, name: '甲', lat: 1, lng: 1 }
  const petLook = { lat: 1, lng: 1, url: 'idle', w: 64, h: 64, x: 0, y: 0 }
  Object.assign(d, { storyMap: true, gpsOk: true, chapter: { id: 1 }, nextNode: n, nodes: [n] })
  d.dice.leads = { 1: { id: 1, petLook, arrived: true, carrying: { id: 1 } } }
  p._loc = { capturedAt: Date.now(), accuracy: 1 }
  let job
  p.selectComponent = () => ({ getMapContext: () => ({ toScreenLocation: o => { job = o } }) })
  const update = bound(page.match(/<free-map class="story-map__map"[^>]+>/)[0], 'bindregionchange')
  p[update]()
  n.locked = true
  job.success({ x: 50, y: 120 })
  A.ok(!d.dice.pin)
  n.locked = false
  p[update]()
  job.success({ x: 50, y: 120 })
  A.ok(d.dice.pin)
  p._loc.capturedAt = 1
  p[update]()
  A.ok(!d.dice.pin)
  p._dice.free()
})
