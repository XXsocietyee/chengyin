'use strict'
/* 一场归零：摇手机让球碰边，数到 0 → 交给服务器 → 回执到了才算恢复 → 完。不碰 wx，没有定时器，时间全靠 tick(毫秒)。
   play 在数 / fly 数到 0，那颗心飞上去 / wait 等回执 / retry 半分钟都没连上，等人点按钮 / cheer 恢复了 / bye 淡出 / over 完 / home 按了返回，球缩回去
   正常只接收摇动，感应不可用时才允许点按推球。恢复几点由服务器说了算；同一场永远是同一个 seq，重复交不会多补。
   重试和点按都保留进度。 */
const F = require('./fields.js')
const { createBounce } = require('./bounce.js')
const { talkAt, petAt } = require('./layout.js')
const rng = require('../../../core/rng.js')
const { home, BACK } = require('../../run-duel/engine/ease.js')
const { hpLine } = require('../../../core/hp.js')
const WAIT = 8000, AGAIN = [2000, 4000, 8000], TRY = 30000   // 多久算没回；隔多久自己再交；半分钟以内不让人动手
const NUMB = 4500, ASKED = 30000, FLY = 460
const SAY = {
  hp: ['没{hp}了。让球碰边，数到 0！', '活过来了！'], sta: ['走不动了。让球碰边，数到 0！', '有劲了，走！'], all: ['都没了。让球碰边，数到 0！', '活过来了，走！'],
  none: '感觉不到摇，可以点按弹球', denied: '未获授权，可以点按弹球', retry: '没连上，再试一次！',
}

