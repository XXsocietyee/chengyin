'use strict'
// 进场两套共用：计时、掉帧降档、换页交接、返回倒着放、减弱动态的淡入。不碰 wx，画布、一帧、跳页都从外面给。
//
// 每一套（star.js、cyber.js）导出：
//   MS 总长；HAND 交接时刻。可选：STAY 前半等故事页时停在哪一刻（不写就不停）；HOLD 骰子没好就停在哪一刻（不写就是 HAND）；LAND 底下真的那一屏从哪一刻起要在（不写就是 MS）；
//   SHOW 底下还没画出来最多走到哪一刻（不写就是 LAND）；after(盖布撤掉几毫秒) 给回该画的时刻，从停住起步不窜（不写就是匀着走）；AA 画布要不要抗锯齿；MARKS = [[毫秒, 震动]]；GRADES 最多降几档（不写就是 0）。
//   front(o)、back(o) 给回 { draw(t, 现在, 停着等过几毫秒), off() }，back 多一个 wait(过了几毫秒, 现在)，可选 grade(第几档)。两个都可以是 Promise。
//   cover(o) 给回交接那一格的画布。
// o 里的 page.boxes：card0 是正中那张票，card1 左边，card2 右边。
//
// 票夹：  const kit = run.kit(look); const half = await kit.front(o); half.draw(0, now())      // 停着时备好，画布先藏着
//         run.play({ kit, half, side: 'front', raf, now, onEnd })                               // 点下去
//         onEnd('turn') → run.give({ look, at }) 再 redirectTo；onEnd('back') → 画布收掉，还是原来的票夹
// 游戏页：const was = run.take(); 有就先铺 kit.cover(o)，备好 back(o) 以后 run.play({ side: 'back', ... })
//         onLand → 底下那一屏开始画，画出来了让 shown() 给真；onEnd('done') → 收掉；onEnd('back') → run.give({ ..., home: true }) 再回票夹
const KITS = {
  STARDUST: () => require('./star.js'),
  CYBER: () => require('./cyber.js'),
  PAPER: () => require('./paper.js'),
  SURVIVAL: () => require('./survival.js'),
}
const SOFT = 260         // 前半要停下来等，提前这么久慢下来；放行了也这么久走回原来的快慢
const STEP = 50          // 一格最多走这么久，卡一下不会跳过去
const LONG = 160         // 一直这么慢（不是偶尔卡一下）就放宽到最近几格的平均，最多这么久：不然每格 150 毫秒的手机上，两秒的进场要演六秒
const BACK = 600         // 倒着放回去一共这么久
const WAIT = 8000        // 等骰子最多这么久
const LONGEST = 30000       // 请求还在路上（一个 12 秒算断）就接着等，不撤成黑底的加载页；连它一共最多这么久
const FAST = 5           // 点一下，快进
const SLOW = 19          // 平均一格超过这么久就降一档
const WARM = 8           // 先看这么多格再说
const FADE = 400         // 减弱动态、没备好、画不了：淡进去这么久
const KEEP = 12000       // 换页的口信放这么久就不算了。慢手机开一页要好几秒，不能让它没口信可取、露出黑底

const kit = (look) => (KITS[look] ? KITS[look]() : null)
const has = (look) => !!KITS[look]

let grade = 0            // 降到第几档。两页接着用，下一次进场也接着用
let note = null

/** 换页前留个口信，另一页拿走就没了 */
function give(o, now) { note = Object.assign({}, o, { since: (now || Date.now)() }) }
function take(now) {
  const n = note
  note = null
  return n && (now || Date.now)() - n.since < KEEP ? n : null
}

/**
 * o：kit half side raf now onEnd(怎么完的)；可选 more()（还有请求在路上，等满了也先别撤）、from（从哪一刻起）、rev（一上来就倒着放）、ready()（骰子好了没有）、rise（底下那一屏要开多久才站稳，来不及就提前开）、
 * shown()（底下画出来没有）、onLand()、vib(震法)、onLate()（等满了还没好）、lost()（画布丢了）、onBroken(错)。
 */
