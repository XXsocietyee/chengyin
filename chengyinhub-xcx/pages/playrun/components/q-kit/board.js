'use strict'
const { pickCanvas, freeCanvas, loseContext } = require('../../core/canvas.js')

// 画布归题壳，画笔的贴图等只活一题。普通组件和二维退路仍用自己的节点。
const surfaces = new WeakMap()
const lost = shell => shell.surface?.gl?.isContextLost?.()

function align(kid) {
  const shell = kid.selectOwnerComponent()
  const { cv, canvas, box, squeeze, plated, locked, phase } = kid.data
  if (!shell?._ready || shell.data.reset) return
  const style = cv || canvas || (box && `top:${box.y}px;width:${box.w}px;height:${box.h}px`)
  if (!style) return
  const patch = { boardStyle: style }
  if (squeeze) {
    patch.boardScale = `transform:translateY(${squeeze.y * (1 - squeeze.k)}px) scale(${squeeze.k || 1})`
    patch.boardHidden = !!(plated && (!locked || phase === 'wrong'))
  }
  if (Object.keys(patch).some(k => shell.data[k] !== patch[k])) shell.setData(patch)
}

async function take(kid) {
  const shell = kid.selectOwnerComponent()
  if (!shell?._ready || shell.data.reset || shell._kid() !== kid) return null
  if (lost(shell)) {
    drop(shell)
    await new Promise(resolve => shell.setData({ swap: true }, () => shell.setData({ swap: false }, resolve)))
    if (!shell._ready || shell._kid() !== kid) return null
  }
  align(kid)
  const s = await acquire(shell, () => shell._kid() === kid)
  if (!s || shell.surface !== s || shell._kid() !== kid) return null
  kid._canvasNode = s.canvas
  return s
}

async function acquire(shell, active, miss) {
  if (!shell?._ready || shell.data.reset || !active()) return null
  if (!shell.surface) {
    const r = await pickCanvas(shell, '.qs__board')
    shell._canvasNode = null // 查询附带的绘制标记只给题组件，题壳只留 surface
    if (!shell._ready || shell.data.reset || !active()) return null
    if (!r || (miss && (r.w === 0 || r.h === 0))) {
      miss?.(r ? 'zero-size' : 'empty')
      return null
    }
    if (!shell.surface) {
      shell.surface = { canvas: r.canvas }
      surfaces.set(r.canvas, shell.surface)
    }
  }
  return shell.surface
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
module.exports = { surfaces, align, acquire, take, drop, reset, resume }
