// 数字变化弹一下(2026-12-05,liquid-rebound 原型 §10「数字」)
//
// 角标 / 计数换了一个数时,数字所在的块先在 80ms 内胀到 1.15,再走弹跳档落回 1 —— 全程 transition,
// 不开 @keyframes(motion-property-ratchet)。样式在 style/count-pop.wxss:宿主节点挂
//   class="cy-count-pop {{_pop ? 'is-pop' : ''}} {{reducedMotion ? 'cy-count-pop--reduced' : ''}}"
// 隔离组件自己 @import 那份 wxss。减少动态效果:不缩放,只做 150ms 的淡一下。
// 调用方在「数字真的变了、而且不是首次出现」时调 this.popCount();首帧不弹。
const define = typeof Behavior === 'function' ? Behavior : (o) => o

// 胀起那一程 = --cy-motion-press(80ms)的 JS 镜像;到点摘 is-pop,基态的弹跳档 transition 接手落回
const POP_IN_MS = 80

const countPop = define({
  data: { _pop: false },
  lifetimes: {
    detached() {
      if (this._countPopTimer) { clearTimeout(this._countPopTimer); this._countPopTimer = null }
    },
  },
  methods: {
    popCount() {
      if (this._countPopTimer) clearTimeout(this._countPopTimer)
      this.setData({ _pop: true })
      this._countPopTimer = setTimeout(() => {
        this._countPopTimer = null
        this.setData({ _pop: false })
      }, POP_IN_MS)
    },
  },
})
// Behavior() 在真机上返回的是标识串,往上挂属性会在严格模式下抛错、整个角标组件加载失败 —— 按具名导出
module.exports = { countPop, POP_IN_MS }
