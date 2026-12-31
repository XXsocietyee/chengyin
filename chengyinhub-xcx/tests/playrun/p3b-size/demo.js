'use strict'
// 同一个题壳挂七种生产组件。整题提交的读档来自 Java 回归，详见 questions.js。
const { open } = require('../m5-0/stage')
const pics = Object.values(require('../m5-4/pics.json'))
const scenes = {}
for (const name of ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story']) {
  scenes[name] = {
    mount(env) {
      const { kit } = window.round
      if (name === 'image') kit.options.forEach((x, i) => { x.img = pics[i] })
      const P = open(env, {
        name, kit,
        host(world, p, box, props) {
          // 回放旧版整题回执，保留新版题面和掷骰主题。
          p.st.stop = undefined
          return world.mount('pages/playrun/components/q-shell', { ...props(), modern: true }, {
            act: e => { if (['kitaction', 'check'].includes(e.detail.type)) p.acts.push(e.detail) }, done: e => { p.done = e.detail }
          }, box)
        }
      })
      return P
    }
  }
}
module.exports = { scenes }
