'use strict'
const { open } = require('../m5-0/stage')
function scene(name, reader = false, modern = true) {
  return {
    mount(env) {
      return open(env, {
        name,
        host(w, p, box, props) {
          wx.getAppBaseInfo = () => ({ fontSizeSetting: 26 })
          wx.checkIsOpenAccessibility = ({ success }) => success({ open: reader })
          return w.mount('pages/playrun/components/q-shell', { ...props(), modern }, {
            act: e => p.acts.push(e.detail), done: e => { p.done = e.detail }
          }, box)
        }
      })
    }
  }
}
module.exports = { scenes: {
  dot: scene('choice-dot'), sort: scene('order', true), drag: scene('order'), classic: scene('order', true, false)
} }
