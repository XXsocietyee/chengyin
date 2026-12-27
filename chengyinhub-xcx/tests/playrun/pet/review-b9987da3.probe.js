'use strict'
// b9987da3 独审新探针。文件名不带 .test，默认不跑；手跑：node --test tests/playrun/pet/review-b9987da3.probe.js
// 对别的版本跑：REVIEW_REV=3238a5fd（临时写 pages/play/utils/_review_tb.js，跑完删）
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const rig = require('../m7-f/rig.js')
const acts = require('../../../pages/playkit/utils/theme-backpack-acts.js')
const panel = require('../../../pages/playrun/components/panel-items/index.js')
let FILE = 'theme-backpack.js'
if (process.env.REVIEW_REV) {
  FILE = '_review_tb.js'
  const to = path.join(rig.XCX, 'pages/play/utils', FILE)
  fs.writeFileSync(to, execFileSync('git', ['show', process.env.REVIEW_REV + ':chengyinhub-xcx/pages/play/utils/theme-backpack.js'], { cwd: rig.XCX }))
  test.after(() => fs.rmSync(to, { force: true }))
}
const mod = require('../../../pages/play/utils/' + FILE)
const tick = () => new Promise(setImmediate)
const ITEM = id => ({ kind: 'ITEM', id, name: '物' + id, quantity: 1, stat: 'HP', delta: 1 })

async function boot(mode) {
  const net = [], all = []
  const server = { version: 1, items: ['thing', 'other'], applied: new Set() }
  const view = () => ({ topicId: 7, sessionId: 21, version: server.version, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true, allowDiscard: true, contents: server.items.map(ITEM) })
  const apply = d => { if (server.applied.has(d.actionId)) return; server.applied.add(d.actionId); server.version++; server.items = server.items.filter(x => x !== d.contentId) }
  const api = (u, method, data) => new Promise(resolve => { const c = { method, data: rig.clone(data), resolve }; net.push(c); all.push(c) })
  const p = rig.page({ topicId: 7 })
  Object.assign(p, mod.methods(api), acts.methods(mod.kit(api)), { _playOwner: 'u1', _isPlayAccountCurrent: () => true, _routeState: { sessionId: '21', version: 1 } })
  p._stopThemePoll = () => {}
  const run = { enabled: true, sessionId: '21', stateVersion: 1, leg: { play: 'walk', stop: 1 }, road: { now: 1, nodeId: '1' }, items: [], zero: [], answers: [] }
  if (mode === '宠物问话') p._watchBagItems(() => {})
  else p._applyBagRun(run, panel)
  const open = p.openThemeBackpack()
  net.shift().resolve({ code: 200, data: view() })
  await open; await tick()
  return { mode, p, net, all, run, view, apply, server }
}
const lose = p => { p._routeState = { sessionId: '', version: 0 }; p._serverRunKey = '' }
const back = (p, id = '21') => { p._routeState = { sessionId: id, version: 1 } }
const lost = p => !p._routeState.sessionId && !p._serverRunKey
const posts = c => c.all.filter(x => x.method === 'POST')
const click = (p, id = 'thing', operation = 'DISCARD') => p.onThemeBagAction({ detail: { operation, id } })
/* 发第一条丢弃；「发出后急停」在它还没回话时收掉掷骰 */
const first = (c) => { click(c.p); if (c.mode === '发出后急停') { c.killed = true; c.p._applyBagRun({ ...c.run, enabled: false }, panel) } }
const answer = (c, x, kind) => {
  c.net.splice(c.net.indexOf(x), 1)
  if (x.method === 'GET') return x.resolve(kind === 'ok' ? { code: 200, data: c.view() } : { netFail: true })
  if (kind === 'ok') { c.apply(x.data); return x.resolve({ code: 200, data: c.view() }) }
  if (kind === 'reject') return x.resolve({ code: 500, msg: '不行' })
  if (kind === 'lostAfter') c.apply(x.data)
  x.resolve({ netFail: true })
}
const state = c => c.killed ? { ...c.run, enabled: false } : { ...c.run }

