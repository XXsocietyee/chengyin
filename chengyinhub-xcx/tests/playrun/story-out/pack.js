// 拼连续帧：上网页、中改前、下改后，每 100 毫秒一格。node pack.js --film film.js 录的目录（改前的在「目录-was」） --name 星尘 --out docs/dice-audit/story-out
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), arg = (k) => process.argv[process.argv.indexOf(k) + 1]
const FILM = path.resolve(arg('--film')), OUT = path.resolve(arg('--out')), NAME = arg('--name'), STEP = 33, W = 200, H = Math.round(W * 844 / 390)
const read = (d, c, w) => JSON.parse(fs.readFileSync(path.join(d, c, w, 'frames.json'), 'utf8')), font = execFileSync('fc-match', ['-f', '%{file}', 'Noto Sans CJK SC'], { encoding: 'utf8' })
fs.mkdirSync(OUT, { recursive: true })
/** from(帧) = 从哪一刻数，给每一路自己的零点；ts = 离零点多少毫秒 */
function strip(name, clip, from, ts) {
  const rows = [['网页', FILM, 'web'], ['改前', FILM + '-was', 'mini'], ['改后', FILM, 'mini']], a = ['-loglevel', 'error', '-y'], f = []; let n = 0
  rows.forEach(([label, dir, who], r) => { const l = read(dir, clip, who), z = from(l); ts.forEach((t) => { const at = Math.max(0, Math.min(l[l.length - 1].t, Math.round((z + t) / STEP) * STEP)); a.push('-i', path.join(dir, clip, who, String(l.reduce((p, x) => (Math.abs(x.t - at) < Math.abs(p.t - at) ? x : p)).t).padStart(5, '0') + '.png')); f.push(`[${n}]scale=${W}:${H},pad=${W + 4}:${H + 20}:2:20:color=0x444444,drawtext=fontfile=${font}:text='${label} ${t}':fontcolor=white:fontsize=13:x=4:y=2[c${n}]`); n += 1 }); f.push(ts.map((_, i) => `[c${r * ts.length + i}]`).join('') + `hstack=inputs=${ts.length}[r${r}]`) })
  const out = path.join(OUT, name + '.jpg')
  for (const q of [3, 5, 7, 10, 14]) { execFileSync('ffmpeg', [...a, '-filter_complex', f.join(';') + ';[r0][r1][r2]vstack=inputs=3[o]', '-map', '[o]', '-q:v', String(q), out]); if (fs.statSync(out).size < 380 * 1024) break }
  console.log(name, Math.round(fs.statSync(out).size / 1024) + ' KB')
}
const every = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => a + i * s)
const T = read(FILM, '3-答对', 'web').find((x) => x.ph === 'read').t, read0 = () => T   // 两边从同一帧按下，读回复差不到两帧，都从网页那一刻数
strip(NAME + '-17-答对到读回复', '3-答对', read0, every(-300, 1400, 100))
strip(NAME + '-19-回到故事', '4-回故事', () => 0, every(0, 1700, 100))
strip(NAME + '-19-停住以后', '4-回故事', () => 0, every(1800, 4000, 200))
