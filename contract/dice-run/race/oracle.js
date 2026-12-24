/* 随机跑的裁判:把 Java 那边记下的每一步,照先后喂给 rules.js,看错误码和状态是不是一样。
   node contract/dice-run/race/oracle.js <rules.js 的路径> <记录.jsonl> [更多记录]
   一行一样东西:
     {"game":17,"seed":…,"theme":"…","stops":10,"config":{发布者填的},"answers":{站号:答案},"hinted":[有提示的站],"thoughts":[念头],"order":[站号对应的节点]}   新的一局,后两样配了加值那些才有
     {"op":{…},"dice":[14],"code":"","view":{…},"by":"A"}        走一步。code 空着是成功,view 是回给手机的整份状态
     {"op":{…},"code":"DR_CONFLICT","view":{…}}                    被插队挡下:什么都不许变,view 是事后再读的 */
'use strict'
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const R = require(path.resolve(process.argv[2]))
const plain = x => JSON.parse(JSON.stringify(x === undefined ? null : x))
/** 两边都有的那些数。站名、台词、题面不在 rules.js 里,不比 */
const LOG = l => l.map(({ text, ...rest }) => rest)
/** 键的先后不算不同;不用 assert,省时间 */
const same = (a, b) => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => x in b && same(a[x], b[x]))
}
<<<<<<< 5ea52e0304449becc431a5dceb36bd808aa58386
const FIELDS = ['pet', 'phase', 'canRoll', 'stat', 'zero', 'heals', 'start', 'mid', 'end', 'deeds', 'gifts', 'items', 'passes', 'swaps', 'touched', 'next', 'canTouch', 'judge', 'judges', 'tally']
=======
const FIELDS = ['pet', 'phase', 'canRoll', 'stat', 'zero', 'heals', 'start', 'mid', 'end', 'deeds', 'gifts', 'items', 'passes', 'swaps', 'judge', 'judges', 'tally']
/** 配了才有的那几样,原样交给 rules.js */
const ODDS = ['bonusCap', 'thoughtBonus', 'mods', 'advantageIf', 'disadvantageIf', 'outcomeTags']
>>>>>>> origin/d20
/** 骰子上的 kind 只是说这是哪一颗,rules.js 里没有 */
const die = d => { if (!d) return d; const { kind, ...rest } = d; return rest }
const pick = v => Object.assign(Object.fromEntries(FIELDS.map(k => [k, v[k]])), { start: die(v.start), mid: die(v.mid), end: die(v.end) }, { road: { now: v.road.now, over: v.road.over }, side: v.side && { tries: v.side.tries, done: v.side.done }, log: LOG(v.log) }, v.ahead ? { ahead: v.ahead } : {})