/* ---- 随机交错 ---- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
async function fuzz(mode, seed) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)]
  const c = await boot(mode), { p, net, all } = c
  const trace = [], settled = new Set(), sent = []
  const fail = why => { throw new Error(`${mode} seed=${seed} ${why}\n  ${trace.join(' → ')}`) }
  const check = () => {
    for (const x of posts(c).slice(sent.length)) {
      const prev = sent[sent.length - 1]
      if (prev && prev.actionId !== x.data.actionId && !settled.has(prev.actionId)) fail('上一条没落定就换了新操作号')
      const same = sent.find(y => y.actionId === x.data.actionId)
      if (same) assert.deepEqual(x.data, same, '同号不同内容 seed=' + seed)
      sent.push(x.data)
    }
    if (net.filter(x => x.method === 'POST').length > 1) fail('同时两条写在路上')
  }
  const reply = async (x, kind) => {
    if (x.method === 'POST' && (kind === 'ok' || kind === 'reject') && !lost(p)) settled.add(x.data.actionId)
    answer(c, x, kind); await tick()
  }
  first(c); await tick(); check()
  for (let i = 0; i < 40; i++) {
    const ev = pick(['丢号', '丢号', '回号', '回号', '开', '关', '刷', '新状态', '丢thing', '用thing', '丢other', '重试', '回话', '回话', '回话'])
    const pending = !!p._themePending, n = all.length
    let kind = ''
    if (ev === '丢号') lose(p)
    else if (ev === '回号') back(p)
    else if (ev === '开') p.openThemeBackpack()
    else if (ev === '关') p.closeThemeBackpack()
    else if (ev === '刷') p.refreshThemeBackpack()
    else if (ev === '新状态') { if (mode !== '宠物问话') p._applyBagRun(state(c), panel) }
    else if (ev === '丢thing') click(p)
    else if (ev === '用thing') click(p, 'thing', 'USE')
    else if (ev === '丢other') click(p, 'other')
    else if (ev === '重试') p.retryThemeBagAction()
    else if (net.length) { const x = pick(net); kind = x.method === 'GET' ? pick(['ok', 'ok', 'net']) : pick(['ok', 'reject', 'net', 'lostAfter']); trace.push(x.method + kind); await reply(x, kind) }
    if (ev !== '回话') trace.push(ev)
    await tick(); check()
    if (lost(p) && pending && ev !== '回话' && all.length !== n) fail('缺号且未确认时发了请求')
    if ((ev === '开' || ev === '刷') && p._themePending && p.data.themeBagUnknown && !p.data.themeBagError) fail('未确认但提示没了')
  }
  // 收尾：局号回来、回话到齐、没确认的重试成功，然后丢另一件
  trace.push('收尾'); back(p)
  for (let i = 0; i < 30 && net.length; i++) await reply(net[0], 'ok')
  if (p._themePending) {
    p.retryThemeBagAction(); await tick(); check()
    if (!net.some(x => x.method === 'POST')) fail('重试发不出去')
  }
  for (let i = 0; i < 30 && net.length; i++) { await reply(net[0], 'ok'); check() }
  if (p._themePending || p._themeSending || p.data.themeBagBusy || p.data.themeBagUnknown) fail('卡住')
  const read = p.refreshThemeBackpack(); await tick()
  if (!net.length) fail('再也不读了')
  while (net.length) await reply(net[0], 'ok')
  await read
  c.server.items = [...new Set([...c.server.items, 'other'])]; c.server.version++
  const again = p.refreshThemeBackpack(); await tick(); while (net.length) await reply(net[0], 'ok'); await again
  const before = posts(c).length
  click(p, 'other'); await tick(); check()
  if (posts(c).length !== before + 1 || posts(c)[before].data.contentId !== 'other') fail('丢不了另一件')
  while (net.length) await reply(net[0], 'ok')
  if (p._themePending || p.data.themeBagBusy || p.data.themeBag.items.some(x => x.id === 'other')) fail('另一件没丢掉')
}
for (const mode of ['掷骰', '宠物问话', '发出后急停']) test(`随机交错 3000 条 × 40 步｜${mode}`, async () => {
  const bad = new Map()
  for (let s = 1; s <= 3000; s++) {
    try { await fuzz(mode, s) } catch (e) { const k = e.message.split('\n')[0].replace(/.*seed=\d+ /, ''); if (!bad.has(k)) bad.set(k, { n: 0, first: e.message }); bad.get(k).n++ }
  }
  assert.equal(bad.size, 0, [...bad.values()].map(v => `${v.n} 条，例：${v.first}`).join('\n'))
})

/* ---- 定向 ---- */
for (const mode of ['掷骰', '宠物问话', '发出后急停']) {
  for (const last of ['ok', 'reject', 'net']) test(`局号丢回三次再重试得到 ${last}，之后丢另一件｜${mode}`, async () => {
    const c = await boot(mode), { p, net } = c
    first(c); await tick(); answer(c, net[0], 'net'); await tick()
    const id = posts(c)[0].data.actionId
    for (let i = 0; i < 3; i++) {
      lose(p); p.openThemeBackpack(); if (mode !== '宠物问话') p._applyBagRun(state(c), panel); p.refreshThemeBackpack(); click(p); p.retryThemeBagAction(); await tick()
      assert.equal(net.length, 0, '缺号时发了请求')
      assert.match(p.data.themeBagError, /未确认/)
      back(p); p.openThemeBackpack(); await tick(); while (net.length) { answer(c, net[0], 'ok'); await tick() }
      assert.match(p.data.themeBagError, /未确认/)
    }
    p.retryThemeBagAction(); p.retryThemeBagAction(); click(p); await tick()
    assert.equal(posts(c).length, 2, '连点发了两次')
    assert.equal(posts(c)[1].data.actionId, id)
    answer(c, net.find(x => x.method === 'POST'), last); await tick()
    while (net.length) { answer(c, net[0], 'ok'); await tick() }
    if (last === 'net') { assert.equal(p._themePending.actionId, id); p.retryThemeBagAction(); await tick(); assert.equal(posts(c)[2].data.actionId, id); answer(c, net[0], 'ok'); await tick() }
    while (net.length) { answer(c, net[0], 'ok'); await tick() }
    assert.ok(!p._themePending && !p.data.themeBagBusy && !p.data.themeBagUnknown)
    const n = posts(c).length
    click(p, 'other'); await tick()
    assert.equal(posts(c).length, n + 1); assert.notEqual(posts(c)[n].data.actionId, id)
    answer(c, net[0], 'ok'); await tick(); while (net.length) { answer(c, net[0], 'ok'); await tick() }
    assert.ok(!p._themePending && !p.data.themeBag.items.some(x => x.id === 'other'))
  })
  test(`一直没人重试：局号在时背包照读、提示一直在｜${mode}`, async () => {
    const c = await boot(mode), { p, net } = c
    first(c); await tick(); answer(c, net[0], 'net'); await tick()
    for (let i = 0; i < 20; i++) {
      p.closeThemeBackpack(); p.openThemeBackpack(); await tick()
      assert.ok(net.length, '不读了'); while (net.length) { answer(c, net[0], 'ok'); await tick() }
      p.refreshThemeBackpack(); await tick(); assert.ok(net.length); while (net.length) { answer(c, net[0], 'ok'); await tick() }
      assert.match(p.data.themeBagError, /未确认/)
    }
    assert.equal(posts(c).length, 1)
  })
  test(`局号一直不回来：不读不写、提示在｜${mode}`, async () => {
    const c = await boot(mode), { p, net, all } = c
    first(c); await tick(); answer(c, net[0], 'net'); await tick()
    lose(p); const n = all.length
    for (let i = 0; i < 20; i++) { p.closeThemeBackpack(); await p.openThemeBackpack(); await p.refreshThemeBackpack(); assert.match(p.data.themeBagError, /未确认/) }
    assert.equal(all.length, n)
  })
}

