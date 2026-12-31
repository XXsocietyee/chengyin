'use strict'
// 第 64 条：按「继续」回故事一次到位。从按下到落稳，每 16 毫秒、每次 setData 各看一眼：顶栏的样子、三颗圆钮、进度、距离、图标、老站卡，从头到尾一格都不变。
// 没修时：进度、距离等服务器回来才变；点了站、关了题，正文里冒出老站卡；自己按返回以后空屏到外壳收完；返回钮和红印重新挂一遍。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { road, watch, sleep, now, X } = require('./kit.js')
const pending = (w) => !!w.page._quizHud && !!(w.page._quizHud() || {}).sum
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], wear = (l) => ({ look: { style: l.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + l + ' look-dice' })
/** 一行一格：要一直一样的几样。样式里的过渡是怎么淡，不是样子，去掉 */
const face = (x) => JSON.stringify([x.hd, x.style.replace(/;transition:[^;]*/g, ''), x.compass, x.title, x.prog, x.bar, x.dist, x.acts, /has-seals/.test(x.page), x.cards])
const line = (l) => { const o = []; l.forEach((x) => { const s = face(x); if (!o.length || o[o.length - 1].s !== s) o.push({ s, at: x.at, why: x.why }) }); return o }
const flat = (l, why) => { const o = line(l); assert.equal(o.length, 1, why + '\n' + o.map((x) => x.at + ' [' + String(x.why).slice(0, 60) + '] ' + x.s).join('\n')) }
/** 故事露出来（题的外壳开始淡）以后，没有一颗图标是新挂上去的 */
const bare = (l) => l.forEach((x) => Object.values(x.icons).forEach((k) => assert.doesNotMatch(k, /^cyi--/, x.at + ' 还有遮罩图画的 ' + k)))
const kept = (l) => { const at = l.findIndex((x) => !/opacity:0/.test(x.style)), was = l[at - 1] || l[at]; l.slice(at).forEach((x) => Object.keys(x.icons).forEach((k) => assert.ok(k in was.icons || x.at > l[at].at + 3000, x.at + ' 又挂了一颗 ' + x.icons[k]))) }
async function land(t, n, o, lag) {
  const w = await road(o); t.after(() => w.close()); await w.past(n - 1); await w.go()
  // 同 film.js，录帧时用原速。十倍钟会把同步点击里的每次页面快照耗时也乘十。
  const fastNow = Date.now, fastTimer = global.setTimeout, offset = fastNow() - now()
  t.after(() => { Date.now = fastNow; global.setTimeout = fastTimer })
  Date.now = () => now() + offset
  global.setTimeout = require('node:timers').setTimeout
  w.lag = lag
  await w.give('choice', true)
  // 无画布的题组件不会回传收场事件，按本题回执收场，和快速继续用例一致。
  if (w.ph === 'right') w.shell.onSettle({ detail: { seq: w.shell.data.receipt.seq } })
  await w.read()
  if (lag) assert.ok(!w.done.has(n), '点继续时服务器还没收到到站')
  const f = watch(w); w.shell.onNext(); const framesAtReturn = f.l.length
  await w.until(() => w.done.has(n) && w.page.data.nodes[n - 1].done && !pending(w), '服务器回来', 12000); await sleep(60)
  const l = f.stop(), from = l.findIndex((x) => !/opacity:0/.test(x.style)); assert.ok(from > 0 && from < framesAtReturn && l[from].at < 200, '点下去就该露出来，首帧 ' + (l[from]?.at ?? '缺失') + ' ms'); return { w, l: l.slice(from), all: l }
}
for (const look of LOOKS) test(`${look}：答对回来，服务器慢一秒，顶上和正文一格不变`, async (t) => {
  const { l, all, w } = await land(t, 1, wear(look), 1000); flat(l, '变了'); kept(all); bare(all); assert.equal(l[0].prog, '1/8'); assert.equal(l[0].dist, ''); assert.equal(l[0].compass, false); assert.deepEqual(l[0].cards, []); assert.doesNotMatch(l[0].page, /has-seals/); assert.equal(w.page.data.sheet.show, false)
})
test('章末最后一站回来：写着「本章走完」，一格不变', async (t) => { const { l } = await land(t, 2, wear('stardust'), 600); flat(l, '变了'); assert.equal(l[0].prog, '2/8'); assert.equal(l[0].dist, '本章走完') })
test('服务器快：一样', async (t) => { const { l } = await land(t, 3, wear('stardust'), 0); flat(l, '变了'); assert.equal(l[0].prog, '3/8') })
test('读回复读了十九秒才点继续、服务器慢两秒：等的时候不退回没做完的样子', async (t) => {
  const w = await road(wear('stardust')); t.after(() => w.close()); await w.go(); await w.give('choice', true); await w.read(); await w.until(() => w.page._quizLaid, '摆好'); await sleep(1850); w.lag = 1500
  const f = watch(w); w.shell.onNext(); await w.until(() => w.done.has(1) && !pending(w), '回来', 9000); await sleep(60); const l = f.stop(), at = l.findIndex((x) => !/opacity:0/.test(x.style)); flat(l.slice(at), '变了')
})
test('题淡掉就能点、能滚：外壳开始淡，锁就放开', async (t) => {
  const { all } = await land(t, 1, wear('stardust'), 600), at = all.find((x) => !/opacity:0/.test(x.style)).at
  all.filter((x) => x.at >= at + 20).forEach((x) => { const d = JSON.parse(x.data); assert.equal(d.dice.lock, false, x.at + ' 还锁着'); assert.equal(d.quiz.lock, false) })
})
test('第一次点站：老站卡一格不出，空位一直在原处', async (t) => {
  const w = await road(wear('stardust')); t.after(() => w.close()); await w.until(() => w.page.data.dice.seat, '空位'); const f = watch(w); await w.go(); await sleep(60)
  f.stop().forEach((x) => { assert.deepEqual(x.cards, [], x.at + ' 老站卡'); const d = JSON.parse(x.data); assert.ok(d.dice.seat && d.dice.seat.id === 9001, x.at + ' 空位没了'); assert.equal(d.sheet.show, false) })
})
for (const [name, out] of [['题自己那颗返回', (w) => w.shell.onClose()], ['手机的返回键', (w) => w.page.onGameStageBack()]]) test(`没做完关掉（${name}）：顶栏和正文半路就淡回来，不等外壳收完；没有老站卡`, async (t) => {
  const w = await road(wear('stardust')); t.after(() => w.close()); await w.go(); await sleep(60); const f = watch(w); out(w); await w.until(() => !w.page.data.advancedPlay.show, '收完', 4000); await sleep(60)
  const l = f.stop(), at = l.findIndex((x) => !/opacity:0/.test(x.style)); assert.ok(l[at].at < 500, '空到 ' + l[at].at); flat(l.slice(at), '变了'); kept(l); assert.equal(l[at].prog, '0/8'); assert.deepEqual(l[at].cards, [])
  await w.go(); assert.equal(w.page._quizNow.nodeId, '9001', '还能再点开')
})
test('答错一次再答对回来：一格不变', async (t) => {
  const w = await road(wear('stardust')); t.after(() => w.close()); await w.go(); await w.give('choice', false); await w.give('choice', true); await w.read(); w.lag = 600
  const f = watch(w); w.shell.onNext(); await w.until(() => w.done.has(1) && !pending(w), '回来', 9000); await sleep(60); const l = f.stop(), at = l.findIndex((x) => !/opacity:0/.test(x.style)); flat(l.slice(at), '变了'); assert.equal(l[at].prog, '1/8')
})
test('次数用完、认了，按返回回故事：没有老站卡，进度没多', async (t) => {
  const w = await road(Object.assign({ limit: 1 }, wear('stardust'))); t.after(() => w.close()); await w.go(); w.answerWrong = w.answer({ index: 0 }); await w.until(() => w.ph === 'read', '收了', 8000); await sleep(60)
  const f = watch(w); w.shell.onClose(); await w.until(() => !w.page.data.advancedPlay.show, '收完', 4000); await sleep(60); const l = f.stop(), at = l.findIndex((x) => !/opacity:0/.test(x.style)); flat(l.slice(at), '变了'); assert.equal(l[at].prog, '0/8'); assert.deepEqual(l[at].cards, []); assert.doesNotMatch(l[at].hd, /is-kit/)
})
test('到站没送到：进度退回真的数', async (t) => {
  const w = await road(wear('stardust')); t.after(() => w.close()); await w.go(); w.deaf = true; await w.give('choice', true); await w.read(); const real = w.page.refreshRouteState; w.page.refreshRouteState = () => real().then(() => true); w.shell.onNext()
  await w.until(() => !w.page._quizLaid, '放回没做完', 6000); await sleep(30); assert.ok(!w.page.data.dice.sum); assert.equal(w.page.data.dice.near, null); assert.equal(w.page.data.doneCount, 0)
})
test('服务器还没回话就点下一站：接住、三个点，回来了自己开', async (t) => {
  const w = await road(wear('stardust')), p = w.page; t.after(() => w.close()); await w.go(); await w.give('choice', true); w.lag = 1500; await w.read(); w.shell.onNext(); await sleep(90); assert.equal(p.data.dice.seat.id, 9002); assert.equal(p.data.dice.gate, false, '服务器还没认，罗盘卡先不落')
  assert.equal(p.goStop(9002), true); assert.equal(p.goStop(9002), false); w.lag = 0
  await w.until(() => w.ph === 'play' && p._quizNow.nodeId === '9002', '下一站自己开', 9000); assert.equal(p.data.sheet.show, false); await w.until(() => !p.data.dice.going, '不等了')
})
const css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8'), wx = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
test('三颗圆钮自己靠右：左边的东西收起来也不会滑过去；没开掷骰的主题不碰', () => { assert.match(css, /\.look-dice \.chfull \.fx-story__acts \{ margin-left: auto; \}/) })
test('Skyline 上故事页的图标不用遮罩图：换成上好色的图，没到就什么都不画', () => {
  const { icons } = require(path.join(X, 'pages/playrun/story/icons.js')), LC = require(path.join(X, 'pages/play/utils/look-colors.js'))
  const I = icons(LC.colorsFor({ style: 'STARDUST', palette: 'DEFAULT' })); ['more', 'ok', 'tick', 'back', 'flag', 'go', 'play'].forEach((k) => { assert.match(I[k], /^data:image\/svg\+xml,/); assert.ok(wx.includes('src="{{dice.ico.' + k + '}}"'), k) })
  const on = (s, p) => decodeURIComponent(icons(LC.colorsFor({ style: s, palette: p, dice: true })).ok).match(/stroke='(#\w+)'/)[1], tok = fs.readFileSync(path.join(X, 'pages/play/look-tokens.wxss'), 'utf8')
  for (const s of LOOKS) for (const p of ['default', 'blue', 'red', 'yellow', 'white']) { const g = (pre) => new RegExp('^' + pre.replace(/\./g, '\\.') + '\\.look--' + s + '\\.look-palette--' + p + '[,{ ][^{]*\\{[^}]*--lk-on-a:(#\\w+)', 'm').exec(tok); const m = g('.look-dice') || g(''); assert.ok(m, s + p); assert.equal(on(s.toUpperCase(), p.toUpperCase()), m[1], s + p) }
  assert.match(fs.readFileSync(path.join(X, 'pages/play/utils/dice-run.js'), 'utf8'), /if \(this\._sky\) this\._diceSet\(\{ ico:/)
})
