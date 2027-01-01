'use strict'
// Q330 单项复验。只在本页保存选项，回包延后仍走原来的归属和时序检查。
const groups = [
  ['0 原样', '1 关面板毛玻璃', '2 关内容模糊', '3 关内层上移', '4 关内层淡入', '更多 →'],
  ['5 关滚动区淡入', '6 关暗幕渐变', '7 关凝水纹理', '8 暂停雨丝', '9 暂停云电', '回包 →'],
  ['10 延后 theme/state', '11 延后 casebook', '12 入场等待加 500ms', '13 关正文渐隐遮罩', '14 撤内容 z-index', '0 原样']
]

function enabled(p) {
  const d = p.data
  if (p.renderer !== 'webview' || !d.dice?.on || d.dice.look !== 'survival' || d.carol) return false
  return ['develop', 'trial'].includes(wx.getAccountInfoSync?.()?.miniProgram?.envVersion)
}

function choose(i = 0) {
  const p = this
  if (!enabled(p)) return
  const itemList = groups[i]
  wx.showActionSheet({ itemList, success({ tapIndex }) {
    if (p._playDisposed) return
    const title = itemList[tapIndex], n = parseInt(title, 10)
    if (isNaN(n)) return choose.call(p, i + 1)
    p.setData({ bagLab: n })
    wx.showToast({ title, icon: 'none', duration: 1000 })
  } })
}

function open(p) {
  if (!enabled(p)) return null
  const n = p.data.bagLab || 0, t0 = Date.now()
  function mark(ev, key = '', stamp = 0) {
    const t = Date.now()
    console.info('[bag-open]', JSON.stringify({ n, t, dt: t - t0, ev, key, stamp }))
  }
  mark('tap', p.data.wfxKind || '')
  return { n, mark, reply(id, pending) {
    return pending.then(value => {
      mark('reply', id)
      if (n !== id) return value
      return new Promise(resolve => setTimeout(() => {
        mark('resume', id)
        resolve(value)
      }, 1200))
    })
  } }
}
module.exports = { choose() { choose.call(this) }, open }
