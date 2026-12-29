'use strict'
const { open } = require('../m5-0/stage')
const { choiceStyle } = require('../../../pages/playrun/core/look')
const { skin } = require('../../../pages/playrun/skins')

function scene(dice) {
  return { mount(env) {
    env.root.style.background = skin(env.look, env.pal, dice).bg
    return open(env, {
      name: choiceStyle(env.look),
      host(w, p, box, props) {
        return w.mount('pages/playrun/components/q-shell', {
          ...props(), modern: true, run: dice ? props().run : null
        }, { act: e => p.acts.push(e.detail) }, box)
      }
    })
  } }
}
module.exports = { scenes: { plain: scene(false), dice: scene(true) } }
