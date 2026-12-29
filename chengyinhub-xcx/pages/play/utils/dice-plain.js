'use strict'
// 骰子画面起不来时的文字按钮路：开局、分点、路上、恢复、支线、结尾都用按钮，点数和输赢只认服务器。没有画布，不取分包。
// 主包不能同步引用分包：ACTIONS、verdict、isStale、midAt 抄自 pages/playrun 的 core/contract.js、story/place.js，字抄自 run-stage/engine 的 view.js、flow.js。
// 改了那边要一起改，tests/playrun/m7-t/same.test.js 逐条比对。
const E = require('./evidence-cards.js')
const tap = require('./tap.js')
const storyPrint = require('./story-print.js')
const storyContinuous = require('./story-continuous.js')
const { id } = require('./orient-score-view.js')
const STATE = '/api/play/check/run/state'
const SLOW = 8000
// 掷、再掷、认了：等 35 秒。断网也不马上放弃，隔 2、4、8 秒重读，确实没掷才原样补发（同 core/run-api.js 的 stay）
const HOLD = 35000, AGAIN = [2000, 4000, 8000]
const DID = { start: (run) => run.start, roll: (run, p) => run[p.at], reroll: (run, p) => run[p.at] && (p.seq === undefined ? run[p.at].rerolled : run[p.at].rerolls > p.seq), accept: (run, p) => run[p.at] && run[p.at].final }
/** 这几步的请求自己等多久（毫秒）：默认 12 秒就断，会把还在路上的结果丢掉。别的接口不变 */
const patient = (url) => (/\/check\/run\/(start|roll|reroll|accept)$/.test(url) ? 60000 : undefined)

const ACTIONS = {
  start: { url: '/api/play/check/run/start', params: (run, pet) => ({ pet }) },
  points: { url: '/api/play/check/run/points', params: (run, p) => ({ hp: p.hp, sta: p.sta, luck: p.luck }) },
  roll: { url: '/api/play/check/run/roll', params: (run, at) => ({ at }) },
  reroll: { url: '/api/play/check/run/reroll', params: (run, at) => ({ at, ...((run[at] || {}).rerolls === undefined ? {} : { seq: run[at].rerolls }) }) },
  accept: { url: '/api/play/check/run/accept', params: (run, at) => (run && run[at] && run[at].rerolls != null ? { at, rerolls: run[at].rerolls } : { at }) },
  heal: { url: '/api/play/check/run/heal', params: (run, what, seq, ball) => ({ what, seq: seq !== undefined ? seq : run.heals[what], ...(ball ? { ball } : {}) }) },
  side: { url: '/api/play/check/run/side', params: (run, payload) => ({ seq: run.side.tries, payload: JSON.stringify(payload) }) },
  item: { url: '/api/play/check/run/item', params: (run, what, stop, from) => ({ do: what, stop, ...(from ? { from } : {}) }) },
}
const WHY = { DR_LOGIN: 'login', DR_NEED_UPDATE: 'update', DR_OFF: 'off', DR_CONFLICT: 'conflict' }
const NOTE = { ending: '结局还没拿到', slow: '还没回来', net: '断网了', conflict: '刚才有别的操作', login: '登录过期了', update: '小程序要更新', refused: '没办成' }
const NAMES = { hp: 'HP', sta: '体力', luck: '幸运' }

function verdict(body) {
  if (!body) return 'unknown'
  const code = Number(body.code)
  if (code === 200) return body.data ? 'ok' : 'unknown'
  if (code === 401 || Number(body.upstreamCode) === 401) return 'login'
  if (body.errorCode) return WHY[body.errorCode] || 'refused'
  if (body.intentNotExecuted) return 'unsent'
  if (body.httpFail) {
    const up = Number(body.upstreamCode)
    return up >= 400 && up < 500 && up !== 408 ? 'refused' : 'unknown'
  }
  return code >= 400 && code < 500 ? 'refused' : 'unknown'
}
function missingEnd(run) {
  return run.enabled && run.phase === 'DONE' && (!run.sessionId || !run.end || run.end.final !== true || !run.ending || !Array.isArray(run.ending.lines))
}
// 读超时后原请求仍会回话。新请求已经换局，就在交给总控或按钮版之前拦住旧局。
function readState(page, job) {
  const n = page._diceReadN = (page._diceReadN || 0) + 1
  return job.then((r) => {
    if (verdict(r) !== 'ok') return r
    const last = page._diceReadOk, { sessionId, phase } = r.data
    if (!last || n > last.n) page._diceReadOk = { n, sessionId, phase }
    else if (last.sessionId !== sessionId && (last.phase === 'DONE' || phase === 'DONE')) return { obsolete: true }
    return r
  })
}
// 重读时骰子可能已换局，站点还没更新。结局的已读标记归实际讲述的那一局。
function taleScope(page) {
  const scope = page._runSessionScope(), run = (page._runPanels || {}).run
  const session = id(run && run.sessionId)
  return session && id(scope.routeSessionId) ? { ...scope, routeSessionId: session } : scope
}
function isStale(a, b) {
  if (!b || !b.enabled || !a.enabled) return false
  if (b.sessionId && !a.sessionId) return true
  return a.sessionId === b.sessionId && a.stateVersion < b.stateVersion
}

