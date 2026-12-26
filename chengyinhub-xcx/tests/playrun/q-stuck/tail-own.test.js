'use strict'
// story-tail.js 自己的规矩，除空框边界外用真时间
const test = require('node:test'), assert = require('node:assert/strict'), T = require('../../../pages/play/utils/story-tail.js')
const VH = 844, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

test('会变矮的都算上，不相干的不垫', () => {
  for (const k of ['chapterParas', 'chapterParas[3]', 'chapterParas[3].text', 'dice.way', 'dice.end', 'dice.mid.d', 'dice', 'quiz.land', 'quiz', 'playKit', 'flowHold', 'nextNode', 'allDone', 'dice.seatH']) assert.equal(T.may({ [k]: 1 }).length, 1, k)
  for (const k of ['chapterParas[3].in', 'chapterParas[3].chars', 'dice.edge', 'dice.lock', 'dice.page', 'dice.atlas', 'tail', 'quiz.veil', 'tilt', 'paraLimit']) assert.equal(T.may({ [k]: 1 }).length, 0, k)
})
test('到站时原样再写一遍的不垫：还是这一站、站数没少、行没变；换了站、行少了还垫', () => {
  const { same } = require('../../../pages/play/utils/story-tail.js'), now = { nextNode: { nodeId: 5 }, chapterRoute: { count: 2, stops: [1, 2] }, chapterParas: [{ text: '甲' }], playKit: {}, chapter: { id: 1 }, allDone: false }
  assert.ok(same(now, { nextNode: { nodeId: 5, x: 1 } }, 'nextNode')); assert.ok(same(now, { chapterRoute: { count: 2, stops: [3, 4] } }, 'chapterRoute')); assert.ok(same(now, { chapterParas: [{ text: '甲' }, { text: '乙' }] }, 'chapterParas'))
  assert.ok(same(now, { chapter: { id: 1 } }, 'chapter') && same(now, { allDone: false }, 'allDone')); assert.ok(!same(now, { chapter: { id: 2 } }, 'chapter') && !same(now, { allDone: true }, 'allDone'))
  const h = { dice: { seatH: 108, seat: { h: 108 } } }; assert.ok(same(h, { 'dice.seatH': 120 }, 'dice.seatH') && same(h, { 'dice.seatH': 88 }, 'dice.seatH'), '拿到定位卡变矮，空位还占着原来的高'); assert.ok(!same(h, { 'dice.seat': null }, 'dice.seat'))
  assert.ok(!same(now, { nextNode: null }, 'nextNode')); assert.ok(!same(now, { chapterRoute: { count: 2, stops: [3] } }, 'chapterRoute')); assert.ok(!same(now, { chapterParas: [{ text: '乙' }] }, 'chapterParas'))
})
test('量完怎么做：够不着就撤，露出来先滚回去，不满一屏留刚好那一点', () => {
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: null }), { off: 0 })
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: 900 }), { off: 0 })
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: 700 }), { to: 398 })
  assert.deepEqual(T.plan({ at: 398, edge: 800, end: 802 }), { off: 0 })
  assert.deepEqual(T.plan({ at: 50, edge: 800, end: 700 }), { to: 0 })
  assert.deepEqual(T.plan({ at: 0, edge: 800, end: 700 }), { off: 102 })
})

