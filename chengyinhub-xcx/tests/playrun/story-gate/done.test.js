'use strict'
// 第 82 条：判对那一刻就在后面交上；没交成就退出的，再进来自己补上，停在做完的样子
const test = require('node:test'), assert = require('node:assert/strict'), { start, again, desk, sleep } = require('./kit.js')
/** 点第一站、答到能读回复 */
async function right(w, n = 1, kind = 'choice') { w.page.onStoryDone(); await w.until(w.can, '第 ' + n + ' 站的题'); await w.give(kind, true); await w.until(() => w.ph === 'read', '读回复') }
const inStory = (b) => b.until(() => b.scene === 'story' && b.page.data.order === 'read' && b.paras().length, '进故事', 8000)
const settled = async (b, n) => { await b.until(() => b.done.has(n) && b.count() === n, '补上第 ' + n + ' 站', 6000); await sleep(150) }
const kinds = (b) => b.paras().filter((p) => p.nodeId != null).map((p) => p.kind + (Number(p.nodeId) - 9000))

for (const [name, say] of [['开了定位', () => true], ['桌面完成', desk]]) {
  test('判对、没点「继续」就退出（' + name + '）：再进来是 1/8，不问，不出老站卡', async (t) => {
    const a = await start(t, { say }); await right(a); await a.until(() => a.done.has(1), '判对那一刻就交了', 2000); assert.equal(a.count(), 0, '读回复时进度先跳了'); assert.equal(a.posts.length, 1)
    const b = await again(t, a, { say }); await inStory(b); await sleep(150); assert.equal(b.count(), 1); assert.deepEqual(b.asked, []); assert.ok(kinds(b).includes('stopdone1')); assert.equal(b.frames.filter((f) => f.go || f.old).length, 0); assert.equal(b.posts.length, 0)
  })
  test('判对时断网、没交成就退出（' + name + '）：再进来自己补交，第一帧就是做完的样子', async (t) => {
    const a = await start(t, { say }); a.page.onStoryDone(); await a.until(a.can, '题'); const was = a.page.refreshRouteState; a.page.refreshRouteState = () => { a.off = true; return was.call(a.page) }; await a.give('choice', true); await a.until(() => a.ph === 'read', '读回复'); await sleep(80); assert.equal(a.done.size, 0)
    const b = await again(t, a, { say }); await inStory(b); await settled(b, 1); assert.deepEqual(b.asked, [], '又问了'); assert.equal(b.frames.filter((f) => f.go || f.old || f.next && !b.done.has(1)).length, 0, '老卡露出来了'); assert.equal(b.posts.length, 1); assert.equal(b.posts[0].startMode, name === '桌面完成' ? 'DESK' : undefined); assert.ok(kinds(b).includes('stopdone1')); assert.equal(b.page.data.advancedPlay.show, false); assert.equal(b.page.data.quiz.land, '')
  })
}
test('到了、回话丢了，退出再进：同一个编号，不多算', async (t) => {
  const a = await start(t, {}); a.deaf = true; await right(a); await a.until(() => a.done.has(1), '交了'); await sleep(60); const b = await again(t, a); await inStory(b); await sleep(150); assert.equal(b.count(), 1); assert.ok(a.keys.size + b.posts.length <= 1)
})
test('连点「继续」：只交一次，回到故事时已经是新的', async (t) => {
  const w = await start(t, {}); await right(w); await w.until(() => w.shell._m.view().ready, '能点'); await sleep(60); const c = w.shell; c.onNext(); c.onNext(); c.onNext(); await w.until(() => w.count() === 1, '1/8'); await sleep(200); assert.equal(w.posts.length, 1); assert.equal(w.sent.length, 1); assert.equal(w.frames.filter((f) => f.old).length, 0)
})
test('还在路上就点「继续」：等它回来，不交第二遍', async (t) => {
  const w = await start(t, {}); w.page.onStoryDone(); await w.until(w.can, '题'); await w.give('choice', true); w.lag = 1500; await w.go(); await w.until(() => w.count() === 1, '1/8', 6000); await sleep(200); assert.equal(w.posts.length, 1); assert.equal(w.frames.filter((f) => f.old).length, 0)
})
test('读回复的时候没交成，点「继续」再交，还是同一个编号；读的时候不弹话', async (t) => {
  const w = await start(t, {}); w.deaf = true; await right(w); await w.until(() => w.posts.length, '交过'); await sleep(80); assert.deepEqual(w.toasts, []); w.deaf = false; await w.go(); await w.until(() => w.count() === 1, '1/8', 6000); assert.equal(w.keys.size, 1); assert.equal(w.done.size, 1)
})
test('读回复的时候断网，网好了自己交上，不用点；还没点「继续」进度不跳', async (t) => {
  const w = await start(t, {}); w.page.onStoryDone(); await w.until(w.can, '题'); const was = w.page.refreshRouteState; w.page.refreshRouteState = () => { w.off = true; w.page.refreshRouteState = was; return was.call(w.page) }; await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); await sleep(100); assert.equal(w.done.size, 0); w.off = false
  await w.until(() => w.done.has(1), '自己交上', 3000); assert.equal(w.count(), 0); assert.equal(w.posts.length, 1); await w.go(); await w.until(() => w.count() === 1, '1/8'); assert.equal(w.posts.length, 1)
})
test('服务器说太远：读回复的时候不弹，点「继续」再说；不多交', async (t) => {
  const w = await start(t, { say: (m) => !/还没到/.test(m.title) }); w.far = true; await right(w); await w.until(() => w.posts.length, '交过'); await sleep(80); const n = w.asked.length; assert.equal(n, 1); await w.go(); await w.until(() => w.asked.length > n, '说太远'); assert.equal(w.count(), 0); assert.equal(w.page.data.sheet.show, false)
})
test('一站两题：第一道过了不交，再进来也不补；第二道过了才算', async (t) => {
  const two = { kinds: [['choice', 'spell']] }, a = await start(t, two); a.page.onStoryDone(); await a.until(a.can, '题'); await a.give('choice', true); await sleep(120); assert.equal(a.posts.length, 0); assert.equal(a.done.size, 0)
  const b = await again(t, a); await inStory(b); await sleep(200); assert.equal(b.posts.length, 0); assert.equal(b.count(), 0); b.page.onStoryDone(); await b.until(() => b.can() && b.shell.data.q.kind === 'spell', '第二道'); await b.give('spell', true); await b.until(() => b.done.has(1), '交了'); assert.equal(b.posts.length, 1); assert.equal(b.count(), 0)
})
test('答错、没答完就退出：再进来不补', async (t) => {
  const a = await start(t, {}); a.page.onStoryDone(); await a.until(a.can, '题'); await a.give('choice', false); const b = await again(t, a); await inStory(b); await sleep(200); assert.equal(b.posts.length, 0); assert.equal(b.count(), 0); assert.equal(b.up().seat, true)
})
test('没确认过到没到场的（这台手机没有记）：不替玩家交，照旧点了再问', async (t) => {
  const a = await start(t, {}); a.off = false; const was = a.page.refreshRouteState; a.page.refreshRouteState = () => { a.off = true; return was.call(a.page) }; await right(a); await sleep(60); const b = await again(t, a, { store: {} }); await inStory(b); await sleep(250); assert.equal(b.posts.length, 0); assert.deepEqual(b.asked, []); assert.equal(b.count(), 0); assert.equal(b.up().seat, true); assert.equal(b.up().next, false)
  b.page.onStoryDone(); await b.until(() => b.count() === 1, '到站', 6000); assert.equal(b.asked[0], '开启定位')
})
test('第二站：不用再问，没交成就退出的照样补', async (t) => {
  const a = await start(t, {}); await right(a); await a.go(); await a.ready(2); const was = a.page.refreshRouteState; a.page.refreshRouteState = () => { a.off = true; return was.call(a.page) }; await right(a, 2); await sleep(60); assert.equal(a.done.size, 1); const b = await again(t, a); await inStory(b); await settled(b, 2); assert.deepEqual(b.asked, []); assert.equal(b.posts.length, 1)
})
test('读回复时切到后台再回来：不乱跳，点「继续」照走', async (t) => {
  const w = await start(t, {}); await right(w); await w.until(() => w.done.has(1), '交了'); w.hide(); await sleep(60); w.show(); await sleep(150); assert.equal(w.ph, 'read'); await w.go(); await w.until(() => w.count() === 1, '1/8'); await sleep(150); assert.equal(w.posts.length, 1); assert.equal(w.page.data.advancedPlay.show, false)
})