const same = (a, b) => a != null && b != null && String(a) === String(b)
const nodeOf = (run, stop) => { const a = run.answers.find((x) => x.stop === stop); return a ? a.nodeId : null }
const lineIndex = (count, afterLine) => (count > 0 ? Math.min(Math.max(1, Math.floor(+afterLine) || 1), count) - 1 : -1)
/** 路上那一掷跟在哪一段后面，不在这一章是 -1。走过了还没掷、那一段又不在眼前：放在下一站前面，没有下一站就放章末 */
function midAt(run, paras, chapterId, spot) {
  const at = midIn(run, paras, chapterId), p = run.place
  if (at < 0 && run.mid && run.canRoll !== 'mid') return spotAt(spot, paras, chapterId)   // 掷过了：留在掷的那个地方
  if (at >= 0 || run.canRoll !== 'mid' || !p || !paras.length) return at
  const node = nodeOf(run, p.afterStop), here = node != null && paras.some((x) => x.kind === 'stopdone' && same(x.nodeId, node))
  if (here && p.afterChapter && !same(p.afterChapter, chapterId) && !run.road.over) return -1   // 作者放在下一章开头：读到那里再出
  const i = paras.findIndex((x) => x.kind !== 'text' && x.kind !== 'stopdone' && x.nodeId != null && !x.done)
  return i < 1 ? paras.length - 1 : i - 1
}
function spotAt(q, paras, chapterId) {
  if (!q || !same(q.ch, chapterId)) return -1
  if (q.node != null) return paras.findIndex((x) => x.kind === q.kind && same(x.nodeId, q.node))
  let n = q.n
  return paras.findIndex((x) => x.kind === q.kind && x.bk === q.bk && n-- === 0)
}
function inBlock(list, p, one) {
  const own = list.filter(one)
  return own.length ? own[Math.min(p.afterPara || own.length, own.length) - 1] : null
}
function midIn(run, paras, chapterId) {
  const p = run.place
  if (!p || (p.afterChapter && !same(p.afterChapter, chapterId))) return -1
  if (p.afterKey && p.afterChapter) return paras.indexOf(inBlock(paras, p, (x) => x.kind === 'text' && x.bk === p.afterKey))
  const node = nodeOf(run, p.afterStop), from = node == null ? -1 : paras.findIndex((x) => x.kind === 'stopdone' && same(x.nodeId, node))
  if (from < 0) return -1
  const rest = paras.slice(from + 1), stop = rest.findIndex((x) => x.kind !== 'text' && x.nodeId != null)
  const mine = (stop < 0 ? rest : rest.slice(0, stop)).map((x, i) => ({ x, i: from + 1 + i })).filter((q) => q.x.kind === 'text')
  if (p.afterKey) { const q = inBlock(mine, p, (m) => m.x.bk === p.afterKey); return q ? q.i : -1 }
  const k = lineIndex(mine.length, p.afterLine)
  return k < 0 ? from : mine[k].i
}
const TAIL = -1
/** 还没做的那一站前面；没有就是章末 */
function nextAt(paras) {
  const i = paras.findIndex((x) => x.kind !== 'text' && x.kind !== 'stopdone' && x.nodeId != null && !x.done)
  return i < 1 ? TAIL : i - 1
}

