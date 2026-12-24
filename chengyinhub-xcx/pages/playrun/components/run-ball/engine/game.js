'use strict'
/* 一场归零：撞满 → 交给服务器 → 回执到了才算恢复 → 完。不碰 wx，没有定时器，时间全靠 tick(毫秒)。
   play 在撞 / wait 撞满了，等回执 / retry 没等到，点一下再交 / cheer 恢复了 / bye 淡出 / over 完 / home 按了返回，球缩回去
   撞满只是演出，恢复几颗由服务器说了算；同一场永远是同一个 seq，重复交不会多补。 */
const F = require('./fields.js')
const { createSim } = require('./sim.js')
const { createHand } = require('./sense.js')
const { talkAt, petAt } = require('./layout.js')
const { createNudge } = require('../../../core/nudge.js')
const { fakeClock } = require('../../../core/clock.js')
const { home, BACK } = require('../../run-duel/engine/ease.js')
const { hpLine } = require('../../../core/hp.js')
const WAIT = 8000, LEAN = 1000 / 30
const SAY = {
  hp: ['没{hp}了。摇一摇，撞回来！', '活过来了！'], sta: ['走不动了。摇一摇，撞回来！', '有劲了，走！'], all: ['没{hp}了，也走不动了。\n摇一摇，撞回来！', '活过来了，走！'],
  hand: '按住屏幕，来回晃！', retry: '没连上，点一下球！',
}

