'use strict'
// 量 shoot.js 拍出来的图，再拼成交的图。node measure.js <改之前的目录> <改之后的目录>，目录里是 配色/正文-主题.png
// 量的是「只剩底」那一帧（字和按钮藏掉）。三个数：整屏平均亮度；四角减中间；相邻像素的起伏（左右、上下差的平均）。亮度 0–255。
// 网页那张带手机圆角：角上从离边 60 开始取，两边取同样的地方。
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright')
const [was, now] = process.argv.slice(2).map((d) => path.resolve(d)), OUT = path.join(__dirname, 'shots')
const SETS = [['default', '纸本', '乌金笺'], ['blue', '纸本', '牛皮纸'], ['red', '纸本', '红格'], ['yellow', '纸本', '旧纸'], ['white', '纸本', '宣纸'], ['default', '末世', ''], ['default', '星尘', ''], ['default', '城市', '']]
;(async () => {
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 1 }); fs.mkdirSync(OUT, { recursive: true })
  const url = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'), n2 = (v) => v.toFixed(2)
  console.log('| 主题 | 量什么 | 网页 | 改之前 | 改之后 |\n|---|---|---|---|---|')
  for (const [pal, look, name] of SETS) {
    const f = path.join(pal, `正文-${look}.png`)
    const read = (u) => p.evaluate(async (src) => {
      const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0)
      return [0, 398].map((left) => {   // 左网页右小程序；第二行是只剩底，从 904 开始（每行 30 高的题头）
        const d = x.getImageData(left, 904, 390, 844).data, L = (a, b) => { const j = (b * 390 + a) * 4; return 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2] }
        const box = (x0, y0, w, h) => { let s = 0; for (let b = y0; b < y0 + h; b += 1) for (let a = x0; a < x0 + w; a += 1) s += L(a, b); return s / w / h }
        let r = 0, n = 0; for (let b = 60; b < 784; b += 1) for (let a = 8; a < 380; a += 1) { r += Math.abs(L(a, b) - L(a + 1, b)) + Math.abs(L(a, b) - L(a, b + 1)); n += 2 }
        return { mean: box(8, 60, 374, 724), edge: (box(10, 60, 60, 60) + box(320, 60, 60, 60) + box(10, 724, 60, 60) + box(320, 724, 60, 60)) / 4 - box(135, 362, 120, 120), rough: r / n }
      })
    }, u)
    const a = await read(url(path.join(was, f))), b = await read(url(path.join(now, f))), t = look + (name && ' ' + name)
    ;[['mean', '整屏平均亮度'], ['edge', '四角减中间'], ['rough', '相邻像素起伏']].forEach(([k, w]) => console.log(`| ${t} | ${w} | ${n2(b[0][k])} | ${n2(a[1][k])} | ${n2(b[1][k])} |`))
    // 整页不缩放；旁边 200×200 放大 4 倍，取的是只剩底那一帧正中
    const file = path.join(OUT, `${look}${name && '-' + name}`)
    await p.setContent(`<body style="margin:0;background:#555"><div id="a" style="width:788px;height:844px;background:url(${url(path.join(now, f))}) 0 -30px"></div></body>`); await save('#a', file + '-整页.jpg')
    await p.setContent(`<body style="margin:0;background:#555"><div id="a" style="display:flex;gap:8px;width:1608px">${[95, 493].map((q) => `<div style="width:800px;height:800px;overflow:hidden"><div style="width:200px;height:200px;transform:scale(4);transform-origin:0 0;image-rendering:pixelated;background:url(${url(path.join(now, f))}) -${q}px -1140px"></div></div>`).join('')}</div></body>`); await save('#a', file + '-放大4倍.jpg')
  }
  async function save(sel, to) { for (let q = 92; q > 30; q -= 6) { await p.locator(sel).screenshot({ path: to, type: 'jpeg', quality: q }); if (fs.statSync(to).size < 200 * 1024) return } }
  await br.close()
})().catch((e) => { console.error(e); process.exit(1) })