/** 分包没来时，背包、「我的状态」、结算只换成服务器的数，道具和骰子不画。抄自 panel-items、panel-run、core/hp.js */
const nameOf = (k, names) => { const own = (names || {})[k === 'sta' ? 'stamina' : k]; return !own || ['生命', '生命值', '幸运值'].includes(own) ? NAMES[k] : own }
const statRows = (run, names) => (run.stat ? ['hp', 'sta', 'luck'].map((k) => ({ key: k === 'sta' ? 'stamina' : k, name: nameOf(k, names), value: run.stat[k], max: run.caps[k], zero: run.zero.includes(k) })) : [])
const panelItems = {
  nameOf, itemAct: () => null,
  photos: (run, nodes) => E.evidenceRows(E.evidenceCards(nodes)),
  clueRows: (run, nodes, clues) => E.clueRows([], clues),
  bag: (base, run) => ({ ...base, names: { ...base.names, hp: nameOf('hp', base.names), luck: nameOf('luck', base.names) }, valueRows: statRows(run, base.names), taskRows: null, healRow: null }),
}
const counts = (t, n) => [{ v: t.act + '/' + n, k: '走过的站' }, { v: '' + t.first, k: '一次答对' }]
const panelRun = {
  hint: () => null, pay: (rows) => rows,
  char: (run, { names, total, actions }) => {
    const t = run.tally || { act: 0, first: null }, seen = {}
    return { kinds: ['hp', 'sta', 'luck'], prog: { done: t.act, total, right: t.first },
      attributes: statRows(run, names).map((r) => ({ stateKey: r.key, label: r.name, value: r.value, max: r.max, percent: r.max ? (r.value / r.max) * 100 : 0 })),
      facts: (Number.isFinite(actions) ? [{ v: '' + actions, k: '行动次数' }] : []).concat(run.tally ? counts(t, total) : []),
      log: (run.log || []).slice(0, 4).map(({ text }) => { seen[text] = (seen[text] || 0) + 1; return text + '\u200b'.repeat(seen[text] - 1) }) }
  },
  sheet: (kind, v, run, { nodes, names, endings }) => {
    const t = run.tally
    if (!t || !['recap', 'record'].includes(kind)) return v
    if (kind === 'record') return { ...v, rows: v.rows.map((r) => (r.i === '站' ? { ...r, t: `完成 ${t.act} / ${nodes.length} 站` } : r.i === '答' ? { ...r, t: `一次答对 ${t.first} 题 · 答错 ${t.wrong} 次` } : r)) }
    const [act, first] = counts(t, nodes.length), hp = nameOf('hp', names), e = run.ending, own = nodes.some((n) => n.puzzleScore != null), hit = e && endings.find((x) => x && x.title && x.code === e.endingId)
    const chips = (run.stat && run.stat.hp >= run.caps.hp ? [hp + (/\w$/.test(hp) ? ' ' : '') + '全满'] : []).concat(v.chips.filter((c) => !/^(全程一次答对|生命值全满|用了 \d+ 条提示|没用一条提示)$/.test(c)))
    return { ...v, score: own ? v.score : null, line: own ? v.line : '', facts: [act, ...v.facts.slice(1, 3).filter((f) => f.v !== '—'), first], ending: hit ? hit.title.replace(/^结局\s*·\s*/, '') : (e && e.lines[0]) || '', chips, noChips: !chips.length }
  },
}

const rows = (stat, keys) => keys.map((k) => ({ k, t: NAMES[k] + ' ' + stat[k] }))
const face = (d) => ({ num: String(d.kind === 'start' ? d.n : d.total), word: d.ok ? '过了' : '没过' })
const lines = (...all) => all.reduce((a, x) => a.concat(String(x || '').split('\n')), []).filter(Boolean)
const btn = (t, op, arg) => ({ t, op, arg })
const cure = (run, k) => ((run.healTo || {}).ball ? [k, undefined, 2] : k)   // 按钮版摇不了：点一下补一颗，照合同记 2
const END = '最后一次，我陪你掷。'   // 作者没写结尾那句，服务器就不给 say.end。抄自 run-duel/engine/beat.js 的 SAY.end

/** 支线的题：只有「选一个」能用按钮答，别的题型不出按钮（支线不做也走得完） */
function sideAsk(side) {
  const q = side.question, c = (q && q.config) || {}
  const step = q && q.kit === 'branch' && Array.isArray(c.steps) ? c.steps[0] : null
  if (!step || step.terminal || !Array.isArray(step.options)) return null
  return { body: step.body, btns: step.options.map((o) => btn(o.label, 'side', { optionId: o.id })) }
}

