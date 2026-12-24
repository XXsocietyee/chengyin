/* 掷骰一局的参考实现：纯函数，不碰网络、不碰时间。Java、小程序、App 各写各的，但都要和这一份算出同样的结果。
   数字来自原型：open.js（分点、补点）、run.js（加成、幸运 +1、体力 -1）、dice.js（输赢、重掷）、ball.js（归零）。 */
'use strict'
const CAP = { hp: 5, sta: 10, luck: 5 }
const MIN = { hp: 1, sta: 1, luck: 0 }
const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian']
/** 有对错的题。只有这些答错扣生命、一次答对给幸运；拍照、罗盘、留言、剧情选择都不算 */
const GRADED = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'estimate']
const DEF = { startNeed: 11, midNeed: 16, endNeed: 22, afterStop: 3, heal: { hp: 2, sta: 3 }, hasClue: true, hasSide: true, hasSideQuestion: true, staStops: null, safeStops: [], luckStops: null, itemStops: null, sideHints: 0, petStops: null, quietStops: [] }
const BAG = 6, LOG = 12
/** 摸一件里的「下一掷 +2」 */
const NEXT = 2
/** 一次答对送的东西，第几站送哪一件按这个顺序轮 */
const ITEMS = {
  cake: { name: '桂花糕', stat: 'sta', d: 2 }, charm: { name: '护身符', stat: 'luck', d: 1 }, ticket: { name: '旧车票', stat: null, d: 0 },
  plaster: { name: '创可贴', stat: 'hp', d: 1 }, tea: { name: '凉茶', stat: 'sta', d: 3 }
}
const GIVE = ['cake', 'charm', 'ticket', 'plaster', 'tea']
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const err = code => { const e = new Error(code); e.code = code; return e }

/** 可以分的点数：不到 6 的补到 6 */
const base = n => Math.max(6, n)
/** 打开分点那一屏时，先替玩家分好的样子 */
function suggest(total) {
  const v = { hp: Math.floor(total * 0.25 + 0.5), sta: 0, luck: Math.floor(total * 0.25 + 0.5) }
  v.sta = total - v.hp - v.luck
  while (v.sta > CAP.sta) { v.sta--; if (v.hp < CAP.hp) v.hp++; else v.luck++ }
  return v
}
const pointsOk = (total, v) => ['hp', 'sta', 'luck'].every(k => Number.isInteger(v[k]) && v[k] >= MIN[k] && v[k] <= CAP[k]) && v.hp + v.sta + v.luck === total

/** 加成。at = mid | end */
function bonus(at, s) {
  const out = []
  for (let i = 0; i < s.hp; i++) out.push({ k: 'hp', n: 1 })
  s.deeds.slice().sort((a, b) => a - b).slice(-3).forEach(stop => out.push({ k: 'deed', n: 1, stop }))
  if (at === 'mid' && s.startOk) out.push({ k: 'clue', n: 2 })
  if (at === 'end' && s.sideDone) out.push({ k: 'side', n: 2 })
  return out
}
/** 一颗骰子的输赢。先看 20，再看幸运面，再看加起来够不够 */
function judge(n, need, plus, luck) {
  if (n === 20) return { total: 20, ok: true, crit: true, lucky: false }
  if (n <= luck) return { total: n, ok: true, crit: false, lucky: true }
  return { total: n + plus, ok: n + plus >= need, crit: false, lucky: false }
}

/* ---------- 旧 d20 那几样:加值、念头、封顶、优势劣势、掷出 1、掷输另一条路。六样配置一样都没写,下面全不走,结果和以前一字不差 ---------- */
const ODDS = ['bonusCap', 'thoughtBonus', 'mods', 'advantageIf', 'disadvantageIf', 'outcomeTags']
const odds = c => ODDS.some(k => c[k] !== undefined && c[k] !== null)
/** 封顶时先减哪一样 */
const CUT = ['hp', 'deed', 'side', 'clue', 'thought', 'mod']
const COMPARE = { EQ: (a, b) => a === b, NE: (a, b) => a !== b, GT: (a, b) => a > b, GTE: (a, b) => a >= b, LT: (a, b) => a < b, LTE: (a, b) => a <= b }
/** 一条条件。服务器用的是走站引擎现成的求值器(TopicRouteEngine.conditionsPass),这里只照着写考题和假服务器用得到的几种。
    r.story 是一局里骰子以外的状态:tags 标签、vars 变量(relation.* 信任也在里面)、held 带着几件;到过哪站看 done,cfg.order 是站号对应的节点 */
