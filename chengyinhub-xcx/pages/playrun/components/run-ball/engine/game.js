'use strict'
/* 一场归零：撞满 → 交给服务器 → 回执到了才算恢复 → 完。不碰 wx，没有定时器，时间全靠 tick(毫秒)。
   play 在撞 / wait 撞满了，等回执 / retry 没等到，点一下再交 / cheer 恢复了 / bye 淡出 / over 完
   撞满只是演出，恢复几颗由服务器说了算；同一场永远是同一个 seq，重复交不会多补。 */
const F = require('./fields.js')
const { createSim } = require('./sim.js')
const { createHand } = require('./sense.js')
const { talkAt, petAt } = require('./layout.js')
const { createNudge } = require('../../../core/nudge.js')
const { fakeClock } = require('../../../core/clock.js')
const WAIT = 8000
// 撞上那一下整屏抖：第几格挪 at × (x, y) 像素，五格匀着走完 ms 毫秒（原型 ball.js score）。index.wxss 的 rb-a、rb-b 是同一组数
const SHAKE = { ms: 220, x: 5, y: 3, at: [0, 1, -0.7, 0.35, 0] }
const SAY = {
  hp: ['没心了。摇一摇，撞回来！', '活过来了！'], sta: ['走不动了。摇一摇，撞回来！', '有劲了，走！'], all: ['没心了，也走不动了。\n摇一摇，撞回来！', '活过来了，走！'],
  hand: '按住屏幕，来回晃！', tap: '点一下，撞回来！', retry: '没连上，点一下球！',
}

