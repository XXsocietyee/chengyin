// 把 film.js 录的两边拼成一段一套的 mp4：左网页右小程序，780×844，画面上不压字。
// 用法：node film-pack.js --film <film.js 的输出> [--look stardust] --out shots    另外打印两边逐帧量的差：--diff
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), { HAND, STEP } = require('./film.js')
const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1] }, FILM = path.resolve(arg('--film')), OUT = path.resolve(arg('--out', path.join(__dirname, 'shots'))), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }
fs.mkdirSync(OUT, { recursive: true })
for (const look of Object.keys(CN).filter((l) => (!arg('--look') || l === arg('--look')) && fs.existsSync(path.join(FILM, l, 'mini/frames.json')))) {
  const src = (w) => ['-framerate', '1000/' + STEP, '-i', path.join(FILM, look, w, '%04d.png')], read = (w) => JSON.parse(fs.readFileSync(path.join(FILM, look, w, 'frames.json'), 'utf8')), web = read('web'), mini = read('mini')
  if (web.length !== mini.length) throw new Error(look + ' 两边帧数不一样')
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...src('web'), ...src('mini'), '-filter_complex', '[0]scale=390:844:flags=lanczos[a];[1]scale=390:844:flags=lanczos[b];[a][b]hstack', '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, CN[look] + '-录像.mp4')])
  console.log(CN[look], web.length + ' 帧', fs.statSync(path.join(OUT, CN[look] + '-录像.mp4')).size)
  if (process.argv.includes('--diff')) HAND.forEach(([at, name], i) => {   // 每一下手之后，两边差最多的一帧
    const to = (HAND[i + 1] || [web.length])[0], far = (f) => { let m = [0, 0]; for (let k = at; k < to; k += 1) { if (!web[k].on || !mini[k].on) continue; const v = Math.abs(f(web[k]) - f(mini[k])); if (v > m[0]) m = [Math.round(v * 100) / 100, k] } return m[0] + '@' + m[1] }
    let only = 0; for (let k = at; k < to; k += 1) only += web[k].on !== mini[k].on
    console.log('  ' + name, '暗幕 ' + far((x) => x.veil), '上沿 ' + far((x) => x.see[1]), '内容 ' + far((x) => x.op), '糊 ' + far((x) => x.blur), '页签 ' + far((x) => x.ind), only ? '一边有一边没有 ' + only + ' 帧' : '')
  })
}