function pass(r, c) {
  const s = r.story
  switch (c.op) {
    case 'AND': return c.conditions.every(x => pass(r, x))
    case 'OR': return c.conditions.some(x => pass(r, x))
    case 'NOT': return !pass(r, c.condition)
    case 'HAS_TAG': return s.tags.includes(c.value)
    case 'NODE_COMPLETED': return r.done.some(n => (r.cfg.order || [])[n - 1] === c.nodeId)
    case 'ITEM_HELD': return (s.held[c.itemId] || 0) >= c.quantity
  }
  /* 没有这个变量就是不成立,NE 也一样 */
  if (COMPARE[c.op]) return s.vars[c.var] !== undefined && COMPARE[c.op](s.vars[c.var], c.value)
  throw new Error('rules.js 没写这种条件：' + c.op)
}
/** 超过封顶就照 CUT 的先后减;同一种从最后一条减起,减到 0 的不出,负数不动。合计永远等于各条相加 */
function cap(list, max) {
  let over = max ? list.reduce((s, b) => s + b.n, 0) - max : 0
  for (const k of CUT) for (let i = list.length - 1; i >= 0 && over > 0; i--) {
    if (list[i].k !== k || list[i].n < 0) continue
    const n = Math.min(over, list[i].n); list[i].n -= n; over -= n
  }
  return list.filter(b => b.n !== 0)
}
/** 这一刻掷 at 那一颗:加成(顺序 hp deed clue side thought mod)、掷几颗、为什么。真掷和掷之前给看的都走这里 */
function plan(r, at) {
  const c = r.cfg, list = bonus(at, { hp: r.stat.hp, deeds: r.deeds, startOk: r.start.ok, sideDone: !!(r.side && r.side.done) })
  if (!odds(c)) return { bonus: list }
  if (c.thoughtBonus) (c.thoughts || []).forEach(t => { if (r.story.tags.includes('thought.' + t.key + '.done')) list.push({ k: 'thought', n: c.thoughtBonus, key: t.key, label: t.name }) })
  ;(c.mods || []).forEach(m => { if ((m.at || ['mid', 'end']).includes(at) && pass(r, m.when)) list.push({ k: 'mod', n: m.value, label: m.label }) })
  const hit = k => ((c[k] || {})[at] || []).find(x => pass(r, x)), good = hit('advantageIf'), bad = hit('disadvantageIf'), one = good && bad ? null : good || bad
  const out = { bonus: cap(list, c.bonusCap) }
  if (one) { out.mode = good ? 'advantage' : 'disadvantage'; if (one.label) out.why = one.label }
  return out
}
/** 有优劣势时真的掷两颗,优势留大的,劣势留小的 */
function twice(p, die) {
  if (!p.mode) return { n: die() }
  const rolls = [die(), die()], out = { n: Math[p.mode === 'advantage' ? 'max' : 'min'](...rolls), rolls, mode: p.mode }
  if (p.why) out.why = p.why
  return out
}
/** 掷出 1:只加一个记号,不改输赢。幸运面盖住了就不算 */
const fumble = (c, d) => { if (odds(c) && d.n === 1 && !d.lucky) d.fumble = true; return d }
/** 支线剧情选择的选项带的效果和信任:同一步同一项只结一次,信任一步只结一次 */
function choose(r, o) {
  const s = r.story, step = o.step || '', id = step + ':' + (o.option || '')
  if (o.kind !== 'story' || !(o.effects || o.trust)) return
  if (o.effects && !s.chosen.includes(id)) o.effects.forEach(e => {
    if (e.op === 'ADD_TAG') { if (!s.tags.includes(e.value)) s.tags.push(e.value) } else if (e.op === 'SET') s.vars[e.var] = e.value
    else if (e.op === 'INC') s.vars[e.var] = (s.vars[e.var] || 0) + e.value
    else throw new Error('rules.js 没写这种效果：' + e.op)
  })
  if (o.trust && !s.chosen.some(x => x.startsWith(step + ':'))) o.trust.forEach(t => { s.trust[t.castId] = (s.trust[t.castId] || 0) + t.delta })
  s.chosen.push(id)
}

const blank = (at, kind) => Object.assign(at, { kind, seq: 0, result: '', bad: [], done: kind === 'match' ? { pairs: [] } : kind === 'sorting' ? { placement: {}, cats: {} } : kind === 'spell' ? { text: '' } : { order: [] } })
/** 没有掷骰的局逐项判一步。s = {judges, tries, limit, over, hit, missed}，一道题一份；limit=0 不限次数。
    不碰生命、道具、幸运。一道题错几步只算一次（hit），全部做对或者重新来过以后再错才再算。
    次数用完这一题就结束，和整份交错一样。missed：这一题错过没有，「一次答对」看它 */
