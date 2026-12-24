'use strict'
// 掷骰和宠物模式时的顶栏（网页 proto/run/src/stage.js:62-63、stage.css:12、run.css:29、site/hands.css:55-57）。
// 只有 dice.on 时由 dice-run.js 建；没开掷骰的主题不会走到这里。
const LC = require('./look-colors.js')
const FROM = 96, TO = 190          // 淡影：上面 96 像素最深，到 190 像素没有
const STEP = 0.02, MAX = 0.6, NEED = 4.8
const STRIP = [0.055, 0.125]       // 量哪一条：屏高的 5.5% 到 12.5%
const FADE = 420                   // 淡影退掉 0.36 秒，之后才拿走
const DUEL = ['open', 'points', 'duel']

const rgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const lum = (c) => LC.luminance('#' + c.map((v) => Math.round(v + 256).toString(16).slice(1)).join(''))
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/** 顶栏那一条要压多深：从 0 起每次加 0.02，字够清楚就停，最深 0.6。0 = 本来就看得清 */
function depth(ink, top) {
  const il = lum(ink), to = il > 0.4 ? [0, 0, 0] : [255, 255, 255]
  let n = 0
  while (n * STEP < MAX && contrast(il, lum(mix(top, to, n * STEP))) < NEED) n += 1
  return { a: +(n * STEP).toFixed(2), to }
}
const gradient = ({ a, to }) => `background-image:linear-gradient(rgba(${to.join(',')},${a.toFixed(2)}) ${FROM}px,rgba(${to.join(',')},0) ${TO}px)`

// 底图上面还压着的几层，量到的颜色要先叠上它们。数值照 index.wxss：.look-city__veil、.look-tint
const VEIL = [4, 6, 12, 0.64]
const TINT = { dawn: [85, 107, 158, 0.34], noon: [255, 255, 255, 0.1], dusk: [76, 48, 106, 0.36], night: [0, 4, 16, 0.43] }
const FOG = [199, 204, 203, 0.25]
function layers(atmo, city) {
  const out = [], time = (/look-time--(\w+)/.exec(atmo || '') || [])[1]
  if (city) out.push(VEIL)
  if (TINT[time]) out.push(TINT[time])
  if (/look-wx--fog/.test(atmo || '')) out.push(FOG)
  return out
}
const over = (base, list) => list.reduce((c, l) => mix(c, l, l[3]), base)

/** 街景那张图顶上那一条的平均色。图取不到、画布用不了就是 null */
function sample(url) {
  const { windowWidth: W, windowHeight: H } = wx.getWindowInfo()
  return new Promise((ok) => {
    try {
      const cv = wx.createOffscreenCanvas({ type: '2d', width: 24, height: 4 }), x = cv.getContext('2d'), im = cv.createImage()
      const done = (c) => { im.onload = im.onerror = null; im.src = ''; cv.width = cv.height = 0; ok(c) }
      im.onerror = () => done(null)
      im.onload = () => {
        // 和页面上同一种铺法：四边多出 32 像素，高 116%，铺满裁掉多的
        const w = im.width, h = im.height, bh = H * 1.16, k = Math.max((W + 64) / w, bh / h)
        try {
          x.drawImage(im, (w - W / k) / 2, (H * STRIP[0] + 32 - (bh - h * k) / 2) / k, W / k, H * (STRIP[1] - STRIP[0]) / k, 0, 0, 24, 4)
          const p = x.getImageData(0, 0, 24, 4).data
          done([0, 1, 2].map((j) => p.reduce((s, v, i) => (i % 4 === j ? s + v : s), 0) / 96))
        } catch (e) { done(null) }
      }
      im.src = url
    } catch (e) { ok(null) }
  })
}

// Skyline 抠不出形，背包这一颗先上好色
const bag = (hex) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${hex}' stroke-width='1.9' stroke-linejoin='round'><path d='M6 9h12l-1 11H7L6 9zM9 9V7a3 3 0 016 0v2'/></svg>`)

/** 宠物模式那一条：字和按钮跟着脚下的地换色。c 是 run-pet-mode/ink.js 给的 */
const petBar = (c, look) => ({ bar: `--r:${look === 'cyber' ? 8 : 22}px;--lk-ink:${c.ink};--lk-bg:${c.bg};--lk-bg-rgb:${rgb(c.bg)};--pop:${c.popc};--lk-a:${c.acc}`, backFx: `--cyb-ink:${c.ink};--cyb-bg:${c.popc};`, bag: bag(c.ink) })

/** page 是故事页自己，put 写 dice.* */
function create(page, put) {
  let turn = 0, timer = 0, was = false
  async function measure() {
    const d = page.data, c = LC.colorsFor(page._look)
    const real = page._diceLook && page._diceLook.top(), pic = !real && d.lookCity && await sample(d.lookCity)   // 自己画的底图量过了就用它的，城市量街景
    const top = over(real || pic || rgb(c.bg), layers(d.chapter.atmosphereClass, !!pic))
    return { ...depth(rgb(c.ink), top), bg: rgb(c.bg) }
  }
  /** 进掷骰：第二行退掉，字看不清才压淡影；出来：第二行马上在，淡影自己退 */
  function view(scene, step) {
    const on = DUEL.includes(scene) && step !== 'leave'
    put({ hud: on || scene === 'ball' ? 'is-dz' : '' })
    if (on === was) return
    was = on
    turn += 1
    clearTimeout(timer)
    const mine = turn
    if (!on) {
      put({ shade: (page.data.dice.shade || '').replace('1;', '0;'), backFx: '' })
      timer = setTimeout(() => put({ shade: '' }), FADE)
      return
    }
    measure().then((m) => {
      if (mine !== turn || !m.a) return
      const pale = (page._look || {}).style === 'PAPER' && (page._look.palette || 'DEFAULT') === 'DEFAULT'   // 深纸上返回本来就是米白底墨图标
      const shade = (o) => put({ shade: `opacity:${o};` + gradient(m), backFx: pale ? '' : `--cyb-bg:rgba(${m.bg},.66);` })
      shade(0)
      timer = setTimeout(() => shade(1), 34)
    })
  }
  return { view, measure, free() { turn += 1; clearTimeout(timer) } }
}

module.exports = { create, depth, gradient, layers, over, sample, petBar, rgb, lum, contrast, mix }
