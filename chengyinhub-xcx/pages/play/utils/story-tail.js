'use strict'
// 红米真机 1224：故事停在最底下，正文忽然变矮（站卡换成玩法、删一行、字变少），Skyline 的界面线程就死，页面从此不动；够不着底就没事。
// 所以会让正文变矮的那一次 setData，同一次就在最底下垫高一截；停稳以后量一下，露出垫的那截就往回滚到正文真正的底，再撤掉。
// 只管开了掷骰、真跑在 Skyline 上的故事页。真机上要比：setData({ 'dice.noTail': true }) 就不垫，{ 'dice.noAnchor': true } 关掉滚动锚定。
const TALL = 3000    // 垫多高：比几次加起来会掉的都多。只垫这一次，不往上加：开一道题会连着变矮好几次，一路加到一万多，真机第二次进页开题界面线程就死
const SOON = 80      // 隔多久量一次，两次停在同一处才算停稳
const HOLD = 1500    // 重铺以后，成品字、画过的字还会自己换一次高矮
const DEAF = 160     // Skyline 不在屏上的不回话：滚动区答了，再等这么久还没回，就是在屏外
const GAP = 2
const SHORT = /^(chapterParas(\[\d+\](\.(text|v))?)?|chapterPrior|chapter|chapterRoute|allDone|nextNode|cast|flowHold|playKit(\.(kit|quiz|show|card))?|quiz(\.land)?|dice(\.(way|end|mid|side|echo|plain|at|go|obj|seat|seatH)\b.*)?)$/
const LATE = /^(chapterParas|dice\.echo\b.*)$/

const covered = (d) => !!(d.dice.lock || d.dice.veil || d.quiz.lock || d.playKit.quiz && d.playKit.show)

/** 这一次会不会让正文变矮。说不准的都算会 */
const may = (d) => Object.keys(d || {}).filter((k) => SHORT.test(k))

/** 点了「到了」到题出来（页面的 _going）、正在开题、题盖着：不垫。到站垫一下，非首次 2 次崩 1；不垫 10 次不崩也不冻（12-24 红米）。真机上开题那一下垫高，第二次进页必崩；不垫、停在最底也不冻。交了卷（quiz.land）正文要换成下一站，又开始垫 */
const asking = (now, d) => {
  const quiz = d.playKit ? d.playKit.quiz : 'playKit.quiz' in d ? d['playKit.quiz'] : now.playKit.quiz
  return !!quiz && !now.quiz.land && !d['quiz.land']
}
const id = (n) => (n ? String(n.nodeId) : ''), text = (v) => JSON.stringify(v)
/** 这几次只是看着像，正文都不会矮：本来就没有玩法、补在末尾的新一行、卡换高矮、到站时原样再写一遍的（下一站还是这一站、行没变、站数没少） */
const same = (now, d, k) => {
  if (k in now && text(d[k]) === text(now[k])) return true
  const row = /^chapterParas\[(\d+)\]$/.exec(k), was = now[k] || [], next = d[k] || []
  if (row) return Number(row[1]) >= (now.chapterParas || []).length
  if (k === 'playKit') return !(d.playKit && d.playKit.kit) && !now.playKit.kit
  if (k === 'nextNode') return id(d.nextNode) === id(now.nextNode)
  if (k === 'dice.seatH') return !!now.dice.seat   // 卡高变矮时那格空位照原来的高占着（dice-seat.js 的 lay），正文没矮；空位真换了走 dice.seat
  if (k === 'chapterRoute') return (next.stops || []).length >= (was.stops || []).length
  return k === 'chapterParas' && next.length >= was.length && was.every((p, i) => text(p) === text(next[i]))
}

/** 量到的 → 接着做什么。end = 正文真正的底，edge = 屏幕的底，at = 停在哪 */
function plan({ at, edge, end }) {
  if (end == null || end - edge >= GAP / 2) return { off: 0 }      // 在屏外、够不着：撤
  const over = edge - end + GAP
  return over <= at ? { to: at - over } : at > 0 ? { to: 0 } : { off: Math.ceil(over) }   // 正文本来就不满一屏：留刚好那一点，不全撤
}