function plainCheck(s, o) {
  const old = s.judges[o.nodeId], kind = o.again ? old && old.kind : o.kind, f = JUDGE[kind], j = old || blank({ nodeId: o.nodeId }, kind)
  if (!f) throw err('DR_BAD_REQUEST')
  if (o.seq < j.seq || j.result === 'solved') return s
  if (s.over) throw err('DR_ENDED')
  if (o.seq > j.seq) throw err('DR_BAD_REQUEST')
  /* 重新来过：判对的全拿掉，从头做。seq 接着数 */
  if (o.again) { if (o.wait > 0) throw err('DR_WAIT'); s.judges[o.nodeId] = Object.assign(blank({ nodeId: o.nodeId }, kind), { seq: j.seq + 1 }); s.hit = false; return s }
  const v = f(o.answer, j.done, o); s.judges[o.nodeId] = j; j.seq++; j.bad = v.bad; look(j, v, o); j.result = v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step'
  if (v.bad.length) { s.missed = true; if (!s.hit) { s.hit = true; s.tries++; s.over = s.limit > 0 && s.tries >= s.limit } }
  return s
}
const look = (j, v, o) => { if (v.peek) j.peek = v.peek; else delete j.peek; if (v.bad.length && o.fail) j.text = o.fail; else delete j.text }
const plainView = s => ({ v: 1, enabled: false, judges: Object.fromEntries(Object.entries(s.judges).map(([k, j]) => [k, Object.assign(shown(j), { left: s.limit ? Math.max(0, s.limit - s.tries) : null })])) })

function create(cfg, stops) {
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
  return { cfg: Object.assign({}, DEF, cfg), stops, now: 1, over: false, stat: null, pet: null, start: null, mid: null, end: null, points: null, deeds: [], gifts: [], items: [], gone: [], asked: [], askGone: [], touched: [], touchGone: [], next: 0, misses: {}, passes: {}, swaps: 0, judges: {}, judgeAt: null, missed: [], hinted: [], log: [], tally: { first: 0, wrong: 0, act: 0 }, done: [], side: null, heals: { hp: 0, sta: 0 } }
=======
  return { cfg: Object.assign({}, DEF, cfg), stops, now: 1, over: false, stat: null, pet: null, start: null, mid: null, end: null, points: null, deeds: [], gifts: [], items: [], gone: [], asked: [], askGone: [], misses: {}, passes: {}, swaps: 0, judges: {}, judgeAt: null, missed: [], hinted: [], log: [], tally: { first: 0, wrong: 0, act: 0 }, done: [], side: null, heals: { hp: 0, sta: 0 }, story: { tags: [], vars: {}, held: {}, trust: {}, chosen: [] } }
>>>>>>> origin/d20
}
const zero = r => r.stat ? ['hp', 'sta'].filter(k => r.stat[k] === 0) : []
/** 路上那一掷有没有：骰子放的那一站走过，而且有支线；或者只有线索、开局又没赢到。
    那一站被分支绕过去了，这一局就没有路上那一掷，也没有支线 */
const hasMid = r => r.done.includes(r.cfg.afterStop) && (r.cfg.hasSide || (r.cfg.hasClue && !!r.start && !r.start.ok))
/** 现在该去哪一站、这条路走完没有，由服务器的走站引擎说了算（走到终点站就是走完，不要求每一站都走过）。
    站号是这一站在全部站里的固定序号。没给就当直线：下一个没走的，全走过就是走完 */
