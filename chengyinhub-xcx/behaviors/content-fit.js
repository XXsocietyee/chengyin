/**
 * behaviors/content-fit.js —— 弹层高度跟内容走(业主 2026-12-05)
 *
 * 挂在 cy-sheet / cy-modal 上。弹层里的内容一换(页签、步骤、展开一段),弹层从当前高度滑到新高度,
 * 一次连续动作;底部按钮不动。几何与弹簧在视图层(utils/wxs/fit.wxs),这里只负责「告诉它要变了」。
 *
 * 三个入口,任选其一:
 *   1. 弹层里直接放 <cy-tabs>:切页签时 cy-tabs 自己通知(relations),宿主一行不用写;
 *   2. 手写的页签 / 步骤:换内容的 setData **之前**调 sheet.contentWillChange(dir)
 *      (dir:1 = 往后,-1 = 往前,不传 = 不带方向);内容已经换完才知道的调 contentDidChange();
 *   3. 纯模板:<cy-sheet content-key="{{state}}">,key 一变就盯高度。
 * 包在 <cy-pane> 里的内容会同时从方向一侧滑入;不包就只有高度在动。
 *
 * 默认开(fit=true)。fit="{{false}}" 关掉;长滚动正文(已到最高档)、fixed 档、full 变体高度本来就不变,不受影响。
 * 减动效下不滑:高度一步到位,cy-pane 只做 150ms 淡入。
 */
const define = typeof Behavior === 'function' ? Behavior : (o) => o

/** 页签顺序 → 方向:去后面的页签 1,回前面 -1,找不到任一端 0(纯函数,cy-tabs 与手写页签共用)。 */
function tabDirection(keys, from, to) {
  const list = Array.isArray(keys) ? keys : []
  const a = list.indexOf(from)
  const b = list.indexOf(to)
  if (a < 0 || b < 0 || a === b) return 0
  return b > a ? 1 : -1
}

const contentFit = define({
  properties: {
    fit: { type: Boolean, value: true },
    contentKey: { type: String, value: '' },
  },
  data: { _fitCmd: 0 },
  lifetimes: {
    detached() { this._fitPanes = [] },
  },
  methods: {
    /** 内容马上要换。先让 cy-pane 落到起点(同一帧里新内容出现时已在起点),再让视图层开始盯高度。 */
    contentWillChange(dir) {
      if (!this.data._render || this.data._closing) return false
      // 分页弹层(cy-sheet pages>1):高度由分页自己跟着进度走,页签只改 page,这里不再另起一次
      if (this.data.pages > 1) return false
      const d = dir > 0 ? 1 : (dir < 0 ? -1 : 0)
      const panes = this._fitPanes || []
      panes.forEach((pane) => { if (pane && typeof pane.play === 'function') pane.play(d) })
      this.setData({ _fitCmd: this.data._fitCmd + 1 })
      return true
    },
    /** 内容已经换了(异步结果落地之后才知道):只盯高度,不重播内容入场。 */
    contentDidChange() {
      if (!this.data._render || this.data._closing) return false
      this.setData({ _fitCmd: this.data._fitCmd + 1 })
      return true
    },
    _linkFitPane(pane) {
      if (!this._fitPanes) this._fitPanes = []
      if (this._fitPanes.indexOf(pane) < 0) this._fitPanes.push(pane)
    },
    _unlinkFitPane(pane) {
      const list = this._fitPanes || []
      const at = list.indexOf(pane)
      if (at >= 0) list.splice(at, 1)
    },
  },
})

/** 弹层一侧的 relations(Behavior 里声明 relations 的支持度不一,由组件定义直接展开)。 */
function popupRelations() {
  // _noteSwitch:cy-sheet 用来判断「这是带切换的弹窗」(默认悬浮卡);cy-modal 没有它
  const note = (vm, d) => { if (typeof vm._noteSwitch === 'function') vm._noteSwitch(d) }
  return {
    '../tabs/index': {
      type: 'descendant',
      linked() { note(this, 1) },
      unlinked() { note(this, -1) },
    },
    '../pane/index': {
      type: 'descendant',
      linked(target) { this._linkFitPane(target); note(this, 1) },
      unlinked(target) { this._unlinkFitPane(target); note(this, -1) },
    },
  }
}

/** 弹层内子组件(cy-tabs / cy-pane)一侧的 relations:记住自己在哪个弹层里。 */
function childRelations() {
  const link = {
    type: 'ancestor',
    linked(target) { this._fitPopup = target },
    unlinked(target) { if (this._fitPopup === target) this._fitPopup = null },
  }
  return { '../sheet/index': Object.assign({}, link), '../modal/index': Object.assign({}, link) }
}

/**
 * 手写页签 / 步骤用:换内容的 setData 之前调一次。找不到弹层(单测里的假页面、弹层还没挂载)就什么都不做。
 * 每次切换一下轻触感(减动效下不震),滑动过程中不再震。
 * @param {object} host     页面或组件实例
 * @param {string} selector 弹层选择器,如 '#tb-sheet'
 * @param {number} dir      1 = 往后,-1 = 往前
 */
function announceContentChange(host, selector, dir) {
  const popup = host && typeof host.selectComponent === 'function' ? host.selectComponent(selector) : null
  if (!popup || typeof popup.contentWillChange !== 'function') return false
  if (!popup.contentWillChange(dir)) return false
  require('../utils/motion.js').haptic({ reducedMotion: require('../utils/motion-preference.js').readReducedMotion() })
  return true
}

// Behavior() 在真机上返回的是标识串,不能往上挂属性 —— 一律按具名导出
module.exports = { contentFit, tabDirection, popupRelations, childRelations, announceContentChange }
