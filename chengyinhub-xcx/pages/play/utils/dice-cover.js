'use strict'
// 掷骰主题在故事页上的两处：章首图随手指揭开（组件 story-pic）、出发页的「接着上次」。由页面直接展开。
// 没开掷骰时每个方法都直接返回：不加字段、不发请求。
const imageUrl = require('../../../utils/image-url.js')
const storyContinuous = require('./story-continuous.js')

function methods(send) {
  const m = {   // 按钮清单只认「const 名字 = 对象」这一种写法
  /** 章首图那一段多带的字段。null = 照原来的图显示：没开掷骰、没配外观、分包没到、这张加载失败过 */
  _dicePic(ch) {
    if (!this.data.dice.on || !this.data.lookOn) return null
    const id = ch.id + '-cover', raw = String(ch.cover)
    if (!this.data.dice.ready) this._picOff = Object.assign({}, this._picOff, { [id]: raw })   // 分包还没到就先给了正文：图已经露着了，后来也不再盖
    if ((this._picOff || {})[id] === raw) return null
    return { pic: { id, src: imageUrl.sized(raw, 'hero', { webp: true, dpr: (this.data.imgCtx || {}).dpr }), alt: ch.description || ch.name || '', seen: storyContinuous.seen(this._runSessionScope(), 'pic:' + id), h: 0 } }
  },
  /** 正文铺好以后：把滚动位置交给它 */
  _dicePicLink() {
    const c = this.selectComponent('#sp-cover')
    if (!c || !c.link) return
    if (this._sky && !this._skyTop) {   // 和 story-sky.js _skyBind 同一套；关了背景层或还没量到时它不建
      const W = wx.worklet
      this._skyTop = W.shared(0); this._skyGx = W.shared(0); this._skyGy = W.shared(0); this._skyBound = {}
    }
    c.link({ host: this, scroll: '.chfull__scroll', top: this._skyTop })
  },
  onStoryPic(e) {
    const { type, payload } = e.detail, i = Number(e.currentTarget.dataset.i), item = (this.data.chapterParas || [])[i]
    if (type === 'pic-seen' && !this._chapterReadCursor) storyContinuous.markSeen(this._runSessionScope(), 'pic:' + payload.id)
    if (type !== 'pic-fail' || !item || !item.pic || item.pic.id !== payload.id) return
    this._picOff = Object.assign({}, this._picOff, { [payload.id]: String(item.url) })
    this.setData({ ['chapterParas[' + i + '].pic']: null })   // 换回原来那张图，它自己会退回原图再试
  },

  /** 每次进来出发页都先出一次（网页 showBrief）。true = 这次还没出过；有没走完的一局，读到以后多一个「接着上次」 */
  _diceBrief() {
    if (!this.data.dice.on || this._diceBriefed) return false
    this._diceBriefed = true
    if (this.data.allDone && this._finSeen()) return false   // 走完、结算也看过的一局，照旧直接回到结尾
    if (this._diceP) this._diceP.then(() => this._diceKit && this._diceKit.createRunApi({ send, topicId: this.data.topicId, activityId: this.data.activityId || undefined, sessionId: (this._routeState || {}).sessionId || undefined }).state()).then((run) => {
      if (!run || !run.start || !this._dice || this._diceStage || !this.data.storyIntro.show) return
      this._dice.run(run)
      if (this._dice.resumeAt()) this.setData({ 'dice.back': true })
    }).catch(() => {})   // 读不到就不出这一行，「出发」照样能进
    return true
  },
  /** 站都走完、结尾还没掷：最后那一站在哪一章，服务器说了算；还没读到这一局，就看最后做完的那一站 */
  _diceLastChapter(nodes) {
    const at = this._dice && this._dice.resumeAt(), done = nodes.filter((n) => n.done).pop()
    const id = (at && at.chapterId) || (done && done.chapterId), card = id != null && (this.data.chapterCards || []).find((c) => String(c.id) === String(id))
    return card ? this._chapterFromCard(card) : null
  },
  onDiceBack() {
    const si = this.data.storyIntro
    if (!si.show || si.out || !this.data.dice.back) return
    this._diceResume = true
    this.startStoryIntro()
  },
  /** 重进：从这一章的章首读起，章名再出一次场（网页 echo.js resume → openChapter）。没做完的那一站不自己打开，点它才接着做。true = 接走了 */
  _diceTop(saved) {
    if (!(this.data.dice || {}).on || !(saved.pos || this.data.doneCount)) return false
    const next = (this.data.nodes || []).find((n) => !n.done), id = next && String(next.nodeId)
    if (id) { this._autoInlined = Object.assign({}, this._autoInlined, { [id]: true }); this._quizDid = Object.assign({}, this._quizDid, { [id]: true }) }
    this._fxAgain = 'enter:' + (this.data.chapter || {}).id
    this._landCurrent()
    return true
  },
  /** 从「接着上次」进来的不再飞一遍路线 */
  _diceDirect() {
    if (!this._diceResume) return false
    this._diceResume = false
    if (this.data.storyIntro.bg) this.setData({ 'storyIntro.bg': '' })
    return true
  },
  }
  return m
}

module.exports = { methods }
