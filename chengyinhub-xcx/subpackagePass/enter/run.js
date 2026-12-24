'use strict'
// 进场两套共用：计时、掉帧降档、换页交接、返回倒着放、减弱动态的淡入。不碰 wx，画布、一帧、跳页都从外面给。
//
// 每一套（star.js、cyber.js）导出：
//   MS 总长；HAND 交接时刻。可选：HOLD 骰子没好就停在哪一刻（不写就是 HAND）；LAND 底下真的那一屏从哪一刻起要在（不写就是 MS）；
//   SHOW 底下还没画出来最多走到哪一刻（不写就是 LAND）；after(盖布撤掉几毫秒) 给回该画的时刻，从停住起步不窜（不写就是匀着走）；AA 画布要不要抗锯齿；MARKS = [[毫秒, 震动]]；GRADES 最多降几档（不写就是 0）。
//   front(o)、back(o) 给回 { draw(t, 现在), off() }，back 多一个 wait(过了几毫秒, 现在)，可选 idle(停了几毫秒)：停在 HAND 那一格但画面是活的，接着 draw 不跳；可选 grade(第几档)。两个都可以是 Promise。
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
const STEP = 50          // 一格最多走这么久，卡一下不会跳过去
const BACK = 600         // 倒着放回去一共这么久
const WAIT = 8000        // 等骰子最多这么久
const FAST = 5           // 点一下，快进
const SLOW = 19          // 平均一格超过这么久就降一档
const WARM = 8           // 先看这么多格再说
const FADE = 400         // 减弱动态、没备好、画不了：淡进去这么久
const KEEP = 12000       // 换页的口信放这么久就不算了。慢手机开一页要好几秒，不能让它没口信可取、露出黑底

const kit = (look) => (KITS[look] ? KITS[look]() : null)
const has = (look) => !!KITS[look]

// 打点。phone 组按 [cy-enter] 这个标签读，一行一条 JSON：step 哪一步，ms 从按下算起；longest 这一段最长一格，over50 超过 50 毫秒的有几格，n 一共几格
//   press 按下 · first 第一格画出来 · turn 前半完 · page 游戏页第一格 · alive 盖布撤了、画面活着等 · set 掷骰屏备齐 · go 后半起步 · land 落地 · off 撤完。中途坏了、返回了记 broken、back
const TAG = '[cy-enter]'
let press = 0
function mark(step, more) {
  if (step === 'press') press = Date.now()
  if (press) console.info(TAG, JSON.stringify(Object.assign({ step, ms: Date.now() - press }, more)))
}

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
 * o：kit half side raf now onEnd(怎么完的)；可选 from（从哪一刻起）、rev（一上来就倒着放）、ready()（骰子好了没有）、rise（底下那一屏要开多久才站稳，来不及就提前开）、
 * spent（起步以前已经等了多久，算进 WAIT 里）、shown()（底下画出来没有）、onLand()、vib(震法)、onLate()（等满了还没好）、lost()（画布丢了）、onBroken(错)。
 */
function play(o) {
  const { kit: K, half, now, raf } = o, front = o.side === 'front'
  const start = front ? 0 : K.HAND, end = front ? K.HAND : K.MS
  const hold = K.HOLD || K.HAND, show = K.SHOW || K.LAND || K.MS, want = Math.max(K.HAND + 1, Math.min(K.LAND || K.MS, show - (o.rise || 0))), land = Math.max(hold + 1, want)   // 骰子已经好了的，不用过了 HOLD 才开
  const marks = (K.MARKS || []).filter((m) => m[0] >= start && m[0] < end)
  const lap = { n: 0, longest: 0, over50: 0 }
  let t = o.from == null ? (o.rev ? end : start) : o.from
  let last = now(), rate = 1, rev = !!o.rev, from = t, waited = 0, late = false, landed = false, dead = false, slow = 0, seen = 0, ran = 0
  const ease = !front && K.after ? (ms) => K.after(ms) : (ms) => ms

  const stop = (how) => { dead = true; mark(how === 'turn' ? 'turn' : how === 'back' ? 'back' : 'off', lap); if (o.onEnd) o.onEnd(how) }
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
    const n = now(), real = n - last, dt = Math.max(0, Math.min(STEP, real))
    last = n
    try {
      if (o.lost && o.lost()) throw new Error('画布丢了')
      lap.n += 1; if (lap.n > 1) { lap.longest = Math.max(lap.longest, real); if (real > 50) lap.over50 += 1 }
      watch(real)
      if (rev) {
        t -= dt * Math.max(0.2, (front ? from : K.HAND) / BACK)
        if (t <= start) { half.draw(start, n); stop('back'); return }
        half.draw(t, n)
      } else {
        const go = dt * rate, next = t + ease(ran + go) - ease(ran), ok = late || !o.ready || o.ready()
        ran += go
        if (!front && !ok && next > hold && t <= hold) {
          t = hold
          waited += dt
          if (waited >= WAIT - (o.spent || 0)) { late = true; if (o.onLate) o.onLate() }
          half.wait(waited, n)
        } else {
          const was = t
          t = Math.min(end, next)
          if (!front && landed && t > show && o.shown && !o.shown()) t = Math.max(was, show)
          marks.forEach((m) => { if (was <= m[0] && t > m[0] && o.vib) o.vib(m[1]) })
          half.draw(t, n)
          if (!front && !landed && (t >= land || (ok && t >= want))) { landed = true; mark('land'); if (o.onLand) o.onLand() }
          if (t >= end) { stop(front ? 'turn' : 'done'); return }
        }
      }
      if (lap.n === 1) mark(front ? 'first' : 'go')
    } catch (e) { dead = true; mark('broken', { why: String(e && e.message).slice(0, 80) }); if (o.onBroken) o.onBroken(e); else throw e; return }
    raf(step)
  }
  if (half.grade && grade) half.grade(grade)
  raf(step)
  return {
    /** 按了返回。true = 接住了，倒着放回去；落地以后不归这里管 */
    back() { if (dead || landed) return false; if (!rev) { rev = true; from = t; rate = 1 } return true },
    fast() { if (!rev) rate = FAST },
    stop() { dead = true },
    get t() { return t }, get waited() { return waited }, get landed() { return landed }, get rev() { return rev },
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
 * off() 以后再 await 会抛 OFF，外面接住就当没备过。
 */
const OFF = 'enter-off'
function createRest({ raf, busy }) {
  let dead = false
  const rest = () => new Promise((give, drop) => {
    const look = () => { if (dead) drop(new Error(OFF)); else if (busy && busy()) raf(look); else give() }
    raf(look)
  })
  return { rest, off() { dead = true }, get dead() { return dead } }
}

module.exports = { KITS, kit, has, give, take, play, fade, createRest, mark, TAG, OFF, STEP, BACK, WAIT, FADE, KEEP,
  get grade() { return grade }, resetGrade() { grade = 0 } }
