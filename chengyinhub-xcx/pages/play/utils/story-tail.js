'use strict'
// 红米真机 1224：故事停在最底下，正文忽然变矮（站卡换成玩法、删一行、字变少），Skyline 的界面线程就死，页面从此不动；够不着底就没事。
// 所以会让正文变矮的那一次 setData，同一次就在最底下垫高一截；停稳以后量一下，露出垫的那截就往回滚到正文真正的底，再撤掉。
// 只管开了掷骰、真跑在 Skyline 上的故事页。真机上要比：setData({ 'dice.noTail': true }) 就不垫，{ 'dice.noAnchor': true } 关掉滚动锚定。
const TALL = 3000    // 垫多高：比一次会掉的都多
const MORE = 1500    // 还垫着又变矮：再加这么多，总高一次都不减
const SOON = 80      // 隔多久量一次，两次停在同一处才算停稳
const HOLD = 1500    // 重铺以后，成品字、画过的字还会自己换一次高矮
const DEAF = 160     // Skyline 不在屏上的不回话：滚动区答了，再等这么久还没回，就是在屏外
const GAP = 2
const SHORT = /^(chapterParas(\[\d+\](\.(text|v))?)?|chapterPrior|chapter|chapterRoute|allDone|nextNode|cast|flowHold|playKit(\.(kit|quiz|show|card))?|quiz(\.land)?|dice(\.(way|end|mid|side|echo|plain|at|go|obj|seatH)\b.*)?)$/
const LATE = /^(chapterParas|dice\.echo\b.*)$/

/** 这一次会不会让正文变矮。说不准的都算会 */
const may = (d) => Object.keys(d || {}).filter((k) => SHORT.test(k))

/** 量到的 → 接着做什么。end = 正文真正的底，edge = 屏幕的底，at = 停在哪 */
function plan({ at, edge, end }) {
  if (end == null || end - edge >= GAP / 2) return { off: 0 }      // 在屏外、够不着：撤
  const over = edge - end + GAP
  return over <= at ? { to: at - over } : at > 0 ? { to: 0 } : { off: Math.ceil(over) }   // 正文本来就不满一屏：留刚好那一点，不全撤
}

const methods = () => ({
  /** 开了掷骰以后调一次 */
  _tailOn() {
    if (this._tailSet || !this._sky) return
    const set = this._tailSet = this.setData
    this._tailTurn = 0
    this.setData = (d, cb) => {
      const now = this.data, hit = now.dice.on && !now.dice.noTail && (now.chapterFull || d.chapterFull) && !this._playDisposed ? may(d) : []
      if (!hit.length) { set.call(this, d, cb); return }
      this._tailTurn += 1
      if (hit.some((k) => LATE.test(k))) this._tailTill = Date.now() + HOLD
      set.call(this, Object.assign({}, d, { tail: now.tail ? now.tail + MORE : TALL }), cb)
      this._tailSoon(true)
    }
  },
  _tailSoon(fresh, ms) {
    if (fresh) this._tailAt = null
    clearTimeout(this._tailT)
    this._tailT = setTimeout(() => this._tailLook(), ms || SOON)
  },
  _tailLook() {
    const d = this.data, turn = this._tailTurn
    if (this._playDisposed || !d.tail) return
    if (!d.chapterFull) { this._tailSet.call(this, { tail: 0 }); return }
    if (d.quiz.lock || d.playKit.quiz && d.playKit.show || Date.now() - (this._storyTouchAt || 0) < 300) { this._tailSoon(true, 300); return }   // 题盖着、手刚按下：先不动
    this._tailRead((box, end) => {
      if (this._playDisposed || turn !== this._tailTurn) return   // 量的时候正文又变了，那一次自己会再来
      const still = box && this._tailAt != null && Math.abs(box.scrollTop - this._tailAt) < 0.5
      this._tailAt = box ? box.scrollTop : null
      if (!still) { this._tailSoon(); return }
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
    box.node.scrollTo({ top: to, animated: !this.data.reducedMotion })
  },
  /** cb(滚动区, 垫的那截从哪开始)；在屏外的给 null */
  _tailRead(cb) {
    let told = false, end = null
    const say = (box) => { if (!told) { told = true; cb(box, end) } }
    const at = (f) => this.createSelectorQuery().select('.chfull__scroll').fields({ node: true, rect: true, size: true, scrollOffset: true }).exec((r) => f((r && r[0]) || null))
    this.createSelectorQuery().select('#storyTail').boundingClientRect().exec((r) => { if (r && r[0]) end = r[0].top })
    at((box) => {
      if (!box || end != null) say(box)
      else setTimeout(() => at((now) => say(now && Math.abs(now.scrollTop - box.scrollTop) < 0.5 ? now : null)), DEAF)   // 等的时候又滚了：这一次不算
    })
    setTimeout(() => say(null), 1000)
  },
  /** 滚动区报的总高里不算垫的那截 */
  _tailBare(h) { return h ? h - (this.data.tail || 0) : h },
})

module.exports = { methods, plan, may, TALL, HOLD }
