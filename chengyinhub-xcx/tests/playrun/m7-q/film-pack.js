// 把 film.js 录的两边拼成交付的三样：每段一个并排 mp4、关键时刻的原尺寸并排 png、量出来的位置 frames.json。
// 用法：node film-pack.js --film <film.js 的输出> --out docs/dice-audit/story-连线/星尘 [--clip 3-答对] [--at 1200,2400]   画面上不压字，左网页右小程序。
// 窗口是 390×844，录的时候每个点画 2×2 个像素；mp4 和 png 都出成 780×844（两个 390×844 并排）
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1] }
const FILM = path.resolve(arg('--film')), OUT = path.resolve(arg('--out')), STEP = 33, ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a])
const name = (t) => String(t).padStart(5, '0') + '.png', read = (c, w) => JSON.parse(fs.readFileSync(path.join(FILM, c, w, 'frames.json'), 'utf8'))
/** 一次按下、松开、位置和判题次数变了的时刻；没给 --at 就照这些挑 */
const downs = (a) => a.filter((x, i) => x.hand && !(a[i - 1] || {}).hand).map((x) => x.t)
fs.mkdirSync(OUT, { recursive: true })
for (const c of fs.readdirSync(FILM).filter((d) => /^\d-/.test(d) && (!arg('--clip') || d === arg('--clip')))) {
  const web = read(c, 'web'), mini = read(c, 'mini'), last = Math.max(web[web.length - 1].t, mini[mini.length - 1].t), tmp = fs.mkdtempSync(path.join(FILM, 'tmp-'))
  // 短的那边停在最后一帧
  const at = (list, t) => Math.min(t, list[list.length - 1].t)
  let n = 0; for (let t = 0; t <= last; t += STEP, n += 1) for (const [w, l] of [['web', web], ['mini', mini]]) fs.symlinkSync(path.join(FILM, c, w, name(at(l, t))), path.join(tmp, w + String(n).padStart(4, '0') + '.png'))
  const src = ['-framerate', '1000/33', '-i', path.join(tmp, 'web%04d.png'), '-framerate', '1000/33', '-i', path.join(tmp, 'mini%04d.png'), '-filter_complex', '[0][1]hstack,scale=780:844:flags=lanczos']
  ff(...src, '-c:v', 'libx264', '-crf', arg('--crf', '21'), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, c + '.mp4'))
  // 关键时刻：每一段看得出变化的那几下。第 3 段四下都从按下算
  const d = downs(web), KEY = { 1: [0, 99, 198, 396, 594, 792, 990, 1386], 2: [825, 1155, 1419, 1650, 1848, 2079, 2772, 4356], 3: [d[0] + 330].concat(d.map((t) => t + 627), d[3] + 1155, d[3] + 1980, last), 4: [0, 99, 198, 330, 495, 627, 990, 3003] }
  const want = arg('--at') ? arg('--at').split(',').map(Number) : KEY[c[0]]
  for (const t of want) { const s = Math.round(t / STEP) * STEP; ff('-i', path.join(FILM, c, 'web', name(at(web, s))), '-i', path.join(FILM, c, 'mini', name(at(mini, s))), '-filter_complex', '[0][1]hstack,scale=780:844:flags=lanczos,split[a][b];[a]palettegen=max_colors=72[p];[b][p]paletteuse=dither=none', '-pred', 'mixed', '-compression_level', '100', path.join(OUT, c + '-' + String(s).padStart(5, '0') + '.png')) }
  fs.writeFileSync(path.join(OUT, c + '-frames.json'), JSON.stringify({ step: STEP, size: [390, 844], downs: { web: downs(web), mini: downs(mini) }, web, mini }).replace(/\{"t"/g, '\n{"t"'))
  fs.rmSync(tmp, { recursive: true }); console.log(c, n + ' 帧', 'web ' + web.length, 'mini ' + mini.length, '按下 ' + downs(web) + ' / ' + downs(mini))
}
