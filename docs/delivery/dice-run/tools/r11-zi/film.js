#!/usr/bin/env node
'use strict'
/* 掷出 20 的录像：停稳前 500 毫秒到演完，30 格每秒，时间一格一格走。用 pair.js 的 at 列表出图，再接成 mp4。
   node film.js --site … --pets … --out <目录> --look cyber --scale 2 [--join 1 只把现成的帧接起来] */
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path')
const o = {}; for (let a = process.argv.slice(2), i = 0; i < a.length; i += 2) o[a[i].slice(2)] = a[i + 1]
const F = 1000 / 60 + 1e-7, dir = path.join(o.out, '_' + o.look), at = []; for (let k = 1; k <= 210; k += 2) at.push(Math.round(k * F * 10) / 10 + 0.05)
fs.mkdirSync(dir, { recursive: true }); const jobs = path.join(dir, 'jobs.json')
fs.writeFileSync(jobs, JSON.stringify([{ name: 'f', scene: 'start20', look: o.look, pal: 'default', n: 20, label: '', throw: [0.1, -1.4], from: 'land', pre: 15, at }]))
const r = o.join ? {} : spawnSync('node', [path.join(__dirname, 'pair.js'), '--site', o.site, '--pets', o.pets, '--out', dir, '--jobs', jobs, '--scale', o.scale || '2'], { stdio: 'inherit' }); if (r.status) process.exit(1)
for (const s of ['网页', '小程序']) {
  const list = fs.readdirSync(dir).filter((f) => f.startsWith('f-' + s)).map((f) => [+/-(-?[\d.]+)毫秒/.exec(f)[1], f]).sort((a, b) => a[0] - b[0]); const txt = path.join(dir, s + '.txt')
  fs.writeFileSync(txt, list.map(([, f]) => `file '${path.join(path.resolve(dir), f)}'\nduration ${1 / 30}`).join('\n'))
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', txt, '-r', '30', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', path.join(o.out, `掷出20-${{ cyber: '城市', paper: '纸本' }[o.look]}-${s}.mp4`)], { stdio: 'inherit' })
}
