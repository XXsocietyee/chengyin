'use strict'
// 第 36、43 条：点「继续」，题收回刚才那一行，等服务器的那几秒停在做完那一屏。老卡、老面板一帧不出，故事不跳到最上面，下一站的卡整个露出来。
// 没修时：到站请求在路上的那几秒，到站半屏（「旧车票 开始任务」）盖在上面；重读路线超过四秒，老面板出来；整章重铺以后没人把滚动位置接回去，停在第一章最上面。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, KINDS, sleep, VH, X } = require('./kit.js')
const BAD = ['老卡', '老面板', '老任务页', '开始弹窗', '空']
/** 做到第 at 站答对、能点继续。判对那一刻先交的那一次没连上：这一份看的是点了「继续」以后才去到站的几种慢法（先交上的在 story-gate） */
async function ready(t, o, at) {
  const w = await start(Object.assign({ jump: true, cut: true }, o)); t.after(() => w.close()); await w.opening(); w.clear(); w.jumpy = true
  for (let n = 1; n <= at; n += 1) {
    const kind = o.kinds[(n - 1) % o.kinds.length]; await w.start(n); if (kind === 'story') await w.give(kind, false); w.deaf = n === at; await w.give(kind, true)
    if (kind === 'story') { assert.equal(w.kit.quiz, 'told'); assert.ok(w.kit.kit.ended && w.kit.told.text) }
    else await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
    w.deaf = false
    if (n < at) { w.shell.onNext(); await w.until(() => w.done.has(n), '走完'); await sleep(150); if (w.page._chapterTrailNext) { w.page.onStoryDone(); await w.until(() => !w.page._chapterTrailNext, '下一章'); await w.door() } }
  }
  return w
}
/** 每 50 毫秒看一眼，再加每一次 setData 之后看一眼：一帧都不放过 */
async function next(w, at, lag) {
  const once = new Set(), set = w.page.setData; w.page.setData = (p, cb) => { set(p, cb); const d = w.page.data, k = d.playKit || {}; if (d.sheet && d.sheet.show) once.add('老卡'); if (k.kit && !k.quiz && k.show) once.add('老面板') }
  w.lag = lag; const f = w.film()
  if (w.kit.told) assert.equal(w.shell, null)
  else w.shell.onNext()
  const shown = () => w.page.data.chapterParas.some((p) => p.kind === 'game' && String(p.nodeId) === String(9001 + at)) && w.page.data.nodes.some((n) => n.done && n.nodeId === 9000 + at)
  await w.until(shown, '下一站的卡', lag * 3 / 10 + 3000); await sleep(150); f.stop(); return { l: f.l, once: [...once] }
}
const WX = require('node:fs').readFileSync(require('node:path').join(X, 'pages/play/index.wxml'), 'utf8'), IF = (re) => new Function('d', 'plim', 'with (d) { return !!(' + re.exec(WX)[1] + ') }'), OUT = IF(/<block wx:if="\{\{([^"]*)\}\}"><block wx:if="\{\{!dice\.way\}\}">\s*<view wx:if="\{\{!\(\(dice/), IN = IF(/<view wx:if="\{\{([^"]*)\}\}" class="nxd" style="position:relative/), ROW = (d, p) => OUT(d, p) && IN(d, p)
const clean = (w, r) => { const seen = [...new Set(r.l.flatMap((x) => x.up))]; BAD.forEach((b) => assert.ok(!seen.includes(b), b + ' 出来了：' + w.line(r.l))); assert.deepEqual(r.once, []) }

