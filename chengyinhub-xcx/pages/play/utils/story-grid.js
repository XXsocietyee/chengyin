'use strict'

// 旧缓存可能仍有素材号。保留它的位置，不把它当作下载地址。
function photos(images) {
  return images.filter(im => im && (im.unavailable === true || typeof im.url === 'string' && im.url.trim()))
    .map(im => im.unavailable || /^media-asset:/i.test(im.url.trim()) ? { ...im, url: '', unavailable: true } : im)
}

// 只认作者选择的九宫格，不按图片数量猜版式。
module.exports = function storyGrid(block) {
  if (block.type !== 'gallery' || block.layout !== 9 || !Array.isArray(block.images)) return null
  const urls = photos(block.images).slice(0, 9).map(im => im.url)
  return urls.length ? { kind: 'grid', urls, slots: urls.map((_, k) => ({ k })), altText: typeof block.altText === 'string' ? block.altText.trim() : '' } : null
}
module.exports.photos = photos
