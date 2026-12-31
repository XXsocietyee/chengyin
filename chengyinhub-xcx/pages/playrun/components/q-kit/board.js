'use strict'
const { query, trace } = require('../../../../utils/quiz-canvas.js')
const { freeCanvas, loseContext } = require('../../core/canvas.js')

// 画布归题壳，画笔的贴图等只活一题。普通组件和二维退路仍用自己的节点。
const surfaces = new WeakMap()
const lost = shell => shell.surface?.gl?.isContextLost?.()

function align(kid) {
  const shell = kid.selectOwnerComponent?.()
  const { cv, canvas, box, squeeze, plated, locked, phase } = kid.data
  if (!shell?._ready || shell.data.reset || kid.data.own) return
  const style = cv || canvas || (box && `top:${box.y}px;width:${box.w}px;height:${box.h}px`)
  if (!style) return
  const patch = { boardStyle: style }
  if (squeeze) {
    patch.boardScale = `transform:translateY(${squeeze.y * (1 - squeeze.k)}px) scale(${squeeze.k || 1})`
    patch.boardHidden = !!(plated && (!locked || phase === 'wrong'))
  }
  if (Object.keys(patch).some(k => shell.data[k] !== patch[k])) shell.setData(patch)
}

async function take(kid, selector) {
  const shell = kid.selectOwnerComponent?.()
  const job = kid._boardJob = {}
  const active = () => kid._boardJob === job && !shell?.data.reset
  if (!kid.data.own && shell?._ready && shell._kid() === kid) {
    if (lost(shell)) {
      drop(shell)
      await new Promise(resolve => shell.setData({ swap: true }, () => shell.setData({ swap: false }, resolve)))
      if (!active()) return
    }
    align(kid)
    if (!shell.surface) {
      const r = await query(kid, '.qs__board', shell)
      if (!active()) return
      if (r && shell._ready && shell._kid() === kid && !shell.surface) {
        shell.surface = r
        surfaces.set(r.canvas, r)
      }
    }
    if (shell.surface) {
      kid._canvasNode = shell.surface.canvas
      return shell.surface
    }
  } else if (!kid.data.own) trace(shell?._ready ? 'wrong-piece' : 'no-owner', selector)
  if (!active()) return
  const r = await query(kid, selector)
  if (!active()) return
  kid._canvasNode = r?.canvas
  return r
}

function drop(shell) {
  const s = shell.surface
  if (!s) return
  shell.surface = null
  surfaces.delete(s.canvas)
  loseContext(s.gl)
  freeCanvas(s.canvas)
}

function reset(shell) {
  const kid = shell._kid()
  const keep = kid?.save?.(true)
  if (kid?.close) kid.close(true)
  else if (kid?.drop) kid.drop()
  else kid?._free?.()
  drop(shell)
  // fail 可能同步返回。先让旧节点真的撤掉，再恢复，避免两笔更新合并。
  const gone = new Promise(resolve => shell.setData({ reset: true }, resolve))
  return () => gone.then(() => {
    if (shell._ready) shell.setData({ reset: false, keep: keep || shell.data.keep })
  })
}

function resume(shell) {
  if (lost(shell)) reset(shell)()
}
module.exports = { trace, surfaces, align, take, drop, reset, resume }