/** emit(kind, data)：act {type,payload} / feel 名字 / say {text, at} 气泡，null 收起 / cue {who,do,args} / have {hp, sta} 顶上显示几点 / count 还差几次 / how 「摇一摇手机」出不出 / wag 那台小手机摇一趟，2.9 秒一趟 / retry 按钮出不出 / bye 淡出，字回来 / done */
function createGame({ job, lay, reduced, seed, emit, kept, name }) {
  const words = SAY[job.what].map((t) => hpLine(t, name)), later = []
  let now = 0, ph = 'play', since = 0, ver = job.version, ok = false, last = null, hideAt = 0, from = null
  let asked = 0, first = 0, tries = 0, numb = false, sensingAt = 0, shook = 0, how = false, wag = false, howAt = 0, buzz = -1e9, pop = 0, big = 0, slow = false
  let tapping = false, tappedAt = -Infinity
  const q0 = talkAt(lay, words[0]), keep = lay.keep.concat({ x: (q0.l + q0.r) / 2, y: (q0.t + q0.b) / 2, w: q0.r - q0.l, h: q0.b - q0.t })
  const sim = createBounce({ box: { X0: lay.X0, X1: lay.X1, Y0: lay.Y0, Y1: lay.Y1, R: lay.R }, start: lay.start, pet: lay.pet, need: job.need, left: kept, keep, rnd: rng((seed >>> 0) || 1), on })
  const say = (t, ms) => { hideAt = now + (ms || 1900 + t.length * 120); emit('say', { text: t, at: talkAt(lay, t) }) }
  const hush = () => { hideAt = 0; emit('say', null) }
  const pet = (d, ...args) => emit('cue', { who: 'pet', do: d, args })
  const at = (ms, fn) => later.push([now + ms, fn]), go = (p) => { ph = p; since = now }
  const feel = (n) => { buzz = now; emit('feel', n) }, swing = (v) => { if (v !== wag) { wag = v; emit('wag', v) } }, tell = (v) => { if (v !== how) { how = v; howAt = now; emit('how', v); if (!v) swing(false) } }
  pet('act', 'talk', 1700); at(500, () => ph === 'play' && !numb && !tapping && say(words[0]))

  function on(kind, d) {
    if (kind === 'wall') { if (d.v > 420) feel('wall') }
    else if (kind === 'bit' && sim.left > 2) feel('hit')
    else if (kind === 'count') { pop = 1; emit('count', d.left) }
    else if (kind === 'ten') { if (d.left) { big = 1; if (now !== buzz) feel('hit'); pet('act', 'cheer', 700) } }
    else if (kind === 'pet') {
      // 踢球只应答已经在动的球。不中断连续摇动，也不让落场的碰撞自行起球。
      if (sim.live) emit('feel', 'kick')
      pet('act', 'poke', 600); pet('hop', 1)
    } else if (kind === 'over') full()
  }
  /** 数到 0：心当场飞上去，同时就交。交得太快服务器不收，等够了再交 */
  function full() { go('fly'); if (tapping) emit('retry', false); hush(); tell(false); feel('heal'); const left = job.wait - now; if (left > 0) at(left, ask); else ask() }
  function ask() { if (sim.left || ok || asked || ph === 'home') return; asked = now || 1; first = first || asked; emit('act', { type: 'heal', payload: F.pay(job) }) }
  function land() { if (ok) win(); else go('wait') }
  /** 没成、没回：半分钟以内自己再交，号不变；一直不行才让人点一下 */
  function lost() {
    if (!asked || ok || ph === 'home') return
    asked = 0; emit('act', { type: 'refresh', payload: {} })
    if (ok || ph === 'home') return
    if (now - first < TRY) { at(AGAIN[Math.min(tries++, 2)], ask); return }
    go('retry'); emit('retry', true); pet('act', 'sniff', 1600); say(SAY.retry, 6e5)
  }
  function win() {
    go('cheer'); tell(false); emit('retry', false)
    const stat = {}
    for (const { k, have } of job.parts) {
      const value = Number(last[k])
      stat[k] = Number.isFinite(value) ? value : have
    }
    emit('have', stat); emit('count', 0)
    feel('gain'); pet('act', 'cheer', 1800); say(words[1])
  }
  function pause(canvas, denied) {
    if (numb || ph !== 'play') return
    numb = true; tapping = false; tell(false); emit('retry', true)
    if (canvas) hush(); else say(denied ? SAY.denied : SAY.none, 3200)
  }

  return {
    sim, get phase() { return ph }, get now() { return now }, get left() { return sim.left }, get stat() { return last }, get numb() { return numb }, get tapping() { return tapping },
    /** 按了返回：都停下，球原路缩回掉下来的地方；away 为假就原地缩没 */
    quit(away) { later.length = 0; hideAt = 0; tell(false); go('home'); const b = sim.b; from = { x: b.x, y: b.y, dx: away ? lay.start.x - b.x : 0, dy: away ? lay.start.y - b.y : 0 }; b.vx = b.vy = b.sq = 0; sim.trail.length = sim.rings.length = 0 },
    /** 服务器的一局状态来了，来几次都行。更旧的、别的局的不认 */
    receipt(run) {
      if (ph === 'home' || !run || F.session(run) !== job.session || F.version(run) < ver) return
      ver = F.version(run); if (ok || !F.healed(job, run)) return
      ok = true; last = run.stat || {}; if (ph === 'fly') return   // 心还在往上飞，等它落位
      if (ph !== 'over' && ph !== 'bye' && ph !== 'cheer') { sim.over = true; win() }   // 数到一半别的手机已经补好了，也直接收场
    },
    /** 页面知道请求没成（断网、409）就叫一声，不用等满 8 秒 */
    fail: lost,
    /** 半分钟都没连上，人点了「再试一次」 */
    again() { if (ph !== 'retry') return; hush(); emit('retry', false); first = 0; tries = 0; go('wait'); ask() },
    // 只有感应或画布不可用时才开放点按。不给读数，不改剩余数。
    tap() {
      if (ph !== 'play' || (!numb && !tapping) || now - tappedAt < 160) return
      if (!tapping) { tapping = true; numb = false; hush() }
      tappedAt = now; sim.tap()
    },
    giveUp: pause,
    /** 要弹隐私说明：等人看完，不催 */
    get slow() { return slow }, set slow(v) { slow = !!v },
    /** 宠物站定了，或者走开了 */
    pet(box) { Object.assign(lay.pet, petAt(box, lay.k, lay.w, lay.h)); sim.place({ x: lay.pet.x, y: lay.pet.y, r: lay.pet.r }) },
    /** 从后台回来重新等首帧；旧监听收到过读数，不代表新监听正常 */
    listen() {
      if (ph !== 'play') return
      if (numb || tapping) { numb = tapping = false; hush(); emit('retry', false) }
      slow = false; sensingAt = now
    },
    /** 手机感应：v = createShake 的结果，第一条是空的也算收到 */
    shake(v) {
      sensingAt = null; if (tapping || !v || ph !== 'play' || numb || now < 520 || (now - buzz < 70 && Math.hypot(v.ax, v.ay) < 9)) return   // 自己震的那一下不算手摇
      if (!sim.shake(v.ax, v.ay, v.dt)) return
      if (!shook) hush(); shook = now; tell(false)
    },
    tick(ms) {
      const d = Math.max(0, Math.min(80, Number(ms) || 0)); now += d
      if (ph === 'home') { const e = reduced ? 0 : home((now - since) / BACK); sim.b.x = from.x + from.dx * e; sim.b.y = from.y + from.dy * e; from.s = 1 - e; return }
      if (hideAt && now >= hideAt) hush()
      for (let i = 0; i < later.length; i++) if (later[i][0] <= now) { const f = later.splice(i--, 1)[0][1]; f() }
      if (!numb && ph !== 'bye' && ph !== 'over') sim.advance(d)
      pop *= Math.exp(-d / 110); big *= Math.exp(-d / 200)
      if (ph === 'play' && !numb && !tapping) { if (shook ? now - shook > 3500 : now > 1500) tell(true); if (how && !reduced) swing((now - howAt) % 2900 >= 200 && (now - howAt) % 2900 < 1500); if (sensingAt != null && now - sensingAt > (slow ? ASKED : NUMB)) pause() }
      if (ph === 'fly' && now - since >= FLY) land()
      if (asked && !ok && now - asked > WAIT) lost()
      if (ph === 'cheer' && now - since > (reduced ? 700 : 1500)) { go('bye'); emit('bye') }
      if (ph === 'bye' && now - since > 400) { go('over'); emit('done') }
    },
    view() {
      const u = ph === 'fly' ? Math.min(1, (now - since) / FLY) : -1
      return { b: sim.b, bits: ph === 'play' && !numb ? sim.bits : [], trail: sim.trail, rings: sim.rings, now: sim.now, num: ph === 'play' ? sim.left : 0, show: Math.min(1, Math.max(0, (now - 200) / 420)), pop, big, fly: u, still: !!reduced, wait: (ph === 'wait') && !reduced ? now - since : 0, size: ph === 'home' && from.s != null ? from.s : 1 }
    },
  }
}
module.exports = { createGame, SAY, WAIT }
