'use strict'
// 复验用的公用件：真的故事页 + 真的总控 + 合同里的假服务器（借被审分支自己的 tests/playrun/story-page/kit.js）。
// 用法：ROOT=<被审分支的检出目录> node review/scripts/<脚本>.js   只读那个目录，不写。
const path = require('node:path')
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '../..'))
const X = path.join(ROOT, 'chengyinhub-xcx')
const kit = require(path.join(X, 'tests/playrun/story-page/kit.js'))
const { sleep } = kit
const D = (w) => w.page.data.dice
const ENDING = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }

/** 开一页。o.patch(run) 改服务器回的那一局（作者的配置、写过的话）；o.net() 真 = 断网 */
async function open(o = {}) {
  const w = await kit.open(o), old = w.app.sendRequest; w.posts = []
  w.app.sendRequest = (r) => {
    const mine = r.url.startsWith('/api/play/check/run/')
    if (mine && r.method === 'POST') w.posts.push(r.url.split('/').pop())
    if (!mine) { if (o.netAll && o.netAll(r)) { setImmediate(() => r.fail({ errMsg: 'request:fail' })); return } return old.call(w.app, r) }
    const ok = r.success; r.success = (b) => { if (b && b.data && b.data.enabled && o.patch) { b = JSON.parse(JSON.stringify(b)); o.patch(b.data) } ok(b) }
    return old.call(w.app, r)
  }
  w.o = o; return w
}
async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
  await w.until(() => w.scene === 'story', '进故事')
}
async function calm(w) { for (let i = 0; i < 6 && w.scene === 'ball'; i++) { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } }
/** 走到做完 n 站 */
async function walk(w, n) { let g = 0; while (w.done.size < n) { if (g++ > 30) throw new Error('走不动'); await calm(w); await w.stop() } await sleep(150); await calm(w) }
const act = (w, type, payload) => w.page.onDiceAct({ detail: { type, payload } })
/** 问要不要重掷：等它问出来，按一下「认了」（人手的按法，不连着按） */
async function accept(w, kind, twice) { const c = w.stage.c.kids['run-duel']; await w.until(() => c.data.ask, '问要不要重掷', 8000); await sleep(40); c.onAccept(); if (twice) { await sleep(15); c.onAccept() } await w.until(() => w.run[kind].final, '认了', 8000) }
/** 点正文里的骰子，掷完回来。twice = 每一下都连点两次 */
async function roll(w, kind, twice) {
  const go = () => act(w, 'open-roll', { kind, from: null }); go(); if (twice) go()
  await w.until(() => w.scene === 'duel' || w.scene === 'ball', '掷骰'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => w.scene === 'duel' || w.scene === 'story', '恢复完', 6000); if (w.scene === 'story') { await sleep(60); go(); await w.until(() => w.scene === 'duel', '恢复完再点骰子', 6000) } }   // 球自己先来了：那一下没点着，回到故事再点
  if (twice) { await w.until(() => w.stage.c.kids['run-duel'], '骰子'); const c = w.stage.c.kids['run-duel']; await sleep(120); c.onCast(); c.onCast() }
  await w.tap('run-duel'); await w.until(() => w.run[kind], '掷出'); if (!w.run[kind].final) await accept(w, kind, twice); await w.tap('run-duel')
  if (kind === 'mid') await w.until(() => w.scene === 'story', '回故事')
}
/** 掷完结尾以后走到纪念卡：路过哪几屏都记下来 */
async function toCard(w) {
  const seen = []; let last = ''
  for (let i = 0; i < 1500 && w.scene !== 'card'; i++) {
    const at = w.scene + '/' + (w.stage.c._s.step || ''); if (at !== last) { seen.push(at); last = at }
    const c = w.stage.c.kids['story-ending']
    if (w.scene === 'ending' && c && c.data.on) { const t = (y) => ({ touches: [{ clientX: 195, clientY: y }], changedTouches: [{ clientX: 195, clientY: y }] }); if (c.data.at === 'last') { seen.lastText = (c.data.last.paras || []).map((p) => p.label); seen.more = D(w).more; c.onTouchStart(t(600)); c.onTouchEnd(t(600)); c.onTake() } else { seen.solo = c.data.solo && c.data.solo.text; c.onTouchStart(t(600)); c.onTouchEnd(t(300)) } }
    if (w.scene === 'read' && w.page.data.chapter.ending && w.page.data.chapterParas.length) { seen.tale = w.page.data.chapterParas.map((p) => p.text).join('|'); w.page.onStoryDone() }
    await sleep(8)
  }
  if (w.scene !== 'card') { const c = w.stage.c.kids['story-ending']; throw new Error('到不了纪念卡，停在 ' + seen.join(' → ') + '，结局画出来了 ' + !!(c && c.data.on) + ' at=' + (c && c.data.at)) }
  return seen
}
/** 把后面全走完：该掷的掷，直到纪念卡 */
async function finish(w) {
  for (let i = 0; i < 20 && w.run.canRoll !== 'end'; i++) { await calm(w); if (w.run.canRoll === 'mid') { if (!D(w).mid) throw new Error('canRoll=mid，画面上没有骰子；第 ' + w.page.data.chapter.id + ' 章，走完 ' + w.done.size + ' 站'); await roll(w, 'mid'); await sleep(60) } else if (w.done.size < 8) await w.stop(); else await sleep(30) }
  await w.until(() => D(w).end && D(w).end.state === 'idle', '结尾骰子')
  if (!w.page.data.allDone) throw new Error('结尾骰子不显示：allDone 假')
  await roll(w, 'end'); return toCard(w)
}
const again = (w, more) => { w.close(); return open(Object.assign({}, w.o, { user: w.user, done: w.done, rolls: null }, more)) }
const mid = (w) => { const m = D(w).mid, p = w.page.data; return m ? m.d.state + '@' + p.chapter.id + '[' + m.at + '/' + (p.chapterParas.length - 1) + (p.chapterParas[m.at] ? ':' + p.chapterParas[m.at].kind + (p.chapterParas[m.at].bk || '') : ' 越界') + ']' : '没有@' + p.chapter.id }

// PART=2/4 只跑第 2 份（共 4 份），好几个进程一起跑；后面跟一个词 = 只跑名字里有它的
let bad = 0, tail = Promise.resolve(), no = 0; const only = process.argv[2], [pi, pn] = (process.env.PART || '1/1').split('/').map(Number)
/** 一条走法。fn 返回一行结果，抛错 = 不对 */
function run(name, fn) {
  if (only && !name.includes(only) || no++ % pn !== pi - 1) return
  tail = tail.then(async () => { let line, ok = true; try { line = await fn() } catch (e) { ok = false; bad += 1; line = e.message.split('\n')[0].slice(0, 420) } console.log((ok ? '好　' : '坏　') + name + '\n      ' + (line || '')) })
}
process.on('exit', () => console.log(bad ? '—— ' + bad + ' 条不对' : '—— 全过'))
const end = () => tail.then(() => { process.exit(bad ? 1 : 0) })
const must = (v, why) => { if (!v) throw new Error(why) }
module.exports = { ROOT, X, kit, open, opening, walk, calm, roll, act, toCard, finish, again, mid, run, end, must, sleep, D, ENDING }
