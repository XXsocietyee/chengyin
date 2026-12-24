'use strict'
// 阿蓬发呆那 32 格放进一张贴图，路上换格只挪取哪一块，不用再画、读回、传上去。纸本、末世、城市共用；星尘那套图小，自己一次传。
// 整张图片直接交给显卡会当场再解一遍码，一口气占很久；所以一格一格画出来、读成数组、分着传。
// 票夹停着时裁好，数组留在内存里，游戏页拿去只管传，传完就清。两页是同一个脚本环境。
const ROWS = 4, COLS = 8, SLICE = 6, KEEP = 15000
let box = null, timer = null

const keyOf = (b) => [b.url || (b.img && b.img.src) || '', b.img && b.img.width, b.w, b.h].join()
/** 8 列 4 行、一格是整数、手机放得下，才走这条；不然给 null，照老样子一格格画 */
function fits(gl, b) {
  const im = b && b.img, most = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  return im && b.cols === COLS && b.w > 0 && b.w % 1 === 0 && b.h % 1 === 0 && b.w * COLS === im.width && b.h * ROWS <= im.height + 1 && im.width <= most && b.h * ROWS <= most ? { w: b.w * COLS, h: b.h * ROWS } : null
}
/** 做一会儿让一帧 */
const slicer = (rest) => { let t0 = Date.now(); return async () => { if (Date.now() - t0 > SLICE) { await rest(); t0 = Date.now() } } }

async function cut(b, make, rest) {
  const key = keyOf(b), tick = slicer(rest)
  if (box && box.key === key) return box.cells
  const c = make(b.w, b.h), x = c.getContext('2d'), cells = []
  for (let i = 0; i < COLS * ROWS; i += 1) {
    x.clearRect(0, 0, b.w, b.h); x.drawImage(b.img, i % COLS * b.w, Math.floor(i / COLS) * b.h, b.w, b.h, 0, 0, b.w, b.h)
    const d = x.getImageData(0, 0, b.w, b.h).data
    cells.push(new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); await tick()
  }
  c.width = c.height = 1
  box = { key, cells }
  return cells
}
/** 往 t 里填。t 是 fits() 那么大的空贴图；at 是第几个贴图位；last：这是游戏页，用完就清 */
async function fill({ gl, t, at, b, make, rest, last }) {
  const cells = await cut(b, make, rest), tick = slicer(rest)
  for (let i = 0; i < cells.length; i += 1) {
    gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, i % COLS * b.w, Math.floor(i / COLS) * b.h, b.w, b.h, gl.RGBA, gl.UNSIGNED_BYTE, cells[i])
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); await tick()
  }
  if (last) drop()
}
/** 第 i 格在贴图里的 [左, 上, 右, 下]，往里收半个点，不串到隔壁格 */
const uv = (b, i) => { const x = i % COLS, y = Math.floor(i / COLS), a = 0.5 / b.w, c = 0.5 / b.h; return [(x + a) / COLS, (y + c) / ROWS, (x + 1 - a) / COLS, (y + 1 - c) / ROWS] }
function drop() { box = null; if (timer) clearTimeout(timer); timer = null }
/** 票夹那半收了：换页的时候游戏页马上来拿；一直没人拿就清掉 */
function later() { if (!box) return; if (timer) clearTimeout(timer); timer = setTimeout(drop, KEEP); if (timer && timer.unref) timer.unref() }
module.exports = { fits, cut, fill, uv, drop, later, get held() { return !!box } }
