'use strict'
// 四套进场要的东西都在这儿备：这个主题的颜色、玩家这个主题真的骰子、玩家的宠物。票夹和游戏页用同一份。
// 骰子用掷骰那一屏自己的引擎现烤（../run 是 pages/playrun 的副本，scripts/shared-copies.json 生成；这样票不等那个大分包就能飞），站的地方、大小、亮暗和那一屏没掷时一样。
const NEAR = 5, FAR = 6.78, UP = [1.629, 2.183], BIG = 640, SMALL = 360, LEFT = 656   // 两颗各裁多宽（世界单位）、中心多高；图是 1024×640，近的在左
const NEED = 11   // 没开局时远处那颗写几，和合同的默认一样
const NET = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/finale-enter/'
const actOf = (style) => (style === 'STARDUST' ? 'talk' : 'idle')
const PALS = ['red', 'yellow', 'blue', 'white']
const { OFF } = require('./run.js')

/** look_json → 配色，和 pages/play/utils/dice-run.js 的 palOf 一个口径 */
function palOf(json) {
  let p = ''
  try { p = String((JSON.parse(json || '{}') || {}).palette || '').toLowerCase() } catch (e) { p = '' }
  return PALS.includes(p) ? p : 'default'
}
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const miss = (what) => Object.assign(new Error(what + '没取到'), { net: true })   // 断网、没下来：不是这台手机不行
const pic = (canvas, src) => new Promise((give, drop) => {
  const im = canvas.createImage()
  const finish = (ok) => {
    im.onload = im.onerror = null
    if (ok) give(im); else drop(miss('图'))
  }
  im.onload = () => finish(true); im.onerror = () => finish(false); im.src = src
})

/** 在 gl 上烤两颗，读成一张二维画布。画完把 gl 的状态还原。场景收掉时画笔要留着（free(true)）：这块画布接着要演进场 */
async function bake({ gl, W, H, look, pal, make, rest, cache }, check) {
  check()
  // 只在同一次进场的前后半共用，不改动仍在使用的画布。
  const key = [look, pal, W, H].join(), sheet = cache && cache.sheet
  if (sheet && sheet.key === key) return sheet
  const [{ createScene }, { makeDie, restDie }] = [require('../run/components/run-die/engine/scene.js'), require('../run/components/run-die/engine/die.js')]
  const k = Math.min(3, gl.getParameter(gl.MAX_TEXTURE_SIZE) / H, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) / H)
  const cv = { width: 1, height: 1, getContext: () => gl }, S = createScene({ canvas: cv, W, H, dpr: k, look, pal, reduced: true, clock: { now: () => 0, raf: () => 0, caf() {} }, canvas2d: make })
  cv.width = Math.floor(W * k); cv.height = Math.floor(H * k)
  const v = S.view, D = [v.dist(v.Y(0.93)), v.dist(v.Y(0.4)) - 5], X = [0, W * D[1] / v.f * 0.25]
  const t = gl.createTexture(), z = gl.createRenderbuffer(), f = gl.createFramebuffer()
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, cv.width, cv.height)
  const on = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z) }
  const out = make(1024, BIG), x = out.getContext('2d'), box = []
  try {
    for (let i = 0; i < 2; i += 1) {
      const die = i ? restDie(S, { n: NEED, d: D[1], x: X[1], scale: 1.34 }) : makeDie(S, {}), side = i ? SMALL : BIG
      die.heat(i ? 0.72 : 0.1)
      if (die.seen) die.seen()   // 等着扔的那颗：没点亮的暗刻字
      await rest(); check()
      on(); S.tick(1200)
      const u = v.f / D[i], w = (i ? FAR : NEAR) * u, a = W / 2 + X[i] * u - w / 2, b = v.hz + (9.6 - UP[i]) * u - w / 2, n = Math.round(w * k), px = new Uint8Array(n * n * 4), one = make(n, n), y = one.getContext('2d'), d = y.createImageData(n, n)
      gl.readPixels(Math.round(a * k), cv.height - Math.round(b * k) - n, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) {   // 倒过来；颜色乘过透明度，除回去
        const p = ((n - 1 - r) * n + c) * 4, q = (r * n + c) * 4, m = px[p + 3] ? 255 / px[p + 3] : 0
        for (let j = 0; j < 3; j += 1) d.data[q + j] = px[p + j] * m
        d.data[q + 3] = px[p + 3] * soft(r, n) * soft(c, n)   // 骰子照在地上的光到边上收掉，不留一条直边
      }
      y.putImageData(d, 0, 0); x.drawImage(one, i ? LEFT : 0, 0, side, side)
      one.width = one.height = 1
      box.push({ d: D[i], r: X[i], x: a, y: b, w, h: w })
      die.free()
    }
  } finally {
    S.free(true); gl.deleteFramebuffer(f); gl.deleteTexture(t); gl.deleteRenderbuffer(z); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    for (let i = 0; i < 8; i += 1) gl.disableVertexAttribArray(i)
    gl.useProgram(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.blendFunc(gl.ONE, gl.ZERO)
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)   // 别的套接着用这块画布：贴图位、程序、缓冲都放回开头的样子
  }
  const result = { key, img: out, box }
  if (cache) cache.sheet = result
  return result
}