/** 现在要做的那一件：{ where, …画什么, btns }，没有就是 null */
function due(run) {
  if (run.phase === 'START') return { where: 'next', text: lines(run.say.lead), btns: [btn('掷', 'start')] }
  if (run.phase === 'POINTS') return { where: 'next', ...face(run.start), text: lines(run.clue), rows: rows(run.suggest, ['hp', 'sta', 'luck']), btns: [btn('就这样分', 'points')] }
  if (run.phase === 'ASK') {
    const at = run.end ? 'end' : 'mid'
    return { where: at, ...face(run[at]), btns: [run[at].canReroll ? btn('再掷', 'reroll', at) : btn('恢复', 'heal', cure(run, 'sta')), btn('认了', 'accept', at)] }
  }
  if (run.phase === 'DONE') return null
  const quiet = !run.road.over && ((run.place || {}).noBall || []).includes(run.road.now)   // 作者写了去这一站的路上不弹；要掷的时候照样先恢复
  if (run.zero.length && (!quiet || run.canRoll)) {
    return { where: quiet ? run.canRoll : 'next', rows: rows(run.stat, [run.zero[0]]), btns: [btn('恢复', 'heal', cure(run, run.zero[0]))] }
  }
  if (run.canRoll) return { where: run.canRoll, text: lines(run.say[run.canRoll] || (run.canRoll === 'end' ? END : '')), btns: [btn('掷', 'roll', run.canRoll)] }
  return null
}

/** 一局状态 → 故事流里放哪几块。at 是跟在第几段后面，TAIL 是章末；只有一块有按钮 */
function blocks(run, paras, chapter, spot, data) {
  if (chapter.ending) {
    const dice = [run.start, run.mid, run.end].filter(Boolean).map((d) => face(d).num)
    return run.card ? [{ k: 'card', at: TAIL, rows: [{ k: 'n', t: '点数 ' + dice.join(' · ') }, { k: 's', t: '编号 ' + run.card.serial }], btns: [] }] : []
  }
  const out = [], mid = midAt(run, paras, chapter.id, spot), now = due(run)
  if (mid >= 0 && run.mid && run.mid.final) out.push({ k: 'mid', at: mid, ...face(run.mid), text: lines(run.miss), btns: [] })
  const wait = !!now && now.where === 'mid' && mid < 0 && run.canRoll === 'mid' && paras.length > 0   // 作者放在下一章开头：读到那里再出
  if (now && !wait) out.push({ k: 'now', ...now, at: now.where === 'next' ? nextAt(paras) : now.where === 'mid' ? (mid < 0 ? nextAt(paras) : mid) : TAIL })
  if (mid >= 0 && run.side && run.mid && run.mid.ok) {
    const ask = !now && !run.side.done && !run.road.over ? sideAsk(run.side) : null
    const rows = lines(...run.side.lines)
    const story = data && storyPrint.enabled(data) ? rows.map(storyPrint.text) : rows
    out.push({ k: 'side', at: mid, head: run.side.title, text: story.concat(lines(ask && ask.body, run.side.reply, run.side.gift)), btns: ask ? ask.btns : [] })
  }
  return out.map((b) => ({ num: '', word: '', head: '', text: [], rows: [], ...b }))
}

/** 结局当一章讲：原来的结局照讲，后面接这一掷的几句；要换字的只留图 */
function endingChapter(run, ch, name) {
  const e = run.ending || { lines: [] }, own = ch && Array.isArray(ch.blocks) ? ch.blocks : []
  const keep = e.replace ? own.filter((b) => b.type === 'image' || b.type === 'dream') : own
  return Object.assign({ name }, ch, { chapterId: (ch && ch.id) || 'dice-ending', blocks: keep.concat(e.lines.map((t, i) => ({ type: 'text', key: 'dice-end-' + i, content: t }))) })
}

