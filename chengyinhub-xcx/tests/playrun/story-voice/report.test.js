'use strict'
// 读到的、演过的报给服务器：真故事页，走 index.js 现有的 _syncThoughts。钟快十倍，攒的 1.5 秒这里是 150 毫秒。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, read, sleep, T, SAY, H, X } = require('./kit.js')
const AT = (d) => d.chapters[0].blocks.forEach((b) => { if (b.type === 'voice') b.at = 's' + b.key[1] })
const marks = (s) => (s.sync || []).filter((x) => x.heard || x.told).map(({ heard, told }) => Object.assign({}, heard && { heard }, told && { told })), WAIT = 230
const go = async (t, s = {}, o) => { const w = await open(Object.assign({ after: AT, t: false }, s), o); if (t) t.after(() => w.close()); await read(w); return w }
/** 数一数问了几次授权、读了几次步数 */
const count = (w) => { const n = { ask: 0, run: 0 }, { authorize, getWeRunData } = global.wx; global.wx.authorize = (q) => { n.ask += 1; if (authorize) authorize(q) }; global.wx.getWeRunData = (q) => { n.run += 1; getWeRunData(q) }; return n }

test('读到一句就带 heard；再读一次、重铺都不再报', async (t) => {
  const w = await go(t); w.hear('窗外'); await sleep(WAIT); assert.deepEqual(marks(w.s), [{ heard: { s2: 'v2' } }]); assert.deepEqual(w.s.sync.at(-1).claim, [])
  w.hear('窗外'); await w.again(); await sleep(WAIT); assert.equal(marks(w.s).length, 1)
})
test('没有 at 的、没有 key 的不报', async (t) => {
  const w = await go(t, { after: (d) => { AT(d); d.chapters[0].blocks.forEach((b) => { if (b.key === 'v1') delete b.at; if (b.key === 'v2') delete b.key }) } })
  w.hear('规矩'); w.hear('窗外'); await sleep(WAIT); assert.deepEqual(marks(w.s), [])
})
test('划过去没停在上面的也算', async (t) => {
  const w = await go(t), p = w.page.data.chapterParas, i = p.findIndex((x) => x.v && x.v.who === '心'); w.page._saveReadingPos(p[i]); await sleep(WAIT); assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1', s2: 'v2' } }], '正停着的那句还没算')
})
test('连着三句只发一次', async (t) => {
  const w = await go(t); w.hear('规矩'); await sleep(30); w.hear('窗外'); await sleep(30); w.hear('心'); await sleep(WAIT); assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1', s2: 'v2', s3: 'v3a' } }])
})
test('没发成的留着，下次一起带；报成了就不再报', async (t) => {
  const w = await go(t); w.s.lost = true; w.hear('规矩'); await sleep(WAIT); assert.equal(marks(w.s).length, 1); w.s.lost = false; w.hear('心'); await sleep(WAIT)
  assert.deepEqual(marks(w.s).slice(1), [{ heard: { s1: 'v1', s3: 'v3a' } }]); w.hear('窗外'); await sleep(WAIT); assert.deepEqual(marks(w.s).slice(2), [{ heard: { s2: 'v2' } }])
})
test('没发成就退出了：下次进来自己补上', async (t) => {
  const s = { after: AT, t: false, lost: true }, w = await open(s); await read(w); w.hear('规矩'); await sleep(WAIT); const store = w.kept(), { user, done } = w; w.close(); s.lost = false; s.sync = []
  const b = await open(s, { user, done, store }); t.after(() => b.close()); await b.enter(); await b.until(() => marks(s).length, '补上'); await sleep(WAIT); assert.deepEqual(marks(s), [{ heard: { s1: 'v1' } }])
})
test('离开页面、切到后台前还没发的立刻发；已经在路上的不发第二份', async () => {
  const w = await go(null), out = () => w.log.filter((x) => x.endsWith('/thought/sync')).length; let n = out()
  w.hear('规矩'); w.page.onHide(); assert.equal(out(), n + 1, '切后台，当场'); w.page.onShow(); await sleep(20); n = out(); w.hear('心'); w.page._diceFree(); w.page._playDisposed = true; assert.equal(out(), n + 1, '卸载，当场'); w.page._suspendForeground(); w.close(); await sleep(WAIT)
  assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1' } }, { heard: { s3: 'v3a' } }]); const kept = Object.entries(w.kept()).find(([k]) => k.startsWith('cy_story_resume:'))[1]; assert.deepEqual(kept.due, { h: {}, t: {} }, '页面没了，报成的也划掉')
})
test('换了账号、换了一局、换了主题：不把上一个人的带出去', async (t) => {
  const w = await open({ after: AT, t: false }), p = w.page; t.after(() => w.close()); await read(w)
  const { _isPlayAccountCurrent, _runSessionScope } = H.loadPageConfig(); let me = '1'; Object.assign(p, { _isPlayAccountCurrent, _runSessionScope, _playMember: () => me, _playOwner: '1', _playLoginContext: p._capturePlayLoginContext() })   // 台子把这两个换成了假的，这里要真的
  const send = () => p._syncThoughts([], null, true), none = async (why) => { await send(); assert.deepEqual(marks(w.s), [], why) }
  w.hear('规矩'); me = '2'; await sleep(WAIT); await none('页面还没重读'); p._playOwner = '2'; await none('页面归了新的人'); p._playOwner = me = '1'
  const was = p._routeState; p._routeState = Object.assign({}, was, { sessionId: '990099' }); await none('换了一局'); p._routeState = was; const id = p.data.topicId; p.data.topicId = 77; await none('换了主题'); p.data.topicId = id
  await send(); assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1' } }], '换回来还在')
})
test('没授权运动也能发：不弹授权、不读步数，两分钟之内也发', async (t) => {
  for (const run of [undefined, 0, 1]) {
    const w = await go(t, { run }); w.page._stepSyncAt = Date.now(); const n = count(w), at = w.page._stepSyncAt; w.hear('规矩'); await sleep(WAIT); w.hear('心'); await sleep(WAIT)
    assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1' } }, { heard: { s3: 'v3a' } }]); assert.deepEqual(n, { ask: 0, run: 0 }); assert.equal(w.page._stepSyncAt, at, '不占用步数的那两分钟'); assert.ok(w.s.sync.filter((x) => x.heard).every((x) => !x.encryptedData))
  }
})
test('还在路上的时候交答案：等它回来就交，不为它读步数，也不说步数没同步', async (t) => {
  const w = await go(t, { run: 1 }); w.page._routeState.thoughtCount = 0; const n = count(w); w.s.lost = true; w.hear('规矩'); const p = w.page._syncThoughts([], null, true); assert.equal(w.page._thoughtSyncPending.only, true)
  let sent = 0; await w.page._withThoughtSync(() => { sent += 1; return Promise.resolve({ code: 200 }) }); assert.equal(sent, 1); await p; assert.equal(n.run, 0)
})
test('想通了演过：带 told，只一次；回来的 told 不让整章重铺', async (t) => {
  const w = await go(t, { t: undefined }); await w.until(() => w.row('g:'), '认领到了'); w.hear('g:'); await sleep(WAIT); assert.deepEqual(marks(w.s), [], '得到那一行不报')
  w.s.thoughts = [Object.assign({}, T, { progress: 100, done: true })]; w.page.loadData(); await w.until(() => w.row('d:'), '想通了'); assert.equal((w.page.openClueDrawer(), w.page.data.clueDrawer.rows.find((r) => r.t === T.desc).d), T.name + ' · 想通了', '「本局线索」跟着写上'); w.page.closeClueDrawer(); await sleep(WAIT); assert.deepEqual(marks(w.s), [], '没演不报')
  w.hear('d:'); w.hear('规矩'); w.s.thoughts = [Object.assign({ told: true }, w.s.thoughts[0])]; let laid = 0; const lay = w.page.openChapterFull; w.page.openChapterFull = function (...a) { laid += 1; return lay.apply(this, a) }
  await sleep(WAIT); assert.deepEqual(marks(w.s), [{ heard: { s1: 'v1' }, told: ['door'] }]); assert.equal(laid, 0); await w.again(); await sleep(WAIT); assert.equal(marks(w.s).length, 1); assert.equal(w.row('d:').v.old, true, '这台手机演过的还在原处')
})
test('服务器说演过、这台手机没有记录：不再演，不弹获得，线索里照样有', async (t) => {
  const w = await go(t, { t: undefined, thoughts: [Object.assign({}, T, { progress: 100, done: true, told: true, bonus: [{ k: 'luck', n: 1 }] })] }); assert.equal(w.row('d:'), undefined); assert.equal(w.row('g:').v.old, true)
  w.hear('g:'); await sleep(WAIT); assert.deepEqual(w.gains, []); assert.deepEqual(marks(w.s), []); assert.equal((w.page.openClueDrawer(), w.page.data.clueDrawer.rows.find((r) => r.t === T.desc).d), T.name + ' · 想通了 · 幸运 +1'); w.page.closeClueDrawer(); await w.page.loadClueBook(); assert.deepEqual(w.page.data.clueBook.thoughts.map((x) => [x.name, x.done]), [[T.name, true]], '背包「线索」页后半也有')
})
test('两章里同名的一处：分两次带，都报到', async (t) => {
  const w = await go(t), kept = Object.keys(w.kept()).find((k) => k.startsWith('cy_story_resume:')); global.wx.setStorageSync(kept, Object.assign({}, global.wx.getStorageSync(kept), { due: { h: { '1|s1': 'a', '2|s1': 'b' }, t: {} } })); await w.again(); await sleep(WAIT * 2); assert.deepEqual(marks(w.s), [{ heard: { s1: 'a' } }, { heard: { s1: 'b' } }])
})
test('没开掷骰：读了也不发，发出去的和原来一个字节不差', async (t) => {
  const s = { after: AT }, w = await open(s, { topic: 9, dice: false }); t.after(() => w.close()); await w.enter(); await w.until(() => w.page.data.chapterParas.some((p) => p.kind === 'thought'), '念头')
  const p = w.page.data.chapterParas; w.page._saveReadingPos(p[p.length - 1]); w.page.onHide(); w.page.onShow(); await sleep(WAIT); assert.equal(w.page._voiceMarks, undefined); assert.ok(p.some((x) => x.text === SAY.心))
  assert.ok(s.sync.length); for (const x of s.sync) assert.deepEqual(Object.keys(x).filter((k) => !(k in w.page._sessionParams())).sort(), ['claim'])
})
