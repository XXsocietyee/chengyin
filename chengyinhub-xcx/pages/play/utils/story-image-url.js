'use strict'

const imageUrl = require('../../../utils/image-url.js')

// 旧缓存可能仍有素材号。保留它的位置，不把它当作下载地址。
function photos(images) {
  return images.filter(im => im && (im.unavailable === true || typeof im.url === 'string' && im.url.trim()))
    .map(im => im.unavailable || /^media-asset:/i.test(im.url.trim()) ? { ...im, url: '', unavailable: true } : im)
}

// 先沿用公共的缩略图重试。原图也失败才收起该格，忽略翻章后迟到的事件。
function onImgRenditionError(e) {
  const before = this.data.imgCtx
  imageUrl.onImgRenditionError.call(this, e)
  const ds = e && e.currentTarget && e.currentTarget.dataset
  if (!ds || !ds.grid || this.data.imgCtx !== before || !/^[0-8]$/.test(ds.slot)) return
  const pos = /^(?:chapterPrior\[(\d+)\]\.items|chapterParas)\[(\d+)\]$/.exec(ds.grid)
  if (!pos) return
  const rows = pos[1] == null ? this.data.chapterParas : this.data.chapterPrior[pos[1]]?.items
  const item = rows && rows[pos[2]]
  if (item && item.kind === 'grid' && item.urls[ds.slot] === ds.raw)
    this.setData({ [ds.grid + '.slots[' + ds.slot + '].failed']: true })
}

module.exports = { photos, wxsContext: imageUrl.wxsContext, onImgRenditionError }
