// 三种题各自的八个关键时刻：从录像里量出来的按下、判题、出成品图那几下往后数，交给 ../m7-q/film-pack.js 拼。
// 用法：node pack.js 选字|排序|分类 --film <录像目录> --out docs/dice-audit/story-选字/星尘
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const [kind, ...rest] = process.argv.slice(2), film = path.resolve(rest[rest.indexOf('--film') + 1]), read = (c, w) => JSON.parse(fs.readFileSync(path.join(film, c, w, 'frames.json'), 'utf8'))
for (const c of fs.readdirSync(film).filter((d) => /^\d-/.test(d))) {
  const web = read(c, 'web'), mini = read(c, 'mini'), d = web.filter((x, i) => x.hand && !(web[i - 1] || {}).hand).map((x) => x.t), z = d[d.length - 1], end = Math.max(web[web.length - 1].t, mini[mini.length - 1].t)
  const judged = (mini.find((x, i) => i && x.checks > mini[i - 1].checks) || {}).t, img = (mini.find((x) => x.img) || {}).t
  const at = { 1: [0, 99, 198, 396, 594, 792, 990, 1386], 4: [0, 99, 198, 330, 495, 627, 990, 3003],
    2: { 选字: [d[0] + 330, d[1] + 330, z + 990, z + 2145, judged + 66, judged + 561, judged + 1221, judged + 2211], 排序: [d[0] + 264, z - 33, z + 792, z + 1287, z + 1452, z + 1782, z + 2442, z + 3762], 分类: [d[0] + 792, d[0] + 1914, z - 33, z + 660, z + 825, z + 1155, z + 1716, z + 2904] }[kind],
    3: [d[0] + 330, z + 462, z + 1386, img - 660, img, img + 297, img + 792, end] }[c[0]]
  execFileSync('node', [path.join(__dirname, '../m7-q/film-pack.js'), ...rest, '--clip', c, '--at', at.map((t) => Math.min(end, Math.round(t / 33) * 33)).join()], { stdio: 'inherit' })
}
