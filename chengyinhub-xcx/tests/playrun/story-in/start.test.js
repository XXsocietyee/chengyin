'use strict'
// 第 18 条：定位在开题前问，答完直接往下走
const test = require('node:test'), assert = require('node:assert/strict')
const { open, clean, sleep } = require('./kit.js')
const start = async (t, o) => { const w = await open(Object.assign({ sky: true }, o)); t.after(() => w.close()); await w.opening(); await w.ready(1); return w }
/** 答对、继续、到站；中间一句不许问 */
const through = async (w, n) => { const a = w.asked.length, s = w.sheets.length; await w.give('choice', true); await w.go(); await w.until(() => w.done.has(n), '第 ' + n + ' 站走完'); await sleep(60); assert.deepEqual(w.asked.slice(a), [], '答完又问了'); assert.equal(w.sheets.length, s, '答完又弹了换方式'); assert.equal(w.cards, 0) }
const back = async (t, a, o) => { const b = await open(Object.assign({ sky: true, user: a.user, done: a.done, store: a.kept() }, o)); t.after(() => b.close()); b.srv.sessions = a.srv.sessions; await b.enter(); await b.until(() => b.scene === 'story' && b.paras().length, '进故事'); await sleep(60); return b }
const again = async (t, a, o) => { const b = await open(Object.assign({ sky: true, user: a.user, done: a.done, store: a.kept() }, o)); t.after(() => b.close()); b.srv.sessions = a.srv.sessions; await b.enter(); await b.until(() => b.scene === 'story', '进故事'); await b.ready(1); return b }
const no = (m) => !/开启定位/.test(m.title)      // 定位点「暂不开启」，桌面完成点「开始」

for (const at of ['lat', 'none']) test((at === 'lat' ? '有坐标' : '没有坐标') + '的第一站：先问，问完才开题；答完不问，后面的站也不问', async (t) => {
  const w = await start(t, { at, say: (m) => { assert.equal(w.srv.sent.length, 0, '题已经开了才问'); return true } }); await w.watch(() => w.end(), w.can, '题'); clean(assert, w); assert.deepEqual(w.asked, ['开启定位'])
  await through(w, 1); assert.deepEqual(w.sent, [{ n: 1 }]); await w.ready(2); await w.watch(() => w.end(), w.can, '第二站'); clean(assert, w); await through(w, 2); assert.equal(w.asked.length, 1)
})
for (const at of ['lat', 'none']) test((at === 'lat' ? '有坐标' : '没有坐标') + '：不开定位、选桌面完成，都在开题前；到达带着桌面完成', async (t) => {
  const w = await start(t, { at, say: no }); await w.watch(() => w.end(), w.can, '题'); clean(assert, w); assert.deepEqual(w.asked, ['开启定位', '没开定位，按桌面完成？'])
  await through(w, 1); assert.deepEqual(w.sent, [{ n: 1, startMode: 'DESK' }]); await w.ready(2); w.end(); await w.until(w.can, '第二站'); await through(w, 2); assert.equal(w.asked.length, 2)
})
test('「再想想」：停在故事里原来的地方，不开题、不替玩家选；再点那一站再问', async (t) => {
  let yes = () => false; const w = await start(t, { say: (m) => yes(m) }), was = JSON.stringify(w.paras().map((p) => [p.kind, p.text])); w.end(); await w.until(() => w.asked.length === 2, '问完'); await sleep(60)
  assert.equal(JSON.stringify(w.paras().map((p) => [p.kind, p.text])), was, '正文动了'); assert.equal(w.page.data.advancedPlay.show, false); assert.equal(w.page._deskStart(), false); assert.equal(w.srv.sent.length, 0); assert.deepEqual(w.sent, [])
  w.end(); await w.until(() => w.asked.length === 3, '再问'); await sleep(40); assert.equal(w.asked[2], '没开定位，按桌面完成？'); yes = no; await w.watch(() => w.end(), w.can, '题'); clean(assert, w); await through(w, 1); assert.equal(w.sent[0].startMode, 'DESK')
})
test('有站点码的路线，不扫也不开定位：开题前给「换个方式」，选了才开', async (t) => {
  const w = await start(t, { say: no }), p = w.page; p.setData({ merchantCount: 1 }); p.onScanArrive = () => { w.scans = (w.scans || 0) + 1 }; w.end(); await w.until(() => w.scans, '扫码'); assert.equal(p.data.advancedPlay.show, false)
  w.end(); await w.until(() => w.sheets.length, '换个方式'); assert.equal(p.data.advancedPlay.show, false); p.onStartModeCancel(); await sleep(30); assert.equal(p.data.advancedPlay.show, false)
  w.end(); await w.until(() => w.sheets.length === 2, '再问'); const i = p.data.startModeSheetItems.findIndex((x) => /桌面完成/.test(x)); await w.watch(() => p.onStartModeSelect({ detail: { index: i } }), w.can, '题'); clean(assert, w); await through(w, 1); assert.equal(w.sent[0].startMode, 'DESK')
})
test('点了开启定位，微信里却没授权：再点那一站，开题前给「换个方式」，选完接着开题', async (t) => {
  const w = await start(t, { gps: () => false, say: (m) => !/打开定位/.test(m.title) }), p = w.page; w.end(); await w.until(() => w.fixes, '取过定位'); await sleep(40); assert.equal(p.data.advancedPlay.show, false)
  w.end(); await w.until(() => w.sheets.length, '换个方式'); assert.equal(p.data.advancedPlay.show, false); const i = p.data.startModeSheetItems.findIndex((x) => /桌面完成/.test(x)); await w.watch(() => p.onStartModeSelect({ detail: { index: i } }), w.can, '题'); clean(assert, w); await through(w, 1)
})
test('离起点太远：开题前就说，改在替代站开局的到达带着它', async (t) => {
  const w = await start(t, { away: { latitude: 31.3, longitude: 121.4 }, say: (m) => !/还没到起点/.test(m.title) }), p = w.page; p._noteRunStart({ altStations: [{ id: 7, name: '北门' }] })   // 正式游玩时 loadData 现在不读这几样（老问题，写在 PR 里），这里直接给
  w.end(); await w.until(() => w.sheets.length, '换个方式'); assert.deepEqual(w.asked, ['开启定位', '还没到起点']); assert.equal(p.data.advancedPlay.show, false)
  await w.watch(() => p.onStartModeSelect({ detail: { index: p.data.startModeSheetItems.findIndex((x) => /北门/.test(x)) } }), w.can, '题'); clean(assert, w); await through(w, 1); assert.deepEqual(w.sent, [{ n: 1, startMode: 'ALT', altStationId: '7' }])
})

