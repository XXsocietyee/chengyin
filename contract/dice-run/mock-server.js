/* 假服务器：照合同回应，从开局玩到结局。单文件，不装任何东西，只听本机。
   node contract/dice-run/mock-server.js [端口=8787]
   规则全部来自同目录 rules.js，样例来自 samples.json，所以合同变了它跟着变。
   只管掷骰这一组接口；答题、到站在真服务器上走现有接口，这里用 /dev/wrong、/dev/stop 代替。

   一局按 topicId + 玩家分开存（玩家取请求头 x-mock-user 或参数 user，不填就是同一个人），关掉就没了。
   /dev/reset                     重来
   /dev/dice?n=15,7,12            接下来依次掷出这些数，用完恢复随机
   /dev/stop?stop=1&kind=choice&clean=1&skip=0     走完一站；stop 不填就是下一站；payload= 玩家交的那份，不填给一份假的
   /dev/wrong?stop=2&kind=choice  答错一次
   /dev/hint?stop=2&on=1          这一站有没有还没看过的提示（决定小游戏给提示还是幸运，也决定能不能用幸运换）
   /dev/look?stop=2               看了一条提示
   /dev/sample                    列出样例名字；/dev/sample?name=圆满  以后 state 就回这一份，动作照样能走规则；name 空着取消
   /dev/fail?code=DR_CONFLICT&times=1   接下来几次动作回这个错；code=DROP 直接断开，code=LOST 做了但不回
   /dev/slow?ms=1500              每次都慢一点
   /dev/off?on=1                  急停
   topicId=0 是没开掷骰的主题；topicId=4 是四站的短主题；topicId=6 没写遗憾版；其余八站直线。
   topicId=0 没有掷骰：POST check 带 nodeId 逐项判，带 limit=3 就是能用三次；word=0 是没填大词的排序；fail=0 是作者没写答错的话；payload={"again":true} 重新来过，再带 wait=5 看冷却。
   /dev/story?tags=a,b&gone=c&vars=relation.keeper:-1&held=umbrella:1   改这一局骰子以外的状态：贴标签、撕标签、变量、带着几件；回来的 story 是现在的样子
   topicId=3 配了加值、念头、封顶、优势劣势、掷完打标签（合同第 10 节）：标签 tag.kept_letter 加 1，relation.keeper 小于 0 结尾减 1，thought.umbrella.done 念头加 1；
             走过第 2 站路上有优势，路上掷过结尾有优势，tag.door_shut 结尾有劣势。支线选 a 贴 tag.kept_letter，选 b 店主的信任减 1。
   topicId=7 配了掷输给的东西和结尾两版台词（合同第 11 节）：路上输给伞，结尾输给明信片。
   topicId=9 配了宠物模式：第 2 站问话送桂花糕，第 4 站安静，第 6 站往后没配；1、3、5 站路上有零件（take）。
   topicId=5 有分支：1→2→3 或 4→5→7 或 8，7 和 8 都是终点。/dev/stop?to=4 选走哪条，不填走前一条；走 4 就绕过了骰子那一站 */
'use strict'
const http = require('http'), R = require('./rules.js'), SAMPLES = require('./samples.json')
const PORT = +(process.argv[2] || process.env.PORT || 8787)
const NAME = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' }
const T = {
  say: { lead: '跟我摇骰子\n决定你的点数', start: '掷到 11，我给你看样东西。', mid: '砸到我了！要不要看看写的什么？' },   // 作者没写结尾那句，就没有 end
  clue: '录音机底下压着半张船票，日期是十一年前的今天。',
  miss: '{pet}把纸条顶在头上走了两步，一阵风从门缝里进来，纸条飘进了柜子底下。',
  side: { title: '纸条上的规矩', lines: ['纸条是上一任看店的人留的，写给接班的人：', '「有三样东西，不用等人来领，你自己留着。」'], gift: '你在登记簿上添了一行：{pet}，已领走。', reply: '它把纸条看了三遍，然后坐得端端正正。',
    q: '前两样是一把椅子，一盏灯。第三样叫墨点盖住了，墨点是脚印的形状。{pet}抬头看着你。', options: [{ id: 'a', label: '在墨点旁边写上「{pet}」' }, { id: 'b', label: '蹲下来，问它想不想留下' }] },
  win: ['后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：「听得见。」'],
  bad: ['八点，车来了，她还没到。', '你把录音机放在门口的台阶上，底下压着登记簿，翻在她那一页。', '车开出去很远，{pet}还趴在后窗上看。'],
  echo: '把门留着，等她自己来拿'
}
/* 假的题只有一份答案：连线 a-1 b-2 c-3 d-4；分类 x y z 三类；排序 a b c d；选字 等她来。界面自己的题面随便，id 用这些 */
const HINTS = ['墨点是什么形状？', '柜子底下是谁钻得进去。']
const PET = { petPaper: 'card', quietStops: [4], petStops: {
  1: { thing: 'mailbox', part: 'stamp', play: 'toss', count: 7 },
  2: { thing: 'gate', play: 'ask', ask: { open: '里面好像有人。', more: '我也不认识它。', items: [{ q: '你是谁', say: '我替人看门的。', back: [{ t: '看了多久', say: '记不清了。' }] }, { q: '这是什么', say: '给{pet}的，拿着。', give: { id: 'cake', name: '桂花糕', stat: 'sta', d: 2 } }] } },
  3: { thing: 'gramo', part: 'crank', play: 'd20', dc: 8 }, 4: { thing: 'clock', part: 'hand', play: 'strike' }, 5: { word: '剪刀', part: 'coin', play: 'hop' } } }