/** emit(kind, data)：act {type,payload} / feel 名字 / say {text, at} 气泡，null 收起 / cue {who,do,args} / hit（整屏抖一下）/ count 还差几下 / bye 淡出 / done */
function createGame({ job, lay, reduced, seed, emit }) {
  const sim = createSim({ lay, hits: job.hits, seed, on }), T = sim.T, hand = createHand(sim.push), words = SAY[job.what]
  const slots = lay.slots.map((q) => ({ on: q.on, pop: null })), later = []
  let now = 0, ph = 'play', since = 0, ver = job.version, ok = false, sensor = false, told = false, quiet = 0, swayAt = -1e9, shook = -1e9, blind = false, hushAt = 0, hideAt = 0, hint = false, nudge = null, owed = false, last = null
  const clock = fakeClock()   // 这一局自己的钟：tick 多少走多少，切后台就停
  const say = (t, ms) => { const n = ms || 1900 + t.length * 120; hushAt = now + n + 300; sim.zone = talkAt(lay, t); hideAt = now + n; emit('say', { text: t, at: sim.zone }) }
  const hush = () => { sim.zone = null; hideAt = 0; emit('say', null) }
  const pet = (d, ...args) => { emit('cue', { who: 'pet', do: d, args }) }
  const at = (ms, fn) => later.push([now + ms, fn])
  const left = () => T.reduce((a, q) => a + (job.hits - q.n), 0)
  const go = (p) => { ph = p; since = now }

  /** 该动什么：球自己朝空心撞一下，五秒没动再来；减弱动态是空心外面一圈。每撞完一下算新的一步 */
  function show() {
    if (nudge) nudge.free()
    let gone = false; owed = false
    nudge = createNudge({ clock, reduced: !!reduced, play: (p) => { if (!p) gone = false; else if (!gone) gone = owed = true }, still: (v) => { hint = v } })
    nudge.start()
  }
  /** 减弱动态：球搁在下一颗空心旁边，不挡气泡 */
  function perch(q) {
    const r = lay.s * 9 + lay.R + 8, b = sim.b, z = sim.zone
    const ok = ([x, y]) => x > lay.X0 + lay.R && x < lay.X1 - lay.R && !(z && x > z.l - lay.R && x < z.r + lay.R && y > z.t - lay.R && y < z.b + lay.R)
    const p = [[q.x, q.y - r], [q.x - r, q.y], [q.x + r, q.y]].find(ok) || [q.x, q.y - r]; b.x = p[0]; b.y = p[1]
  }

  if (reduced) { perch(T[0]); sim.b.vx = 0; show(); T.forEach((q) => { q.born = -1e9 }) }
  pet('act', 'talk', 1700); at(reduced ? 0 : 500, () => ph === 'play' && say(words[0]))
  // 掉下来自己就撞上了，那一下就是示范：从那时起数五秒。没撞上，球再自己撞一次
  if (!reduced) at(1100, () => { if (ph !== 'play') return; show(); if (T.some((q) => q.n)) nudge.touch() })

  function fill(i) { const o = slots[T[i].slot]; o.on = true; o.pop = reduced ? null : 0; emit('feel', 'gain') }
  function on(kind, d) {
    if (kind === 'wall') { if (d.v > 420) emit('feel', 'wall') }
    else if (kind === 'hit') { emit('feel', d.full ? 'heal' : 'hit'); emit('hit'); emit('count', left()) }
    else if (kind === 'kick') { emit('feel', 'kick'); pet('act', 'poke', 700); pet('hop', 1) }
    else if (kind === 'touch') { owed = false; if (nudge) nudge.touch() }
    else if (kind === 'demo') { if (!sensor) swayAt = now; if (told && !sensor && now > 9000) say(SAY.hand) }
    else if (kind === 'gone') fill(d.i)
    else if (kind === 'full') submit()
  }
  function submit() {
    if (nudge) nudge.done()
    if (ok) return win()
    go('wait'); hush(); emit('act', { type: 'heal', payload: { what: job.what, seq: job.seq } })
  }
  function lost() { if (ph !== 'wait') return; go('retry'); hand.drop(); emit('act', { type: 'refresh', payload: {} }); pet('act', 'sniff', 1600); say(SAY.retry, 6e5) }
  function win() {
    go('cheer'); if (nudge) nudge.done()
    T.forEach((q) => { q.gone = q.gone || now })
    // 最后亮几颗只看服务器给的数
    const n = {}; lay.slots.forEach((q, i) => { const o = slots[i], k = (n[q.k] = (n[q.k] || 0) + 1), v = k <= Number(last[q.k]); if (v && !o.on && !reduced) o.pop = 0; o.on = v })
    emit('count', 0)
    pet('act', 'cheer', 1800); say(words[1])
  }
  /** 减弱动态：没有物理，一步一下，该撞几下还是几下 */
  function stepOnce(n) {
    const i = T.findIndex((q) => q.n < job.hits); if (i < 0) return
    const q = T[i]; q.n = Math.min(job.hits, q.n + n); q.u = q.n / job.hits; quiet = 0
    const full = q.n >= job.hits; emit('feel', full ? 'heal' : 'hit'); emit('count', left())
    if (full) { q.full = q.gone = now || 1; fill(i) }
    const nx = T.find((x) => x.n < job.hits); if (nx) { perch(nx); show() } else submit()
  }

  return {
    sim, hand, slots,
    get phase() { return ph }, get now() { return now }, get left() { return left() },
    /** 服务器的一局状态来了，来几次都行。更旧的、别的局的不认 */
    receipt(run) {
      if (!run || F.session(run) !== job.session || F.version(run) < ver) return
      ver = F.version(run); if (ok || !F.healed(job, run)) return
      ok = true; last = run.stat || {}; if (ph === 'over' || ph === 'bye' || ph === 'cheer') return
      win()   // 撞到一半别的手机已经补好了，也直接收场
    },
    /** 页面知道请求没成（断网、409）就叫一声，不用等满 8 秒 */
    fail: lost,
    /** 画布起不来：不让人卡在这儿，直接去恢复 */
    giveUp() { if (ph === 'play') { T.forEach((q, i) => { if (!q.gone) { q.n = job.hits; q.u = 1; q.full = q.gone = 1; slots[q.slot].on = true } }); submit() } },
    /** 宠物站定了，或者走开了 */
    pet(box) { Object.assign(lay.pet, petAt(box, lay.k, lay.w, lay.h)); sim.place(lay.pet) },
    /** 手机不给感应：早点说用手指 */
    blind() { blind = true },
    /** 服务器最后给的数 */
    get stat() { return last },
    free() { if (nudge) nudge.free(); clock.free() },
    down(x, y, t) { if (ph === 'play' && !reduced) hand.down(x, y, t) },
    move(x, y, t) {
      if (ph !== 'play' || reduced) return
      if (hand.move(x, y, t)) { if (!sim.moved) hush(); sim.moved = true }
      if (hand.on) sim.touch()
    },
    up() {
      if (ph === 'retry') { emit('feel', 'press'); hush(); return submit() }
      if (ph !== 'play') { hand.up(); return }
      if (reduced) { emit('feel', 'press'); return stepOnce(1) }
      const p = hand.up(); if (!p) return
      const b = sim.b, d = Math.hypot(p[0] - b.x, p[1] - b.y) || 1
      sim.push((p[0] - b.x) / d * 560, (p[1] - b.y) / d * 560 - 120); sim.moved = true; emit('feel', 'press')
    },
    cancel() { hand.up() },
    /** 手机感应：v = createShake 的结果 */
    shake(v) {
      if (!v || ph !== 'play') return
      if (v.m > 1.5) sensor = true
      if (reduced) { if (v.m > 12 && now - shook > 450) { shook = now; stepOnce(1) } return }
      if (v.x || v.y) sim.push(v.x, v.y)
      if (v.m > 9) sim.moved = true
    },
    tilt(v) { if (!reduced) sim.tilt(v) },
    tick(ms) {
      const d = Math.max(0, Math.min(80, Number(ms) || 0)); now += d; clock.adv(d)
      if (sim.zone && now > hushAt) sim.zone = null
      if (hideAt && now >= hideAt) { hideAt = 0; emit('say', null) }
      for (let i = 0; i < later.length; i++) if (later[i][0] <= now) { const f = later.splice(i--, 1)[0][1]; f() }
      slots.forEach((o) => { if (o.pop != null) o.pop += d })
      if (reduced) { if (ph === 'play' && (quiet += d) > 5000) { pet('act', 'poke', 700); emit('feel', 'kick'); stepOnce(2) } if (ph === 'play' && !told && now > 4600) { told = true; say(SAY.tap) } }
      else if (ph === 'retry') { const b = sim.b, k = 1 - Math.exp(-d / 160); b.x += (lay.w / 2 - b.x) * k; b.y += (lay.Y0 + (lay.Y1 - lay.Y0) * 0.36 - b.y) * k; b.vx = b.vy = 0; b.sq = 0; sim.trail.length = 0; sim.rings.length = 0 }
      else if (ph !== 'over') {
        const u = (now - swayAt) / 1000; if (u < 0.7) hand.sway(Math.sin(u / 0.7 * Math.PI * 4) * 16)
        // 示范到点了，球却正被踢着、或在气泡底下：等它空下来马上补，不丢掉这一次；补完重新数五秒
        if (owed && ph === 'play') { if (sim.demo()) { if (owed === 'late') nudge.touch(); owed = false } else owed = 'late' }
        sim.advance(d); hand.tick(d / 1000)
        if (ph === 'play' && !told && !sim.moved && !sensor && now > (blind ? 2600 : 4600)) { told = true; say(SAY.hand); pet('act', 'talk', 1200) }
      }
      if (ph === 'wait' && now - since > WAIT) lost()
      if (ph === 'cheer' && now - since > (reduced ? 700 : 1500)) { go('bye'); emit('bye') }
      if (ph === 'bye' && now - since > (reduced ? 60 : 400)) { go('over'); emit('done') }
    },
    view() {
      const i = T.findIndex((q) => q.n < job.hits)
      return { T, b: sim.b, trail: sim.trail, rings: sim.rings, now: sim.now, hits: job.hits, off: hand.O, slots, still: !!reduced, hint: ph === 'play' && reduced && hint ? i : -1, call: ph === 'retry' ? now - since : null }
    },
  }
}
module.exports = { createGame, SAY, WAIT, SHAKE }
