'use strict'
// 票夹整屏先画成一张。微信不能截屏，所以照着重画：三张票借 signup/glass-deck.js 自己的画法和它已经读好的图，
// 背景照 signup/index.wxss 的 .gbg 和 .wmask，标题、队伍、按钮、返回在二维画布上写。
//
// shot({ deck, make, rest, W, H, dpr, items, font }) → { canvas, boxes, sides, cover, dpr }
//   deck  票夹那一份 GlassDeck，停着的时候叫；W、H 整屏多大；make(w, h) 离屏二维画布；rest() 让一帧
//   items = [{ id: 'title'|'back'|'go'|'line', x, y, w, h, ... }]，位置从页面上量，怎么写见下面 WRITE
//   boxes 是 items 的位置加 card0（正中）、card1（左）、card2（右）；sides 是左右两张票的小糊图，页面躺倒时屏幕外面那一截用
const { OFF } = require('./run.js')
const MOST = 1365        // 二维画布一边最多这么多点（微信文档）
const ROWS = 160         // 一次从显卡读这么多行

const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}'
// .gbg：封面铺满，糊 120rpx、饱和 1.2、放大 1.15；.wmask：从上到下压暗 .3 → .3 → .55
const BG = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform vec2 uS;uniform float uR;uniform vec4 uC;uniform float uA;uniform float uHas;
void main(){vec2 b=vec2(uS.x+154.*uR,uS.y+154.*uR);float ba=b.x/b.y;vec2 fit=vec2(min(1.,ba/uA),min(1.,uA/ba));vec3 c=vec3(0.);float w=0.;
vec2 p=vec2(v.x*uS.x,(1.-v.y)*uS.y);
for(int y=-9;y<=9;y++)for(int x=-9;x<=9;x++){vec2 o=vec2(float(x),float(y));float k=exp(-dot(o,o)*.045);
vec2 q=((p-uS*.5)/1.15+o*36.*uR)/b;vec3 s=vec3(.0196);
if(uHas>.5&&abs(q.x)<.5&&abs(q.y)<.5){vec2 i=.5+q*fit;s=texture2D(uT,clamp((i-uC.xy)/uC.zw,0.,1.)).rgb;}c+=s*k;w+=k;}
c/=w;float l=dot(c,vec3(.213,.715,.072));c=clamp(l+(c-l)*1.2,0.,1.);float t=1.-v.y;c*=1.-(t<.62?.3:.3+.25*(t-.62)/.38);gl_FragColor=vec4(c,1.);}`
const COPY = 'precision mediump float;varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v);}'

function program(gl, fs) {
  const p = gl.createProgram()
  ;[[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].forEach(([k, s]) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); gl.deleteShader(o) })
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const log = gl.getProgramInfoLog(p); gl.deleteProgram(p); throw new Error('page-shot ' + log) }
  return p
}
function target(gl, w, h) {
  const t = gl.createTexture(), f = gl.createFramebuffer()
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  ;[[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v))
  gl.bindFramebuffer(gl.FRAMEBUFFER, f)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
  return { t, f, w, h, off() { gl.deleteFramebuffer(f); gl.deleteTexture(t) } }
}

/* ---------- 字和按钮 ---------- */
function round(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath() }
/** 一个字一个字写：小程序的画布没有字距。给回写了多宽 */
function spell(x, text, a, y, gap) { let q = a; Array.from(text).forEach((c) => { x.fillText(c, q, y); q += x.measureText(c).width + gap }); return q - a }
const wide = (x, text, gap) => Array.from(text).reduce((n, c) => n + x.measureText(c).width + gap, 0)
/* ds-ok: 下面的颜色、字号照 signup/index.wxss 同名的类 */
const WRITE = {
  // { text, x, y, w, h }：.wl-nav__b
  title(x, o, r, font) { x.fillStyle = '#fff'; x.font = `700 ${44 * r}px ${font}`; spell(x, o.text, o.x, o.y + o.h / 2, r) }, /* ds-ok */
  // { text, ... }：.wl-start
  go(x, o, r, font) {
    x.fillStyle = '#fff'; round(x, o.x, o.y, o.w, o.h, o.h / 2); x.fill() /* ds-ok */
    x.fillStyle = '#111'; x.font = `700 ${31 * r}px ${font}` /* ds-ok */
    const n = wide(x, o.text, 4 * r), a = o.x + (o.w - n - 38 * r) / 2, k = r, y = o.y + o.h / 2 - 12 * r
    x.beginPath(); x.moveTo(a + 7 * k, y + 4.5 * k); x.lineTo(a + 7 * k, y + 19.5 * k); x.lineTo(a + 19.5 * k, y + 12 * k); x.closePath(); x.fill()
    spell(x, o.text, a + 38 * r, o.y + o.h / 2, 4 * r)
  },
  // { x, y, w, h } 圆钮：cy-nav-bar pill pillDark
  back(x, o, r) {
    const a = o.x + o.w / 2, y = o.y + o.h / 2, k = o.w / 2
    x.fillStyle = 'rgba(0,0,0,.42)'; x.beginPath(); x.arc(a, y, k, 0, Math.PI * 2); x.fill() /* ds-ok */
    x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = r; x.stroke() /* ds-ok */
    x.strokeStyle = '#fff'; x.lineWidth = 4 * r; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(a + 6 * r, y - 14 * r); x.lineTo(a - 8 * r, y); x.lineTo(a + 6 * r, y + 14 * r); x.stroke() /* ds-ok */
  },
  // { k, v, n }：.team-entry，三段字各在哪儿从页面上量
  line(x, o, r, font) {
    x.fillStyle = 'rgba(40,40,42,.72)'; round(x, o.x, o.y, o.w, o.h, Math.min(o.h / 2, 40 * r)); x.fill() /* ds-ok */
    ;(o.parts || []).forEach((p) => { x.fillStyle = p.color || '#fff'; x.font = `${p.weight || 400} ${p.size}px ${font}`; x.fillText(p.text, p.x, p.y + p.h / 2, p.w + 1) }) /* ds-ok */
  },
}

async function shot({ deck, make, rest, W, H, dpr, items, font, cancelled }) {
  const D = Math.min(dpr, MOST / Math.max(W, H)), w = Math.round(W * D), h = Math.round(H * D), rpx = W / 750, gl = deck.gl, face = font || 'sans-serif'
  const top = deck.band ? deck.band.top : 0, card = Object.assign({}, deck.card, { y: deck.card.y + top })
  const mine = [], keep = (o) => { mine.push(o); return o }, progs = []
  // 只归还本次截图借的临时资源。隐藏或销毁时先收回，不能等下一帧才清理。
  const shots = deck.shots || (deck.shots = new Set())
  const free = () => {
    if (!shots.delete(free) || deck.dead) return
    mine.forEach((o) => o.off())
    progs.forEach((p) => gl.deleteProgram(p))
  }
  const check = () => { if (!shots.has(free) || deck.dead || deck.hidden || (cancelled && cancelled())) throw new Error(OFF) }
  shots.add(free)
  try {
    check()
    const out = keep(target(gl, w, h)), mid = keep(target(gl, w, h)), low = keep(target(gl, Math.ceil(w / 8), Math.ceil(h / 8))), tiny = keep(target(gl, 20, 30))
    await rest(); check()
    // 三张票：同一份 GlassDeck，换成整屏大小、画到自己的贴图上
    const view = Object.create(deck, Object.fromEntries(Object.entries({ band: { top: 0, height: H, screen: H }, W, H, dpr: D, card, fbW: w, fbH: h, fbTex: mid.t, fb: mid.f, out: out.f }).map(([k, value]) => [k, { value }])))
    view.draw()
    await rest(); check()
    const bg = program(gl, BG); progs.push(bg)
    const copy = program(gl, COPY); progs.push(copy)
    await rest(); check()
    const cards = deck.cards, n = deck.n, at = deck.index, pick = (i) => cards[((i % n) + n) % n], img = (c) => (c && deck.imgs[c.img]) || {}
    const full = (p) => { gl.bindBuffer(gl.ARRAY_BUFFER, deck.quad); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    const tex = (p, t) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(gl.getUniformLocation(p, 'uT'), 0) }
    const u = (name) => gl.getUniformLocation(bg, name), m = img(pick(at)), crop = m.crop || [0, 0, 1, 1], ca = card.w / card.h
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, low.f); gl.viewport(0, 0, low.w, low.h); gl.useProgram(bg); tex(bg, m.small || deck.blank)
    gl.uniform2f(u('uS'), W, H); gl.uniform1f(u('uR'), rpx); gl.uniform4f(u('uC'), crop[0], crop[1], crop[2], crop[3]); gl.uniform1f(u('uA'), crop[2] < 1 ? ca / crop[2] : crop[3] * ca); gl.uniform1f(u('uHas'), m.small ? 1 : 0)
    full(bg)
    // 垫到票的下面
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.f); gl.viewport(0, 0, w, h); gl.useProgram(copy); tex(copy, low.t)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE); full(copy); gl.disable(gl.BLEND)
    const canvas = make(w, h), x = canvas.getContext('2d')
    const sides = [-1, 1].map((s) => {
      const c = pick(at + s), small = img(c).small
      if (n < 2 || (!deck.wrapOn && (at + s < 0 || at + s >= n)) || !small) return null
      const px = new Uint8Array(20 * 30 * 4), cv = make(20, 30), y = cv.getContext('2d'), d = y.createImageData(20, 30)
      gl.bindFramebuffer(gl.FRAMEBUFFER, tiny.f); gl.viewport(0, 0, 20, 30); gl.useProgram(copy); tex(copy, small); full(copy)
      gl.readPixels(0, 0, 20, 30, gl.RGBA, gl.UNSIGNED_BYTE, px); d.data.set(px); y.putImageData(d, 0, 0)   // 小图是头朝上传的，读回来也是头朝上
      return { canvas: cv, x: card.x + s * deck.slot, y: card.y, w: card.w, h: card.h, r: card.r }
    })
    // 正中那张的封面（没有字），256 见方：星尘拿它的颜色铺光盘
    let cover = null
    if (m.img) {
      const G = 256, ia = crop[2] < 1 ? ca / crop[2] : crop[3] * ca, z = Math.max(G / ia, G * 0.67), iw = Math.round(ia * z), ih = Math.round(z), sq = keep(target(gl, G, G)), px = new Uint8Array(G * G * 4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, sq.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.viewport(Math.round((G - iw) / 2), Math.round((G - ih) / 2), iw, ih); gl.useProgram(copy); tex(copy, m.img); full(copy)
      gl.readPixels(0, 0, G, G, gl.RGBA, gl.UNSIGNED_BYTE, px)
      cover = make(G, G)
      const y = cover.getContext('2d'), d = y.createImageData(G, G)
      d.data.set(px); y.putImageData(d, 0, 0)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    // 从显卡读回来：一次一条
    for (let y = 0; y < h; y += ROWS) {
      await rest(); check()
      const k = Math.min(ROWS, h - y), px = new Uint8Array(w * k * 4), d = x.createImageData(w, k), row = w * 4
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.f); gl.readPixels(0, h - y - k, w, k, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      for (let i = 0; i < k; i += 1) d.data.set(px.subarray((k - 1 - i) * row, (k - i) * row), i * row)
      x.putImageData(d, 0, y)
    }
    await rest(); check()
    x.setTransform(D, 0, 0, D, 0, 0); x.textAlign = 'left'; x.textBaseline = 'middle'
    const boxes = [{ id: 'card0', x: card.x, y: card.y, w: card.w, h: card.h, r: card.r }]
    sides.forEach((s, i) => { if (s) boxes.push({ id: 'card' + (i + 1), x: s.x, y: s.y, w: s.w, h: s.h, r: s.r }) })
    ;(items || []).forEach((o) => { WRITE[o.id](x, o, rpx, face); boxes.push({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h }) })
    x.setTransform(1, 0, 0, 1, 0, 0)
    return { canvas, boxes, sides, cover, dpr: D }
  } finally { free() }
}

/** 没有玻璃卡带（减弱动态、画不了）：照 .wc 那一套在二维画布上摆。盖上去是淡入的，差一点看不出来。list 三张 [正中, 左, 右]，load(地址) → 图或 null */
async function flat({ make, W, H, dpr, items, font, list, load, cancelled }) {
  const D = Math.min(dpr, MOST / Math.max(W, H)), r = W / 750, cv = make(Math.round(W * D), Math.round(H * D)), x = cv.getContext('2d'), face = font || 'sans-serif', y0 = Math.max(H / 2 - 414 * r, 290 * r)
  const pics = await Promise.all(list.map((c) => (c && c.wImg ? load(c.wImg) : null)))
  if (cancelled && cancelled()) throw new Error(OFF)
  const fill = (g, im, a, b, w, h) => { const k = Math.max(w / im.width, h / im.height), p = w / k, q = h / k; g.drawImage(im, (im.width - p) / 2, (im.height - q) / 2, p, q, a, b, w, h) }
  x.setTransform(D, 0, 0, D, 0, 0); x.fillStyle = '#050505'; x.fillRect(0, 0, W, H) /* ds-ok */
  if (pics[0]) { const s = make(18, 39); fill(s.getContext('2d'), pics[0], 0, 0, 18, 39); x.imageSmoothingQuality = 'high'; x.drawImage(s, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1) }
  const shade = (a, b, w, h, stops) => { const g = x.createLinearGradient(0, b, 0, b + h); stops.forEach(([k, v]) => g.addColorStop(k, `rgba(0,0,0,${v})`)); x.fillStyle = g; x.fillRect(a, b, w, h) }
  shade(0, 0, W, H, [[0, 0.45], [0.35, 0.35], [0.78, 0.82], [1, 0.98]])
  x.textBaseline = 'middle'
  ;[1, 2, 0].forEach((i) => {
    const c = list[i], k = i ? 0.86 : 1, w = 577 * r * k, h = 865 * r * k, a = i ? (i === 1 ? 62.5 * r - w : 687.5 * r) : 86.5 * r, b = y0 + (865 * r - h) / 2
    if (!c) return
    x.save(); round(x, a, b, w, h, 54 * r * k); x.clip()
    x.fillStyle = '#26262a'; x.fillRect(a, b, w, h) /* ds-ok */
    if (pics[i]) fill(x, pics[i], a, b, w, h)
    shade(a, b, w, h, [[0, 0], [0.4, 0], [0.64, 0.45], [1, 0.86]])
    x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.78)'; x.font = `400 ${21 * r * k}px ${face}`; if (c.wSub) x.fillText(c.wSub, a + w / 2, b + h - 66 * r * k, w * 0.84) /* ds-ok */
    x.fillStyle = '#fff'; x.font = `600 ${48 * r * k}px ${face}`; x.fillText(c.wTitle || '', a + w / 2, b + h - (c.wSub ? 124 : 80) * r * k, w * 0.84) /* ds-ok */
    if (i) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(a, b, w, h) } /* ds-ok */
    x.restore()
  })
  x.textAlign = 'left'
  ;(items || []).forEach((o) => WRITE[o.id](x, o, r, face))
  return { canvas: cv }
}

module.exports = { shot, flat, MOST }