function begin(h) {
  const c = h.config, side = c.side || null, cfg = { hasClue: !!c.clue, hasSide: !!side, hasSideQuestion: !!(side && side.question) }
  for (const k of ['startNeed', 'midNeed', 'endNeed', 'afterStop', 'staStops', 'luckStops', 'itemStops', 'safeStops']) if (c[k] !== undefined) cfg[k] = c[k]
  for (const k of ODDS) if (c[k] !== undefined) cfg[k] = c[k]
  /* 念头清单、站号对应的节点不在 diceRun 里,开头那一行另外给 */
  if (h.thoughts) cfg.thoughts = h.thoughts
  if (h.order) cfg.order = h.order
  if (c.heal) cfg.heal = { hp: c.heal.hp, sta: c.heal.sta }
  return { h, r: R.create(cfg, h.stops), wrongs: new Set() }
}
/** 服务器自己查的那几样(答案、对不对、还有没有提示)在这里补上,都按这一刻的状态算 */
function full(g, o) {
  o = Object.assign({}, o)
  const { r, h } = g
  if (o.op === 'check') { Object.assign(o, o.payload); o.answer = h.answers[o.stop] }
  if (o.op === 'deed' || o.op === 'hint') o.hint = o.stop === r.now && h.hinted.includes(o.stop)
  if (o.op === 'side') {
    o.kind = h.config.side && h.config.side.question && h.config.side.question.kind || ''
    /* 两步走到头:第一步选 a 或 b,第二步选 c。拿第一步的选项去走第二步,服务器认不出来 */
    if (o.kind === 'story' && r.side) { o.right = r.side.tries === 1; o.lost = !r.side.done && o.seq === r.side.tries && (o.option === 'c') !== o.right; choice(g, o) }
  }
  return o
}
/** 支线这一步选的那一项带了什么效果 */
function choice(g, o) {
  const q = g.h.config.side.question.config, at = q.steps.find(s => s.id === (g.r.side.tries === 1 ? 's2' : 's1')), one = at && at.options.find(x => x.id === o.option)
  if (one) Object.assign(o, { step: at.id }, one.effects ? { effects: one.effects } : {})
}
function step(g, line) {
  const o = full(g, line.op), dice = (line.dice || []).slice(), before = JSON.stringify(g.r)
  let code = '', called = 0
  if (line.code === 'DR_CONFLICT' || line.code === 'ROUTE_CONFLICT') return
  /* 主线答错没有 seq,靠提交编号认重发;走完的站、逐项判已经全对的站,服务器不再算错 */
  if (o.op === 'wrong' && (g.wrongs.has(o.id) || g.r.done.includes(o.stop) || (g.r.judges[o.stop] || {}).result === 'solved')) { /* 不变 */ } else {
    try { if (o.lost) throw Object.assign(Error(), { code: 'DR_BAD_REQUEST' }); R.step(g.r, o, () => { called++; if (!dice.length) throw Error('rules.js 要掷,Java 没掷'); return dice.shift() }) } catch (e) { if (!/^DR_/.test(e.code || '')) throw e; code = e.code }
    if (o.op === 'wrong') g.wrongs.add(o.id)
  }
  /* 念头在服务器那边跟着标签同一笔想通 */
  for (const t of g.h.thoughts || []) { const s = g.r.story, met = list => (list || []).some(c => c.op === 'HAS_TAG' && s.tags.includes(c.value)), k = 'thought.' + t.key + '.done'; if (!code && met(t.when) && met(t.doneWhen) && !s.tags.includes(k)) s.tags.push(k) }
  assert.equal(line.code, code, '错误码:Java「' + line.code + '」,rules.js「' + code + '」')
  /* 被别人抢先的那一掷作废,Java 会多掷一颗;没人插队时一颗都不许多 */
  if (!line.cut) assert.equal(dice.length, 0, 'Java 多掷了 ' + dice.length + ' 次')
  if (code) assert.equal(JSON.stringify(g.r), before, 'rules.js 出错还改了东西')
}

let games = 0, steps = 0, bad = 0
const seen = {}
for (const file of process.argv.slice(3)) {
  let g = null, trail = [], skip = false
  for (const text of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!text) continue
    const line = JSON.parse(text)
    if (line.game !== undefined) { g = begin(line); games++; trail = []; skip = false; continue }
    if (skip) continue
    steps++; trail.push((line.by || '') + ' ' + JSON.stringify(line.op) + ' 骰 ' + JSON.stringify(line.dice || []) + ' → ' + (line.code || '成'))
    const key = line.op.op + ' ' + (line.code || '成'); seen[key] = (seen[key] || 0) + 1
    try {
      step(g, line)
      if (line.view) { const a = pick(line.view), b = plain(pick(R.view(g.r))); if (!same(a, b)) assert.deepEqual(a, b) }
    } catch (e) {
      bad++; skip = true
      if (bad <= 5) console.log('没过:第 ' + g.h.game + ' 局(' + g.h.theme + '),种子 ' + g.h.seed + ',第 ' + trail.length + ' 步\n  重放:RACE_ONLY=' + g.h.game + ' RACE_SEED=' + g.h.seed + ' bash contract/dice-run/race/run.sh\n  ' + trail.slice(-8).join('\n  ') + '\n  ' + String(e.message).split('\n').slice(0, 30).join('\n  '))
    }
  }
}
console.log(Object.keys(seen).sort().map(k => k + ' ' + seen[k]).join(' | '))
console.log(games + ' 局,' + steps + ' 步,' + bad + ' 局和 rules.js 对不上'); process.exit(bad || !games ? 1 : 0)
