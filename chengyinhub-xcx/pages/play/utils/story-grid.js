'use strict'

// 只认作者选择的九宫格，不按图片数量猜版式。
module.exports = function storyGrid(block) {
  if (block.type !== 'gallery' || block.layout !== 9 || !Array.isArray(block.images)) return null
  const urls = block.images.map(im => im && im.url).filter(url => typeof url === 'string' && url.trim()).slice(0, 9)
  return urls.length ? { kind: 'grid', urls, slots: urls.map((_, k) => ({ k })), altText: typeof block.altText === 'string' ? block.altText.trim() : '' } : null
}
