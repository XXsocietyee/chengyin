'use strict'
// 没开掷骰的主题：proto-world.js 对每块画布叫了哪些方法、设了什么，逐字记下来取指纹。
// 直接跑 node trace.js <另一份检出的 chengyinhub-xcx> 会把那一份的指纹写进 trace.base.json（现在这份录自 dice/story-all f855299fc）
const path = require('node:path'), fs = require('node:fs'), crypto = require('node:crypto')
function calls(X, style, palette) {
  const log = [], random = Math.random; let n = 0; Math.random = () => 0.5
  const canvas = (o) => { const id = n += 1, c = { width: o.width, height: o.height, id }; log.push(['new', id, o]); let g = 0
    const show = (v) => (v && v.id ? 'canvas' + v.id : v && v.grad ? v.grad : v && v.data ? 'data' + crypto.createHash('sha1').update(Buffer.from(v.data)).digest('hex') : v)
    const x = new Proxy({}, { set: (t, k, v) => { log.push([id, k, show(v)]); return true }, get: (t, k) => (...a) => { log.push([id, k, a.map(show)]); if (/Gradient$/.test(k)) { const name = `g${id}.${g += 1}`; return { grad: name, addColorStop: (...s) => log.push([name, s]) } } if (k === 'getImageData') return { data: new Uint8ClampedArray(a[2] * a[3] * 4).fill(100) }; return undefined } })
    c.getContext = () => x; return c }
  global.wx = Object.assign({}, global.wx, { createOffscreenCanvas: canvas })
  try { const W = require(path.join(X, 'pages/play/utils/proto-world.js')), main = canvas({ width: 390, height: 844 }), w = W.create({ style, palette }, 390, 844, {}), c = main.getContext()
    W.backdrop(w, c); W.set(w, 0.4, 12); W.draw(w, c, 5000, true); W.draw(w, c, 5016, false); W.free(w)
    log.push(W.dotsFor(W.particlesFor({ style, palette }, ''))) } finally { Math.random = random }
  return { n: log.length, sha: crypto.createHash('sha256').update(JSON.stringify(log)).digest('hex') }
}
const CASES = ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER'].flatMap((s) => ['DEFAULT', 'RED', 'YELLOW', 'BLUE', 'WHITE'].map((p) => [s, p])).concat([['STARDUST', 'XMAS']])
const all = (X) => Object.fromEntries(CASES.map(([s, p]) => [s + ' ' + p, calls(X, s, p)]))
module.exports = { all }
if (require.main === module) fs.writeFileSync(path.join(__dirname, 'trace.base.json'), JSON.stringify(all(path.resolve(process.argv[2])), null, 1) + '\n')
