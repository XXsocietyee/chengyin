// 把 film.js 录的一整份拼成交付的：每段一个并排 mp4、8 张关键时刻 png、量出来的位置 -frames.json。拼法是 m7-q/film-pack.js，这里只挑时刻。
// 用法：node pack.js --film <film.js 的 --film 目录> --out docs/dice-audit/story-图片/星尘
// 时刻从量到的数里挑：按下第一帧、拖到一半、红边、扣心、说话、宠物、读回复、继续
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const arg = (k) => process.argv[process.argv.indexOf(k) + 1], FILM = path.resolve(arg('--film')), OUT = path.resolve(arg('--out')), STEP = 33
const clips = fs.readdirSync(FILM).filter((d) => /^\d-/.test(d)).sort()
for (const c of clips) {
  const F = JSON.parse(fs.readFileSync(path.join(FILM, c, 'web/frames.json'), 'utf8')), end = F[F.length - 1].t, first = (f) => (F.find(f) || { t: end }).t, story = !clips.some((x) => x[0] === '2')
  const down = first((x) => x.hand), up = (F.filter((x) => x.hand).pop() || { t: 0 }).t + STEP
  const read = first((x) => x.ph === 'read'), hit = first((x) => x.red), go = first((x) => x.ph === 'read' && x.go && x.go[4] > 0.9)
  const seg = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
  const pick = { 1: () => [0, 99, 198, 396, 594, 990, first((x) => x.ph === 'play') + 330, end], 2: () => [down, (down + up) / 2, up, hit + 66, hit + 396, hit + 660, first((x) => x.t > hit && x.pop) + 396, end], 3: () => [down, (down + up) / 2, up].concat(seg(up, read, 4).slice(1, 3), [read + 198, go, end]), 4: () => [0, 99, 198, 330, 495, 627, 990, 3003] }[c[0]]()
  const at = []; pick.map((t) => Math.round(Math.min(t, end) / STEP) * STEP).sort((a, b) => a - b).forEach((t) => { while (at.includes(t)) t += STEP; at.push(t) })
  execFileSync(process.execPath, [path.join(__dirname, '../m7-q/film-pack.js'), '--film', FILM, '--out', OUT, '--clip', c, '--at', at.join(), '--crf', '23'], { stdio: 'inherit' })
}
