// 把录下的帧拼成交付的图：每个时刻左网页右小程序，一张一个阶段；另拼一条「答错」的连续帧。用法：node pack.js --film 目录 --name 星尘 --out docs/dice-audit/story-fin
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const arg = (k) => process.argv[process.argv.indexOf(k) + 1], FILM = path.resolve(arg('--film')), OUT = path.resolve(arg('--out')), NAME = arg('--name'), STEP = 33
const read = (c, w) => JSON.parse(fs.readFileSync(path.join(FILM, c, w, 'frames.json'), 'utf8')), snap = (t) => Math.round(t / STEP) * STEP
const file = (c, w, l, t) => path.join(FILM, c, w, String(Math.min(snap(t), l[l.length - 1].t)).padStart(5, '0') + '.png')
fs.mkdirSync(OUT, { recursive: true })
/** cells：[[网页的帧, 小程序的帧, 图上写什么]]，每格 k 倍大 */
function sheet(name, cells, w = 390) {
  const h = Math.round(w * 844 / 390), a = ['-loglevel', 'error', '-y']; cells.forEach(([x, y]) => a.push('-i', x, '-i', y))
  const font = execFileSync('fc-match', ['-f', '%{file}', 'Noto Sans CJK SC'], { encoding: 'utf8' }), f = cells.map(([, , t], i) => `[${i * 2}]scale=${w}:${h}[a${i}];[${i * 2 + 1}]scale=${w}:${h}[b${i}];[a${i}][b${i}]hstack,pad=${w * 2 + 8}:${h + 26}:4:26:color=0x555555,drawtext=fontfile=${font}:text='${t}':x=8:y=4:fontsize=15:fontcolor=white[c${i}]`)
  const out = path.join(OUT, name + '.jpg'), end = cells.length > 1 ? ';' + cells.map((_, i) => `[c${i}]`).join('') + `hstack=inputs=${cells.length}[o]` : ''
  for (const q of [3, 5, 7, 9, 12]) { execFileSync('ffmpeg', [...a, '-filter_complex', f.join(';') + end, '-map', end ? '[o]' : '[c0]', '-q:v', String(q), out]); if (fs.statSync(out).size < 480 * 1024) break }
  console.log(name, Math.round(fs.statSync(out).size / 1024) + ' KB')
}
const at = (c, ts, w) => { const a = read(c, 'web'), b = read(c, 'mini'); return ts.map(([x, y, t]) => [file(c, 'web', a, x), file(c, 'mini', b, y == null ? x : y), `${t}  网页 ${snap(x)}  小程序 ${snap(y == null ? x : y)}`]) }
const A = read('2-答错', 'web'), B = read('2-答错', 'mini'), bad = (l) => l.find((x) => x.wrongs > (l[0].wrongs || 0)).t, wa = bad(A), wb = bad(B)
const img = (w) => read('3-答对', w).find((x) => x.img).t, ia = img('web'), ib = img('mini')
sheet(NAME + '-1-进题', at('1-进题', [[99, null, '压暗'], [198, null, '压暗'], [429, null, '压到底'], [1386, null, '题摆好']]), 300)
sheet(NAME + '-2-答错', at('2-答错', [[wa, wb, '错的那一下'], [wa + 330, wb + 330, '晚 330'], [wa + 660, wb + 660, '晚 660'], [wa + 1650, wb + 1650, '晚 1650']]), 300)
sheet(NAME + '-3-答对', at('3-答对', [[ia, ib, '成品图出来'], [ia + 495, ib + 495, '晚 495'], [ia + 1386, ib + 1386, '读回复']]), 390)
sheet(NAME + '-4-飞回', at('4-回故事', [[33, null, '起飞'], [99, null, '飞'], [198, null, '飞'], [330, null, '快到了']]), 300)
sheet(NAME + '-5-落地', at('4-回故事', [[660, null, '落地'], [3003, null, '停住']]), 390)
