'use strict'
// 开一张台：真组件、真页面方法，时间是假的。files(路径) 给什么就下到什么，给 null 是断网，给 404 是没有。
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), S = require('./sample.js')
const { buildPage } = require('../../../scripts/dice-shot/page.js')
// 截图工具不认 <video>：只在这里读到时换成一块空的，画面和事件由下面的假播放器给
let html = null
function page() {
  if (html) return html
  const was = fs.readFileSync; fs.readFileSync = (f, ...a) => {
    const v = was(f, ...a)
    if (/route-fly[\\/]index\.wxml$/.test(String(f))) return String(v).replace(/<video id="flyVideo" class="([^"]*)"[^>]*><\/video>/, '<view id="flyVideo" class="$1"></view>')
    return /back-guard[\\/]index\.wxml$/.test(String(f)) ? String(v).replace('<page-container', '<view') : v   // 返回守卫用的 page-container 截图工具没有，它不画东西（同 shut-seam、last-roll）
  }
  try { return (html = buildPage(path.join(__dirname, 'page'), true).html) } finally { fs.readFileSync = was }
}
const launch = () => require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const TYPE = { json: 'application/json', mp4: 'video/mp4', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' }

/** 在网页里画样片：一张白纸、一根线、几枚写着数的牌、右下角一行出处。t 到第几格 */
const paint = ({ w, h, s, head, bare }) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#ece2cc'; x.fillRect(0, 0, w, h)
  x.strokeStyle = 'rgba(120,100,70,.13)'; x.lineWidth = w / 400; for (let i = 0; i < 26; i++) { x.beginPath(); x.moveTo(0, h * i / 13 - h / 2); x.lineTo(w, h * i / 13); x.stroke() }
  if (!bare) { const n = Math.max(1, Math.round(head * (s.route.length - 1))); x.strokeStyle = '#1f2dab'; x.lineWidth = w / 90; x.lineJoin = x.lineCap = 'round'; x.beginPath(); s.route.slice(0, n + 1).forEach((p, i) => (i ? x.lineTo(p[0] * w, p[1] * h) : x.moveTo(p[0] * w, p[1] * h))); x.stroke()
  x.textAlign = 'center'; x.textBaseline = 'middle'; s.stops.forEach((p, i) => { const a = w * .055, X = p[0] * w + a, Y = p[1] * h - a; x.fillStyle = '#fbf6ea'; x.fillRect(X - a / 2, Y - a * .65, a, a * 1.3); x.fillStyle = '#1f2dab'; x.beginPath(); x.arc(X, Y, a * .34, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `700 ${a * .42}px serif`; x.fillText(i + 1, X, Y) }) }
  x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = w / 180; x.font = `${w * .023}px sans-serif`; x.fillText('© OpenStreetMap 贡献者', w * .975, h * .984); return c.toDataURL('image/jpeg', .9)
}
/** 假的站图：一幅小风景 */
const scene = (k) => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'), H = k * 57; x.fillStyle = `hsl(${H},45%,72%)`; x.fillRect(0, 0, 400, 300); x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(90 + k * 40, 80, 34, 0, 7); x.fill(); x.fillStyle = `hsl(${H + 40},35%,38%)`; x.beginPath(); x.moveTo(0, 230); x.quadraticCurveTo(140, 110 + k * 12, 400, 210); x.lineTo(400, 300); x.lineTo(0, 300); x.fill(); return c.toDataURL('image/jpeg', .9) }
/** 样片的全部文件 → { 'maps/1.json': …, 'f/0.jpg': … } */
async function sample(b, manifest = S.manifest()) {
  const p = await b.newPage(), out = { 'maps/1.json': JSON.stringify(manifest), 'maps/a-camera.json': JSON.stringify(S.camera()), 'maps/a-film.mp4': Buffer.from('\0\0\0\x18ftypmp42') }
  const draw = async (f, w, h, bare) => Buffer.from((await p.evaluate(paint, { w, h, bare, s: S.shot(f), head: f / (S.FRAMES - 1) })).split(',')[1], 'base64')
  for (let f = 0; f < S.FRAMES; f++) out[`f/${f}.jpg`] = await draw(f, 360, 780)
  out['maps/a-first.jpg'] = await draw(0, 1080, 2340); out['maps/a-last.jpg'] = await draw(S.FRAMES - 1, 1080, 2340); out['maps/a-map.jpg'] = await draw(S.FRAMES - 1, 1080, 2340, true)
  for (let k = 0; k < S.N; k++) out[`pic/${k}.jpg`] = Buffer.from((await p.evaluate(scene, k)).split(',')[1], 'base64'); await p.close(); return out
}

/** o：{ files, frames 片子几格, w h, look pal, nodes, reduced, play: 'ok' | 'err' 播不出来 | 'stuck' 一直不开播, art(名字) 宠物图, scale } */
async function open(b, o) {
  const body = page()   // 先打好包再开页：在下面取页面的回调里才打，出错就成了没人接的异常，浏览器被收掉，别的用例跟着报「浏览器没了」
  const p = await b.newPage({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: o.scale || 1 }), errs = [], logs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => logs.push(m.text()))
  await p.route(/^https?:/, (r) => {
    const u = decodeURIComponent(new URL(r.request().url()).pathname).slice(1); if (u === 'rig.html') return r.fulfill({ body, contentType: 'text/html; charset=utf-8' })
    const pet = /\/peng\/(\w+)@/.exec(u), v = pet ? (o.art && o.art(pet[1])) : typeof o.files === 'function' ? o.files(u) : o.files[u]
    if (v === null) return r.abort(); if (v === undefined || v === 404) return r.fulfill({ status: 404, body: 'x', headers: { 'access-control-allow-origin': '*' } })
    return r.fulfill({ body: v, contentType: TYPE[u.split('.').pop()] || 'image/webp', headers: { 'access-control-allow-origin': '*' } })
  })
  await p.addInitScript(() => { const q = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...q, set(v) { if (/^https:/.test(v)) this.crossOrigin = 'anonymous'; q.set.call(this, v) } }) })
  await p.goto('https://web/rig.html'); await p.evaluate((a) => window.SHOT.open(a), { scene: '片子', look: o.look || 'paper', pal: o.pal || 'blue', w: o.w || 390, h: o.h || 844, reduced: !!o.reduced })
  const frames = o.frames || S.FRAMES, dur = frames / 30; let now = 0
  /* 播放器：视频节点出来就开播，照假时钟换格，到头说一声 */
  const tick = (ms) => p.evaluate(async ([ms, frames, dur, how]) => {
    const el = document.querySelector('.fv'), c = window.FLY.selectComponent('#routeFly'); if (!el || !c) { window.VIDEO = null; return }
    let v = window.VIDEO; if (!v || v.el !== el) { v = window.VIDEO = { el, t: 0, rate: 1, on: how === 'ok' }; v.im = document.createElement('img'); v.im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block'; el.append(v.im); if (how === 'err') c.onVErr({ detail: {} }); if (how === 'ok') { c.onVMeta({ detail: { duration: dur } }); c.onVPlay({}) } } else if (v.on) v.t += ms / 1000 * v.rate
    if (how !== 'ok') return; const f = Math.min(frames - 1, Math.floor(v.t * 30)); if (v.f !== f) { v.f = f; v.im.src = `https://web/f/${f}.jpg`; await v.im.decode().catch(() => {}) } if (v.on && v.t >= dur) { v.on = false; c.onVEnd() }
  }, [ms, frames, dur, o.play || 'ok'])
  const go = async (ms, step = 40) => { for (let left = ms; left > 0; left -= step) { const d = Math.min(step, left); now += d; await p.evaluate((x) => window.SHOT.to(x), now); await tick(d) } }
  const at = (f, ...a) => p.evaluate(f, ...a), settle = () => at(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)) }))
  /** 等真的下载（网在假时钟外面） */
  const until = async (f, what, ms = 40000) => { for (const t0 = Date.now(); !(await at(f)); await go(20)) if (Date.now() - t0 > ms) throw new Error('没等到 ' + what) }
  await at((a) => window.FLY.prep(a), { base: S.BASE, nodes: o.nodes || S.nodes(), reduced: !!o.reduced, dice: o.dice })
  return { p, errs, logs, go, at, until, settle, shot: async (scale) => { await settle(); return p.screenshot({ type: 'jpeg', quality: 90, scale: scale || 'device' }) }, close: () => p.close() }
}
module.exports = { launch, sample, open, fs, os, path, S }
