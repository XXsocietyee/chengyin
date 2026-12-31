'use strict'
const { open } = require('../m5-0/stage')
module.exports = { scenes: {
  fourth: {
    mount(env) {
      return open(env, {
        name: 'choice', walk: true,
        host(w, p, box) {
          return w.mount('pages/playrun/components/q-shell', window.fourth, {
            act: e => p.acts.push(e.detail)
          }, box)
        }
      })
    }
  }
} }