function road(r, o) {
  if (o.over !== undefined || o.next !== undefined) { r.over = !!o.over; r.now = r.over ? 0 : o.next; return }
  r.over = r.done.length === r.stops; r.now = 0
  for (let i = 1; i <= r.stops && !r.over && !r.now; i++) if (!r.done.includes(i)) r.now = i
}
const reached = (r, s) => s === r.now || r.done.includes(s)
const open = r => r.mid && !r.mid.final ? 'mid' : r.end && !r.end.final ? 'end' : ''
function phase(r) {
  if (!r.start) return 'START'
  if (!r.points) return 'POINTS'
  if (open(r)) return 'ASK'
  return r.end ? 'DONE' : 'PLAY'
}
/** 现在能掷哪一颗，没有就是空 */
function canRoll(r) {
  if (phase(r) !== 'PLAY' || zero(r).length) return ''
  if (!r.mid && hasMid(r)) return 'mid'
  return r.over ? 'end' : ''
}
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
/** 没过、还没认，差的点数不超过手里的幸运，才能花幸运补；归零时先恢复 */
const canNudge = (r, d) => !d.final && d.need - d.total <= r.stat.luck
function throwDie(r, at, n, list) {
=======
function throwDie(r, at, die, same) {
  const p = plan(r, at), list = same || p.bonus, d = twice(p, die)
>>>>>>> origin/d20
  const need = at === 'mid' ? r.cfg.midNeed : r.cfg.endNeed, luck = r.stat.luck
  return fumble(r.cfg, Object.assign({ need, luck, bonus: list }, d, judge(d.n, need, list.reduce((s, b) => s + b.n, 0), luck)))
}
function settle(r, at) {
  const d = r[at]; d.final = true
  /* 掷定了才打标签,和这一掷在同一笔里;一颗只定一次 */
  const tag = ((r.cfg.outcomeTags || {})[at] || {})[d.ok ? 'ok' : 'no']; if (tag && !r.story.tags.includes(tag)) r.story.tags.push(tag)
  if (at === 'mid' && d.ok && r.cfg.hasSide) r.side = { tries: 0, done: !r.cfg.hasSideQuestion, hints: 0 }
}
/* ---------- 逐项判题：答案在服务器，只回这一步对不对、错的是哪一项 ---------- */
const bad = c => { if (c) throw err('DR_BAD_REQUEST') }
/** 连线：一次一对。answer = [[左,右],…]；右边有多出来的，就是 {pairs:[[左,右],…], extra:[右,…]}。左边全对上就算完 */
function judgeMatch(ans, done, p) {
  const answer = ans.pairs || ans, extra = ans.extra || []
  const [l, k] = Array.isArray(p.pair) ? p.pair : []
  bad(!answer.some(a => a[0] === l) || !answer.some(a => a[1] === k) && !extra.includes(k) || done.pairs.some(a => a[0] === l || a[1] === k))
  if (!answer.some(a => a[0] === l && a[1] === k)) return { bad: [l, k] }
  done.pairs.push([l, k]); return { bad: [], solved: done.pairs.length === answer.length }
}
/** 分类：一次一类，按 cats 的顺序。rows = 画面从上到下剩下的每一条，in = 划到这一类里的。只回第一条错的；它上面的都对 */
function judgeSort(answer, done, p) {
  const left = Object.keys(answer.placement).filter(i => !done.placement[i]), n = Object.keys(done.cats).length, cat = answer.cats[n]
  bad(p.cat !== cat || !Array.isArray(p.rows) || !Array.isArray(p.in) || p.rows.length !== left.length || new Set(p.rows).size !== left.length || p.rows.some(i => !left.includes(i)) || p.in.some(i => !left.includes(i)))
  const x = p.rows.find(i => (answer.placement[i] === cat) !== p.in.includes(i)); if (x !== undefined) return { bad: [x] }
  p.in.forEach(i => { done.placement[i] = cat }); done.cats[cat] = 1
  const last = n === answer.cats.length - 2; if (last) { p.rows.forEach(i => { if (!done.placement[i]) done.placement[i] = answer.cats[n + 1] }); done.cats[answer.cats[n + 1]] = 1 }
  return { bad: [], solved: last }
}
/** 排序：回每一条接不上的缝，用缝下面那一条的 id。只有填了大词、并且这一次排错了才多给一眼 peek，别的情况都不给：
    几条连着接得上的算一截，只说每一截头一条该在第几（从 0 数），后面的手机顺着往下数 */
function judgeOrder(answer, done, p) {
  bad(!Array.isArray(p.order) || p.order.length !== answer.length || new Set(p.order).size !== answer.length || p.order.some(i => !answer.includes(i)))
  const x = p.order.filter((i, k) => k && answer.indexOf(i) !== answer.indexOf(p.order[k - 1]) + 1)
  if (x.length) return Object.assign({ bad: x }, p.word ? { peek: { text: p.word, at: Object.fromEntries([p.order[0]].concat(x).map(i => [i, answer.indexOf(i)])) } } : {}); done.order = p.order.slice(); return { bad: [], solved: true }
}
/** 选字：回错在第几个字，从 0 数 */
function judgeSpell(answer, done, p) {
  const a = [...answer], t = typeof p.text === 'string' ? [...p.text] : []; bad(t.length !== a.length)
  const x = t.map((c, i) => c === a[i] ? -1 : i).filter(i => i >= 0)
  if (x.length) return { bad: x }; done.text = p.text; return { bad: [], solved: true }
}
const JUDGE = { match: judgeMatch, sorting: judgeSort, order: judgeOrder, spell: judgeSpell }

/** 记一笔变化。why：wrong stop clean pet reroll heal use swap nudge touch */
const note = (r, k, n, why, x) => { if (n) { r.log.unshift(Object.assign({ k, n, why }, x)); r.log.length = Math.min(r.log.length, LOG) } }
const isMiss = (r, s) => r.missed.includes(s)
/** 每一站答错过几次，支线是 0。和 tally.wrong 同一个口径，加起来就是它 */
const count = (r, s) => { r.tally.wrong++; r.misses[s] = (r.misses[s] || 0) + 1 }
/** 这一站配的宠物模式。没配过 petStops 的主题是 null */
const petAt = (r, s) => (r.cfg.petStops && r.cfg.petStops[s]) || null
const inBag = r => r.items.filter(i => i.in === 'bag').length
/** 摸一件还能摸到哪几样，已经满了的不算 */
const finds = r => [r.stat.sta < CAP.sta && 'sta', r.stat.hp < CAP.hp && 'hp', !r.next && 'next', inBag(r) < BAG && 'item'].filter(Boolean)
const wasTouched = (r, s) => r.touched.some(t => t.stop === s)
/** 现在该去的这一站还能不能摸 */
const canTouch = r => !!r.points && r.now > 0 && !wasTouched(r, r.now) && !zero(r).length && r.stat.luck > 0 && finds(r).length > 0
/** 现在该去的那一站立着什么、玩什么，下发用。没配、安静、走完都是 null。问话里能送东西的不说，问到再给 */
function leg(r) {
  const p = r.over || r.cfg.quietStops.includes(r.now) ? null : petAt(r, r.now); if (!p) return null
  const out = Object.assign({ stop: r.now }, JSON.parse(JSON.stringify(p))); if (r.cfg.petPaper) out.paper = r.cfg.petPaper
  if (out.ask) out.ask.items.forEach(i => { delete i.give })
  return out
}
/** 做成过的每件事是在什么东西上做的，回看用。照 deeds 的先后；那一站没配就只有站号 */
const made = r => r.cfg.petStops ? r.deeds.slice().sort((a, b) => a - b).map(s => { const p = petAt(r, s) || {}, o = { stop: s }; for (const k of ['thing', 'word', 'part']) if (p[k] !== undefined) o[k] = p[k]; return o }) : []
/** 走一步。die() 只在真的要掷的时候才叫；重复的请求不叫它，也不改任何东西。
    core 是原来的规则；外面这一层只加记录、计数、道具，不改 core 算出来的数 */
function step(r, o, die) {
  if (o.op === 'stop' && isMiss(r, o.stop)) o = Object.assign({}, o, { clean: false })
  const given = o.op === 'item' && o.from === 'ask' ? r.items.find(x => x.stop === o.stop && x.from === 'ask') : null
  const was = r.stat && Object.assign({}, r.stat), n0 = r.done.length, t0 = r.side && r.side.tries
  core(r, o, die)
  const why = { wrong: 'wrong', deed: 'pet', reroll: 'reroll', heal: 'heal', item: 'use', hint: 'swap', check: 'wrong', nudge: 'nudge', touch: 'touch' }[o.op], graded = GRADED.includes(o.kind)
  if (o.op === 'wrong' && graded) { count(r, o.stop); if (!isMiss(r, o.stop)) r.missed.push(o.stop) }
  if (o.op === 'side' && r.side.tries !== t0 && graded && !o.right) count(r, 0)
  if (was) for (const k of ['hp', 'sta', 'luck']) note(r, k, r.stat[k] - was[k], why || (k === 'sta' ? 'stop' : k === 'hp' ? 'wrong' : 'clean'), o.op === 'item' ? (o.from === 'ask' ? given && { id: given.id, name: given.name } : { id: itemAt(o.stop) }) : o.op === 'side' ? { stop: 0 } : o.stop !== undefined ? { stop: o.stop } : {})
  if (o.op === 'stop' && r.done.length !== n0 && !o.skip) {
    r.tally.act++
    if (o.clean && graded) {
      if (!r.hinted.includes(o.stop)) r.tally.first++
      if (!r.cfg.itemStops || r.cfg.itemStops.includes(o.stop)) r.items.push({ stop: o.stop, id: itemAt(o.stop), in: inBag(r) < BAG ? 'bag' : 'wait' })
    }
  }
  return r
}
const WHY = { wrong: '答错', clean: '一次答对', reroll: '重掷', heal: '撞回来的', swap: '换提示', nudge: '差一点，补上', touch: '摸到的' }
/** 一笔变化给玩家看的字。pet 是名字，place 是站名（取前 6 个字） */
const LOGTEXT = (l, pet, place) => (l.why === 'stop' ? '走到' + String(place).slice(0, 6) : l.why === 'pet' ? '和' + pet + '一起' : l.why === 'use' ? '使用' + (l.name || ITEMS[l.id].name) : WHY[l.why]) + ' ' + (l.n > 0 ? '+' : '') + l.n
const itemAt = stop => GIVE[(stop - 1) % GIVE.length]
function core(r, o, die) {
  if (o.by === 'other') throw err('DR_NOT_YOURS')
  switch (o.op) {
    case 'start': {
      if (r.start) return r
      const n = die(), need = r.cfg.startNeed
      r.start = { n, need, total: n, ok: n === 20 || n >= need, crit: n === 20, lucky: false, bonus: [], extra: base(n) - n, base: base(n), canReroll: false, final: true }; fumble(r.cfg, r.start)
      r.pet = PETS.includes(o.pet) ? o.pet : 'peng'
      return r
    }
    case 'points': {
      if (!r.start) throw err('DR_ORDER')
      const v = { hp: o.hp, sta: o.sta, luck: o.luck }
      if (r.points) return r
      if (!pointsOk(r.start.base, v)) throw err('DR_POINTS')
      r.points = v; r.stat = Object.assign({}, v)
      return r
    }
    case 'wrong': {
      if (!r.points) throw err('DR_ORDER')
      if (GRADED.includes(o.kind) && !r.cfg.safeStops.includes(o.stop)) r.stat.hp = Math.max(0, r.stat.hp - 1)
      return r
    }
    case 'stop': {
      if (!r.points) throw err('DR_ORDER')
      if (r.done.includes(o.stop)) return r
      r.done.push(o.stop); road(r, o)
      if (o.skip) return r
      /* 走到终点站那一次不扣，免得撞球挡在结局前面 */
      if (!r.over && (!r.cfg.staStops || r.cfg.staStops.includes(o.stop))) r.stat.sta = Math.max(0, r.stat.sta - 1)
      if (o.clean && GRADED.includes(o.kind) && (!r.cfg.luckStops || r.cfg.luckStops.includes(o.stop))) r.stat.luck = Math.min(CAP.luck, r.stat.luck + 1)
      return r
    }
    case 'deed': {
      if (!r.points) throw err('DR_ORDER')
      if (!Number.isInteger(o.stop) || o.stop < 1 || o.stop > r.stops) throw err('DR_BAD_REQUEST')
      /* 配了宠物模式的主题：这一站没有小游戏就不收 */
      if (r.cfg.petStops) { const p = petAt(r, o.stop); if (!p || !p.play) throw err('DR_BAD_REQUEST') }
      if (!reached(r, o.stop)) throw err('DR_ORDER')
      if (r.deeds.includes(o.stop)) return r
      r.deeds.push(o.stop)
      /* 小游戏奖励，每站一次。hint 由服务器自己查：这一站的题有没有还没看过的提示，手机传的不算 */
      if (o.hint && !r.done.includes(o.stop)) { r.gifts.push({ stop: o.stop, k: 'hint', n: 1 }); r.passes[o.stop] = (r.passes[o.stop] || 0) + 1 }
      else { const v = Math.min(CAP.luck, r.stat.luck + 1); r.gifts.push({ stop: o.stop, k: 'luck', n: v - r.stat.luck }); r.stat.luck = v }
      return r
    }
    case 'roll': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      if (r[o.at]) return r
      if (r.points && zero(r).length) throw err('DR_ZERO')
      if (canRoll(r) !== o.at) throw err('DR_ORDER')
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
      const d = r[o.at] = throwDie(r, o.at, die(), bonus(o.at, { hp: r.stat.hp, deeds: r.deeds, startOk: r.start.ok, sideDone: !!(r.side && r.side.done) }).concat(r.next ? [{ k: 'touch', n: r.next }] : []))
      r.next = 0; d.rerolled = false; d.rerolls = 0; d.final = false
=======
      const d = r[o.at] = throwDie(r, o.at, die)
      d.rerolled = false; d.rerolls = 0; d.final = false
>>>>>>> origin/d20
      if (d.ok) settle(r, o.at)
      return r
    }
    case 'reroll': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      const d = r[o.at]; if (!d) throw err('DR_ORDER')
      const seq = o.seq || 0
      if (seq < d.rerolls) return r
      if (seq > d.rerolls) throw err('DR_BAD_REQUEST')
      if (d.final) throw err('DR_SETTLED')
      if (r.stat.sta < 1) throw err('DR_NO_STA')
      r.stat.sta--
      const first = { n: d.n, total: d.total, luck: d.luck }
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
      r[o.at] = Object.assign(throwDie(r, o.at, die(), d.bonus.filter(b => b.k !== 'luck')), { rerolled: true, rerolls: d.rerolls + 1, final: false, first })
=======
      r[o.at] = Object.assign(throwDie(r, o.at, die, d.bonus), { rerolled: true, rerolls: d.rerolls + 1, final: false, first })
>>>>>>> origin/d20
      if (r[o.at].ok) settle(r, o.at)
      return r
    }
    /* 差一点就花幸运：1 点幸运换总点数 +1。骰面、幸运面、20 都不重判。seq 是这一颗已经加过几次 */
    case 'nudge': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      const d = r[o.at]; if (!d) throw err('DR_ORDER')
      const n = d.nudges || 0
      if (o.seq < n) return r
      if (o.seq > n) throw err('DR_BAD_REQUEST')
      if (d.final) throw err('DR_SETTLED')
      if (!canNudge(r, d)) throw err('DR_NO_LUCK')
      r.stat.luck--; d.nudges = n + 1; d.total++
      d.bonus = d.bonus.filter(b => b.k !== 'luck').concat({ k: 'luck', n: d.nudges })
      if (d.total >= d.need) { d.ok = true; settle(r, o.at) }
      return r
    }
    /* 摸一件：每站一次，花 1 点幸运。小东西按站号轮，和答对送的同一张表 */
    case 'touch': {
      if (!r.points) throw err('DR_ORDER')
      if (!Number.isInteger(o.stop) || o.stop < 1 || o.stop > r.stops) throw err('DR_BAD_REQUEST')
      if (!reached(r, o.stop)) throw err('DR_ORDER')
      if (wasTouched(r, o.stop)) return r
      if (zero(r).length) throw err('DR_ZERO')
      if (r.stat.luck < 1) throw err('DR_NO_LUCK')
      const can = finds(r); if (!can.length) throw err('DR_FULL')
      /* 剩三样时 20 除不尽，19、20 作废再掷，机会才一样 */
      let n = die(); while (n > 20 - 20 % can.length) n = die()
      const one = { stop: o.stop, got: can[(n - 1) % can.length] }
      r.stat.luck--; r.touched.push(one)
      if (one.got === 'next') r.next = NEXT
      else if (one.got === 'item') { one.id = itemAt(o.stop); r.items.push({ stop: o.stop, from: 'touch', id: one.id, in: 'bag' }) }
      else r.stat[one.got]++
      return r
    }
    case 'accept': {
      if (o.at !== 'mid' && o.at !== 'end') throw err('DR_BAD_REQUEST')
      if (!r[o.at]) throw err('DR_ORDER')
      if (!r[o.at].final) settle(r, o.at)
      return r
    }
    case 'heal': {
      if (!['hp', 'sta', 'all'].includes(o.what)) throw err('DR_BAD_REQUEST')
      if (!r.points) throw err('DR_ORDER')
      const seq = o.what === 'all' ? r.heals.hp + r.heals.sta : r.heals[o.what]
      if (o.seq < seq) return r
      if (o.seq > seq) throw err('DR_BAD_REQUEST')
      const need = zero(r).filter(k => o.what === 'all' || k === o.what)
      if (!need.length) throw err('DR_ORDER')
      need.forEach(k => { r.stat[k] = clamp(r.cfg.heal[k], 1, 5); r.heals[k]++ })
      return r
    }
    case 'side': {
      if (!r.side) throw err('DR_ORDER')
      if (r.side.done || o.seq < r.side.tries) return r
      if (o.seq > r.side.tries) throw err('DR_BAD_REQUEST')
      r.side.tries++; choose(r, o)
      if (o.right) { r.side.done = true; if (r.side.tries === 1 && GRADED.includes(o.kind) && !isMiss(r, 0)) r.stat.luck = Math.min(CAP.luck, r.stat.luck + 1) } else if (GRADED.includes(o.kind)) r.stat.hp = Math.max(0, r.stat.hp - 1)
      return r
    }
    /* 逐项判题。o.answer 是服务器自己从这一局冻住的题里拿的，手机不传 */
    case 'check': {
      if (!r.points) throw err('DR_ORDER')
      const f = JUDGE[o.kind], side = o.stop === 0; if (!f) throw err('DR_BAD_REQUEST')
      if (side ? r.side && r.side.done : r.done.includes(o.stop)) return r
      if (side ? !r.side : o.stop !== r.now) throw err('DR_ORDER')
      const j = r.judges[o.stop] || blank({ stop: o.stop }, o.kind)
      if (o.seq < j.seq || j.result === 'solved') return r
      if (o.seq > j.seq) throw err('DR_BAD_REQUEST')
      const v = f(o.answer, j.done, o); r.judges[o.stop] = j; r.judgeAt = o.stop; j.seq++; j.bad = v.bad; look(j, v, o); j.result = v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step'
      if (v.bad.length) { count(r, o.stop); if (!isMiss(r, o.stop)) r.missed.push(o.stop); if (!r.cfg.safeStops.includes(o.stop)) r.stat.hp = Math.max(0, r.stat.hp - 1) }
      return r
    }
    /* 用 1 点幸运换这一站下一条提示。o.hint：服务器查到还有没看过的 */
    case 'hint': {
      if (!r.points) throw err('DR_ORDER')
      /* 支线的提示：点了就给下一条，不扣东西，不算换过 */
      if (o.stop === 0) {
        if (!r.side) throw err('DR_ORDER')
        if (o.seq < r.side.hints) return r
        if (o.seq > r.side.hints) throw err('DR_BAD_REQUEST')
        if (r.side.done || r.side.hints >= r.cfg.sideHints) throw err('DR_ORDER')
        r.side.hints++; return r
      }
      if (o.seq < r.swaps) return r
      if (o.seq > r.swaps) throw err('DR_BAD_REQUEST')
      if (o.stop !== r.now || !o.hint || r.passes[o.stop]) throw err('DR_ORDER')
      if (r.stat.luck < 1) throw err('DR_NO_LUCK')
      r.stat.luck--; r.swaps++; r.passes[o.stop] = 1; return r
    }
    /* 故事那边的状态变了:标签、变量、带着的东西。不是接口,是现有的选项、念头、背包写的,考题用它摆局面 */
    case 'story': {
      const s = r.story; (o.tags || []).forEach(t => { if (!s.tags.includes(t)) s.tags.push(t) }); (o.gone || []).forEach(t => { s.tags = s.tags.filter(x => x !== t) })
      Object.assign(s.vars, o.vars); Object.assign(s.held, o.held); return r
    }
    /* 看了一条提示（现有的看提示接口里调，不是单独的接口）。有免单就用掉一张 */
    case 'look': {
      if (!r.hinted.includes(o.stop)) r.hinted.push(o.stop)
      if (r.passes[o.stop]) { r.passes[o.stop]--; if (!r.passes[o.stop]) delete r.passes[o.stop] }
      return r
    }
    /* 宠物模式里问了第 i 句。这一句带着东西就给，一站只给一次；没带就什么都不变 */
    case 'ask': {
      if (!r.points) throw err('DR_ORDER')
      const p = Number.isInteger(o.stop) ? petAt(r, o.stop) : null, one = p && p.play === 'ask' && Number.isInteger(o.i) ? p.ask.items[o.i] : null
      if (!one) throw err('DR_BAD_REQUEST')
      if (!reached(r, o.stop)) throw err('DR_ORDER')
      if (!one.give || r.asked.includes(o.stop)) return r
      r.asked.push(o.stop); r.items.push(Object.assign({ stop: o.stop, from: 'ask', stat: null, d: 0 }, one.give, { in: inBag(r) < BAG ? 'bag' : 'wait' })); return r
    }
    case 'item': {
      if (!r.points) throw err('DR_ORDER')
      if (!['use', 'drop', 'take'].includes(o.do)) throw err('DR_BAD_REQUEST')
      const from = o.from || '', ask = from === 'ask', gone = { '': r.gone, ask: r.askGone, touch: r.touchGone }[from]; if (!gone) throw err('DR_BAD_REQUEST')
      if (gone.includes(o.stop)) return r
      const i = r.items.findIndex(x => x.stop === o.stop && (x.from || '') === from), it = r.items[i]; if (!it) throw err('DR_ORDER')
      if (o.do === 'take') { if (it.in === 'bag') return r; if (inBag(r) >= BAG) throw err('DR_BAG_FULL'); it.in = 'bag'; return r }
      if (o.do === 'use') { const d = ask ? it : ITEMS[it.id]; if (it.in !== 'bag' || !d.stat) throw err('DR_ORDER'); if (r.stat[d.stat] >= CAP[d.stat]) throw err('DR_FULL'); r.stat[d.stat] = Math.min(CAP[d.stat], r.stat[d.stat] + d.d) }
      r.items.splice(i, 1); gone.push(o.stop); return r
    }
    default: throw err('DR_BAD_REQUEST')
  }
}
const shown = j => j.kind === 'sorting' ? Object.assign({}, j, { done: { placement: j.done.placement, rounds: Object.keys(j.done.cats).length } }) : j
/** 对外的样子（只有数，不含文字） */
function view(r) {
  const s = JSON.parse(JSON.stringify(r)), done = phase(r) === 'DONE'
  for (const k of ['mid', 'end']) if (s[k]) Object.assign(s[k], { canReroll: !s[k].final && s.stat.sta > 0, nudges: s[k].nudges || 0, canNudge: canNudge(r, r[k]) })
  const pet = r.cfg.petStops ? { leg: leg(r) } : {}
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
  return Object.assign({ pet: s.pet, phase: phase(r), canRoll: canRoll(r), road: { now: r.now, over: r.over }, stat: s.stat, zero: done ? [] : zero(r), heals: s.heals, start: s.start, mid: s.mid, end: s.end, side: s.side, deeds: s.deeds.sort((a, b) => a - b), made: made(r), gifts: s.gifts, items: s.items.map(i => i.from === 'ask' ? i : Object.assign(i, ITEMS[i.id])), passes: s.passes, swaps: s.swaps, touched: s.touched, next: s.next, canTouch: canTouch(r), judge: s.judgeAt === null ? null : shown(s.judges[s.judgeAt]), judges: Object.fromEntries(Object.entries(s.judges).map(([k, j]) => [k, shown(j)])), log: s.log, misses: s.misses, tally: s.tally, good: r.end && r.end.final ? r.end.ok : null }, pet)
=======
  /* 掷之前就看得见:只给现在能掷的那一颗 */
  if (odds(r.cfg) && canRoll(r)) pet.ahead = plan(r, canRoll(r))
  return Object.assign({ pet: s.pet, phase: phase(r), canRoll: canRoll(r), road: { now: r.now, over: r.over }, stat: s.stat, zero: done ? [] : zero(r), heals: s.heals, start: s.start, mid: s.mid, end: s.end, side: s.side, deeds: s.deeds.sort((a, b) => a - b), made: made(r), gifts: s.gifts, items: s.items.map(i => i.from ? i : Object.assign(i, ITEMS[i.id])), passes: s.passes, swaps: s.swaps, judge: s.judgeAt === null ? null : shown(s.judges[s.judgeAt]), judges: Object.fromEntries(Object.entries(s.judges).map(([k, j]) => [k, shown(j)])), log: s.log, misses: s.misses, tally: s.tally, good: r.end && r.end.final ? r.end.ok : null }, pet)
>>>>>>> origin/d20
}
module.exports = { plainCheck, plainView, LOGTEXT, BAG, LOG, ITEMS, GIVE, JUDGE, CAP, MIN, PETS, GRADED, DEF, base, suggest, pointsOk, bonus, cap, judge, create, step, view }
