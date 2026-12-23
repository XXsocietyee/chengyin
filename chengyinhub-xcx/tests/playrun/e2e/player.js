'use strict'
// 一个玩家：只看服务器回的 run，决定现在是哪一屏、能做什么。这里没有任何掷骰规则，输赢和加减都不算。
const API = '/api/play/check/run/'
const NAMES = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' }
const SECRET = /^(answer|answers|correct|isCorrect|isRight|right|solution)$/i

/** 表单参数到服务器都是字符串 */
const form = (p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))

class Bad extends Error {}
const must = (ok, msg) => { if (!ok) throw new Bad(msg) }
/** 换一局也应该一样的部分 */
const core = (run) => { const o = JSON.parse(JSON.stringify(run)); delete o.sessionId; delete o.stateVersion; if (o.card) o.card = !!o.card.serial; return JSON.stringify(o) }
const same = (a, b) => core(a) === core(b)

/** 现在哪一屏、主操作是什么。left = 还剩几站，来自现有的走站接口 */
function screen(run, left) {
  if (!run.enabled) return ['今天的样子', '']
  if (run.phase === 'START') return ['开局', 'start']
  if (run.phase === 'POINTS') return ['分点', 'points']
  if (run.phase === 'ASK') return ['要不要重掷', 'ask']
  if (run.phase === 'DONE') return ['结局', 'card']
  if (run.zero.length) return ['恢复球', 'heal']
  if (run.canRoll) return [run.canRoll === 'mid' ? '路上一掷' : '结尾一掷', 'roll']
  if (left > 0) return ['故事', 'stop']
  return ['卡死', null]
}

class Player {
  constructor(call, o) { Object.assign(this, { call, user: 'me', topic: 1, stops: o && o.topic === 4 ? 4 : 8, pet: 'peng', done: 0, run: null, log: [], posts: 0 }, o) }
  raw(method, op, p) { return this.call(this.user, method, API + op, form(Object.assign({ topicId: this.topic }, this.run && this.run.sessionId ? { sessionId: this.run.sessionId } : {}, p))) }
  dev(op, p) { return this.call(this.user, 'GET', '/dev/' + op, form(Object.assign({ topicId: this.topic }, p))) }
  dice(...n) { this.dev('dice', { n: n.join() }) }
  get left() { return this.stops - this.done }
  screen() { return screen(this.run, this.left) }

  get() { const r = this.raw('GET', 'state', { pet: this.pet }); must(r.code === 200, 'state 回 ' + (r.errorCode || '断网')); return this.take(r.data, '读') }
  post(op, p) {
    this.posts++
    const r = this.raw('POST', op, p)
    if (r.drop) return r
    must(r.code === 200, op + ' 回 ' + r.errorCode)
    this.take(r.data, op)
    return r
  }
  /** 收下一份回应，每次都查一遍不该变的东西 */
  take(run, why) {
    const was = this.run, t = JSON.stringify(run)
    must(typeof run.enabled === 'boolean', '回应没有 enabled')
    if (run.enabled) {
      must(!t.includes('{pet}'), '有没换掉的 {pet}')
      if (run.pet) Object.keys(NAMES).forEach((k) => k === run.pet || must(!t.includes(NAMES[k]), '选的是' + NAMES[run.pet] + '，文字里出现了' + NAMES[k]))
      ;(function walk(o) { if (o && typeof o === 'object') Object.keys(o).forEach((k) => { must(!SECRET.test(k), '下发了答案字段 ' + k); walk(o[k]) }) })(run.side)
      must((run.phase === 'DONE') === !!run.ending, '没掷完就下发了结局，或掷完没有结局')
      must((run.phase === 'DONE') === !!run.card, '纪念卡和结尾对不上')
      if (run.stat) Object.keys(run.stat).forEach((k) => must(run.stat[k] >= 0 && run.stat[k] <= run.caps[k], k + ' 超界 ' + run.stat[k]))
      if (was && was.enabled) {
        must(run.stateVersion >= was.stateVersion, '版本号倒退')
        if (was.pet) must(run.pet === was.pet, '一局里宠物从 ' + was.pet + ' 变成 ' + run.pet)
        ;['start', 'mid', 'end'].forEach((k) => was[k] && was[k].final && must(JSON.stringify(was[k]) === JSON.stringify(run[k]), k + ' 已经定了又变'))
      }
    }
    this.run = run
    const s = this.screen()
    must(s[1] !== null, '卡死：没有能做的事，也没到结局')
    this.log.push(`${why} → ${s[0]}${run.stat ? ` 命${run.stat.hp} 体${run.stat.sta} 运${run.stat.luck}` : ''}`)
    return run
  }
  /** 答题、到站走现有接口，假服务器没有，用 /dev 代替；之后照合同再读一次 */
  stop(p) { this.dev('stop', p); this.done++; return this.get() }
  wrong(p) { this.dev('wrong', p); return this.get() }

  /** 走一步。how 决定玩家怎么选；send 可以换成会断网、会重发的那种 */
  step(how, send) {
    const run = this.run, act = this.screen()[1], go = send || ((op, p) => this.post(op, p))
    switch (act) {
      case 'start': return go('start', { pet: this.pet })
      case 'points': return go('points', how.points || run.suggest)
      case 'ask': { const at = run.end ? 'end' : 'mid'; return go(how.reroll && how.reroll.includes(at) && run[at].canReroll ? 'reroll' : 'accept', { at }) }
      case 'heal': return go('heal', { what: 'all', seq: run.heals.hp + run.heals.sta })
      case 'roll': return go('roll', { at: run.canRoll })
      default:
    }
    if (how.side && run.side && !run.side.done) return go('side', { seq: run.side.tries, payload: JSON.stringify({ optionId: 'a' }) })
    if (how.deeds && !run.deeds.includes(this.done + 1)) return go('deed', { stop: this.done + 1 })
    return this.stop({ kind: how.kind || 'choice', clean: how.clean ? 1 : 0 })
  }
  finish(how, send) {
    if (!this.run) this.get()
    for (let i = 0; this.run.phase !== 'DONE'; i++) { must(i < 90, '走了 90 步还没到结局'); this.step(how || {}, send) }
    return this.run
  }
}
module.exports = { Player, Bad, must, same, core, NAMES, API }