for (const lag of [100, 3000, 8000]) test(`第二章第三站，回话 ${lag} 毫秒：老卡不出、不跳到最上面，第四站的卡整个露出来`, async (t) => {
  const w = await ready(t, { kinds: ['choice'] }, 3), top = w.box.top; assert.ok(top > 200); const r = await next(w, 3, lag); clean(w, r)
  assert.ok(r.l.every((x) => x.top > 200), '跳到最上面：' + w.line(r.l)); assert.ok(w.box.moves.some((m) => m[2] === 'jump'), '台子没让它跳，白测了')
  const card = () => w.box.rect(w.box.rows().find((x) => !x.old && x.p.kind === 'game')); await w.until(() => card().bottom <= VH, '卡带到位', 1500).catch(() => {}); const k = card(); assert.ok(k.top >= 0 && k.bottom <= VH, '卡没露全 ' + JSON.stringify(k))
})
for (const kind of Object.keys(KINDS)) test(`${kind}：重读路线、到站都慢 5 秒，老面板、老卡一帧不出`, async (t) => { const w = await ready(t, { kinds: [kind], present: 'fullscreen' }, 1); clean(w, await next(w, 1, 5000)) })
test('到站没送到：老卡也不出来，那一站放回没做完，再点能再试；没有空着', async (t) => {
  const w = await ready(t, { kinds: ['choice'] }, 1); w.lag = 300; const real = w.page.refreshRouteState; w.page.refreshRouteState = () => real().then(() => true); w.deaf = true; const f = w.film(); w.shell.onNext(); await w.until(() => !w.page._quizLaid && w.page._quizCame === '', '放回没做完', 3000); await sleep(60); f.stop(); clean(w, { l: f.l, once: [] }); assert.equal(w.done.size, 0); assert.equal(w.page.data.quiz.land, '')
  w.deaf = false; w.page.openSheet(w.page.data.nodes[0]); await w.until(() => w.done.has(1), '再试走完', 4000); assert.equal(w.page.data.sheet.show, false)
})
test('重读路线没成：停在做完那一屏，自己再走一次，不出老面板', async (t) => {
  const w = await ready(t, { kinds: ['sorting'], present: 'fullscreen' }, 1); w.deaf = true; w.lag = 200; w.shell.onNext(); await sleep(300); assert.equal(w.old(), false); assert.equal(w.done.size, 0); w.deaf = false
  await w.until(() => w.done.has(1), '自己接着走', 3000); assert.equal(w.old(), false)
})
test('等的时候玩家自己滑走了：不拽回来', async (t) => {
  const w = await ready(t, { kinds: ['choice'] }, 3); w.jumpy = false; w.lag = 1000; w.shell.onNext(); await sleep(150); const was = w.box.top; w.box.swipe(-160); const at = w.box.top; assert.ok(was - at > 100, '没滑动，白测了')
  await w.until(() => w.page.data.nodes[2].done && w.page.data.chapterParas.some((p) => p.kind === 'game'), '下一站的卡', 3000); await sleep(150); assert.equal(w.box.top, at, '被拽走了')
})
test('等服务器的时候，不出「去下一站 刚做完的这一站」那一行（点了会把老卡叫出来）', async (t) => {
  const w = await ready(t, { kinds: ['choice'] }, 1), row = () => ROW(w.page.data, { go: () => false, end: (l) => !l.length || !['game', 'kit'].includes(l[l.length - 1].kind) }), set = w.page.setData, seen = []; w.lag = 1000
  w.page.setData = (p, cb) => { set(p, cb); const n = w.page.data.nextNode; if (row()) seen.push(String(n && n.nodeId)) }; w.shell.onNext(); await sleep(200); assert.equal(w.done.size, 0); assert.equal(row(), false); await w.until(() => w.done.has(1), '走完', 3000); w.page.openChapterFull(); assert.equal(row(), false, '节点还没重读就先放开了'); await w.until(() => w.page.data.chapterParas.some((p) => p.kind === 'game'), '下一站的卡', 3000); await sleep(30); assert.deepEqual(seen, []); assert.equal(w.page.data.quiz.land, '')
})
test('读回复读了 25 秒才点继续：还是直接收回做完那一行，不放回没做完的样子', async (t) => {
  const w = await ready(t, { kinds: ['choice'] }, 1); await sleep(2600); clean(w, await next(w, 1, 1000)); assert.ok(w.page.data.chapterParas.some((p) => p.kind === 'stopdone'))
  const v = await ready(t, { kinds: ['choice'] }, 1); await sleep(2600); v.lag = 1000; v.shell.onNext(); await sleep(60); assert.ok(v.page.data.chapterParas.some((p) => p.kind === 'stopdone'), '等的时候又成了没做完')
})