// 屏外量框可能不回。原生回调只留转发入口，收完或退页就断开页面和滚动节点。
const reply = (job, key) => rows => job[key]?.(rows)
function stopRead(page) {
  const job = page._tailJob
  if (!job) return
  page._tailJob = job.bottom = job.scroll = null
  clearTimeout(job.retry)
  clearTimeout(job.fallback)
  clearTimeout(job.timeout)
  job.retry = job.fallback = job.timeout = null
}

const methods = () => ({
  /** 开了掷骰以后调一次。进页头一遍铺正文、还没滑过（_storyAt 空着）不垫：停在最上面够不着底，垫了反而能划进一屏空白 */
  _tailOn() {
    if (this._tailSet || !this._sky) return
    const set = this._tailSet = this.setData
    this._tailTurn = 0
    this.setData = (d, cb) => {
      const now = this.data, hit = now.dice.on && !now.dice.noTail && (now.chapterFull || d.chapterFull) && !this._playDisposed && this._storyAt != null && !this._going && !asking(now, d) ? may(d).filter((k) => !same(now, d, k)) : []
      if (!hit.length) {
        // 掷骰、恢复球可能在量章底的途中盖上又收起。旧框作废，露出正文后重新量。
        const was = now.tail && covered(now)
        set.call(this, d, cb)
        if (this.data.tail && was !== covered(this.data)) { this._tailTurn += 1; this._tailSoon(true) }
        return
      }
      this._tailTurn += 1
      if (hit.some((k) => LATE.test(k))) this._tailTill = Date.now() + HOLD
      const at = this._storyTop || 0
      if (!now.tail) this._tailFrom = at
      const deep = now.tail && at - this._tailFrom > now.tail / 2   // 手已经滑进垫的那截里：再接一截，不然还是够着底
      set.call(this, now.tail >= TALL && !deep ? d : Object.assign({}, d, { tail: deep ? now.tail + TALL : TALL }), cb)
      this._tailSoon(true)
    }
  },
  _tailOff() {
    stopRead(this)
    clearTimeout(this._tailT)
    clearTimeout(this._slipT)
    this._tailT = this._slipT = this._tailBox = null
  },
  _tailSoon(fresh, ms) {
    if (this._playLeft || this._playDisposed) return
    if (fresh) this._tailAt = null
    clearTimeout(this._tailT)
    this._tailT = setTimeout(() => this._tailLook(), ms || SOON)
  },
  _tailLook() {
    const d = this.data, turn = this._tailTurn, touch = this._storyTouchAt
    if (this._playDisposed || !d.tail) return
    if (!d.chapterFull) { this._tailSet.call(this, { tail: 0 }); return }
    if (covered(d) || Date.now() - (this._storyTouchAt || 0) < 300) { this._tailSoon(true, 300); return }   // 题盖着、手刚按下：先不动。台子盖着时整页放倒成地面，量到的是变了形的，当真了会滚回第一章（12-24 真机）
    this._tailRead((box, end) => {
      if (this._playDisposed || turn !== this._tailTurn) return   // 量的时候正文又变了，那一次自己会再来
      if (touch !== this._storyTouchAt || covered(this.data)) { this._tailSoon(true); return }
      if (box && box.node) this._tailBox = box
      const still = box && this._tailAt != null && Math.abs(box.scrollTop - this._tailAt) < 0.5
      this._tailAt = box ? box.scrollTop : null
      if (!still && !(box && end != null && end < box.bottom / 4)) { this._tailSoon(); return }   // 快滑冲进垫的那截、快一屏全空：不等停稳，马上滚回去（12-25 真机空 2.4 秒）
      const p = plan({ at: box.scrollTop, edge: box.bottom, end })
      if (p.to != null) { this._tailBack(box, p.to); this._tailSoon(true); return }
      if (Date.now() < (this._tailTill || 0)) { this._tailSoon(); return }
      if (p.off !== this.data.tail) this._tailSet.call(this, { tail: p.off })
    })
  },
  /** 滚回正文真正的底。边走边听正跟着的，这一下也是自己滚的，不当成玩家的手 */
  _tailBack(box, to) {
    if (!box.node || typeof box.node.scrollTo !== 'function') return
    if (this._following) { this._followAt = Date.now(); this._followTo = to; this._followGap = Math.abs(to - box.scrollTop) }
    this._storyTo(box.node, { top: to, animated: !this.data.reducedMotion })
  },
  /** 正文要自己滚，都走这里。手机上列表锁着（scroll-y 是假）时一叫滚就归零、翻回第一章：先放开一下，滚完再锁回（12-24 真机） */
  _storyTo(node, o) {
    if (this._readPoint) { this._q332?.('drop', 'storyTo'); this._readPoint = null }   // 续铺、主动跳站已经指定了新落点
    this._storySlip(() => { this._q332?.('scrollTo', 'storyTo', o.top, o.animated); return node.scrollTo(o) }, o.animated ? 600 : 80)
  },
  /** 锁着就先放开，做 f，ms 以后锁回；没锁直接做 */
  _storySlip(f, ms) {
    const d = this.data, dice = d.dice || {}, kit = d.playKit || {}
    if (!d.sky || !dice.on || !(dice.lock || (d.quiz || {}).lock && kit.quiz && kit.show)) { f(); return }
    clearTimeout(this._slipT)
    this.setData({ 'dice.slip': true }, () => {
      if (this._playDisposed) return
      f()
      clearTimeout(this._slipT); this._slipT = setTimeout(() => { if (!this._playDisposed) this.setData({ 'dice.slip': false }) }, ms)
    })
  },
  /** cb(滚动区, 垫的那截从哪开始)；在屏外的给 null。没排出来的那截，手机有时回一个高 0、顶 0 的空框：
   *  当真了就以为正文底在屏幕顶上，一屏一屏往回滚到第一章，还留下一屏空白（12-24 真机 tail 890）。空框不认，看列表报的总高：下面还有正文才算够不着，说不准就再等。
   *  掷完、换章以后，手机有时一直不回滚动区那一问，垫的那截就收不掉、滑下去整屏空白（12-24 真机 tail 6000）：正文底量到了，就用滚动时记下的位置和上回拿到的滚动区 */
  _tailRead(cb) {
    stopRead(this)
    const job = this._tailJob = {}
    let end = null, endAt, flat = false, heard = false
    const say = (b) => {
      if (this._tailJob !== job) return
      stopRead(this)
      cb(b && flat && !(b.scrollHeight - (this.data.tail || 0) - b.height - b.scrollTop >= GAP / 2) ? null : b, end)
    }
    const deaf = () => {
      if (heard || end == null || !this._tailBox || this._storyAt == null) return null
      // 快滑时等回话的这段路也要扣掉，让章底和滚动位置对应同一帧。
      const scrollTop = this._storyTop || 0
      end += endAt - scrollTop
      return Object.assign({}, this._tailBox, { scrollTop })
    }
    job.fallback = setTimeout(() => { const b = deaf(); if (b) say(b) }, 240)
    job.timeout = setTimeout(() => say(deaf()), 1000)
    const at = (f) => {
      job.scroll = r => { heard = true; f((r && r[0]) || null) }
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true }).exec(reply(job, 'scroll'))
    }
    job.bottom = r => { if (r && r[0]) { if (r[0].height === 0) flat = true; else { end = r[0].top; endAt = this._storyTop || 0 } } }
    this.createSelectorQuery().select('#storyTail').boundingClientRect().exec(reply(job, 'bottom'))
    at((box) => {
      if (!box || end != null) say(box)
      else job.retry = setTimeout(() => at((now) => say(now && Math.abs(now.scrollTop - box.scrollTop) < 0.5 ? now : null)), DEAF)   // 等的时候又滚了：这一次不算
    })
  },
  /** 点正文时还在读，量完可能已换章或掷骰。别在锁住的列表上补翻页。 */
  _storyTapStale(id) { return this._playDisposed || this.data.dice.on && (covered(this.data) || id !== (this.data.chapter || {}).id) },
  /** 滚动区报的总高里不算垫的那截 */
  _tailBare(h) { return h ? h - (this.data.tail || 0) : h },
})

module.exports = { asking, same, methods, plan, may, TALL, HOLD }