const SWITCH = { 换账号: p => { p._playOwner = 'u2' }, 换登录代次: p => { p._playLoginContext = { generation: 9 } }, 换主题: p => { p.data.topicId = 8 }, 换活动: p => { p.data.activityId = 5 }, 换局: p => back(p, '22') }
const FIRST = { 开背包: p => p.openThemeBackpack(), 刷新: p => p.refreshThemeBackpack(), 来新状态: (p, c) => c.mode === '宠物问话' ? p.refreshThemeBackpack() : p._applyBagRun(state(c), panel), 重试: p => p.retryThemeBagAction() }
for (const mode of ['掷骰', '宠物问话', '发出后急停']) for (const [sn, change] of Object.entries(SWITCH)) for (const [fn, then] of Object.entries(FIRST)) {
  test(`_themeOwner 是旧值时${sn}｜先${fn}｜${mode}`, async () => {
    const c = await boot(mode), { p, net } = c
    first(c); await tick(); answer(c, net[0], 'net'); await tick()
    lose(p); await p.openThemeBackpack()
    const oldOwner = p._themeOwner, oldBag = p._inventory, oldRaw = p._themeRaw
    assert.ok(oldOwner.includes('21'))
    change(p); if (sn !== '换局') back(p)
    c.server.items = []
    // 新状态这一路要带新局号
    if (sn === '换局') c.run.sessionId = '22'
    const view = () => ({ topicId: p.data.topicId, activityId: p.data.activityId, sessionId: Number(p._routeState.sessionId), version: 3, scope: 'PLAYER', status: 'ACTIVE', inventoryEnabled: true, contents: [] })
    then(p, c); await tick()
    const read = p.refreshThemeBackpack(); await tick()
    while (net.length) { net.shift().resolve({ code: 200, data: view() }); await tick() }
    await read
    p.retryThemeBagAction(); await tick()
    while (net.length) { net.shift().resolve({ code: 200, data: view() }); await tick() }
    assert.equal(posts(c).length, 1, '旧命令带过去了')
    assert.ok(!p._themePending && !p.data.themeBagBusy && !p.data.themeBagUnknown && !p._themeSending && !p.data.themeBagError)
    assert.ok(p._themeOwner !== oldOwner && p._inventory !== oldBag && p._themeRaw !== oldRaw)
    assert.deepEqual(p.data.themeBag.items, [], '旧物品漏过来')
  })
}

