'use strict'
// 只给真机对照，不进正式包。所有问位置的地方都过这里。globalData.diceOff 没写 mute 就直接给原来那个，什么都不做、不记。
// 写了 mute：从点下去到 start 回话后 HOLD 毫秒，问位置、问样式的都扣住，过了按原次序一条条放，都会回。只取画布节点和大小的照常问，不然题开不出来。
// 再写上 drain：回话时要是还有早先发出去、没回来的，先等它们回完再往下走（最多 WAIT 毫秒）。
// globalData.qm 每次开题一条：{ flying 回话那一刻还在路上的, wait 等了多久, held 扣住的, pass 放行的, late 放出去以后多久放完 }
const HOLD = 600, WAIT = 1500, GAP = 16, SAFE = 10000   // SAFE：一直没回话也不许扣着不放
const G = () => (typeof getApp === 'function' && (getApp() || {}).globalData) || {}
const has = (k) => String(G().diceOff || '').split(',').indexOf(k) >= 0
const now = () => Date.now()
let shut = false, letting = false, line = [], fly = new Map(), seq = 0, one = null, timer = 0, back = 0

const asks = (calls) => calls.some(([m, a]) => m === 'boundingClientRect' || m === 'scrollOffset' || (m === 'fields' && a[0] && (a[0].rect || a[0].scrollOffset || a[0].computedStyle || a[0].properties)))
const nameOf = (calls) => calls.filter(([m]) => m === 'select' || m === 'selectAll' || m === 'selectViewport').map(([m, a]) => a[0] || m).join('+').slice(0, 80)

function send(ctx, calls, cb) {
  const id = seq += 1, over = (r) => { fly.delete(id); if (cb) cb(r) }
  fly.set(id, [nameOf(calls), now()])
  try { let q = ctx.createSelectorQuery(); calls.forEach(([m, a]) => { q = q[m](...a) }); q.exec(over) } catch (e) {   // 问的那个已经拆了：照「量不到」回，别让人干等
    fly.delete(id); const n = calls.filter(([m]) => m === 'fields' || m === 'boundingClientRect' || m === 'scrollOffset' || m === 'node' || m === 'context')
    n.forEach(([, a]) => a.forEach((f) => { if (typeof f === 'function') f(null) })); if (cb) cb(n.map(() => null))
  }
}
/** 按原次序放，一条隔一拍；放的时候新来的排在后面 */
function letGo() {
  if (letting) return
  letting = true; const t = now(), it = one
  const next = () => {
    if (shut) { letting = false; return }
    const x = line.shift()
    if (!x) { letting = false; if (it) it.late = now() - t; return }
    send(...x); setTimeout(next, GAP)
  }
  next()
}
function open() { clearTimeout(timer); shut = false; letGo() }

function qm(ctx) {
  if (!has('mute') && !shut && !line.length) return ctx.createSelectorQuery()
  const calls = [], q = {}
  ;['in', 'select', 'selectAll', 'selectViewport', 'boundingClientRect', 'scrollOffset', 'fields', 'node', 'context'].forEach((m) => { q[m] = (...a) => { calls.push([m, a]); return q } })
  q.exec = (cb) => {
    if (asks(calls) && (shut || line.length)) {
      const g = G(), h = g.offHit = g.offHit || {}; h.mute = (h.mute || 0) + 1
      if (one) one.held.push([nameOf(calls), now() - one.at]); line.push([ctx, calls.slice(), cb]); return q
    }
    if (one && shut) one.pass.push([nameOf(calls), now() - one.at]); send(ctx, calls.slice(), cb); return q
  }
  return q
}
/** 点下去：开始扣 */
qm.tap = () => {
  if (!has('mute')) return
  const g = G(); one = { at: now(), back: 0, flying: [], wait: 0, held: [], pass: [], late: 0 }; (g.qm = g.qm || []).push(one)
  shut = true; back = 0; clearTimeout(timer); timer = setTimeout(open, SAFE)
}
/** start 回话。没开 mute 当场往下走 */
qm.back = (go) => {
  if (!shut || back) { go(); return }
  const g = G(), it = one, t = back = now(); it.back = t - it.at; it.flying = [...fly.values()].map(([n, at]) => [n, t - at])
  if (g.trail && g.trailMark) g.trailMark('在路上 ' + it.flying.length + ' 扣住 ' + it.held.length)
  const on = () => { it.wait = now() - t; clearTimeout(timer); timer = setTimeout(open, HOLD); go() }
  if (!has('drain') || !fly.size) { on(); return }
  const h = g.offHit = g.offHit || {}; h.drain = (h.drain || 0) + 1
  const look = () => { if (!fly.size || now() - t >= WAIT) on(); else setTimeout(look, 16) }; look()
}
module.exports = qm
