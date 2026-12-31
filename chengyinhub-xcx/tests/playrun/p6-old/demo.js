'use strict'
// 真实 q-shell 和题组件在浏览器画布上绘制。属性来自实际普通局打开题面后的数据。
const { open } = require('../m5-0/stage')
module.exports = {
  scenes: {
    question: {
      mount(env) {
        const { kind, props } = window.questionInput
        return open(env, {
          name: kind,
          host(world, state, box) {
            return world.mount('pages/playrun/components/q-shell', props, {}, box)
          }
        })
      }
    }
  }
}
