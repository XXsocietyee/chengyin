// 读 shoot.js 录的数：压暗那层每帧多浓、心什么时候少、报了几次「错」、成品图和小记号差多少。用法：node read.js --film 目录
'use strict'
const fs = require('node:fs'), path = require('node:path'), dir = process.argv[process.argv.indexOf('--film') + 1]
const read = (c, w) => { try { return JSON.parse(fs.readFileSync(path.join(dir, c, w, 'frames.json'), 'utf8')) } catch (e) { return [] } }
const turns = (l, k) => l.filter((x, i) => x[k] != null && (!i || x[k] !== l[i - 1][k])).map((x) => x.t + ':' + x[k])
for (const w of ['web', 'mini']) {
  const a = read('1-进题', w), b = read('2-答错', w), c = read('3-答对', w), d = read('4-回故事', w); console.log('== ' + w)
  console.log('压暗', turns(a, 'veil').slice(0, 24).join(' '))
  console.log('答错 按下', b.filter((x, i) => x.hand && !(b[i - 1] || {}).hand).map((x) => x.t).join(' '), '｜血', turns(b, 'hp').join(' '), '｜亮着的心', turns(b, 'hearts').join(' '), '｜报错', turns(b, 'wrongs').join(' '))
  console.log('答对 按下', c.filter((x, i) => x.hand && !(c[i - 1] || {}).hand).map((x) => x.t).join(' '), '｜血', turns(c, 'hp').join(' '), '｜报错', turns(c, 'wrongs').join(' '), '｜成品图', (c.find((x) => x.img) || {}).t)
  const first = d.find((x) => x.img && d[0].img && Math.abs(x.img[2] - d[0].img[2]) > 1), last = d.filter((x) => x.img && x.mark).pop()
  console.log('起飞', first && first.t, '｜图没了', (d.find((x, i) => i && !x.img && d[i - 1].img) || {}).t, '｜最后的图', last && last.img.join(), '小记号', last && last.mark.join(), '｜压暗退掉', turns(d, 'veil').slice(0, 14).join(' '))
}
