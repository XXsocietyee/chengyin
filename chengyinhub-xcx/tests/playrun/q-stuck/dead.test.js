'use strict'
// 第 50 条的退路：画布取不到、开画抛错、一格都没画出来，3 秒内换成能做完的面板；同一局、同一道、次数不清零。
// 没修时：取不到（回了 null）的照旧能退；开画时那一帧抛错、画布一直没回话的，题组件算「出来了」，永远停在只有题面的那一屏。
const test = require('node:test'), assert = require('node:assert/strict')
const { start, KINDS, sleep } = require('./kit.js'), { component, canvas } = require('../story-page/mount.js')
const same = (d) => ({ wrong: { mode: 'pick', index: 0, optionId: 'a' }, right: { mode: 'pick', index: 1, optionId: 'b' } })[d]
/** 现有面板交的那一份 */
const OLD = {
  choice: { type: 'qa', wrong: same('wrong'), right: same('right') }, image: { type: 'qa', wrong: same('wrong'), right: same('right') },
  spell: { type: 'hangman', wrong: { slots: { 0: '灯', 1: '海', 2: '来' } }, right: { slots: { 0: '等', 1: '她', 2: '来' } } },
  order: { type: 'sort', wrong: KINDS.order.wrong, right: KINDS.order.right }, match: { type: 'match', wrong: KINDS.match.wrong, right: KINDS.match.right }, sorting: { type: 'classify', wrong: KINDS.sorting.wrong, right: KINDS.sorting.right },
}
const HOW = {
  取不到画布: () => null,
  开画时抛错: () => Object.assign(canvas({ width: 1, height: 1 }), { requestAnimationFrame(f) { setTimeout(() => { try { f(16) } catch (e) { /* 真机上只报一声 */ } }, 16); return 1 }, cancelAnimationFrame() {}, getContext() { throw new Error('开不了') } }),
  一格都没画: () => Object.assign(canvas({ width: 1, height: 1 }), { requestAnimationFrame: () => 1, cancelAnimationFrame() {} }),
  画布一直不回话: 'mute',
}
function spoil(how) {
  const make = HOW[how]
  component.before = (name, c) => {
    if (!/^q-(?!shell)/.test(name)) return
    const ask = c.createSelectorQuery; c.createSelectorQuery = () => {
      const q = ask(), fields = q.fields, exec = q.exec; let mine = false
      q.fields = (o, f) => { if (o && o.node) mine = true; return fields(o, f) }
      q.exec = (f) => (mine && make === 'mute' ? undefined : exec((r) => f && f(mine ? [{ node: make(), width: 390, height: 844 }] : r))); return q
    }
  }
}
async function turn(w, n, kind) {   // 开题，数到换成能做完的面板用了多久
  await w.at(n); const opened = Date.now(); w.read(n); await sleep(60); w.page.onStoryTap({})
  if (kind === 'story') {
    await w.until(() => w.kit.told && require('../m7-q/told.js').options(w).length, '无画布也能点正文', 3000)
    assert.equal(w.shell, null)
    return { ms: Date.now() - opened, inline: true }
  }
  await w.until(() => w.kit.quiz === 'on', '开题'); const t0 = Date.now()
  const plain = () => { const k = w.shell && w.shell.kids && Object.values(w.shell.kids).find((c) => c.data && (c.data.plain === true || typeof c.data.plain === 'string' && c.data.gl === false && c.m)); return !!k }
  await w.until(() => w.old() || plain(), '换成能做完的', 2000); return { ms: Date.now() - t0, plain: !w.old() }
}
for (const kind of Object.keys(KINDS)) for (const how of Object.keys(HOW)) test(`${kind}，${how}：3 秒内换成能做完的面板，同一局，次数不清零`, async (t) => {
  const w = await start({ kinds: [kind], dead: true }); t.after(() => { component.before = null; w.close() }); await w.opening(); w.clear(); spoil(how)
  const r = await turn(w, 1, kind), id = w.kit.kit.sessionId; assert.ok(r.ms <= 3000 + 250, '用了 ' + r.ms); assert.equal(w.srv.sent.filter((x) => x[0] === 'start').length, 1)
  if (r.inline) {
    assert.equal(kind, 'story')
    assert.equal(w.page.data.quiz.veil, false)
    assert.equal(w.page.data.dice.lock, false)
    await w.give(kind, false)
    assert.equal(w.kit.kit.sessionId, id)
    await w.give(kind, true)
    assert.equal(w.srv.sessions[9001].version, 3)
  } else if (r.plain && kind === 'image') {
    const kid = w.shell._kid()
    assert.equal(kid.r.m.g.ph, 'play', '普通图出现时已经可以选')
    assert.equal(kid.data.backup.length, kid.data.data.options.length)
    kid.onPick({ currentTarget: { dataset: { i: KINDS.image.wrong.index } } })
    await w.until(() => w.srv.sessions[9001].state.image.attempts === 1 && w.ph === 'play', '错一次可重选')
    assert.equal(w.kit.kit.sessionId, id)
    kid.onPick({ currentTarget: { dataset: { i: KINDS.image.right.index } } })
    await w.go()
    assert.equal(w.srv.sent.filter(x => x[0] === 'start').length, 1)
  } else if (r.plain) { assert.equal(kind, 'choice'); await w.give(kind, true); await w.go() } else {
    assert.equal(w.scene, 'story'); assert.equal(w.page.data.quiz.veil, false); assert.equal(w.page.data.dice.lock, false)
    const o = OLD[kind], act = (d) => w.page.onPlayKitAction({ detail: { type: o.type, action: 'submit', detail: d } })
    act(o.wrong); await w.until(() => w.srv.sessions[9001].state[kind].attempts === 1 && w.srv.sent.length, '记一次错', 2000); await sleep(60); if (kind !== 'spell') assert.equal(w.kit.kit.attempts, 1); assert.equal(w.kit.kit.sessionId, id); act(o.right)
    if (!w.done.has(1)) { await w.until(() => w.kit.readyForBase || w.done.has(1), '判对', 3000); if (!w.done.has(1)) w.page.closePlayKit() }
  }
  await w.until(() => w.done.has(1), '走完', 6000)
})
test('第 3 站才坏：已经做过的两站不受影响，一样换', async (t) => {
  const w = await start({ kinds: ['choice', 'choice', 'spell'] }); t.after(() => { component.before = null; w.close() }); await w.opening(); w.clear()
  for (const n of [1, 2]) { await w.start(n); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(n), '走完'); await sleep(150); if (w.page._chapterTrailNext) { w.page.onStoryDone(); await w.until(() => !w.page._chapterTrailNext, '下一章'); await w.door() } }
  spoil('一格都没画'); const r = await turn(w, 3); assert.ok(r.ms <= 3250); assert.equal(w.kit.kit.type, 'hangman')
})
