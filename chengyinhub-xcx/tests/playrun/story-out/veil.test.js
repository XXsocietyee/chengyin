'use strict'
// 第 17 条：开着掷骰，从题盖上去到点「继续」，故事正文一直看不见。七种题、四套外观、量得到量不到自己那几段、从老卡进来，都一样。
// 手机（Skyline）上 .chfull__stage 挂着「倒下、立起」的动画样式（dice-run.js _diceFallSky），立着的时候一直给 opacity:1，内联 style 里写的盖不过它：这里照手机那样算。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, KINDS, sleep, X } = require('../m7-q/kit.js')
const PF = require(path.join(X, 'pages/play/utils/page-fall.js')), SRC = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const styleOf = (cls) => new RegExp('class="' + cls + '[ "][^>]*?\\sstyle="([^"]*)"').exec(SRC)[1], STAGE = styleOf('chfull__stage'), SCROLL = styleOf('chfull__scroll')
const fill = (s, d) => s.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => { const v = new Function('d', 'with(d){return (' + e + ')}')(d); return v == null ? '' : v })
const alpha = (css) => { const a = [...css.matchAll(/(?:^|;)\s*opacity:\s*([\d.]+)/g)]; return a.length ? +a[a.length - 1][1] : 1 }
/** 故事那一层此刻要到的透明度。sky：手机，动画样式的那一份盖过内联的 */
function shown(data, sky) {
  const d = Object.assign({}, data, { sky }), up = PF.fallUpdater({ p: { value: 0 }, H: { value: 844 }, hz: { value: 250 }, f: { value: 603 } }, 'stardust')()
  return (sky ? up.opacity : alpha(fill(STAGE, d))) * alpha(fill(SCROLL, d))
}

async function walk(t, kind, o) {
  const w = await open(Object.assign({ dice: true, rolls: [15], kinds: [kind] }, o)); t.after(() => w.close()); w.page.data.reducedMotion = false; await w.opening()
  if (o && o.ball) { while (w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data.stat.hp > 1) w.call('GET', '/dev/wrong', { topicId: 1, stop: 2, kind: 'image' }); w.page._diceStopped(); await w.until(() => w.run.stat.hp === 1, '剩一颗心') }
  const log = []; let mark = 'open', first = 0
  const see = () => { if (!first) return; log.push([mark, Date.now() - first, shown(w.page.data, true), shown(w.page.data, false)]) }
  if (o && o.card) { await w.at(1); w.page.startGame(w.page.data.nodes[0]); await w.until(() => w.ph === 'play', '题打开', 6000) } else await w.start(1)
  first = Date.now(); const timer = setInterval(see, 5); t.after(() => clearInterval(timer))   // 时间走得快十倍：页面里的 50 毫秒
  if (kind === 'story') {
    see()
    for (const [phase, final] of [['first', false], ['last', true]]) {
      mark = phase
      await w.give(kind, final)
      assert.equal(w.shell, null)
      assert.equal(w.page.data.quiz.veil, false)
      see()
      await sleep(150)
    }
    await w.until(() => w.done.has(1) && w.paras().some(p => p.kind === 'stopdone'), '续写到完成行')
    clearInterval(timer)
    for (const phase of ['open', 'first', 'last']) assert.ok(log.some(x => x[0] === phase))
    assert.ok(log.filter(x => x[0] === 'last').length > 20)
    assert.deepEqual(log.filter(x => x[2] !== 1 || x[3] !== 1), [], '剧情选择把正文盖住了')
    return
  }
  await w.until(() => w.page.data.quiz.veil, '故事收起'); mark = 'cover'
  await sleep(60); if (o && o.ball) {        // 心没了：球盖上来，补满再回到题
    mark = 'ball'; w.call('GET', '/dev/wrong', { topicId: 1, stop: 1, kind }); w.answer(KINDS[kind].wrong); await w.until(() => w.run.zero.includes('hp'), '心没了'); w.shell.kids[Object.keys(w.shell.kids).find((k) => /^q-/.test(k))].triggerEvent('feel', { name: 'wrong' })
    await w.until(() => w.stage.c.kids['run-ball'], '来球', 6000); await w.tap('run-ball'); await w.until(() => !w.stage.c.kids['run-ball'], '球走了', 9000); await w.until(() => w.ph === 'play', '又能动', 6000)
  } else { mark = 'wrong'; await w.give(kind, false); await sleep(60) }
  await w.give(kind, true); mark = 'right'; await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
  await sleep(150)                         // 玩家读一会儿：整章这时候在底下又铺了一遍
  const n = log.length; await w.go(); clearInterval(timer)
  const held = log.slice(0, n).filter((x) => x[0] !== 'open'); assert.ok(held.filter((x) => x[0] === 'right').length > 20, '答对以后没量到几次'); for (const k of ['cover', o && o.ball ? 'ball' : 'wrong']) assert.ok(held.some((x) => x[0] === k), k + ' 没量到')
  assert.deepEqual(held.filter((x) => x[2] || x[3]), [], '故事露出来了')
  await w.until(() => shown(w.page.data, true) === 1 && shown(w.page.data, false) === 1, '点了继续，故事回来')
}
for (const kind of Object.keys(KINDS)) for (const look of ['stardust', 'paper', 'survival', 'cyber']) test(kind === 'story' ? `story（${look}）：两次选择到完成，正文始终可见` : `${kind}（${look}）：开场、答错、答对，一直到点「继续」，每 50 毫秒故事那层都是 0`, (t) => walk(t, kind, { lookClass: 'look--' + look + ' look-dice' }))
for (const kind of Object.keys(KINDS)) test(kind + '：量不到自己那几段正文，也一样', (t) => walk(t, kind, { blind: true }))
for (const blind of [false, true]) test('从老卡「开始任务」进来' + (blind ? '、又量不到正文' : '') + '，也一样', (t) => walk(t, 'choice', { card: true, blind }))

test('心没了、补心：球来球走，故事也不露', (t) => walk(t, 'choice', { ball: true }))
test('做完以后底下那段旁白只有一份：两条路给的同一句，只差防断行的看不见的字', async (t) => {
  const line = '十一年前她自己的声音。', w = await open({ dice: true, rolls: [15], kinds: ['choice'], defs: Object.assign({}, KINDS, { choice: Object.assign({}, KINDS.choice, { yes: '喂？\n' + line }) }) }); t.after(() => w.close())
  await w.opening(); await w.start(1); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完'); await sleep(100)
  assert.equal(w.paras().filter((p) => String(p.text).replace(/\u2060/g, '') === line).length, 1)
})
test('没开掷骰：滚动层的 style 一个字不多', () => {
  for (const sky of [true, false]) for (const veil of [true, false]) assert.equal(fill(SCROLL, { sky, chShift: 0, dice: { on: false }, playKit: { quiz: 'on', show: true }, quiz: { veil, ms: 300 }, reducedMotion: false }), '--ch-shift:0px')
})