/** 只有滚动区的小台子：手按着、量的时候正文又变、关掉开关 */
function page(o) {
  const p = Object.assign({ data: { dice: { on: true }, quiz: {}, playKit: {}, chapterFull: true, tail: 0 }, h: 2000, top: 1200, _storyAt: 1, _sky: true, sets: [] }, o)
  p.setData = function (d, cb) { p.sets.push(d); for (const k in d) if (/^dice\./.test(k)) p.data.dice[k.slice(5)] = d[k]; else if (k !== 'h') p.data[k] = d[k]; if ('h' in d) p.h = d.h; p.worst = Math.max(p.worst || 0, p.top - Math.max(0, p.h + p.data.tail - VH)); if (cb) cb() }
  p.createSelectorQuery = () => { let s; const q = { select: (x) => { s = x; return q }, boundingClientRect: () => q, fields: () => q, exec: (f) => setImmediate(() => { if (p.busy) p.busy(); if (s === '#storyTail') { if (p.h < p.top + VH) f([{ top: p.h - p.top }]); else if (p.flat) f([{ top: 0, height: 0 }]) } else f([{ scrollTop: p.top, height: VH, scrollHeight: p.h + p.data.tail, bottom: VH, node: { scrollTo: (x) => { p.top = x.top } } }]) }) }; return q }
  return Object.assign(p, T.methods())
}
test('手按着不撤、量的时候又变矮不撤旧的、关了开关不垫、没跑在 Skyline 上不动', async () => {
  const a = page(); a._tailOn(); a._storyTouchAt = Date.now() + 200; a.setData({ 'dice.way': null, h: 1500 }); assert.equal(a.data.tail, T.TALL); a.setData({ 'dice.at': 1 }); assert.equal(a.data.tail, T.TALL, '又往上加了'); await sleep(400); assert.ok(a.data.tail > 0); await sleep(900); assert.equal(a.data.tail, 0); assert.ok(a.top + VH <= 1500); assert.ok(!(a.worst > 0.5))
  const b = page(); b._tailOn(); let once = 0; b.busy = () => { if (!once++) { b.busy = null; b.setData({ 'dice.end': null, h: 1100 }) } }; b.setData({ 'dice.way': null, h: 1500 }); await sleep(900); assert.equal(b.data.tail, 0); assert.ok(!(b.worst > 0.5)); assert.ok(b.top + VH <= 1100)
  const c = page(); c.data.dice.noTail = true; c._tailOn(); c.setData({ 'dice.way': null }); assert.equal(c.data.tail, 0)
  const d = page({ _sky: false }); d._tailOn(); d.setData({ 'dice.way': null }); assert.equal(d.sets.length, 1); assert.equal(d.data.tail, 0)
})

// 真机 1224：做完最后一站、路上掷赢、收完恢复球，故事一屏一屏退回第一章，底下还留一屏空白（tail 890 = 屏高 + 2）
test('那截没排出来，手机回一个高 0、顶 0 的空框：不往回滚、不留空白；正停在最底又量不准就等着', async (t) => {
  // 最后两次量稳只剩 40ms 余量。逐毫秒走时，每步先让选择器的异步回调跑完。
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const at = async (start, ms) => {
    while (Date.now() - start < ms) {
      t.mock.timers.tick(1)
      await new Promise((resolve) => setImmediate(resolve))
    }
  }
  const first = Date.now()
  const a = page({ h: 6000, top: 4000, flat: true }); a._tailOn(); a.setData({ 'dice.way': null })
  await at(first, 479); assert.deepEqual([a.top, a.data.tail], [4000, T.TALL])
  await at(first, 480); assert.deepEqual([a.top, a.data.tail], [4000, 0])
  await at(first, 700); assert.deepEqual([a.top, a.data.tail], [4000, 0])
  const b = page({ h: 1500, top: 1200 }), q = b.createSelectorQuery; b.createSelectorQuery = () => { let s; const x = q(), sel = x.select, ex = x.exec; x.select = (k) => { s = k; return sel(k) }; x.exec = (f) => (b.blind && s === '#storyTail' ? f([{ top: 0, height: 0 }]) : ex(f)); return x }
  const second = Date.now()
  b.blind = true; b._tailOn(); b.setData({ 'dice.way': null })
  await at(second, 700); assert.deepEqual([b.top, b.data.tail], [1200, T.TALL])
  b.blind = false
  const visible = Date.now()
  await at(visible, 179); assert.deepEqual([b.top, b.data.tail], [1200, T.TALL])
  await at(visible, 180); assert.deepEqual([b.top, b.data.tail], [654, T.TALL])
  await at(visible, 659); assert.deepEqual([b.top, b.data.tail], [654, T.TALL])
  await at(visible, 660); assert.deepEqual([b.top, b.data.tail], [654, 0])
  await at(visible, 700); assert.deepEqual([b.top + VH <= 1500, b.data.tail], [true, 0])
})