/* 缺号、有未确认命令时，掷骰那边换成另一局的状态，而页面这边局号还没补上 */
for (const off of [false, true]) test(`缺号时来了另一局 22 的状态（页面局号仍空）｜${off ? '先收旧面板再给新局' : '直接给新局'}：旧局主题物品不该还在`, async () => {
  const c = await boot('掷骰'), { p, net } = c
  first(c); await tick(); answer(c, net[0], 'net'); await tick()
  lose(p); if (off) p._applyBagRun(null)
  p._applyBagRun({ ...c.run, sessionId: '22' }, panel); await tick()
  assert.deepEqual(p.data.themeBag.items.map(x => x.id), [])
})

/* 上面那条现象的后果：缺号时点得动吗、局号回成 22 后清不清 */
test('上一条的后果：缺号时点它不发写；局号回成 22 后清干净', async () => {
  const c = await boot('掷骰'), { p, net } = c
  first(c); await tick(); answer(c, net[0], 'net'); await tick()
  lose(p); p._applyBagRun({ ...c.run, sessionId: '22' }, panel); await tick()
  click(p); click(p, 'other'); p.retryThemeBagAction(); await tick()
  assert.equal(posts(c).length, 1); assert.equal(net.length, 0)
  back(p, '22'); p.openThemeBackpack(); await tick()
  assert.ok(!p._themePending && !p.data.themeBagUnknown && !p.data.themeBagBusy)
  assert.deepEqual(p.data.themeBag.items, [])
})