const tag = (value, label) => Object.assign({ op: 'HAS_TAG', value }, label ? { label } : {})
const ODDS = { order: [9001, 9002, 9003, 9004, 9005, 9006, 9007, 9008], thoughts: [{ key: 'umbrella', name: '没人领的伞' }, { key: 'tape', name: '磁带背面' }], bonusCap: 6, thoughtBonus: 1,
  mods: [{ label: '收着那封信', value: 1, at: ['mid', 'end'], when: tag('tag.kept_letter') }, { label: '店主不信你', value: -1, at: ['end'], when: { op: 'LT', var: 'relation.keeper', value: 0 } }],
  advantageIf: { mid: [{ op: 'NODE_COMPLETED', nodeId: 9002, label: '登记簿翻过了' }], end: [tag('tag.lost_item_found', '失物找着了')] }, disadvantageIf: { end: [tag('tag.door_shut', '门关上了')] },
  outcomeTags: { mid: { ok: 'tag.lost_item_found', no: 'tag.lost_item_missed' }, end: { ok: 'tag.light_kept', no: 'tag.light_out' } } }
const PICKED = { a: { effects: [{ op: 'ADD_TAG', value: 'tag.kept_letter' }] }, b: { effects: [{ op: 'INC', var: 'relation.keeper', value: -1 }] } }
const LOSE = { loseGive: { mid: { id: 'umbrella', name: '还回来的伞' }, end: { id: 'postcard', name: '对岸寄来的明信片' } }, sayEndIf: { ok: '那张纸条，我看了三遍呢。', no: '那把伞是我拖出来的，你记得吧。' } }
const FORK = { 1: [2], 2: [3, 4], 3: [5], 4: [5], 5: [7, 8], 7: [], 8: [] }
const ANSWER = { match: [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']], sorting: { cats: ['x', 'y', 'z'], placement: { a: 'x', b: 'y', c: 'z', d: 'x', e: 'y' } }, order: ['a', 'b', 'c', 'd'], spell: '等她来' }
const FAIL = { match: '这两样对不上。', sorting: '有一件放错了边。', order: '有一处接不上。', spell: '再听一遍。' }
const SENT = { choice: { optionId: 'a' }, image: { optionId: 'a' }, story: { path: ['a'] }, match: { pairs: ANSWER.match }, sorting: { placement: ANSWER.sorting.placement }, order: { order: ANSWER.order }, spell: { text: ANSWER.spell } }
const MSG = { DR_FULL: [409, '已经是满的'], DR_BAG_FULL: [409, '背包满了，先用掉或丢掉一件'], DR_BAD_REQUEST: [400, '参数不对'], DR_POINTS: [400, '点数加起来不对'], DR_NOT_YOURS: [404, '找不到这一局'], DR_OFF: [409, '这个主题不掷骰'], DR_ORDER: [409, '还没到这一步'], DR_ZERO: [409, '先恢复一下'], DR_NO_STA: [409, '没有体力可以再掷了'], DR_TOO_SOON: [409, '再弹一会儿'], DR_NO_LUCK: [409, '幸运不够'], DR_SETTLED: [409, '已经定了'], DR_ENDED: [409, '这一局已经结束'], DR_CONFLICT: [409, '刚刚有别的操作，再看一眼'], DR_LOGIN: [401, '请先登录'], DR_NEED_UPDATE: [409, '请更新小程序'], DR_WAIT: [409, '歇一会儿再来'] }
const games = new Map(); let nextId = 9000001, dice = [], fail = null, slow = 0, off = false, serial = 0
const d20 = () => dice.length ? dice.shift() : 1 + require('crypto').randomInt(20)
const fill = (v, pet) => JSON.parse(JSON.stringify(v).split('{pet}').join(NAME[pet] || NAME.peng))
const key = p => p.user + '|' + p.topicId
const game = p => { const k = key(p); if (!games.has(k)) games.set(k, { r: R.create(Object.assign({ sideHints: HINTS.length }, p.topicId === '9' ? PET : p.topicId === '3' ? ODDS : p.topicId === '7' ? LOSE : {}), p.topicId === '4' ? 4 : 8), id: null, ver: 0, hints: new Set(), kinds: {}, sent: {}, plain: p.topicId === '6', sample: '', pick: '', at: null }); return games.get(k) }

function full(g, peek) {
  if (g.sample) return SAMPLES[g.sample]
  const r = g.r, v = R.view(r), pet = v.pet || (R.PETS.includes(peek) ? peek : 'peng'), die = (kind, d) => d ? Object.assign({ kind }, d) : null, won = d => !!(d && d.final && d.ok)
  const out = {
    v: 1, enabled: true, sessionId: g.id, stateVersion: g.ver, pet: v.pet, phase: v.phase, canRoll: v.canRoll, road: Object.assign({}, v.road, { nodeId: String(9000 + (v.road.now || r.done[r.done.length - 1])), chapterId: String(700 + Math.ceil((v.road.now || r.done[r.done.length - 1]) / 2)) }), answers: r.done.map(n => ({ stop: n, nodeId: String(9000 + n), kind: g.kinds[n] || null, payload: g.sent[n] || null })), stat: v.stat, caps: R.CAP, zero: v.zero, heals: v.heals,
    healTo: { hp: r.cfg.heal.hp, sta: r.cfg.heal.sta, hits: 3, ball: BALL }, need: { start: r.cfg.startNeed, mid: r.cfg.midNeed, end: r.cfg.endNeed }, place: { afterStop: r.cfg.afterStop, afterLine: 1, afterChapter: '', afterKey: '', quiet: r.cfg.quietStops, noBall: [] },
    start: die('start', v.start), suggest: v.phase === 'POINTS' ? R.suggest(v.start.base) : null, mid: die('mid', v.mid), end: die('end', v.end), deeds: v.deeds, made: v.made, gifts: v.gifts,
    items: v.items, passes: v.passes, swaps: v.swaps, touched: v.touched, next: v.next, canTouch: v.canTouch, judge: v.judge, judges: v.judges, words: r.done.filter(n => g.kinds[n] === 'order').map(n => ({ stop: n, text: '灯' })), log: v.log.map(l => Object.assign({}, l, { text: R.LOGTEXT(l, NAME[pet], '第 ' + l.stop + ' 站') })), tally: v.tally, misses: v.misses, say: T.say,
    hasClue: r.cfg.hasClue !== false, clue: won(v.start) || won(v.mid) ? T.clue : null, miss: v.mid && v.mid.final && !v.mid.ok ? T.miss : null,
    side: v.side ? { title: T.side.title, lines: T.side.lines, tries: v.side.tries, done: v.side.done, hints: HINTS.slice(0, v.side.hints), hintLeft: HINTS.length - v.side.hints, question: { kind: 'story', kit: 'branch', config: { enabled: true, steps: [{ id: 's1', title: T.side.title, body: T.side.q, terminal: false, options: T.side.options }] } }, reply: v.side.done ? T.side.reply : null, gift: v.side.done ? T.side.gift : null } : null,
    ending: v.good === null ? null : v.good ? { version: 'whole', endingId: 'e1', replace: false, lines: T.win } : g.plain ? { version: 'plain', endingId: 'e1', replace: false, lines: [] } : { version: 'regret', endingId: 'e1', replace: true, lines: T.bad },
    echo: [...(g.pick ? [{ stop: 0, text: T.side.options.find(o => o.id === g.pick).label, after: [T.side.reply] }] : []), ...(r.over ? [{ stop: r.done[r.done.length - 1], text: T.echo, after: ['你把门虚掩着，灯没有关。'] }] : [])],
    card: v.good === null ? null : g.card
  }
  if (v.leg !== undefined) out.leg = v.leg
  if (r.cfg.sayEndIf && v.mid && v.mid.final) out.say = Object.assign({}, T.say, { end: v.canRoll === 'end' || v.end ? r.cfg.sayEndIf[v.mid.ok ? 'ok' : 'no'] : '' })
  if (v.ahead) out.ahead = v.ahead
  return fill(out, pet)
}
const num = v => /^-?\d+$/.test(String(v)) ? +v : NaN
/** 弹满六十下的球：一场补一点，没归零也能补；离这场能开始的那一刻不到 wait 秒不收 */
const BALL = { hits: 60, n: 1, wait: 12 }
function ball(g, r, o, still) {
  const bad = (code) => { throw Object.assign(new Error(), { code }) }
  if (o.what !== 'hp' && o.what !== 'sta') bad('DR_BAD_REQUEST'); if (!r.points) bad('DR_ORDER'); if (o.seq < r.heals[o.what]) return; if (o.seq > r.heals[o.what]) bad('DR_BAD_REQUEST')
  if (r.stat[o.what] >= { hp: 5, sta: 10 }[o.what]) bad('DR_ORDER'); if (still && r.stat[o.what] > 0) bad('DR_ORDER'); if (!still && g.ballAt && Date.now() - g.ballAt < BALL.wait * 1000) bad('DR_TOO_SOON')
  r.stat[o.what] += 1; r.heals[o.what] += 1
}
/** 一个动作：在副本上走，成功才换上去；没变化就不加版本号 */
function act(g, op, p) {
  const o = { op }
  if (op === 'start') o.pet = p.pet
  if (op === 'points') ['hp', 'sta', 'luck'].forEach(k => { o[k] = num(p[k]) })
  if (['roll', 'reroll', 'accept', 'nudge'].includes(op)) o.at = p.at
  if (op === 'reroll') o.seq = p.seq === undefined ? 0 : num(p.seq)
  if (op === 'nudge') o.seq = num(p.seq)
  if ((op === 'nudge' || op === 'accept') && p.rerolls !== undefined) {
    const seen = num(p.rerolls)
    if (!Number.isSafeInteger(seen) || seen < 0) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' })
    if (seen !== ((g.r[o.at] || {}).rerolls || 0)) throw Object.assign(new Error(), { code: 'DR_CONFLICT' })
  }
  if (op === 'touch' || op === 'take') o.stop = num(p.stop)
  if (op === 'heal') { o.what = p.what; o.seq = num(p.seq) }
  if (op === 'deed') { o.stop = num(p.stop); o.hint = g.hints.has(o.stop) }
  if (op === 'side') {
    let c = {}; try { c = JSON.parse(p.payload || '{}') } catch (_) { throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' }) }
    o.seq = num(p.seq); o.kind = 'story'; o.right = true
    const id = [c.optionId, c.choice, c.option, c.id, Array.isArray(c.path) ? c.path[c.path.length - 1] : ''].find(x => T.side.options.some(q => q.id === (x && x.optionId || x)))
    o._pick = id && id.optionId || id
    if (o._pick) Object.assign(o, { step: 's1', option: o._pick }, p.topicId === '3' ? PICKED[o._pick] : {})
    if (!o._pick && !(g.r.side && g.r.side.done)) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' })
  }
  if (op === 'item') { o.do = p.do; o.stop = num(p.stop); if (p.from) o.from = p.from }
  if (op === 'ask') { o.stop = num(p.stop); o.i = num(p.i) }
  if (op === 'hint') { o.stop = num(p.stop); o.seq = num(p.seq); o.hint = g.hints.has(o.stop) }
  if (op === 'story') { const many = v => String(v || '').split(',').filter(Boolean), map = v => Object.fromEntries(many(v).map(x => x.split(':')).map(([k, n]) => [k, num(n)])); Object.assign(o, { tags: many(p.tags), gone: many(p.gone), vars: map(p.vars), held: map(p.held) }) }
  if (op === 'look') { o.stop = num(p.stop); g.hints.delete(o.stop) }
  if (op === 'check') { let c = {}; try { c = JSON.parse(p.payload || '{}') } catch (_) { throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' }) }
    const kind = c.pair ? 'match' : c.rows ? 'sorting' : c.text !== undefined ? 'spell' : 'order'; Object.assign(o, c, { stop: num(p.stop), seq: num(p.seq), kind, fail: String(p.fail) !== '0' ? FAIL[kind] : '', word: kind === 'order' ? '末班船' : '', answer: ANSWER[kind] }) }
  if (['heal', 'reroll', 'nudge', 'side', 'hint', 'check'].includes(op)) if (Number.isNaN(o.seq)) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' })
  if (op === 'stop' || op === 'wrong') { o.stop = p.stop ? num(p.stop) : g.r.now; o.kind = p.kind || 'choice'; o.clean = p.clean === '1' || p.clean === 'true'; o.skip = p.skip === '1' || p.skip === 'true'
    if (op === 'stop' && p.topicId === '5') {
      if (o.stop !== g.r.now && !g.r.done.includes(o.stop)) throw Object.assign(new Error(), { code: 'DR_ORDER' })
      const to = FORK[o.stop]; if (p.to && !to.includes(num(p.to))) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' })
      if (to.length) o.next = p.to ? num(p.to) : to[0]; else o.over = true
    }
    if (!(o.stop >= 1 && o.stop <= g.r.stops)) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' }) }
  const was = JSON.stringify(g.r), next = JSON.parse(was); if (op === 'heal' && (p.ball === '1' || p.ball === '2')) ball(g, next, o, p.ball === '2'); else R.step(next, o, d20)
  if (op === 'reroll' && p.seq === undefined) R.step(next, { op: 'accept', at: p.at }, d20)
  if (JSON.stringify(next) === was) return
  if (JSON.stringify(next.heals) !== JSON.stringify(g.r.heals) || ['hp', 'sta'].some(k => next.stat && next.stat[k] === 0 && g.r.stat[k] !== 0)) g.ballAt = Date.now()
  g.r = next; g.ver++; g.sample = ''
  if (op === 'stop') { g.kinds[o.stop] = o.kind; if (!o.skip) try { g.sent[o.stop] = p.payload ? JSON.parse(p.payload) : SENT[o.kind] || null } catch (_) { g.sent[o.stop] = null } }
  if (!g.id) g.id = String(nextId++)
  if (op === 'side' && next.side.done && !g.pick) g.pick = o._pick
  if (next.end && next.end.final && !g.card) g.card = { serial: String(++serial).padStart(6, '0'), completedAt: new Date(Date.now() + 288e5).toISOString().slice(0, 16).replace('T', ' ') }
}
function dev(op, p) {
  const g = game(p)
  switch (op) {
    case 'reset': games.delete(key(p)); return full(game(p), p.pet)
    case 'dice': { const a = String(p.n || '').split(',').filter(Boolean).map(num); if (a.some(n => !(n >= 1 && n <= 20))) return { error: '每个数 1～20' }; dice = a; return { next: dice } }
    case 'hint': p.on === '0' ? g.hints.delete(num(p.stop)) : g.hints.add(num(p.stop)); return { hints: [...g.hints] }
    case 'sample': if (p.name === undefined) return Object.keys(SAMPLES); if (p.name && !SAMPLES[p.name]) return { error: '没有这个样例' }; g.sample = p.name; return full(g)
    case 'fail': fail = p.code ? { code: p.code, times: num(p.times || '1') } : null; return { fail }
    case 'slow': slow = Math.max(0, num(p.ms || '0') || 0); return { slow }
    case 'off': off = p.on !== '0'; return { off }
    case 'stop': case 'wrong': case 'look': act(g, op, p); return full(g)
    case 'story': act(g, op, p); return { story: g.r.story }
  }
  return { error: '没有这个' }
}
/** topicId=0 是没有掷骰的主题：只有逐项判。limit=3 时错三次就结束 */
const plains = new Map()
function plain(p) {
  const k = p.user + '|' + p.nodeId; if (!plains.has(k)) plains.set(k, { judges: {}, tries: 0, limit: num(p.limit || '0') || 0, over: false, hit: false, missed: false }); return plains.get(k)
}
function plainAct(p) {
  let c = {}; try { c = JSON.parse(p.payload || '{}') } catch (_) { throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' }) }
  const kind = c.pair ? 'match' : c.rows ? 'sorting' : c.text !== undefined ? 'spell' : 'order', seq = num(p.seq)
  if (!p.nodeId || Number.isNaN(seq)) throw Object.assign(new Error(), { code: 'DR_BAD_REQUEST' })
  const s = plain(p); R.plainCheck(s, Object.assign({}, c, { nodeId: String(p.nodeId), seq, kind, fail: String(p.fail) !== '0' ? FAIL[kind] : '', word: kind === 'order' && String(p.word) !== '0' ? '末班船' : '', wait: num(p.wait || '0'), answer: ANSWER[kind] })); return s
}
const no = (c, data) => { const m = MSG[c] || [500, '出错了']; return Object.assign({ code: m[0], msg: m[1], errorCode: c }, data ? { data } : {}) }
/** 一次请求 → 一份回应。{drop:true} 是断网，{miss:true} 是没这个地址 */
function route(method, path, p) {
  try {
    let m = path.match(/^\/dev\/(\w+)$/); if (m) return { code: 200, data: dev(m[1], p) }
    m = path.match(/\/api\/play\/check\/run\/(\w+)$/); if (!m) return { miss: true }
    const op = m[1], g = game(p), yes = data => ({ code: 200, msg: 'ok', data })
    if ((op === 'state') !== (method === 'GET')) return no('DR_BAD_REQUEST')
    if (p.topicId === '0' && op === 'check') return yes(R.plainView(plainAct(p)))
    if (p.topicId === '0' && op === 'state' && p.nodeId && Object.keys(plain(p).judges).length) return yes(R.plainView(plain(p)))
    if (p.topicId === '0' || (off && full(g).phase !== 'DONE')) return op === 'state' ? yes({ v: 1, enabled: false }) : no('DR_OFF')
    if (p.sessionId && ![g.id, full(g).sessionId].includes(String(p.sessionId))) return no('DR_NOT_YOURS')
    if (op === 'state') return yes(full(g, p.pet))
    if (!['start', 'points', 'roll', 'reroll', 'nudge', 'accept', 'heal', 'deed', 'touch', 'take', 'side', 'check', 'hint', 'item', 'ask'].includes(op)) return no('DR_BAD_REQUEST')
    const f = fail && fail.times-- > 0 ? fail.code : ''; if (fail && fail.times <= 0) fail = null
    if (f === 'DROP') return { drop: true }
    if (f && f !== 'LOST') return no(f)
    act(g, op, p); return f === 'LOST' ? { drop: true } : yes(full(g))
  } catch (e) { if (MSG[e.code]) return no(e.code, e.code === 'DR_WAIT' ? { wait: Number(p.wait) || 0 } : undefined); console.error(e); return no('') }
}
/** 不开端口直接用（检查脚本）：call('甲', 'POST', '/api/play/check/run/start', {topicId: 1, pet: 'peng'}) */
const call = (user, method, path, params) => route(method, path, Object.assign({}, params, { user: String(user || 'me'), topicId: String((params && params.topicId) || (params && params.topicId === 0 ? 0 : 1)) }))
const server = http.createServer((q, s) => {
  let body = ''; q.on('data', d => { body += d; if (body.length > 1e6) q.destroy() }).on('end', () => setTimeout(() => {
    const send = (o, h) => { if (s.destroyed) return; s.writeHead(200, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, h)); s.end(JSON.stringify(o)) }
    if (q.method === 'OPTIONS') return send({})
    const u = new URL(q.url, 'http://x'), p = Object.fromEntries(u.searchParams)
    if (body) { if (/json/.test(q.headers['content-type'] || '')) { try { Object.assign(p, JSON.parse(body)) } catch (_) { return send(no('DR_BAD_REQUEST')) } } else Object.assign(p, Object.fromEntries(new URLSearchParams(body))) }
    p.user = String(q.headers['x-mock-user'] || p.user || 'me'); p.topicId = String(p.topicId || '1')
    const a = route(q.method, u.pathname, p)
    if (a.drop) return q.socket.destroy()
    if (a.miss) { s.writeHead(404); return s.end('{"code":404,"msg":"假服务器只有 /api/play/check/run/* 和 /dev/*"}') }
    send(a)
  }, slow))
})
if (require.main === module) server.listen(PORT, '127.0.0.1', () => console.log('假服务器 http://127.0.0.1:' + server.address().port))
module.exports = { server, call }