function play(o) {
  const { kit: K, half, now, raf } = o, front = o.side === 'front'
  const start = front ? 0 : K.HAND, end = front ? K.HAND : K.MS
  const hold = K.HOLD || K.HAND, show = K.SHOW || K.LAND || K.MS, land = Math.max(hold + 1, Math.min(K.LAND || K.MS, show - (o.rise || 0)))
  const marks = (K.MARKS || []).filter((m) => m[0] >= start && m[0] < end)
  let usual = 16           // 最近几格平均多久
  let t = o.from == null ? (o.rev ? end : start) : o.from
  let last = now(), rate = 1, rev = !!o.rev, from = t, waited = 0, late = false, landed = false, dead = false, slow = 0, seen = 0, ran = 0, pace = 1, idle = 0
  const ease = !front && K.after ? (ms) => K.after(ms) : (ms) => ms

  const stop = (how) => { dead = true; if (o.onEnd) o.onEnd(how) }
  const watch = (ms) => {      // 掉帧降档：只往下降，不来回跳
    if (!half.grade || ms > 200) return
    slow = slow ? slow * 0.8 + ms * 0.2 : ms
    seen += 1
    if (seen <= WARM || slow <= SLOW || grade >= (K.GRADES || 0)) return
    grade += 1
    seen = 0
    slow = 0
    half.grade(grade)
  }
  const step = () => {
    if (dead) return
    const n = now(), real = n - last, dt = Math.max(0, Math.min(Math.max(STEP, Math.min(LONG, usual)), real))
    last = n
    usual += (Math.min(200, Math.max(0, real)) - usual) * 0.3
    try {
      if (o.lost && o.lost()) throw new Error('画布丢了')
      watch(real)
      if (rev) {
        t -= dt * Math.max(0.2, (front ? from : K.HAND) / BACK)
        if (t <= start) { half.draw(start, n); stop('back'); return }
        half.draw(t, n, idle)
      } else {
        if (front && K.STAY && o.ready) {   // 故事页还没到：慢慢停住，画面自己接着动
          pace = o.ready(t) ? Math.min(1, pace + dt / SOFT) : Math.min(pace, Math.max(0, (K.STAY - t) / SOFT))
          idle += dt * (1 - pace)
        }
        const go = dt * rate * pace, next = t + ease(ran + go) - ease(ran), ok = front || late || !o.ready || o.ready()
        ran += go
        if (!front && !ok && next > hold && t <= hold) {
          t = hold
          waited += dt
          if (waited >= WAIT && !(o.more && waited < LONGEST && o.more())) { late = true; if (o.onLate) o.onLate() }
          half.wait(waited, n)
        } else {
          const was = t
          t = Math.min(end, next)
          if (!front && landed && t > show && o.shown && !o.shown()) t = Math.max(was, show)
          marks.forEach((m) => { if (was <= m[0] && t > m[0] && o.vib) o.vib(m[1]) })
          half.draw(t, n, idle)
          if (!front && !landed && t >= land) { landed = true; if (o.onLand) o.onLand() }
          if (t >= end) { stop(front ? 'turn' : 'done'); return }
        }
      }
    } catch (e) { dead = true; if (o.onBroken) o.onBroken(e); else throw e; return }
    raf(step)
  }
  if (half.grade && grade) half.grade(grade)
  raf(step)
  return {
    /** 按了返回。true = 接住了，倒着放回去；落地以后不归这里管 */
    back() { if (dead || landed) return false; if (!rev) { rev = true; from = t; rate = 1 } return true },
    fast() { if (!rev) rate = FAST },
    stop() { dead = true },
    get t() { return t }, get idle() { return idle }, get waited() { return waited }, get landed() { return landed }, get rev() { return rev },
  }
}

/** 减弱动态、没备好、画不了：盖一层慢慢变实（或变透），完了叫 then。set(0 到 1) */
function fade({ set, raf, now, then, ms, out }) {
  const t0 = now(), all = ms || FADE
  let dead = false
  const step = () => {
    if (dead) return
    const k = Math.min(1, (now() - t0) / all)
    set(out ? 1 - k : k)
    if (k >= 1) { if (then) then(); return }
    raf(step)
  }
  set(out ? 1 : 0)
  raf(step)
  return () => { dead = true }
}

/**
 * 备东西时用：每做完一小块 await rest()，让一帧；手指在滑（busy() 给真）就一直让。
 * 玩家点了在等（hurry() 给真）：攒够 SLICE 毫秒、最多连着 RUN 块就让一帧，不为每一小块都等一格。
 * off() 以后再 await 会抛 OFF，外面接住就当没备过。
 */
const OFF = 'enter-off'
const SLICE = 12, RUN = 6
function createRest({ raf, busy, hurry, now }) {
  const clock = now || Date.now
  let dead = false, at = clock(), ran = 0
  const rest = () => new Promise((give, drop) => {
    const look = () => { if (dead) drop(new Error(OFF)); else if (busy && busy()) raf(look); else { at = clock(); ran = 0; give() } }
    if (hurry && hurry() && clock() - at < SLICE && ran < RUN) { ran += 1; if (dead) drop(new Error(OFF)); else if (!(busy && busy())) { give(); return } }
    raf(look)
  })
  return { rest, off() { dead = true }, get dead() { return dead } }
}

module.exports = { KITS, kit, has, give, take, play, fade, createRest, OFF, STEP, BACK, WAIT, LONGEST, FADE, KEEP,
  get grade() { return grade }, resetGrade() { grade = 0 } }