for (const [name, say] of [['开了定位', () => true], ['桌面完成', no]]) {
  test('答到一半退出重进（' + name + '）：开了定位的还是开题前问；桌面完成一局只问一次', async (t) => {
    const a = await start(t, { say }); a.end(); await a.until(a.can, '题'); await a.give('choice', false); a.close()
    const b = await again(t, a, { say }); await b.watch(() => b.end(), b.can, '题'); clean(assert, b); assert.equal(b.asked.length > 0, name === '开了定位', JSON.stringify(b.asked)); await through(b, 1)
  })
  test('答对了、没点继续就退出重进（' + name + '）：判对那一刻已经到站，不问，停在做完的样子', async (t) => {
    const a = await start(t, { say }); a.end(); await a.until(a.can, '题'); await a.give('choice', true); await a.until(() => a.done.has(1), '判对就到站'); assert.equal(a.page.data.nodes[0].done, false, '读回复时进度先跳了'); a.close()
    const b = await back(t, a, { say }); assert.equal(b.node(1).done, true); assert.deepEqual(b.asked, []); assert.equal(b.cards, 0); assert.equal(b.page.data.advancedPlay.show, false); assert.deepEqual(b.sent, [])
  })
  test('换了手机（' + name + '，本机什么都没存）：开题前问', async (t) => {
    const a = await start(t, { say }); a.end(); await a.until(a.can, '题'); a.close(); const b = await again(t, a, { say, store: {} }); await b.watch(() => b.end(), b.can, '题'); clean(assert, b); assert.equal(b.asked[0], '开启定位'); await through(b, 1)
  })
  test('答题时切到后台再回来（' + name + '）：答完不问', async (t) => {
    const w = await start(t, { say }), p = w.page; w.end(); await w.until(w.can, '题'); p.onHide(); await sleep(60); p.onShow(); await sleep(60); await through(w, 1); assert.equal(w.sent[0].startMode, name === '桌面完成' ? 'DESK' : undefined)
  })
  test('到达那一下断网（' + name + '）：再点那一站接着到达，不问，不重答', async (t) => {
    let off = true; const w = await start(t, { say, lost: () => off }); w.end(); await w.until(w.can, '题'); const n = w.asked.length; await w.give('choice', true); await w.go(); await w.until(() => w.sent.length, '到达发出'); await sleep(60)
    assert.equal(w.done.size, 0); off = false; w.page.openSheet(w.node(1)); await w.until(() => w.done.has(1), '到站'); assert.equal(w.asked.length, n, '又问了'); assert.equal(w.cards, 0); assert.equal(w.srv.sent.filter((s) => s[0] === 'action').length, 1); assert.deepEqual(w.sent[1], w.sent[0])
  })
}
test('到达没送到就退出，重进：桌面完成不用再选一遍，自己补上', async (t) => {
  const a = await start(t, { say: no, lost: () => true }); a.end(); await a.until(a.can, '题'); await a.give('choice', true); await a.go(); await a.until(() => a.sent.length, '到达发出'); assert.equal(a.done.size, 0); a.close()
  const b = await back(t, a, { say: no }); await b.until(() => b.done.has(1), '到站', 9000); assert.deepEqual(b.asked, []); assert.equal(b.sent[0].startMode, 'DESK'); assert.equal(b.cards, 0)
})
test('正问着定位切到后台，回来再答：答完接着开题', async (t) => {
  const w = await start(t, { say: () => 'wait' }), p = w.page; w.end(); await w.until(() => w.late, '问'); p.onHide(); await sleep(40); p.onShow(); await sleep(20); await w.watch(() => w.late.success({ confirm: true, cancel: false }), w.can, '题'); clean(assert, w); await through(w, 1)
})
test('开题后持续定位断了、人也走远了：答完不问，不弹，旧读数重取一次就到达', async (t) => {
  const w = await start(t), p = w.page; w.end(); await w.until(w.can, '题'); const n = w.asked.length
  p.setData({ gpsOk: false }); p._loc = { latitude: 31.3, longitude: 121.4, accuracy: 10, capturedAt: Date.now() - 60000 }; const f = w.fixes; await through(w, 1); assert.equal(w.asked.length, n); assert.equal(w.fixes, f + 1)
})
