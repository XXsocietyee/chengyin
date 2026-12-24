'use strict'
// 左滑进宠物只触发一次；主线题按系统返回倒着收回去、再点接着做；做到一半退出重进。ROOT=<检出目录> node review/scripts/20-swipe-back-quiz.js
const path = require('node:path'), X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx'), { open, KINDS, sleep } = require(path.join(X, 'tests/playrun/m7-q/kit.js'))
const at = (w) => (w.page.data.dice.scene || '没开') + ' 题' + (w.shell ? '在' : '不在') + ' 正文' + ((w.page.data.quiz || {}).veil ? '收着' : '露着') + ' 锁' + !!(w.page.data.quiz || {}).lock + ' ' + w.page.data.chapterParas.length + '段'
let bad = 0; const say = (ok, n, t) => { if (!ok) bad += 1; console.log((ok ? '好　' : '坏　') + n + '\n      ' + t) }
async function swipe() {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15] }); await w.opening(); await sleep(200); let n = 0; const tell = w.stage.c.tell; w.stage.c.tell = function (a) { if (a === 'pet-open') n += 1; return tell.apply(this, arguments) }
  const wx0 = require('node:fs').readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), names = [...new Set([...wx0.matchAll(/bind:?touch(?:start|end)="\{\{dice\.on \? '(\w+)' : ''\}\}"|bindtouchend="(on[Dd]ice\w+)"/g)].map((m) => m[1] || m[2]).filter(Boolean))]
  const go = (type, x) => { const t = [{ identifier: 0, clientX: x, clientY: 400, pageX: x, pageY: 400 }], e = { type, timeStamp: Date.now(), touches: type === 'touchend' ? [] : t, changedTouches: t, currentTarget: { dataset: {} }, target: { dataset: {} } }; w.page.onDicePet(e) }
  go('touchstart', 300); await sleep(8); go('touchmove', 200); await sleep(8); go('touchend', 90); await sleep(150); say(n === 1 && w.scene === 'pet', '左滑进宠物', '叫了 ' + n + ' 次，现在 ' + w.scene + '；模板里绑的是 ' + names); w.close()
}
async function back(dice, kind) {
  const w = await open({ kinds: [kind], dice, rolls: dice ? [15] : null }); if (dice) await w.opening(); else await w.enter(); await w.start(1); const a = at(w); w.page.onGameStageBack(); const t = []; for (const ms of [10, 60, 150]) { await sleep(ms); t.push(at(w)) }
  let ok = (dice ? w.scene === 'story' : !w.shell) && !(w.page.data.quiz || {}).veil && !w.page.data.leavePop.show; await w.at(1); w.card(1); await w.until(() => w.ph === 'play', '再点能开', 8000); await w.give(kind, true); await w.go(); await w.until(() => w.done.has(1), '走完', 8000); await sleep(150); ok = ok && (dice ? w.scene === 'story' : !w.shell) && !w.page.data.quiz.lock; say(ok, (dice ? '掷骰 ' : '没开掷骰 ') + kind + ' 按返回再点、做完', a + ' → ' + t.join(' → ') + ' → 再点做完 ' + at(w)); w.close()
}
async function again(dice, kind) {   // 先做完第一站，第二站做到一半退出
  const o = { kinds: ['choice', kind], dice, rolls: dice ? [15] : null }, a = await open(o); if (dice) await a.opening(); else await a.enter(); await a.start(1); await a.give('choice', true); await a.go(); await a.until(() => a.done.has(1), '第一站', 8000); await sleep(200)
  await sleep(300); await a.start(2); const store = a.kept(), user = a.user, done = a.done; a.close()
  const b = await open(Object.assign({}, o, { rolls: null, user, store, done })); await b.enter(); await b.until(() => b.page.data.chapterParas.length > 2, '正文', 9000); await sleep(1200); const x = at(b), self = b.ph === 'play'
  if (!self) { await b.at(2); b.card(2); await sleep(80); b.page.onStoryTap({}); await b.until(() => b.ph === 'play', '题能开', 9000) } await b.give(kind, true); await b.go(); await b.until(() => b.done.has(2), '走完', 8000); say(true, (dice ? '掷骰 ' : '没开掷骰 ') + kind + ' 做到一半退出重进', x + (self ? '，题自己开了' : '，题没自己开，点了才开') + ' → 做完'); b.close()
}
;(async () => { const T = [['滑', swipe]]; for (const d of [true, false]) for (const k of ['choice', 'match', 'spell']) { T.push(['返回' + d + k, () => back(d, k)]); T.push(['重进' + d + k, () => again(d, k)]) } for (const [n, f] of T) try { await f() } catch (e) { say(false, n, String(e.stack).slice(0, 400)) } console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'); process.exit(bad ? 1 : 0) })()