// 真机 build-12：路上掷骰时故事页整页放倒成地面，量到的是变了形的位置，当真了就平滑滚回第一章开头
test('台子盖着的时候不量、不滚，掀开再收', async () => {
  for (const k of ['lock', 'veil']) {
    const a = page({ h: 1500, top: 657 }), q = a.createSelectorQuery; a.data.dice[k] = true
    a.createSelectorQuery = () => { let s; const x = q(), sel = x.select, ex = x.exec; x.select = (n) => { s = n; return sel(n) }; x.exec = (f) => (s === '#storyTail' && a.data.dice[k] ? f([{ top: -120, height: 260 }]) : ex(f)); return x }
    a._tailOn(); a.setData({ 'dice.way': null }); await sleep(900); assert.deepEqual([a.top, a.data.tail], [657, T.TALL], k + ' 盖着的时候动了')
    a.data.dice[k] = false; await sleep(900); assert.deepEqual([a.top + VH <= 1501, a.top > 600, a.data.tail], [true, true, 0], k + ' 掀开以后没收')
  }
})
// 真机 build-12：滚动区那一问一直不回，垫的 3000 收不掉，玩家滑进去又接 3000，整屏空白走不下去
test('滚动区不回话：照记下的位置收；已经滑进空白里的滚回正文底', { timeout: 20000 }, async () => {
  const dumb = (top) => { const p = page({ h: 3000, top: 900 }), q = p.createSelectorQuery; p._storyTop = 900; p.createSelectorQuery = () => { let s; const x = q(), sel = x.select, ex = x.exec; x.select = (n) => { s = n; return sel(n) }; x.exec = (f) => { if (s === '#storyTail') { if (p.mute) f([{ top: p.h - p.top, height: p.data.tail }]); else ex(f) } else if (!p.mute) ex(f) }; return x }; return p }
  const a = dumb(); a._tailOn(); a.setData({ 'dice.way': null }); await sleep(700); assert.equal(a.data.tail, 0); a.mute = true; a.setData({ 'dice.mid': null }); await sleep(3600); assert.deepEqual([a.top, a.data.tail], [900, 0])
  const b = dumb(); b._tailOn(); b.setData({ 'dice.way': null }); await sleep(700); b.mute = true; b.setData({ 'dice.mid': null }); b.top = b._storyTop = 4200; const eye = setInterval(() => { b._storyTop = b.top }, 20); await sleep(6500); clearInterval(eye); assert.deepEqual([b.top + VH <= 3000, b.top > 2000, b.data.tail], [true, true, 0])
})

// 真机 build-12b：换章那一下还在快滑，冲进垫的那截，滚动区又不回话，整屏空白露了 2.4 秒
test('快滑冲进垫的那截：手一离开不到 1 秒就滚回正文，不等停稳', { timeout: 20000 }, async () => {
  for (const mute of [false, true]) {
    const p = page({ h: 3000, top: 900 }), q = p.createSelectorQuery; p._storyTop = 900
    p.createSelectorQuery = () => { let s; const x = q(), sel = x.select, ex = x.exec; x.select = (n) => { s = n; return sel(n) }; x.exec = (f) => { if (s === '#storyTail') { if (p.fling) f([{ top: p.h - p.top, height: p.data.tail }]); else ex(f) } else if (!(p.fling && mute)) ex(f) }; return x }
    p._tailOn(); p.setData({ 'dice.way': null }); await sleep(700); assert.equal(p.data.tail, 0)
    p.fling = true; p.setData({ 'dice.mid': null }); p.top = 3300; p._storyTouchAt = Date.now(); const t0 = Date.now(); let back = 0
    while (Date.now() - t0 < 3000) { if (p.top + VH <= 3060) { back = Date.now() - t0; break } p.top += 2; p._storyTop = p.top; await sleep(16) }   // 惯性一直没停
    assert.ok(back && back < 1000, (mute ? '不回话' : '回话') + '：空了 ' + (back || '3000+'))
    for (let i = 0; i < 160 && p.data.tail; i += 1) { p._storyTop = p.top; await sleep(20) } assert.deepEqual([p.top + VH <= 3000, p.data.tail], [true, 0])   // 差的那几像素随后补上，垫的也收掉
  }
})

// 真页面：滑过以后点「我已到达」，到题出来，一次都不垫。真机上开题时底下垫着更容易闪退
test('真页面点「我已到达」到题出来：底下一次都不垫', { timeout: 60000 }, async (t) => {
  const K = require('../story-gate/kit.js'), w = await K.start(t, { look: { style: 'SURVIVAL', palette: 'DEFAULT' }, lookClass: 'look--survival look-dice', at: 'lat' }), p = w.page, all = [], set = p.setData
  p.setData = function (d, cb) { if (d.tail) all.push(Object.keys(d).join()); return set.call(this, d, cb) }
  p._tailSet = null; p._sky = true; p._tailOn(); p._storyAt = 900; p._storyTop = 900
  p.goStop(9001); await w.until(w.can, '题'); await K.sleep(200); assert.deepEqual(all, [])
  p.setData({ quiz: Object.assign({}, p.data.quiz, { land: true }) }); p._going = { id: '9001' }; p.setData({ chapterRoute: { count: 1, stops: [] } }); assert.deepEqual(all.filter((k) => /chapterRoute/.test(k)), [], '到站路上一律不垫'); p._going = null
})
