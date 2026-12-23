// 截图用的小台子：故事流里的一章，按钮路用真的 dice-plain.wxml、真的页面样式
const P = require('../../../../pages/play/utils/dice-plain.js')
const T = require('../../../../pages/play/utils/theme-look.js')
Component({
  properties: { look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, run: { type: null, value: null }, paras: { type: null, value: null }, ending: Boolean, lost: Boolean },
  data: { cls: '', list: [], dice: {} },
  lifetimes: { attached() { this.draw() } },
  observers: { 'look, run, paras, ending, lost'() { this.draw() } },
  methods: {
    draw() {
      const { look, run, paras, ending, lost } = this.data
      if (!paras) return
      this.setData({ cls: T.lookClass({ style: look.toUpperCase() }), list: paras, dice: { plain: run ? P.blocks(run, paras, { id: 702, ending }).map((b) => ({ ...b, ps: (b.text || []).map((t, k) => ({ k, t })) })) : [], lost, wait: false } })
    },
    noop() {}, onPlainTap() {}, onDiceAgain() {},
  },
})