function methods(req, tools) {
  const m = {   // 按钮清单只认「const 名字 = 对象」这一种写法
  /** 走按钮路。run 是刚读到的那一份，没有就先读 */
  _plainGo(run) {
    if (this._plain) return
    this._plain = { run: null, busy: false, told: false, n: 0 }
    if (run && !missingEnd(run)) this._plainTake(run); else this._plainRead()
  },
  _plainStop() { this._plain = null },
  /** 开局掷过、点也分好了 */
  _plainOpened() { const run = this._plain.run; return !!run && !!run.stat && !['START', 'POINTS'].includes(run.phase) },
  _plainAsk(url, method, data, ms) {
    const p = this._plain, run = p && p.run, session = (this._routeState || {}).sessionId || (run && run.sessionId)
    const body = Object.assign({ topicId: this.data.topicId }, this.data.activityId ? { activityId: this.data.activityId } : null, session ? { sessionId: session } : null, data)
    let timer
    const late = new Promise((r) => { timer = setTimeout(() => r({ why: 'slow' }), ms || SLOW) })
    const request = req(url, method, body, undefined, true)
    const job = (url === STATE ? readState(this, request) : request).then((r) => {
      const v = verdict(r)
      // 和 run-stage 一样：缺少已定的结尾，不能进入通关，也不把刚交过的动作再交一次。
      const next = r && r.data
      if (v === 'ok' && missingEnd(next)) {
        const lost = { why: 'refused', msg: NOTE.ending }
        if (p && p === this._plain && p.run && (!next.sessionId || !isStale(next, p.run))) { p.missing = lost; this._plainPaint() }
        return lost
      }
      if (v === 'ok') { if (p && p === this._plain) this._plainTake(r.data); return { why: '', run: r.data } }
      return { why: v === 'unknown' || v === 'unsent' ? 'net' : v, msg: r && r.msg, said: !!r && r.code >= 500 && r.code !== 520 }   // said：服务器自己回的错，不是没连上
    }, () => ({ why: 'net' }))
    return Promise.race([job, late]).then((r) => { clearTimeout(timer); return r })
  },
  /** 掷、再掷、认了。body 从头到尾是同一份，补发多少次服务器都认成一次 */
  async _plainRoll(op, body) {
    const p = this._plain, end = Date.now() + HOLD, gone = () => p !== this._plain || Date.now() >= end
    const nap = (ms) => new Promise((f) => setTimeout(f, Math.max(0, Math.min(ms, end - Date.now()))))
    const post = () => this._plainAsk(ACTIONS[op].url, 'POST', body, Math.max(1, end - Date.now()))
    let r = await post()
    for (let i = 0; r.why === 'net' && !r.said && !gone(); i++) {
      await nap(AGAIN[Math.min(i, 2)])
      if (gone()) break
      const s = await this._plainAsk(STATE, 'GET')
      if (p.missing || ['login', 'update', 'off'].includes(s.why)) return s
      if (p !== this._plain) break
      // 另一台手机已再掷，保留新点数和选择按钮，不替它认输。
      if (DID[op](p.run, body) || (body.rerolls != null && p.run[body.at]?.rerolls !== body.rerolls)) return { why: '', run: p.run }
      if (!s.why && !gone()) r = await post()
    }
    return r
  },
  /** 重读一局。读不到又还没有画面，给一个能点的 */
  _plainRead() {
    const p = this._plain
    return this._plainAsk(STATE, 'GET', { pet: this.data.dice.pet }).then((r) => {
      if (p !== this._plain || !r.why) return r
      if (r.why === 'off') this._diceOff()
      else if (!p.run) this._plainShow([this._plainNote(r)])
      return r
    })
  },
  _plainNote(r) {
    const b = r.why === 'login' ? btn('重新登录', 'login') : r.why === 'update' ? btn('更新', 'update') : btn('再试一次', 'read')
    return { k: 'now', at: nextAt(this.data.chapterParas || []), num: '', word: '', head: '', text: [(r.why === 'refused' && r.msg) || NOTE[r.why] || NOTE.refused], rows: [], btns: [b] }
  },
  _plainTake(run) {
    const p = this._plain
    if (!run.enabled) { this._diceOff(); return }
    if (this.data.allDone && !run.stat) { this._diceOff(); return }   // 走完了却没掷过开局：老局，照原来的样子到通关
    if (isStale(run, p.run)) return
    if (p.run && p.run.sessionId && p.run.sessionId !== run.sessionId) { p.told = false; this._diceEnded = false }
    p.missing = null; p.run = run; this._dicePanels(run)
    this._plainPaint()
    this._taleRun(run)
    if (this._plainOpened()) { this._orderDone('dice'); this._diceRejoin(run) }
    if (run.phase === 'DONE' && !p.told && !this._diceEnded) { p.told = true; this._plainTale(run) }
  },
  _plainPaint() {
    const p = this._plain
    if (p && p.missing) { this._plainShow([this._plainNote(p.missing)]); return }
    if (!p || !p.run) return
    const ps = this.data.chapterParas || [], ch = this.data.chapter || {}
    if (p.run.canRoll === 'mid') this._diceSpot(midAt(p.run, ps, ch.id))
    this._plainShow(blocks(p.run, ps, ch, this._diceSpot(), this.data))
  },
  /** 有按钮要点的时候，上面那条「再试一次」才在 */
  _plainShow(list) {
    const run = this._plain.run
    const turn = run ? run.sessionId + ':' + run.stateVersion : ''
    this._diceSet({ plain: list.map((b) => ({ ...b, turn, ps: (b.text || []).map((t, k) => ({ k, t })) })), lost: !this._diceTrying && list.some((b) => b.k === 'now') }); if (this.data.order === 'dice') this._orderUp()
  },
  /** 点了按钮：一次只办一件；没办成就重读，按钮还在，再点就是再来一次 */
  onPlainTap(e) {
    const p = this._plain, d = e.currentTarget.dataset, b = p && ((this.data.dice.plain[d.b] || {}).btns || [])[d.i]
    // 连点的第二下可能晚于回执。同一个位置已经换了按钮或换了一掷。
    if (b && d.turn != null && (d.turn !== this.data.dice.plain[d.b].turn || d.op !== b.op)) return
    if (b && p.busy) { tap.busy(this, 'plain'); return }
    if (!b) return
    this._diceSet({ tap: d.b + '-' + d.i })
    this._plainDo(b)
  },
  /** 背包里点的：用、丢、装，和归零那一行 */
  _plainAct(type, d) { if (!this._plain.run) this._freeBagJob(); else if (type === 'item') this._plainDo(btn('', type, [d.do, d.stop, d.from])); else if (type === 'heal-open') this._plainDo(btn('', 'heal', cure(this._plain.run, d.zero[0]))) },
  _plainDo(b) {
    const p = this._plain
    if (p.busy || (p.missing && !['read', 'login', 'update'].includes(b.op))) { this._freeBagJob(); return }
    if (b.op === 'login') { Promise.resolve(this.doRelogin()).then(() => { if (p === this._plain) this._plainRead() }); return }
    if (b.op === 'update') { this._dicePage().update(); return }
    const arg = b.op === 'start' ? this.data.dice.pet : b.op === 'points' ? p.run.suggest : b.arg
    this._plainBusy(true)
    const job = b.op === 'read' ? this._plainRead() : (DID[b.op] ? this._plainRoll(b.op, ACTIONS[b.op].params(p.run, ...[].concat(arg))) : this._plainAsk(ACTIONS[b.op].url, 'POST', ACTIONS[b.op].params(p.run, ...[].concat(arg))))
    tap.wait(this, 'plain', job, (r) => r.why === 'slow' || r.why === 'net', !!DID[b.op])
    job.then((r) => {
      if (p !== this._plain) return null
      if (!r.why || b.op === 'read') return null
      if (r.why === 'off') { this._diceOff(); return null }
      if (r.why === 'login' || r.why === 'update') { this._plainShow([this._plainNote(r)]); return null }
      const was = p.run.stateVersion
      if (r.why === 'slow') { tools.toast(NOTE.slow); return null }   // 晚到的回应照样会画出来
      return this._plainRead().then(() => { if (p === this._plain && p.run.stateVersion === was) tools.toast((r.why === 'refused' && r.msg) || NOTE[r.why] || NOTE.refused) })
    }).then(() => { if (p === this._plain) { this._freeBagJob(); this._plainBusy(false) } })
  },
  _plainBusy(on) { this._plain.busy = on; this._diceSet({ wait: on }) },
  /** 结尾定了：讲结局，读完点「完成」就是原来的通关 */
  _plainTale(run) {
    const p = this._plain
    const current = () => p === this._plain && p.told && p.run.sessionId === run.sessionId && p.run.phase === 'DONE'
      && !this._playDisposed && !this._diceEnded && (!this._isPlayAccountCurrent || this._isPlayAccountCurrent())
    if (current() && storyContinuous.seen(taleScope(this), 'dice-tale')) return this._diceFinish()
    this._diceEndingChapter().then((ch) => {
      if (!current()) return
      this._playEndingChapter(endingChapter(run, ch, (ch && ch.name) || this.data.topicName || ''), () => {
        if (!current()) return
        this._diceTell('ending-bottom')
        if (p.missing) { p.told = false; return }
        this._diceFinish()
      }, current)
    })
  },
  }
  return m
}

module.exports = { patient, STATE, ACTIONS, WHY, NOTE, TAIL, verdict, isStale, readState, taleScope, midAt, nextAt, due, blocks, panelItems, panelRun, endingChapter, methods }
