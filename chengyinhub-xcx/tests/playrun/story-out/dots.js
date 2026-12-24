// 第 20 条：圆形句号三到六个选项的开场，左网页右小程序，390×867 和 320×693。只拍、只量，不改题。用法：node dots.js --proto <原型检出> --out 目录 [--look stardust]
// 手指、假时钟、背景都用 ../cmp-dot/cmp.js 的，只在内存里换几处。网页的屏是死的 390×844：867 高的手机底下多出 23，320×693 就是整屏缩到 0.82。
'use strict'
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), Module = require('node:module'), A = process.argv.slice(2), opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d)
const CMP = path.join(__dirname, '../cmp-dot/cmp.js'), LOOK = opt('--look', 'stardust'), OUT = path.resolve(opt('--out', '.')), Q = '柜台上少了哪一件？', O = ['怀表', '收音机', '台灯', '录音带', '明信片', '单只的旧手套']
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('找不到：' + a); return s.replace(a, () => b) }
async function one(n, w, h) {
  let src = fs.readFileSync(CMP, 'utf8').replace(/^#!.*/, ''); const raw = path.join(os.tmpdir(), `dots-${process.pid}-${n}-${w}`), kit = { kit: { title: Q, options: O.slice(0, n).map((t, i) => ({ id: 'o' + i, label: t, t })) } }
  src = swap(src, "RP.set(0, l,", `const X = (0, eval)('GAMES'); X.forEach((g) => Object.values(g.nodes || {}).forEach((v) => { if (v._jn && v._jn.k === 'choice-dot') Object.assign(v._jn, { q: ${JSON.stringify(Q)}, o: ${JSON.stringify(O.slice(0, n).map((t, i) => [t, i ? 0 : 1, '']))} }) })); RP.set(0, l,`)
  src = swap(src, "'from: window.WALK_FROM')", `'from: window.WALK_FROM').replace("k === 'sorting' ? two", ${JSON.stringify(`k === 'choice-dot' ? ${JSON.stringify(kit)} : k === 'sorting' ? two`)})`)
  src = swap(src, "pal: c, pet: 'peng' }", `pal: c, pet: 'peng', w: ${w}, h: ${h} }`)
  src = swap(src, 'const s = await b.newPage({ viewport: { width: 390, height: 844 }', `const s = await b.newPage({ viewport: { width: ${w}, height: ${h} }`)
  src = swap(src, '{ x: 0, y: 0, width: 390, height: 844 }', `{ x: 0, y: 0, width: ${w}, height: ${h} }`)
  src = swap(src, 'if (FIRST) return first(S, isP);', "await S.go(3300); await S.shot('1e', '摆好'); console.log('量', isP ? '网页' : '小程序', JSON.stringify(await S.st())); return; if (FIRST) return first(S, isP);")
  src = swap(src, '/pet/none', '/pet/idle.webp')   // 空的 404 新版浏览器不肯打开
  const argv = process.argv; process.argv = [argv[0], CMP, LOOK, 'default', '--proto', path.resolve(opt('--proto')), '--out', raw, '--raw', raw, '--tile', 'none']
  const log = console.log, got = []; console.log = (...a) => { if (a[0] === '量') got.push([a[1], JSON.parse(a[2])]); else if (/报错/.test(a[0])) log(...a) }
  const m = new Module(CMP, module); m.filename = CMP; m.paths = module.paths; src = swap(src, 'main().catch((e) => { console.error(e); process.exit(1); });', 'module.exports = main();'); m._compile(src, CMP)
  await m.exports; console.log = log; process.argv = argv
  return { n, w, h, got, web: path.join(raw, `${LOOK}-default-1e-p.png`), mini: path.join(raw, `${LOOK}-default-1e-m.png`) }
}
;(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const { execFileSync } = require('node:child_process'), font = execFileSync('fc-match', ['-f', '%{file}', 'Noto Sans CJK SC'], { encoding: 'utf8' })
  for (const [w, h] of [[390, 867], [320, 693]]) {
    const L = []; for (const n of [3, 4, 5, 6]) { const r = await one(n, w, h); L.push(r); for (const [who, s] of r.got) { const W = 390, H = who === '网页' ? 844 : h * 390 / w;   // 两边都按 390 宽的设计尺寸算，320 宽的手机再乘 0.82
      console.log(`${w}×${h} ${n}个 ${who} 圆半径 ${s.r.toFixed(1)}：` + s.o.map((q, i) => { const x = W / 2 + Math.cos(q.a0) * s.RH, y = s.C + Math.sin(q.a0) * s.RH, out = Math.max(s.r - x, x + s.r - W, y + s.r - H, 0); return `${O[i]}(${x.toFixed(0)},${y.toFixed(0)})${out > 0 ? '出屏' + out.toFixed(1) : ''}` }).join(' ')) } }
    const a = ['-loglevel', 'error', '-y'], f = [], sw = 330, sh = Math.round(sw * h / w); L.forEach((r) => a.push('-i', r.web, '-i', r.mini))
    L.forEach((r, i) => [['网页', 0], ['小程序', 1]].forEach(([t, j]) => f.push(`[${i * 2 + j}]scale=${sw}:-1,pad=${sw + 4}:${sh + 26}:2:24:color=0x777777,drawtext=fontfile=${font}:text='${t} ${r.n} 个':fontcolor=white:fontsize=15:x=6:y=3[c${i * 2 + j}]`)))
    const out = path.join(OUT, `20-句号-${LOOK === 'stardust' ? '星尘' : '末世'}-${w}x${h}.jpg`); execFileSync('ffmpeg', [...a, '-filter_complex', f.join(';') + ';' + L.flatMap((_, i) => [`[c${i * 2}]`, `[c${i * 2 + 1}]`]).join('') + 'hstack=inputs=8[o]', '-map', '[o]', '-q:v', '4', out]); console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB')
  }
})().catch((e) => { console.error(e); process.exit(1) })
