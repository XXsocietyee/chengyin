'use strict'
// 12-24 安卓真机：宠物图解开以后清空 src 也不还，每进一次页、每开一题重解一遍就多留一份。同一张只许解一次，几处共用
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), PET = path.join(__dirname, '../../../pages/playrun/components/run-pet')
const { createSheets } = require(path.join(PET, 'sheets.js')), POOL = path.join(PET, 'pool.js'), tick = () => new Promise((r) => setTimeout(r, 0))
function phone(platform, broken = 0) {
  const imgs = [], was = global.wx, make = () => { const im = { width: 2880, height: 1524, set src(v) { im.at = v; if (!v) return; const bad = broken > 0; broken -= 1; setTimeout(() => (bad ? im.onerror : im.onload) && (bad ? im.onerror() : im.onload()), 0) }, get src() { return im.at } }; imgs.push(im); return im }
  global.wx = { getDeviceInfo: () => ({ platform }), createOffscreenCanvas: () => ({ createImage: make, getContext: () => ({ drawImage() {} }) }) }
  delete require.cache[require.resolve(POOL)]; const pool = require(POOL)
  const store = { get: (u) => Promise.resolve('/机/' + u), forget() { store.lost = (store.lost || 0) + 1 } }
  return { imgs, pool, store, free() { global.wx = was; delete require.cache[require.resolve(POOL)] }, sheets: () => createSheets({ take: pool.take, store, loader: make, resolve: (p, n, t) => `${p}-${n}@${t}`, pet: 'peng', tier: 'small', make: (w, h) => global.wx.createOffscreenCanvas({ width: w, height: h }) }) }
}
test('安卓：两处要同一张、关掉再开，都只解一次，放掉不清 src', async () => {
  const P = phone('android')
  try {
    const a = P.sheets(), b = P.sheets(); a.keep(['walk', 'sad']); b.keep(['walk']); await tick(); await tick(); await tick()
    assert.equal(P.imgs.length, 2); assert.ok(a.ready('walk') && b.ready('walk')); assert.equal(a.get('walk'), b.get('walk'))
    a.clear(); b.clear(); assert.ok(P.imgs.every((im) => im.src), '大家的图被清掉了')
    const c = P.sheets(); c.keep(['walk', 'sad']); await tick(); await tick(); assert.ok(c.ready('walk') && c.ready('sad')); assert.equal(P.imgs.length, 2, '又解了一遍')
    P.pool.take('/机/peng-walk@small', () => {}); assert.equal(P.imgs.length, 2)
  } finally { P.free() }
})
test('安卓：这一张还没到就关了，晚到的不会塞给关掉的那一处', async () => { const P = phone('android'); try { const a = P.sheets(); a.keep(['walk']); await Promise.resolve(); a.clear(); await tick(); await tick(); assert.equal(a.get('walk'), null); assert.equal(a.size, 0) } finally { P.free() } })
test('安卓：第一次没解开，忘掉坏的重取一次，第二次能用', async () => { const P = phone('android', 1); try { const a = P.sheets(); a.keep(['walk']); for (let i = 0; i < 6; i += 1) await tick(); assert.ok(a.ready('walk')); assert.equal(P.store.lost, 1); assert.equal(P.imgs.length, 2) } finally { P.free() } })
test('别的手机没量过：不共用，照旧各解各的，用完就清', async () => { const P = phone('ios'); try { assert.equal(P.pool.take, null); const a = P.sheets(); a.keep(['walk']); await tick(); await tick(); assert.ok(a.ready('walk')); a.clear(); assert.equal(P.imgs[0].src, '') } finally { P.free() } })
test('安卓：站着的那张也只解一次', async () => {
  const P = phone('android'); try {
    const mk = () => createSheets({ take: P.pool.take, store: P.store, still: '/包里/peng.webp', loader: () => assert.fail('没走共用'), resolve: (p, n, t) => `${p}-${n}@${t}`, pet: 'peng', tier: 'small' })
    const a = mk(); a.still(); await tick(); assert.ok(a.still()); a.clear(); const b = mk(); assert.ok(b.still(), '再进来马上就有'); assert.equal(P.imgs.length, 1); assert.equal(P.imgs[0].src, '/包里/peng.webp')
  } finally { P.free() }
})

test('掷骰大档只占当前与下一动作，离场清空，小档和同时使用者不受影响', async () => {
  const p = phone('android')
  try {
    const { createActor } = require(path.join(PET, 'actor.js'))
    const { petArt } = require('../../../pages/playrun/skins/assets-manifest.js')
    const make = () => createSheets({ take: p.pool.take, store: p.store, pet: 'peng', tier: 'stage', duel: true,
      resolve: (id, name, tier) => petArt(id, name, tier).url })
    const live = () => p.imgs.filter(im => im.src?.includes('@stage'))
    const next = async () => { await tick(); await tick() }
    const small = p.sheets(), a = make(), other = make()
    small.keep(['idle'])
    const actor = createActor({ sheets: a, fade: 0 })
    actor.step(); other.keep(['idle']); await next()
    assert.equal(actor.step().name, 'idle')
    assert.equal(a.get('idle'), other.get('idle'))
    other.clear()
    assert.equal(live().length, 1)
    for (const name of ['talk', 'walk', 'poke', 'sniff', 'cheer', 'sad', 'idle']) {
      actor.warm([name]); actor.step(); await next()
      assert.equal(live().length, 2)
      actor.warm([]); actor.act(name)
      assert.equal(actor.step().name, name)
      assert.equal(live().length, 1)
    }
    actor.warm(['walk']); actor.step(); await Promise.resolve()
    a.clear(); await next()
    assert.equal(live().length, 0)
    assert.ok(small.get('idle').src)
    small.clear()
  } finally { p.free() }
})
