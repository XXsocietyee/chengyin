'use strict'
// 同开场的 OSM 烘图（tools/map-bake/bake.html 已去掉路线和站点），只读北向平面图。
// 保留水面、街巷和字的相对明暗；纸本把深底转成纸色，另外三套保留夜景。
const W = 620

function tone(ctx, look, H) {
  const image = ctx.getImageData(0, 0, W, H), a = image.data
  const paper = look === 'paper'
  let min = 255, max = 0, light = 0
  for (let i = 0; i < a.length; i += 64) {
    if (!a[i + 3]) continue
    min = Math.min(min, a[i + 1])
    max = Math.max(max, a[i + 1])
    light += a[i + 1]
  }
  if (max - min < 12) return false
  const pale = light > a.length / 64 * 128
  // 沿用 dice-card.wxss 的卡底、城市线色与 run-map/film.js 的 tint。
  const bg = paper ? [233, 220, 188] : look === 'survival' ? [26, 36, 49] : look === 'cyber' ? [10, 12, 31] : [13, 22, 54]
  const ink = paper ? [52, 34, 24] : look === 'cyber' ? [37, 226, 226] : look === 'survival' ? [226, 234, 246] : [214, 226, 255]
  const water = paper ? [70, 130, 126] : [70, 110, 190]
  const river = [53, 78, 97]
  // 深、浅烘图的河面蓝通道都高于红色。保持抗锯齿，不重建几何。
  for (let i = 0; i < a.length; i += 4) {
    const delta = a[i + 2] - a[i]
    const blue = Math.min(.72, Math.max(0, (delta - (pale ? 8 : 30)) / 40))
    // 末世只压水域。烘图水面的绿红差约 30，主路约 19，边缘按色差过渡。
    const wet = look === 'survival' ? Math.max(0, Math.min(1, (a[i + 1] - a[i] - 19) / 10)) : 0
    const f = Math.min(1, Math.max(0, (pale ? 255 - a[i + 1] : a[i + 1] - 16) / 110))
    for (let j = 0; j < 3; j++) a[i + j] = (bg[j] + (ink[j] - bg[j]) * f) * (1 - blue) + (water[j] + (river[j] - water[j]) * wet) * blue
  }
  ctx.putImageData(image, 0, 0)
  return true
}

function mark(g, look, colors, H) {
  const x = W / 2, y = H / 2, paper = look === 'paper', city = look === 'cyber'
  const edge = paper ? '#fff6e4' : '#121317' /* ds-ok 站卡墨色 */
  const accent = paper ? '#9e2c1e' : look === 'stardust' ? '#ffe9c4' : colors.a /* ds-ok 路线图站印和灯 */
  g.lineWidth = 4
  g.strokeStyle = edge
  g.fillStyle = accent
  g.shadowColor = city || look === 'stardust' ? accent : edge
  g.shadowBlur = city ? 22 : 10
  g.beginPath()
  if (city || paper) {
    g.moveTo(x - 21, y - 52)
    g.lineTo(x + 21, y - 52)
    g.lineTo(x + 21, y - 14)
    g.lineTo(x + 10, y - 14)
  } else g.arc(x, y - 32, 21, Math.PI * .8, Math.PI * 2.2)
  g.lineTo(x, y)
  if (city || paper) { g.lineTo(x - 10, y - 14); g.lineTo(x - 21, y - 14) }
  g.closePath()
  g.stroke()
  g.fill()
  g.shadowBlur = 0
  g.fillStyle = edge
  if (city) g.fillRect(x - 9, y - 42, 18, 18)
  else { g.beginPath(); g.arc(x, y - 33, 8, 0, Math.PI * 2); g.fill() }
  const credit = '© OpenStreetMap 贡献者'
  g.font = (look === 'survival' ? 23 : 21) + 'px "PingFang SC","Noto Sans CJK SC",sans-serif'
  g.textAlign = 'right'
  g.fillRect(W - g.measureText(credit).width - 40, H - 34, W, 34)
  g.fillStyle = paper ? '#2a1a16' : '#f4f1ea' /* ds-ok 站卡字色 */
  g.fillText(credit, W - 28, H - 10)
}

// 清单用逻辑像素，OSS 裁框用原图像素。先裁再缩，绝不在飞越的缩图地址上追加参数。
function smallImage(raw, point, span, pr, H) {
  const w = Math.round(span * pr), h = Math.round(w * H / W)
  const x = Math.round(point.x * pr - w / 2), y = Math.round(point.y * pr - h / 2)
  const src = raw + '?x-oss-process=image/crop,x_' + x + ',y_' + y + ',w_' + w + ',h_' + h + '/resize,w_' + W + '/quality,q_85'
  return new Promise(resolve => wx.getImageInfo({ src, fail: () => resolve(), success: r => {
    resolve(r?.width <= W && r.width >= W / 2 && Math.abs(r.height - r.width * H / W) <= 2 ? r.path : null)
  } }))
}

async function render({ L, src, crop, point, span, look, colors, live, within, narrow }) {
  if (!live()) return
  const H = narrow ? 196 : 256
  if (crop) {
    src = await within(smallImage(crop, point, span, L.pr, H), 6000).catch(() => null)
    if (!src) return false
    if (!live()) return
  }
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: W, height: H })
  let im
  try {
    im = canvas.createImage()
    const ok = await within(new Promise(resolve => {
      im.onload = () => resolve(true)
      im.onerror = () => resolve(false)
      im.src = src
    }), 1500)
    if (!live()) return
    if (!ok) return crop ? false : undefined
    const ctx = canvas.getContext('2d')
    if (crop) ctx.drawImage(im, 0, 0, im.width, im.height, 0, 0, W, H)
    else {
      const k = im.width / L.W, v = im.height / L.H, high = span * H / W
      if (!(Math.abs(k / v - 1) < .01 && span * k >= W / 2)) return
      ctx.drawImage(im, (point.x - span / 2) * k, (point.y - high / 2) * v, span * k, high * v, 0, 0, W, H)
    }
    if (!tone(ctx, look, H)) return crop ? false : undefined
    mark(ctx, look, colors, H)
    return await within(new Promise((resolve, fail) => wx.canvasToTempFilePath({
      canvas, fileType: 'png', success: r => resolve(r.tempFilePath), fail
    })), 3000)
  } finally {
    canvas.width = canvas.height = 1
    if (im) { im.onload = im.onerror = null; im.src = '' }
  }
}
module.exports = { render }
