'use strict'

const { readOwnAsset } = require('../../../../utils/transport/upload-client.js')

// 仅用于作者从编辑器直达的单章预览。普通玩家不能使用上传者的素材接口。
module.exports = function previewPictures(blocks, app, current, done) {
  const cells = new Map()
  for (const block of blocks) {
    if (block.type !== 'gallery' && block.type !== 'dream') continue
    for (const image of block.images || []) {
      const match = /^media-asset:([1-9]\d{0,18})$/.exec(image.url)
      if (!match) continue
      if (!cells.has(match[1])) cells.set(match[1], [])
      cells.get(match[1]).push(image)
    }
  }
  if (!cells.size) return done()
  const queue = Array.from(cells.keys())
  let remaining = queue.length, closed = false
  function close() {
    closed = true
    done()
  }
  function next() {
    if (closed) return
    if (!current()) return close()
    const id = queue.shift()
    if (!id) return
    let settled = false
    function finish(res) {
      if (closed || settled) return
      settled = true
      if (!current()) return close()
      const data = res && res.code == 200 && res.data
      if (data && String(data.assetId) === id && data.reviewState === 'APPROVED' &&
          data.mediaType === 'IMAGE' && /^https?:\/\//i.test(data.url)) {
        const url = app.getImgUrl(data.url)
        if (url) cells.get(id).forEach(image => { image.url = url })
      }
      if (--remaining === 0) close()
      else next()
    }
    readOwnAsset(app.sendRequest.bind(app), id, finish, () => finish(null))
  }
  for (let i = 0; i < Math.min(3, cells.size); i++) next()
}
