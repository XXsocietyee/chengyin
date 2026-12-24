'use strict'
// story-page/kit.js 的真页面加几步常走的：开局分点、走到路上那一掷、赢下支线。量位置按 o.rects 给的回。
const base = require('../story-page/kit.js'), { open, sleep } = base
const die = (w, type, payload) => w.page.onDiceAct({ detail: { type, payload } })

async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await w.until(() => !['dice', 'fly'].includes(w.page.data.order), '路线图放完')
}
async function walk(w, till) { for (let g = 0; !till(w.run); g += 1) { if (g > 20) throw new Error('走不到'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
/** 开局、走到路上那一掷、掷过：支线来了 */
async function won(w) {
  await opening(w); await walk(w, (r) => r.canRoll === 'mid'); die(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.scene === 'duel', '掷骰')
  await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story' && w.page.data.dice.side, '支线来了')
}
const ask = async (w) => { die(w, 'open-question', { where: 'side' }); await w.until(() => w.scene === 'quiz' && w.stage.c.kids['q-shell'], '支线题') }
const shell = (w) => w.stage.c.kids['q-shell']
/** 选一句，等它写完；image = 有成品图 */
async function write(w, image) {
  const c = shell(w); await w.until(() => c._m.view().ph === 'play', '能写'); const settle = c.onSettle; c.onSettle = () => {}   // 这里没有画布，题组件自己报的那份没有图
  c.onAnswer({ detail: { answer: { index: 0 } } }); await w.until(() => w.run.side.done && c._m.view().ph === 'right', '服务器收下')
  settle.call(c, { detail: { seq: c._m.view().receipt.seq, image: image ? 'wxfile://said.png' : '', at: image ? { x: 0, y: 300, w: 390, h: 53 } : null, said: [{ text: w.run.echo.find((e) => e.stop === 0).text, fs: 26, lines: ['在墨点旁边写上', '「阿蓬」'], dwell: '0123', after: [] }] } })
  await w.until(() => c._m.view().ph === 'read', '读回复')
}
/** 登录着的玩家：本机记得住写过的样子 */
const start = async (o) => { const w = await open(Object.assign({ rolls: [15, 19, 18] }, o)); w.page.data.reducedMotion = !!(o && o.reduced); w.page._playOwner = w.page._playMember(); w.page._boundPlayOwner = function () { return this._playOwner }; return w }
module.exports = { ...base, open: start, die, opening, walk, won, ask, shell, write }
