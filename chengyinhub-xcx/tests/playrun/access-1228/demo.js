'use strict'
const { open } = require('../m5-0/stage')
module.exports = { scenes: { dot: {
  mount(env) {
    return open(env, {
      name: 'choice-dot',
      host(w, p, box, props) {
        wx.getAppBaseInfo = () => ({ fontSizeSetting: 26 })
        return w.mount('pages/playrun/components/q-shell', { ...props(), modern: true }, {
          act: e => p.acts.push(e.detail), done: e => { p.done = e.detail }
        }, box)
      }
    })
  }
} } }
