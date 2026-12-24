'use strict'
// 故事两头的渐隐：一个节点、平滑、和底图严丝合缝。真 model.js 和 index.wxss 在浏览器里量像素。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { chromium } = require('playwright')
const { put } = require('./veil.js'), X = path.join(__dirname, '../../..'), E = { top: 165, bottom: 149 }, H = 844, W = 390
let br; test.before(async () => { br = await chromium.launch() }); test.after(() => br.close())
/** 一页：后面是底图（摆法同故事页），前面满屏一个颜色当「字」，再盖上渐隐。回每一行「字」还剩几成 */
async function left(look, img, ink) {
  const p = await br.newPage({ viewport: { width: W, height: H } })
  await p.setContent('<body style="margin:0;background:#000">')
  const url = img && await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 390; c.height = 844; const x = c.getContext('2d'); let s = 7; for (let y = 0; y < 844; y += 4) for (let i = 0; i < 390; i += 4) { s = s * 48271 % 2147483647; x.fillStyle = `rgb(${s % 90},${40 + s % 70},${60 + y / 8})`; x.fillRect(i, y, 4, 4) } return c.toDataURL('image/png') })
  const bg = await p.evaluate(([u, paper]) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;background-size:100% 100%;' + (u ? `background-image:url(${u});` : 'background:#0E1012;') + (paper ? 'left:-8px;top:0;width:406px;height:844px' : 'left:-32px;top:-32px;width:454px;height:908px'); const w = document.createElement('div'); w.style.cssText = 'position:absolute;left:0;top:0;width:390px;height:844px;overflow:hidden'; w.append(d); document.body.append(w); return true }, [url, look === 'paper'])
  assert.ok(bg); const shot = async () => p.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = 390; c.height = 844; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(0, 0, 390, 844).data] }, (await p.screenshot()).toString('base64'))
  const back = await shot(); if (ink) await p.evaluate(() => { const t = document.createElement('div'); t.style.cssText = 'position:absolute;left:0;top:0;width:390px;height:844px;background:#fff;z-index:1'; document.body.append(t) })
  const n = await put(p, { edge: E, H, look, img: url, pal: 'default' }), got = await shot(); await p.close(); return { n, back, got }
}
const row = (d, y) => { let s = 0; for (let x = 0; x < W; x += 1) s += d[(y * W + x) * 4]; return s / W }
for (const [look, img] of [['survival', 1], ['paper', 1], ['survival', 0]]) test(`${look}${img ? '有' : '没'}底图：一个节点，每一行都比上一行多露一点，没有台阶；两头全盖住，中间不动`, async () => {
  const { n, back, got } = await left(look, img, true); assert.equal(n, 1)
  const a = Array.from({ length: H }, (_, y) => (row(got, y) - row(back, y)) / (255 - row(back, y)))
  for (let y = 0; y < 165; y += 1) assert.ok(a[y] < 0.012, y + ' 没盖住 ' + a[y]); for (let y = H - 149; y < H; y += 1) assert.ok(a[y] < 0.012, y + ' 没盖住 ' + a[y])
  for (let y = 200; y < 660; y += 1) assert.ok(a[y] > 0.995, y + ' 盖多了 ' + a[y])
  for (let y = 166; y < 199; y += 1) { const d = a[y] - a[y - 1]; assert.ok(d > 0 && d < 0.05, `${y}：一步 ${d}`) } for (let y = 663; y < 694; y += 1) { const d = a[y - 1] - a[y]; assert.ok(d > 0 && d < 0.05, `${y}：一步 ${d}`) }
})
for (const look of ['survival', 'paper']) test(look + '：没有字的地方，盖上去和没盖一个样', async () => {
  const { back, got } = await left(look, 1, false); let worst = 0; for (let i = 0; i < got.length; i += 1) worst = Math.max(worst, Math.abs(got[i] - back[i])); assert.ok(worst <= 3, '差了 ' + worst)
})

/* ---------- 组件：什么时候烘 ---------- */
function mount(o = {}) {
  const log = { made: [], out: [], img: [] }, was = global.wx
  global.wx = Object.assign({}, was, { createOffscreenCanvas: (s) => { const g = { addColorStop() {} }, c = { width: s.width, height: s.height, getContext: () => ({ createLinearGradient: () => g, drawImage() {}, fillRect() {} }), createImage: () => { const im = { width: 390, height: 844 }; log.img.push(im); return im } }; log.made.push(c); return c }, canvasToTempFilePath: (a) => { log.out.push(a); if (o.fail) a.fail(); else a.success({ tempFilePath: 'tmp/' + log.out.length + '.png' }) } })
  const { component } = require('../story-page/mount.js'), c = component(path.join(X, 'pages/playrun/components/story-veil/index'), {})
  return { c, log, load: () => log.img[log.img.length - 1].onload(), set: (p) => c.setData(p), pic: () => c.data.pic, line: () => c.data.line, end: () => { global.wx = was } }
}
const ON = { look: 'survival', pal: 'default', h: H, edge: E, img: 'a.jpg' }
test('烘一次；位置变了重烘、旧的先留着；换回来用烘过的；画布都还掉', () => {
  const m = mount(); m.set(ON); assert.equal(m.pic(), ''); assert.equal(m.line(), '', '没烘好以前不拿别的颜色顶'); m.load(); assert.equal(m.pic(), 'tmp/1.png'); m.set({ edge: { top: 165, bottom: 149 } }); assert.equal(m.log.made.length, 1)
  m.set({ edge: { top: 165, bottom: 3 } }); assert.equal(m.pic(), 'tmp/1.png'); m.load(); assert.equal(m.pic(), 'tmp/2.png'); m.set({ edge: E }); assert.equal(m.pic(), 'tmp/1.png'); assert.equal(m.log.made.length, 2); assert.ok(m.log.made.every((c) => c.width === 0)); m.end()
})
test('烘到一半位置又变、离开：晚到的不用，画布照样还', () => {
  const m = mount(); m.set(ON); m.set({ edge: { top: 100, bottom: 3 } }); m.log.img[0].onload(); assert.equal(m.pic(), ''); m.load(); assert.equal(m.pic(), 'tmp/1.png')
  m.set({ edge: { top: 90, bottom: 3 } }); m.c.gone(); m.load(); assert.ok(m.log.made.every((c) => c.width === 0)); m.end()
})
test('没底图、图坏了、导不出来：一条渐变，颜色是这套外观的底色', () => {
  const m = mount(); m.set(Object.assign({}, ON, { img: '' })); assert.match(m.line(), /^background-image:linear-gradient\(180deg,rgba\(14,16,18,1\) 165px,rgba\(14,16,18,0\) 199px,rgba\(14,16,18,0\) 661px,rgba\(14,16,18,1\) 695px\)$/); assert.equal(m.log.made.length, 0)
  m.set({ img: 'a.jpg' }); m.log.img[0].onerror(); assert.ok(m.line()); m.set({ edge: null }); assert.deepEqual([m.pic(), m.line()], ['', '']); m.end()
  const f = mount({ fail: true }); f.set(ON); f.load(); assert.ok(f.line() && !f.pic()); f.end()
})
