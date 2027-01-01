'use strict'
// 用真实题组件和外壳，动作经组件事件提交。这里复用 m5 的样题和回执，后端另跑。
const { open, KITS } = require('../m5-0/stage')
const { probe } = require('../sizes/probe')
const photos = ['clock', 'radio', 'tape-a', 'postcard']
const scenes = {}
for (const name of ['choice', 'choice-dot', 'image', 'order', 'spell', 'match', 'sorting', 'story']) {
  scenes[name] = { mount(env) {
    const kit = name === 'image' ? { options: KITS.image.kit.options.map((o, i) => ({
      ...o, img: location.origin + '/assets/sample/' + photos[i] + '.jpg'
    })) } : {}
    const P = open(env, { name, kit })
    const kid = P.kid
    const go = ms => SHOT.to(SHOT.t + ms)
    const tap = (method, dataset) => kid()[method]({ currentTarget: { dataset } })
    const wait = async (fn, what) => {
      for (let t = 0; t < 20000; t += 100) {
        if (fn()) return
        await go(100)
      }
      throw Error(name + ' 等不到' + what + ' ' + P.s.data.phase)
    }
    P.measure = () => probe(P, env.root, env.W, env.H)
    P.hint = async () => {
      P.hints.push('留意最后一行。')
      P.put()
      await go(900)
    }
    P.tryOne = async (right, capture) => {
      const before = P.acts.length
      const pick = async () => {
        await go(180)
        if (capture) await window.selected()
      }
      if (name === 'order') {
        const ids = () => kid().game.model.g.s.slice().sort((a, b) => a.slot - b.slot).map(s => s.id)
        const want = KITS.order.answer.slice()
        if (!right) [want[1], want[2]] = [want[2], want[1]]
        for (let slot = 0; slot < want.length; slot++) {
          const j = ids().indexOf(want[slot])
          if (j === slot) continue
          tap('onKey', { slot: j })
          await pick()
          capture = false
          tap('onKey', { slot })
          await go(500)
        }
        tap('onRun', {})
      } else if (name === 'match') {
        const pair = async (l, r) => {
          tap('onKey', { left: false, i: r })
          await pick()
          capture = false
          tap('onKey', { left: true, i: l })
        }
        if (right) {
          for (let i = 0; i < 4; i++) {
            await pair(i, i)
            await wait(() => P.acts.length > before + i, '连线提交')
            P.judge()
            await go(1800)
          }
          return
        }
        await pair(0, 1)
      } else if (name === 'sorting') {
        for (let turn = 0; turn < 3; turn++) {
          const state = () => kid()._e.model.G
          const { round, L, lock } = state()
          for (let i = lock; i < L.rows.length; i++) {
            const yes = KITS.sorting.answer.placement[L.rows[i].id] === 'b' + (round + 1)
            if (!state().L.rows[i].side) tap('onTap', { i })
            if ((state().L.rows[i].side > 0) !== (yes !== (!right && i === L.rows.length - 2))) tap('onTap', { i })
          }
          await pick()
          capture = false
          await go(500)
          tap('onTap', { i: -1 })
          await wait(() => P.acts.length > before + turn, '分类提交')
          P.judge()
          if (!right) return
          await wait(() => P.s.data.st.read || (kid() && state().ph === 'draw' && state().round !== round), '下一组')
          if (P.s.data.st.read) return
          await go(800)
        }
        return
      } else if (name === 'spell') {
        const pl = kid().play
        const model = pl.model
        for (const v of model.vs) if (v.tile) pl.tiles.tap(model.tiles.indexOf(v.tile))
        for (const v of model.vs) {
          pl.tapGap(model.vs.indexOf(v))
          pl.tiles.tap(model.tiles.findIndex(t => t.t === (right ? '渡口' : '渡头')[v.slot] && !t.v))
          await pick()
          capture = false
        }
        pl.tapGap(0)
      } else {
        const i = KITS[name][right ? 'right' : 'wrong'].index
        const method = ['choice', 'image'].includes(name) ? 'onPick' : 'onTap'
        tap(method, { i })
        await pick()
      }
      await wait(() => P.acts.length > before, '提交')
      P.judge()
    }
    P.doneReading = () => wait(() => P.s.data.st.read && P.s.data.view.show, '回复')
    return P
  } }
}
// P3a 默认用旧题壳。新版确认后再交，答对回执由 Node 从 Java 回归记录读取。
for (const name of ['choice', 'image', 'match', 'sorting']) {
  const key = name === 'choice' ? 'choice-result' : name + '-wrong'
  scenes[key] = { mount(env) {
    const { kit, modern } = window.round
    const P = open(env, { name, kit, host(world, p, box, props) {
      // 录制的是整题回执，不能走逐项判题。
      p.st.stop = undefined
      return world.mount('pages/playrun/components/q-shell', { ...props(), modern }, {
        act: e => { if (e.detail.type === 'kitaction') p.acts.push(e.detail) }
      }, box)
    } })
    P.measure = () => probe(P, env.root, env.W, env.H)
    P.submitWrong = require('./wrong').submitWrong
    // 快进时每 200ms 交清这一批 WebGL 绘制，避免在截图时才排空。
    P.advance = async ms => {
      for (let left = ms; left > 0; left -= 200) {
        await SHOT.to(SHOT.t + Math.min(200, left))
        const kid = P.kid()
        const gl = kid?.st?.gl || kid?._e?.canvas?.getContext('webgl')
        if (gl) {
          gl.finish()
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
          if (gl.isContextLost()) throw Error('快进时丢失 WebGL 上下文')
        }
      }
    }
    return P
  } }
}
module.exports = { scenes }
