'use strict'
// 真的故事页 + 真的总控 + 真的结局和纪念卡，对着合同的假服务器走。题的外壳还没换成真的，「写完」由这里照它的事件发
const test = require('node:test'), assert = require('node:assert/strict')
const kit = require('../story-page/kit.js'), { sleep } = kit, { KEY } = require('../../../pages/playrun/story/ink-memory.js')
const LAST = { text: '把门留着，等她自己来拿', fs: 28, lines: ['把门留着，', '等她自己来拿'], dwell: '1190011900', after: [] }
const SIDE = { text: '在墨点旁边写上「阿蓬」', fs: 26, lines: ['在墨点旁边写上「阿蓬」'], dwell: '2229111100', after: [] }
// 真页面进来时把归属绑成当前登录的人；kit 里写死了别的名字，这里改回真的样子
const open = async (o) => { const w = await kit.open(o); w.page._playOwner = w.page._playMember(); w.page._boundPlayOwner = function () { return this._playOwner }; return w }
const spy = () => { const log = [], g = global.wx.getStorageSync, s = global.wx.setStorageSync; global.wx.getStorageSync = (k) => { log.push('读 ' + k); return g(k) }; global.wx.setStorageSync = (k, v) => { log.push('写 ' + k); s(k, v) }; return log }
const mine = (log) => log.filter((l) => l.includes(KEY)), dice = (w) => w.page.data.dice

async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
}
async function to(w, till) { let g = 0; while (!till(w.run)) { assert.ok(g++ < 20); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
async function roll(w, kind) { w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }); await w.tap('run-duel'); await w.until(() => w.run[kind], '掷出'); if (!w.run[kind].final) await w.tap('run-duel', 1); await w.tap('run-duel') }
/** 重进停在哪一章是故事页自己定的；这里翻到第几章，用它自己的换章办法 */
const turn = async (w, i) => { const p = w.page; p.setData({ chapter: p._chapterFromCard(p.data.chapterCards[i]) }, () => p.openChapterFull()); await sleep(120) }
const wrote = (w, said) => w.stage.c.onDone({ currentTarget: { dataset: { part: 'q-shell' } }, detail: { kind: 'story', image: '', said: [said] } })

test('写过的话：回声、支线、结局、纪念卡同一份笔迹；关掉重进还在；别人看不到', async (t) => {
  const a = await open({ rolls: [15, 19, 18] }); t.after(() => a.close()); const log = spy()
  await opening(a); await to(a, (r) => r.canRoll === 'mid'); await roll(a, 'mid'); await a.until(() => a.scene === 'story', '回故事')
  a.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await a.until(() => a.scene === 'quiz', '支线题'); await a.tap('q-shell'); await a.until(() => a.run.side.done, '交上')
  wrote(a, SIDE); await a.until(() => a.scene === 'story', '回故事'); await sleep(60)
  const side = dice(a).side.d; assert.equal(side.state, 'done'); assert.equal(side.said[0].dwell, SIDE.dwell); assert.equal(side.misses, 0); assert.equal(side.clean, 1)
  await to(a, (r) => r.canRoll === 'end')
  // 最后一站是剧情选择：题开着，写完
  a.stage.c.tell('question', { stop: 8, kit: {} }); await a.until(() => a.scene === 'quiz', '最后一题'); wrote(a, LAST); await a.until(() => a.scene === 'story', '回故事'); await sleep(60)
  const echo = () => dice(a).echo[9008].said[0]; assert.deepEqual([echo().fs, echo().lines, echo().dwell], [28, LAST.lines, LAST.dwell]); assert.deepEqual(echo().after, ['你把门虚掩着，灯没有关。'], '服务器给了接的正文就用服务器的')
  assert.ok(mine(log).length); assert.deepEqual(Object.keys(dice(a).page.ending.inks), ['0', '8'])
  const saved = JSON.stringify(global.wx.getStorageSync(KEY)); assert.ok(!saved.includes('undefined')); a.close()

  // 换了人登录，本机那份还在，但读不到；字照样有
  const keep = global.wx.getStorageSync(KEY), d = await open({ user: a.user, done: a.done }); t.after(() => d.close()); global.wx.setStorageSync(KEY, keep); d.app.getUserID = () => 2; d.page._playOwner = '2'
  await d.enter(); await d.until(() => d.page.data.chapterParas.length, '正文'); await d.until(() => d.scene === 'story', '接着上次'); await turn(d, 3); const q = dice(d).echo[9008].said[0]; assert.equal(q.text, LAST.text); assert.equal(q.dwell, undefined); d.close()

  // 同一个人关掉重进：掷结尾，看结局和纪念卡
  const b = await open({ user: a.user, done: a.done, rolls: [18] }); t.after(() => b.close()); global.wx.setStorageSync(KEY, keep)
  await b.enter(); await b.until(() => b.scene === 'story', '接着上次'); await turn(b, Math.ceil(b.run.place.afterStop / 2) - 1); assert.equal(dice(b).side.d.said[0].dwell, SIDE.dwell); await turn(b, 3); assert.equal(dice(b).echo[9008].said[0].dwell, LAST.dwell)
  await roll(b, 'end'); await b.until(() => b.scene === 'ending' && b.stage.c.kids['story-ending'], '那句话')
  const e = b.stage.c.kids['story-ending']; assert.equal(e._m.said.text, LAST.text); assert.equal(e._m.said.dwell, LAST.dwell)
  await b.tap('story-ending'); await b.until(() => b.scene === 'ending' && (b.stage.c.data.d['story-ending'] || {}).part === 'last', '最后一屏'); await b.tap('story-ending'); await b.until(() => b.scene === 'passport', '护照'); b.stage.c._go({ type: 'broken', part: 'run-passport' })   // 护照画不起来，才是纪念卡
  await b.until(() => b.scene === 'card' && b.stage.c.kids['run-card'], '纪念卡')
  const c = b.stage.c.kids['run-card']._d; assert.equal(c.said.dwell, LAST.dwell); assert.deepEqual(c.said.lines, LAST.lines); assert.equal(c.sideSaid.dwell, SIDE.dwell); b.close()
})

test('没有掷骰的主题：不读不写这份存储，页面数据一个字段都不多', async (t) => {
  const w = await open({ topic: 9, dice: false }); t.after(() => w.close()); const log = spy(); await w.enter(); await w.stop(); await w.stop()
  w.page.onDicePage({ detail: { type: 'question-done', payload: { stop: 1, said: [LAST] } } }); await sleep(30)
  assert.ok(log.length, '探头没接上'); assert.deepEqual(mine(log), []); assert.equal(global.wx.getStorageSync(KEY), ''); assert.deepEqual(dice(w), { on: false }); assert.equal(w.page._dice, undefined)
})

test('急停以后：不再读写', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); w.call('GET', '/dev/off', { on: 1 }); t.after(() => w.call('GET', '/dev/off', { on: 0 })); await w.stop(); await w.until(() => !dice(w).on, '关掉')
  const log = spy(); await w.stop(); w.page.onDicePage({ detail: { type: 'question-done', payload: { stop: 1, said: [LAST] } } }); await sleep(30); assert.deepEqual(mine(log), [])
})
