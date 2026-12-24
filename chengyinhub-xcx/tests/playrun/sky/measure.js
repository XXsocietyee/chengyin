// 在浏览器里真的烘那张底图，改前改后逐点比。用法：node measure.js <改之前的 chengyinhub-xcx> <输出目录>
// 星尘默认：存两边的图，报大小、毫秒、亮度、缩回 1 倍后差多少。别的外观（纸本、末世、星尘其余配色）和没开掷骰的 _briefBg：逐点都要一样，不一样返回 1。
'use strict'
const fs = require('node:fs'), path = require('node:path'), { launch } = require('../../../scripts/dice-shot/browser.js')
const [, , OLD, OUT] = process.argv, NEW = path.join(__dirname, '../../..'), W = 407, H = 904, DPR = 3
const FILES = ['pages/play/utils/look-colors.js', 'pages/play/utils/proto-world.js', 'pages/playrun/story/ground.js', 'pages/playrun/story/sharp.js', 'pages/playrun/story/backdrop.js', 'pages/play/utils/play-fly.js']
const src = (root) => Object.fromEntries(FILES.filter((f) => fs.existsSync(path.join(root, f))).map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]))
const inPage = async ({ src, W, H, DPR, look, dice, brief, weather, cut }) => {
  Date.now = () => 1.7e12
  const out = {}, mods = {}, proxy = () => new Proxy(function () {}, { get: () => proxy(), apply: () => proxy() })
  const load = (f) => { if (mods[f]) return mods[f].exports; if (!src[f]) return proxy(); const m = mods[f] = { exports: {} }; new Function('module', 'exports', 'require', src[f])(m, m.exports, (r) => load(new URL(r, 'http://x/' + f).pathname.slice(1))); return m.exports }
  return new Promise((done) => {
    let t0 = 0
    window.wx = { getWindowInfo: () => ({ windowWidth: W, windowHeight: H, pixelRatio: DPR }), createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }),
      canvasToTempFilePath: (o) => { const c = o.canvas; c.getContext('2d').getImageData(0, 0, 1, 1); out.ms = performance.now() - t0; out.w = c.width; out.h = c.height; out.png = c.toDataURL('image/png'); out.jpg = c.toDataURL('image/jpeg', o.quality); out.all = performance.now() - t0; done(out); o.success({ tempFilePath: 'x' }) } }
    const world = load('pages/play/utils/proto-world.js')
    if (brief) { const M = load('pages/play/utils/play-fly.js').methods, m = typeof M === 'function' ? M() : M; t0 = performance.now(); m._briefBg.call({ _look: look, data: { dice: { on: dice }, storyIntro: { show: true } }, setData() {} }); return }
    if (cut) { const ground = load('pages/playrun/story/ground.js'), sharp = load('pages/playrun/story/sharp.js'), one = []; let t = performance.now()
      window.wx.canvasToTempFilePath = (o) => { o.canvas.getContext('2d').getImageData(0, 0, 1, 1); const ms = performance.now() - t, jpg = o.canvas.toDataURL('image/jpeg', o.quality); one.push({ w: o.canvas.width, h: o.canvas.height, 画: Math.round(ms), 连导出: Math.round(performance.now() - t), jpg }); o.success({ tempFilePath: jpg }); t = performance.now() }
      const g = ground.open(world, look, W, H); sharp.tiles(g, W, H).then((r) => { g.free(); done({ one, at: r.map((q) => [q.y, q.w, q.h]) }) }); return }
    const page = { data: { worldBg: '' }, _look: Object.assign({ dice: true }, look), _lookKey: 'k', _chapterWeather: () => weather || '', _skyBind() {}, setData() {} }
    t0 = performance.now(); load('pages/playrun/story/backdrop.js').createBackdrop({ world, page, ground: load('pages/playrun/story/ground.js') }).sync()
  })
}
/** 两张图：逐点最大差；大的那张先缩到小的那么大 */
const diff = async ([a, b]) => { const im = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i }, A = await im(a), B = await im(b), w = A.naturalWidth, h = A.naturalHeight, px = (i) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, w, h); return x.getImageData(0, 0, w, h).data }, p = px(A), q = px(B); let max = 0, sum = 0; const l = []; for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); sum += d; if (d > max) max = d; l.push(0.2126 * q[i] + 0.7152 * q[i + 1] + 0.0722 * q[i + 2]) } l.sort((x, y) => x - y); return { size: [B.naturalWidth, B.naturalHeight], max, mean: +(sum / (p.length / 4)).toFixed(2), 中位: +l[l.length >> 1].toFixed(1), 九五: +l[l.length * 0.95 | 0].toFixed(1) } }
;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const br = await launch(), o = src(OLD), n = src(NEW); let bad = 0
  const run = async (s, a) => { const p = await br.newPage(); try { return await p.evaluate(inPage, { src: s, W, H, DPR, ...a }) } finally { await p.close() } }
  const cmp = async (a, b) => { const p = await br.newPage(); try { return await p.evaluate(diff, [a, b]) } finally { await p.close() } }
  const D = { style: 'STARDUST', palette: 'DEFAULT' }, kb = (u) => Math.round(u.length * 0.75 / 1024)
  for (const [name, a] of [['故事', { look: D }], ['开场', { look: D, brief: true, dice: true }]]) {
    const x = await run(o, a), y = await run(n, a), z = []; for (let i = 0; i < 4; i += 1) z.push(await run(n, a))
    ;[['改前', x], ['改后', y]].forEach(([t, r]) => fs.writeFileSync(path.join(OUT, `${name}-${t}.jpg`), Buffer.from(r.jpg.split(',')[1], 'base64')))
    console.log(name, JSON.stringify({ 改前: [x.w, x.h, kb(x.jpg) + 'KB', Math.round(x.ms) + 'ms'], 改后: [y.w, y.h, kb(y.jpg) + 'KB', '画 ' + z.map((r) => Math.round(r.ms)).join('/') + 'ms', '连导出 ' + z.map((r) => Math.round(r.all)).join('/') + 'ms'], 改前自己: await cmp(x.jpg, x.jpg), 改后比改前: await cmp(x.jpg, y.jpg) }))
  }
  { const r = await run(n, { look: D, cut: true }); r.one.forEach((q, i) => { fs.writeFileSync(path.join(OUT, `分块-${i + 1}.jpg`), Buffer.from(q.jpg.split(',')[1], 'base64')); q.KB = kb(q.jpg); delete q.jpg }); console.log('分块', JSON.stringify(r)) }
  const same = [], add = (t, a) => same.push([t, a])
  for (const p of ['BLUE', 'RED', 'YELLOW', 'WHITE', 'XMAS']) add('星尘 ' + p, { look: { style: 'STARDUST', palette: p } })
  for (const p of ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE']) { add('纸本 ' + p, { look: { style: 'PAPER', palette: p } }); add('末世 ' + p, { look: { style: 'SURVIVAL', palette: p } }) }
  for (const s of ['STARDUST', 'PAPER', 'SURVIVAL']) add('没开掷骰的出发页 ' + s, { look: { style: s, palette: 'DEFAULT' }, brief: true, dice: false })
  const one = async ([t, a]) => { const lim = (q) => Promise.race([q, new Promise((r) => setTimeout(r, 4000, null))]), x = await lim(run(o, a)), y = await lim(run(n, a)); if (!x && !y) return `${t} 两边都不烘`; const d = x && y ? await cmp(x.png, y.png) : { max: 999 }, ok = d.max === 0 && x.jpg === y.jpg; if (!ok) bad += 1; return `${t} ${ok ? '逐点一样' : '变了 最多差 ' + d.max}` }
  for (let i = 0; i < same.length; i += 4) (await Promise.all(same.slice(i, i + 4).map(one))).forEach((l) => console.log(l))
  await br.close(); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