const soft = (i, n) => Math.min(1, (Math.min(i, n - 1 - i) + 0.5) / n / 0.09)

/** 换成每一套自己认的写法 */
const uvOf = (i) => (i ? [LEFT / 1024, 0, (LEFT + SMALL) / 1024, SMALL / BIG] : [0, 0, BIG / 1024, 1])
const SHAPE = {
  STARDUST: (s) => [1, 0].map((i) => ({ src: s.img, box: s.box[i], uv: uvOf(i) })),
  SURVIVAL: (s) => [1, 0].map((i) => ({ src: s.img, box: s.box[i], uv: uvOf(i) })),
  PAPER: (s) => ({ img: s.img }),
  CYBER: (s) => ({ img: s.img, whole: (i) => [0, UP[i] - (i ? FAR : NEAR) / 2, i ? FAR : NEAR, i ? FAR : NEAR], cut: (i, x, z, w, h) => { const q = uvOf(i), n = i ? FAR : NEAR, a = q[2] - q[0], b = q[3] - q[1]; return [q[0] + (x - w / 2 + n / 2) / n * a, (UP[i] + n / 2 - z - h) / n * b, w / n * a, h / n * b] } }),
}

/** 大图里的一格：窄格 360×381，伸手那几张是 420×420 */
const cellOf = (img, name, frame, flip) => { const w = img.width / 8; return { img, name, frame, flip, cols: 8, w, h: w % 140 ? w * 381 / 360 : w } }

/** 宠物。cell(笔, 多大, 待机第几格, 上次的记号) → 记号：把这一格画在正中。
 *  live() 给回 cellOf 那样的一格就照它画：掷骰那一屏的那只已经在动了，透开以前先换成同一张图、同一格 */
function pet(img, art) {
  const b = Object.assign({ img, src: img, live: null }, art)
  b.cell = (x, size, f, was) => {
    const q = b.live && b.live(), { img: im, frame: n, w, h } = q || cellOf(img, art.name, f), key = (q ? q.name : '') + n + (q && q.flip ? 'f' : '')
    if (key === was) return was
    const k = size / (w === h ? w : w * 7 / 6)   // 脚的位置和个头，窄格宽格一样
    x.clearRect(0, 0, size, size); x.save(); x.translate(size / 2, size / 2); if (q && q.flip) x.scale(-1, 1)
    x.drawImage(im, n % 8 * w, Math.floor(n / 8) * h, w, h, -w * k / 2, -h * k / 2, w * k, h * k); x.restore()
    return key
  }
  b.frame = () => { const q = b.live && b.live(); return q && q.name === art.name ? q.frame : -1 }
  if (art.name === 'talk') { b.w = art.w * 4 / 3; b.h = art.h * 4 / 3 }   // 星尘按 560 见方的原图算大小，线上那张缩过
  return b
}

/** o = { style, kit, half, pal, who, gl, canvas, W, H, make, rest } → 并进 front / back 的 o 里 */
async function stuff(o) {
  const { style, pal, who, canvas } = o, look = style.toLowerCase(), act = actOf(style)
  const [{ skin }, { petArt }, { store }] = [require('../run/skins/index.js'), require('../run/skins/assets-manifest.js'), require('../run/components/run-pet/store.js')]
  const s = skin(look, pal), c = { bg: rgb(s.bg), ink: rgb(s.ink), acc: rgb(s.acc), acc2: rgb(s.acc2) }, one = (q) => q.map((n) => n / 255), art = petArt(who, act, 'stage')
  const check = () => { if (o.cancelled && o.cancelled()) throw new Error(OFF) }
  const maps = {}, take = async (url) => {
    const p = await store.get(url)
    check()
    if (!p) throw miss('图')
    const img = await pic(canvas, p)
    check()
    return img
  }
  const [img, die] = await Promise.all([take(art.url), Promise.all(urls(o.kit, o.half).map(([n, u]) => take(u).then((im) => { maps[n] = im }))).then(() => bake(Object.assign({}, o, { look }), check))])
  check()
  return { pal, maps, skin: c, col: { bg: one(c.bg), ink: one(c.ink), ac: one(c.acc), ac2: one(c.acc2) }, die: SHAPE[style](die), buddy: pet(img, Object.assign({ name: act }, art)), image: () => canvas.createImage() }
}
/** 要从线上取的：宠物那张、这一套的底图。票夹一停在这张票上就先叫一次，取下来的存在手机里，不等结果 */
const urls = (kit, half) => (kit.FILES ? (half ? kit.MAPS[half] : Object.keys(kit.FILES)).map((n) => [n, NET + kit.FILES[n]]) : [])
function early({ style, who, kit, pal, scenes }) {
  if (scenes !== false) require.async('../../pages/playrun/components/scene-pic/scene.js').then((s) => s.early(style, pal || 'default'), () => {})   // 掷骰和故事页那几张场景图
  const { petArt } = require('../run/skins/assets-manifest.js'), { store } = require('../run/components/run-pet/store.js')
  ;[petArt(who, actOf(style), 'stage').url].concat(urls(kit).map((u) => u[1])).forEach((u) => store.get(u))
}
module.exports = { stuff, early, palOf, cellOf }
