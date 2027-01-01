'use strict'
// 掷骰主题在故事页上的：每张图随手指揭开（组件 story-pic）、重进从哪读起。由页面直接展开。
// 没开掷骰时每个方法都直接返回：不加字段、不发请求。
const imageUrl = require('../../../utils/image-url.js')
const storyContinuous = require('./story-continuous.js')
/** 地址太长，存一个短的 */
const mark = (s) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) }
/** 上面 0.52 屏以内已经有两张没揭完的。list = [{ y0 }] */
const crowd = (list, y0, H) => list.filter((o) => y0 >= o.y0 && y0 - o.y0 < 0.52 * H).length >= 2

function methods(req) {
  const m = {   // 按钮清单只认「const 名字 = 对象」这一种写法
  /** 一张图多带的字段。null = 照原来的图显示：没开掷骰、没配外观、分包还没到就先给了正文（图已经露着了，后来也不再盖） */
  _dicePicOf(chId, raw, alt, o) {
    if (!this.data.dice.on || !this.data.lookOn) return null
    const id = o.id || chId + '-' + mark(raw), off = this._picOff || (this._picOff = {}), at = id + raw
    if (!this.data.dice.ready && !off[at]) off[at] = 1
    // 冷开先用普通图。章首图也要记住失败，分包到了不再把空框撑回去。
    if (off[at] === 1 && !o.id) return null
    const scope = this._runSessionScope(), pic = { id, src: this._dicePicSrc(raw), alt, seen: off[at] === 1 || storyContinuous.picSeen(scope, id), h: 0 }
    if (o.fit) Object.assign(pic, { fit: true, r: (this._picR || {})[id] || 0 })
    if (off[at] === 2) pic.gone = true
    return pic
  },
  _dicePicSrc(raw) { return imageUrl.sized(raw, 'hero', { webp: true, dpr: (this.data.imgCtx || {}).dpr }) },
  /** 章首图：4:3，在框里慢半拍 */
  _dicePic(ch) {
    const pic = this._dicePicOf(ch.id, String(ch.cover), ch.description || ch.name || '', { id: ch.id + '-cover' })
    return pic && { pic }
  },
  /** 正文里的图：站的配图（said）同章首图，别的照原图长宽放全 */
  _dicePics(items, chId) {
    items.forEach((it) => { const pic = it && it.kind === 'image' && it.url ? this._dicePicOf(chId, String(it.url), it.altText || '', { fit: !it.said }) : null; if (pic) it.pic = pic })
    return items
  },
  /** 滚动位置交给它们。正文重铺、图的高矮变了以后再叫一次，会重新量 */
  _dicePicLink() {
    const cover = this.selectComponent('#sp-cover'), all = this._picAll = (this._picAll || []).filter((c) => !c._gone)
    if (cover && cover.link && all.indexOf(cover) < 0) all.push(cover)
    all.forEach((c) => this._dicePicJoin(c))
  },
  _dicePicJoin(c) {
    if (this._sky && !this._skyTop) {   // 和 story-sky.js _skyBind 同一套；关了背景层或还没量到时它不建
      const W = wx.worklet
      this._skyTop = W.shared(0); this._skyGx = W.shared(0); this._skyGy = W.shared(0); this._skyBound = {}
    }
    c.link({ host: this, scroll: '.chfull__scroll', top: this._skyTop })
  },
  /** Skyline 正文滚了一下（story-sky.js） */
  _dicePicMoved() { (this._picAll || []).forEach((c) => c.moved()) },
  /** 这一张上面是不是已经有两张还没揭完、挨得太近：是就先露着，同时在动的不超过两张 */
  _dicePicCrowd(c, H) { return crowd((this._picAll || []).filter((o) => o !== c && !o._gone && !o.data.open && o._y0 != null).map((o) => ({ y0: o._y0 })), c._y0, H) },
  onStoryPic(e) {
    const { type, payload } = e.detail, el = e.currentTarget, path = el.dataset.at || 'chapterParas[' + Number(el.dataset.i) + ']'
    if (type === 'pic-on') {
      const c = this.selectComponent('#' + el.id), all = this._picAll = (this._picAll || []).filter((x) => !x._gone && x !== c)
      if (c && c.link) { all.push(c); this._dicePicJoin(c) }
      return
    }
    if (type === 'pic-seen' && !this._chapterReadCursor) storyContinuous.markPic(this._runSessionScope(), payload.id)
    if (type === 'pic-size') this._picR = Object.assign({}, this._picR, { [payload.id]: payload.r })
    const item = storyContinuous.itemAt(this.data, path), pic = item && item.pic
    if (!pic || pic.id !== payload.id) return
    if (type === 'pic-seen' && !pic.seen) this.setData({ [path + '.pic.seen']: true })   // 列表把这一格拆了再建，也不再盖
    if (type === 'pic-size') this.setData({ [path + '.pic.r']: payload.r }, () => this._dicePicLink())
    if (type !== 'pic-fail') return
    this.onImgRenditionError({ currentTarget: { dataset: { raw: item.url } } })
    this._picFailed(path, item)
  },
  _picFailed(path, item) {
    const raw = String(item.url), pic = item.pic
    const src = this._dicePicSrc(raw)
    if (src !== pic.src) { this.setData({ [path + '.pic.src']: src }); return }   // 小图没有，换原图再取一次
    this._picOff[pic.id + raw] = 2
    this.setData({ [path + '.pic.gone']: true }, () => this._dicePicLink())   // 原图也取不到：这一段不占地方
  },

  /** 站都走完、结尾还没掷：最后那一站在哪一章，服务器说了算；还没读到这一局，就看最后做完的那一站 */
  _diceLastChapter(nodes) {
    const at = this._dice && this._dice.resumeAt(), done = nodes.filter((n) => n.done).pop()
    const id = (at && at.chapterId) || (done && done.chapterId), card = id != null && (this.data.chapterCards || []).find((c) => String(c.id) === String(id))
    return card ? this._chapterFromCard(card) : null
  },
  /** 重进：等本章站卡挂好再定位，没有站卡才回章首。没做完的那一站不自己打开，点它才接着做。true = 接走了 */
  _diceTop(saved) {
    if (this._restartNode) {
      const id = this._restartNode
      this._restartNode = ''
      const seat = this.data.dice?.on && String(this.data.nextNode?.nodeId) === id
      if (seat || (this.data.chapterParas || []).some(p => String(p.nodeId) === id)) {
        this._autoInlined = Object.assign({}, this._autoInlined, { [id]: true })
        const ticket = this._restartTicket
        this._landAt(seat ? 'nextSeat' : 'chapter-game-' + id, () => {
          if (!ticket || this._playDisposed || this._restartTicket !== ticket) return
          this._restartTicket = null
          require('../../../utils/play-restart').land(wx, ticket)
        })
        return true
      }
    }
    if (!(this.data.dice || {}).on || !(saved.pos || this.data.doneCount)) return false
    const next = (this.data.nodes || []).find((n) => !n.done), id = next && String(next.nodeId)
    // 剧情选择没有入口卡，重进读到这一行仍要向服务端取当前步。
    if (id && !(this.data.chapterParas || []).some(p => p.told && String(p.nodeId) === id)) { this._autoInlined = Object.assign({}, this._autoInlined, { [id]: true }); this._quizDid = Object.assign({}, this._quizDid, { [id]: true }) }
    this._fxAgain = 'enter:' + (this.data.chapter || {}).id
    const d = this.data
    if (d.doneCount && d.order === 'gate' && !d.carol && d.nextNode) this._resumeSeat = d.nextNode.nodeId
    else this._landCurrent()
    return true
  },
  }
  return m
}

module.exports = { methods }
