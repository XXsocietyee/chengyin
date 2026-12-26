'use strict'
// 护照上那张票、交回票夹的那一行只认 imgUrl。主题、场次没填主封面、只有轮播图的，这里补上第一张（取法同票夹页 ticketCover）。
// 放在故事页而不是 playrun/story/wallet.js：掷骰那个分包已经满了。同伴席位那份只有 topicCover，要后端补。
function fill(t) {
  if (!t || String(t.imgUrl || '').trim() || !t.imgArr) return
  const src = String(t.imgArr).replace(/[[\]"]/g, '').split(/[,;]/).map((v) => v.trim()).find((v) => v && !/^(null|undefined)$/i.test(v))
  if (src) t.imgUrl = getApp().getImgUrl(src)
}

// r：/api/registration/info 或 /list 的回应体
function withCover(r) {
  const d = (r && r.data) || {}
  ;[].concat(d.rows || d).forEach((q) => { if (q) { fill(q.cmsTopic); fill(q.cmsActivity) } })
  return r
}

module.exports = withCover