/** emit(kind, data)：act {type,payload} / feel 名字 / say {text, at} 气泡，null 收起 / cue {who,do,args}/ lean {x,y} 整屏跟着手挪到哪（设计像素）/ have {hp, sta} 顶上亮了几颗 / count 还差几下 / bye 淡出，字回来 / done */
function createGame({ job, lay, reduced, seed, emit, kept, name }) {
  const sim = createSim({ lay, hits: job.hits, seed, on }), T = sim.T, hand = createHand(sim.push), words = SAY[job.what].map((t) => hpLine(t, name))
  const slots = lay.slots.map((q) => ({ on: q.on })), later = []
  let now = 0, ph = 'play', since = 0, ver = job.version, ok = false, sensor = false, told = false, shown = 0, hideAt = 0, nudge = null, owed = false, last = null
  let asked = 0, failed = false, leanAt = -1e9, lean = [0, 0]
  const clock = fakeClock()   // 这一局自己的钟：tick 多少走多少，切后台就停
  const say = (t, ms) => { hideAt = now + (ms || 1900 + t.length * 120); emit('say', { text: t, at: talkAt(lay, t) }) }
  const hush = () => { hideAt = 0; emit('say', null) }
  const pet = (d, ...args) => { emit('cue', { who: 'pet', do: d, args }) }
  const at = (ms, fn) => later.push([now + ms, fn])
  const left = () => T.reduce((a, q) => a + (job.hits - q.n), 0)
  const go = (p) => { ph = p; since = now }

  /** 该动什么：球自己朝空心撞一下，五秒没动再来，最多两次，碰过就再也不出。减弱动态也一样：网页那时只去掉抖，球照样玩 */
  function show() {
    let gone = false
    nudge = createNudge({ clock, play: (p) => { if (!p) gone = false; else if (!gone) { gone = true; owed = shown++ < 2 } } })
    nudge.start()
  }
  /* 上次按返回时撞到哪了，接着撞 */
  if (kept) {
    T.forEach((q, i) => { q.n = Math.max(0, Math.min(job.hits, Math.floor(kept[i]) || 0)); q.u = q.n / job.hits; if (q.n < job.hits) return; q.full = q.gone = 1; q.slot = lay.slots.findIndex((o, j) => o.k === q.k && !slots[j].on); if (q.slot >= 0) slots[q.slot].on = true })
    if (!left()) { sim.over = true; ph = 'full' }
  }
  let from = null
  pet('act', 'talk', 1700); at(500, () => ph === 'play' && say(words[0]))
  // 掉下来自己就撞上了，那一下就是示范：从那时起数五秒。没撞上，球再自己撞一次
  at(1100, () => { if (ph !== 'play' || sim.over) return; show(); if (T.some((q) => q.n)) { shown = 1; nudge.touch() } if (sim.moved) nudge.done() })

  /** 顶上每样亮了几颗，变了才说 */
  const have = () => slots.reduce((n, o, i) => { const k = lay.slots[i].k; n[k] = (n[k] || 0) + (o.on ? 1 : 0); return n }, {})
  function fill(i) { slots[T[i].slot].on = true; emit('have', have()); emit('feel', 'gain') }
  function on(kind, d) {
    if (kind === 'wall') { if (d.v > 420) emit('feel', 'wall') }
    else if (kind === 'hit') { emit('feel', d.full ? 'heal' : 'hit'); emit('count', left()) }
    else if (kind === 'kick') { emit('feel', 'kick'); pet('act', 'poke', 700); pet('hop', 1) }
    else if (kind === 'touch') { owed = false; if (nudge) nudge.done() }
    else if (kind === 'over') ask()
    else if (kind === 'gone') fill(d.i)
    else if (kind === 'full') submit()
  }
  /** 撞够了就交，不等心飞上去：回执多半在路上那 0.7 秒里就到了，最后一颗落位时当场「活过来了」，和网页同一下 */
  function ask() { if (nudge) nudge.done(); asked = now || 1; failed = false; emit('act', { type: 'heal', payload: { what: job.what, seq: job.seq } }) }
  /** 都飞上去了，或者点了再交一次 */
  function submit() {
    if (!asked) ask()
    if (ph !== 'play' && ph !== 'retry') return   // 交的时候当场就有了结果
    if (ok) return win()
    go('wait'); since = asked; hush(); if (failed) lost()
  }
  function lost() {
    if (asked && (ph === 'play' || ph === 'retry')) { failed = true; return }
    if (ph !== 'wait') return
    go('retry'); asked = 0; hand.drop(); emit('act', { type: 'refresh', payload: {} }); pet('act', 'sniff', 1600); say(SAY.retry, 6e5)
  }
  function win() {
    go('cheer'); if (nudge) nudge.done()
    T.forEach((q) => { q.gone = q.gone || now })
    // 最后亮几颗只看服务器给的数
    const n = {}; lay.slots.forEach((q, i) => { const o = slots[i], k = (n[q.k] = (n[q.k] || 0) + 1), v = k <= Number(last[q.k]); o.on = v }); emit('have', have())
    emit('count', 0)
    pet('act', 'cheer', 1800); say(words[1])
  }
  /** 按住晃时整屏跟着手挪：一秒最多 30 次，挪不到半像素不说；松手、收场就回到原位。减弱动态不挪 */
  function follow() {
    const O = hand.O, end = ph === 'bye' || ph === 'over', rest = end || (!hand.on && Math.abs(O[0]) + Math.abs(O[1]) <= 0.2), x = rest ? 0 : O[0], y = rest ? 0 : O[1], far = Math.hypot(x - lean[0], y - lean[1])
    if (reduced || now - leanAt < LEAN || !(far >= 0.5 || (rest && far))) return
    leanAt = now; lean = [x, y]; emit('lean', { x, y })
  }

  return {
    sim, hand, slots, have,
    /** 撞到哪了：每颗几下 */
    get hits() { return T.map((q) => q.n) },
    /** 上次就撞满了、还没恢复：直接交 */
    begin() { if (ph === 'full') { ph = 'play'; submit() } },
    /** 按了返回：都停下，球原路缩回掉下来的地方；away 为假就原地缩没 */
    quit(away) { if (nudge) nudge.free(); nudge = null; later.length = 0; hideAt = 0; hand.drop(); go('home'); const b = sim.b; from = { x: b.x, y: b.y, dx: away ? lay.start.x - b.x : 0, dy: away ? lay.start.y - b.y : 0 }; b.vx = b.vy = b.sq = 0; sim.trail.length = sim.rings.length = 0 },
    get phase() { return ph }, get now() { return now }, get left() { return left() },
    /** 服务器的一局状态来了，来几次都行。更旧的、别的局的不认 */
    receipt(run) {
      if (ph === 'home' || !run || F.session(run) !== job.session || F.version(run) < ver) return
      ver = F.version(run); if (ok || !F.healed(job, run)) return
      ok = true; last = run.stat || {}; if (ph === 'over' || ph === 'bye' || ph === 'cheer') return
      if (ph === 'play' && asked) return   // 心还在往上飞，等它落位
      win()   // 撞到一半别的手机已经补好了，也直接收场
    },
    /** 页面知道请求没成（断网、409）就叫一声，不用等满 8 秒 */
    fail: lost,
    /** 画布起不来：不让人卡在这儿，直接去恢复 */
    giveUp() { if (ph === 'play') { T.forEach((q) => { q.n = job.hits; q.u = 1; q.full = q.gone = 1 }); sim.over = true; submit() } },
    /** 宠物站定了，或者走开了 */
    pet(box) { Object.assign(lay.pet, petAt(box, lay.k, lay.w, lay.h)); sim.place(lay.pet) },
    /** 服务器最后给的数 */
    get stat() { return last },
    free() { if (nudge) nudge.free(); clock.free() },
    /** 按下去当场就有样子：手指底下荡开一圈；等服务器的时候再点也是这一圈，不重复交 */
    down(x, y, t) { if (ph === 'retry') { emit('feel', 'press'); return } if (ph !== 'home') sim.rings.push({ x, y, t: 0, v: 0.12 }); hand.down(x, y, t) },
    move(x, y, t) {
      if (ph === 'retry') return
      if (hand.move(x, y, t)) { if (!sim.moved) hush(); sim.moved = true }
      if (hand.on) sim.touch()
    },
    up() {
      if (ph === 'retry') { hush(); return submit() }
      const p = hand.up(); if (!p) return
      const b = sim.b, d = Math.hypot(p[0] - b.x, p[1] - b.y) || 1
      sim.push((p[0] - b.x) / d * 560, (p[1] - b.y) / d * 560 - 120); sim.moved = true; emit('feel', 'press')
    },
    cancel() { hand.up() },
    /** 手机感应：v = createShake 的结果 */
    shake(v) {
      if (!v || ph === 'retry') return
      if (v.m > 1.5) sensor = true
      if (v.x || v.y) sim.push(v.x, v.y)
      if (v.m > 9) sim.moved = true
    },
    tilt(v) { sim.tilt(v) },
    tick(ms) {
      const d = Math.max(0, Math.min(80, Number(ms) || 0)); now += d; clock.adv(d)
      if (ph === 'home') { const e = reduced ? 0 : home((now - since) / BACK); sim.b.x = from.x + from.dx * e; sim.b.y = from.y + from.dy * e; from.s = 1 - e; return }
      if (hideAt && now >= hideAt) { hideAt = 0; emit('say', null) }
      for (let i = 0; i < later.length; i++) if (later[i][0] <= now) { const f = later.splice(i--, 1)[0][1]; f() }
      if (ph === 'retry') { const b = sim.b, x = lay.w / 2, y = lay.Y0 + (lay.Y1 - lay.Y0) * 0.36, k = Math.hypot(x - b.x, y - b.y) < 0.5 ? 1 : 1 - Math.exp(-d / 50); b.x += (x - b.x) * k; b.y += (y - b.y) * k; b.vx = b.vy = 0; b.sq = 0; sim.trail.length = 0; sim.rings.length = 0 }
      else if (ph !== 'bye' && ph !== 'over') {   // 收场时球停在原地淡掉
        // 示范到点了，球却正被踢着：等它空下来马上补，不丢掉这一次；补完重新数五秒
        if (owed && ph === 'play') { if (sim.demo()) { if (owed === 'late') nudge.touch(); owed = false } else owed = 'late' }
        sim.advance(d); hand.tick(d / 1000)
        if (ph === 'play' && !told && !sim.moved && !sensor && now > 4600) { told = true; say(SAY.hand); pet('act', 'talk', 1200) }
      }
      if (ph === 'wait' && now - since > WAIT) lost()
      if (ph === 'cheer' && now - since > (reduced ? 700 : 1500)) { go('bye'); emit('bye') }
      if (ph === 'bye' && now - since > 400) { go('over'); emit('done') }
      follow()
    },
    view() {
      return { T, b: sim.b, trail: sim.trail, rings: sim.rings, now: sim.now, call: ph === 'retry' ? now - since : null, wait: asked && !ok && !reduced && (ph === 'play' || ph === 'wait') ? now - asked : 0, size: ph === 'home' && from.s != null ? from.s : 1 }
    },
  }
}
module.exports = { createGame, SAY, WAIT }
